import os
os.environ['INTERNAL_KEY']='test-only-key'
from fastapi.testclient import TestClient
from main import app
c=TestClient(app);h={'X-Internal-Key':'test-only-key'}
def test_health():assert c.get('/health').json()['status']=='healthy'
def test_auth():assert c.post('/recommend',json={'items':[]}).status_code==401
def test_empty():assert c.post('/recommend',headers=h,json={'items':[]}).json()=={'items':[]}
def test_recommend():
    d={'items':[{'id':'a','category':'Lighting','available':2},{'id':'b','category':'Books','available':10},{'id':'c','category':'Lighting','available':0}],'history':['Lighting']}
    r=c.post('/recommend',headers=h,json=d).json()
    assert [x['id'] for x in r['items']]==['a','b']
def test_pricing():
    r=c.post('/price',headers=h,json={'unit_cents':999,'quantity':2,'promotion_percent':10,'commission_bps':1000}).json()
    assert r['total_cents']==1799 and r['commission_cents']==179
def test_invalid_price():assert c.post('/price',headers=h,json={'unit_cents':0,'quantity':1,'promotion_percent':0,'commission_bps':0}).status_code==422
def test_feed():
    r=c.post('/feed/normalize',headers=h,json={'records':[{'sku':'a1','title':'Desk  Lamp','category':'home','price':'12.34'},{'sku':'A1','title':'Desk Lamp','category':'Home','price':'12.34'}]}).json()
    assert r['processed']==1 and r['duplicates']==1 and r['items'][0]['price_cents']==1234
