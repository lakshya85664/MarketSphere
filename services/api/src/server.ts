import {app} from './app.js';
import {pool} from './db.js';
import {seed} from './seed.js';
await seed();
const server=app.listen(4000,'0.0.0.0',()=>console.log('MarketSphere API listening on :4000'));
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>server.close(async()=>{await pool.end();process.exit(0)}))
