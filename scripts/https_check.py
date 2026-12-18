import json,urllib.request as u,urllib.parse as p,sys,datetime
from pathlib import Path
base=sys.argv[1].rstrip('/')
url=p.urlsplit(base)
if url.scheme!='https' or not url.hostname or url.username or url.password or url.query or url.fragment or url.path:sys.exit('Supply the public HTTPS origin only')
result={'url':base,'api':base+'/api/v1','checked':datetime.datetime.now(datetime.timezone.utc).isoformat()}
for path in ['/health','/api/v1/catalog','/']:
 with u.urlopen(u.Request(base+path,headers={'ngrok-skip-browser-warning':'1'}),timeout=15) as r:
  if r.geturl()!=base+path or r.status!=200:sys.exit('Unexpected redirect/status')
  body=r.read(2000000)
  if path=='/health' and json.loads(body)['data']['service']!='marketsphere-api':sys.exit('Wrong API')
  if path.endswith('catalog') and not any(x['code'].startswith('MS-') for x in json.loads(body)['data']):sys.exit('Catalog check failed')
  if path=='/' and b'MarketSphere' not in body:sys.exit('Wrong storefront')
  result[path]=r.status
out=Path('evidence/release');out.mkdir(exist_ok=True,parents=True)
(out/'https.json').write_text(json.dumps(result,indent=2))
print('HTTPS PASS',base,base+'/api/v1')
