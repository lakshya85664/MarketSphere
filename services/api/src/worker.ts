import {expireOrders} from './commerce.js';
import {pool} from './db.js';
import {createClient} from 'redis';
let running=true;
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>{running=false});
const redis=createClient({url:process.env.REDIS_URL});redis.on('error',()=>console.warn('Redis degraded'));
try{await redis.connect()}catch{console.warn('Redis unavailable; expiry remains database-driven')}
while(running){
 try{let count=0;while(count<50&&await expireOrders())count++;if(redis.isReady)await redis.set('marketsphere:worker:heartbeat',new Date().toISOString(),{EX:60});if(count)console.log(JSON.stringify({event:'reservation_expiry',count}))}
 catch(e){console.error(JSON.stringify({event:'reservation_expiry_failure'}))}
 await new Promise(r=>setTimeout(r,5000));
}
if(redis.isOpen)await redis.quit();await pool.end()
