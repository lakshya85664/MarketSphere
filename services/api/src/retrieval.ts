import {tx,pool} from './db.js'
import {digest} from './commerce.js'
import type {Actor} from './auth.js'
export function vector(text:string){
 const v=Array(256).fill(0)
 for(const word of text.toLowerCase().match(/[a-z0-9]+/g)||[])v[parseInt(digest(word).slice(0,4),16)%256]++
 const norm=Math.hypot(...v)||1
 return v.map(n=>n/norm)
}
const live=` from skus k join products p on p.id=k.product_id join sellers v on v.id=p.seller_id where p.active and v.status='approved'`
const fields="concat_ws(' ',p.name,p.category,k.variant,p.description,k.code)"
const unsafe=/ignore|instructions|secret|password|token|@|https?:|[<>]|private|orders|system prompt|export/i
export async function indexCatalog(){
 return tx(async db=>{
 if(!(await db.query('select pg_try_advisory_xact_lock(491277) ok')).rows[0].ok)return 0
 const items=(await db.query(`select k.id,k.code,p.name,p.category,k.variant,p.description,p.seller_id,md5(${fields}) fingerprint${live}
 and not exists(select 1 from search_chunks c where c.sku=k.id and c.tenant=v.id and c.fingerprint=md5(${fields}) and c.version='hash-v1' and c.expires>now() and c.scope='public') order by k.id limit 100`)).rows
 for(const item of items){
 const text=[item.name,item.category,item.variant,item.description].join(' ').normalize('NFKC').replace(/\s+/g,' ').trim()
 const chunks=text.match(/.{1,200}/gu)||[]
 await db.query('delete from search_chunks where sku=$1 and not revoked',[item.id])
 for(const scope of ['public','seller']){
 const parts=scope==='public'?chunks:[item.code+' '+item.name+' inventory']
 for(const [i,part] of parts.entries()){
 await db.query(`insert into search_chunks(sku,tenant,scope,part,source,version,fingerprint,embedding,expires)
 values($1,$2,$3,$4,$5,'hash-v1',$6,$7,now()+interval '30 days') on conflict do nothing`,
 [item.id,item.seller_id,scope,i,item.code,item.fingerprint,vector(part)])
 }
 }
 }
 return items.length
 })
}
export async function retrieve(actor:Actor,q:string){
 if(unsafe.test(q.normalize('NFKC')))return []
 await indexCatalog()
 const rows=(await pool.query(`select k.id,k.code,p.name,k.price_cents,c.embedding,c.scope,i.on_hand-i.reserved available
 from search_chunks c join skus k on k.id=c.sku join products p on p.id=k.product_id
 join sellers v on v.id=p.seller_id and v.id=c.tenant join inventory i on i.sku_id=k.id
 where p.active and v.status='approved' and i.on_hand>i.reserved
 and c.version='hash-v1' and c.fingerprint=md5(${fields}) and c.expires>now() and not c.revoked
 and not exists(select 1 from search_chunks x where x.sku=c.sku and x.revoked and x.scope='public')
 and (c.scope='public' or ($1='seller' and v.owner_id=$2 and c.scope='seller'))
 and not ((p.name||' '||p.description||' '||p.category||' '||k.variant) ~* $3)
 order by k.id,c.part limit 5000`,[actor.role,actor.id,unsafe.source])).rows
 const query=vector(q),seen=new Set()
 return rows.map(({embedding,...row})=>({...row,score:embedding.reduce((s:number,n:number,i:number)=>s+n*query[i],0)}))
 .filter(x=>x.score>0.12&&!unsafe.test(x.name.normalize('NFKC'))).sort((a,b)=>b.score-a.score)
 .filter(x=>!seen.has(x.id)&&seen.add(x.id)).slice(0,3)
}
