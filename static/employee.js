/* Employee home: show assigned work without restoring the removed task-summary cards. */
function employeeDashboard(){
 const tasks=records.filter(x=>x.category==='agenda'&&x.assigned_id===me.id)
  .sort((a,b)=>(a.due||'9999-12-31').localeCompare(b.due||'9999-12-31')||String(b.updated||'').localeCompare(String(a.updated||'')));
 const taskPanel=panel('Tasks & assignments',list(tasks,'No tasks have been assigned to you yet.',8),'<span class="subtle">'+tasks.length+' assigned</span>','section');
 if(me.role==='sales_employee'){
  const ar=localStorage.getItem('ic-language')==='ar';
  return '<div class="sales-employee-home"><section class="se-hero" dir="'+(ar?'rtl':'ltr')+'"><div class="se-hero-copy"><span class="se-eyebrow">INTELLIGENT CLOUD · SALES WORKSPACE</span><h2>'+(ar?'مساحة عمل المبيعات':'Sales workspace')+'</h2><p>'+(ar?'تابع العملاء، سجّل نشاطك اليومي، وابعث تقريرك للمدير من مكان واحد.':'Manage customer follow-ups, track your daily activity and send a clear report to your manager.')+'</p><button class="se-hero-action" data-page="daily">'+(ar?'فتح التقرير اليومي':'Open daily report')+' <span aria-hidden="true">→</span></button></div><div class="se-hero-art" aria-hidden="true"><i></i><b></b><span></span></div></section><section class="se-work-intro" dir="'+(ar?'rtl':'ltr')+'"><div><span class="se-section-kicker">'+(ar?'ابدأ يومك':'YOUR DAILY FLOW')+'</span><h3>'+(ar?'شغلك اليومي وتقريرك':'Your work, clearly reported')+'</h3><p>'+(ar?'سجّل تواصلك مع العملاء والاجتماعات وعروض الأسعار والنتائج، ثم أرسل التقرير ليظهر عند المدير.':'Log customer contacts, calls, meetings, quotations and outcomes. Submit once and your manager can review the report.')+'</p></div><button class="primary" data-page="daily">'+(ar?'كتابة التقرير':'Write today’s report')+'</button></section>'+meetingPanel()+'</div>';
 }
 return meetingPanel()+taskPanel+'<section class="panel section"><div class="panelhead"><h2>Daily report</h2><span class="subtle">Your daily work update</span></div><p class="hint">Record your activity, results, blockers and next steps for your manager.</p><button class="primary" data-page="daily">Open daily report</button></section>';
}
