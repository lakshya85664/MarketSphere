import {pool,tx,fail,audit} from './db.js';
import {Actor,requireRole} from './auth.js';
export async function sellerCatalog(a:Actor){
 requireRole(a,'seller','admin','warehouse');
 return (await pool.query(`SELECT p.id product_id,p.name,p.description,p.category,p.active,s.id sku_id,s.code,s.variant,s.price_cents,v.name seller,i.on_hand,i.reserved,i.warehouse_id
 FROM products p JOIN sellers v ON v.id=p.seller_id JOIN skus s ON s.product_id=p.id JOIN inventory i ON i.sku_id=s.id
 WHERE ($1::boolean OR v.owner_id=$2) ORDER BY p.name LIMIT 100`,[a.role!=='seller',a.id])).rows
}
export async function createProduct(a:Actor,input:{name:string,description:string,category:string,code:string,variant:string,price_cents:number,quantity:number},rid:string){
 requireRole(a,'seller');return tx(async db=>{
 const seller=(await db.query("SELECT id FROM sellers WHERE owner_id=$1 AND status='approved'",[a.id])).rows[0];if(!seller)fail(403,'SELLER_NOT_APPROVED','Seller must be approved');
 const p=(await db.query('INSERT INTO products(seller_id,name,description,category) VALUES($1,$2,$3,$4) RETURNING id',[seller.id,input.name,input.description,input.category])).rows[0];
 const s=(await db.query('INSERT INTO skus(product_id,code,variant,price_cents) VALUES($1,$2,$3,$4) RETURNING id',[p.id,input.code,input.variant,input.price_cents])).rows[0];
 await db.query('INSERT INTO inventory(sku_id,warehouse_id,on_hand) SELECT $1,id,$2 FROM warehouses WHERE name=$3',[s.id,input.quantity,'Central Warehouse']);
 await db.query("INSERT INTO stock_ledger(sku_id,warehouse_id,delta_on_hand,delta_reserved,reason,event_key) SELECT $1,id,$2,0,'initial',$3 FROM warehouses WHERE name='Central Warehouse'",[s.id,input.quantity,'initial:'+s.id]);
 await audit(db,a.id,'catalog.create',p.id,rid);return {product_id:p.id,sku_id:s.id}
 })
}
export async function adjustStock(a:Actor,sku:string,delta:number,key:string,rid:string){
 requireRole(a,'seller','warehouse','admin');
 return tx(async db=>{
 const stock=(await db.query(`SELECT i.* FROM inventory i JOIN skus s ON s.id=i.sku_id JOIN products p ON p.id=s.product_id JOIN sellers v ON v.id=p.seller_id JOIN warehouses w ON w.id=i.warehouse_id
 WHERE i.sku_id=$1 AND ($2::boolean OR v.owner_id=$3) AND w.name='Central Warehouse' FOR UPDATE OF i`,[sku,a.role!=='seller',a.id])).rows[0];
 if(!stock)fail(404,'NOT_FOUND','Inventory not found');
 const eventKey='adjust:'+a.id+':'+key;const prior=(await db.query('SELECT * FROM stock_ledger WHERE event_key=$1',[eventKey])).rows[0];
 if(prior){if(prior.sku_id!==sku||prior.delta_on_hand!==delta)fail(409,'IDEMPOTENCY_MISMATCH','Adjustment key reused');return stock}
 if(stock.on_hand+delta<stock.reserved)fail(409,'STOCK_CONSTRAINT','Cannot remove reserved stock');
 const result=(await db.query('UPDATE inventory SET on_hand=on_hand+$3 WHERE sku_id=$1 AND warehouse_id=$2 RETURNING *',[sku,stock.warehouse_id,delta])).rows[0];
 await db.query("INSERT INTO stock_ledger(sku_id,warehouse_id,delta_on_hand,delta_reserved,reason,event_key) VALUES($1,$2,$3,0,'adjust',$4)",[sku,stock.warehouse_id,delta,eventKey]);await audit(db,a.id,'stock.adjust',sku,rid);return result
 })
}
export async function enroll(a:Actor,name:string,rid:string){requireRole(a,'seller');return tx(async db=>{const s=(await db.query("INSERT INTO sellers(owner_id,name) VALUES($1,$2) ON CONFLICT(owner_id) DO NOTHING RETURNING *",[a.id,name])).rows[0];if(!s)fail(409,'SELLER_EXISTS','Seller already enrolled');await audit(db,a.id,'seller.enroll',s.id,rid);return s})}
export async function listSellers(a:Actor){requireRole(a,'admin');return (await pool.query('SELECT id,name,status,commission_bps FROM sellers ORDER BY name')).rows}
export async function sellerStatus(a:Actor,id:string,status:string,rid:string){requireRole(a,'admin');return tx(async db=>{const s=(await db.query('UPDATE sellers SET status=$2 WHERE id=$1 RETURNING id,name,status',[id,status])).rows[0];if(!s)fail(404,'NOT_FOUND','Seller not found');await audit(db,a.id,'seller.status',id,rid);return s})}
export async function dashboard(a:Actor){
 requireRole(a,'admin');
 return (await pool.query(`SELECT (SELECT count(*)::int FROM sellers WHERE status='approved') sellers,(SELECT count(*)::int FROM products WHERE active) products,(SELECT count(*)::int FROM orders) orders,(SELECT COALESCE(sum(total_cents),0)::bigint FROM orders WHERE status IN ('paid','partially_shipped','shipped','delivered')) revenue_cents,(SELECT COALESCE(sum(reserved),0)::int FROM inventory) reserved`)).rows[0]
}
