/* Management dashboard: data comes from authenticated shared API. */

/* Executive visualisations: calculated from saved records, with no sample figures.
   SVG presentation attributes are used for sizing because the CSP blocks style="". */
const compact=v=>new Intl.NumberFormat('en-US',{notation:'compact',maximumFractionDigits:1}).format(v);
function svgLineChart(rows){
 const months=[],now=new Date(day+'T12:00:00Z');
 for(let i=5;i>=0;i--){const d=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth()-i,1));months.push({key:d.toISOString().slice(0,7),label:d.toLocaleDateString('en-GB',{month:'short',timeZone:'UTC'}),revenue:0,cost:0});}
 rows.filter(x=>x.category==='finance'&&['Revenue','Cost'].includes(x.payload.type)).forEach(x=>{const m=months.find(v=>v.key===String(x.due||'').slice(0,7));if(m)m[x.payload.type.toLowerCase()]+=Number(x.payload.amount||0)});
 if(!months.some(m=>m.revenue||m.cost))return empty('Add dated revenue and cost entries to display the financial trend.');
 const max=Math.max(1,...months.flatMap(m=>[m.revenue,m.cost])),W=640,H=230,L=48,R=16,T=14,B=30,iw=W-L-R,ih=H-T-B;
 const y=v=>T+ih-(v/max)*ih,x=i=>L+(iw/(months.length-1))*i;
 const path=k=>months.map((m,i)=>(i?'L':'M')+x(i).toFixed(1)+','+y(m[k]).toFixed(1)).join(' ');
 const grid=[0,.25,.5,.75,1].map(t=>{const yy=T+ih*(1-t);return `<line class="gridline" x1="${L}" y1="${yy}" x2="${W-R}" y2="${yy}"/><text x="${L-9}" y="${yy+4}" text-anchor="end">${compact(max*t)}</text>`}).join('');
 const axis=months.map((m,i)=>`<text x="${x(i)}" y="${H-8}" text-anchor="middle">${m.label}</text>`).join('');
 const series=k=>`<path class="line ${k}" d="${path(k)}"/>`+months.map((m,i)=>`<circle class="dot ${k}" cx="${x(i)}" cy="${y(m[k])}" r="4.5"><title>${m.label} · ${k==='revenue'?'Revenue':'Costs'}: ${money(m[k])}</title></circle>`).join('');
 return `<div class="chart-legend"><span><i class="key revenue"></i>Revenue</span><span><i class="key cost"></i>Costs</span><small>Last 6 months · SAR</small></div><svg class="chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Revenue and costs over the last six months">${grid}${series('revenue')}${series('cost')}${axis}</svg><details class="chart-data"><summary>Show figures</summary><table class="compact"><thead><tr><th>Month</th><th>Revenue</th><th>Costs</th></tr></thead><tbody>${months.map(m=>`<tr><td>${m.label}</td><td>${money(m.revenue)}</td><td>${money(m.cost)}</td></tr>`).join('')}</tbody></table></details>`;
}
function svgBar(value,max,cls){const w=value?Math.max(2,value/max*100):0;return `<svg class="bar" width="100%" height="8" aria-hidden="true"><rect class="track" width="100%" height="8" rx="4"/><rect class="fill ${cls}" width="${w.toFixed(1)}%" height="8" rx="4"/></svg>`}
function svgPipeline(rows){
 const values=statuses.sales.map(stage=>{const deals=rows.filter(x=>x.category==='sales'&&x.status===stage);return{stage,count:deals.length,total:deals.reduce((a,x)=>a+Number(x.payload.amount||0),0)}});
 if(values.every(v=>!v.count))return empty('Sales opportunities will appear here when records are added.');
 const max=Math.max(1,...values.map(v=>v.total));
 return `<div class="pipeline-chart">${values.map(v=>`<div class="pipeline-row"><div class="pipeline-label"><span>${v.stage}</span><small>${v.count} ${v.count===1?'deal':'deals'} · ${money(v.total)}</small></div>${svgBar(v.total,max,v.stage==='Won'?'won':v.stage==='Lost'?'lost':'')}</div>`).join('')}</div>`;
}
function taskDonut(tasks){
 const total=tasks.length;
 if(!total)return empty('Task progress appears here once tasks are assigned.');
 const parts=[['Completed','done',['Done','Approved']],['In progress','progress',['In progress']],['Needs review','review',['Needs review']],['Open','open',['Open']]].map(([label,cls,s])=>({label,cls,n:tasks.filter(x=>s.includes(x.status)).length}));
 let offset=0;
 const arcs=parts.filter(p=>p.n).map(p=>{const len=p.n/total*100,arc=`<circle class="arc ${p.cls}" cx="60" cy="60" r="50" pathLength="100" stroke-dasharray="${len.toFixed(2)} ${(100-len).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 60 60)"><title>${p.label}: ${p.n}</title></circle>`;offset+=len;return arc}).join('');
 return `<div class="task-chart-layout"><svg class="donut" viewBox="0 0 120 120" role="img" aria-label="Task status breakdown">${arcs}<text x="60" y="60" class="donut-value">${Math.round(parts[0].n/total*100)}%</text><text x="60" y="77" class="donut-label">completed</text></svg><div class="task-legend">${parts.map(p=>`<div><i class="key ${p.cls}"></i><span>${p.label}</span><b>${p.n}</b></div>`).join('')}</div></div>`;
}

/* ---------- Team and department summaries ---------- */
const sumOf=(xs,k='amount')=>xs.reduce((n,x)=>n+Number(x.payload[k]||0),0);
const completed=x=>['Done','Approved'].includes(x.status);
function departmentSummary(rows){
 const units=scope!=='All units'?[scope]:['ceo','deputy'].includes(me.role)?UNITS:[me.unit];
 return '<div class="departments">'+units.map(u=>{const tasks=rows.filter(x=>x.category==='agenda'&&x.unit===u),done=tasks.filter(completed).length,rate=tasks.length?Math.round(done/tasks.length*100):0;
  return '<article class="department"><h3>'+esc(u)+'</h3><div class="dept-stats"><div><b>'+tasks.filter(isOpen).length+'</b><small>Open tasks</small></div><div><b class="'+(tasks.some(isLate)?'late':'')+'">'+tasks.filter(isLate).length+'</b><small>Overdue</small></div><div><b>'+rows.filter(x=>x.category==='approvals'&&x.unit===u&&x.status==='Pending').length+'</b><small>Approvals</small></div></div><div class="pipeline-label"><span>Task completion</span><small>'+(tasks.length?rate+'% · '+done+' of '+tasks.length:'No tasks yet')+'</small></div>'+svgBar(done,tasks.length||1,'won')+'</article>'}).join('')+'</div>'
}
function employeePerformance(rows){
 const tasks=rows.filter(x=>x.category==='agenda'&&x.assigned_id);
 const ids=new Set([...directory.filter(u=>u.role!=='ceo'&&(scope==='All units'||u.unit===scope)).map(u=>u.id),...tasks.map(x=>x.assigned_id).filter(id=>id!==me.id)]);
 const stats=[...ids].map(id=>{const t=tasks.filter(x=>x.assigned_id===id);return{id,total:t.length,done:t.filter(completed).length,review:t.filter(x=>x.status==='Needs review').length,late:t.filter(isLate).length}}).sort((a,b)=>b.total-a.total||name(a.id).localeCompare(name(b.id)));
 if(!stats.length)return empty('Team members appear here once accounts are created.');
 return '<div class="tablewrap"><table><thead><tr><th>Employee</th><th>Assigned</th><th>Completed</th><th>In review</th><th>Overdue</th><th>Completion</th></tr></thead><tbody>'+stats.map(s=>'<tr><td data-label="Employee" class="title"><span class="person"><i class="avatar small">'+esc(initials(name(s.id)))+'</i><b>'+esc(name(s.id))+'</b></span></td><td data-label="Assigned">'+s.total+'</td><td data-label="Completed">'+s.done+'</td><td data-label="In review">'+s.review+'</td><td data-label="Overdue"><span class="'+(s.late?'late':'')+'">'+s.late+'</span></td><td data-label="Completion" class="rate">'+(s.total?'<span>'+Math.round(s.done/s.total*100)+'%</span>'+svgBar(s.done,s.total,'won'):'—')+'</td></tr>').join('')+'</tbody></table></div>'
}
function recentActivity(rows){
 const recent=[...rows].sort((a,b)=>String(b.updated).localeCompare(String(a.updated))).slice(0,7);
 if(!recent.length)return empty('No activity yet.');
 return '<ul class="activity">'+recent.map(x=>'<li><i class="activity-icon">'+icon(x.category)+'</i><div><button class="textlink" data-edit="'+esc(x.id)+'">'+esc(x.title)+'</button><small>'+(x.version>1?'Updated':'Created')+' · '+esc(labels[x.category])+' · '+esc(new Date(x.updated).toLocaleString('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',timeZone:'Asia/Riyadh'}))+'</small></div>'+pill(x.status)+'</li>').join('')+'</ul>'
}


function dailySalesManagerPanel(){
 const from=reportFrom||'',to=reportTo||'';
 const rows=dailySalesReports.filter(x=>(!from||x.report_date>=from)&&(!to||x.report_date<=to));
 const followups=salesFollowups.filter(x=>{const d=(x.followup_at||'').slice(0,10);return (!from||d>=from)&&(!to||d<=to);}).sort((a,b)=>a.followup_at.localeCompare(b.followup_at));
 const total=k=>rows.reduce((s,x)=>s+Number(x[k]||0),0);
 const body=rows.length?'<div class="tablewrap"><table><thead><tr><th>Date</th><th>Employee</th><th>New customers</th><th>Calls</th><th>Meetings</th><th>Pricing requests</th><th>Quotations sent</th><th>Purchase orders</th><th>Opportunity value (SAR)</th><th>Lost deal reasons</th></tr></thead><tbody>'+rows.map(x=>'<tr><td data-label="Date">'+esc(x.report_date)+'</td><td data-label="Employee" class="title"><b>'+esc(x.name)+'</b></td><td>'+x.new_customers+'</td><td>'+x.calls+'</td><td>'+x.meetings+'</td><td>'+x.pricing_requests+'</td><td>'+x.quotations_sent+'</td><td>'+Number(x.purchase_orders||0)+'</td><td>'+money(x.opportunity_value)+'</td><td>'+esc(x.lost_deal_reasons||'—')+'</td></tr>').join('')+'</tbody></table></div>':empty('No daily sales reports for this date range.');
 const followupBody=followups.length?'<div class="tablewrap"><table><thead><tr><th>Customer</th><th>Sales representative</th><th>Next follow-up</th><th>Notes</th></tr></thead><tbody>'+followups.map(x=>'<tr><td>'+esc(x.customer_name)+'</td><td>'+esc(x.employee_name)+'</td><td>'+esc((x.followup_at||'').replace('T',' '))+'</td><td>'+esc(x.notes||'')+'</td></tr>').join('')+'</tbody></table></div>':empty('No customer follow-ups for this date range.');
 const controls='<div class="toolbar"><label class="field">From <input type="date" id="salesReportFrom" value="'+esc(from)+'"></label><label class="field">To <input type="date" id="salesReportTo" value="'+esc(to)+'"></label><button class="light" data-sales-filter>Apply dates</button><button class="light" data-sales-export '+(!rows.length?'disabled':'')+'>Download daily report (CSV)</button></div>';
 const totals='<div class="grid figures">'+metric('New customers contacted',total('new_customers'),'Selected period')+metric('Calls',total('calls'),'Selected period')+metric('Meetings',total('meetings'),'Selected period')+metric('Pricing requests',total('pricing_requests'),'Selected period')+metric('Quotations sent',total('quotations_sent'),'Selected period')+metric('Purchase orders',total('purchase_orders'),'Selected period')+metric('Opportunity value',money(total('opportunity_value')),'Selected period')+'</div>';
 const followupControls='<div class="toolbar"><b>Customer follow-ups</b><button class="light" data-sales-followups-export '+(!followups.length?'disabled':'')+'>Download follow-ups (CSV)</button></div>';
 return panel('Daily sales activity reports',controls+totals+body)+panel('Sales customer follow-ups',followupControls+followupBody);
}
function exportDailySalesCSV(rows){
 const keys=['report_date','name','unit','new_customers','calls','meetings','pricing_requests','quotations_sent','purchase_orders','opportunity_value','lost_deal_reasons'];
 const safe=v=>'"'+String(v??'').replace(/^\s*[=+@-]/,"'$&").replace(/"/g,'""')+'"';
 const content=[keys.join(','),...rows.map(x=>keys.map(k=>safe(x[k])).join(','))].join('\r\n');
 const url=URL.createObjectURL(new Blob(['\ufeff',content],{type:'text/csv'})),a=document.createElement('a');
 a.href=url;a.download='Intelligent-Cloud-Daily-Sales-'+today()+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),500);
}
function exportSalesFollowupsCSV(rows){
 const keys=['customer_name','employee_name','unit','followup_at','notes'];
 const safe=v=>'"'+String(v??'').replace(/^\s*[=+@-]/,"'$&").replace(/"/g,'""')+'"';
 const content=[keys.join(','),...rows.map(x=>keys.map(k=>safe(x[k])).join(','))].join('\r\n');
 const url=URL.createObjectURL(new Blob(['\ufeff',content],{type:'text/csv'})),a=document.createElement('a');
 a.href=url;a.download='Intelligent-Cloud-Sales-Followups-'+today()+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),500);
}
function managerDashboard(){
 const r=selected(), open=r.filter(isOpen), tasks=r.filter(x=>x.category==='agenda'), due=open.filter(x=>x.due===day), late=open.filter(x=>x.due&&x.due<day), approvals=r.filter(x=>x.category==='approvals'&&x.status==='Pending'), review=tasks.filter(x=>x.status==='Needs review');
 const moneyRows=type=>r.filter(x=>x.category==='finance'&&x.payload.type===type);
 const revenue=moneyRows('Revenue'),cost=moneyRows('Cost'),pipeline=r.filter(x=>x.category==='sales'&&isOpen(x)),won=r.filter(x=>x.category==='sales'&&x.status==='Won');
 const amount=xs=>xs.length?money(sumOf(xs)):'—';
 const kpis='<div class="grid">'+metric('Today’s actions',due.length,'Scheduled for '+niceDate(day,{day:'numeric',month:'short'}),'meetings','blue','agenda')+metric('Overdue work',late.length,'Requires attention','clock',late.length?'red':'blue','agenda','Overdue')+metric('Pending approvals',approvals.length,ceo()?'Awaiting your decision':'Awaiting CEO decision','approvals',approvals.length?'amber':'blue','approvals','Pending')+metric('Awaiting task review',review.length,'Submitted by employees','check',review.length?'amber':'blue','agenda','Needs review')+'</div>';
 const company=ceo()?'<section class="panel section"><div class="panelhead"><h2>Company performance</h2>'+viewAll('overview','','Executive overview')+'</div><div class="grid figures">'+metric('Recorded revenue',amount(revenue),'All recorded dates')+metric('Recorded profit',revenue.length&&cost.length?money(sumOf(revenue)-sumOf(cost)):'—','Revenue less recorded costs')+metric('Sales pipeline',amount(pipeline),'Open opportunities')+metric('Won MRR',won.length?money(sumOf(won,'mrr')):'—','Monthly recurring revenue')+'</div></section>':'';
 const charts=ceo()?'<div class="twocol section">'+panel('Revenue & cost trend',svgLineChart(r))+panel('Sales pipeline',svgPipeline(r),viewAll('sales'))+'</div>':'';
 const submissions=review.length?review.slice(0,6).map(x=>'<div class="row"><div class="grow"><strong>'+esc(x.title)+'</strong><small>'+esc(name(x.assigned_id||x.owner_id))+' · '+esc(x.unit)+'</small></div><button class="link" data-edit="'+esc(x.id)+'">Review</button><button class="primary small" data-progress="'+esc(x.id)+'" data-status="Approved">Approve</button></div>').join(''):empty('No tasks waiting for review.');
 const week='<div class="week">'+[-2,-1,0,1,2,3,4].map(n=>{const d=addDays(day,n),dt=new Date(d+'T12:00:00Z');return '<button data-day="'+d+'" class="'+(d===day?'active':'')+'"><small>'+dt.toLocaleDateString('en-GB',{weekday:'short',timeZone:'UTC'})+'</small><b>'+dt.getUTCDate()+'</b><small>'+open.filter(x=>x.due===d).length+' due</small></button>'}).join('')+'</div>';
 return kpis+meetingPanel()+company+
 '<div class="twocol section"><div class="stack">'+panel('Pending approvals',list(approvals,'No approval requests pending.'),viewAll('approvals','Pending'))+panel('Employee submissions',submissions,viewAll('agenda','Needs review'))+'</div>'+panel('Tasks overview',taskDonut(tasks)+'<div class="summary"><div><span>Total tasks</span><b>'+tasks.length+'</b></div><div><span>Awaiting review</span><b>'+review.length+'</b></div></div>',viewAll('agenda','','Manage tasks'))+'</div>'+
 charts+
 panel('Department summaries',departmentSummary(r),'','section')+
 panel('Executive calendar',week,dateControls(),'section')+
 '<div class="twocol section"><div class="stack">'+panel('Today’s executive actions',list(due,'No actions scheduled for this day.'),viewAll('agenda'))+panel('Overdue commitments',list(late,'No overdue work recorded.'),viewAll('agenda','Overdue'))+panel('Next seven days',list(open.filter(x=>x.due>day&&x.due<=addDays(day,7)),'Nothing scheduled.'))+'</div>'+panel('Recent activity',recentActivity(r),ceo()?viewAll('audit','','Activity log'):'')+'</div>'+
 panel('Employee performance',employeePerformance(r),'','section')+(['ceo','deputy','sales_manager'].includes(me.role)?dailySalesManagerPanel():'');
}
/* Department managers: team view without company financials. */
function teamOverview(){
 const r=selected();
 return panel('Department summaries',departmentSummary(r))+(panel('Employee performance',employeePerformance(r),'','section'))+(['ceo','deputy','sales_manager'].includes(me.role)?dailySalesManagerPanel():'')+'<div class="twocol section">'+panel('Recent activity',recentActivity(r))+panel('Management risks',list(r.filter(x=>x.category==='risks'&&isOpen(x)),'No open risks recorded.'),viewAll('risks'))+'</div>';
}
function overview(){
 const r=selected(),rev=r.filter(x=>x.category==='finance'&&x.payload.type==='Revenue'),cost=r.filter(x=>x.category==='finance'&&x.payload.type==='Cost'),pipeline=r.filter(x=>x.category==='sales'&&isOpen(x)),won=r.filter(x=>x.category==='sales'&&x.status==='Won'),show=(a,k)=>a.length?money(sumOf(a,k)):'—';
 return '<div class="notice">Recorded totals across all dates; no financial amounts are inferred.</div><div class="grid">'+metric('Revenue',show(rev),'Recorded finance entries','finance','blue')+metric('Recorded profit',rev.length&&cost.length?money(sumOf(rev)-sumOf(cost)):'—','Recorded revenue less costs','overview','blue')+metric('Open sales',show(pipeline),'Pipeline value','sales','blue')+metric('Won MRR',show(won,'mrr'),'Monthly recurring revenue','targets','blue')+'</div>'+
 '<div class="twocol section">'+panel('Revenue & cost trend',svgLineChart(r))+panel('Sales pipeline',svgPipeline(r),viewAll('sales'))+'</div>'+
 '<div class="twocol section">'+panel('Business unit results','<div class="summary">'+UNITS.filter(u=>scope==='All units'||scope===u).map(u=>{const a=rev.filter(x=>x.unit===u),b=cost.filter(x=>x.unit===u);return '<div><span><b>'+esc(u)+'</b><small>Revenue '+show(a)+' · cost '+show(b)+'</small></span><strong>'+(a.length&&b.length?money(sumOf(a)-sumOf(b)):'—')+'</strong></div>'}).join('')+'</div>')+panel('Management risks',list(r.filter(x=>x.category==='risks'&&isOpen(x)),'No open risks recorded.'),viewAll('risks'))+'</div>'+
 panel('Department summaries',departmentSummary(r),'','section');
}
