from pathlib import Path
import subprocess as sp, socket, secrets, json, urllib.request, time, re, os
root=Path(__file__).resolve().parent
os.chdir(root)
compose=Path('compose.yaml')
verify=Path('verify_batch01.py')
env=Path('.env')
cfg=compose.read_text()
assert 'name: marketsphere' in cfg and 'marketsphere-api:batch01' in cfg and root.name.lower()=='marketsphere', 'Run in MarketSphere Batch 01'
def run(*args,body=None):
    return sp.run(['docker','compose','-p','marketsphere',*args],input=body,text=True,check=True,stdout=sp.PIPE).stdout.strip()
def free(port):
    with socket.socket() as s:
        try:s.bind(('127.0.0.1',port));return True
        except OSError:return False
match=re.search(r'127\.0\.0\.1:(\d+):80"',cfg)
old=int(match[1])
port=old if old!=8084 else next(p for p in range(18084,18184) if free(p))
v=verify.read_text()
assert '127.0.0.1:'+str(old)+'/' in v
assert run('exec','-T','postgres','psql','-U','marketsphere','-d','marketsphere','-Atc','SELECT current_database()')=='marketsphere'
compose.write_text(cfg.replace(f'127.0.0.1:{old}:80"',f'127.0.0.1:{port}:80"'))
verify.write_text(v.replace(f'127.0.0.1:{old}/',f'127.0.0.1:{port}/'))
for f in ['README.md','web/playwright.config.ts']:
    path=Path(f)
    if path.exists():path.write_text(path.read_text(encoding='utf8').replace('localhost:'+str(old),'localhost:'+str(port)),encoding='utf8')
run('config','--quiet')
print('Starting only the MarketSphere proxy on',port,flush=True)
run('up','-d','--no-deps','--no-build','--wait','proxy')
base=f'http://127.0.0.1:{port}'
opener=urllib.request.build_opener(urllib.request.ProxyHandler({}))
def get(url,body=None):
    req=urllib.request.Request(base+url,data=json.dumps(body).encode() if body else None,headers={'Content-Type':'application/json'})
    with opener.open(req,timeout=10) as r:return json.load(r)['data']
health=get('/health')
assert health.get('service')=='marketsphere-api'
products=get('/api/v1/catalog')
assert isinstance(products,list) and any(x.get('code','').startswith('MS-') for x in products)
password='Demo-'+secrets.token_hex(12)
new,n=re.subn(r'(?m)^DEMO_PASSWORD=.*$', 'DEMO_PASSWORD='+password,env.read_text())
assert n==1
emails=','.join("'"+name+"@marketsphere.demo'" for name in ['customer','customer2','seller','vendor','warehouse','support','admin'])
sql=f"""BEGIN;
UPDATE users SET password_hash=crypt('{password}',gen_salt('bf',10)) WHERE email IN ({emails});
UPDATE sessions SET revoked_at=now() WHERE revoked_at IS NULL AND user_id IN (SELECT id FROM users WHERE email IN ({emails}));
COMMIT;
"""
run('exec','-T','postgres','psql','-q','-v','ON_ERROR_STOP=1','-U','marketsphere','-d','marketsphere',body=sql)
env.write_text(new)
assert get('/api/v1/auth/login',{'email':'customer@marketsphere.demo','password':password})['user']['role']=='customer'
with opener.open(base+'/',timeout=10) as r:assert b'MarketSphere' in r.read()
out=Path('evidence/batch01')
out.mkdir(parents=True,exist_ok=True)
(out/'container_status_after_repair.txt').write_text(run('ps'))
(out/'gateway_repair.json').write_text(json.dumps(dict(base=base,health=health,catalog_count=len(products),storefront=200,login=200),indent=2))
print('PASS - MarketSphere gateway, catalog, storefront and login:',base)
print('Demo password rotated. Read DEMO_PASSWORD in .env privately.')
