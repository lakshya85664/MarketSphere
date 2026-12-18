// Offline sandbox. Implements only signed receipt PUT/GET and bucket HEAD.
import http from 'node:http'
import fs from 'node:fs'
import {createHash,createHmac,timingSafeEqual} from 'node:crypto'
const sha=x=>createHash('sha256').update(x).digest('hex')
const mac=(key,data)=>createHmac('sha256',key).update(data).digest()
const dir=process.env.RECEIPT_DIR||'/data'
http.createServer(async(req,res)=>{
 const end=(code,data='')=>{res.writeHead(code);res.end(data)}
 try{
 const path=req.url,method=req.method
 if(!/^\/marketsphere-receipts(?:\/[a-f0-9-]{36}\.json)?$/.test(path))return end(404)
 const stamp=req.headers['x-amz-date']||'',day=stamp.slice(0,8)
 const when=Date.parse(stamp.replace(/^(....)(..)(..)T(..)(..)(..)Z$/,'$1-$2-$3T$4:$5:$6Z'))
 if(!Number.isFinite(when)||Math.abs(Date.now()-when)>300000)return end(403)
 let body=''
 for await(const chunk of req){body+=chunk;if(body.length>16384)return end(413)}
 const hash=sha(body),scope=day+'/us-east-1/s3/aws4_request',names='host;x-amz-content-sha256;x-amz-date'
 const canonical=[method,path,'','host:'+req.headers.host+'\nx-amz-content-sha256:'+hash+'\nx-amz-date:'+stamp+'\n',names,hash].join('\n')
 const key=[day,'us-east-1','s3','aws4_request'].reduce((k,s)=>mac(k,s),Buffer.from('AWS4'+process.env.STORAGE_KEY))
 const signed=mac(key,['AWS4-HMAC-SHA256',stamp,scope,sha(canonical)].join('\n')).toString('hex')
 const expected=Buffer.from('AWS4-HMAC-SHA256 Credential=mslocal/'+scope+', SignedHeaders='+names+', Signature='+signed)
 const got=Buffer.from(req.headers.authorization||'')
 if(got.length!==expected.length||!timingSafeEqual(got,expected)||hash!==req.headers['x-amz-content-sha256'])return end(403)
 if(path==='/marketsphere-receipts')return end(method==='HEAD'?200:405)
 const file=dir+'/'+path.split('/').pop()
 if(method==='PUT'){
 if(JSON.parse(body).sandbox!==true)return end(400)
 fs.writeFileSync(file+'.tmp',body);fs.renameSync(file+'.tmp',file);return end(200)
 }
 if(method==='GET')return fs.existsSync(file)?end(200,fs.readFileSync(file)):end(404)
 return end(405)
 }catch{return end(500)}
}).listen(9000,'0.0.0.0')
