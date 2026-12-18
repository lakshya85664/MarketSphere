from collections import Counter
from typing import Annotated
from decimal import Decimal, ROUND_DOWN
import os
from fastapi import FastAPI, Header, HTTPException, Depends
from pydantic import BaseModel, Field
import hmac

app=FastAPI(title='MarketSphere Pricing & Recommendation',version='0.1.0')
def authorize(x_internal_key:Annotated[str|None,Header()]=None):
    expected=os.environ.get('INTERNAL_KEY','')
    if not expected or not x_internal_key or not hmac.compare_digest(expected,x_internal_key):
        raise HTTPException(401,'Invalid internal credentials')
@app.get('/health')
def health():return {'status':'healthy'}
@app.get('/ready')
def ready():return {'status':'ready'}
class Item(BaseModel):
    id:str=Field(min_length=1,max_length=100)
    category:str=Field(min_length=1,max_length=50)
    available:int=Field(ge=0)
class Recommendation(BaseModel):
    items:list[Item]=Field(max_length=1000)
    history:list[str]=Field(default_factory=list,max_length=100)
class Suggested(BaseModel):
    id:str
    reason:str
class SuggestedResponse(BaseModel):
    items:list[Suggested]
@app.post('/recommend',response_model=SuggestedResponse,dependencies=[Depends(authorize)])
def recommend(req:Recommendation):
    history=Counter(req.history)
    ranked=sorted((x for x in req.items if x.available>0),key=lambda x:(-history[x.category],-x.available,x.id))
    return {'items':[{'id':x.id,'reason':'Matches browsing category' if history[x.category] else 'In-stock popularity fallback'} for x in ranked[:4]]}
class Price(BaseModel):
    unit_cents:int=Field(gt=0,le=100_000_000)
    quantity:int=Field(gt=0,le=10000)
    promotion_percent:int=Field(ge=0,le=50)
    commission_bps:int=Field(ge=0,le=10000)
@app.post('/price',dependencies=[Depends(authorize)])
def price(req:Price):
    subtotal=req.unit_cents*req.quantity
    discount=subtotal*req.promotion_percent//100
    commission=(subtotal-discount)*req.commission_bps//10000
    return {'subtotal_cents':subtotal,'discount_cents':discount,'total_cents':subtotal-discount,'commission_cents':commission,'net_cents':subtotal-discount-commission}
class FeedItem(BaseModel):
    sku:str=Field(min_length=2,max_length=40)
    title:str=Field(min_length=2,max_length=100)
    category:str=Field(min_length=2,max_length=50)
    price:Decimal=Field(gt=0,le=1000000)
class Feed(BaseModel):
    records:list[FeedItem]=Field(max_length=5000)
@app.post('/feed/normalize',dependencies=[Depends(authorize)])
def feed(req:Feed):
    result={}
    duplicates=0
    for row in req.records:
        sku=row.sku.strip().upper()
        if sku in result:duplicates+=1;continue
        result[sku]={'sku':sku,'name':' '.join(row.title.split()),'category':row.category.strip().title(),'price_cents':int((row.price*100).quantize(Decimal(1),rounding=ROUND_DOWN))}
    return {'items':list(result.values()),'duplicates':duplicates,'processed':len(result)}
