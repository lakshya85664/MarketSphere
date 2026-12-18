import {it,expect} from 'vitest'
import request from 'supertest'
import {randomUUID} from 'node:crypto'
import {readFile} from 'node:fs/promises'
it('sandbox incidents, queue integrity and recovery',async()=>{
 const url=process.env.TEST_DATABASE_URL
 if(!url||new URL(url).pathname!=='/marketsphere_test')throw Error('Require isolated test database')
 process.env.DATABASE_URL=url
 process.env.DEMO_MODE='true'
 process.env.DEMO_PASSWORD='Fixture-only-'+randomUUID()
 process.env.JWT_SECRET=randomUUID()
 process.env.WEBHOOK_SECRET=randomUUID()
 const {pool,migrate}=await import('../src/db.js')
 try{
 await migrate()
 await pool.query(await readFile(new URL('./005.sql',import.meta.url),'utf8'))
 const {app}=await import('../src/app.js')
 const {signature}=await import('../src/extend.js')
 const {seed}=await import('../src/seed.js')
 await seed()
 const uid=randomUUID()
 await pool.query("insert into users(id,email,display_name,password_hash,role) values($1,$2,'Fixture',crypt($3,gen_salt('bf')),'customer')",[uid,uid+'@marketsphere.demo',process.env.DEMO_PASSWORD])
 const login=await request(app).post('/api/v1/auth/login').send({email:uid+'@marketsphere.demo',password:process.env.DEMO_PASSWORD})
 const auth={Authorization:'Bearer '+login.body.data.accessToken}
 const sku=(await pool.query("select id from skus where code='MS-LAMP'")).rows[0].id
 const put=()=>request(app).put('/api/v1/cart/'+sku).set(auth).send({qty:1})
 const checkout=()=>request(app).post('/api/v1/checkout').set(auth).set('Idempotency-Key',randomUUID()).send({})
 await put()
 await pool.query('update inventory set on_hand=reserved where sku_id=$1',[sku])
 expect((await checkout()).status).toBe(409)
 await pool.query('update inventory set on_hand=reserved+5 where sku_id=$1',[sku])
 const o=(await checkout()).body.data
 const line=(await pool.query('select id from order_lines where order_id=$1',[o.id])).rows[0].id
 const event={event:randomUUID(),kind:'payment' as 'payment'|'ship'|'deliver',timestamp:Date.now(),resource:o.id,value:Number(o.total_cents)+1}
 const send=(valid=true)=>request(app).post('/api/v1/callbacks').set('X-Signature',valid?signature(event).toString('hex'):'00').send(event)
 expect((await send()).status).toBe(409)
 expect((await pool.query('select * from payments where order_id=$1',[o.id])).rowCount).toBe(0)
 event.value--
 expect((await send()).status).toBe(200)
 expect((await send()).body.data.duplicate).toBe(true)
 event.event=randomUUID()
 expect((await send()).status).toBe(200)
 const queue=await pool.query('select q.* from receipt_queue q join payments p on p.id=q.id where p.order_id=$1',[o.id])
 expect(queue.rowCount).toBe(1)
 expect(queue.rows[0].payload.amount_paise).toBe(event.value)
 Object.assign(event,{kind:'ship',event:randomUUID(),resource:line,value:1})
 expect((await send(false)).status).toBe(401)
 expect((await pool.query('select shipped_qty from order_lines where id=$1',[line])).rows[0].shipped_qty).toBe(0)
 expect((await send()).status).toBe(200)
 expect((await send()).body.data.duplicate).toBe(true)
 Object.assign(event,{kind:'deliver',event:randomUUID()})
 expect((await send()).status).toBe(200)
 expect((await pool.query('select status from orders where id=$1',[o.id])).rows[0].status).toBe('delivered')
 const plan=await pool.query("explain (analyze,format json) select id from products where name ilike '%lamp%' limit 24")
 console.log(JSON.stringify({queueRows:queue.rowCount,staleStock:409,paymentMismatch:409,badShippingSignature:401,correctedDelivery:'delivered',plan:plan.rows}))
 }finally{await pool.end()}
},30000)
