/* Live sales manager dashboard. Manager edits autosave; CEO sees a read-only live copy. */
let salesManagerBoardData=null,salesManagerBoardRevision=0,salesManagerBoardUpdated='',salesBoardSaveTimer=null,salesBoardSaving=false;
const emptySalesBoard=()=>({month:today().slice(0,7),target:'',achieved:'',opportunities_count:'',opportunities_value:'',expected_profit:'',reps:[],closing_deals:[],admin_offers:[],support_requests:[]});
const boardText=v=>String(v??'');
async function fetchSalesManagerBoard(){
 if(!['sales_manager','ceo'].includes(me?.role))return false;
 const r=await api('sales-manager-board');
 const changed=salesManagerBoardRevision!==Number(r.revision||0)||salesManagerBoardUpdated!==String(r.updated||'');
 salesManagerBoardData={...emptySalesBoard(),...(r.content||{})};
 salesManagerBoardRevision=Number(r.revision||0);salesManagerBoardUpdated=String(r.updated||'');
 return changed;
}
const boardMoney=v=>v===''||v===null||v===undefined?'—':money(Number(v)||0);
function boardCellInput(list,index,key,value,type='text',placeholder=''){
 const attrs=list?'data-board-list="'+list+'" data-index="'+index+'" data-key="'+key+'"':'data-board-scalar="'+key+'"';
 return '<input '+attrs+' type="'+type+'" value="'+esc(boardText(value))+'" placeholder="'+esc(placeholder)+'" '+(type==='number'?'min="0" step="any"':'')+'>';
}
function boardRows(title,key,columns,addLabel,readOnly=false){
 const rows=salesManagerBoardData?.[key]||[];
 const head='<thead><tr>'+columns.map(c=>'<th>'+esc(c.label)+'</th>').join('')+(readOnly?'':'<th> </th>')+'</tr></thead>';
 const body=rows.length?rows.map((row,i)=>'<tr>'+columns.map(c=>'<td data-label="'+esc(c.label)+'">'+(readOnly?esc(boardText(row[c.key])||'—'):boardCellInput(key,i,c.key,row[c.key],c.type||'text',c.placeholder||''))+'</td>').join('')+(readOnly?'':'<td><button type="button" class="link danger-text" data-board-remove="'+key+'" data-index="'+i+'">Remove</button></td>')+'</tr>').join(''):'<tr><td colspan="'+(columns.length+(readOnly?0:1))+'"><span class="muted">No entries yet.</span></td></tr>';
 return '<section class="panel board-section"><div class="panelhead"><h2>'+esc(title)+'</h2>'+(readOnly?'':'<button type="button" class="light small" data-board-add="'+key+'">＋ '+esc(addLabel)+'</button>')+'</div><div class="tablewrap"><table class="board-table">'+head+'<tbody>'+body+'</tbody></table></div></section>';
}
function salesManagerBoardView(){
 const d=salesManagerBoardData||(salesManagerBoardData=emptySalesBoard());
 const target=Number(d.target)||0,achieved=Number(d.achieved)||0,rate=target?Math.min(100,Math.round(achieved/target*100)):0;
 const readOnly=me?.role==='ceo';
 return '<div id="salesManagerBoard" class="sales-board" data-readonly="'+readOnly+'">'+
 '<div class="board-toolbar"><div><small class="board-eyebrow">INTELLIGENT TECHNOLOGY CO · SALES WORKSPACE</small><b>Sales performance · Hardware & Software</b><small>Changes are saved automatically and shared with Abu Fahad.</small></div><div class="board-save-state" id="salesBoardSaveState" role="status">'+(readOnly?'Live management view':'Auto-save enabled')+'</div></div>'+
 '<section class="panel board-section"><div class="panelhead"><h2>Sales results</h2><label class="board-month">Reporting month '+(readOnly?'<b>'+esc(d.month||'—')+'</b>':boardCellInput(null,0,'month',d.month||today().slice(0,7),'month'))+'</label></div>'+
 '<div class="grid board-kpis">'+
 '<div class="metric"><span>Achieved sales (SAR)</span>'+(readOnly?'<strong>'+boardMoney(d.achieved)+'</strong>':boardCellInput(null,0,'achieved',d.achieved,'number','Actual sales'))+'<small>Target: '+boardMoney(d.target)+'</small></div>'+
 '<div class="metric"><span>Sales target (SAR)</span>'+(readOnly?'<strong>'+boardMoney(d.target)+'</strong>':boardCellInput(null,0,'target',d.target,'number','Monthly target'))+'<small>Achievement: '+rate+'%</small></div>'+
 '<div class="metric"><span>Total sales opportunities</span>'+(readOnly?'<strong>'+esc(d.opportunities_count||'0')+'</strong>':boardCellInput(null,0,'opportunities_count',d.opportunities_count,'number','Number of opportunities'))+'<small>Pipeline value: '+boardMoney(d.opportunities_value)+' SAR</small>'+(readOnly?'':'<div class="board-secondary-field">Pipeline value (SAR) '+boardCellInput(null,0,'opportunities_value',d.opportunities_value,'number','Total value')+'</div>')+'</div>'+
 '<div class="metric"><span>Expected profit (SAR)</span>'+(readOnly?'<strong>'+boardMoney(d.expected_profit)+'</strong>':boardCellInput(null,0,'expected_profit',d.expected_profit,'number','Expected profit'))+'<small>Updated live</small></div>'+
 '</div><div class="board-progress"><div><span>Target achievement</span><b>'+rate+'%</b></div><div class="board-progress-track"><progress max="100" value="'+rate+'" aria-label="Target achievement"></progress></div></div></section>'+
 boardRows('Sales representatives performance','reps',[{key:'name',label:'Sales representative',placeholder:'Employee name'},{key:'target',label:'Target (SAR)',type:'number'},{key:'achieved',label:'Achieved (SAR)',type:'number'}],'Add representative',readOnly)+
 boardRows('Deals expected to close','closing_deals',[{key:'customer',label:'Customer',placeholder:'Customer name'},{key:'deal',label:'Deal / opportunity',placeholder:'Deal name'},{key:'amount',label:'Expected value (SAR)',type:'number'},{key:'expected_close',label:'Expected closing date',type:'date'}],'Add deal',readOnly)+
 boardRows('Offers requiring management intervention','admin_offers',[{key:'customer',label:'Customer',placeholder:'Customer name'},{key:'offer_ref',label:'Offer reference',placeholder:'Quotation / offer no.'},{key:'amount',label:'Offer value (SAR)',type:'number'},{key:'reason',label:'Issue',placeholder:'What is blocking it?'},{key:'needed_decision',label:'Required management action',placeholder:'Decision needed'}],'Add offer',readOnly)+
 boardRows('Technical support & pricing requests','support_requests',[{key:'customer',label:'Customer',placeholder:'Customer name'},{key:'request_type',label:'Request type',placeholder:'Technical support / Pricing'},{key:'priority',label:'Priority',placeholder:'High / Medium / Low'},{key:'details',label:'Details',placeholder:'Request details'},{key:'status',label:'Status',placeholder:'New / In progress / Closed'}],'Add request',readOnly)+
 '<p class="board-updated">Last update: '+esc(salesManagerBoardUpdated?new Date(salesManagerBoardUpdated).toLocaleString('en-GB',{timeZone:'Asia/Riyadh'}):'No saved updates yet')+'</p></div>';
}
function salesManagerBoardSummary(){
 if(!salesManagerBoardData)return panel('Sales manager live dashboard',empty('Sales manager data will appear here when Mahmoud starts entering updates.'),'','section');
 return '<div class="section">'+panel('Sales manager live dashboard',salesManagerBoardView(),'','sales-board-ceo')+'</div>';
}
function updateSalesBoardFromControl(el){
 if(!salesManagerBoardData)salesManagerBoardData=emptySalesBoard();
 if(el.dataset.boardScalar!==undefined)salesManagerBoardData[el.dataset.boardScalar]=el.value;
 else if(el.dataset.boardList!==undefined){
  const rows=salesManagerBoardData[el.dataset.boardList]||[],i=Number(el.dataset.index),key=el.dataset.key;
  if(rows[i])rows[i][key]=el.value;
 }
}
function queueSalesBoardSave(){
 const state=document.getElementById('salesBoardSaveState');
 if(state)state.textContent='Saving…';
 clearTimeout(salesBoardSaveTimer);
 salesBoardSaveTimer=setTimeout(saveSalesManagerBoard,450);
}
async function saveSalesManagerBoard(){
 if(me?.role!=='sales_manager'||!salesManagerBoardData)return;
 if(salesBoardSaving){queueSalesBoardSave();return}
 salesBoardSaving=true;
 const state=document.getElementById('salesBoardSaveState');if(state)state.textContent='Saving…';
 try{
  const r=await api('sales-manager-board','PUT',{revision:salesManagerBoardRevision,content:salesManagerBoardData});
  salesManagerBoardRevision=Number(r.revision||salesManagerBoardRevision+1);salesManagerBoardUpdated=String(r.updated||'');
  if(state)state.textContent='Saved automatically · '+(salesManagerBoardUpdated?new Date(salesManagerBoardUpdated).toLocaleTimeString('en-GB',{timeZone:'Asia/Riyadh'}):'just now');
 }catch(e){
  if(state)state.textContent=e.status===409?'Conflict — refresh before editing':'Save failed — retry after checking connection';
  if(e.status===409)toast('The dashboard changed elsewhere. Refresh before continuing.','error');else fail(e);
 }finally{salesBoardSaving=false}
}
function bindSalesManagerBoard(){
 const root=document.getElementById('salesManagerBoard');
 if(!root||me?.role!=='sales_manager')return;
 root.querySelectorAll('[data-board-scalar],[data-board-list]').forEach(el=>el.addEventListener('change',()=>{updateSalesBoardFromControl(el);queueSalesBoardSave()}));
 root.querySelectorAll('[data-board-add]').forEach(btn=>btn.addEventListener('click',()=>{
  const defaults={reps:{name:'',target:'',achieved:''},closing_deals:{customer:'',deal:'',amount:'',expected_close:''},admin_offers:{customer:'',offer_ref:'',amount:'',reason:'',needed_decision:''},support_requests:{customer:'',request_type:'',priority:'',details:'',status:'New'}};
  const key=btn.dataset.boardAdd;salesManagerBoardData[key].push(defaults[key]);render();queueSalesBoardSave();
 }));
 root.querySelectorAll('[data-board-remove]').forEach(btn=>btn.addEventListener('click',()=>{
  const key=btn.dataset.boardRemove,index=Number(btn.dataset.index);salesManagerBoardData[key].splice(index,1);render();queueSalesBoardSave();
 }));
}

// Explicitly expose the binder for the main application script.
window.bindSalesManagerBoard=bindSalesManagerBoard;
