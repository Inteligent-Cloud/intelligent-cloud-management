"""Intelligent Cloud CEO & employee workspace. WSGI application."""
import os, json, secrets, hashlib, hmac, re, time, sqlite3, uuid, datetime, threading, base64
from pathlib import Path
from http.cookies import SimpleCookie
from urllib.parse import parse_qs
from contextlib import contextmanager
import reports

ROOT=Path(__file__).resolve().parent
UNITS=['Corporate','Hardware & Software','Cloud Services']
ROLES=['ceo','deputy','sales_manager','cloud_manager','sales_employee','cloud_engineer','accountant','employee']
CATEGORIES=['agenda','approvals','finance','collections','sales','customers','operations','contracts','people','targets','risks','meetings']
MANAGER={'sales_manager':'Hardware & Software','cloud_manager':'Cloud Services'}
ACCESS={
 'sales_manager':{'agenda','approvals','sales','customers','operations','contracts','people','targets','risks','meetings'},
 'cloud_manager':{'agenda','approvals','sales','customers','operations','contracts','people','targets','risks','meetings'},
 'sales_employee':{'agenda','approvals','sales','customers','meetings','risks'},
 'cloud_engineer':{'agenda','approvals','operations','risks','meetings'},
 'accountant':{'agenda','approvals','finance','collections','contracts','meetings'},
 'employee':{'agenda','approvals','meetings','risks'},
 'deputy':{'agenda','approvals','sales','customers','operations','contracts','people','targets','risks','meetings'},
 'ceo':set(CATEGORIES)
}
STATUSES={
 'agenda':['Open','In progress','Done','Needs review','Approved'],
 'approvals':['Pending','Approved','Rejected'],
 'finance':['Recorded','Outstanding','Collected','Paid'],
 'collections':['Open','Partially settled','Settled','Disputed'],
 'sales':['Lead','Assessment','Proposal','Negotiation','Won','Lost'],
 'customers':['Prospect','Active','Inactive'],
 'operations':['Not started','In progress','At risk','Complete'],
 'contracts':['Active','Renewal pending','Expired','Closed'],
 'people':['Active','Completed','Deferred'],
 'targets':['Active','Completed','Deferred'],
 'risks':['Open','Mitigating','Resolved'],
 'meetings':['Scheduled','Actions pending','Closed']
}
FIELDS={
 'agenda':{'kind','priority','notes','meeting_record_id'},'approvals':{'amount','notes'},
 'finance':{'type','amount','notes'},'collections':{'company','type','amount','paid','notes'},
 'sales':{'amount','mrr','notes'},'customers':{'contact','phone','email','notes'},
 'operations':{'notes'},'contracts':{'company','amount','notes'},
 'people':{'metric','target','actual','notes'},'targets':{'metric','target','actual','notes'},
 'risks':{'priority','notes'},'meetings':{'time','location','notes','agenda_task_id'}
}
DATABASE_URL=os.getenv('DATABASE_URL','sqlite:///data/intelligent-cloud.db')
SECURE_COOKIE=os.getenv('COOKIE_SECURE','1')=='1'
SESSION_SECONDS=8*3600
lock=threading.Lock()
class Error(Exception):
 def __init__(self,status,msg): self.status=status;self.msg=msg
def now(): return int(time.time())
def iso(): return datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds')
def validate_password(s):
 if not isinstance(s,str) or not 8<=len(s)<=128: raise Error(400,'Password must have 8–128 characters.')
def password_hash(p):
 validate_password(p);salt=secrets.token_hex(16)
 return salt+':'+hashlib.scrypt(p.encode(),salt=bytes.fromhex(salt),n=16384,r=8,p=1,dklen=32).hex()
def check_password(p,stored):
 try:
  if not isinstance(p,str) or len(p)>128:return False
  salt,h=stored.split(':')
  return hmac.compare_digest(hashlib.scrypt(p.encode(),salt=bytes.fromhex(salt),n=16384,r=8,p=1,dklen=32).hex(),h)
 except (ValueError,TypeError):return False
def digest(t):return hashlib.sha256(t.encode()).hexdigest()
class DB:
 def __init__(self):
  self.pg=not DATABASE_URL.startswith('sqlite:///')
  if self.pg:
   import psycopg
   from psycopg.rows import dict_row
   self.c=psycopg.connect(DATABASE_URL,row_factory=dict_row)
  else:
   path=Path(DATABASE_URL[len('sqlite:///'):]);path.parent.mkdir(parents=True,exist_ok=True)
   self.c=sqlite3.connect(path,timeout=15);self.c.row_factory=sqlite3.Row
   self.c.execute('PRAGMA foreign_keys=ON')
 def q(self,sql,args=()):
  return self.c.execute(sql.replace('?', '%s') if self.pg else sql,args)
 def one(self,sql,args=()):
  r=self.q(sql,args).fetchone();return dict(r) if r else None
 def all(self,sql,args=()):return [dict(r) for r in self.q(sql,args).fetchall()]
@contextmanager
def db():
 d=DB()
 try:
  yield d;d.c.commit()
 except Exception:
  d.c.rollback();raise
 finally:d.c.close()

SCHEMA=[
"""CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,username TEXT UNIQUE NOT NULL,name TEXT NOT NULL,role TEXT NOT NULL,unit TEXT NOT NULL,password TEXT NOT NULL,active INTEGER NOT NULL DEFAULT 1,must_change INTEGER NOT NULL DEFAULT 1)""",
 reports.SCHEMA,
"""CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),csrf TEXT NOT NULL,expires BIGINT NOT NULL)""",
"""CREATE TABLE IF NOT EXISTS records(id TEXT PRIMARY KEY,category TEXT NOT NULL,unit TEXT NOT NULL,title TEXT NOT NULL,status TEXT NOT NULL,due TEXT NOT NULL,owner_id TEXT NOT NULL REFERENCES users(id),assigned_id TEXT REFERENCES users(id),payload TEXT NOT NULL,created TEXT NOT NULL,updated TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1)""",
"""CREATE TABLE IF NOT EXISTS audit(id TEXT PRIMARY KEY,actor_id TEXT NOT NULL,action TEXT NOT NULL,entity TEXT NOT NULL,details TEXT NOT NULL,created TEXT NOT NULL)""",
"""CREATE TABLE IF NOT EXISTS report_requests(id TEXT PRIMARY KEY,sender_id TEXT NOT NULL REFERENCES users(id),recipient_id TEXT REFERENCES users(id) ON DELETE CASCADE,broadcast INTEGER NOT NULL DEFAULT 0,message TEXT NOT NULL,created TEXT NOT NULL)""",
"""CREATE INDEX IF NOT EXISTS report_requests_recipient_created ON report_requests(recipient_id,created)""",
"""CREATE TABLE IF NOT EXISTS personal_meetings(id TEXT PRIMARY KEY,owner_id TEXT NOT NULL REFERENCES users(id),title TEXT NOT NULL,meeting_date TEXT NOT NULL,meeting_time TEXT NOT NULL,location TEXT NOT NULL DEFAULT '',notes TEXT NOT NULL DEFAULT '',created TEXT NOT NULL,updated TEXT NOT NULL)""",
"""CREATE INDEX IF NOT EXISTS personal_meetings_owner_date ON personal_meetings(owner_id,meeting_date,meeting_time)""",
"""CREATE INDEX IF NOT EXISTS records_unit_category ON records(unit,category)""",
"""CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires)""",
"""CREATE TABLE IF NOT EXISTS login_attempts(key TEXT PRIMARY KEY,window_start BIGINT NOT NULL,count INTEGER NOT NULL)""",
"""CREATE TABLE IF NOT EXISTS daily_sales_reports(id TEXT PRIMARY KEY,employee_id TEXT NOT NULL REFERENCES users(id),report_date TEXT NOT NULL,new_customers INTEGER NOT NULL DEFAULT 0,calls INTEGER NOT NULL DEFAULT 0,meetings INTEGER NOT NULL DEFAULT 0,pricing_requests INTEGER NOT NULL DEFAULT 0,quotations_sent INTEGER NOT NULL DEFAULT 0,purchase_orders INTEGER NOT NULL DEFAULT 0,opportunity_value REAL NOT NULL DEFAULT 0,lost_deal_reasons TEXT NOT NULL DEFAULT '',created TEXT NOT NULL,updated TEXT NOT NULL,UNIQUE(employee_id,report_date))""",
 """CREATE TABLE IF NOT EXISTS sales_followups(id TEXT PRIMARY KEY,employee_id TEXT NOT NULL REFERENCES users(id),customer_name TEXT NOT NULL,followup_at TEXT NOT NULL,notes TEXT NOT NULL DEFAULT '',created TEXT NOT NULL,updated TEXT NOT NULL)""",
 """CREATE TABLE IF NOT EXISTS sales_manager_dashboard(unit TEXT PRIMARY KEY,content TEXT NOT NULL,updated TEXT NOT NULL,revision INTEGER NOT NULL DEFAULT 1)""",
 """CREATE TABLE IF NOT EXISTS cloud_manager_dashboard(unit TEXT PRIMARY KEY,content TEXT NOT NULL,updated TEXT NOT NULL,revision INTEGER NOT NULL DEFAULT 1)""",
 """CREATE TABLE IF NOT EXISTS deputy_fahad_dashboard(id TEXT PRIMARY KEY,content TEXT NOT NULL,updated TEXT NOT NULL,revision INTEGER NOT NULL DEFAULT 1)""",
 """CREATE TABLE IF NOT EXISTS khaled_finance_dashboard(id TEXT PRIMARY KEY,content TEXT NOT NULL,updated TEXT NOT NULL,revision INTEGER NOT NULL DEFAULT 1)""",
 """CREATE TABLE IF NOT EXISTS khaled_finance_reports(id TEXT PRIMARY KEY,filename TEXT NOT NULL,pdf_data TEXT NOT NULL,created TEXT NOT NULL,created_by TEXT NOT NULL REFERENCES users(id))""",
 """CREATE INDEX IF NOT EXISTS idx_sales_followups_employee_at ON sales_followups(employee_id,followup_at)""",
"""CREATE INDEX IF NOT EXISTS daily_sales_reports_date ON daily_sales_reports(report_date,employee_id)"""
]
def init_db():
 with db() as d:
  for s in SCHEMA:d.q(s)
  if d.pg:
   columns={r['column_name'] for r in d.all("SELECT column_name FROM information_schema.columns WHERE table_name='daily_sales_reports' AND table_schema=current_schema()")}
  else:
   columns={r['name'] for r in d.all('PRAGMA table_info(daily_sales_reports)')}
  for name,definition in (('purchase_orders','INTEGER NOT NULL DEFAULT 0'),('lost_deal_reasons',"TEXT NOT NULL DEFAULT ''")):
   if name not in columns:d.q(f'ALTER TABLE daily_sales_reports ADD COLUMN {name} {definition}')
  if d.pg:
   finance_columns={r['column_name'] for r in d.all("SELECT column_name FROM information_schema.columns WHERE table_name='khaled_finance_reports' AND table_schema=current_schema()")}
  else:
   finance_columns={r['name'] for r in d.all('PRAGMA table_info(khaled_finance_reports)')}
  for name,definition in (('review_status',"TEXT NOT NULL DEFAULT 'Pending'"),('review_note',"TEXT NOT NULL DEFAULT ''"),('reviewed_at',"TEXT NOT NULL DEFAULT ''"),('reviewed_by',"TEXT NOT NULL DEFAULT ''")):
   if name not in finance_columns:d.q(f'ALTER TABLE khaled_finance_reports ADD COLUMN {name} {definition}')
  if not d.one('SELECT id FROM users WHERE role=?',('ceo',)):
   pw=os.getenv('CEO_INITIAL_PASSWORD','')
   if not pw:raise RuntimeError('Set CEO_INITIAL_PASSWORD before the first launch.')
   d.q('INSERT INTO users(id,username,name,role,unit,password,must_change) VALUES(?,?,?,?,?,?,?)',(str(uuid.uuid4()),os.getenv('CEO_USERNAME','ceo').lower(),'Musaad','ceo','Corporate',password_hash(pw),1))
def public_user(u):return {k:u[k] for k in ['id','username','name','role','unit','active','must_change']}
def audit(d,u,action,entity,details=''):
 d.q('INSERT INTO audit VALUES(?,?,?,?,?,?)',(str(uuid.uuid4()),u['id'],action,entity,str(details)[:500],iso()))
def session(d,environ):
 try:
  cookies=SimpleCookie(environ.get('HTTP_COOKIE',''));t=cookies['ic_session'].value
 except (KeyError,ValueError):raise Error(401,'Please sign in.')
 s=d.one('SELECT sessions.csrf,sessions.expires,users.* FROM sessions JOIN users ON users.id=sessions.user_id WHERE token=?',(digest(t),))
 if not s or not s['active'] or s['expires']<=now():raise Error(401,'Session expired. Sign in again.')
 return s,t
def can_unit(u,c,unit):
 if u['role']=='ceo':return True
 if c not in ACCESS.get(u['role'],set()):return False
 if u['role']=='deputy':return True
 if u['role']=='accountant' and c in {'finance','collections','contracts'}:return True
 return unit==u['unit']
def can_read(u,r):
 c,unit=r['category'],r['unit']
 if u['role']=='ceo':return True
 if c not in ACCESS.get(u['role'],set()):return False
 # Assigned tasks and approvals can cross departments; records otherwise remain scoped.
 if c in {'agenda','approvals'} and u['id'] in (r['owner_id'],r['assigned_id']):return True
 if not can_unit(u,c,unit):return False
 if u['role'] in {'deputy','sales_manager','cloud_manager','accountant'}:return True
 return u['id'] in (r['owner_id'],r['assigned_id'])
def can_assign(u,other,unit):
 if not other or not other['active']:return False
 if u['role'] in {'ceo','deputy'}:return True
 if u['role'] in MANAGER:return other['unit']==u['unit']==unit and other['role']!='ceo'
 return other['id']==u['id']
def record_public(r):
 r=dict(r);r['payload']=json.loads(r['payload']);return r
def strfield(v,maxlen=200):
 if not isinstance(v,str) or len(v)>maxlen:raise Error(400,'Invalid text field.')
 return v.strip()
def clean_record(d,u,b,old=None):
 role=u['role'];c=old['category'] if old else b.get('category')
 if c not in ACCESS.get(role,set()):raise Error(403,'Category unavailable.')
 unit=old['unit'] if old else b.get('unit',u['unit'])
 if unit not in UNITS or (not old and not can_unit(u,c,unit)):raise Error(403,'Business unit unavailable.')
 if old and not can_read(u,old):raise Error(403,'Record unavailable.')
 title=strfield(b.get('title',''),200)
 if not title:raise Error(400,'Title required.')
 due=strfield(b.get('due',''),10)
 if due:
  try:datetime.date.fromisoformat(due)
  except ValueError:raise Error(400,'Invalid date.')
 status=b.get('status',STATUSES[c][0])
 if status not in STATUSES[c]:raise Error(400,'Invalid status.')
 if c=='approvals' and role!='ceo' and status!='Pending' and (not old or status!=old['status']):raise Error(403,'Only CEO may approve or reject requests.')
 if c=='agenda' and status=='Approved' and role not in {'ceo','deputy','sales_manager','cloud_manager'}:raise Error(403,'Manager approval required.')
 if old and c in {'agenda','approvals'} and old['status']=='Approved' and role!='ceo':raise Error(403,'Approved records are locked.')
 if old and c=='approvals' and old['status']=='Rejected' and role!='ceo':raise Error(403,'Rejected records are locked.')
 if not old and c=='agenda' and status=='Approved':raise Error(400,'Create a task before approving it.')
 ass=b.get('assigned_id') or None
 if old and ass!=old['assigned_id'] or not old and ass:
  if not ass and role not in {'ceo','deputy','sales_manager','cloud_manager'}:raise Error(403,'Cannot change assignment.')
  if ass and (c not in {'agenda','operations','sales','customers','risks','meetings','contracts','targets','people','approvals'} or not can_assign(u,d.one('SELECT * FROM users WHERE id=?',(ass,)),unit)):raise Error(403,'Assignment not permitted.')
 if old and role not in {'ceo','deputy','sales_manager','cloud_manager','accountant'} and old['owner_id']!=u['id']:
  # Assignees may change progress and notes but not assignment, date or title.
  if title!=old['title'] or due!=old['due'] or ass!=old['assigned_id']:raise Error(403,'Assignees may update progress and notes only.')
 payload=b.get('payload',{})
 if not isinstance(payload,dict):raise Error(400,'Invalid details.')
 clean={}
 for k,v in payload.items():
  if k not in FIELDS[c]:continue
  if k in {'amount','paid','mrr','target','actual'}:
   if v in ('',None):continue
   try:
    v=float(v)
    if not 0<=v<=1e12:raise ValueError()
   except (ValueError,TypeError):raise Error(400,'Invalid numerical value.')
  else:v=strfield(v,6000 if k=='notes' else 300)
  clean[k]=v
 if c=='finance' and (clean.get('type') not in ['Revenue','Cost','Cash balance','Receivable'] or 'amount' not in clean):raise Error(400,'Finance type and amount are required.')
 if c=='collections':
  if clean.get('type') not in ['Customer receivable','Supplier payable'] or 'amount' not in clean:raise Error(400,'Invoice type and amount are required.')
  if clean.get('paid',0)>clean['amount'] or status=='Settled' and clean.get('paid',0)!=clean['amount']:raise Error(400,'Settled amount does not match invoice.')
 return c,unit,title,status,due,ass,json.dumps(clean,ensure_ascii=False)
def body(e,max_bytes=2_000_000):
 try:n=int(e.get('CONTENT_LENGTH') or 0)
 except ValueError:raise Error(400,'Invalid request.')
 if n<0 or n>max_bytes:raise Error(413,'Request too large.')
 try:
  b=json.loads(e['wsgi.input'].read(n) or b'{}')
  if not isinstance(b,dict):raise ValueError()
  return b
 except (ValueError,UnicodeError):raise Error(400,'Invalid JSON.')
def cookie(t='',maxage=SESSION_SECONDS):
 return 'ic_session='+t+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+str(maxage)+('; Secure' if SECURE_COOKIE else '')
def response(status,obj,extra=[]):
 return status,obj,extra
def handle(d,e):
 path=e['PATH_INFO'];method=e['REQUEST_METHOD']
 if path=='/api/login' and method=='POST':
  b=body(e);username=strfield(b.get('username',''),100).lower();p=b.get('password','')
  # Rate limit is per account + direct client address; no forwarded headers trusted.
  ip=e.get('REMOTE_ADDR','unknown');k=digest(username+'|'+ip);a=d.one('SELECT * FROM login_attempts WHERE key=?',(k,));t=now()
  if a and a['window_start']>t-900 and a['count']>=8:return response(429,{'error':'Too many attempts. Try again in 15 minutes.'})
  u=d.one('SELECT * FROM users WHERE username=?',(username,))
  if not u or not u['active'] or not check_password(p,u['password']):
   # Return rather than throw to commit the failed-attempt counter.
   d.q('INSERT INTO login_attempts VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET window_start=excluded.window_start,count=excluded.count',(k,a['window_start'] if a and a['window_start']>t-900 else t,a['count']+1 if a and a['window_start']>t-900 else 1))
   return response(401,{'error':'Incorrect username or password.'})
  d.q('DELETE FROM login_attempts WHERE key=?',(k,));d.q('DELETE FROM sessions WHERE expires<=?',(t,))
  token=secrets.token_urlsafe(32);csrf=secrets.token_urlsafe(32)
  d.q('INSERT INTO sessions VALUES(?,?,?,?)',(digest(token),u['id'],csrf,t+SESSION_SECONDS))
  audit(d,u,'login','session');return response(200,{'user':public_user(u),'csrf':csrf},[('Set-Cookie',cookie(token))])
 u,token=session(d,e)
 if method not in ('GET','HEAD') and not hmac.compare_digest(e.get('HTTP_X_CSRF_TOKEN',''),u['csrf']):raise Error(403,'Invalid request token.')
 if path=='/api/me' and method=='GET':return response(200,{'user':public_user(u),'csrf':u['csrf'],'categories':sorted(ACCESS[u['role']])})
 if path=='/api/logout' and method=='POST':
  d.q('DELETE FROM sessions WHERE token=?',(digest(token),));return response(200,{'ok':True},[('Set-Cookie',cookie('',0))])
 if path=='/api/password' and method=='POST':
  b=body(e)
  if not check_password(b.get('old',''),u['password']):raise Error(400,'Current password incorrect.')
  d.q('UPDATE users SET password=?,must_change=0 WHERE id=?',(password_hash(b.get('new','')),u['id']))
  d.q('DELETE FROM sessions WHERE user_id=? AND token<>?',(u['id'],digest(token)));audit(d,u,'password_change',u['id']);return response(200,{'ok':True})
 if u['must_change']:raise Error(403,'Change temporary password first.')
 if path=='/api/reports':return reports.handle_report(d,u,e,body,Error,audit,iso)
 if path=='/api/records' and method=='GET':
  rows=d.all('SELECT * FROM records ORDER BY updated DESC')
  return response(200,[record_public(r) for r in rows if can_read(u,r)])
 if path=='/api/records' and method=='POST':
  b=body(e)
  if b.get('category')=='agenda' and u['role'] not in {'ceo','deputy','sales_manager','cloud_manager'}:
   raise Error(403,'Only managers can create tasks.')
  r=clean_record(d,u,b);rid=str(uuid.uuid4());stamp=iso()
  d.q('INSERT INTO records(id,category,unit,title,status,due,owner_id,assigned_id,payload,created,updated) VALUES(?,?,?,?,?,?,?,?,?,?,?)',(rid,*r[:5],u['id'],r[5],r[6],stamp,stamp));audit(d,u,'record_create',rid,r[0]);return response(201,{'id':rid})
 if path.startswith('/api/records/') and method in {'PUT','DELETE'}:
  rid=path.rsplit('/',1)[-1];old=d.one('SELECT * FROM records WHERE id=?',(rid,))
  if not old or not can_read(u,old):raise Error(404,'Record not found.')
  if method=='DELETE':
   if u['role']!='ceo':raise Error(403,'Only CEO can delete records.')
   audit(d,u,'record_delete',rid,old['category']+': '+old['title']);d.q('DELETE FROM records WHERE id=?',(rid,));return response(200,{'ok':True})
  b=body(e)
  if b.get('version')!=old['version']:raise Error(409,'Record changed. Refresh and try again.')
  r=clean_record(d,u,b,old)
  cur=d.q('UPDATE records SET title=?,status=?,due=?,assigned_id=?,payload=?,updated=?,version=version+1 WHERE id=? AND version=?',(r[2],r[3],r[4],r[5],r[6],iso(),rid,old['version']))
  if cur.rowcount!=1:raise Error(409,'Record changed. Refresh and try again.')
  audit(d,u,'record_update',rid,old['status']+' -> '+r[3]);return response(200,{'ok':True})
 if path=='/api/deputy-fahad-board' and method=='GET':
  if u['role'] not in {'deputy','ceo'}:raise Error(403,'Deputy Fahad dashboard unavailable.')
  row=d.one('SELECT content,updated,revision FROM deputy_fahad_dashboard WHERE id=?',('fahad',))
  return response(200,{'content':json.loads(row['content']) if row else {},'updated':row['updated'] if row else '', 'revision':row['revision'] if row else 0})
 if path=='/api/deputy-fahad-board' and method=='PUT':
  if u['role']!='deputy':raise Error(403,'Only the Deputy GM can update this dashboard.')
  b=body(e);content=b.get('content');revision=b.get('revision')
  if isinstance(revision,bool) or not isinstance(revision,int) or revision<0:raise Error(400,'Invalid dashboard revision.')
  if not isinstance(content,dict):raise Error(400,'Invalid dashboard data.')
  numeric={'cash_available','facilities_used','facilities_remaining','expected_collections_7d','required_payments_7d','net_liquidity_30d','hardware_software_profitability','cloud_profitability','cloud_remaining_capital'}
  text_fields={'overdue_customers','employee_leave_absence','delayed_management_decisions','pending_purchase_requests','pending_payment_requests'}
  clean={}
  for key in numeric|text_fields:
   value=content.get(key,'')
   if not isinstance(value,(str,int,float)) or isinstance(value,bool):raise Error(400,'Invalid '+key+'.')
   value=str(value).strip()
   if len(value)>(5000 if key in text_fields else 32):raise Error(400,'Invalid '+key+'.')
   if key in numeric and value:
    try:number=float(value)
    except ValueError:raise Error(400,'Invalid '+key+'.')
    if not (-1e12<=number<=1e12 if key in {'net_liquidity_30d','hardware_software_profitability','cloud_profitability'} else 0<=number<=1e12):raise Error(400,'Invalid '+key+'.')
   clean[key]=value
  stamp=iso();serialized=json.dumps(clean,ensure_ascii=False)
  if revision==0:
   cur=d.q('INSERT INTO deputy_fahad_dashboard(id,content,updated,revision) VALUES(?,?,?,1) ON CONFLICT(id) DO NOTHING',('fahad',serialized,stamp))
   if cur.rowcount!=1:raise Error(409,'Dashboard changed. Refresh before editing.')
   new_revision=1
  else:
   cur=d.q('UPDATE deputy_fahad_dashboard SET content=?,updated=?,revision=revision+1 WHERE id=? AND revision=?',(serialized,stamp,'fahad',revision))
   if cur.rowcount!=1:raise Error(409,'Dashboard changed. Refresh before editing.')
   new_revision=revision+1
  audit(d,u,'deputy_fahad_dashboard_update','fahad','Live Deputy GM dashboard')
  return response(200,{'ok':True,'revision':new_revision,'updated':stamp})
 if path=='/api/khaled-finance-reports' and method=='GET':
  if u['role'] not in {'accountant','ceo'}:raise Error(403,'Finance reports unavailable.')
  rows=d.all('SELECT id,filename,created,review_status,review_note,reviewed_at,reviewed_by FROM khaled_finance_reports ORDER BY created DESC')
  return response(200,[{'id':r['id'],'filename':r['filename'],'created':r['created'],'review_status':r['review_status'],'review_note':r['review_note'],'reviewed_at':r['reviewed_at'],'reviewed_by':r['reviewed_by']} for r in rows])
 if path=='/api/khaled-finance-reports' and method=='POST':
  if u['role']!='accountant':raise Error(403,'Only the accountant can upload finance reports.')
  b=body(e,7_500_000);filename=b.get('filename');encoded=b.get('data')
  if not isinstance(filename,str) or not isinstance(encoded,str):raise Error(400,'Choose a PDF report.')
  filename=Path(filename.replace('\\','/')).name.strip()
  filename=re.sub(r'[\x00-\x1f\x7f/\\]','_',filename)[:150]
  if not filename.lower().endswith('.pdf'):raise Error(400,'Only PDF files are allowed.')
  try:raw=base64.b64decode(encoded,validate=True)
  except (ValueError,base64.binascii.Error):raise Error(400,'Invalid PDF file.')
  if not raw.startswith(b'%PDF-') or len(raw)>5_000_000:raise Error(400,'PDF must be valid and no larger than 5 MB.')
  doc_id=str(uuid.uuid4());stamp=iso()
  d.q('INSERT INTO khaled_finance_reports(id,filename,pdf_data,created,created_by) VALUES(?,?,?,?,?)',(doc_id,filename,base64.b64encode(raw).decode('ascii'),stamp,u['id']))
  audit(d,u,'khaled_finance_report_upload',doc_id,filename)
  return response(201,{'ok':True,'id':doc_id,'filename':filename,'created':stamp})
 if path.startswith('/api/khaled-finance-reports/') and path.endswith('/review') and method=='PUT':
  if u['role']!='ceo':raise Error(403,'Only the CEO can review finance reports.')
  doc_id=path.rsplit('/',2)[-2];b=body(e)
  status=b.get('status')
  if status not in {'Approved','Needs changes'}:raise Error(400,'Choose Approved or Needs changes.')
  note=b.get('note','')
  if not isinstance(note,str) or len(note)>2000:raise Error(400,'Review note must be 2000 characters or fewer.')
  row=d.one('SELECT filename FROM khaled_finance_reports WHERE id=?',(doc_id,))
  if not row:raise Error(404,'Finance report not found.')
  stamp=iso()
  d.q('UPDATE khaled_finance_reports SET review_status=?,review_note=?,reviewed_at=?,reviewed_by=? WHERE id=?',(status,note.strip(),stamp,u['id'],doc_id))
  audit(d,u,'khaled_finance_report_review',doc_id,status+(': '+note.strip() if note.strip() else ''))
  return response(200,{'ok':True,'review_status':status,'review_note':note.strip(),'reviewed_at':stamp,'reviewed_by':u['id']})
 if path.startswith('/api/khaled-finance-reports/') and method=='DELETE':
  if u['role']!='accountant':raise Error(403,'Only the accountant can delete finance reports.')
  doc_id=path.rsplit('/',1)[-1]
  row=d.one('SELECT filename FROM khaled_finance_reports WHERE id=?',(doc_id,))
  if not row:raise Error(404,'Finance report not found.')
  d.q('DELETE FROM khaled_finance_reports WHERE id=?',(doc_id,))
  audit(d,u,'khaled_finance_report_delete',doc_id,row['filename'])
  return response(200,{'ok':True})
 if path.startswith('/api/khaled-finance-reports/') and method=='GET':
  if u['role'] not in {'accountant','ceo'}:raise Error(403,'Finance reports unavailable.')
  doc_id=path.rsplit('/',1)[-1]
  row=d.one('SELECT filename,pdf_data FROM khaled_finance_reports WHERE id=?',(doc_id,))
  if not row:raise Error(404,'Finance report not found.')
  return response(200,{'filename':row['filename'],'data':row['pdf_data']})
 if path=='/api/khaled-finance-board' and method=='GET':
  if u['role'] not in {'accountant','ceo'}:raise Error(403,'Khaled finance dashboard unavailable.')
  row=d.one('SELECT content,updated,revision FROM khaled_finance_dashboard WHERE id=?',('khaled',))
  return response(200,{'content':json.loads(row['content']) if row else {},'updated':row['updated'] if row else '', 'revision':row['revision'] if row else 0})
 if path=='/api/khaled-finance-board' and method=='PUT':
  if u['role']!='accountant':raise Error(403,'Only the accountant can update the finance dashboard.')
  b=body(e);content=b.get('content');revision=b.get('revision')
  if isinstance(revision,bool) or not isinstance(revision,int) or revision<0:raise Error(400,'Invalid dashboard revision.')
  if not isinstance(content,dict):raise Error(400,'Invalid dashboard data.')
  numeric={'bank_arabic','bank_alahli','bank_sifi','facilities_used','facilities_remaining','expected_collections_7d','required_payments_7d','net_liquidity_30d','overdue_1_30','overdue_31_60','overdue_61_plus','hardware_software_profitability','cloud_profitability','cloud_remaining_capital'}
  text_fields=set()
  clean={}
  for key in numeric|text_fields:
   value=content.get(key,'')
   if not isinstance(value,(str,int,float)) or isinstance(value,bool):raise Error(400,'Invalid '+key+'.')
   value=str(value).strip()
   if len(value)>(5000 if key in text_fields else 32):raise Error(400,'Invalid '+key+'.')
   if key in numeric and value:
    try:number=float(value)
    except ValueError:raise Error(400,'Invalid '+key+'.')
    if not (-1e12<=number<=1e12 if key in {'net_liquidity_30d','hardware_software_profitability','cloud_profitability'} else 0<=number<=1e12):raise Error(400,'Invalid '+key+'.')
   clean[key]=value
  stamp=iso();serialized=json.dumps(clean,ensure_ascii=False)
  if revision==0:
   cur=d.q('INSERT INTO khaled_finance_dashboard(id,content,updated,revision) VALUES(?,?,?,1) ON CONFLICT(id) DO NOTHING',('khaled',serialized,stamp))
   if cur.rowcount!=1:raise Error(409,'Dashboard changed. Refresh before editing.')
   new_revision=1
  else:
   cur=d.q('UPDATE khaled_finance_dashboard SET content=?,updated=?,revision=revision+1 WHERE id=? AND revision=?',(serialized,stamp,'khaled',revision))
   if cur.rowcount!=1:raise Error(409,'Dashboard changed. Refresh before editing.')
   new_revision=revision+1
  audit(d,u,'khaled_finance_dashboard_update','khaled','Live finance dashboard')
  return response(200,{'ok':True,'revision':new_revision,'updated':stamp})
 if path=='/api/cloud-manager-board' and method=='GET':
  if u['role'] not in {'cloud_manager','ceo'}:raise Error(403,'Cloud Operations dashboard unavailable.')
  unit=MANAGER['cloud_manager']
  row=d.one('SELECT content,updated,revision FROM cloud_manager_dashboard WHERE unit=?',(unit,))
  return response(200,{'content':json.loads(row['content']) if row else {},'updated':row['updated'] if row else '', 'revision':row['revision'] if row else 0})
 if path=='/api/cloud-manager-board' and method=='PUT':
  if u['role']!='cloud_manager':raise Error(403,'Only the Cloud Manager can update this dashboard.')
  b=body(e);content=b.get('content');revision=b.get('revision')
  if isinstance(revision,bool) or not isinstance(revision,int) or revision<0:raise Error(400,'Invalid dashboard revision.')
  if not isinstance(content,dict):raise Error(400,'Invalid dashboard data.')
  scalar_limits={'month':7,'leads_count':16,'technical_meetings_count':16,'assessments_count':16,'implementations_count':16,'managed_contracts_count':16,'mrr':32,'cloud_revenue':32,'cloud_cost':32,'sla_compliance':16,'sla_issues_count':16}
  numeric={'leads_count','technical_meetings_count','assessments_count','implementations_count','managed_contracts_count','mrr','cloud_revenue','cloud_cost','sla_compliance','sla_issues_count'}
  clean={}
  for key,limit in scalar_limits.items():
   value=content.get(key,'')
   if not isinstance(value,(str,int,float)) or isinstance(value,bool):raise Error(400,'Invalid '+key+'.')
   value=str(value).strip()
   if len(value)>limit:raise Error(400,'Invalid '+key+'.')
   if key=='month' and value and not re.fullmatch(r'\d{4}-\d{2}',value):raise Error(400,'Invalid reporting month.')
   if key in numeric and value:
    try:number=float(value)
    except ValueError:raise Error(400,'Invalid '+key+'.')
    maximum=100 if key=='sla_compliance' else (1000000 if key.endswith('_count') else 1e12)
    if not 0<=number<=maximum:raise Error(400,'Invalid '+key+'.')
   clean[key]=value
  definitions={'leads':['customer','service','stage','value','next_action'],'technical_meetings':['customer','meeting_date','subject','outcome'],'assessments':['customer','scope','status','due_date','notes'],'implementations':['customer','project','progress','status','due_date'],'managed_contracts':['customer','contract','mrr','start_date','end_date','status'],'sla_issues':['customer','issue','priority','opened_at','sla_due','status','compliance']}
  for key,columns in definitions.items():
   rows=content.get(key,[])
   if not isinstance(rows,list) or len(rows)>300:raise Error(400,'Invalid '+key+'.')
   clean[key]=[]
   for row in rows:
    if not isinstance(row,dict):raise Error(400,'Invalid '+key+' entry.')
    item={}
    for column in columns:
     value=row.get(column,'')
     if not isinstance(value,(str,int,float)) or isinstance(value,bool):raise Error(400,'Invalid '+column+'.')
     value=str(value).strip()
     if len(value)>1000:raise Error(400,'Invalid '+column+'.')
     if column in {'value','mrr','progress'} and value:
      try:number=float(value)
      except ValueError:raise Error(400,'Invalid '+column+'.')
      if not 0<=number<=(100 if column=='progress' else 1e12):raise Error(400,'Invalid '+column+'.')
     item[column]=value
    clean[key].append(item)
  stamp=iso();unit=u['unit'];serialized=json.dumps(clean,ensure_ascii=False)
  if revision==0:
   cur=d.q('INSERT INTO cloud_manager_dashboard(unit,content,updated,revision) VALUES(?,?,?,1) ON CONFLICT(unit) DO NOTHING',(unit,serialized,stamp))
   if cur.rowcount!=1:raise Error(409,'Dashboard changed. Refresh before editing.')
   new_revision=1
  else:
   cur=d.q('UPDATE cloud_manager_dashboard SET content=?,updated=?,revision=revision+1 WHERE unit=? AND revision=?',(serialized,stamp,unit,revision))
   if cur.rowcount!=1:raise Error(409,'Dashboard changed. Refresh before editing.')
   new_revision=revision+1
  audit(d,u,'cloud_manager_dashboard_update',unit,'Live Cloud Operations dashboard')
  return response(200,{'ok':True,'revision':new_revision,'updated':stamp})
 if path=='/api/sales-manager-board' and method=='GET':
  if u['role'] not in {'sales_manager','ceo'}:raise Error(403,'Sales manager dashboard unavailable.')
  unit=MANAGER['sales_manager']
  row=d.one('SELECT content,updated,revision FROM sales_manager_dashboard WHERE unit=?',(unit,))
  return response(200,{'content':json.loads(row['content']) if row else {},'updated':row['updated'] if row else '', 'revision':row['revision'] if row else 0})
 if path=='/api/sales-manager-board' and method=='PUT':
  if u['role']!='sales_manager':raise Error(403,'Only the sales manager can update this dashboard.')
  b=body(e);content=b.get('content');revision=b.get('revision')
  if isinstance(revision,bool) or not isinstance(revision,int) or revision<0:raise Error(400,'Invalid dashboard revision.')
  if not isinstance(content,dict):raise Error(400,'Invalid dashboard data.')
  clean={}
  for key,limit in (('month',7),('target',32),('achieved',32),('opportunities_count',16),('opportunities_value',32),('expected_profit',32)):
   value=content.get(key,'')
   if not isinstance(value,(str,int,float)) or isinstance(value,bool):raise Error(400,'Invalid '+key+'.')
   value=str(value).strip()
   if len(value)>limit:raise Error(400,'Invalid '+key+'.')
   if key=='month' and value and not re.fullmatch(r'\d{4}-\d{2}',value):raise Error(400,'Invalid reporting month.')
   if key in {'target','achieved','opportunities_value','expected_profit'} and value:
    try:number=float(value)
    except ValueError:raise Error(400,'Invalid '+key+'.')
    if not 0<=number<=1e12:raise Error(400,'Invalid '+key+'.')
   if key=='opportunities_count' and value:
    if not value.isdigit() or int(value)>1000000:raise Error(400,'Invalid opportunity count.')
   clean[key]=value
  definitions={'reps':['name','target','achieved'],'closing_deals':['customer','deal','amount','expected_close'],'admin_offers':['customer','offer_ref','amount','reason','needed_decision'],'support_requests':['customer','request_type','priority','details','status']}
  for key,columns in definitions.items():
   rows=content.get(key,[])
   if not isinstance(rows,list) or len(rows)>200:raise Error(400,'Invalid '+key+'.')
   clean[key]=[]
   for row in rows:
    if not isinstance(row,dict):raise Error(400,'Invalid '+key+' entry.')
    item={}
    for column in columns:
     value=row.get(column,'')
     if not isinstance(value,(str,int,float)) or isinstance(value,bool):raise Error(400,'Invalid '+column+'.')
     value=str(value).strip()
     if len(value)>1000:raise Error(400,'Invalid '+column+'.')
     if column in {'target','achieved','amount'} and value:
      try:number=float(value)
      except ValueError:raise Error(400,'Invalid '+column+'.')
      if not 0<=number<=1e12:raise Error(400,'Invalid '+column+'.')
     item[column]=value
    clean[key].append(item)
  stamp=iso();unit=u['unit'];serialized=json.dumps(clean,ensure_ascii=False)
  if revision==0:
   cur=d.q('INSERT INTO sales_manager_dashboard(unit,content,updated,revision) VALUES(?,?,?,1) ON CONFLICT(unit) DO NOTHING',(unit,serialized,stamp))
   if cur.rowcount!=1:raise Error(409,'Dashboard changed. Refresh before editing.')
   new_revision=1
  else:
   cur=d.q('UPDATE sales_manager_dashboard SET content=?,updated=?,revision=revision+1 WHERE unit=? AND revision=?',(serialized,stamp,unit,revision))
   if cur.rowcount!=1:raise Error(409,'Dashboard changed. Refresh before editing.')
   new_revision=revision+1
  audit(d,u,'sales_manager_dashboard_update',unit,'Live sales dashboard')
  return response(200,{'ok':True,'revision':new_revision,'updated':stamp})
 if path=='/api/daily-sales' and method=='GET':
  if u['role'] not in {'sales_employee','sales_manager','ceo','deputy'}:raise Error(403,'Sales reports unavailable.')
  if u['role']=='sales_employee':
   rows=d.all('SELECT r.*,users.name,users.unit FROM daily_sales_reports r JOIN users ON users.id=r.employee_id WHERE r.employee_id=? ORDER BY r.report_date DESC',(u['id'],))
  elif u['role']=='sales_manager':
   rows=d.all('SELECT r.*,users.name,users.unit FROM daily_sales_reports r JOIN users ON users.id=r.employee_id WHERE users.unit=? ORDER BY r.report_date DESC',(u['unit'],))
  else:
   rows=d.all('SELECT r.*,users.name,users.unit FROM daily_sales_reports r JOIN users ON users.id=r.employee_id ORDER BY r.report_date DESC')
  return response(200,rows)
 if path=='/api/daily-sales' and method=='POST':
  if u['role']!='sales_employee':raise Error(403,'Only sales employees can submit daily reports.')
  b=body(e)
  report_date=strfield(b.get('report_date',''),10)
  try:
   parsed=datetime.date.fromisoformat(report_date)
   if parsed.isoformat()!=report_date:raise ValueError()
  except ValueError:raise Error(400,'Enter a valid report date.')
  if parsed>datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=3))).date():raise Error(400,'A daily report cannot be dated in the future.')
  fields=('new_customers','calls','meetings','pricing_requests','quotations_sent','purchase_orders')
  values=[]
  for key in fields:
   value=b.get(key,0)
   if value in ('',None):value=0
   if isinstance(value,bool):raise Error(400,'Daily activity counts must be whole numbers.')
   try:
    number=int(value)
    if number<0 or number>1000000 or str(number)!=str(value).strip():raise ValueError()
   except (ValueError,TypeError,AttributeError):raise Error(400,'Daily activity counts must be whole numbers.')
   values.append(number)
  try:
   opportunity_value=float(b.get('opportunity_value',0) or 0)
   if not 0<=opportunity_value<=1e12:raise ValueError()
  except (ValueError,TypeError):raise Error(400,'Invalid opportunity value.')
  lost_deal_reasons=strfield(b.get('lost_deal_reasons',''),2000)
  stamp=iso()
  d.q('INSERT INTO daily_sales_reports(id,employee_id,report_date,new_customers,calls,meetings,pricing_requests,quotations_sent,purchase_orders,opportunity_value,lost_deal_reasons,created,updated) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(employee_id,report_date) DO UPDATE SET new_customers=excluded.new_customers,calls=excluded.calls,meetings=excluded.meetings,pricing_requests=excluded.pricing_requests,quotations_sent=excluded.quotations_sent,purchase_orders=excluded.purchase_orders,opportunity_value=excluded.opportunity_value,lost_deal_reasons=excluded.lost_deal_reasons,updated=excluded.updated',(str(uuid.uuid4()),u['id'],report_date,*values,opportunity_value,lost_deal_reasons,stamp,stamp))
  audit(d,u,'daily_sales_report_save',u['id'],report_date)
  return response(200,{'ok':True,'report_date':report_date})
 if path=='/api/sales-followups' and method=='GET':
  if u['role'] not in {'sales_employee','sales_manager','ceo','deputy'}:raise Error(403,'Forbidden.')
  base='SELECT f.*,u.name AS employee_name,u.unit FROM sales_followups f JOIN users u ON u.id=f.employee_id'
  if u['role']=='sales_employee':rows=d.all(base+' WHERE f.employee_id=? ORDER BY f.followup_at ASC',(u['id'],))
  elif u['role']=='sales_manager':rows=d.all(base+' WHERE u.unit=? ORDER BY f.followup_at ASC',(u['unit'],))
  else:rows=d.all(base+' ORDER BY f.followup_at ASC')
  return response(200,rows)
 if path=='/api/sales-followups' and method=='POST':
  if u['role']!='sales_employee':raise Error(403,'Only sales representatives can add follow-ups.')
  b=body(e);customer_name=strfield(b.get('customer_name',''),180);followup_at=strfield(b.get('followup_at',''),16);notes=strfield(b.get('notes',''),1000)
  try:
   parsed=datetime.datetime.fromisoformat(followup_at)
   if parsed.strftime('%Y-%m-%dT%H:%M')!=followup_at:raise ValueError()
  except Exception:raise Error(400,'Enter a valid follow-up date and time.')
  if not customer_name:raise Error(400,'Customer name is required.')
  stamp=iso();fid=str(uuid.uuid4())
  d.q('INSERT INTO sales_followups(id,employee_id,customer_name,followup_at,notes,created,updated) VALUES(?,?,?,?,?,?,?)',(fid,u['id'],customer_name,followup_at,notes,stamp,stamp))
  audit(d,u,'sales_followup_created',u['id'],customer_name)
  return response(201,{'id':fid,'ok':True})
 if path.startswith('/api/sales-followups/') and method in {'PUT','DELETE'}:
  if u['role']!='sales_employee':raise Error(403,'Only the owner can manage this follow-up.')
  fid=path.rsplit('/',1)[-1];existing=d.one('SELECT * FROM sales_followups WHERE id=?',(fid,))
  if not existing:raise Error(404,'Follow-up not found.')
  if existing['employee_id']!=u['id']:raise Error(403,'Forbidden.')
  if method=='DELETE':
   d.q('DELETE FROM sales_followups WHERE id=?',(fid,));audit(d,u,'sales_followup_deleted',u['id'],existing['customer_name'])
   return response(200,{'ok':True})
  b=body(e);customer_name=strfield(b.get('customer_name',''),180);followup_at=strfield(b.get('followup_at',''),16);notes=strfield(b.get('notes',''),1000)
  try:
   parsed=datetime.datetime.fromisoformat(followup_at)
   if parsed.strftime('%Y-%m-%dT%H:%M')!=followup_at:raise ValueError()
  except Exception:raise Error(400,'Enter a valid follow-up date and time.')
  if not customer_name:raise Error(400,'Customer name is required.')
  stamp=iso();d.q('UPDATE sales_followups SET customer_name=?,followup_at=?,notes=?,updated=? WHERE id=?',(customer_name,followup_at,notes,stamp,fid))
  audit(d,u,'sales_followup_updated',u['id'],customer_name)
  return response(200,{'ok':True})

 if path=='/api/report-requests' or path.startswith('/api/report-requests/'):
  if method=='GET':
   if u['role']=='ceo':
    rows=d.all('SELECT rr.*,s.name AS sender_name,r.name AS recipient_name FROM report_requests rr JOIN users s ON s.id=rr.sender_id LEFT JOIN users r ON r.id=rr.recipient_id WHERE rr.sender_id=? ORDER BY rr.created DESC',(u['id'],))
   else:
    rows=d.all('SELECT rr.*,s.name AS sender_name,r.name AS recipient_name FROM report_requests rr JOIN users s ON s.id=rr.sender_id LEFT JOIN users r ON r.id=rr.recipient_id WHERE rr.recipient_id=? OR rr.broadcast=1 ORDER BY rr.created DESC',(u['id'],))
   return response(200,rows)
  if path.startswith('/api/report-requests/') and method=='DELETE':
   if u['role']!='ceo':raise Error(403,'Only CEO can delete sent report requests.')
   rid=path.rsplit('/',1)[-1]
   old=d.one('SELECT id,message FROM report_requests WHERE id=? AND sender_id=?',(rid,u['id']))
   if not old:raise Error(404,'Report request not found.')
   d.q('DELETE FROM report_requests WHERE id=? AND sender_id=?',(rid,u['id']))
   audit(d,u,'report_request_deleted',rid,old['message'])
   return response(200,{'ok':True})
  if method=='POST':
   if u['role']!='ceo':raise Error(403,'Only CEO can send report requests.')
   b=body(e);message=strfield(b.get('message',''),3000)
   if not message:raise Error(400,'Write the report request message.')
   broadcast=b.get('broadcast') is True
   target=b.get('recipient_id')
   if broadcast:
    count=d.one("SELECT COUNT(*) AS n FROM users WHERE active=1 AND role<>'ceo'")['n']
    if not count:raise Error(400,'No active employees to notify.')
    rid=str(uuid.uuid4());stamp=iso()
    d.q('INSERT INTO report_requests(id,sender_id,recipient_id,broadcast,message,created) VALUES(?,?,?,?,?,?)',(rid,u['id'],None,1,message,stamp))
    audit(d,u,'report_request_broadcast',rid,str(count)+' employees')
    return response(201,{'id':rid,'recipients':count})
   recipient=d.one('SELECT id,role,active FROM users WHERE id=?',(target,)) if isinstance(target,str) else None
   if not recipient or not recipient['active'] or recipient['role']=='ceo':raise Error(400,'Choose an active employee.')
   rid=str(uuid.uuid4());stamp=iso()
   d.q('INSERT INTO report_requests(id,sender_id,recipient_id,broadcast,message,created) VALUES(?,?,?,?,?,?)',(rid,u['id'],recipient['id'],0,message,stamp))
   audit(d,u,'report_request_sent',rid,recipient['id'])
   return response(201,{'id':rid,'recipients':1})
  raise Error(405,'Method not allowed.')
 if path=='/api/directory' and method=='GET':
  people=d.all('SELECT id,name,unit,role,active FROM users WHERE active=1')
  if u['role'] not in {'ceo','deputy'}:people=[p for p in people if p['unit']==u['unit'] and p['role']!='ceo' or p['id']==u['id']]
  return response(200,people)

 if path=='/api/my-meetings' or path.startswith('/api/my-meetings/'):
  if u['role'] not in {'ceo','deputy','sales_manager','cloud_manager'}:
   raise Error(403,'Managers only.')
  if path=='/api/my-meetings' and method=='GET':
   rows=d.all('SELECT * FROM personal_meetings WHERE owner_id=? ORDER BY meeting_date,meeting_time',(u['id'],))
   return response(200,rows)
  if path=='/api/my-meetings' and method=='POST':
   b=body(e)
   title=strfield(b.get('title',''),120)
   meeting_date=strfield(b.get('meeting_date',''),10)
   meeting_time=strfield(b.get('meeting_time',''),5)
   location=strfield(b.get('location',''),160)
   notes=strfield(b.get('notes',''),2000)
   try:
    md=datetime.date.fromisoformat(meeting_date)
    mt=datetime.time.fromisoformat(meeting_time)
    if md.isoformat()!=meeting_date or mt.strftime('%H:%M')!=meeting_time: raise ValueError()
   except ValueError:
    raise Error(400,'Enter a valid meeting date and time.')
   current_dt=datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=3)))
   if datetime.datetime.combine(md,mt,tzinfo=current_dt.tzinfo)<=current_dt:
    raise Error(400,'Meeting must be scheduled in the future.')
   mid=str(uuid.uuid4());stamp=iso()
   d.q('INSERT INTO personal_meetings(id,owner_id,title,meeting_date,meeting_time,location,notes,created,updated) VALUES(?,?,?,?,?,?,?,?,?)',(mid,u['id'],title,meeting_date,meeting_time,location,notes,stamp,stamp))
   audit(d,u,'personal_meeting_create',mid,title)
   return response(201,{'id':mid})
  if path.startswith('/api/my-meetings/') and method in {'PUT','DELETE'}:
   mid=path.rsplit('/',1)[-1]
   old=d.one('SELECT * FROM personal_meetings WHERE id=? AND owner_id=?',(mid,u['id']))
   if not old: raise Error(404,'Meeting not found.')
   if method=='DELETE':
    d.q('DELETE FROM personal_meetings WHERE id=? AND owner_id=?',(mid,u['id']))
    audit(d,u,'personal_meeting_delete',mid,old['title'])
    return response(200,{'ok':True})
   b=body(e)
   title=strfield(b.get('title',old['title']),120)
   meeting_date=strfield(b.get('meeting_date',old['meeting_date']),10)
   meeting_time=strfield(b.get('meeting_time',old['meeting_time']),5)
   location=strfield(b.get('location',old['location']),160)
   notes=strfield(b.get('notes',old['notes']),2000)
   try:
    md=datetime.date.fromisoformat(meeting_date)
    mt=datetime.time.fromisoformat(meeting_time)
    if md.isoformat()!=meeting_date or mt.strftime('%H:%M')!=meeting_time: raise ValueError()
   except ValueError:
    raise Error(400,'Enter a valid meeting date and time.')
   current_dt=datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=3)))
   if datetime.datetime.combine(md,mt,tzinfo=current_dt.tzinfo)<=current_dt:
    raise Error(400,'Meeting must be scheduled in the future.')
   d.q('UPDATE personal_meetings SET title=?,meeting_date=?,meeting_time=?,location=?,notes=?,updated=? WHERE id=? AND owner_id=?',(title,meeting_date,meeting_time,location,notes,iso(),mid,u['id']))
   audit(d,u,'personal_meeting_update',mid,title)
   return response(200,{'ok':True})
  raise Error(405,'Method not allowed.')
 if path=='/api/users' and method=='GET':
  if u['role']!='ceo':raise Error(403,'CEO only.')
  return response(200,[public_user(x) for x in d.all('SELECT * FROM users ORDER BY username')])
 if path=='/api/users' and method=='POST':
  if u['role']!='ceo':raise Error(403,'CEO only.')
  b=body(e);username=strfield(b.get('username',''),60).lower();name=strfield(b.get('name',''),100);role=b.get('role');unit=b.get('unit')
  if not re.fullmatch('[a-z0-9_.-]{3,60}',username) or not name or role not in ROLES or role=='ceo' or unit not in UNITS:raise Error(400,'Invalid account information.')
  if role in MANAGER and unit!=MANAGER[role] or role=='sales_employee' and unit!=UNITS[1] or role=='cloud_engineer' and unit!=UNITS[2]:raise Error(400,'Role must match department.')
  if d.one('SELECT id FROM users WHERE username=?',(username,)):raise Error(409,'Username already exists.')
  rid=str(uuid.uuid4());d.q('INSERT INTO users(id,username,name,role,unit,password) VALUES(?,?,?,?,?,?)',(rid,username,name,role,unit,password_hash(b.get('password',''))));audit(d,u,'user_create',rid,role);return response(201,{'id':rid})
 if path.startswith('/api/users/') and method=='PUT':
  if u['role']!='ceo':raise Error(403,'CEO only.')
  rid=path.rsplit('/',1)[-1];other=d.one('SELECT * FROM users WHERE id=?',(rid,));b=body(e)
  if not other or other['role']=='ceo':raise Error(403,'Cannot modify this account.')
  if any(k in b for k in ('name','username','role','unit')):
   username=strfield(b.get('username',other['username']),60).lower()
   name=strfield(b.get('name',other['name']),100)
   role=b.get('role',other['role']);unit=b.get('unit',other['unit'])
   if not re.fullmatch('[a-z0-9_.-]{3,60}',username) or not name or role not in ROLES or role=='ceo' or unit not in UNITS:
    raise Error(400,'Invalid account information.')
   if role in MANAGER and unit!=MANAGER[role] or role=='sales_employee' and unit!=UNITS[1] or role=='cloud_engineer' and unit!=UNITS[2]:
    raise Error(400,'Role must match department.')
   duplicate=d.one('SELECT id FROM users WHERE username=? AND id<>?',(username,rid))
   if duplicate:raise Error(409,'Username already exists.')
   d.q('UPDATE users SET username=?,name=?,role=?,unit=? WHERE id=?',(username,name,role,unit,rid))
  if 'active' in b:
   if not isinstance(b['active'],bool):raise Error(400,'Invalid active state.')
   d.q('UPDATE users SET active=? WHERE id=?',(int(b['active']),rid))
  if b.get('password'):
   d.q('UPDATE users SET password=?,must_change=1 WHERE id=?',(password_hash(b['password']),rid))
  d.q('DELETE FROM sessions WHERE user_id=?',(rid,));audit(d,u,'user_manage',rid,'Account updated');return response(200,{'ok':True})
 if path.startswith('/api/users/') and method=='DELETE':
  if u['role']!='ceo':raise Error(403,'CEO only.')
  rid=path.rsplit('/',1)[-1];other=d.one('SELECT * FROM users WHERE id=?',(rid,))
  if not other or other['role']=='ceo' or rid==u['id']:raise Error(403,'Cannot remove this account.')
  # Retain shared company records while detaching the departing employee.
  d.q('UPDATE records SET owner_id=? WHERE owner_id=?',(u['id'],rid))
  d.q('UPDATE records SET assigned_id=NULL WHERE assigned_id=?',(rid,))
  # Remove employee-specific reports and personal appointments.
  for table,col in [('daily_reports','author'),('daily_sales_reports','employee_id'),('sales_followups','employee_id')]:
   d.q(f'DELETE FROM {table} WHERE {col}=?',(rid,))
  d.q('DELETE FROM personal_meetings WHERE owner_id=?',(rid,))
  d.q('DELETE FROM report_requests WHERE recipient_id=?',(rid,))
  # Preserve uploaded finance PDFs while removing their uploader reference.
  d.q('UPDATE khaled_finance_reports SET created_by=? WHERE created_by=?',(u['id'],rid))
  d.q('DELETE FROM sessions WHERE user_id=?',(rid,))
  audit(d,u,'user_removed',rid,other['username']+' · '+other['name'])
  d.q('DELETE FROM users WHERE id=?',(rid,))
  return response(200,{'ok':True})
 if path=='/api/audit' and method=='GET':
  if u['role']!='ceo':raise Error(403,'CEO only.')
  return response(200,d.all('SELECT audit.*,users.name AS actor FROM audit LEFT JOIN users ON users.id=audit.actor_id ORDER BY created DESC LIMIT 500'))
 raise Error(404,'Not found.')
def application(e,start_response):
 try:
  path=e.get('PATH_INFO','/')
  if not path.startswith('/api/'):
   files={'/':('index.html','text/html; charset=utf-8'),'/manager.html':('manager.html','text/html; charset=utf-8'),'/employee.html':('employee.html','text/html; charset=utf-8'),'/manager.js':('manager.js','text/javascript; charset=utf-8'),'/sales-manager.js':('sales-manager.js','text/javascript; charset=utf-8'),'/cloud-manager.js':('cloud-manager.js','text/javascript; charset=utf-8'),'/employee.js':('employee.js','text/javascript; charset=utf-8'),'/daily.js':('daily.js','text/javascript; charset=utf-8'),'/deputy-fahad.js':('deputy-fahad.js','text/javascript; charset=utf-8'),'/khaled-finance.js':('khaled-finance.js','text/javascript; charset=utf-8'),'/app.js':('app.js','text/javascript; charset=utf-8'),'/report-requests.js':('report-requests.js','text/javascript; charset=utf-8'),'/style.css':('style.css','text/css; charset=utf-8')}
   if path not in files or e['REQUEST_METHOD']!='GET':raise Error(404,'Not found.')
   name,typ=files[path];raw=(ROOT/'static'/name).read_bytes();status=200;headers=[]
  else:
   with db() as d:status,obj,headers=handle(d,e)
   raw=json.dumps(obj,ensure_ascii=False).encode();typ='application/json; charset=utf-8'
 except Error as ex:
  status=ex.status;raw=json.dumps({'error':ex.msg}).encode();typ='application/json';headers=[]
 except Exception:
  import traceback;traceback.print_exc();status=500;raw=b'{"error":"Server error. Contact administrator."}';typ='application/json';headers=[]
 from http import HTTPStatus
 start_response(f'{status} {HTTPStatus(status).phrase}',headers+[('Content-Type',typ),('Content-Length',str(len(raw))),('Cache-Control','no-store'),('X-Content-Type-Options','nosniff'),('X-Frame-Options','DENY'),('Referrer-Policy','no-referrer'),('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")]);return [raw]
if __name__=='__main__':
 init_db()
 from wsgiref.simple_server import make_server
 print('Development server: http://127.0.0.1:8080')
 make_server('127.0.0.1',8080,application).serve_forever()
