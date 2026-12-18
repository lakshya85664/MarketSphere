import {tx} from './db.js';
const data=[
 ['seller','Studio North','Essential Desk Lamp','Lighting','A warm, dimmable desk light for focused work.','lamp','MS-LAMP','Charcoal',249900,14],
 ['seller','Studio North','Everyday Canvas Tote','Accessories','A durable natural canvas carryall with internal pocket.','bag','MS-TOTE','Sand',79900,28],
 ['seller','Studio North','Acoustic Headphones','Electronics','Wireless listening with soft cushions and travel case.','headphones','MS-HEAD','Slate',399900,9],
 ['vendor','Field & Loom','Ceramic Pour Set','Home','Hand-finished ceramic coffee accessories.','coffee','MS-POUR','Oat',129900,16],
 ['vendor','Field & Loom','Metro Daypack','Accessories','A compact, water-resistant daypack for daily travel.','backpack','MS-PACK','Olive',219900,11],
 ['vendor','Field & Loom','Minimal Timepiece','Accessories','Minimal dial and comfortable woven strap.','watch','MS-WATCH','Black',319900,1]
] as const;
export async function seed(){
 const pass=process.env.DEMO_PASSWORD;if(!pass)return;
 await tx(async db=>{
  const accounts=[['customer','customer','Aarav Shah'],['customer2','customer','Mira Rao'],['seller','seller','Studio North'],['vendor','seller','Field & Loom'],['warehouse','warehouse','Warehouse Team'],['support','support','Support Team'],['admin','admin','Platform Admin']];
  for(const [key,role,name] of accounts)await db.query('INSERT INTO users(email,password_hash,display_name,role) VALUES($1,crypt($2,gen_salt(\'bf\',10)),$3,$4) ON CONFLICT(email) DO NOTHING',[key+'@marketsphere.demo',pass,name,role]);
  await db.query("INSERT INTO warehouses(name) VALUES('Central Warehouse') ON CONFLICT DO NOTHING");
  await db.query("INSERT INTO discounts(code,percent,max_uses) VALUES('WELCOME10',10,100) ON CONFLICT DO NOTHING");
  for(const [key,vendor,name,cat,desc,visual,code,variant,price,stock] of data){
   const seller=(await db.query("INSERT INTO sellers(owner_id,name,status) SELECT id,$2,'approved' FROM users WHERE email=$1 ON CONFLICT(owner_id) DO UPDATE SET name=EXCLUDED.name RETURNING id",[key+'@marketsphere.demo',vendor])).rows[0].id;
   if((await db.query('SELECT 1 FROM skus WHERE code=$1',[code])).rowCount)continue;
   const product=(await db.query('INSERT INTO products(seller_id,name,description,category,visual) VALUES($1,$2,$3,$4,$5) RETURNING id',[seller,name,desc,cat,visual])).rows[0].id;
   const sku=(await db.query('INSERT INTO skus(product_id,code,variant,price_cents) VALUES($1,$2,$3,$4) RETURNING id',[product,code,variant,price])).rows[0].id;
   await db.query('INSERT INTO inventory(sku_id,warehouse_id,on_hand) SELECT $1,id,$2 FROM warehouses WHERE name=$3',[sku,stock,'Central Warehouse']);
   await db.query("INSERT INTO stock_ledger(sku_id,warehouse_id,delta_on_hand,delta_reserved,reason,event_key) SELECT $1,id,$2,0,'seed',$3 FROM warehouses WHERE name='Central Warehouse'",[sku,stock,'seed:'+code]);
  }
 })
}
