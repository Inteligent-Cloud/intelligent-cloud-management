const desks={ceo:['CEO','Executive office'],deputy:['Deputy GM','Management follow-up'],sales_manager:['Hardware operations manager','Orders & delivery'],cloud_manager:['Cloud operations manager','Cloud portfolio'],sales_employee:['Sales representative','Customer follow-up'],cloud_engineer:['Cloud engineer','Technical work'],accountant:['محاسب','الحسابات والفواتير'],employee:['Employee','My work']};
let reports={team:[],items:[],fields:[]},period='Daily';
const dailyArabic={
 'Sales representative':'مندوب مبيعات','Sales Executive':'مندوب مبيعات','Customer follow-up':'متابعة العملاء','Riyadh':'الرياض',
 'Customers contacted':'العملاء الذين تم التواصل معهم','Calls #':'عدد المكالمات','Meetings #':'عدد الاجتماعات','RFQs #':'طلبات عروض الأسعار','Quotes sent #':'عروض الأسعار المرسلة','Quoted SAR':'قيمة عروض الأسعار (ريال)','Direct cost SAR':'التكلفة المباشرة (ريال)','Orders won SAR':'قيمة الطلبات التي تم الفوز بها (ريال)','Next client action':'الإجراء القادم مع العميل','Follow-up date':'تاريخ المتابعة','Lost deal reasons':'أسباب خسارة الصفقات','Results':'النتائج','Unfinished work and reasons':'الأعمال غير المكتملة وأسبابها','Blockers':'المعوقات','Decision needed':'القرار المطلوب','Next working day':'خطة يوم العمل التالي',
 'Daily submissions':'التقارير اليومية','Report history':'سجل التقارير','Report date':'تاريخ التقرير','Today':'اليوم','Open':'فتح','Save draft':'حفظ كمسودة','Submit daily report':'إرسال التقرير اليومي','No report has been submitted for this date.':'لم يتم إرسال تقرير لهذا التاريخ.','Close':'إغلاق','New':'جديد','Submitted':'مرسل','Draft':'مسودة','Approved':'معتمد','Returned':'مُعاد للتعديل','Upcoming':'قادم','Not submitted':'لم يتم الإرسال','Return for changes':'إرجاع للتعديل','Approve':'اعتماد التقرير','Review comment':'ملاحظات المراجعة','Daily':'يومي','Weekly':'أسبوعي','Monthly':'شهري','Riyadh':'الرياض','Reviewer':'المراجع','CEO only':'المدير التنفيذي فقط','Private':'خاص','Write note':'إضافة ملاحظة','Start report':'بدء التقرير'
};
const dailyLabel=k=>localStorage.getItem('ic-language')==='ar'?(dailyArabic[k]||k):k;
function reportSpan(){if(me?.role!=='cloud_engineer')return[day,day];const start=new Date(day+'T00:00:00Z');start.setUTCDate(start.getUTCDate()-31);return[start.toISOString().slice(0,10),day]}
async function fetchReports(){const [a,b]=reportSpan();return api('reports?from='+a+'&to='+b)}
function cloudEngineerReportView(){
 const r=reports.items.find(x=>x.author===me.id&&x.workday===day);
 const editable=!r||['Draft','Returned'].includes(r.stage),ar=localStorage.getItem('ic-language')==='ar',keys=reports.team.find(x=>x.id===me.id)?.fields||reports.fields||[];
 const history=reports.items.filter(x=>x.author===me.id).sort((a,b)=>b.workday.localeCompare(a.workday));
 const groups=[['projects','المشاريع التي يعمل عليها','Projects in progress'],['technical_issues','المشكلات الفنية','Technical issues'],['resolved_issues','المشكلات التي تم حلها','Resolved issues'],['customer_services','حالة خدمات العملاء','Customer service status'],['assigned_technical_tasks','المهام الفنية المكلّف بها','Assigned technical tasks'],['operations_support','الدعم المطلوب من مدير العمليات','Support required from Operations Manager'],['Results','النتائج','Results'],['Next working day','خطة يوم العمل التالي','Next working day']];
 const nav=groups.map((g,i)=>'<a href="#ce-report-'+i+'">'+(ar?g[1]:g[2])+'</a>').join('');
 const sections=groups.map((g,i)=>{const k=g[0],v=editable?(r?.content?.[k]||''):'';return '<section class="ce-report-section" id="ce-report-'+i+'"><div class="ce-report-section-head"><span>0'+(i+1)+'</span><h3>'+(ar?g[1]:g[2])+'</h3></div><textarea name="'+esc(k)+'" placeholder="'+(ar?'اكتب التحديث والتفاصيل هنا...':'Add your update and details here...')+'"'+(editable?'':' disabled')+'>'+esc(v)+'</textarea></section>'}).join('');
 const status=r?'<span class="pill">'+esc(ar?({Draft:'مسودة',Submitted:'تم الإرسال',Approved:'معتمد',Returned:'يحتاج تعديل'}[r.stage]||r.stage):r.stage)+'</span>':'';
 const historyRows=history.map(x=>'<div class="row" dir="'+(ar?'rtl':'ltr')+'"><div class="grow"><strong>'+esc(me.name||'')+'</strong><div class="subtle">'+esc(x.workday)+'</div></div><span class="pill">'+esc(ar?({Draft:'مسودة',Submitted:'مرسل',Approved:'معتمد',Returned:'يحتاج تعديل'}[x.stage]||x.stage):x.stage)+'</span><button class="light" type="button" data-report="'+esc(me.id)+'" data-date="'+esc(x.workday)+'">'+(ar?'عرض التقرير':'View report')+'</button><button class="danger" type="button" data-delete-report data-date="'+esc(x.workday)+'">'+(ar?'حذف التقرير':'Delete report')+'</button></div>').join('');
 const historyPanel='<section class="panel ce-report-history"><div class="panelhead"><h2>'+(ar?'سجل التقارير المرسلة':'Submitted reports history')+'</h2><span class="subtle">'+history.length+' '+(ar?'تقرير':'reports')+'</span></div>'+(historyRows||'<p class="subtle">'+(ar?'لا توجد تقارير سابقة.':'No previous reports.')+'</p>')+'</section>';
 return '<div class="ce-report-layout" dir="'+(ar?'rtl':'ltr')+'"><aside class="ce-report-nav"><span class="ce-nav-label">'+(ar?'أقسام التقرير':'REPORT SECTIONS')+'</span>'+nav+'</aside><section class="ce-report-main"><div class="ce-greeting" dir="rtl"><span class="ce-greeting-mark">IC</span><span class="ce-greeting-copy"><small>INTELLIGENT CLOUD · ENGINEERING DASHBOARD</small><strong>'+(ar?'صباح الخير يا':'Good morning,')+' <b>'+(ar?'بشمهندس فريد':'Eng. Fareed')+'</b></strong><em>'+(ar?'نتمنى لك يومًا مليئًا بالإنجاز':'Wishing you a productive day')+'</em></span><span class="ce-greeting-date">'+esc(day)+'</span><i aria-hidden="true"></i></div><div class="ce-report-head"><div><span class="ce-eyebrow">INTELLIGENT CLOUD · ENGINEERING DASHBOARD</span><h2>'+(ar?'لوحة مهندس حلول الكلاود وDevSecOps':'Cloud Solution & DevSecOps Engineer Dashboard')+'</h2><p>'+(ar?'تحديث موحد للمشاريع والخدمات والأعمال الفنية.':'A structured update covering projects, services and engineering delivery.')+'</p></div><div>'+status+' <span class="subtle">'+esc(day)+'</span></div></div>'+(r?.feedback?'<p class="notice">'+esc(r.feedback)+'</p>':'')+'<form id="cloudEngineerDailyForm"><div class="ce-report-sections">'+sections+'</div><p class="error" role="alert"></p>'+(editable?'<div class="ce-report-actions"><button class="light" type="submit" value="Draft">'+(ar?'حفظ كمسودة':'Save draft')+'</button><button class="primary" type="submit" value="Submitted">'+(ar?'إرسال التقرير للإدارة':'Submit report to management')+'</button></div>':'<p class="hint">'+(ar?'تم إرسال تقرير اليوم. النموذج فارغ، ويمكنك مراجعة التقرير من سجل التقارير بالأسفل.':'Today’s report has been submitted. The form is clear; open it from the report history below.')+'</p>')+'</form>'+historyPanel+'</section></div>';
}
function salesEmployeeReportView(){
 const r=reports.items.find(x=>x.author===me.id&&x.workday===day);
 const editable=!r||['Draft','Returned'].includes(r.stage);
 const ar=localStorage.getItem('ic-language')==='ar';
 const keys=reports.team.find(x=>x.id===me.id)?.fields||reports.fields||[];
 const lock=editable?'':' disabled';
 const inputs=keys.map(k=>{
  const numeric=/( #|%|SAR| \\(ريال\\))$/.test(k),v=r?.content?.[k]||'';
  const control=numeric?'<input type="number" min="0" step="0.01" name="'+esc(k)+'" value="'+esc(v)+'" inputmode="decimal"'+lock+'>':k==='Follow-up date'?'<input type="date" name="'+esc(k)+'" value="'+esc(v)+'"'+lock+'>':'<textarea dir="auto" name="'+esc(k)+'"'+lock+'>'+esc(v)+'</textarea>';
  return '<label class="field '+(numeric?'':'wide')+'" dir="'+(ar?'rtl':'auto')+'">'+esc(dailyLabel(k))+control+'</label>';
 }).join('');
 const status=r?'<span class="pill">'+esc(ar?({Draft:'مسودة',Submitted:'تم الإرسال',Approved:'معتمد',Returned:'يحتاج تعديل'}[r.stage]||r.stage):r.stage)+'</span>':'';
  const deleteButton=r&&r.stage!=='Approved'?'<div class="modalfoot"><button class="danger" type="button" data-delete-report>'+(ar?'حذف التقرير':'Delete report')+'</button></div>':'';
  return '<section class="panel sales-employee-report"><div class="panelhead"><h2>'+(ar?'التقرير اليومي':'Daily report')+'</h2><div>'+status+' <span class="subtle">'+esc(day)+'</span></div></div>'+(r?.feedback?'<p class="notice" dir="auto">'+esc(r.feedback)+'</p>':'')+(editable?'<form id="salesDailyForm"><div class="fields">'+inputs+'</div><p class="error" role="alert"></p><div class="modalfoot"><button class="light" type="submit" value="Draft">'+dailyLabel('Save draft')+'</button><button class="primary" type="submit" value="Submitted">'+dailyLabel('Submit daily report')+'</button>'+(r?'<button class="danger" type="button" data-delete-report>'+(ar?'حذف التقرير':'Delete report')+'</button>':'')+'</div></form>':'<div class="fields">'+inputs+'</div><p class="hint">'+(ar?'تم إرسال التقرير. يمكنك الاطلاع على البيانات هنا.':'Your report has been submitted. You can review it here.')+'</p>'+deleteButton)+'</section>';
}
function reportBoard(){
 if(me.role==='sales_employee')return salesEmployeeReportView();
 if(me.role==='cloud_engineer')return cloudEngineerReportView();
 const ar=localStorage.getItem('ic-language')==='ar'||me.role==='accountant';
 const members=reports.team.filter(p=>p.role==='sales_employee'||(p.role==='cloud_engineer'&&/far(?:e)?id|فريد/i.test(p.name||'')));
 const todayRows=reports.items.filter(r=>r.workday===day&&members.some(p=>p.id===r.author)&&r.stage!=='Draft');
 const cards=members.map(p=>{
  const r=todayRows.find(x=>x.author===p.id);
  const status=r?.stage||(day>today()?'Upcoming':'Not submitted');
  const shown=ar?({Submitted:'تم إرسال التقرير',Approved:'معتمد',Returned:'يحتاج تعديل',Upcoming:'قادم','Not submitted':'في انتظار إرسال التقرير'}[status]||status):status;
  const action=r?'<button class="light" data-report="'+esc(p.id)+'" data-date="'+day+'">'+(ar?'عرض التقرير':'View report')+'</button>':'';
  return '<div class="row" dir="'+(ar?'rtl':'ltr')+'"><div class="grow"><strong>'+esc(p.name)+'</strong></div>'+pill(shown)+action+'</div>';
 }).join('');
 const history=reports.items.filter(r=>members.some(p=>p.id===r.author)&&r.stage!=='Draft').sort((a,b)=>b.workday.localeCompare(a.workday)).map(r=>{
  const p=members.find(x=>x.id===r.author);
  const status=ar?({Submitted:'مرسل',Approved:'معتمد',Returned:'يحتاج تعديل'}[r.stage]||r.stage):r.stage;
  return '<div class="row" dir="'+(ar?'rtl':'ltr')+'"><div class="grow"><strong>'+esc(p?.name||'')+'</strong><div class="subtle">'+esc(r.workday)+'</div></div>'+pill(status)+'<button class="light" data-report="'+esc(r.author)+'" data-date="'+esc(r.workday)+'">'+(ar?'عرض التقرير':'View report')+'</button></div>';
 }).join('');
 const historyPanel='<section class="panel" style="margin-top:16px"><div class="panelhead"><h2>'+(ar?'سجل التقارير':'Report history')+'</h2><span class="subtle">'+(ar?history.length+' تقرير':' '+history.length+' reports')+'</span></div>'+(history||'<p class="subtle">'+(ar?'لا توجد تقارير مرسلة حتى الآن.':'No submitted reports yet.')+'</p>')+'</section>';
 return '<section class="panel"><div class="panelhead"><h2>'+dailyLabel('Daily submissions')+'</h2><div class="datecontrols"><input type="date" id="workday" aria-label="'+dailyLabel('Report date')+'" value="'+day+'"><button class="light" id="nowday">'+dailyLabel('Today')+'</button></div></div>'+(cards||'<p class="subtle">'+(ar?'لا توجد حسابات تقارير للموظفين المحددين.':'No report accounts found.')+'</p>')+'</section>'+historyPanel;
}
function openDaily(id,date){
 const p=reports.team.find(x=>x.id===id),r=reports.items.find(x=>x.author===id&&x.workday===date);if(!p)return;
 const mine=id===me.id,editable=mine&&(p.role==='accountant'?date===today():(!r||['Draft','Returned'].includes(r.stage))),canReview=!mine&&r?.stage==='Submitted',dlg=document.createElement('dialog');dlg.className='reportDialog';
 const ar=localStorage.getItem('ic-language')==='ar'||p.role==='accountant',inputs=(p.fields||reports.fields).map(k=>{const numeric=/( #|%|SAR| \(ريال\))$/.test(k),v=r?.content[k]||'',control=numeric?'<input type="number" min="0" step="0.01" name="'+esc(k)+'" value="'+esc(v)+'" inputmode="decimal">':k==='Follow-up date'?'<input type="date" name="'+esc(k)+'" value="'+esc(v)+'">':'<textarea dir="auto" name="'+esc(k)+'">'+esc(v)+'</textarea>';return '<label class="field '+(numeric?'':'wide')+'" dir="'+(ar?'rtl':'auto')+'">'+esc(dailyLabel(k))+control+'</label>'}).join('');
 const readOnly=r?'<dl>'+Object.entries(r.content).map(([k,v])=>'<dt>'+esc(dailyLabel(k))+'</dt><dd dir="auto">'+esc(v)+'</dd>').join('')+'</dl>':'<p class="subtle">'+dailyLabel('No report has been submitted for this date.')+'</p>';
 const feedback=canReview?'<label class="field wide">'+(ar?'ملاحظات المدير':dailyLabel('Review comment'))+'<textarea name="feedback" maxlength="1500"></textarea></label>':'';
 dlg.innerHTML='<form dir="'+(ar?'rtl':'ltr')+'"><div class="modalhead"><h2>'+esc(p.name)+' · '+esc(date)+'</h2><button class="light" type="button">'+dailyLabel('Close')+'</button></div><p class="subtle">'+esc(desks[p.role]?.[0]||p.role)+' · '+esc(ar?({Draft:'مسودة',Submitted:'مرسل',Approved:'معتمد',Returned:'مُعاد للتعديل'}[r?.stage]||'جديد'): (r?.stage||'New'))+(r?' · '+esc(new Date(r.updated).toLocaleString('en-GB',{timeZone:'Asia/Riyadh'}))+(p.role==='accountant'?' بتوقيت الرياض':' Riyadh'):'')+'</p>'+(r?.feedback?'<p class="notice" dir="auto">'+esc(r.feedback)+'</p>':'')+(p.role==='accountant'&&r?.stage==='Draft'&&!mine?'<p class="notice" dir="rtl">تحديث مباشر: التقرير ما زال مفتوحًا للتعديل حتى نهاية اليوم.</p>':'')+(editable?'<div class="fields">'+inputs+'</div>':readOnly)+feedback+'<p class="error" role="alert"></p><div class="modalfoot">'+(editable?(ceo()?'<button class="light" value="Draft">'+dailyLabel('Save draft')+'</button>':p.role==='accountant'?'<button class="primary" value="Draft">تحديث التقرير</button>':'<button class="light" value="Draft">'+dailyLabel('Save draft')+'</button><button class="primary" value="Submitted">'+dailyLabel('Submit daily report')+'</button>'):canReview?'<button class="light" value="Returned">'+dailyLabel('Return for changes')+'</button><button class="primary" value="Approved">'+dailyLabel('Approve')+'</button>':'')+(!mine&&r&&me.role==='ceo'?'<button type="button" class="light" id="printAccountReport">طباعة / حفظ PDF</button>':'')+'</div></form>';
 document.body.append(dlg);dlg.onclose=()=>dlg.remove();dlg.querySelector('.modalhead button').onclick=()=>dlg.close();
 const printButton=dlg.querySelector('#printAccountReport');if(printButton)printButton.onclick=()=>{const rows=Object.entries(r.content).map(([k,v])=>'<tr><th>'+esc(dailyLabel(k))+'</th><td>'+esc(v)+'</td></tr>').join('');const w=window.open('','_blank');if(!w){toast('يرجى السماح بفتح نافذة الطباعة','error');return;}w.document.open();w.document.write('<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>التقرير المالي اليومي - '+esc(date)+'</title><style>body{font-family:Arial,sans-serif;padding:32px;color:#111;direction:rtl}h1{font-size:22px}p{color:#555}table{width:100%;border-collapse:collapse;margin-top:24px}th,td{border:1px solid #bbb;padding:12px;text-align:right}th{width:55%;background:#f3f3f3}@media print{body{padding:10mm}}</style></head><body><h1>التقرير المالي اليومي</h1><p>الموظف: '+esc(p.name)+' | التاريخ: '+esc(date)+' | الحالة: '+esc(r.stage)+'</p><table>'+rows+'</table><p>Intelligent Cloud</p><script>window.onload=()=>window.print()<\/script></body></html>');w.document.close();};
 dlg.querySelector('form').onsubmit=async e=>{e.preventDefault();const form=Object.fromEntries(new FormData(e.target));try{await api('reports','POST',{author:id,workday:date,revision:r?.revision||0,stage:e.submitter.value,content:form,feedback:form.feedback||''});dlg.close();await reload();toast(ar?'تم حفظ التقرير اليومي':'Daily report saved')}catch(err){dlg.querySelector('.error').textContent=err.message}};
 dlg.showModal()
}
async function reportRefresh(){try{reports=await fetchReports();render()}catch(e){toast(e.message)}}
document.addEventListener('submit',async e=>{
 if(e.target.id!=='salesDailyForm')return;
 e.preventDefault();
 const form=e.target,old=reports.items.find(x=>x.author===me.id&&x.workday===day);
 const stage=e.submitter?.value||'Submitted';
 const content=Object.fromEntries(new FormData(form));
 try{
  await api('reports','POST',{author:me.id,workday:day,revision:old?.revision||0,stage,content});
  reports=await fetchReports();render();
  toast(localStorage.getItem('ic-language')==='ar'?(stage==='Draft'?'تم حفظ المسودة':'تم إرسال التقرير إلى المدير'):(stage==='Draft'?'Draft saved':'Daily report sent to your manager'));
 }catch(err){form.querySelector('.error').textContent=err.message}
});
document.addEventListener('click',async e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.deleteReport!==undefined){const reportDate=b.dataset.date||day,r=reports.items.find(x=>x.author===me.id&&x.workday===reportDate);if(!r)return;const ar=localStorage.getItem('ic-language')==='ar';if(!confirm(ar?'هل أنت متأكد من حذف التقرير؟ سيُحذف أيضًا من سجل المدير ولا يمكن التراجع.':'Delete this report? It will also disappear from the manager’s report history. This cannot be undone.'))return;b.disabled=true;try{await api('reports','DELETE',{author:me.id,workday:reportDate,revision:r.revision});reports=await fetchReports();render();toast(ar?'تم حذف التقرير من سجلك وسجل المدير':'Report deleted from your history and management view')}catch(err){b.disabled=false;toast(err.message,'error')}}if(b.dataset.report)openDaily(b.dataset.report,b.dataset.date);if(b.dataset.range){period=b.dataset.range;reportRefresh()}if(b.id==='nowday'){day=today();reportRefresh()}});
document.addEventListener('change',e=>{if(e.target.id==='workday'&&e.target.value){day=e.target.value;reportRefresh()}},true);

// Keep the manager's open Daily Reports page synchronized with live accountant updates.
setInterval(async()=>{if(page!=='daily'||document.hidden||!['ceo','deputy','sales_manager','cloud_manager'].includes(me?.role))return;try{const next=await fetchReports();if(JSON.stringify(next)!==JSON.stringify(reports)){reports=next;render()}}catch(e){}},10000);

document.addEventListener('submit',async e=>{
 if(e.target.id!=='cloudEngineerDailyForm')return;
 e.preventDefault();const form=e.target,old=reports.items.find(x=>x.author===me.id&&x.workday===day),stage=e.submitter?.value||'Submitted',content=Object.fromEntries(new FormData(form));
 try{await api('reports','POST',{author:me.id,workday:day,revision:old?.revision||0,stage,content});reports=await fetchReports();render();const ar=localStorage.getItem('ic-language')==='ar';toast(ar?(stage==='Draft'?'تم حفظ المسودة':'تم إرسال التقرير للإدارة'):(stage==='Draft'?'Draft saved':'Report submitted to management'));}
 catch(err){form.querySelector('.error').textContent=err.message}
});
