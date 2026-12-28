/* Employee home: show assigned work without restoring the removed task-summary cards. */
function employeeDashboard(){
 const tasks=records.filter(x=>x.category==='agenda'&&x.assigned_id===me.id)
  .sort((a,b)=>(a.due||'9999-12-31').localeCompare(b.due||'9999-12-31')||String(b.updated||'').localeCompare(String(a.updated||'')));
 const taskPanel=panel('Tasks & assignments',list(tasks,'No tasks have been assigned to you yet.',8),'<span class="subtle">'+tasks.length+' assigned</span>','section');
 return meetingPanel()+(me.role==='sales_employee'?'':taskPanel)+'<section class="panel section"><div class="panelhead"><h2>Daily report</h2><span class="subtle">Your daily work update</span></div><p class="hint">Record your activity, results, blockers and next steps for your manager.</p><button class="primary" data-page="daily">Open daily report</button></section>';
}
