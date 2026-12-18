import json,re
from pathlib import Path
def save(file,data):
 Path('docs/'+file).write_text(json.dumps(data,indent=2,ensure_ascii=False)+'\n',encoding='utf8')
url='http://127.0.0.1:18084'
uid='11111111-1111-4111-8111-111111111111'
spec=dict(openapi='3.0.3',info=dict(title='MarketSphere commerce API',version='0.2.1'),servers=[dict(url=url)],paths={},components=dict(securitySchemes={'jwt':dict(type='http',scheme='bearer',bearerFormat='JWT'),'signature':dict(type='apiKey',name='X-Signature',**{'in':'header'})}))
collection=dict(info=dict(name='MarketSphere | local sandbox',schema='https://schema.getpostman.com/json/collection/v2.1.0/collection.json'),variable=[{'key':k,'value':v} for k,v in dict(base=url,email='customer@marketsphere.demo',password='',token='',refreshToken='',id=uid,sku=uid,signature='',key='replace-with-unique-operation-id').items()],item=[])
def schema(v):
 if type(v)==int:return {'type':'integer','format':'int64'}
 if isinstance(v,list):return {'type':'string','enum':v}
 return {'type':'string',**({'format':'uuid'} if v==uid else {})}
def add(method,path,name,roles='public',body=None,optional=(),key=False,query=(),sample=None):
 path=path if path.startswith('/') else '/api/v1/'+path
 params=[];headers=[]
 for i in re.findall(r'{(\w+)}',path):params.append({'name':i,'in':'path','required':True,'schema':schema(uid)})
 for i in query:params.append({'name':i,'in':'query','schema':schema(1 if i in ['limit','page'] else '')})
 if key:
  params.append({'name':'Idempotency-Key','in':'header','required':key==True,'description':'UUID required for ship and deliver. Reuse only for identical retry. Other keyed operations accept 8–100 characters.','schema':{'type':'string'}})
  headers.append(dict(key='Idempotency-Key',value='{{key}}'))
 signed=roles=='signed sandbox'
 if signed:headers.append(dict(key='X-Signature',value='{{signature}}'))
 elif roles!='public':headers.append(dict(key='Authorization',value='Bearer {{token}}'))
 code='201' if method=='POST' and path.split('/')[-1] in ['checkout','catalog','enroll'] else '200'
 op=dict(summary=name,description='Access — '+roles,parameters=params,security=[] if roles=='public' else [{'signature' if signed else 'jwt':[]}],responses={code:dict(description='Success',content={'application/json':{'schema':{'type':'object','properties':{'data':{}}},**({'example':{'data':sample}} if sample else {})}})})
 for c,m in [(400,'Invalid fields'),(401,'Missing or expired credentials, or invalid signature'),(403,'Role forbidden'),(404,'Record unavailable'),(409,'Invalid state or idempotency mismatch'),(429,'Rate limit exceeded'),(503,'Feature disabled')]:op['responses'][str(c)]={'description':m}
 req=dict(method=method,url='{{base}}'+re.sub(r'{(\w+)}',r'{{\1}}',path),header=headers)
 if body:
  fields={k:schema(v) for k,v in body.items()}
  example={k:v[0] if isinstance(v,list) else v for k,v in body.items()}
  required=[k for k in body if k not in optional]
  shape={'type':'object','properties':fields}
  if required:shape['required']=required
  op['requestBody']={'required':True,'content':{'application/json':{'schema':shape,'example':example}}}
  headers.append(dict(key='Content-Type',value='application/json'))
  req['body']={'mode':'raw','raw':json.dumps(example,indent=2)}
 spec['paths'].setdefault(path,{})[method.lower()]=op
 item=dict(name=name,request=req)
 if path.endswith(('/login','/refresh')):item['event']=[dict(listen='test',script=dict(type='text/javascript',exec=["if(pm.response.code===200){const d=pm.response.json().data;pm.collectionVariables.set('token',d.accessToken);pm.collectionVariables.set('refreshToken',d.refreshToken);}"]))]
 collection['item'].append(item)
add('GET','/health','Health',sample={'status':'healthy','service':'marketsphere-api'})
add('GET','/ready','Readiness')
add('POST','auth/login','Login • 25 requests/minute shared auth and payment limiter',body={'email':'{{email}}','password':'{{password}}'})
add('POST','auth/refresh','Rotate session',body={'refreshToken':'{{refreshToken}}'})
add('POST','auth/logout','Revoke session','all users')
add('GET','catalog','Browse SKUs',query=['q','category','page','limit'],sample=[dict(sku_id=uid,code='MS-LAMP',price_cents=249900,available=14)])
add('GET','recommendations','Category suggestions',query=['category'])
add('GET','cart','Read cart','customer')
add('PUT','cart/{sku}','Set quantity 0–99, zero removes','customer',dict(qty=1))
add('POST','checkout','Reserve cart for 15 minutes','customer',dict(discount='WELCOME10'),['discount'],True,sample=dict(id=uid,status='reserved',total_cents='224910'))
add('GET','orders','List visible orders','all users')
for a in ['pay','cancel']:add('POST','orders/{id}/'+a,a.title()+' reservation','customer')
add('GET','manage/catalog','Stock and variants','admin, warehouse, owning seller')
add('POST','manage/catalog','Publish product with initial SKU','approved seller',dict(name='Desk tray',description='Small tray',category='Home',code='MS-TRAY',variant='Oak',price_cents=79900,quantity=8))
add('POST','manage/stock/{sku}','Adjust stock','admin, warehouse, owning seller',dict(delta=1),key=True)
add('POST','manage/enroll','Enroll seller','seller',dict(name='New Studio'))
add('GET','admin/sellers','List sellers','admin')
add('PATCH','admin/sellers/{id}','Change seller status','admin',dict(status=['approved','suspended','pending']))
add('GET','admin/dashboard','View metrics','admin')
add('GET','lines','Fulfillment lines','all users, ownership scoped')
actions='ship deliver return approve reject refund review settle suggest confirm decline'.split()
add('POST','lines/{id}','Process order line','warehouse/admin ship or deliver, customer return/review/suggest/confirm/decline, support/admin approve/reject, admin refund/settle. Review, return and confirm require reason.',dict(action=actions,value=1,reason='Synthetic damaged item'),['value','reason'],'conditional')
for a in actions[1:]:
 item=json.loads(json.dumps(collection['item'][-1]));item['name']='Line • '+a
 item['request']['body']['raw']=json.dumps(dict(action=a,value=1,reason='Synthetic item review'))
 collection['item'].append(item)
add('POST','callbacks','HMAC-SHA256 on kind|event|resource|value|timestamp, Unix ms ±5 minutes, 100/min','signed sandbox',dict(kind=['payment','ship','deliver'],event=uid,resource=uid,value=249900,timestamp=1800000000000))
add('POST','assistant','Catalog assistant • 15/min','all users',dict(question='Show desk lamps'),sample=dict(answer='Essential Desk Lamp · Source MS-LAMP',mode='local matching',id=uid))
add('POST','feedback/{id}','Correct an answer','response owner',dict(feedback='Please include other colors'))
add('GET','ops/metrics','Assistant metrics for last 24 hours','admin')
save('openapi.json',spec);save('MarketSphere.postman_collection.json',collection)
print(sum(len(v) for v in spec['paths'].values()),'operations',len(collection['item']),'Postman requests')
