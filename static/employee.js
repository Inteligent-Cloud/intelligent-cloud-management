/* Employee dashboard: only own or assigned records returned by server.
   Staff cannot create tasks here; the API enforces this with HTTP 403. */
function employeeTasks(rows,emptyText){
 return rows.length?rows.map(x=>'<div class="employee-task"><span class="task-mark '+(isLate(x)?'late':x.status==='Needs review'?'review':'')+'">'+icon(x.status==='Needs review'?'clock':['Done','Approved'].includes(x.status)?'check':'agenda')+'</span><div class="grow"><strong>'+esc(x.title)+'</strong><small>'+esc(x.due?'Due '+niceDate(x.due):'No due date')+' · '+esc(x.unit)+'</small>'+(x.payload.notes?'<small class="note">'+esc(x.payload.notes)+'</small>':'')+'<div class="badges">'+pill(x.status)+(x.payload.priority?pill(x.payload.priority):'')+(isLate(x)?pill('Overdue'):'')+'</div></div><div class="task-actions">'+taskActions(x)+'</div></div>').join(''):empty(emptyText)
}
function dailySalesEmployeePanel(){
 const r=dailySalesReports.find(x=>x.report_date===today());
 const n=k=>r?Number(r[k]||0):0;
 const fields=[['report_date','Report date','date',r?.report_date||today()],['new_customers','New customers contacted (count)','number',n('new_customers')],['calls','Calls completed (count)','number',n('calls')],['meetings','Meetings held (count)','number',n('meetings')],['pricing_requests','Pricing requests received (count)','number',n('pricing_requests')],['quotations_sent','Quotations sent (count)','number',n('quotations_sent')],['purchase_orders','Purchase orders received (count)','number',n('purchase_orders')],['opportunity_value','Sales opportunity value (SAR)','number',n('opportunity_value')]];
 const report='<form id="dailySalesForm" class="accountform"><p class="hint">Enter your activity each day. You can update a report for the selected date.</p><div class="fields">'+fields.map(([k,l,t,v])=>field(k,l,t,v)).join('')+'<label class="field">Reasons for lost deals<textarea name="lost_deal_reasons" rows="3" maxlength="2000">'+esc(r?.lost_deal_reasons||'')+'</textarea></label></div><button class="primary" type="submit">Save daily report</button></form>';
 const followupForm='<form id="salesFollowupForm" class="accountform"><p class="hint">Add the next follow-up date for each customer.</p><div class="fields">'+field('customer_name','Customer name','text','')+field('followup_at','Next follow-up date and time','datetime-local','')+field('notes','Follow-up notes','text','')+'</div><button class="primary" type="submit">Add follow-up</button></form>';
 const followups=salesFollowups.slice().sort((a,b)=>a.followup_at.localeCompare(b.followup_at));
 const followupRows=followups.length?'<div class="tablewrap"><table><thead><tr><th>Customer</th><th>Next follow-up</th><th>Notes</th><th></th></tr></thead><tbody>'+followups.map(x=>'<tr><td>'+esc(x.customer_name)+'</td><td>'+esc((x.followup_at||'').replace('T',' '))+'</td><td>'+esc(x.notes||'')+'</td><td><button class="link" data-followup-delete="'+esc(x.id)+'">Delete</button></td></tr>').join('')+'</tbody></table></div>':empty('No customer follow-ups added yet.');
 return panel('Daily sales activity',report)+panel('Customer follow-ups',followupForm+followupRows);
}
function employeeDashboard(){
 const mine=selected().filter(isMine);
 const tasks=mine.filter(x=>x.category==='agenda'), pending=tasks.filter(isOpen), due=pending.filter(x=>x.due===day), late=pending.filter(x=>x.due&&x.due<day), done=tasks.filter(x=>['Done','Approved'].includes(x.status)), requests=mine.filter(x=>x.category==='approvals'), review=tasks.filter(x=>x.status==='Needs review'), rate=tasks.length?Math.round(done.length/tasks.length*100):0;
 const week=pending.filter(x=>x.due>day&&x.due<=addDays(day,7)), later=pending.filter(x=>!x.due||x.due>addDays(day,7));
 const other=mine.filter(x=>x.category!=='agenda'&&x.category!=='approvals'&&isOpen(x));
 return (me.role==='sales_employee'?dailySalesEmployeePanel():'')+meetingPanel()+'<div class="grid">'+metric('Due today',due.length,'Tasks for this date','meetings','blue','agenda')+metric('In progress',tasks.filter(x=>x.status==='In progress').length,'Work under way','clock','blue','agenda','In progress')+metric('Awaiting review',review.length,'Submitted to management','approvals','amber','agenda','Needs review')+metric('Completed',done.length,'Done or approved','check','blue','agenda')+'</div>'+
 '<div class="twocol section"><div class="stack">'+
  (late.length?panel('Overdue tasks',employeeTasks(late,''),'','attention'):'')+
  panel('My daily tasks',employeeTasks(due,'Nothing due on this date.'),dateControls())+
  panel('Upcoming this week',employeeTasks(week,'No tasks in the next seven days.'))+
  (later.length?panel('Later & unscheduled',employeeTasks(later,''),viewAll('agenda','','All my tasks')):'')+
  (other.length?panel('Other assigned work',list(other,'')):'')+
 '</div><div class="stack">'+
  panel('My progress','<div class="progress-ring"><strong>'+rate+'%</strong><small>'+done.length+' of '+tasks.length+' tasks complete</small></div><progress max="100" value="'+rate+'" aria-label="Task completion"></progress>')+
  panel('My approval requests',list(requests,'No approval requests yet.',5),'<button class="link" data-new="approvals">New request</button>')+
  panel('Completed tasks',list(done,'No completed tasks yet.',5))+
 '</div></div>';
}
