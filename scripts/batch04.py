from pathlib import Path
import os,subprocess as sp,secrets,json,sys
os.chdir(Path(__file__).resolve().parents[1])
if 'name: marketsphere' not in Path('compose.yaml').read_text() or not Path('database/004.sql').exists():sys.exit('Batch 03 required')
out=Path('evidence/batch04');out.mkdir(parents=True,exist_ok=True)
env=Path('.env')
if not any(x.startswith('MS_STORAGE_KEY=') for x in env.read_text().splitlines()):
 with env.open('a') as f:f.write('\nMS_STORAGE_KEY='+secrets.token_hex(24)+'\n')
def dc(*args,body=None,log=None):
 cmd=['docker','compose','-p','marketsphere','-f','compose.yaml','-f','compose.receipts.yaml',*args]
 if not log:sp.run(cmd,input=body,check=True);return
 res=sp.run(cmd,input=body,stdout=sp.PIPE,stderr=sp.STDOUT)
 (out/log).write_bytes(res.stdout)
 if res.returncode:
  print(res.stdout.decode(errors='replace')[-1400:])
  sys.exit('Failed. See '+log)
 print('PASS',log)
dc('config','--quiet')
if '--resume' not in sys.argv: dc('run','--rm','-T','--no-deps','-v','./integrations/incident.test.ts:/app/tests/incident.test.ts:ro','-v','./database/005.sql:/app/tests/005.sql:ro','api','npm','test','--','tests/incident.test.ts',log='incident.txt')
dc('up','-d','--wait','--no-deps','objects','mail')
dc('exec','-T','postgres','psql','-U','marketsphere','-d','marketsphere','-v','ON_ERROR_STOP=1',body=Path('database/005.sql').read_bytes())
dc('up','-d','--no-deps','--no-build','--wait','receipts')
dc('exec','-T','receipts','node','/app/receipts.mjs','--probe',log='receipt.txt')
dc('ps',log='services.txt')
print('PASS - MarketSphere Batch 04 | http://127.0.0.1:18084')
