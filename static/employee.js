/* Employee home: task panels are removed; daily updates live in Daily reports. */
function employeeDashboard(){
 return meetingPanel()+'<section class="panel section"><div class="panelhead"><h2>Daily report</h2><span class="subtle">Your daily work update</span></div><p class="hint">Record your activity, results, blockers and next steps for your manager.</p><button class="primary" data-page="daily">Open daily report</button></section>';
}
