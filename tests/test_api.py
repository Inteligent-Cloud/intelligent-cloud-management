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
  sid=user('sales1','sales_employee',app.UNITS[1]);mid=user('salesmgr','sales_manager',app.UNITS[1]);cid=user('cloud1','cloud_engineer',app.UNITS[2]);aid=user('accountant1','accountant',app.UNITS[0])
  sales=Client();self.assertEqual(sales.signin('sales1','Temporary-123456!')[0],200)
  self.assertEqual(sales.change('Temporary-123456!','Sales-New-123456!')[0],200)
  request_status,request_result=ceo.call('report-requests','POST',{'recipient_id':sid,'message':'Please submit your daily report.'})
  self.assertEqual(request_status,201,request_result)
  inbox_status,inbox=sales.call('report-requests')
  self.assertEqual(inbox_status,200)
  self.assertEqual(len(inbox),1)
  self.assertEqual(inbox[0]['message'],'Please submit your daily report.')
  broadcast_status,broadcast=ceo.call('report-requests','POST',{'broadcast':True,'message':'All staff: submit your weekly report.'})
  self.assertEqual(broadcast_status,201,broadcast)
  self.assertEqual(len(sales.call('report-requests')[1]),2)
  self.assertEqual(sales.call('report-requests','POST',{'message':'Unauthorized'} )[0],403)

  report_date=app.datetime.datetime.now(app.datetime.timezone(app.datetime.timedelta(hours=3))).date().isoformat()
  report={'report_date':report_date,'new_customers':4,'calls':12,'meetings':2,'pricing_requests':3,'quotations_sent':1,'purchase_orders':2,'opportunity_value':25000,'lost_deal_reasons':'Price was above the customer budget.'}
  self.assertEqual(sales.call('daily-sales','POST',report)[0],200)
  self.assertEqual(sales.call('daily-sales')[1][0]['opportunity_value'],25000)
  saved=sales.call('daily-sales')[1][0];self.assertEqual(saved['purchase_orders'],2);self.assertEqual(saved['lost_deal_reasons'],'Price was above the customer budget.')
  report['calls']=15
  self.assertEqual(sales.call('daily-sales','POST',report)[0],200)
  self.assertEqual(len(sales.call('daily-sales')[1]),1)
  followup={'customer_name':'Acme Ltd','followup_at':report_date+'T15:30','notes':'Send revised quotation'}
  fs,fr=sales.call('sales-followups','POST',followup);self.assertEqual(fs,201,fr)
  self.assertEqual(sales.call('sales-followups')[1][0]['customer_name'],'Acme Ltd')
  manager=Client();self.assertEqual(manager.signin('salesmgr','Temporary-123456!')[0],200);self.assertEqual(manager.change('Temporary-123456!','SalesMgr-New-123456!')[0],200)
  self.assertEqual(manager.call('daily-sales')[1][0]['purchase_orders'],2)
  self.assertEqual(manager.call('sales-followups')[1][0]['employee_name'],'sales1')
  self.assertEqual(manager.call('sales-followups','POST',followup)[0],403)
  cloud=Client();cloud.signin('cloud1','Temporary-123456!');cloud.change('Temporary-123456!','Cloud-New-123456!')
  self.assertEqual(cloud.call('daily-sales')[0],403)
  self.assertEqual(cloud.call('sales-followups')[0],403)
  self.assertEqual(len(ceo.call('daily-sales')[1]),1)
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
 def test_task_creation_permissions(self):
  app.init_db();ceo=Client()
  if ceo.signin('ceo','NewCEO-Password-321!')[0]!=200:
   self.assertEqual(ceo.signin('ceo','InitialCEO-Test-123!')[0],200)
   self.assertEqual(ceo.change('InitialCEO-Test-123!','NewCEO-Password-321!')[0],200)
  people={}
  def person(role,unit):
   name='perm_'+role
   s,r=ceo.call('users','POST',{'username':name,'name':name,'role':role,'unit':unit,'password':'Temporary-123456!'})
   self.assertEqual(s,201,r)
   c=Client();self.assertEqual(c.signin(name,'Temporary-123456!')[0],200)
   self.assertEqual(c.change('Temporary-123456!','Changed-123456!x')[0],200)
   people[role]=(c,r['id'],unit)
  corp,hw,cl=app.UNITS
  for role,unit in [('deputy',corp),('sales_manager',hw),('cloud_manager',cl),('sales_employee',hw),('cloud_engineer',cl),('accountant',corp),('employee',corp)]:person(role,unit)
  def task(unit,assignee,title='Permission task'):
   return {'category':'agenda','title':title,'unit':unit,'status':'Open','due':'2026-12-20','assigned_id':assignee,'payload':{'priority':'High'}}

  # Non-managers get 403 for every variant of direct task creation.
  for role in ['sales_employee','cloud_engineer','accountant','employee']:
   c,uid,unit=people[role]
   for assignee in (uid,None):
    s,r=c.call('records','POST',task(unit,assignee,'Self task '+role));self.assertEqual(s,403,(role,r))
    self.assertEqual(r['error'],'Only managers can create tasks.')
   self.assertFalse([x for x in c.call('records')[1] if x['title']=='Self task '+role])

  # Managers still create and assign.
  self.assertEqual(ceo.call('records','POST',task(corp,people['employee'][1]))[0],201)
  self.assertEqual(people['deputy'][0].call('records','POST',task(hw,people['sales_employee'][1]))[0],201)
  for manager,staff in [('sales_manager','sales_employee'),('cloud_manager','cloud_engineer')]:
   c,_,unit=people[manager]
   s,r=c.call('records','POST',task(unit,people[staff][1],'From '+manager));self.assertEqual(s,201,r)

  # Assigned staff update progress and notes, submit for review; their manager approves.
  for manager,staff in [('sales_manager','sales_employee'),('cloud_manager','cloud_engineer')]:
   c,uid,unit=people[staff]
   def mine():return next(x for x in c.call('records')[1] if x['title']=='From '+manager)
   def put(client,x,**kw):return client.call('records/'+x['id'],'PUT',{**x,**kw})
   for status in ['In progress','Done','Needs review']:
    s,r=put(c,mine(),status=status,payload={'priority':'High','notes':'Now '+status});self.assertEqual(s,200,r)
   self.assertEqual(mine()['payload']['notes'],'Now Needs review')
   self.assertEqual(put(c,mine(),title='Renamed')[0],403)
   self.assertEqual(put(c,mine(),status='Approved')[0],403)
   s,r=put(people[manager][0],mine(),status='Approved');self.assertEqual(s,200,r)
   self.assertEqual(put(c,mine(),status='Open')[0],403)

  # Request Approval is unaffected, and only the CEO can decide it.
  for role in ['sales_employee','cloud_engineer','accountant','employee']:
   c,_,unit=people[role]
   request={'category':'approvals','title':'Request '+role,'unit':unit,'status':'Pending','due':'2026-12-22','payload':{'amount':'50'}}
   s,r=c.call('records','POST',request);self.assertEqual(s,201,(role,r))
   x=next(i for i in c.call('records')[1] if i['id']==r['id'])
   self.assertEqual(c.call('records/'+x['id'],'PUT',{**x,'status':'Approved'})[0],403)
   self.assertEqual(ceo.call('records/'+x['id'],'PUT',{**x,'status':'Approved'})[0],200)
if __name__=='__main__':unittest.main()
