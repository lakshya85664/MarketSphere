import jwt from 'jsonwebtoken';
import {createHash,randomBytes} from 'node:crypto';
import {pool,tx,fail} from './db.js';
import type {Request,Response,NextFunction} from 'express';
export type Actor={id:string,role:string,display_name:string,email:string};
export type Authed=Request & {actor:Actor,sessionId:string,requestId:string};
const secret=()=>{const s=process.env.JWT_SECRET;if(!s||s.length<32)throw Error('JWT_SECRET must be at least 32 characters');return s};
const hash=(s:string)=>createHash('sha256').update(s).digest('hex');
const token=(actor:Actor,sid:string)=>jwt.sign({sub:actor.id,sid},secret(),{expiresIn:'20m',issuer:'marketsphere',algorithm:'HS256'});
export async function login(email:string,password:string){
 const actor=(await pool.query('SELECT id,email,role,display_name FROM users WHERE email=$1 AND password_hash=crypt($2,password_hash)',[email.toLowerCase(),password])).rows[0] as Actor|undefined;
 if(!actor)return fail(401,'INVALID_CREDENTIALS','Invalid email or password');
 const refresh=randomBytes(32).toString('hex');
 const sid=(await pool.query("INSERT INTO sessions(user_id,refresh_hash,expires_at) VALUES($1,$2,now()+interval '7 days') RETURNING id",[actor.id,hash(refresh)])).rows[0].id;
 return {user:actor,accessToken:token(actor,sid),refreshToken:refresh};
}
export async function refresh(raw:string){
 return tx(async db=>{
 const found=(await db.query('SELECT s.id AS sid,u.id,u.email,u.role,u.display_name FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.refresh_hash=$1 AND s.revoked_at IS NULL AND s.expires_at>now() FOR UPDATE OF s',[hash(raw)])).rows[0];
 if(!found)return fail(401,'INVALID_SESSION','Session expired or revoked');
 const refreshToken=randomBytes(32).toString('hex');await db.query('UPDATE sessions SET refresh_hash=$1 WHERE id=$2',[hash(refreshToken),found.sid]);
 const {sid,...user}=found;return {user,accessToken:token(user,sid),refreshToken};
 })
}
export async function authenticate(req:Request,res:Response,next:NextFunction){
 try{
 const authorization=req.headers.authorization;if(!authorization?.startsWith('Bearer '))return fail(401,'UNAUTHENTICATED','Sign in first');
 let claims:jwt.JwtPayload;try{claims=jwt.verify(authorization.slice(7),secret(),{algorithms:['HS256'],issuer:'marketsphere'}) as jwt.JwtPayload}catch{return fail(401,'INVALID_TOKEN','Invalid or expired token')}
 const a=(await pool.query('SELECT u.id,u.email,u.role,u.display_name FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.id=$1 AND u.id=$2 AND s.revoked_at IS NULL AND s.expires_at>now()',[claims.sid,claims.sub])).rows[0];
 if(!a)return fail(401,'INVALID_SESSION','Session revoked');
 Object.assign(req,{actor:a,sessionId:claims.sid});next()
 }catch(e){next(e)}
}
export function requireRole(actor:Actor,...roles:string[]){if(!roles.includes(actor.role))fail(403,'FORBIDDEN','Role not permitted')}
