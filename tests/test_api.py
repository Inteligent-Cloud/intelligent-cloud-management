import os, tempfile, unittest, io, json, sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
tmp=tempfile.TemporaryDirectory()
os.environ['DATABASE_URL']='sqlite:///'+str(Path(tmp.name)/'test.db')
os.environ['CEO_INITIAL_PASSWORD']='InitialCEO-Test-123!'
os.environ['COOKIE_SECURE']='0'
import app
class Client:
 def __init__(self):self.cookie='';self.csrf=''
 def call(self,path,method='GET',data=None,csrf=True):
  b=json.dumps(data or {}).encode();env={'PATH_INFO':'/api/'+path,'REQUEST_METHOD':method,'CONTENT_LENGTH':str(len(b)),'wsgi.input':io.BytesIO(b),'HTTP_COOKIE':self.cookie,'HTTP_X_CSRF_TOKEN':self.csrf if csrf else '', 'REMOTE_ADDR':'127.0.0.1'};out={}
  def start(status,headers):out['status']=int(status.split()[0]);out['headers']=headers
  raw=b''.join(app.application(env,start))
  for k,v in out['headers']:
   if k=='Set-Cookie':self.cookie=v.split(';')[0]
  result=json.loads(raw)
  if isinstance(result,dict) and 'csrf' in result:self.csrf=result['csrf']
  return out['status'],result
 def signin(self,user,pwd):return self.call('login','POST',{'username':user,'password':pwd})
 def change(self,pwd,new):return self.call('password','POST',{'old':pwd,'new':new})
class Tests(unittest.TestCase):
 def test_end_to_end(self):
  app.init_db();ceo=Client()
  self.assertEqual(ceo.signin('ceo','wrong')[0],401)
  self.assertEqual(ceo.signin('ceo','InitialCEO-Test-123!')[0],200)
  self.assertEqual(ceo.call('records')[0],403)
  self.assertEqual(ceo.change('InitialCEO-Test-123!','NewCEO-Password-321!')[0],200)
  def user(username,role,unit):
   s,r=ceo.call('users','POST',{'username':username,'name':username,'role':role,'unit':unit,'password':'Temporary-123456!'})
   self.assertEqual(s,201,r);return r['id']
  sid=user('sales1','sales_employee',app.UNITS[1]);cid=user('cloud1','cloud_engineer',app.UNITS[2]);aid=user('accountant1','accountant',app.UNITS[0])
  sales=Client();self.assertEqual(sales.signin('sales1','Temporary-123456!')[0],200)
  self.assertEqual(sales.change('Temporary-123456!','Sales-New-123456!')[0],200)
  cloud=Client();cloud.signin('cloud1','Temporary-123456!');cloud.change('Temporary-123456!','Cloud-New-123456!')
  accountant=Client();accountant.signin('accountant1','Temporary-123456!');accountant.change('Temporary-123456!','Account-New-123456!')
  base={'category':'agenda','title':'Assigned sales task','unit':app.UNITS[1],'status':'Open','due':'2026-12-20','assigned_id':sid,'payload':{'priority':'High'}}
  s,r=ceo.call('records','POST',base);self.assertEqual(s,201,r);rid=r['id']
  self.assertEqual(len(sales.call('records')[1]),1);self.assertEqual(len(cloud.call('records')[1]),0)
  item=sales.call('records')[1][0]
  changed={**base,'status':'Needs review','version':item['version']}
  self.assertEqual(sales.call('records/'+rid,'PUT',changed)[0],200)
  self.assertEqual(sales.call('records/'+rid,'PUT',changed)[0],409)
  self.assertEqual(sales.call('records/'+rid,'PUT',{**changed,'version':2,'status':'Approved'})[0],403)
  self.assertEqual(cloud.call('records/'+rid,'PUT',changed)[0],404)
  self.assertEqual(ceo.call('records/'+rid,'PUT',{**changed,'version':2,'status':'Approved'})[0],200)
  self.assertEqual(sales.call('records/'+rid,'DELETE')[0],403)
  self.assertEqual(sales.call('users')[0],403);self.assertEqual(sales.call('audit')[0],403)
  finance={'category':'finance','title':'Recorded revenue','unit':app.UNITS[2],'status':'Recorded','due':'2026-12-19','payload':{'type':'Revenue','amount':1000}}
  self.assertEqual(sales.call('records','POST',finance)[0],403)
  self.assertEqual(accountant.call('records','POST',finance)[0],201)
  self.assertEqual(len(cloud.call('records')[1]),0)
  self.assertEqual(ceo.call('records','POST',base,False)[0],403)
  self.assertEqual(sales.call('records','POST',{**base,'unit':app.UNITS[2]})[0],403)
  self.assertEqual(ceo.call('users/'+sid,'PUT',{'active':False})[0],200)
  self.assertEqual(sales.call('records')[0],401)
  self.assertTrue(len(ceo.call('audit')[1])>=10)
  self.assertEqual(len(ceo.call('records')[1]),2)
if __name__=='__main__':unittest.main()
