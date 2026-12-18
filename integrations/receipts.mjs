import pg from 'pg'
import {createHash,createHmac,randomUUID} from 'node:crypto'
import {setTimeout as delay} from 'node:timers/promises'
import fs from 'node:fs'
const pool=new pg.Pool({connectionString:process.env.DATABASE_URL,max:2,connectionTimeoutMillis:5000,query_timeout:6000})
const bucket='marketsphere-receipts'
const sha=x=>createHash('sha256').update(x).digest('hex')
const mac=(key,data)=>createHmac('sha256',key).update(data).digest()
async function object(method,key='',body=''){
 const host='objects:9000',path='/'+bucket+(key?'/'+key:'')
 const stamp=new Date().toISOString().replace(/[:-]|\.\d{3}/g,''),day=stamp.slice(0,8)
 const hash=sha(body),scope=day+'/us-east-1/s3/aws4_request'
 const names='host;x-amz-content-sha256;x-amz-date'
 const canonical=[method,path,'','host:'+host+'\nx-amz-content-sha256:'+hash+'\nx-amz-date:'+stamp+'\n',names,hash].join('\n')
 const signing=[day,'us-east-1','s3','aws4_request'].reduce((k,s)=>mac(k,s),Buffer.from('AWS4'+process.env.STORAGE_KEY))
 const signature=mac(signing,['AWS4-HMAC-SHA256',stamp,scope,sha(canonical)].join('\n')).toString('hex')
 const headers={'x-amz-date':stamp,'x-amz-content-sha256':hash,Authorization:'AWS4-HMAC-SHA256 Credential=mslocal/'+scope+', SignedHeaders='+names+', Signature='+signature}
 return fetch('http://'+host+path,{method,headers,body:method==='PUT'?body:undefined,signal:AbortSignal.timeout(5000),redirect:'error'})
}
async function archive(id,payload){
 if(!/^[a-f0-9-]{36}$/.test(id)||payload.sandbox!==true)throw Error('invalid')
 const key=id+'.json',body=JSON.stringify(payload)
 const head=await object('HEAD')
 if(head.status===404){const create=await object('PUT');if(!create.ok&&create.status!==409)throw Error('bucket')}
 else if(!head.ok)throw Error('storage')
 if(!(await object('PUT',key,body)).ok)throw Error('upload')
 const read=await object('GET',key)
 if(!read.ok||await read.text()!==body)throw Error('checksum')
 return sha(body)
}
async function mail(id,payload){
 const r=await fetch('http://mail:8025/api/v1/send',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({From:{Email:'orders@marketsphere.test'},To:[{Email:'customer@marketsphere.test'}],Subject:'Sandbox receipt '+id,Text:'Synthetic transaction only. INR '+(Number(payload.amount_paise)/100).toFixed(2)+' paid. Receipt '+id}),signal:AbortSignal.timeout(5000)})
 if(!r.ok)throw Error('mail')
}
async function tick(){
 await pool.query("update receipt_queue set status='uncertain',issue='interrupted' where status='working' and updated<now()-interval '2 minutes'")
 const job=(await pool.query(`update receipt_queue set status='working',updated=now(),attempts=attempts+1 where id=(select id from receipt_queue where status='pending' and available<=now() order by available limit 1 for update skip locked) returning *`)).rows[0]
 if(!job)return
 let sending=false
 try{
 await archive(job.id,job.payload)
 sending=true
 await mail(job.id,job.payload)
 await pool.query("update receipt_queue set status='sent',updated=now(),issue=null where id=$1",[job.id])
 }catch{
 const state=sending?'uncertain':job.attempts>=4?'failed':'pending'
 await pool.query("update receipt_queue set status=$2,issue=$3,updated=now(),available=now()+interval '10 seconds'*attempts where id=$1",[job.id,state,sending?'mail':'archive'])
 }
}
if(process.argv.includes('--probe')){
 const id=randomUUID(),sample={sandbox:true,amount_paise:12345,probe:id}
 let checksum
 for(let i=0;i<15;i++){try{checksum=await archive(id,sample);break}catch{await delay(2000)}}
 if(!checksum)throw Error('Storage probe failed')
 await mail(id,sample)
 let found=false
 for(let i=0;i<12;i++){
 const response=await fetch('http://mail:8025/api/v1/messages',{signal:AbortSignal.timeout(5000)})
 if(response.ok&&(await response.text()).includes(id)){found=true;break}
 await delay(500)
 }
 if(!found)throw Error('Mail lookup failed')
 console.log(JSON.stringify({probe:id,checksum,mail:'captured',object:'verified'}))
 await pool.end()
}else{
 for(;;){try{await tick();fs.writeFileSync('/tmp/receipt-heartbeat','ok')}catch{console.error('Receipt queue unavailable')}await delay(4000)}
}
