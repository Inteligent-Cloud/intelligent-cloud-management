/* Live Cloud Operations dashboard. Manager edits autosave; CEO sees a read-only live copy. */
let cloudManagerBoardData=null,cloudManagerBoardRevision=0,cloudManagerBoardUpdated='',cloudBoardSaveTimer=null,cloudBoardSaving=false;
const emptyCloudBoard=()=>({month:today().slice(0,7),leads_count:'',technical_meetings_count:'',assessments_count:'',implementations_count:'',managed_contracts_count:'',mrr:'',cloud_revenue:'',cloud_cost:'',sla_compliance:'',sla_issues_count:'',leads:[],technical_meetings:[],assessments:[],implementations:[],managed_contracts:[],sla_issues:[]});
async function fetchCloudManagerBoard(){
 if(!['cloud_manager','ceo'].includes(me?.role))return false;
 const r=await api('cloud-manager-board');
 const changed=cloudManagerBoardRevision!==Number(r.revision||0)||cloudManagerBoardUpdated!==String(r.updated||'');
 cloudManagerBoardData={...emptyCloudBoard(),...(r.content||{})};
 cloudManagerBoardRevision=Number(r.revision||0);cloudManagerBoardUpdated=String(r.updated||'');
 return changed;
}
const cloudBoardMoney=v=>v===''||v===null||v===undefined?'—':money(Number(v)||0);
function cloudBoardInput(list,index,key,value,type='text',placeholder=''){
 const attrs=list?'data-cloud-list="'+list+'" data-index="'+index+'" data-key="'+key+'"':'data-cloud-scalar="'+key+'"';
 return '<input '+attrs+' type="'+type+'" value="'+esc(String(value??''))+'" placeholder="'+esc(placeholder)+'" '+(type==='number'?'min="0" step="any"':'')+'>';
}
function cloudBoardRows(title,key,columns,addLabel,readOnly=false){
 const rows=cloudManagerBoardData?.[key]||[];
 const head='<thead><tr>'+columns.map(c=>'<th>'+esc(c.label)+'</th>').join('')+(readOnly?'':'<th></th>')+'</tr></thead>';
 const body=rows.length?rows.map((row,i)=>'<tr>'+columns.map(c=>'<td data-label="'+esc(c.label)+'">'+(readOnly?esc(String(row[c.key]??'')||'—'):cloudBoardInput(key,i,c.key,row[c.key],c.type||'text',c.placeholder||''))+'</td>').join('')+(readOnly?'':'<td><button type="button" class="link danger-text" data-cloud-remove="'+key+'" data-index="'+i+'">Remove</button></td>')+'</tr>').join(''):'<tr><td colspan="'+(columns.length+(readOnly?0:1))+'"><span class="muted">No entries yet.</span></td></tr>';
 return '<section class="panel board-section"><div class="panelhead"><h2>'+esc(title)+'</h2>'+(readOnly?'':'<button type="button" class="light small" data-cloud-add="'+key+'">＋ '+esc(addLabel)+'</button>')+'</div><div class="tablewrap"><table class="board-table"><thead>'+head.slice(7,-8)+'</thead><tbody>'+body+'</tbody></table></div></section>';
}
function cloudManagerBoardView(){
 const d=cloudManagerBoardData||(cloudManagerBoardData=emptyCloudBoard()),readOnly=me?.role==='ceo';
 const revenue=Number(d.cloud_revenue)||0,cost=Number(d.cloud_cost)||0,profit=revenue-cost;
 const kpi=(label,key,placeholder,type='number')=>'<div class="metric"><span>'+label+'</span>'+(readOnly?'<strong>'+esc(String(d[key]??'')||'—')+'</strong>':cloudBoardInput(null,0,key,d[key],type,placeholder))+'</div>';
 return '<div id="cloudManagerBoard" class="sales-board cloud-manager-workspace" data-readonly="'+readOnly+'">'+
 '<div class="board-toolbar"><div><span class="cloud-board-eyebrow">INTELLIGENT CLOUD · OPERATIONS</span><b>Cloud &amp; DevOps Command Center</b><small>Monitor delivery, customer opportunities, managed services and SLA health in one live workspace.</small></div><div class="board-save-state" id="cloudBoardSaveState" role="status">'+(readOnly?'Live management view':'Auto-save enabled')+'</div><span class="cloud-board-orbit" aria-hidden="true"></span></div>'+
 '<section class="panel board-section"><div class="panelhead"><h2>Cloud department overview</h2><label class="board-month">Reporting month '+(readOnly?'<b>'+esc(d.month||'—')+'</b>':cloudBoardInput(null,0,'month',d.month||today().slice(0,7),'month'))+'</label></div>'+
 '<div class="grid board-kpis">'+kpi('Potential customers / leads','leads_count','Number of leads')+kpi('Technical meetings','technical_meetings_count','Number of meetings')+kpi('Assessment projects','assessments_count','Number of assessments')+kpi('Ongoing implementation projects','implementations_count','Number of projects')+kpi('Managed services contracts','managed_contracts_count','Active contracts')+kpi('Monthly recurring revenue · MRR (SAR)','mrr','Monthly recurring revenue')+'</div></section>'+
 '<section class="panel board-section"><div class="panelhead"><h2>Cloud department profitability</h2></div><div class="grid board-kpis">'+kpi('Cloud revenue (SAR)','cloud_revenue','Revenue')+kpi('Cloud costs (SAR)','cloud_cost','Costs')+'<div class="metric"><span>Net cloud profit (SAR)</span><strong>'+cloudBoardMoney(profit)+'</strong><small>Calculated from revenue minus costs</small></div></div></section>'+
 '<section class="panel board-section"><div class="panelhead"><h2>SLA performance</h2></div><div class="grid board-kpis">'+kpi('SLA compliance (%)','sla_compliance','Compliance percentage')+kpi('Open technical issues','sla_issues_count','Number of open issues')+'</div></section>'+
 cloudBoardRows('Potential customers / leads','leads',[{key:'customer',label:'Customer',placeholder:'Customer name'},{key:'service',label:'Required cloud service',placeholder:'AWS / Azure / Migration / DevOps'},{key:'stage',label:'Lead stage',placeholder:'New / Qualified / Proposal'},{key:'value',label:'Expected value (SAR)',type:'number'},{key:'next_action',label:'Next action',placeholder:'Next step'}],'Add lead',readOnly)+
 cloudBoardRows('Technical meetings','technical_meetings',[{key:'customer',label:'Customer',placeholder:'Customer name'},{key:'meeting_date',label:'Meeting date',type:'date'},{key:'subject',label:'Technical subject',placeholder:'Meeting topic'},{key:'outcome',label:'Outcome / next step',placeholder:'Summary'}],'Add meeting',readOnly)+
 cloudBoardRows('Assessment projects','assessments',[{key:'customer',label:'Customer',placeholder:'Customer name'},{key:'scope',label:'Assessment scope',placeholder:'Cloud assessment scope'},{key:'status',label:'Status',placeholder:'Planned / In progress / Completed'},{key:'due_date',label:'Target completion',type:'date'},{key:'notes',label:'Notes',placeholder:'Findings / next step'}],'Add assessment',readOnly)+
 cloudBoardRows('Ongoing implementation projects','implementations',[{key:'customer',label:'Customer',placeholder:'Customer name'},{key:'project',label:'Project',placeholder:'Implementation project'},{key:'progress',label:'Progress (%)',type:'number'},{key:'status',label:'Status',placeholder:'In progress / Blocked / Completed'},{key:'due_date',label:'Target delivery',type:'date'}],'Add project',readOnly)+
 cloudBoardRows('Managed services contracts','managed_contracts',[{key:'customer',label:'Customer',placeholder:'Customer name'},{key:'contract',label:'Contract / service',placeholder:'Contract reference'},{key:'mrr',label:'Monthly recurring revenue (SAR)',type:'number'},{key:'start_date',label:'Start date',type:'date'},{key:'end_date',label:'Renewal / end date',type:'date'},{key:'status',label:'Status',placeholder:'Active / Renewal / At risk'}],'Add contract',readOnly)+
 cloudBoardRows('SLA technical issues & compliance','sla_issues',[{key:'customer',label:'Customer',placeholder:'Customer name'},{key:'issue',label:'Technical issue',placeholder:'Issue summary'},{key:'priority',label:'Priority',placeholder:'Critical / High / Medium / Low'},{key:'opened_at',label:'Opened date',type:'date'},{key:'sla_due',label:'SLA due date',type:'date'},{key:'status',label:'Status',placeholder:'Open / In progress / Resolved'},{key:'compliance',label:'SLA compliance',placeholder:'Within SLA / Breached'}],'Add technical issue',readOnly)+
 '<p class="board-updated">Last update: '+esc(cloudManagerBoardUpdated?new Date(cloudManagerBoardUpdated).toLocaleString('en-GB',{timeZone:'Asia/Riyadh'}):'No saved updates yet')+'</p></div>';
}
function cloudManagerBoardSummary(){
 if(!cloudManagerBoardData)return panel('Cloud Operations live dashboard',empty('Cloud Operations data will appear here when the Cloud Manager starts entering updates.'),'','section');
 return '<div class="section">'+panel('Cloud Operations live dashboard',cloudManagerBoardView(),'','cloud-board-ceo')+'</div>';
}
function updateCloudBoardFromControl(el){
 if(!cloudManagerBoardData)cloudManagerBoardData=emptyCloudBoard();
 if(el.dataset.cloudScalar!==undefined)cloudManagerBoardData[el.dataset.cloudScalar]=el.value;
 else if(el.dataset.cloudList!==undefined){const rows=cloudManagerBoardData[el.dataset.cloudList]||[],i=Number(el.dataset.index),key=el.dataset.key;if(rows[i])rows[i][key]=el.value;}
}
function queueCloudBoardSave(){
 const state=document.getElementById('cloudBoardSaveState');if(state)state.textContent='Saving…';
 clearTimeout(cloudBoardSaveTimer);cloudBoardSaveTimer=setTimeout(saveCloudManagerBoard,450);
}
async function saveCloudManagerBoard(){
 if(me?.role!=='cloud_manager'||!cloudManagerBoardData)return;
 if(cloudBoardSaving){queueCloudBoardSave();return}
 cloudBoardSaving=true;const state=document.getElementById('cloudBoardSaveState');if(state)state.textContent='Saving…';
 try{const r=await api('cloud-manager-board','PUT',{revision:cloudManagerBoardRevision,content:cloudManagerBoardData});cloudManagerBoardRevision=Number(r.revision||cloudManagerBoardRevision+1);cloudManagerBoardUpdated=String(r.updated||'');if(state)state.textContent='Saved automatically · '+(cloudManagerBoardUpdated?new Date(cloudManagerBoardUpdated).toLocaleTimeString('en-GB',{timeZone:'Asia/Riyadh'}):'just now');}
 catch(e){if(state)state.textContent=e.status===409?'Conflict — refresh before editing':'Save failed — retry after checking connection';if(e.status===409)toast('The dashboard changed elsewhere. Refresh before continuing.','error');else fail(e);}
 finally{cloudBoardSaving=false}
}
function bindCloudManagerBoard(){
 const root=document.getElementById('cloudManagerBoard');if(!root||me?.role!=='cloud_manager')return;
 root.querySelectorAll('[data-cloud-scalar],[data-cloud-list]').forEach(el=>el.addEventListener('change',()=>{updateCloudBoardFromControl(el);queueCloudBoardSave()}));
 root.querySelectorAll('[data-cloud-add]').forEach(btn=>btn.addEventListener('click',()=>{
  const defaults={leads:{customer:'',service:'',stage:'',value:'',next_action:''},technical_meetings:{customer:'',meeting_date:'',subject:'',outcome:''},assessments:{customer:'',scope:'',status:'Planned',due_date:'',notes:''},implementations:{customer:'',project:'',progress:'',status:'In progress',due_date:''},managed_contracts:{customer:'',contract:'',mrr:'',start_date:'',end_date:'',status:'Active'},sla_issues:{customer:'',issue:'',priority:'Medium',opened_at:today(),sla_due:'',status:'Open',compliance:'Within SLA'}};
  const key=btn.dataset.cloudAdd;cloudManagerBoardData[key].push(defaults[key]);render();queueCloudBoardSave();
 }));
 root.querySelectorAll('[data-cloud-remove]').forEach(btn=>btn.addEventListener('click',()=>{const key=btn.dataset.cloudRemove,index=Number(btn.dataset.index);cloudManagerBoardData[key].splice(index,1);render();queueCloudBoardSave()}));
}

// Explicitly expose the binder for the main application script.
window.bindCloudManagerBoard=bindCloudManagerBoard;
