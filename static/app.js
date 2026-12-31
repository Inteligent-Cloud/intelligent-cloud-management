'use strict';
const $=id=>document.getElementById(id), esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const UNITS=['Corporate','Hardware & Software','Cloud Services'], roles=['deputy','sales_manager','cloud_manager','sales_employee','cloud_engineer','accountant','employee'], labels={day:'Dashboard',daily:'Daily reports',overview:'Executive overview','sales-board':'Sales Manager Dashboard','cloud-board':'Cloud Manager Dashboard',agenda:'Daily tasks',approvals:'Approvals',finance:'Finance',collections:'Collections & payables',sales:'Sales pipeline',customers:'Customers',operations:'Operations',contracts:'Contracts & renewals',people:'Employee KPIs',targets:'Business targets',risks:'Risks & issues',meetings:'Meeting minutes',users:'User administration',audit:'Activity log',password:'Change password','deputy-board':'Fahad · Live Dashboard','report-requests':'Send report request','report-inbox':'Report requests'};
const statuses={agenda:['Open','In progress','Done','Needs review','Approved'],approvals:['Pending','Approved','Rejected'],finance:['Recorded','Outstanding','Collected','Paid'],collections:['Open','Partially settled','Settled','Disputed'],sales:['Lead','Assessment','Proposal','Negotiation','Won','Lost'],customers:['Prospect','Active','Inactive'],operations:['Not started','In progress','At risk','Complete'],contracts:['Active','Renewal pending','Expired','Closed'],people:['Active','Completed','Deferred'],targets:['Active','Completed','Deferred'],risks:['Open','Mitigating','Resolved'],meetings:['Scheduled','Actions pending','Closed']};
const specifics={agenda:[['kind','Category',['CEO task','Meeting','Follow-up','Financial review','Sales review','Operations review','General task']],['priority','Priority',['High','Medium','Low']]],approvals:[['amount','Amount (SAR)','number']],finance:[['type','Type',['Revenue','Cost','Cash balance','Receivable']],['amount','Amount (SAR)','number']],collections:[['type','Direction',['Customer receivable','Supplier payable']],['company','Customer / supplier','text'],['amount','Invoice amount (SAR)','number'],['paid','Amount settled (SAR)','number']],sales:[['amount','Contract value (SAR)','number'],['mrr','Monthly recurring revenue (SAR)','number']],customers:[['contact','Contact person','text'],['phone','Phone','tel'],['email','Email','email']],operations:[],contracts:[['company','Customer / supplier','text'],['amount','Contract value (SAR)','number']],people:[['metric','Measure','text'],['target','Target','number'],['actual','Actual','number']],targets:[['metric','Measure','text'],['target','Target','number'],['actual','Actual','number']],risks:[['priority','Severity',['High','Medium','Low']]],meetings:[['time','Meeting time','time'],['location','Meeting location','text']]};
const roleLabel=r=>r==='sales_employee'?'Sales Executive':r.replace(/_/g,' ').replace(/\b\w/g,c=>c.toUpperCase()).replace('Ceo','CEO'), today=()=>{let x=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Riyadh',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).map(p=>[p.type,p.value]));return x.year+'-'+x.month+'-'+x.day}, addDays=(d,n)=>{let x=new Date(d+'T12:00Z');x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10)};
const niceDate=(d,opts={day:'numeric',month:'short',year:'numeric'})=>d?new Date(d.slice(0,10)+'T12:00:00Z').toLocaleDateString('en-GB',{...opts,timeZone:'UTC'}):'—';
let me=null,csrf='',categories=[],records=[],directory=[],personalMeetings=[],dailySalesReports=[],salesFollowups=[],reportFrom='',reportTo='',page='day',scope='All units',day=today(),meetingPeriod='today',edit=null,userRows=[],auditRows=[],refreshTimer=null,boardRefreshTimer=null,toastTimer=null,busy=false,loadError='',menuOpen=false,ui={q:'',status:'',priority:'',assignee:''};
const ceo=()=>me?.role==='ceo',manager=()=>['ceo','deputy','sales_manager','cloud_manager'].includes(me?.role),money=v=>Number(v).toLocaleString('en-SA',{maximumFractionDigits:2})+' SAR',name=id=>directory.find(u=>u.id===id)?.name|| (id===me?.id?me.name:'Restricted user');
const toast=(m,type='success')=>{const t=$('toast');t.textContent=m;t.className=type;t.style.display='block';clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.style.display='none',4000)}, fail=e=>toast(e.message||'Request failed','error');
const ICONS={day:'M3 3h8v8H3zM13 3h8v5h-8zM13 10h8v11h-8zM3 13h8v8H3z',overview:'M4 20V11M10 20V4M16 20v-7M22 20H2',agenda:'M9 6h11M9 12h11M9 18h11M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2',approvals:'M12 3l8 3v6c0 5-3.5 7.500-8 9-4.500-1.500-8-4-8-9V6zM8.500 12l2.500 2.500 4.500-5',finance:'M3 6h18v12H3zM12 9.500a2.500 2.500 0 100 5 2.500 2.500 0 100-5M6 9v6M18 9v6',collections:'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6',sales:'M3 17l6-6 4 4 8-8M15 7h6v6',customers:'M4 21V5l8-2v18M12 9h8v12M2 21h20M7 8h2M7 12h2M7 16h2M15 13h2M15 17h2',operations:'M12 8a4 4 0 100 8 4 4 0 100-8M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2',contracts:'M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6',people:'M9 11a4 4 0 100-8 4 4 0 100 8M2 21c0-4 3-6 7-6s7 2 7 6M17 4a4 4 0 010 7M18 15c2.500.800 4 2.800 4 6',targets:'M12 3a9 9 0 100 18 9 9 0 100-18M12 8a4 4 0 100 8 4 4 0 100-8M12 11.500v1',risks:'M12 4l10 16H2zM12 10v4M12 17v.500',meetings:'M4 5h16v16H4zM4 10h16M8 3v4M16 3v4',users:'M10 11a4 4 0 100-8 4 4 0 100 8M3 21c0-4 3-6 7-6M18 14v7M14.500 17.500h7',audit:'M12 3a9 9 0 100 18 9 9 0 100-18M12 7v5l3 2',password:'M6 11h12v10H6zM9 11V7a3 3 0 016 0v4',refresh:'M20 11a8 8 0 10-2 6M20 4v7h-7',menu:'M4 6h16M4 12h16M4 18h16',logout:'M10 4H4v16h6M9 12h11M16 8l4 4-4 4',plus:'M12 5v14M5 12h14',check:'M5 12l5 5 9-10',clock:'M12 3a9 9 0 100 18 9 9 0 100-18M12 7v5h4',search:'M11 4a7 7 0 100 14 7 7 0 100-14M16 16l5 5'};
const icon=n=>'<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="'+(ICONS[n]||ICONS.agenda)+'"/></svg>';
const initials=n=>String(n||'?').trim().split(/\s+/).slice(0,2).map(w=>w[0]).join('').toUpperCase();

async function api(path,method='GET',body){
 let r,v;
 try{r=await fetch('/api/'+path,{method,headers:{'Content-Type':'application/json','X-CSRF-Token':csrf},...(body!==undefined?{body:JSON.stringify(body)}:{})});v=await r.json()}catch{throw Error('Cannot reach the server. Check your connection and try again.')}
 if(!r.ok){if(r.status===401&&path!=='login'){me=null;clearInterval(refreshTimer);clearInterval(boardRefreshTimer);$('editor').close();loginView()}let err=Error(v.error||'Request failed');err.status=r.status;throw err}
 return v
}
const selected=()=>records.filter(r=>scope==='All units'||r.unit===scope), isOpen=r=>!['Done','Approved','Rejected','Complete','Closed','Resolved','Lost','Won','Inactive','Settled','Expired','Completed','Deferred'].includes(r.status);
const isLate=r=>Boolean(r.due&&r.due<today()&&isOpen(r)), isMine=r=>r.owner_id===me.id||r.assigned_id===me.id;

/* ---------- Shared components ---------- */
function metric(label,value,sub,ic='',tone='',go='',tab=''){
 const inner=(ic?'<i class="metric-icon '+tone+'">'+icon(ic)+'</i>':'')+'<span>'+esc(label)+'</span><strong>'+esc(value)+'</strong><small>'+esc(sub)+'</small>';
 return go?'<button class="metric '+tone+'" data-page="'+go+'" data-tab="'+esc(tab)+'">'+inner+'</button>':'<div class="metric '+tone+'">'+inner+'</div>'
}
const TONES={good:['Done','Approved','Complete','Won','Settled','Resolved','Collected','Paid','Completed'],warn:['High','Pending','At risk','Needs review','Renewal pending','Actions pending','Disputed'],bad:['Rejected','Overdue','Lost','Expired'],info:['In progress','Mitigating','Partially settled']};
function pill(s){return '<span class="pill '+(Object.keys(TONES).find(k=>TONES[k].includes(s))||'')+'">'+esc(s)+'</span>'}
function empty(s='No records yet.'){return '<div class="empty">'+esc(s)+'</div>'}
function panel(title,content,action='',cls=''){return '<section class="panel '+cls+'"><div class="panelhead"><h2>'+esc(title)+'</h2>'+action+'</div>'+content+'</section>'}
const viewAll=(p,tab='',text='View all')=>'<button class="link" data-page="'+p+'" data-tab="'+esc(tab)+'">'+esc(text)+'</button>';
function field(k,label,t,v='',wide=false,required=false){return '<label class="field '+(wide?'wide':'')+'">'+esc(label)+(Array.isArray(t)?'<select name="'+k+'">'+t.map(o=>{let x=typeof o==='string'?{value:o,label:o}:o;return '<option value="'+esc(x.value)+'" '+(String(v)===String(x.value)?'selected':'')+'>'+esc(x.label)+'</option>'}).join('')+'</select>':t==='textarea'?'<textarea name="'+k+'">'+esc(v)+'</textarea>':'<input name="'+k+'" type="'+t+'" value="'+esc(v)+'" '+(required?'required ':'')+(t==='number'?'step="any" min="0"':'')+'>')+'</label>'}
function row(r){return '<div class="row"><div class="grow"><strong>'+esc(r.title)+'</strong><small>'+esc(labels[r.category])+' · '+esc(r.unit)+' · '+esc(r.assigned_id?name(r.assigned_id):'Unassigned')+(r.due?' · '+esc(niceDate(r.due)):'')+'</small></div>'+pill(isLate(r)?'Overdue':r.status)+'<button class="link" data-edit="'+esc(r.id)+'">Open</button></div>'}
function list(r,msg,limit=6){return r.length?r.slice(0,limit).map(row).join('')+(r.length>limit?'<p class="more">+ '+(r.length-limit)+' more</p>':''):empty(msg)}
function dateControls(){return '<div class="datecontrols"><input type="date" id="day" aria-label="Select date" value="'+esc(day)+'"><button class="light" id="today">Today</button></div>'}

/* ---------- Session ---------- */
function loginView(){$('root').innerHTML='<div class="login"><div class="loginbox"><span class="logo">IC</span><h1>Intelligent Cloud</h1><p>Sign in to your personal workspace.</p><form id="login">'+field('username','Username','text','',true,true)+field('password','Password','password','',true,true)+'<p class="error" id="loginError" role="alert"></p><button class="primary">Sign in</button></form></div></div>';$('login').onsubmit=async e=>{e.preventDefault();const b=e.target.querySelector('button');b.disabled=true;b.textContent='Signing in…';try{let r=await api('login','POST',Object.fromEntries(new FormData(e.target)));me=r.user;csrf=r.csrf;await boot()}catch(e){if($('loginError')){$('loginError').textContent=e.message;b.disabled=false;b.textContent='Sign in'}else fail(e)}}}
function errorView(msg){$('root').innerHTML='<div class="login"><div class="loginbox"><span class="logo">IC</span><h1>Something went wrong</h1><p role="alert">'+esc(msg)+'</p><button class="primary" id="retry">Try again</button></div></div>';$('retry').onclick=start}
async function boot(){let s=await api('me');me=s.user;if(me.role==='accountant')localStorage.setItem('ic-language','ar');csrf=s.csrf;categories=s.categories;const target=manager()?'/manager.html':'/employee.html';if(location.pathname!==target){location.replace(target);return}page=me.must_change?'password':me.role==='deputy'?'deputy-board':me.role==='accountant'?'finance':me.role==='cloud_engineer'?'daily':'day';scope='All units';resetFilters();if(!me.must_change){busy=true;render();try{await reload(false)}catch(e){if(!me)return;loadError=e.message}busy=false}render();clearInterval(refreshTimer);clearInterval(boardRefreshTimer);refreshTimer=setInterval(()=>{if(me&&!me.must_change&&!$('editor').open&&['day','overview','sales-board','cloud-board','deputy-board','report-inbox','report-requests'].includes(page)&&!document.hidden)reload().catch(()=>{})},45000);if(['sales_manager','cloud_manager','ceo','deputy','accountant'].includes(me.role))boardRefreshTimer=setInterval(async()=>{if(me&&!me.must_change&&['day','overview','sales-board','cloud-board','deputy-board','finance'].includes(page)&&!document.hidden){try{let changed=false;if(['sales_manager','ceo'].includes(me.role))changed=(await fetchSalesManagerBoard())||changed;if(['cloud_manager','ceo'].includes(me.role))changed=(await fetchCloudManagerBoard())||changed;if(['deputy','ceo'].includes(me.role))changed=(await fetchDeputyFahadBoard())||changed;if(['accountant','ceo'].includes(me.role))changed=(await fetchKhaledFinanceBoard())||changed;if(changed&&page==='finance')render()}catch{}}},8000)}
async function reload(draw=true){const canDaily=['sales_employee','sales_manager','ceo','deputy'].includes(me?.role);const jobs=[api('records'),api('directory'),fetchReports()];if(canDaily){jobs.push(api('daily-sales'));jobs.push(api('sales-followups'));}jobs.push(api('report-requests'));const result=await Promise.all(jobs);reportRequests=result.pop();records=result[0];directory=result[1];reports=result[2];dailySalesReports=canDaily?result[3]:[];salesFollowups=canDaily?result[4]:[];if(['sales_manager','ceo'].includes(me?.role))await fetchSalesManagerBoard();if(['cloud_manager','ceo'].includes(me?.role))await fetchCloudManagerBoard();if(['deputy','ceo'].includes(me?.role))await fetchDeputyFahadBoard();if(['accountant','ceo'].includes(me?.role))await fetchKhaledFinanceBoard();loadError='';if(draw)render()}
function resetFilters(tab=''){ui={q:'',status:tab,priority:'',assignee:''}}
async function navigate(p,tab=''){page=p;resetFilters(tab);menuOpen=false;loadError='';window.scrollTo(0,0);const remote=['users','audit','my-meetings','daily','deputy-board','finance','report-requests','report-inbox'].includes(p);busy=remote;render();try{if(p==='daily')reports=await fetchReports();if(p==='report-requests'||p==='report-inbox')reportRequests=await api('report-requests');if(p==='users')userRows=await api('users');if(p==='audit')auditRows=await api('audit');if(p==='my-meetings')personalMeetings=await api('my-meetings');if(p==='deputy-board')await fetchDeputyFahadBoard();if(p==='finance'&&['accountant','ceo'].includes(me?.role))await fetchKhaledFinanceBoard()}catch(e){if(!me)return;loadError=e.message}if(remote&&page===p){busy=false;render()}}
function start(){$('root').innerHTML='<div class="boot"><span class="spinner"></span>Loading workspace…</div>';boot().catch(e=>{if(e.status===401)loginView();else errorView(e.message)})}

/* ---------- Pages ---------- */
function meetingPanel(){
  const selectedDate=new Date(day+'T12:00:00Z');
  const weekStart=addDays(day,-selectedDate.getUTCDay());
  const monthStart=day.slice(0,7)+'-01';
  const nextMonth=new Date(Date.UTC(selectedDate.getUTCFullYear(),selectedDate.getUTCMonth()+1,1)).toISOString().slice(0,10);
  const from=meetingPeriod==='today'?day:meetingPeriod==='weekly'?weekStart:monthStart;
  const to=meetingPeriod==='today'?day:meetingPeriod==='weekly'?addDays(weekStart,6):addDays(nextMonth,-1);
  const rows=selected().filter(x=>x.category==='meetings'&&x.due>=from&&x.due<=to)
   .sort((a,b)=>(a.due||'').localeCompare(b.due||'')||(a.payload.time||'').localeCompare(b.payload.time||''));
  const tabs='<div class="tabs meeting-period-tabs" role="group" aria-label="Meeting period">'+[['today','Today'],['weekly','Weekly'],['monthly','Monthly']].map(([v,l])=>'<button data-meeting-period="'+v+'" class="'+(meetingPeriod===v?'active':'')+'" aria-pressed="'+(meetingPeriod===v)+'">'+l+'</button>').join('')+'</div>';
  const body=tabs+(rows.length?'<div class="summary">'+rows.map(x=>
   '<div><span><b>'+esc(x.payload.time||'Time not set')+'</b><small>'+esc(x.due===day?'Today':niceDate(x.due))+' · '+esc(x.title)+' · '+esc(x.unit)+'</small></span><button class="link" data-edit="'+esc(x.id)+'">Open</button></div>'
  ).join('')+'</div>':empty(meetingPeriod==='today'?'No meetings scheduled for this day.':meetingPeriod==='weekly'?'No meetings scheduled for this week.':'No meetings scheduled for this month.'));
  return panel('Today’s meetings',body,
   '<button class="primary small" data-meeting-create>＋ New meeting</button> '+dateControls());
}
function dayView(){return me?.role==='deputy'?deputyFahadBoardView():me?.role==='sales_manager'?salesManagerBoardView():me?.role==='cloud_manager'?cloudManagerBoardView():manager()?managerDashboard():employeeDashboard()}
async function loadRoutine(){let b=$('routine');if(b)b.disabled=true;const items=[['Corporate','Review bank balances and cash priorities'],['Hardware & Software','Review overdue customer collections'],['Hardware & Software','Review supplier payments and pending orders'],['Hardware & Software','Review sales pipeline and quotations'],['Cloud Services','Review prospects, assessments and MRR'],['Cloud Services','Review service operations and delivery risks'],['Corporate','Review employee tasks, approvals and tomorrow’s priorities']];let n=0;try{for(let [unit,title] of items){if(scope!=='All units'&&scope!==unit)continue;if(records.some(x=>x.category==='agenda'&&x.title===title&&x.unit===unit&&x.due===day))continue;await api('records','POST',{category:'agenda',unit,title,due:day,status:'Open',assigned_id:me.id,payload:{kind:'CEO task',priority:'High',notes:'Daily CEO routine'}});n++}await reload();toast(n?n+' routine tasks added':'Routine already exists for this day.')}catch(e){await reload().catch(()=>{});fail(e)}}

function taskActions(r){
 const id=esc(r.id),btn=(status,text,cls='light')=>'<button class="'+cls+' small" data-progress="'+id+'" data-status="'+status+'">'+text+'</button>';
 if(manager())return '<button class="link" data-edit="'+id+'">'+(r.status==='Needs review'?'Review':'Open')+'</button>'+(r.status==='Needs review'?btn('Approved','Approve','primary'):'');
 if(r.status==='Approved'||!isMine(r))return '<button class="link" data-edit="'+id+'">View</button>';
 return '<button class="link" data-edit="'+id+'">Update</button>'+(r.status==='Open'?btn('In progress','Start'):'')+(['Open','In progress'].includes(r.status)?btn('Done','Done'):'')+(r.status!=='Needs review'?btn('Needs review','Submit for review'):'')
}
function table(r){
 if(!r.length)return empty(records.some(x=>x.category===page)?'Nothing matches these filters.':page==='agenda'&&!manager()?'No tasks have been assigned to you yet.':'No records in this view yet.');
 const task=page==='agenda', cell=(label,v,cls='')=>'<td data-label="'+label+'"'+(cls?' class="'+cls+'"':'')+'>'+v+'</td>';
 const person=id=>id?'<span class="person"><i class="avatar small">'+esc(initials(name(id)))+'</i>'+esc(name(id))+'</span>':'—';
 const due=x=>'<span class="'+(isLate(x)?'late':'')+'">'+esc(niceDate(x.due))+'</span>';
 const head=task?['Meeting','Assigned to','Department','Priority','Date','Status','Actions']:['Title','Department','Status','Due date','Assigned to','Details','Action'];
 return '<div class="tablewrap"><table><thead><tr>'+head.map(h=>'<th scope="col">'+h+'</th>').join('')+'</tr></thead><tbody>'+r.map(x=>'<tr>'+(task?
  cell('Task','<b>'+esc(x.title)+'</b>'+(x.payload.kind?'<small>'+esc(x.payload.kind)+'</small>':'')+(x.payload.notes?'<small>'+esc(x.payload.notes)+'</small>':''),'title')+cell('Assigned to',person(x.assigned_id))+cell('Department',esc(x.unit))+cell('Priority',x.payload.priority?pill(x.payload.priority):'—')+cell('Due date',due(x))+cell('Status','<span>'+pill(x.status)+(isLate(x)?' '+pill('Overdue'):'')+'</span>')+cell('Actions','<div class="task-actions">'+(x.payload.kind==='Meeting'&&x.payload.meeting_record_id?'<button class="link" data-edit="'+esc(x.payload.meeting_record_id)+'">Open meeting</button>':taskActions(x))+'</div>','actions'):
  cell('Title','<b>'+esc(x.title)+'</b>','title')+cell('Department',esc(x.unit))+cell('Status',pill(x.status))+cell('Due date',due(x))+cell('Assigned to',person(x.assigned_id))+cell('Details',Object.entries(x.payload).filter(([k])=>k!=='notes').map(([k,v])=>esc(k)+': '+esc(['amount','paid','mrr'].includes(k)?money(v):v)).join('<br>')||'—')+cell('Action','<button class="link" data-edit="'+esc(x.id)+'">Open</button>','actions'))+'</tr>').join('')+'</tbody></table></div>'
}
function filtered(){
 const q=ui.q.trim().toLowerCase();
 return selected().filter(x=>x.category===page
  &&(page!=='agenda'||x.payload?.kind==='Meeting')
  &&(!ui.status||(ui.status==='Overdue'?isLate(x):x.status===ui.status))
  &&(!ui.priority||x.payload.priority===ui.priority)
  &&(!ui.assignee||(ui.assignee==='none'?!x.assigned_id:x.assigned_id===ui.assignee))
  &&(!q||[x.title,x.unit,x.status,x.due,x.assigned_id?name(x.assigned_id):'',...Object.values(x.payload)].join(' ').toLowerCase().includes(q)))
}
const option=(v,l,cur)=>'<option value="'+esc(v)+'"'+(String(v)===cur?' selected':'')+'>'+esc(l)+'</option>';
function recordsView(){
 const task=page==='agenda';
 const all=selected().filter(x=>x.category===page&&(!task||x.payload?.kind==='Meeting'));
 const tabs='';
 const people=[...new Set(all.map(x=>x.assigned_id).filter(Boolean))];
 return '<section class="panel">'+tabs+'<div class="toolbar"><label class="searchbox">'+icon('search')+'<input id="search" type="search" placeholder="Search '+(task?'daily meetings':'records')+'" aria-label="Search" value="'+esc(ui.q)+'"></label>'+
 (task?'':'<select id="filter" aria-label="Status">'+option('','All statuses',ui.status)+statuses[page].map(s=>option(s,s,ui.status)).join('')+'</select>')+(page==='customers'?'<button class="light" id="pdf">Export PDF</button>':'')+'<button class="light" id="csv">Export CSV</button></div><div id="recordtable">'+table(filtered())+'</div></section>'
}
function myMeetingsView(){
 const rows=personalMeetings.length?'<div class="tablewrap"><table><thead><tr><th>Appointment</th><th>Date</th><th>Time</th><th>Location</th><th>Actions</th></tr></thead><tbody>'+personalMeetings.map(m=>'<tr><td>'+esc(m.title)+'<small>'+esc(m.notes||'')+'</small></td><td>'+esc(niceDate(m.meeting_date))+'</td><td>'+esc(m.meeting_time)+'</td><td>'+esc(m.location||'—')+'</td><td class="actions"><button class="link" data-meeting-edit="'+esc(m.id)+'">Edit</button><button class="link" data-meeting-delete="'+esc(m.id)+'">Delete</button></td></tr>').join('')+'</tbody></table></div>':empty('No personal appointments scheduled.');
 return panel('مواعيد واجتماعات أبو فهد',rows,'<button class="primary" data-meeting-new>＋ New appointment</button>')
}
function userView(){return panel('Create employee account','<form class="accountform grid2" id="accountform">'+field('name','Full name','text','',false,true)+field('username','Username','text','',false,true)+field('role','Role',roles.map(x=>({value:x,label:roleLabel(x)})))+field('unit','Department',UNITS)+field('password','Temporary password (at least 8 characters)','password','',true,true)+'<button class="primary">Create user</button></form>')+panel('Employee accounts',userRows.length?'<div class="tablewrap"><table><thead><tr><th>Name</th><th>Username</th><th>Role</th><th>Unit</th><th>Active</th><th>Manage</th></tr></thead><tbody>'+userRows.map(u=>'<tr><td data-label="Name" class="title"><span class="person"><i class="avatar small">'+esc(initials(u.name))+'</i><b>'+esc(u.name)+'</b></span></td><td data-label="Username">'+esc(u.username)+'</td><td data-label="Role">'+esc(roleLabel(u.role))+'</td><td data-label="Unit">'+esc(u.unit)+'</td><td data-label="Active">'+(u.active?'<span class="pill good">Yes</span>':'<span class="pill bad">No</span>')+'</td><td data-label="Manage" class="actions">'+(u.role==='ceo'?'Owner':'<button class="link" data-user-edit="'+esc(u.id)+'">Edit</button><button class="link" data-toggle="'+esc(u.id)+'">'+(u.active?'Deactivate':'Activate')+'</button><button class="link" data-reset="'+esc(u.id)+'">Reset password</button><button class="link danger" data-user-delete="'+esc(u.id)+'">Remove employee</button>')+'</td></tr>').join('')+'</tbody></table></div>':empty('No accounts yet.'),'','recordpanel')}
function auditTable(rows){return rows.length?'<div class="tablewrap"><table><thead><tr><th>Time (UTC)</th><th>Actor</th><th>Action</th><th>Details</th></tr></thead><tbody>'+rows.map(x=>'<tr><td data-label="Time (UTC)">'+esc(x.created.replace('T',' ').slice(0,19))+'</td><td data-label="Actor" class="title">'+esc(x.actor||x.actor_id)+'</td><td data-label="Action">'+esc(x.action.replace(/_/g,' '))+'</td><td data-label="Details">'+esc(x.details)+'</td></tr>').join('')+'</tbody></table></div>':empty('No matching activity.')}
function auditView(){return panel('Recent activity (latest 500)','<div class="toolbar"><label class="searchbox">'+icon('search')+'<input id="auditsearch" type="search" placeholder="Search activity" aria-label="Search activity"></label></div><div id="audittable">'+auditTable(auditRows)+'</div>')}
function passwordView(){return panel(me.must_change?'Set your own password':'Change password','<form id="pwform" class="accountform">'+field('old','Current password','password','',true,true)+field('new','New password (8–128 characters)','password','',true,true)+'<button class="primary">Save password</button><p id="pwerror" class="error" role="alert"></p></form>')}

/* ---------- Shell ---------- */
function navGroups(){
 if(me.must_change)return [['Account',['password']]];
 if(['sales_manager','cloud_manager'].includes(me.role))return [['Workspace',['day','daily','report-inbox']],['Account',['password']]];
 if(ceo())return [['Workspace',['day','daily','overview','sales-board','cloud-board','deputy-board','my-meetings']],['Work',['agenda','approvals','risks']],['Business',['customers']],['Finance',['finance']],['Performance',['people','targets']],['Administration',['report-requests','users','audit']],['Account',['password']]];
 const allowed=ks=>ks.filter(k=>categories.includes(k));
 if(me.role==='accountant')return [['Workspace',['report-inbox']],['Finance',['finance']],['Account',['password']]];
 if(me.role==='cloud_engineer')return [['Workspace',['daily','report-inbox']],['Account',['password']]];
  if(me.role==='deputy')return [['Workspace',['deputy-board','report-inbox']],['Work',allowed(['agenda','approvals','risks'])],['Business',allowed(['customers','operations','contracts'])],['Finance',allowed(['finance','collections'])],['Performance',allowed(['people','targets'])],['Account',['password']]].filter(g=>g[1].length);
 return [['Workspace',['day','daily','report-inbox',...(manager()?['overview','my-meetings']:[])]],['Work',allowed(manager()?['agenda','approvals','risks']:me.role==='sales_employee'?[]:['approvals','risks'])],['Business',allowed(['customers','operations','contracts'])],['Finance',allowed(['finance','collections'])],['Performance',allowed(['people','targets'])],['Administration',ceo()?['users','audit']:[]],['Account',['password']]].filter(g=>g[1].length)
}
const pageLabel=k=>k==='day'&&!manager()?'My work':k==='overview'&&!ceo()?'Team overview':k==='agenda'&&!manager()?'My tasks':labels[k]||'Workspace';
function pageBody(){
 if(busy)return '<div class="skeleton" role="status" aria-label="Loading"><i></i><i></i><i></i></div>';
 if(loadError)return '<section class="panel errorstate" role="alert"><h2>Could not load this page</h2><p>'+esc(loadError)+'</p><button class="primary" id="retry">Try again</button></section>';
 return page==='report-requests'?reportRequestsView():page==='report-inbox'?reportInboxView():page==='my-meetings'?myMeetingsView():page==='daily'?reportBoard():page==='deputy-board'?deputyFahadBoardView():page==='finance'&&['accountant','ceo'].includes(me?.role)?khaledFinanceBoardView():page==='day'?dayView():page==='sales-board'?salesManagerBoardView():page==='cloud-board'?cloudManagerBoardView():page==='overview'?(ceo()?overview():teamOverview()):page==='users'?userView():page==='audit'?auditView():page==='password'?passwordView():recordsView()
}
function headingAction(){
 if(page==='finance'&&['accountant','ceo'].includes(me?.role))return '';
 if(page==='agenda')return '';
 if(page==='my-meetings')return '<button class="primary" data-meeting-new>＋ New appointment</button>';if(!statuses[page]||page==='agenda'&&!manager())return '';
 return '<button class="primary" data-new="'+page+'">'+icon('plus')+(page==='agenda'?'Assign task':page==='approvals'?'Request approval':'New record')+'</button>'
}

const arText = {
 "Workspace":"مساحة العمل","Work":"المهام","Business":"الأعمال",
 "Finance":"المالية","Performance":"الأداء","Administration":"الإدارة",
 "Account":"الحساب","Day":"اليوم","Overview":"نظرة عامة",
 "My personal appointments":"مواعيدي الشخصية","Send report request":"إرسال طلب تقرير","Report requests":"استقبال طلب التقرير",
 "My personal appointments":"مواعيدي الشخصية",
 "Appointment":"الموعد","Date":"التاريخ","Time":"الوقت",
 "Location":"المكان","Actions":"الإجراءات",
 "Edit":"تعديل","Delete":"حذف","New appointment":"موعد جديد","New meeting":"اجتماع جديد","Meeting time":"وقت الاجتماع","Meeting location":"مكان الاجتماع","No meetings scheduled for this day.":"لا توجد اجتماعات مجدولة لهذا اليوم.",
 "No personal appointments scheduled.":"لا توجد مواعيد شخصية حالياً.",
 "Refresh":"تحديث","Sign out":"تسجيل الخروج","Send to employee":"إرسال لموظف","Send to everyone":"إرسال طلب للجميع","Choose employee":"اختر الموظف","Write the report request":"اكتب رسالة طلب التقرير","No report requests yet.":"لا توجد طلبات تقارير حتى الآن.","Send a report request to one employee":"إرسال طلب تقرير لموظف محدد","Send a report request to everyone":"إرسال طلب تقرير للجميع","Previously sent requests":"الطلبات المرسلة سابقاً","Employee":"الموظف","Message":"الرسالة","Send request":"إرسال الطلب","Send request to everyone":"إرسال طلب للجميع","Recipient":"المستلم","Sent":"تاريخ الإرسال","All employees":"جميع الموظفين","Individual report request":"طلب تقرير لموظف محدد","Request sent to everyone":"طلب تقرير مرسل للجميع","From:":"من:","Main":"القائمة الرئيسية",
 "Management workspace":"مساحة الإدارة","Employee workspace":"مساحة الموظف",
 "CEO Command Center":"مركز تحكم المدير التنفيذي",
 "Good day, ":"مرحباً، ","Hello, ":"أهلاً، ",
 "Could not load this page":"تعذر تحميل الصفحة",
 "Try again":"حاول مرة أخرى","Loading workspace…":"جاري تحميل مساحة العمل…",
 "Username":"اسم المستخدم","Password":"كلمة المرور",
 "Sign in":"تسجيل الدخول","Department":"القسم",
 "All units":"كل الأقسام","Title":"العنوان","Notes":"ملاحظات",
 "Save":"حفظ","Cancel":"إلغاء","Status":"الحالة",
 "Priority":"الأولوية","Assigned to":"مسند إلى",
 "Due / entry date":"تاريخ الاستحقاق / الإدخال",
 "New task":"مهمة جديدة","Search":"بحث",
 "Sales":"المبيعات","Customers":"العملاء","Operations":"العمليات",
 "Contracts":"العقود","Collections":"التحصيلات","People":"الموظفون",
 "Targets":"الأهداف","Approvals":"الموافقات","Meetings":"الاجتماعات",
 "Risks":"المخاطر","Audit":"سجل المراجعة","Users":"المستخدمون", "Daily reports":"التقارير اليومية", "My work":"عملي", "My tasks":"مهامي", "Daily report":"التقرير اليومي", "Your daily work update":"التحديث اليومي للعمل", "Record your activity, results, blockers and next steps for your manager.":"سجّل بياناتك اليومية وأرسلها للمدير للمراجعة.", "Open daily report":"فتح التقرير اليومي", "Cash & invoices":"الحسابات والفواتير", "My workspace":"مساحة عملي", "Employee workspace":"مساحة الموظف", "Daily submissions":"التقارير اليومية", "Report history":"سجل التقارير", "Report date":"تاريخ التقرير", "Today":"اليوم", "Accountant":"محاسب", "Corporate":"الإدارة العامة",

 "Sales Manager Dashboard":"لوحة مدير قسم الهارد وير والسوفت وير","Cloud Manager Dashboard":"لوحة مدير العمليات السحابية",
 "Sales performance · Hardware & Software":"أداء المبيعات · الأجهزة والبرمجيات",
 "Changes are saved automatically and shared with Abu Fahad.":"يتم حفظ التغييرات تلقائياً وتظهر مباشرة لأبو فهد.",
 "Live management view":"عرض مباشر للإدارة","Auto-save enabled":"الحفظ التلقائي مفعّل",
 "Sales results":"نتائج المبيعات","Reporting month":"شهر التقرير",
 "Achieved sales (SAR)":"المبيعات المحققة (ريال)","Sales target (SAR)":"مستهدف المبيعات (ريال)",
 "Total sales opportunities":"إجمالي الفرص البيعية","Expected profit (SAR)":"الربح المتوقع (ريال)",
 "Actual sales":"المبيعات الفعلية","Monthly target":"المستهدف الشهري",
 "Number of opportunities":"عدد الفرص","Pipeline value (SAR)":"قيمة الفرص البيعية (ريال)",
 "Expected profit":"الربح المتوقع","Target achievement":"تحقيق المستهدف",
 "Sales representatives performance":"أداء مندوبي المبيعات","Add representative":"إضافة مندوب",
 "Sales representative":"مندوب المبيعات","Target (SAR)":"المستهدف (ريال)","Achieved (SAR)":"المحقق (ريال)",
 "Deals expected to close":"الصفقات المتوقع إغلاقها","Add deal":"إضافة صفقة",
 "Customer":"العميل","Deal / opportunity":"الصفقة / الفرصة","Expected value (SAR)":"القيمة المتوقعة (ريال)",
 "Expected closing date":"تاريخ الإغلاق المتوقع",
 "Offers requiring management intervention":"عروض تحتاج تدخلاً إدارياً","Add offer":"إضافة عرض",
 "Offer reference":"رقم العرض","Offer value (SAR)":"قيمة العرض (ريال)","Issue":"المشكلة",
 "What is blocking it?":"ما الذي يعطلها؟","Required management action":"الإجراء الإداري المطلوب",
 "Technical support & pricing requests":"طلبات الدعم الفني والتسعير","Add request":"إضافة طلب",
 "Request type":"نوع الطلب","Priority":"الأولوية","Details":"التفاصيل","Status":"الحالة",
 "Remove":"حذف","No entries yet.":"لا توجد بيانات حتى الآن.",
 "Last update:":"آخر تحديث:","No saved updates yet":"لا توجد تحديثات محفوظة حتى الآن",
 "Cloud Operations · Live dashboard":"عمليات السحابة · لوحة مباشرة",
 "Cloud department overview":"نظرة عامة على قسم السحابة",
 "Potential customers / leads":"العملاء المحتملون / الفرص",
 "Number of leads":"عدد الفرص","Technical meetings":"الاجتماعات الفنية","Number of meetings":"عدد الاجتماعات",
 "Assessment projects":"مشروعات التقييم","Number of assessments":"عدد التقييمات",
 "Ongoing implementation projects":"مشروعات التنفيذ الجارية","Number of projects":"عدد المشروعات",
 "Managed services contracts":"عقود الخدمات المُدارة","Active contracts":"العقود النشطة",
 "Monthly recurring revenue · MRR (SAR)":"الإيراد الشهري المتكرر (ريال)",
 "Monthly recurring revenue":"الإيراد الشهري المتكرر",
 "Cloud department profitability":"ربحية قسم السحابة","Cloud revenue (SAR)":"إيرادات السحابة (ريال)",
 "Cloud costs (SAR)":"تكاليف السحابة (ريال)","Revenue":"الإيرادات","Costs":"التكاليف",
 "Net cloud profit (SAR)":"صافي ربح السحابة (ريال)",
 "Calculated from revenue minus costs":"محسوب من الإيرادات مطروحاً منها التكاليف",
 "SLA performance":"أداء اتفاقية مستوى الخدمة","SLA compliance (%)":"الالتزام باتفاقية مستوى الخدمة (%)",
 "Compliance percentage":"نسبة الالتزام","Open technical issues":"المشكلات الفنية المفتوحة",
 "Number of open issues":"عدد المشكلات المفتوحة","Required cloud service":"الخدمة السحابية المطلوبة",
 "AWS / Azure / Migration / DevOps":"AWS / Azure / ترحيل / DevOps","Lead stage":"مرحلة الفرصة",
 "New / Qualified / Proposal":"جديدة / مؤهلة / عرض سعر","Next action":"الإجراء التالي","Add lead":"إضافة فرصة",
 "Meeting date":"تاريخ الاجتماع","Technical subject":"الموضوع الفني","Outcome / next step":"النتيجة / الخطوة التالية",
 "Add meeting":"إضافة اجتماع","Assessment scope":"نطاق التقييم","Planned / In progress / Completed":"مخطط / جارٍ / مكتمل",
 "Target completion":"موعد الإنجاز المستهدف","Findings / next step":"النتائج / الخطوة التالية","Add assessment":"إضافة تقييم",
 "Project":"المشروع","Progress (%)":"نسبة الإنجاز (%)","In progress / Blocked / Completed":"جارٍ / متوقف / مكتمل",
 "Target delivery":"موعد التسليم المستهدف","Add project":"إضافة مشروع","Contract / service":"العقد / الخدمة",
 "Monthly recurring revenue (SAR)":"الإيراد الشهري المتكرر (ريال)","Start date":"تاريخ البداية",
 "Renewal / end date":"التجديد / تاريخ الانتهاء","Active / Renewal / At risk":"نشط / تجديد / معرض للخطر",
 "Add contract":"إضافة عقد","SLA technical issues & compliance":"المشكلات الفنية والالتزام باتفاقية الخدمة",
 "Technical issue":"المشكلة الفنية","Critical / High / Medium / Low":"حرج / مرتفع / متوسط / منخفض",
 "Opened date":"تاريخ الفتح","SLA due date":"موعد اتفاقية الخدمة","Open / In progress / Resolved":"مفتوح / جارٍ / تم الحل",
 "Within SLA / Breached":"ضمن الاتفاقية / تجاوز المدة","Add technical issue":"إضافة مشكلة فنية",
 "Sales manager live dashboard":"لوحة مدير قسم الهارد وير والسوفت وير المباشرة",
 "Sales manager data will appear here when Mahmoud starts entering updates.":"ستظهر بيانات المبيعات هنا بمجرد بدء مدير المبيعات في إدخال التحديثات.",
 "Cloud Operations live dashboard":"لوحة عمليات السحابة المباشرة",
 "Cloud Operations data will appear here when the Cloud Manager starts entering updates.":"ستظهر بيانات السحابة هنا بمجرد بدء مدير السحابة في إدخال التحديثات."

};


Object.assign(arText,{
 "Dashboard":"لوحة التحكم","Executive overview":"نظرة عامة تنفيذية","Sales Manager Dashboard":"لوحة مدير قسم الهارد وير والسوفت وير","Cloud Operations Manager Dashboard":"لوحة مدير العمليات السحابية","Tasks & assignments":"المهام والتكليفات","Daily tasks":"المهام اليومية","Tasks overview":"نظرة عامة على المهام","Manage tasks":"إدارة المهام","Executive calendar":"التقويم التنفيذي","Today’s meetings":"اجتماعات اليوم","New meeting":"اجتماع جديد","No meetings scheduled for this day.":"لا توجد اجتماعات مجدولة لهذا اليوم.","No meetings scheduled for this week.":"لا توجد اجتماعات مجدولة لهذا الأسبوع.","No meetings scheduled for this month.":"لا توجد اجتماعات مجدولة لهذا الشهر.","Today’s actions":"مهام اليوم","Scheduled for ":"مجدول بتاريخ ","Overdue work":"المهام المتأخرة","Requires attention":"تتطلب المتابعة","Pending approvals":"الموافقات المعلقة","Awaiting your decision":"بانتظار قرارك","Awaiting CEO decision":"بانتظار قرار المدير التنفيذي","Awaiting task review":"مهام بانتظار المراجعة","Submitted by employees":"مرسلة من الموظفين","Company performance":"أداء الشركة","Recorded revenue":"الإيرادات المسجلة","All recorded dates":"كل التواريخ المسجلة","Recorded profit":"الأرباح المسجلة","Revenue less recorded costs":"الإيرادات مطروحاً منها التكاليف المسجلة","Sales pipeline":"الفرص البيعية","Won MRR":"الإيراد الشهري المتكرر للصفقات المكتسبة","Monthly recurring revenue":"الإيراد الشهري المتكرر","Sales pipeline":"مسار المبيعات","Tasks overview":"نظرة عامة على المهام","Total tasks":"إجمالي المهام","Awaiting review":"بانتظار المراجعة","Department summaries":"ملخصات الأقسام","Executive calendar":"التقويم التنفيذي","Today’s executive actions":"مهام المدير التنفيذي اليوم","No actions scheduled for this day.":"لا توجد مهام مجدولة لهذا اليوم.","Overdue commitments":"الالتزامات المتأخرة","No overdue work recorded.":"لا توجد التزامات متأخرة مسجلة.","Next seven days":"الأيام السبعة القادمة","Nothing scheduled.":"لا توجد مهام مجدولة.","Recent activity":"النشاط الأخير","Activity log":"سجل النشاط","Employee performance":"أداء الموظفين","Load daily routine":"تحميل المهام اليومية","Assign task":"إسناد مهمة","Company-wide operational status":"حالة العمليات على مستوى الشركة","Good day, ":"مرحباً، ","Sunday":"الأحد","Monday":"الاثنين","Tuesday":"الثلاثاء","Wednesday":"الأربعاء","Thursday":"الخميس","Friday":"الجمعة","Saturday":"السبت","Today":"اليوم","Weekly":"أسبوعي","Monthly":"شهري","Daily":"يومي","Open":"فتح","Review":"مراجعة","Approve":"اعتماد","View all":"عرض الكل","No tasks waiting for review.":"لا توجد مهام بانتظار المراجعة.","Tasks":"المهام","All":"الكل","Overdue":"متأخر","Management":"الإدارة","My workspace":"مساحة عملي","Management /":"الإدارة /","Good day":"مرحباً","All units":"كل الأقسام","Hardware & Software":"الأجهزة والبرمجيات","Cloud Services":"الخدمات السحابية","Company-wide":"على مستوى الشركة","Today’s meetings":"اجتماعات اليوم","Executive overview":"نظرة عامة تنفيذية","Recorded totals across all dates; no financial amounts are inferred.":"الإجماليات المسجلة عبر جميع التواريخ؛ لا يتم افتراض أي مبالغ مالية.","Revenue":"الإيرادات","Recorded finance entries":"قيود مالية مسجلة","Open sales":"فرص البيع المفتوحة","Pipeline value":"قيمة الفرص البيعية","Business unit results":"نتائج وحدات الأعمال","Management risks":"مخاطر الإدارة","No open risks recorded.":"لا توجد مخاطر مفتوحة مسجلة.","Revenue & cost trend":"اتجاه الإيرادات والتكاليف","Select date":"اختر التاريخ","New task":"مهمة جديدة","Create employee account":"إنشاء حساب موظف","Employee accounts":"حسابات الموظفين","Full name":"الاسم الكامل","Role":"الدور الوظيفي","Temporary password (at least 8 characters)":"كلمة مرور مؤقتة (8 أحرف على الأقل)","Create user":"إنشاء مستخدم","Username":"اسم المستخدم","Unit":"الوحدة","Active":"نشط","Manage":"إدارة","Yes":"نعم","No":"لا","Deactivate":"إلغاء التفعيل","Activate":"تفعيل","Reset password":"إعادة تعيين كلمة المرور","Nothing matches these filters.":"لا توجد نتائج تطابق عوامل التصفية.","No tasks have been assigned to you yet.":"لم يتم إسناد مهام إليك حتى الآن.","No records in this view yet.":"لا توجد سجلات في هذا العرض حتى الآن.","Search tasks":"بحث في المهام","Search records":"بحث في السجلات","All priorities":"كل مستويات الأولوية","Everyone":"الجميع","Unassigned":"غير مسند","All statuses":"كل الحالات","Export CSV":"تصدير CSV","Task":"المهمة","Assigned to":"مسند إلى","Department":"القسم","Priority":"الأولوية","Due date":"تاريخ الاستحقاق","Actions":"الإجراءات","Action":"الإجراء","Start":"بدء","Done":"تم","Submit for review":"إرسال للمراجعة","Needs review":"بحاجة إلى مراجعة","In progress":"قيد التنفيذ","High":"مرتفع","Medium":"متوسط","Low":"منخفض","Good day, Musaad":"مرحباً، مساعد","Dashboard":"لوحة التحكم","Executive calendar":"التقويم التنفيذي","Company performance":"أداء الشركة","Sales pipeline":"مسار المبيعات","Today’s executive actions":"مهام المدير التنفيذي اليوم","Department summaries":"ملخصات الأقسام","Recorded revenue":"الإيرادات المسجلة","Recorded profit":"الأرباح المسجلة","All recorded dates":"كل التواريخ المسجلة","Refresh":"تحديث","English":"الإنجليزية","CEO":"المدير التنفيذي","Sun":"الأحد","Mon":"الاثنين","Tue":"الثلاثاء","Wed":"الأربعاء","Thu":"الخميس","Fri":"الجمعة","Sat":"السبت","January":"يناير","February":"فبراير","March":"مارس","April":"أبريل","May":"مايو","June":"يونيو","July":"يوليو","August":"أغسطس","September":"سبتمبر","October":"أكتوبر","November":"نوفمبر","December":"ديسمبر","December":"ديسمبر","Company-wide operational status":"حالة العمليات على مستوى الشركة","Company-wide management":"إدارة الشركة بالكامل","CEO Command Center":"مركز تحكم المدير التنفيذي","CEO · Corporate":"المدير التنفيذي · الإدارة العامة"
});

Object.assign(arText,{
 "Fahad · Live Dashboard":"لوحة فهد المباشرة",
 "Fahad · Deputy GM Live Dashboard":"فهد · لوحة نائب المدير المباشرة",
 "Deputy":"نائب المدير العام",
 "Daily":"يومي",
 "Immediate":"فوري",
 "Weekly":"أسبوعي",
 "Available bank balance":"الرصيد البنكي المتاح",
 "Bank facilities used":"التسهيلات البنكية المستخدمة",
 "Bank facilities remaining":"التسهيلات البنكية المتبقية",
 "Expected collections within 7 days":"التحصيل المتوقع خلال 7 أيام",
 "Required payments within 7 days":"المدفوعات المطلوبة خلال 7 أيام",
 "Expected net liquidity within 30 days":"صافي السيولة المتوقع خلال 30 يوم",
 "Overdue customers":"العملاء المتأخرون",
 "Employee leave & absences":"إجازات وغياب الموظفين",
 "Delayed management decisions":"القرارات الإدارية المتأخرة",
 "Pending purchase requests":"طلبات الشراء المعلقة",
 "Pending payment requests":"طلبات الصرف المعلقة",
 "Hardware & Software profitability":"ربحية قسم الأجهزة والبرامج",
 "Cloud Services profitability":"ربحية قسم الكلاود",
 "Remaining Cloud capital":"رأس المال المتبقي للكلاود",
 "All updates are saved automatically and shared live with Abu Fahad.":"يتم حفظ كل التحديثات تلقائياً وتظهر مباشرة لأبو فهد.",
 "Auto-save enabled":"الحفظ التلقائي مفعّل",
 "Live management view":"عرض مباشر للإدارة",
 "Saving…":"جارٍ الحفظ…",
 "Saved automatically":"تم الحفظ تلقائياً",
 "Conflict — refresh before editing":"تعارض في التحديث — حدّث الصفحة قبل التعديل",
 "Save failed":"فشل الحفظ",
 "Last update:":"آخر تحديث:",
 "No saved updates yet":"لا توجد تحديثات محفوظة بعد"
});
 
function applyLanguage(){
 const ar=localStorage.getItem('ic-language')==='ar';
 document.documentElement.lang=ar?'ar':'en';
 document.documentElement.dir=ar?'rtl':'ltr';
 document.body.classList.toggle('rtl-mode',ar);
 const root=$('root');
 if(!root)return;
 root.dir=ar?'rtl':'ltr';
 const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
 let n;
 while(n=walker.nextNode()){
   const raw=n.nodeValue;
   const t=raw.trim();
   if(ar){
     let translated=raw;
     for(const [en,translatedText] of Object.entries(arText).sort((a,b)=>b[0].length-a[0].length)){
       if(translated.includes(en))translated=translated.split(en).join(translatedText);
     }
     if(translated!==raw)n.nodeValue=translated;
   }else{
     let translated=raw;
     for(const [en,translatedText] of Object.entries(arText).sort((a,b)=>b[1].length-a[1].length)){
       if(translated.includes(translatedText))translated=translated.split(translatedText).join(en);
     }
     if(translated!==raw)n.nodeValue=translated;
   }
 }
 root.querySelectorAll('input,textarea,button,select').forEach(el=>{
   for(const attr of ['placeholder','title','aria-label']){
     const v=el.getAttribute(attr);
     if(!v)continue;
     if(ar && arText[v])el.setAttribute(attr,arText[v]);
     else if(!ar){
       const en=Object.keys(arText).find(k=>arText[k]===v);
       if(en)el.setAttribute(attr,en);
     }
   }
 });
 const b=$('langToggle');
 if(b)b.textContent=ar?'English':'العربية';
}

function toggleLanguage(){
 localStorage.setItem('ic-language',
   localStorage.getItem('ic-language')==='ar'?'en':'ar');
 render();
}

function render(){
 if(!me)return loginView();
 const scoped=!me.must_change&&['ceo','deputy','accountant'].includes(me.role)&&!['users','audit','password','deputy-board','finance'].includes(page);
 const pending=records.filter(r=>r.category==='approvals'&&r.status==='Pending').length;
 const badge={approvals:manager()?pending:0};
 const sub=page==='agenda'?'Meetings and their follow-up actions':me.role==='cloud_engineer'?(page==='daily'?'Cloud engineering operations report':'Cloud engineering workspace'):me.role==='accountant'?(page==='finance'?'لوحة المالية المباشرة':'مساحة العمل اليومية'):page==='day'?(manager()?(ceo()?'Company-wide operational status':'Your department and team at a glance'):'The work assigned to you'):ceo()?'Company-wide management':manager()?'Your authorized department and team':'Your authorized work and department';
 $('root').innerHTML='<div class="shell '+(manager()?'manager':'employee')+'"><aside class="sidebar'+(menuOpen?' open':'')+'" id="sidebar"><div class="brand"><span class="logo">IC</span><div><b>Intelligent Cloud</b><small>'+(ceo()?'CEO Command Center':manager()?'Management workspace':'Employee workspace')+'</small></div></div><nav class="nav" aria-label="Main">'+navGroups().map(([g,ks])=>'<p>'+g+'</p>'+ks.map(k=>'<button data-page="'+k+'" class="'+(k===page?'active':'')+'"'+(k===page?' aria-current="page"':'')+'>'+icon(k)+'<span>'+esc(pageLabel(k))+'</span>'+(badge[k]?'<em>'+badge[k]+'</em>':'')+'</button>').join('')).join('')+'</nav><div class="account"><i class="avatar">'+esc(initials(me.name))+'</i><div><b>'+esc(me.name)+'</b><small>'+esc(roleLabel(me.role))+' · '+esc(me.unit)+'</small></div><button id="logout" title="Sign out" aria-label="Sign out">'+icon('logout')+'</button></div></aside><button id="backdrop" aria-label="Close menu"></button><main class="work"><header class="top"><button class="light mobile" id="menu" aria-label="Menu">'+icon('menu')+'</button><span class="crumb">'+(manager()?'Management':'My workspace')+' / <b>'+esc(pageLabel(page))+'</b></span><div class="controls"><button class="light" id="langToggle">العربية</button>'+(scoped?'<select id="scope" aria-label="Department">'+['All units',...UNITS].map(u=>'<option value="'+esc(u)+'" '+(scope===u?'selected':'')+'>'+esc(u)+'</option>').join('')+'</select>':'')+'<button class="light" id="refresh" '+(me.must_change?'disabled':'')+'>'+icon('refresh')+'<span>Refresh</span></button></div></header><div class="content"><div class="heading"><div><h1>'+esc(page==='day'?(manager()?'Good day, ':'Hello, ')+me.name:pageLabel(page))+'</h1><p>'+esc((page==='day'?niceDate(day,{weekday:'long',day:'numeric',month:'long',year:'numeric'})+' · ':'')+sub)+'</p></div><div class="heroactions">'+(page==='day'&&!busy?dayActions():headingAction())+'</div></div><div id="body">'+pageBody()+'</div></div></main></div>';applyLanguage();
 bind()
}
function dayActions(){
 if(['sales_manager','cloud_manager'].includes(me?.role))return '';
 if(manager())return '';
 if(me?.role==='cloud_engineer')return '';
 return '<button class="primary" data-new="approvals">'+icon('approvals')+'Request approval</button>'
}
function bind(){
 $('menu').onclick=()=>{menuOpen=true;$('sidebar').classList.add('open')};$('backdrop').onclick=()=>{menuOpen=false;$('sidebar').classList.remove('open')};
 $('langToggle').onclick=toggleLanguage;
 $('logout').onclick=async()=>{try{await api('logout','POST',{});me=null;records=[];directory=[];csrf='';clearInterval(refreshTimer);clearInterval(boardRefreshTimer);loginView()}catch(e){fail(e)}};
 const refresh=async()=>{if(['users','audit'].includes(page))return navigate(page);const b=$('refresh');b.disabled=true;b.classList.add('spinning');try{await reload();toast('Data refreshed')}catch(e){if(me){b.disabled=false;b.classList.remove('spinning');fail(e)}}};
 $('refresh').onclick=refresh;if($('retry'))$('retry').onclick=refresh;
 if($('scope'))$('scope').onchange=e=>{scope=e.target.value;render()};
 if($('routine'))$('routine').onclick=loadRoutine;
 if($('day')){$('day').onchange=e=>{if(e.target.value){day=e.target.value;render()}};$('today').onclick=()=>{day=today();render()}}
 if($('search')){const filt=()=>{$('recordtable').innerHTML=table(filtered())};$('search').oninput=e=>{ui.q=e.target.value;filt()};for(const [id,key] of [['filter','status'],['fpriority','priority'],['fassignee','assignee']])if($(id))$(id).onchange=e=>{ui[key]=e.target.value;filt()};$('csv').onclick=()=>csv(filtered());if($('pdf'))$('pdf').onclick=()=>{const rows=filtered();if(!rows.length){toast('No customer records to export.','error');return;}const tr=rows.map(x=>'<tr><td>'+esc(x.title)+'</td><td>'+esc(x.unit)+'</td><td>'+esc(x.status)+'</td><td>'+esc(niceDate(x.due))+'</td><td>'+esc(x.assigned_id?name(x.assigned_id):'—')+'</td><td>'+Object.entries(x.payload||{}).filter(([k])=>k!=='notes').map(([k,v])=>esc(k)+': '+esc(v)).join('<br>')+'</td></tr>').join('');const w=window.open('','_blank');if(!w){toast('Please allow pop-ups to export PDF.','error');return;}const rtl=localStorage.getItem('ic-language')==='ar';w.document.open();w.document.write('<!doctype html><html lang="'+(rtl?'ar':'en')+'" dir="'+(rtl?'rtl':'ltr')+'"><head><meta charset="utf-8"><title>Customers</title><style>body{font-family:Arial,sans-serif;padding:24px;color:#172033}h1{font-size:22px;margin-bottom:6px}.meta{color:#667085;font-size:12px;margin-bottom:18px}table{width:100%;border-collapse:collapse;font-size:12px}th,td{border:1px solid #cfd5df;padding:9px;text-align:start;vertical-align:top}th{background:#f1f4f8}tr{break-inside:avoid}@page{size:A4 landscape;margin:12mm}@media print{body{padding:0}}</style></head><body><h1>'+(rtl?'قائمة العملاء':'Customers')+'</h1><p class="meta">'+(rtl?'تاريخ التصدير: ':'Exported: ')+new Date().toLocaleString()+' · '+rows.length+' '+(rtl?'عميل':'customers')+'</p><table><thead><tr><th>'+(rtl?'العميل':'Customer')+'</th><th>'+(rtl?'القسم':'Department')+'</th><th>'+(rtl?'الحالة':'Status')+'</th><th>'+(rtl?'تاريخ الاستحقاق':'Due date')+'</th><th>'+(rtl?'المسؤول':'Assigned to')+'</th><th>'+(rtl?'التفاصيل':'Details')+'</th></tr></thead><tbody>'+tr+'</tbody></table><script>window.onload=()=>window.print()<\\/script></body></html>');w.document.close();}}
 if($('auditsearch'))$('auditsearch').oninput=e=>{const q=e.target.value.toLowerCase();$('audittable').innerHTML=auditTable(auditRows.filter(x=>[x.created,x.actor,x.action,x.action.replace(/_/g,' '),x.details].join(' ').toLowerCase().includes(q)))};
 if($('dailySalesForm')){const date=$('dailySalesForm').elements.report_date;if(date){date.max=today();date.onchange=()=>{const r=dailySalesReports.find(x=>x.report_date===date.value);for(const k of ['new_customers','calls','meetings','pricing_requests','quotations_sent','purchase_orders','opportunity_value'])$('dailySalesForm').elements[k].value=r?Number(r[k]||0):0;$('dailySalesForm').elements.lost_deal_reasons.value=r?.lost_deal_reasons||''}}}
 if($('salesFollowupForm'))$('salesFollowupForm').onsubmit=async e=>{e.preventDefault();const form=e.target,button=form.querySelector('button[type="submit"]'),data=Object.fromEntries(new FormData(form));button.disabled=true;try{await api('sales-followups','POST',data);await reload();render();toast('Customer follow-up saved')}catch(err){fail(err)}finally{button.disabled=false}};
 if($('dailySalesForm'))$('dailySalesForm').onsubmit=async e=>{e.preventDefault();const form=e.target,button=form.querySelector('button[type="submit"]'),data=Object.fromEntries(new FormData(form));button.disabled=true;try{await api('daily-sales','POST',data);await reload();toast('Daily sales report saved')}catch(err){fail(err)}finally{button.disabled=false}};
 if($('meetingform'))$('meetingform').onsubmit=async e=>{e.preventDefault();const f=Object.fromEntries(new FormData(e.target));try{await api('my-meetings','POST',f);personalMeetings=await api('my-meetings');render();toast('Appointment created')}catch(err){fail(err)}};if($('accountform'))$('accountform').onsubmit=async e=>{e.preventDefault();const b=e.target.querySelector('button');b.disabled=true;try{await api('users','POST',Object.fromEntries(new FormData(e.target)));toast('Account created');await navigate('users')}catch(e){b.disabled=false;fail(e)}};
 if($('pwform'))$('pwform').onsubmit=async e=>{e.preventDefault();try{await api('password','POST',Object.fromEntries(new FormData(e.target)));toast('Password changed');await boot()}catch(e){if($('pwerror'))$('pwerror').textContent=e.message}}
 if(typeof bindReportRequestForms==='function')bindReportRequestForms();
 if(typeof window.bindSalesManagerBoard==='function')window.bindSalesManagerBoard();else if(me?.role==='sales_manager')console.error('Sales Manager dashboard script failed to load.');
 if(typeof window.bindCloudManagerBoard==='function')window.bindCloudManagerBoard();else if(me?.role==='cloud_manager')console.error('Cloud Manager dashboard script failed to load.');
  if(typeof window.bindDeputyFahadBoard==='function')window.bindDeputyFahadBoard();else if(me?.role==='deputy')console.error('Deputy Fahad dashboard script failed to load.');
  if(typeof window.bindKhaledFinanceBoard==='function')window.bindKhaledFinanceBoard();else if(me?.role==='accountant'||page==='finance'&&ceo())console.error('Khaled finance dashboard script failed to load.');
}
function csv(r){let keys=['title','category','unit','status','due','assigned_id','payload'],safe=v=>'"'+String(v??'').replace(/^[\s]*[=+@-]/,"'$&").replace(/"/g,'""')+'"';let content=[keys.join(','),...r.map(x=>keys.map(k=>safe(k==='payload'?JSON.stringify(x[k]):x[k])).join(','))].join('\r\n');let url=URL.createObjectURL(new Blob(['\ufeff',content],{type:'text/csv'}));let a=document.createElement('a');a.href=url;a.download='Intelligent-Cloud-'+page+'-'+today()+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),500)}

/* ---------- Record dialog ---------- */
function openRecord(category,r=null){
 if(category==='agenda'&&!r&&!manager())return toast('Only managers can create tasks.','error');
 // Staff updating an existing task only change status and notes; everything else is read-only.
 const progressOnly=category==='agenda'&&!manager();
 const locked=Boolean(r)&&!ceo()&&(['agenda','approvals'].includes(category)&&r.status==='Approved'||category==='approvals'&&r.status==='Rejected')||progressOnly&&!isMine(r);
 edit={category,r,progressOnly};
 let dept= r?.unit||(UNITS.includes(scope)?scope:me.unit),allowed=ceo()||me.role==='deputy'||me.role==='accountant'&&['finance','collections','contracts'].includes(category)?UNITS:[me.unit];
 let st=statuses[category].filter(s=>category!=='approvals'||ceo()||s==='Pending'||s===r?.status).filter(s=>category!=='agenda'||manager()||s!=='Approved'||s===r?.status);
 let choices=[{value:'',label:'Unassigned'},...directory.filter(u=>manager()||u.id===me.id).map(u=>({value:u.id,label:u.name+' · '+u.unit}))];
 if(r?.assigned_id&&!choices.some(x=>x.value===r.assigned_id))choices.push({value:r.assigned_id,label:'Restricted user'});
 let assignable=!['finance','collections'].includes(category);
 $('modalTitle').textContent=locked?r.title:progressOnly?'Update task':category==='approvals'&&!r?'Request approval':category==='agenda'&&!r?'Assign task':(r?'Edit ':'New ')+labels[category];
 const facts=rows=>'<dl class="facts wide">'+rows.map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+esc(v||'—')+'</dd></div>').join('')+'</dl>';
 if(locked)$('fields').innerHTML=facts([['Status',r.status],['Department',r.unit],['Due date',niceDate(r.due)],['Assigned to',r.assigned_id?name(r.assigned_id):'Unassigned'],['Priority',r.payload.priority],['Amount',r.payload.amount!==undefined?money(r.payload.amount):''],['Notes',r.payload.notes]])+'<p class="hint wide">This record is read-only for your role.</p>';
 else if(progressOnly)$('fields').innerHTML=facts([['Task',r.title],['Priority',r.payload.priority],['Due date',niceDate(r.due)],['Department',r.unit]])+field('status','Status',st,r.status,true)+field('p_notes','Notes / progress',"textarea",r.payload.notes||'',true);
 else $('fields').innerHTML=field('title','Title','text',r?.title||'',true,true)+field('unit','Department',r?[r.unit]:allowed,dept)+field('status','Status',st,r?.status||st[0])+field('due','Due / entry date','date',r?r.due:day)+ (assignable?field('assigned_id','Assigned to',choices,r?r.assigned_id||'':(!manager()?me.id:'')):'')+specifics[category].map(([k,l,t])=>field('p_'+k,l,t,r?.payload[k]??'')).join('')+field('p_notes','Notes / result','textarea',r?.payload.notes||'',true);
 $('delete').style.display=ceo()&&r?'':'none';$('save').style.display=locked?'none':'';$('save').disabled=false;$('formError').textContent='';$('editor').showModal()
}
$('close').onclick=()=>$('editor').close();
$('recordForm').onsubmit=async e=>{
 e.preventDefault();let f=Object.fromEntries(new FormData(e.target)),payload={};for(let [k,v] of Object.entries(f))if(k.startsWith('p_'))payload[k.slice(2)]=v;
 if(edit.category==='meetings'&&edit.r?.payload?.agenda_task_id)payload.agenda_task_id=edit.r.payload.agenda_task_id;
 let r=edit.r,b=edit.progressOnly?{title:r.title,unit:r.unit,status:f.status,due:r.due,assigned_id:r.assigned_id,payload:{...r.payload,...payload},version:r.version}:{category:edit.category,title:f.title,unit:f.unit,status:f.status,due:f.due,assigned_id:f.assigned_id||null,payload,...(r?{version:r.version}:{})};
 $('save').disabled=true;
 try{
   const saved=await api('records'+(r?'/'+r.id:''),r?'PUT':'POST',b);
   if(edit.category==='meetings'){
    const linkedId=r?.payload?.agenda_task_id;
    const taskPayload={kind:'Meeting',priority:'Medium',notes:['Time: '+(payload.time||r?.payload?.time||''),'Location: '+(payload.location||r?.payload?.location||''),payload.notes||r?.payload?.notes||''].filter(Boolean).join(' · '),meeting_record_id:r?.id||saved.id};
    const taskBody={category:'agenda',title:b.title,unit:b.unit,status:'Open',due:b.due,assigned_id:b.assigned_id||null,payload:taskPayload};
    if(linkedId){const linked=records.find(x=>x.id===linkedId);if(linked)await api('records/'+linkedId,'PUT',{...taskBody,version:linked.version});}
    else{
     const createdTask=await api('records','POST',taskBody);
     const refreshed=await api('records');
     const current=refreshed.find(x=>x.id===saved.id);
     if(current)await api('records/'+saved.id,'PUT',{category:'meetings',title:b.title,unit:b.unit,status:b.status,due:b.due,assigned_id:b.assigned_id||null,payload:{...payload,agenda_task_id:createdTask.id},version:current.version});
    }
   }
   $('editor').close();await reload();toast('Record saved')
  }catch(e){$('formError').textContent=e.message;$('save').disabled=false}
};
$('delete').onclick=async()=>{if(!edit?.r||!confirm('Permanently delete this record?'))return;try{await api('records/'+edit.r.id,'DELETE',{});if(edit.r.category==='meetings'&&edit.r.payload?.agenda_task_id)await api('records/'+edit.r.payload.agenda_task_id,'DELETE',{});$('editor').close();await reload();toast('Record deleted')}catch(e){$('formError').textContent=e.message}};

let appointmentEdit=null;
function openAppointment(m=null){
 appointmentEdit=m;
 $('appointmentTitle').textContent=m?'Edit appointment':'New appointment';
 $('appointmentFields').innerHTML=
  field('title','Appointment title','text',m?.title||'',true,true)+
  field('meeting_date','Date','date',m?.meeting_date||addDays(today(),1),false,true)+
  field('meeting_time','Time','time',m?.meeting_time||'10:00',false,true)+
  field('location','Location','text',m?.location||'')+
  field('notes','Notes','textarea',m?.notes||'',true);
 $('appointmentError').textContent='';
 $('appointmentSave').disabled=false;
 $('appointmentDialog').showModal();
}
$('appointmentClose').onclick=()=>$('appointmentDialog').close();
$('appointmentForm').onsubmit=async e=>{
 e.preventDefault();
 const f=Object.fromEntries(new FormData(e.target));
 if(!f.title?.trim()){ $('appointmentError').textContent='Please enter an appointment title.';return; }
 $('appointmentSave').disabled=true;
 try{
  await api('my-meetings'+(appointmentEdit?'/'+appointmentEdit.id:''),appointmentEdit?'PUT':'POST',{
   title:f.title.trim(),meeting_date:f.meeting_date,meeting_time:f.meeting_time,
   location:f.location||'',notes:f.notes||''
  });
  $('appointmentDialog').close();
  personalMeetings=await api('my-meetings');
  render();toast(appointmentEdit?'Appointment updated':'Appointment created');
 }catch(err){$('appointmentError').textContent=err.message;$('appointmentSave').disabled=false;}
};
const CONFIRM={'Approved':['Approve this submitted task?','Task approved'],'Needs review':['Submit this task for management review?','Task submitted for review'],'Done':['Mark this task as done?','Task marked as done'],'In progress':['','Task started']};
document.addEventListener('click',async e=>{let b=e.target.closest('button');if(!b||!me)return;
 if(b.dataset.salesFilter!==undefined){reportFrom=$('salesReportFrom')?.value||'';reportTo=$('salesReportTo')?.value||'';if(reportFrom&&reportTo&&reportFrom>reportTo){toast('Start date must be before end date.','error');return}render()}
 if(b.dataset.salesExport!==undefined){const rows=dailySalesReports.filter(x=>(!reportFrom||x.report_date>=reportFrom)&&(!reportTo||x.report_date<=reportTo));if(rows.length)exportDailySalesCSV(rows)}if(b.dataset.salesFollowupsExport!==undefined){const rows=salesFollowups.filter(x=>{const d=(x.followup_at||'').slice(0,10);return (!reportFrom||d>=reportFrom)&&(!reportTo||d<=reportTo)});if(rows.length)exportSalesFollowupsCSV(rows)}if(b.dataset.followupDelete){try{await api('sales-followups/'+b.dataset.followupDelete,'DELETE');await reload();render();toast('Customer follow-up deleted')}catch(err){fail(err)}}
 if(b.dataset.page)navigate(b.dataset.page,b.dataset.tab||'');
 if(b.dataset.statusTab!==undefined){ui.status=b.dataset.statusTab;render()}
 if(b.dataset.progress){let r=records.find(x=>x.id===b.dataset.progress),st=b.dataset.status,[ask,done]=CONFIRM[st];if(r&&(!ask||confirm(ask))){b.disabled=true;try{await api('records/'+r.id,'PUT',{...r,status:st});await reload();toast(done)}catch(e){b.disabled=false;fail(e)}}}
 if(b.dataset.new)openRecord(b.dataset.new);if(b.dataset.meetingCreate!==undefined){openRecord('meetings');}if(b.dataset.meetingNew!==undefined){openAppointment();}
 if(b.dataset.meetingPeriod){meetingPeriod=b.dataset.meetingPeriod;render()}if(b.dataset.day){day=b.dataset.day;render()}
 if(b.dataset.edit){let r=records.find(r=>r.id===b.dataset.edit);if(r)openRecord(r.category,r)}
 if(b.dataset.meetingEdit){const m=personalMeetings.find(x=>x.id===b.dataset.meetingEdit);if(m)openAppointment(m);}if(b.dataset.meetingDelete){const m=personalMeetings.find(x=>x.id===b.dataset.meetingDelete);if(m&&confirm('Delete appointment '+m.title+'?')){try{await api('my-meetings/'+m.id,'DELETE',{});personalMeetings=await api('my-meetings');render();toast('Appointment deleted')}catch(err){fail(err)}}}if(b.dataset.userEdit){
  let u=userRows.find(x=>x.id===b.dataset.userEdit);
  if(!u)return;
  const name=prompt('Full name',u.name);
  if(name===null)return;
  const username=prompt('Username',u.username);
  if(username===null)return;
  const role=prompt('Role: '+roles.join(', '),u.role);
  if(role===null)return;
  const unit=prompt('Department: '+UNITS.join(', '),u.unit);
  if(unit===null)return;
  if(!name.trim()||!username.trim()||!roles.includes(role)||!UNITS.includes(unit)){
    toast('Invalid user details');
    return;
  }
  try{
    await api('users/'+u.id,'PUT',{name:name.trim(),username:username.trim(),role,unit});
    await navigate('users');
    toast('User details updated');
  }catch(e){fail(e)}
}
if(b.dataset.toggle){let u=userRows.find(x=>x.id===b.dataset.toggle);if(!u||!confirm((u.active?'Deactivate ':'Activate ')+u.name+'?'))return;try{await api('users/'+u.id,'PUT',{active:!u.active});await navigate('users');toast('Account updated')}catch(e){fail(e)}}
 if(b.dataset.reset){let u=userRows.find(x=>x.id===b.dataset.reset);let p=prompt('New temporary password (8 characters minimum) for '+u.name);if(!p)return;try{await api('users/'+u.id,'PUT',{password:p});toast('Password reset; sessions revoked')}catch(e){fail(e)}}
 if(b.dataset.userDelete){const u=userRows.find(x=>x.id===b.dataset.userDelete);if(!u)return;if(!confirm('Permanently remove '+u.name+' ('+u.username+')? This deletes the account and the employee daily reports. Shared company records are retained and detached from this employee.'))return;try{await api('users/'+u.id,'DELETE',{});await navigate('users');toast('Employee removed')}catch(e){fail(e)}}
});
start();
