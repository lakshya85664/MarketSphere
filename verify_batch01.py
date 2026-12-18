"""Single grouped verification; does not touch other Compose projects."""
from pathlib import Path
import subprocess, sys, urllib.request, json
root=Path(__file__).resolve().parent
out=root/'evidence'/'batch01';out.mkdir(parents=True,exist_ok=True)
jobs=[
 ('container_status',['docker','compose','ps']),
 ('api_typecheck',['docker','compose','exec','-T','api','npm','run','typecheck']),
 ('api_integration_tests',['docker','compose','exec','-T','api','npm','test']),
 ('python_tests',['docker','compose','exec','-T','recommendation','python','-m','pytest','-q']),
 ('web_typecheck',['docker','compose','exec','-T','web','npm','run','typecheck']),
]
failed=False
for name,cmd in jobs:
    print('\n===',name,'===',flush=True)
    result=subprocess.run(cmd,cwd=root,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True,encoding='utf-8',errors='replace')
    (out/(name+'.txt')).write_text(result.stdout,encoding='utf-8')
    print(result.stdout[-4000:])
    print('Exit code:',result.returncode)
    failed|=result.returncode!=0
smoke={}
for name,url in [('gateway','http://127.0.0.1:18084/health'),('storefront','http://127.0.0.1:18084/'),('catalog','http://127.0.0.1:18084/api/v1/catalog'),('api_ready','http://127.0.0.1:4400/ready'),('recommendation','http://127.0.0.1:8400/health')]:
    try:
        with urllib.request.urlopen(url,timeout=10) as response:
            smoke[name]={'status':response.status,'ok':response.status==200}
            if name!='storefront':smoke[name]['response']=json.loads(response.read())
    except Exception as e:smoke[name]={'ok':False,'error':str(e)};failed=True
(out/'smoke.json').write_text(json.dumps(smoke,indent=2),encoding='utf-8')
print('\nSMOKE:',{k:v.get('status',v.get('error')) for k,v in smoke.items()})
print('Batch 01 verification:', 'FAIL — inspect evidence' if failed else 'PASS')
sys.exit(1 if failed else 0)
