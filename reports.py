"""Daily reporting, reviewer routing and versioned submissions."""
import datetime as dt
import json
from decimal import Decimal, InvalidOperation
from urllib.parse import parse_qs

ROUTE = {"sales_employee":"sales_manager","cloud_engineer":"cloud_manager","sales_manager":"deputy","cloud_manager":"deputy","accountant":"ceo","deputy":"ceo","employee":"ceo","ceo":None}
FIELDS = {
 "sales_employee":"Customers contacted|Calls #|Meetings #|RFQs #|Quotes sent #|Quoted SAR|Direct cost SAR|Orders won SAR|Next client action|Follow-up date|Lost deal reasons",
 "sales_manager":"Open quotations SAR|Customer orders SAR|Supplier orders SAR|Purchase references|Supplier and terms|Delivery status|Licences activated #|Ready to invoice SAR|Delayed deliveries|Funding request SAR",
 "cloud_manager":"New prospects #|Assessments #|Active POCs #|Migration progress %|Active contracts #|Active MRR SAR|Monthly delivery cost SAR|SLA cases #|Within SLA #|Escalations",
 "cloud_engineer":"Customer and project|Service|Hours #|Progress %|Alerts #|Incidents #|Resolved #|Impact and root cause|Fix and verification|Backup result|Service status",
 "accountant":"الرصيد البنكي (ريال)|المبالغ المحصلة اليوم (ريال)|المبالغ المدفوعة اليوم (ريال)|مستحقات العملاء المتأخرة (ريال)|مستحقات الموردين (ريال)|المصروفات اليومية (ريال)|التسهيلات البنكية المستخدمة (ريال)|التسهيلات البنكية المتاحة (ريال)|إيرادات قسم الهاردوير (ريال)|تكاليف قسم الهاردوير (ريال)|إيرادات قسم الكلاود (ريال)|تكاليف قسم الكلاود (ريال)",
 "deputy":"Management decisions followed up|Department exceptions|Staff matters|Delayed commitments|Recommended decisions",
 "employee":"Work references","ceo":"Private executive notes"}
COMMON=["Results","Unfinished work and reasons","Blockers","Decision needed","Next working day"]
SCHEMA="""CREATE TABLE IF NOT EXISTS daily_reports(author TEXT REFERENCES users(id),workday TEXT,stage TEXT NOT NULL,content TEXT NOT NULL,feedback TEXT NOT NULL,updated TEXT NOT NULL,revision INTEGER NOT NULL,PRIMARY KEY(author,workday))"""
def fields(role): return FIELDS[role].split("|")+( [] if role=="accountant" else COMMON )
def reviewable(u,v):
 if u["id"]==v["id"] or v["role"]=="ceo":return False
 if u["role"]=="ceo":return True
 if u["role"]=="deputy":return ROUTE[v["role"]]=="deputy"
 # Department managers are mapped to their business unit; do not let a
 # stale/misconfigured manager profile unit hide the reports of their team.
 department={"sales_manager":"Hardware & Software","cloud_manager":"Cloud Services"}.get(u["role"])
 if department:return ROUTE[v["role"]]==u["role"] and v["unit"]==department
 return ROUTE[v["role"]]==u["role"] and u["unit"]==v["unit"]
def handle_report(d,u,e,body,Error,audit,iso):
 def fail(code,msg): raise Error(code,msg)
 def date(s):
  try:return dt.date.fromisoformat(s).isoformat()
  except (TypeError,ValueError):fail(400,"Invalid date")
 today=dt.datetime.now(dt.timezone(dt.timedelta(hours=3))).date().isoformat()
 if e["REQUEST_METHOD"]=="GET":
  q=parse_qs(e.get("QUERY_STRING",""));start=date(q.get("from",[today])[0]);end=date(q.get("to",[start])[0])
  if not 0<=(dt.date.fromisoformat(end)-dt.date.fromisoformat(start)).days<=31:fail(400,"Select up to 32 days")
  # Close prior-day accountant drafts at the Riyadh day boundary.
  d.q("UPDATE daily_reports SET stage='Submitted',updated=?,revision=revision+1 WHERE stage='Draft' AND workday<? AND author IN (SELECT id FROM users WHERE role='accountant')",(iso(),today))
  team=[];items=[]
  for v in d.all("SELECT id,name,role,unit,active FROM users ORDER BY name"):
   mine=v["id"]==u["id"]
   if not mine and not reviewable(u,v):continue
   v["reviewer"]=ROUTE[v["role"]];v["fields"]=fields(v["role"]);team.append(v)
   for r in d.all("SELECT * FROM daily_reports WHERE author=? AND workday BETWEEN ? AND ? ORDER BY workday DESC",(v["id"],start,end)):
    if not mine and r["stage"]=="Draft" and v["role"]!="accountant":continue
    r["content"]=json.loads(r["content"]);items.append(r)
  return 200,dict(team=team,items=items,fields=fields(u["role"])),[]
 if e["REQUEST_METHOD"]=="DELETE":
  b=body(e);target=b.get("author",u["id"]);day=date(b.get("workday"))
  if u["role"]!="sales_employee" or target!=u["id"]:fail(403,"Only Sales Employees can delete their own reports.")
  old=d.one("SELECT * FROM daily_reports WHERE author=? AND workday=?",(target,day))
  if not old:fail(404,"Report not found.")
  if old["stage"]=="Approved":fail(403,"Approved reports cannot be deleted.")
  if b.get("revision")!=old["revision"]:fail(409,"Report changed. Reload before deleting.")
  cur=d.q("DELETE FROM daily_reports WHERE author=? AND workday=? AND revision=?",(target,day,old["revision"]))
  if cur.rowcount!=1:fail(409,"Report changed. Reload before deleting.")
  audit(d,u,"report_deleted",target,day)
  return 200,{"ok":True},[]
 if e["REQUEST_METHOD"]!="POST":fail(405,"Invalid method")
 b=body(e);target=b.get("author",u["id"]);day=date(b.get("workday"))
 if day>today:fail(400,"Choose today or an earlier date")
 v=d.one("SELECT id,role,unit FROM users WHERE id=?",(target,))
 if not v or (target!=u["id"] and not reviewable(u,v)):fail(403,"Outside your team")
 old=d.one("SELECT * FROM daily_reports WHERE author=? AND workday=?",(target,day));rev=old["revision"] if old else 0
 if b.get("revision")!=rev:fail(409,"Report changed. Reload before editing.")
 stage=b.get("stage")
 if target==u["id"]:
  if u["role"]=="accountant":
   if day!=today:fail(403,"انتهى وقت تعديل التقرير اليومي.")
   if stage not in ("Draft","Submitted"):fail(403,"Invalid report action")
  elif stage not in ("Draft","Submitted") or old and old["stage"] not in ("Draft","Returned"):fail(403,"Report locked")
  obj=b.get("content");feedback=old["feedback"] if old else ""
  if not isinstance(obj,dict):fail(400,"Invalid details")
  clean={}
  for key in fields(u["role"]):
   val=obj.get(key,"")
   if not isinstance(val,str) or len(val)>3000:fail(400,"Invalid field")
   val=val.strip()
   if not val:continue
   if key.endswith((" SAR"," #"," %"," (ريال)")):
    try:n=Decimal(val)
    except InvalidOperation:fail(400,key)
    if not n.is_finite() or n<0 or n>10**12 or n.as_tuple().exponent < -2 or key.endswith(" %") and n>100 or key.endswith(" #") and key!="Hours #" and n!=int(n) or key=="Hours #" and n>24:fail(400,key)
   if key=="Follow-up date":val=date(val)
   clean[key]=val
  if u["role"]=="accountant" and any(k not in clean for k in fields("accountant")):fail(400,"يرجى إدخال قيمة لكل بند، واكتب 0 إذا لم توجد حركة.")
  if stage=="Submitted" and u["role"] not in ("accountant","sales_employee") and not all(clean.get(k) for k in ("Results","Next working day")):fail(400,"Enter results and next working day.")
  def derived(key,a,b,op):
   if a in clean and b in clean:clean[key]=str(op(Decimal(clean[a]),Decimal(clean[b])))
  derived("Quoted gross profit SAR","Quoted SAR","Direct cost SAR",lambda a,b:a-b)
  derived("Available facility SAR","Facility limit SAR","Facility used SAR",lambda a,b:a-b)
  if "Within SLA #" in clean and "SLA cases #" in clean:
   total=Decimal(clean["SLA cases #"]);ok=Decimal(clean["Within SLA #"])
   if ok>total:fail(400,"Check SLA counts")
   if total:clean["SLA met %"]=str(round(100*ok/total,2))
  if "Shared costs SAR" in clean:
   hw=round(Decimal(clean["Shared costs SAR"])/2,2)
   for dept,share in [("Hardware",hw),("Cloud",Decimal(clean["Shared costs SAR"])-hw)]:
    clean[dept+" shared SAR"]=str(share)
    derived(dept+" result SAR",dept+" revenue SAR",dept+" costs SAR",lambda a,b:a-b-share)
  content=json.dumps(clean,ensure_ascii=False)
  if u["role"] in ("ceo","accountant"):stage="Draft"
 else:
  if not old or old["stage"]!="Submitted" or stage not in ("Approved","Returned"):fail(403,"Not awaiting review")
  feedback=b.get("feedback","")
  if not isinstance(feedback,str) or len(feedback)>1500 or stage=="Returned" and not feedback.strip():fail(400,"Provide a reason for return")
  content=old["content"]
 if rev:
  cur=d.q("UPDATE daily_reports SET content=?,stage=?,feedback=?,updated=?,revision=revision+1 WHERE author=? AND workday=? AND revision=?",(content,stage,feedback,iso(),target,day,rev))
 else:
  cur=d.q("INSERT INTO daily_reports VALUES(?,?,?,?,?,?,1) ON CONFLICT(author,workday) DO NOTHING",(target,day,stage,content,feedback,iso()))
 if cur.rowcount!=1:fail(409,"Report changed. Reload.")
 audit(d,u,"report_"+stage,target,day)
 return 200,{"ok":True},[]
