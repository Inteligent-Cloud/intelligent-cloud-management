'use strict';
let reportRequests=[];
function reportRequestsView(){
 const people=directory.filter(u=>u.active&&u.role!=='ceo').sort((a,b)=>a.name.localeCompare(b.name));
 const options=people.map(u=>{const isSales=u.role==='sales_employee';const isMahmoud=u.name.trim()==='محمود عمران'||u.name.trim()==='Mahmoud Omran';const displayName=isSales?'موظف المبيعات':u.name;const unitLabel=(u.role==='accountant'?'Finance':(isSales||isMahmoud?'Hardware & Software':u.unit));return '<option value="'+esc(u.id)+'">'+esc(displayName)+' · '+esc(unitLabel)+'</option>'}).join('');
 const sent=reportRequests.length?'<div class="tablewrap"><table><thead><tr><th>Recipient</th><th>Message</th><th>Sent</th><th>Action</th></tr></thead><tbody>'+reportRequests.map(r=>'<tr><td><b>'+(r.broadcast?'All employees':esc(r.recipient_name||'Employee'))+'</b></td><td>'+esc(r.message)+'</td><td>'+esc(new Date(r.created).toLocaleString('en-GB',{timeZone:'Asia/Riyadh'}))+'</td><td><button class="danger small" type="button" data-delete-report-request="'+esc(r.id)+'">Delete</button></td></tr>').join('')+'</tbody></table></div>':empty('No report requests sent yet.');
 return '<div class="report-request-layout">'+
 panel('Send a report request to one employee','<form id="singleReportRequest" class="grid2"><label class="field">Employee<select name="recipient_id" required><option value="">Choose employee</option>'+options+'</select></label><label class="field wide">Message<textarea name="message" rows="4" maxlength="3000" required placeholder="Write what report or update you need..."></textarea></label><div class="wide"><button class="primary" type="submit">Send request</button></div></form>')+
 panel('Send a report request to everyone','<form id="allReportRequest" class="grid2"><label class="field wide">Message<textarea name="message" rows="4" maxlength="3000" required placeholder="Write the report request for all employees..."></textarea></label><div class="wide"><button class="primary" type="submit">Send request to everyone</button></div></form>')+
 panel('Previously sent requests',sent)+'</div>';
}
function reportInboxView(){
 const rows=reportRequests.length?reportRequests.map(r=>'<article class="panel report-request-card"><div class="panelhead"><h2>'+(r.broadcast?'Request sent to everyone':'Individual report request')+'</h2><span class="subtle">'+esc(new Date(r.created).toLocaleString('en-GB',{timeZone:'Asia/Riyadh'}))+'</span></div><p class="report-request-message">'+esc(r.message)+'</p><p class="subtle">From: <b>'+esc(r.sender_name||'Management')+'</b></p></article>').join(''):empty('No report requests yet.');
 return panel('Report requests',rows);
}
function bindReportRequestForms(){
 const single=document.getElementById('singleReportRequest');
 if(single)single.onsubmit=async e=>{
  e.preventDefault();const b=single.querySelector('button[type="submit"]'),data=Object.fromEntries(new FormData(single));b.disabled=true;
  try{await api('report-requests','POST',{recipient_id:data.recipient_id,message:data.message});await reload(false);render();toast('Report request sent successfully.')}
  catch(err){b.disabled=false;fail(err)}
 };
 document.querySelectorAll('[data-delete-report-request]').forEach(button=>button.onclick=async()=>{
  const id=button.dataset.deleteReportRequest;
  if(!confirm('Are you sure you want to delete this sent report request?'))return;
  button.disabled=true;
  try{await api('report-requests/'+encodeURIComponent(id),'DELETE');await reload(false);render();toast('Report request deleted.')}
  catch(err){button.disabled=false;fail(err)}
 });
 const all=document.getElementById('allReportRequest');
 if(all)all.onsubmit=async e=>{
  e.preventDefault();const b=all.querySelector('button[type="submit"]'),data=Object.fromEntries(new FormData(all));if(!confirm('Send this report request to every active employee?'))return;b.disabled=true;
  try{const result=await api('report-requests','POST',{broadcast:true,message:data.message});await reload(false);render();toast('Request sent to '+result.recipients+' employees.')}
  catch(err){b.disabled=false;fail(err)}
 };
}
