import pg from 'pg';
import {readFile} from 'node:fs/promises';
export const pool=new pg.Pool({connectionString:process.env.DATABASE_URL, max:12});
export type DB=pg.PoolClient;
export class Fault extends Error {constructor(public status:number,public code:string,message:string){super(message)}}
export const fail=(status:number,code:string,message:string):never=>{throw new Fault(status,code,message)};
export async function tx<T>(work:(db:DB)=>Promise<T>):Promise<T>{
 const db=await pool.connect();try{await db.query('BEGIN');const result=await work(db);await db.query('COMMIT');return result}catch(e){await db.query('ROLLBACK');throw e}finally{db.release()}
}
export async function migrate(){let sql:string;try{sql=await readFile(new URL('../database/001.sql',import.meta.url),'utf8')}catch{sql=await readFile(new URL('../../../database/001.sql',import.meta.url),'utf8')}await pool.query(sql);await pool.query(await readFile(new URL(sqlPath(),import.meta.url),"utf8"));await pool.query(await readFile(new URL(sqlPath().replace("003","004"),import.meta.url),"utf8"))}
export async function audit(db:DB,actor:string|null,action:string,id:string,requestId:string){await db.query('INSERT INTO audit_events(actor_id,action,resource_id,request_id) VALUES($1,$2,$3,$4)',[actor,action,id,requestId])}
function sqlPath(){return process.cwd()==='/app'?'../database/003.sql':'../../../database/003.sql'}
