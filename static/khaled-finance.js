/* Khaled finance live dashboard. Accountant edits; CEO has read-only live view. */
let khaledFinanceReports=[],khaledFinanceData=null,khaledFinanceRevision=0,khaledFinanceUpdated='',khaledFinanceSaveTimer=null,khaledFinanceSaving=false,khaledFinanceActiveTab='daily';
const emptyKhaledFinance=()=>({bank_arabic:'',bank_alahli:'',bank_sifi:'',facilities_used:'',facilities_remaining:'',expected_collections_7d:'',required_payments_7d:'',net_liquidity_30d:'',overdue_1_30:'',overdue_31_60:'',overdue_61_plus:'',hardware_software_profitability:'',cloud_profitability:'',cloud_remaining_capital:''});
const kfAr=()=>localStorage.getItem('ic-language')==='ar';
const kfText=(en,ar)=>kfAr()?ar:en;
const kfReviewStatus=s=>s==='Approved'?kfText('Approved','معتمد'):s==='Needs changes'?kfText('Needs changes','مطلوب تعديل'):kfText('Pending review','بانتظار الاعتماد');
async function fetchKhaledFinanceBoard(){
 if(!['accountant','ceo'].includes(me?.role))return false;
 const r=await api('khaled-finance-board');
 const reports=await api('khaled-finance-reports');const reportsChanged=JSON.stringify(reports)!==JSON.stringify(khaledFinanceReports);khaledFinanceReports=reports;
 const changed=khaledFinanceRevision!==Number(r.revision||0)||khaledFinanceUpdated!==String(r.updated||'');
 khaledFinanceData={...emptyKhaledFinance(),...(r.content||{})};
 khaledFinanceRevision=Number(r.revision||0);khaledFinanceUpdated=String(r.updated||'');
 return changed||reportsChanged;
}
function khaledFinanceField(key,en,ar,readOnly=false,type='number'){
 const d=khaledFinanceData||(khaledFinanceData=emptyKhaledFinance()),value=String(d[key]??''),label=kfText(en,ar);
 const negative=['net_liquidity_30d','hardware_software_profitability','cloud_profitability'].includes(key);
 const shown=readOnly?'<strong class="deputy-value">'+(esc(value)||'—')+(type==='number'&&value?' SAR':'')+'</strong>':type==='textarea'?'<textarea data-kf-key="'+key+'" rows="3" maxlength="5000" dir="auto">'+esc(value)+'</textarea>':'<input data-kf-key="'+key+'" type="number" '+(negative?'':'min="0"')+' step="any" value="'+esc(value)+'" placeholder="0.00">';
 return '<div class="metric deputy-field"><span>'+label+'</span>'+shown+'</div>';
}
function khaledFinanceSection(title,fields,tab){
 return '<section class="panel board-section deputy-tab-panel" data-kf-panel="'+tab+'" '+(khaledFinanceActiveTab===tab?'':'hidden')+'><div class="panelhead"><h2>'+title+'</h2></div><div class="grid board-kpis">'+fields+'</div></section>';
}
function khaledFinanceBoardView(){
 khaledFinanceData=khaledFinanceData||(khaledFinanceData=emptyKhaledFinance());
 const readOnly=me?.role==='ceo',ar=kfAr();
 const daily=khaledFinanceField('bank_arabic','Bank Al Arabi','البنك العربي',readOnly)+
 khaledFinanceField('bank_alahli','Saudi National Bank (Al Ahli)','البنك الأهلي',readOnly)+
 khaledFinanceField('bank_sifi','SIFI Bank','بنك SIFI',readOnly)+
 khaledFinanceField('facilities_used','Bank facilities used','التسهيلات البنكية المستخدمة',readOnly)+
 khaledFinanceField('facilities_remaining','Bank facilities remaining','التسهيلات البنكية المتبقية',readOnly)+
 khaledFinanceField('expected_collections_7d','Expected collections within 7 days','التحصيل المتوقع خلال 7 أيام',readOnly)+
 khaledFinanceField('required_payments_7d','Required payments within 7 days','المدفوعات المطلوبة خلال 7 أيام',readOnly)+
 khaledFinanceField('net_liquidity_30d','Expected net liquidity within 30 days','صافي السيولة المتوقع خلال 30 يوم',readOnly)+
 khaledFinanceField('overdue_1_30','Overdue balances · 1–30 days','المبالغ المتأخرة · من 1 إلى 30 يوم',readOnly)+
 khaledFinanceField('overdue_31_60','Overdue balances · 31–60 days','المبالغ المتأخرة · من 31 إلى 60 يوم',readOnly)+
 khaledFinanceField('overdue_61_plus','Overdue balances · 61+ days','المبالغ المتأخرة · أكثر من 60 يوم',readOnly);
 const weekly=khaledFinanceField('hardware_software_profitability','Hardware & Software profitability','ربحية قسم الأجهزة والبرامج',readOnly)+
 khaledFinanceField('cloud_profitability','Cloud Services profitability','ربحية قسم الكلاود',readOnly)+
 khaledFinanceField('cloud_remaining_capital','Remaining Cloud capital','رأس المال المتبقي للكلاود',readOnly);
 return '<div id="khaledFinanceBoard" class="sales-board" data-readonly="'+readOnly+'" dir="'+(ar?'rtl':'ltr')+'">'+
 '<div class="board-toolbar"><div><small class="board-eyebrow">INTELLIGENT TECHNOLOGY CO · FINANCE</small><b>'+kfText('Khaled · Finance Live Dashboard','خالد · لوحة المالية المباشرة')+'</b><small>'+kfText('Updates are saved automatically and shared live with Abu Fahad.','يتم حفظ التحديثات تلقائيًا وتظهر مباشرة لدى أبو فهد.')+'</small></div><div class="board-save-state" id="khaledFinanceSaveState" role="status">'+(readOnly?kfText('Live management view','عرض مباشر للإدارة'):kfText('Auto-save enabled','الحفظ التلقائي مفعّل'))+'</div></div>'+
 '<div class="tabs deputy-board-tabs" role="tablist"><button type="button" data-kf-tab="daily" class="'+(khaledFinanceActiveTab==='daily'?'active':'')+'" aria-selected="'+(khaledFinanceActiveTab==='daily')+'">'+kfText('Daily','يومي')+'</button><button type="button" data-kf-tab="weekly" class="'+(khaledFinanceActiveTab==='weekly'?'active':'')+'" aria-selected="'+(khaledFinanceActiveTab==='weekly')+'">'+kfText('Weekly','أسبوعي')+'</button></div>'+
 khaledFinanceSection(kfText('Daily','يومي'),daily,'daily')+khaledFinanceSection(kfText('Weekly','أسبوعي'),weekly,'weekly')+
 '<section class="panel board-section kf-reports"><div class="panelhead"><h2>'+kfText('Financial reports','التقارير المالية')+'</h2></div>'+
 (readOnly?'':'<div class="metric deputy-field"><label for="kfPdfUpload">'+kfText('Attach reports (PDF only)','إرفاق تقارير (PDF فقط)')+'</label><input id="kfPdfUpload" type="file" accept="application/pdf,.pdf"><button type="button" class="primary" id="kfUploadReport">'+kfText('Upload report','رفع التقرير')+'</button><small>'+kfText('PDF files up to 5 MB.','ملفات PDF بحد أقصى 5 ميجابايت.')+'</small></div>')+
 '<div id="kfReportsList">'+(khaledFinanceReports.length?khaledFinanceReports.map(r=>'<div class="metric deputy-field kf-report-row"><div class="kf-report-info"><strong class="kf-report-filename">'+esc(r.filename||kfText('Unnamed report','تقرير بدون اسم'))+'</strong><small>'+esc(new Date(r.created).toLocaleString(ar?'ar-SA':'en-GB',{timeZone:'Asia/Riyadh'}))+' · <b>'+kfReviewStatus(r.review_status)+'</b></small>'+(r.review_note?'<small class="kf-review-note-preview">'+kfText('Manager note available','توجد ملاحظة من المدير')+'</small>':'')+'</div><div class="kf-report-actions"><button type="button" class="light" data-kf-report="'+esc(r.id)+'">'+kfText('View PDF','عرض PDF')+'</button>'+(readOnly?'<button type="button" class="primary" data-kf-approve="'+esc(r.id)+'" '+(r.review_status==='Approved'?'disabled':'')+'>'+kfText('Approve report','اعتماد التقرير')+'</button><button type="button" class="light" data-kf-note="'+esc(r.id)+'">'+kfText('Add note','إضافة ملاحظة')+'</button>':(r.review_note?'<button type="button" class="light" data-kf-view-note="'+esc(r.id)+'">'+kfText('View note','عرض الملاحظة')+'</button>':'')+'<button type="button" class="light" data-kf-delete-report="'+esc(r.id)+'">'+kfText('Delete','إزالة')+'</button>')+'</div></div>').join(''):'<p>'+kfText('No financial reports uploaded yet.','لا توجد تقارير مالية مرفوعة حتى الآن.')+'</p>')+'</div></section>'+

 '<p class="board-updated">'+kfText('Last update:','آخر تحديث:')+' '+esc(khaledFinanceUpdated?new Date(khaledFinanceUpdated).toLocaleString(ar?'ar-SA':'en-GB',{timeZone:'Asia/Riyadh'}):kfText('No saved updates yet','لا توجد تحديثات محفوظة بعد'))+'</p></div>';
}
function queueKhaledFinanceSave(){
 const state=document.getElementById('khaledFinanceSaveState');if(state)state.textContent=kfText('Saving…','جارٍ الحفظ…');
 clearTimeout(khaledFinanceSaveTimer);khaledFinanceSaveTimer=setTimeout(saveKhaledFinanceBoard,500);
}
async function saveKhaledFinanceBoard(){
 if(me?.role!=='accountant'||!khaledFinanceData)return;
 if(khaledFinanceSaving){queueKhaledFinanceSave();return}
 khaledFinanceSaving=true;const state=document.getElementById('khaledFinanceSaveState');
 if(state)state.textContent=kfText('Saving…','جارٍ الحفظ…');
 try{
  const r=await api('khaled-finance-board','PUT',{revision:khaledFinanceRevision,content:khaledFinanceData});
  khaledFinanceRevision=Number(r.revision||khaledFinanceRevision+1);khaledFinanceUpdated=String(r.updated||'');
  if(state)state.textContent=kfText('Saved automatically','تم الحفظ تلقائيًا');
 }catch(e){
  if(state)state.textContent=e.status===409?kfText('Conflict — refresh before editing','تعارض — حدّث الصفحة قبل التعديل'):kfText('Save failed','فشل الحفظ');
  if(e.status===409)toast(kfText('Dashboard changed. Refresh before continuing.','تم تحديث اللوحة. حدّث الصفحة قبل المتابعة.'),'error');else fail(e);
 }finally{khaledFinanceSaving=false}
}
function bindKhaledFinanceBoard(){
 const root=document.getElementById('khaledFinanceBoard');if(!root)return;
 root.querySelectorAll('[data-kf-tab]').forEach(btn=>btn.addEventListener('click',()=>{
  khaledFinanceActiveTab=btn.dataset.kfTab;
  root.querySelectorAll('[data-kf-tab]').forEach(x=>{const active=x===btn;x.classList.toggle('active',active);x.setAttribute('aria-selected',String(active))});
  root.querySelectorAll('[data-kf-panel]').forEach(p=>p.hidden=p.dataset.kfPanel!==khaledFinanceActiveTab);
 }));
 const upload=document.getElementById('kfUploadReport');
 if(upload)upload.addEventListener('click',async()=>{
  const picker=document.getElementById('kfPdfUpload'),file=picker?.files?.[0];if(!file)return toast(kfText('Choose a PDF first.','اختر ملف PDF أولاً.'),'error');
  if(file.type!=='application/pdf'&&!file.name.toLowerCase().endsWith('.pdf'))return toast(kfText('Only PDF files are allowed.','مسموح بملفات PDF فقط.'),'error');
  if(file.size>5*1024*1024)return toast(kfText('PDF must be 5 MB or smaller.','حجم ملف PDF يجب ألا يتجاوز 5 ميجابايت.'),'error');
  upload.disabled=true;
  try{const data=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=reject;reader.readAsDataURL(file)});
   await api('khaled-finance-reports','POST',{filename:file.name,data});khaledFinanceReports=await api('khaled-finance-reports');render();toast(kfText('Financial report uploaded.','تم رفع التقرير المالي بنجاح.'));
  }catch(e){fail(e)}finally{upload.disabled=false}
 });
 root.querySelectorAll('[data-kf-approve]').forEach(btn=>btn.addEventListener('click',async()=>{
  btn.disabled=true;
  try{await api('khaled-finance-reports/'+encodeURIComponent(btn.dataset.kfApprove)+'/review','PUT',{status:'Approved'});khaledFinanceReports=await api('khaled-finance-reports');render();toast(kfText('Report approved.','تم اعتماد التقرير.'))}catch(e){btn.disabled=false;fail(e)}
 }));
 root.querySelectorAll('[data-kf-note]').forEach(btn=>btn.addEventListener('click',async()=>{
  const note=prompt(kfText('Enter a note for Khaled:','اكتب ملاحظتك لخالد:'));if(note===null)return;if(!note.trim())return toast(kfText('Please enter a note.','اكتب الملاحظة أولاً.'),'error');
  btn.disabled=true;
  try{await api('khaled-finance-reports/'+encodeURIComponent(btn.dataset.kfNote)+'/review','PUT',{status:'Needs changes',note:note.trim()});khaledFinanceReports=await api('khaled-finance-reports');render();toast(kfText('Note sent to Khaled.','تم إرسال الملاحظة لخالد.'))}catch(e){btn.disabled=false;fail(e)}
 }));
 root.querySelectorAll('[data-kf-view-note]').forEach(btn=>btn.addEventListener('click',()=>{
  const report=khaledFinanceReports.find(r=>r.id===btn.dataset.kfViewNote);if(report?.review_note)alert(report.review_note);
 }));
 root.querySelectorAll('[data-kf-delete-report]').forEach(btn=>btn.addEventListener('click',async()=>{
  const report=khaledFinanceReports.find(r=>r.id===btn.dataset.kfDeleteReport);
  if(!report)return;
  if(!confirm(kfText('Delete this report? This cannot be undone.','هل أنت متأكد من إزالة هذا التقرير؟ لا يمكن التراجع عن ذلك.')))return;
  btn.disabled=true;
  try{
   await api('khaled-finance-reports/'+encodeURIComponent(btn.dataset.kfDeleteReport),'DELETE');
   khaledFinanceReports=await api('khaled-finance-reports');
   render();
   toast(kfText('Report deleted.','تمت إزالة التقرير.'));
  }catch(e){btn.disabled=false;fail(e)}
 }));
 root.querySelectorAll('[data-kf-report]').forEach(btn=>btn.addEventListener('click',async()=>{
  try{const doc=await api('khaled-finance-reports/'+encodeURIComponent(btn.dataset.kfReport));const bytes=Uint8Array.from(atob(doc.data),c=>c.charCodeAt(0));const url=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));const a=document.createElement('a');a.href=url;a.target='_blank';a.rel='noopener';a.download=doc.filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),60000)}catch(e){fail(e)}
 }));
 if(me?.role!=='accountant')return;
 root.querySelectorAll('[data-kf-key]').forEach(el=>el.addEventListener('input',()=>{
  if(!khaledFinanceData)khaledFinanceData=emptyKhaledFinance();
  khaledFinanceData[el.dataset.kfKey]=el.value;queueKhaledFinanceSave();
 }));
}
window.bindKhaledFinanceBoard=bindKhaledFinanceBoard;
