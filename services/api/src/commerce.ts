import {createHash} from 'node:crypto';
import {pool,tx,fail,audit,DB} from './db.js';
import {Actor,requireRole} from './auth.js';
export const digest=(s:string)=>createHash('sha256').update(s).digest('hex');
export async function catalog(search:string,category:string,page:number,limit:number){
 const result=await pool.query(`SELECT p.id product_id,p.name,p.description,p.category,p.visual,s.id sku_id,s.code,s.variant,s.price_cents,v.name seller,
 COALESCE(sum(i.on_hand-i.reserved),0)::int available
 FROM products p JOIN sellers v ON v.id=p.seller_id AND v.status='approved' JOIN skus s ON s.product_id=p.id LEFT JOIN inventory i ON i.sku_id=s.id
 WHERE p.active AND ($1='' OR p.name ILIKE '%'||$1||'%' OR p.description ILIKE '%'||$1||'%') AND ($2='' OR p.category=$2)
 GROUP BY p.id,s.id,v.id ORDER BY p.created_at,s.code LIMIT $3 OFFSET $4`,[search,category,limit,(page-1)*limit]);
 return result.rows;
}
export async function cart(actor:Actor){requireRole(actor,'customer');return (await pool.query(`SELECT c.sku_id,c.qty,p.name,p.visual,s.variant,s.price_cents FROM carts c JOIN skus s ON s.id=c.sku_id JOIN products p ON p.id=s.product_id WHERE c.user_id=$1 ORDER BY c.updated_at`,[actor.id])).rows}
export async function setCart(actor:Actor,sku:string,qty:number){
 requireRole(actor,'customer');
 await tx(async db=>{
 await db.query('SELECT id FROM users WHERE id=$1 FOR UPDATE',[actor.id]);
 if(qty===0){await db.query('DELETE FROM carts WHERE user_id=$1 AND sku_id=$2',[actor.id,sku]);return}
 const found=(await db.query("SELECT 1 FROM skus s JOIN products p ON p.id=s.product_id JOIN sellers v ON v.id=p.seller_id WHERE s.id=$1 AND p.active AND v.status='approved'",[sku])).rowCount;
 if(!found)fail(404,'SKU_NOT_FOUND','Product unavailable');
 await db.query('INSERT INTO carts(user_id,sku_id,qty) VALUES($1,$2,$3) ON CONFLICT(user_id,sku_id) DO UPDATE SET qty=EXCLUDED.qty,updated_at=now()',[actor.id,sku,qty]);
 });return cart(actor)
}
export async function checkout(actor:Actor,key:string,discount:string,requestId:string){
 requireRole(actor,'customer');const fingerprint=digest(discount);
 return tx(async db=>{
 // Serialize same-customer cart mutations and checkout, then lock stock in SKU order.
 await db.query('SELECT id FROM users WHERE id=$1 FOR UPDATE',[actor.id]);
 const existing=(await db.query('SELECT * FROM orders WHERE customer_id=$1 AND checkout_key=$2',[actor.id,key])).rows[0];
 if(existing){if(existing.request_fingerprint!==fingerprint)fail(409,'IDEMPOTENCY_MISMATCH','Key already used for a different request');return existing}
 const lines=(await db.query(`SELECT c.sku_id,c.qty,s.price_cents,p.seller_id,p.active,v.status seller_status,v.commission_bps,i.warehouse_id,i.on_hand,i.reserved
 FROM carts c JOIN skus s ON s.id=c.sku_id JOIN products p ON p.id=s.product_id JOIN sellers v ON v.id=p.seller_id
 JOIN inventory i ON i.sku_id=c.sku_id JOIN warehouses w ON w.id=i.warehouse_id AND w.name='Central Warehouse'
 WHERE c.user_id=$1 ORDER BY i.sku_id FOR UPDATE OF i`,[actor.id])).rows;
 const count=Number((await db.query('SELECT count(*) FROM carts WHERE user_id=$1',[actor.id])).rows[0].count);
 if(!count)fail(400,'EMPTY_CART','Cart is empty');if(count!==lines.length)fail(409,'NO_STOCK','Inventory unavailable');
 let subtotal=0;for(const l of lines){if(!l.active||l.seller_status!=='approved'||l.on_hand-l.reserved<l.qty)fail(409,'OUT_OF_STOCK','Not enough available stock');subtotal+=l.qty*l.price_cents}
 let discountCents=0;
 if(discount){
 const d=(await db.query('SELECT * FROM discounts WHERE code=$1 FOR UPDATE',[discount])).rows[0];
 if(!d||!d.active||d.uses>=d.max_uses||(await db.query('SELECT 1 FROM discount_redemptions WHERE customer_id=$1 AND code=$2',[actor.id,discount])).rowCount)fail(409,'INVALID_DISCOUNT','Promotion unavailable or already used');
 discountCents=Math.floor(subtotal*d.percent/100);await db.query('UPDATE discounts SET uses=uses+1 WHERE code=$1',[discount])
 }
 const order=(await db.query(`INSERT INTO orders(customer_id,status,subtotal_cents,discount_cents,total_cents,discount_code,checkout_key,request_fingerprint)
 VALUES($1,'reserved',$2,$3,$4,$5,$6,$7) RETURNING *`,[actor.id,subtotal,discountCents,subtotal-discountCents,discount||null,key,fingerprint])).rows[0];
 if(discount)await db.query('INSERT INTO discount_redemptions VALUES($1,$2,$3)',[order.id,actor.id,discount]);
 for(const l of lines){
 const line=(await db.query('INSERT INTO order_lines(order_id,sku_id,seller_id,warehouse_id,qty,price_cents,commission_cents) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id',[order.id,l.sku_id,l.seller_id,l.warehouse_id,l.qty,l.price_cents,Number(BigInt(l.qty)*BigInt(l.price_cents)*BigInt(l.commission_bps)/10000n)])).rows[0];
 await db.query('UPDATE inventory SET reserved=reserved+$3 WHERE sku_id=$1 AND warehouse_id=$2',[l.sku_id,l.warehouse_id,l.qty]);
 await db.query("INSERT INTO reservations VALUES($1,'held',$2)",[line.id,order.expires_at]);
 await db.query("INSERT INTO stock_ledger(sku_id,warehouse_id,delta_on_hand,delta_reserved,reason,event_key) VALUES($1,$2,0,$3,'reserve',$4)",[l.sku_id,l.warehouse_id,l.qty,'reserve:'+line.id])
 }
 await db.query('DELETE FROM carts WHERE user_id=$1',[actor.id]);await audit(db,actor.id,'checkout.reserve',order.id,requestId);return order;
 })
}
async function release(db:DB,order:any,status:'expired'|'cancelled'){
 const lines=(await db.query('SELECT * FROM order_lines WHERE order_id=$1 ORDER BY sku_id',[order.id])).rows;
 for(const l of lines){
 await db.query('UPDATE inventory SET reserved=reserved-$3 WHERE sku_id=$1 AND warehouse_id=$2',[l.sku_id,l.warehouse_id,l.qty]);
 await db.query("UPDATE reservations SET status='released' WHERE line_id=$1 AND status='held'",[l.id]);
 await db.query("INSERT INTO stock_ledger(sku_id,warehouse_id,delta_on_hand,delta_reserved,reason,event_key) VALUES($1,$2,0,$3,'release',$4)",[l.sku_id,l.warehouse_id,-l.qty,'release:'+l.id])
 }
 if(order.discount_code){await db.query('DELETE FROM discount_redemptions WHERE order_id=$1',[order.id]);await db.query('UPDATE discounts SET uses=uses-1 WHERE code=$1',[order.discount_code])}
 await db.query('UPDATE orders SET status=$2 WHERE id=$1',[order.id,status])
}
export async function expireOrders(){
 return tx(async db=>{
 const o=(await db.query("SELECT * FROM orders WHERE status='reserved' AND expires_at<=now() ORDER BY expires_at LIMIT 1 FOR UPDATE SKIP LOCKED")).rows[0];
 if(!o)return false;await release(db,o,'expired');await audit(db,null,'checkout.expire',o.id,'worker');return true
 });
}
export async function cancelOrder(actor:Actor,id:string,requestId:string){
 requireRole(actor,'customer');return tx(async db=>{
 const o=(await db.query('SELECT * FROM orders WHERE id=$1 AND customer_id=$2 FOR UPDATE',[id,actor.id])).rows[0];
 if(!o)fail(404,'NOT_FOUND','Order not found');if(o.status==='cancelled')return {id,status:o.status};if(o.status!=='reserved')fail(409,'INVALID_STATE','Only reserved orders may be cancelled');
 await release(db,o,'cancelled');await audit(db,actor.id,'checkout.cancel',id,requestId);return {id,status:'cancelled'}
 })
}
export async function payOrder(actor:Actor,id:string,requestId:string){
 requireRole(actor,'customer');
 return tx(db=>capture(db,actor,id,requestId))
}
export async function capture(db:DB,actor:Actor,id:string,requestId:string){
 const o=(await db.query('SELECT *,expires_at>now() AS unexpired FROM orders WHERE id=$1 AND customer_id=$2 FOR UPDATE',[id,actor.id])).rows[0];
 if(!o)fail(404,'NOT_FOUND','Order not found');
 const existing=(await db.query('SELECT * FROM payments WHERE order_id=$1',[id])).rows[0];if(existing)return existing;
 if(o.status!=='reserved'||!o.unexpired)fail(409,'INVALID_STATE','Reservation expired or unavailable');
 const lines=(await db.query('SELECT * FROM order_lines WHERE order_id=$1 ORDER BY sku_id',[id])).rows;
 for(const l of lines){
 await db.query('UPDATE inventory SET on_hand=on_hand-$3,reserved=reserved-$3 WHERE sku_id=$1 AND warehouse_id=$2',[l.sku_id,l.warehouse_id,l.qty]);
 await db.query("UPDATE reservations SET status='consumed' WHERE line_id=$1",[l.id]);
 await db.query("INSERT INTO stock_ledger(sku_id,warehouse_id,delta_on_hand,delta_reserved,reason,event_key) VALUES($1,$2,$3,$3,'consume',$4)",[l.sku_id,l.warehouse_id,-l.qty,'consume:'+l.id]);
 }
 const payment=(await db.query("INSERT INTO payments(order_id,provider_ref,amount_cents,status) VALUES($1,$2,$3,'paid') RETURNING *",[id,'sandbox:'+id,o.total_cents])).rows[0];
 await db.query("UPDATE orders SET status='paid' WHERE id=$1",[id]);await audit(db,actor.id,'payment.sandbox',id,requestId);return payment
}
export async function orders(actor:Actor){
 requireRole(actor,'customer','admin','support','warehouse','seller');
 if(actor.role==='seller')return (await pool.query(`SELECT o.id,o.status,o.created_at,l.id line_id,l.qty,l.shipped_qty,l.price_cents,p.name
 FROM order_lines l JOIN orders o ON o.id=l.order_id JOIN skus s ON s.id=l.sku_id JOIN products p ON p.id=s.product_id JOIN sellers v ON v.id=l.seller_id WHERE v.owner_id=$1 ORDER BY o.created_at DESC LIMIT 100`,[actor.id])).rows;
 return (await pool.query(`SELECT id,status,total_cents,subtotal_cents,discount_cents,expires_at,created_at FROM orders WHERE ($1::boolean OR customer_id=$2) ORDER BY created_at DESC LIMIT 100`,[actor.role!=='customer',actor.id])).rows;
}
