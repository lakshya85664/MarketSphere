from pathlib import Path
import secrets,subprocess as sp,json,hashlib,urllib.request,urllib.error,os,time,re
os.chdir(Path(__file__).resolve().parents[1])
cfg=Path('compose.yaml').read_text()
if 'name: marketsphere' not in cfg:raise RuntimeError('Wrong project')
port=re.search('127[.]0[.]0[.]1:([0-9]+):80"',cfg)[1]
out=Path('evidence/batch02b');out.mkdir(parents=True,exist_ok=True)
def dc(*args,**kw):
 return sp.run(['docker','compose','-p','marketsphere','exec','-T','postgres',*args],check=True,**kw)
def sql(db,q):
 return dc('psql','-U','marketsphere','-d',db,'-v','ON_ERROR_STOP=1','-Atc',q,stdout=sp.PIPE).stdout.decode().strip()
db='marketsphere'
if sql(db,'select current_database()')!=db:raise RuntimeError('Database mismatch')
backup=Path('backups');backup.mkdir(exist_ok=True)
tmp='ms_restore_'+secrets.token_hex(6)
dump=backup/(tmp+'.dump')
query="""select json_build_object('orders',(select count(*) from orders),'skus',(select count(*) from skus),'payments',(select count(*) from payments),'refunds',(select count(*) from refunds),'ledger',(select count(*) from stock_ledger),'bad_stock',(select count(*) from inventory where reserved>on_hand or reserved<0),'paid_paise',(select coalesce(sum(amount_cents),0) from payments),'bad_totals',(select count(*) from orders o where total_cents<>(select sum(payable) from line_values where order_id=o.id)))"""
before=json.loads(sql(db,query))
with dump.open('xb') as f:dc('pg_dump','-Fc','-U',db,'-d',db,stdout=f)
dc('createdb','-U',db,tmp)
try:
 with dump.open('rb') as f:dc('pg_restore','-U',db,'-d',tmp,'--exit-on-error','--no-owner',stdin=f)
 after=json.loads(sql(tmp,query))
 if before!=after or after['bad_stock'] or after['bad_totals']:raise RuntimeError('Restore check mismatch. Check concurrent activity or ledger before retry.')
finally:dc('dropdb','-U',db,tmp)
(out/'restore.json').write_text(json.dumps(dict(counts=after,sha256=hashlib.sha256(dump.read_bytes()).hexdigest(),matched=True),indent=2))
print('Backup and isolated restore PASS')
base='http://127.0.0.1:'+port
opener=urllib.request.build_opener(urllib.request.ProxyHandler({}))
def api(path,data=None,token=None):
 headers={'Content-Type':'application/json'}
 if token:headers['Authorization']='Bearer '+token
 req=urllib.request.Request(base+'/api/v1/'+path,data=json.dumps(data).encode() if data is not None else None,headers=headers)
 return json.load(opener.open(req,timeout=15))['data']
pw=next(l.split('=',1)[1] for l in Path('.env').read_text().splitlines() if l.startswith('DEMO_PASSWORD='))
token=api('auth/login',dict(email='customer@marketsphere.demo',password=pw))['accessToken']
results=[]
try:
 for case in json.loads(Path('docs/golden.v1.json').read_text()):
  start=time.monotonic()
  reply=api('assistant',dict(question=case['question']),token)
  passed=case['expect'] in reply['answer'] and all(isinstance(reply.get(k),str) for k in ('id','answer','mode'))
  results.append(dict(case=case['question'],passed=passed,ms=round(1000*(time.monotonic()-start)),mode=reply['mode']))
finally:api('auth/logout',{},token)
(out/'evaluation.json').write_text(json.dumps(results,indent=2))
print('Evaluation',sum(x['passed'] for x in results),'/',len(results))
if not all(x['passed'] for x in results):raise RuntimeError('Review evidence/batch02b/evaluation.json and live SKU availability')
print('PASS - MarketSphere Batch 02B')
