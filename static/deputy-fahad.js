/* Deputy GM Fahad live dashboard. Deputy edits autosave; CEO sees a read-only live copy. */
let deputyFahadBoardData=null,deputyFahadBoardRevision=0,deputyFahadBoardUpdated='',deputyFahadSaveTimer=null,deputyFahadSaving=false,deputyFahadActiveTab='daily';
const emptyDeputyFahadBoard=()=>({cash_available:'',facilities_used:'',facilities_remaining:'',expected_collections_7d:'',required_payments_7d:'',net_liquidity_30d:'',overdue_customers:'',employee_leave_absence:'',delayed_management_decisions:'',pending_purchase_requests:'',pending_payment_requests:'',hardware_software_profitability:'',cloud_profitability:'',cloud_remaining_capital:''});
async function fetchDeputyFahadBoard(){
 if(!['deputy','ceo'].includes(me?.role))return false;
 const r=await api('deputy-fahad-board');
 const changed=deputyFahadBoardRevision!==Number(r.revision||0)||deputyFahadBoardUpdated!==String(r.updated||'');
 deputyFahadBoardData={...emptyDeputyFahadBoard(),...(r.content||{})};
 deputyFahadBoardRevision=Number(r.revision||0);deputyFahadBoardUpdated=String(r.updated||'');
 return changed;
}
function deputyFahadField(label,key,readOnly=false,type='number'){
 const d=deputyFahadBoardData||(deputyFahadBoardData=emptyDeputyFahadBoard()),value=String(d[key]??'');
 const shown=readOnly?'<strong class="deputy-value">'+(esc(value)||'—')+(type==='number'&&value?' SAR':'')+'</strong>':type==='textarea'?'<textarea data-fahad-key="'+key+'" rows="3" maxlength="5000">'+esc(value)+'</textarea>':'<input data-fahad-key="'+key+'" type="number" min="'+(['net_liquidity_30d','hardware_software_profitability','cloud_profitability'].includes(key)?'-1000000000000':'0')+'" step="any" value="'+esc(value)+'" placeholder="0.00">';
 return '<div class="metric deputy-field"><span>'+label+'</span>'+shown+'</div>';
}
function deputyFahadSection(title,fields,tab){return '<section class="panel board-section deputy-tab-panel" data-fahad-panel="'+tab+'" '+(deputyFahadActiveTab===tab?'':'hidden')+'><div class="panelhead"><h2>'+title+'</h2></div><div class="grid board-kpis">'+fields+'</div></section>'}
function deputyFahadBoardView(){
 deputyFahadBoardData=deputyFahadBoardData||(deputyFahadBoardData=emptyDeputyFahadBoard());
 const readOnly=me?.role==='ceo';
 return '<div id="deputyFahadBoard" class="sales-board" data-readonly="'+readOnly+'">'+
 '<div class="board-toolbar"><div><b>Fahad · Deputy GM Live Dashboard</b><small>All updates are saved automatically and shared live with Abu Fahad.</small></div><div class="board-save-state" id="deputyFahadSaveState" role="status">'+(readOnly?'Live management view':'Auto-save enabled')+'</div></div>'+
 '<div class="tabs deputy-board-tabs" role="tablist"><button type="button" data-fahad-tab="daily" class="'+(deputyFahadActiveTab==='daily'?'active':'')+'" aria-selected="'+(deputyFahadActiveTab==='daily')+'">Daily</button><button type="button" data-fahad-tab="immediate" class="'+(deputyFahadActiveTab==='immediate'?'active':'')+'" aria-selected="'+(deputyFahadActiveTab==='immediate')+'">Immediate</button><button type="button" data-fahad-tab="weekly" class="'+(deputyFahadActiveTab==='weekly'?'active':'')+'" aria-selected="'+(deputyFahadActiveTab==='weekly')+'">Weekly</button></div>'+
 deputyFahadSection('Daily',deputyFahadField('Available bank balance','cash_available',readOnly)+deputyFahadField('Bank facilities used','facilities_used',readOnly)+deputyFahadField('Bank facilities remaining','facilities_remaining',readOnly)+deputyFahadField('Expected collections within 7 days','expected_collections_7d',readOnly)+deputyFahadField('Required payments within 7 days','required_payments_7d',readOnly)+deputyFahadField('Expected net liquidity within 30 days','net_liquidity_30d',readOnly)+deputyFahadField('Overdue customers','overdue_customers',readOnly,'textarea')+deputyFahadField('Employee leave & absences','employee_leave_absence',readOnly,'textarea')+deputyFahadField('Delayed management decisions','delayed_management_decisions',readOnly,'textarea'),'daily')+
 deputyFahadSection('Immediate',deputyFahadField('Pending purchase requests','pending_purchase_requests',readOnly,'textarea')+deputyFahadField('Pending payment requests','pending_payment_requests',readOnly,'textarea'),'immediate')+
 deputyFahadSection('Weekly',deputyFahadField('Hardware & Software profitability','hardware_software_profitability',readOnly)+deputyFahadField('Cloud Services profitability','cloud_profitability',readOnly)+deputyFahadField('Remaining Cloud capital','cloud_remaining_capital',readOnly),'weekly')+
 '<p class="board-updated">Last update: '+esc(deputyFahadBoardUpdated?new Date(deputyFahadBoardUpdated).toLocaleString('en-GB',{timeZone:'Asia/Riyadh'}):'No saved updates yet')+'</p></div>';
}
function updateDeputyFahadBoardFromControl(el){if(!deputyFahadBoardData)deputyFahadBoardData=emptyDeputyFahadBoard();deputyFahadBoardData[el.dataset.fahadKey]=el.value}
function queueDeputyFahadBoardSave(){const state=document.getElementById('deputyFahadSaveState');if(state)state.textContent='Saving…';clearTimeout(deputyFahadSaveTimer);deputyFahadSaveTimer=setTimeout(saveDeputyFahadBoard,450)}
async function saveDeputyFahadBoard(){
 if(me?.role!=='deputy'||!deputyFahadBoardData)return;
 if(deputyFahadSaving){queueDeputyFahadBoardSave();return}
 deputyFahadSaving=true;const state=document.getElementById('deputyFahadSaveState');if(state)state.textContent='Saving…';
 try{const r=await api('deputy-fahad-board','PUT',{revision:deputyFahadBoardRevision,content:deputyFahadBoardData});deputyFahadBoardRevision=Number(r.revision||deputyFahadBoardRevision+1);deputyFahadBoardUpdated=String(r.updated||'');if(state)state.textContent='Saved automatically'}
 catch(e){if(state)state.textContent=e.status===409?'Conflict — refresh before editing':'Save failed';if(e.status===409)toast('Dashboard changed. Refresh before continuing.','error');else fail(e)}
 finally{deputyFahadSaving=false}
}
function bindDeputyFahadBoard(){
 const root=document.getElementById('deputyFahadBoard');if(!root)return;
 root.querySelectorAll('[data-fahad-tab]').forEach(btn=>btn.addEventListener('click',()=>{deputyFahadActiveTab=btn.dataset.fahadTab;root.querySelectorAll('[data-fahad-tab]').forEach(x=>{const active=x===btn;x.classList.toggle('active',active);x.setAttribute('aria-selected',String(active))});root.querySelectorAll('[data-fahad-panel]').forEach(panel=>panel.hidden=panel.dataset.fahadPanel!==deputyFahadActiveTab)}));
 if(me?.role!=='deputy')return;
 root.querySelectorAll('[data-fahad-key]').forEach(el=>el.addEventListener('change',()=>{updateDeputyFahadBoardFromControl(el);queueDeputyFahadBoardSave()}));
}
window.bindDeputyFahadBoard=bindDeputyFahadBoard;
