from pathlib import Path
import secrets
p=Path(__file__).resolve().parent/'.env'
if not p.exists():
    values={'POSTGRES_PASSWORD':secrets.token_hex(24),'JWT_SECRET':secrets.token_hex(32),'DEMO_PASSWORD':'Demo-'+secrets.token_hex(5),'WEBHOOK_SECRET':secrets.token_hex(32),'INTERNAL_KEY':secrets.token_hex(32),'DEMO_MODE':'true'}
    p.write_text('\n'.join(f'{k}={v}' for k,v in values.items())+'\n',encoding='utf-8')
    print('Created isolated MarketSphere .env. Demo password:',values['DEMO_PASSWORD'])
else:
    print('Existing .env preserved. Read DEMO_PASSWORD locally with: findstr DEMO_PASSWORD .env')
