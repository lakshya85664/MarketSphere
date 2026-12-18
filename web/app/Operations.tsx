'use client'
import {useState,useRef} from 'react'
import {useQuery} from '@tanstack/react-query'
type Line={id:string,order_id:string,name:string,qty:number,shipped_qty:number,status:string,tracking:string,return_status:string,state:string,rating:number,net_cents:string,payable:string}
type Reply={id:string,mode:string,answer:string}
type Props={role:string,api:<T>(u:string,o?:RequestInit,a?:boolean)=>Promise<T>,action:(fn:()=>Promise<void>)=>Promise<void>,busy:boolean,assistant:boolean}
export default function Operations({role,api,action,busy,assistant}:Props){
 const [history,setHistory]=useState<(Reply&{q:string})[]>([]),[pending,setPending]=useState(false),[note,setNote]=useState('')
 const stop=useRef<AbortController|null>(null)
 const lines=useQuery({queryKey:['lines',role],queryFn:()=>api<Line[]>('/lines',{},true),enabled:!assistant})
 if(assistant)return <section className="recommend"><h2 className="text-2xl font-bold">Shopping assistant</h2><p className="muted my-3">Search by product or category. Suggestions use current catalog records. Use synthetic information only.</p>
 {history.map(x=><article className="p-4 rounded-xl bg-green-50 mb-4" key={x.id}><b>{x.q}</b><p className="my-2">{x.answer}</p><small>{x.mode}</small> <button className="secondary" onClick={()=>{const feedback=prompt('Feedback or correction');if(feedback)action(async()=>{await api('/feedback/'+x.id,{method:'POST',body:JSON.stringify({feedback})},true);setNote('Feedback saved')})}}>Correct answer</button></article>)}
 <form onSubmit={async e=>{e.preventDefault();const f=e.currentTarget,q=String(new FormData(f).get('question'));const ctrl=new AbortController();stop.current=ctrl;setPending(true);setNote('Checking current availability…')
 try{const reply=await api<Reply>('/assistant',{method:'POST',body:JSON.stringify({question:q}),signal:ctrl.signal},true);setHistory(h=>[...h,{...reply,q}]);f.reset();setNote('')}catch{setNote(ctrl.signal.aborted?'Cancelled':'Assistant unavailable. You can still use Discover.')}finally{setPending(false)}}}>
 <label>Find a product<input required minLength={2} maxLength={300} name="question" placeholder="Show me a desk lamp"/></label><button className="primary" disabled={pending}>Search catalog</button>{pending&&<button type="button" className="secondary" onClick={()=>stop.current?.abort()}>Cancel</button>}<p role="status">{note}</p></form></section>
 return <section><h2 className="text-2xl font-bold mb-4">Fulfillment &amp; returns</h2>
 {lines.error?.message|| (lines.isLoading?'Loading…':!lines.data?.length?'No order lines yet.':'')}
 <div className="grid gap-4">{lines.data?.map(l=>{
 function control(a:string,label:string){
 return <button className="secondary" disabled={busy} onClick={()=>{
 const reason=['review','confirm','return'].includes(a)?prompt(a==='review'?'Review text':'Reason for returning this line'):undefined
 if(reason===null)return
 const value=a==='review'?Number(prompt('Stars (1–5)','5')):1
 if(['refund','settle','confirm','approve','deliver'].includes(a)&&!confirm(label+' — '+l.name+'?'))return
 action(async()=>{await api('/lines/'+l.id,{method:'POST',headers:{'Idempotency-Key':crypto.randomUUID()},body:JSON.stringify({action:a,value,reason})},true)})
 }}>{label}</button>}
 const admin=role==='admin',done=l.status==='delivered',open=!l.net_cents&&!l.return_status
 return <article key={l.id} className="recommend"><div className="flex flex-wrap justify-between gap-3"><b>{l.name} · #{l.order_id.slice(0,8)}</b><strong>₹{(Number(l.payable)/100).toFixed(2)}</strong></div>
 <p className="my-3 text-sm break-all">{l.status.replaceAll('_',' ')} · {l.shipped_qty}/{l.qty} shipped {l.tracking&&' · '+l.tracking} {l.return_status&&' · Return '+l.return_status} {l.net_cents&&' · Settled'}</p>
 <div className="inline-actions">
 {(admin||role==='warehouse')&&(['paid','partially_shipped'].includes(l.status)&&l.shipped_qty<l.qty?control('ship','Ship one unit'):l.status==='shipped'?control('deliver','Mark delivered'):null)}
 {role==='customer'&&done&&<>{!l.rating&&control('review','Write review')}{open&&<>{control('return','Request return')}{l.state==='pending'?<>{control('confirm','Confirm proposed return')}{control('decline','Decline')}</>:control('suggest','Prepare return proposal')}</>}</>}
 {(admin||role==='support')&&l.return_status==='requested'&&<>{control('approve','Approve return')}{control('reject','Reject')}</>}
 {admin&&l.return_status==='approved'&&control('refund','Refund & restock')}
 {admin&&done&&!l.net_cents&&(!l.return_status||l.return_status==='rejected')&&control('settle','Settle & close returns')}
 {role==='seller'&&l.net_cents&&<b>Net ₹{(Number(l.net_cents)/100).toFixed(2)}</b>}
 </div></article>})}</div></section>
}
