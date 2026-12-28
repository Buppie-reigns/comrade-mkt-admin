// Shared light/dark/system theme preference. Stored locally on this device.
(function initComradeTheme(){
  const key='comrade-mkt-theme';
  const valid=['light','dark','system'];
  let preference=localStorage.getItem(key);
  if(!valid.includes(preference))preference='system';
  const media=window.matchMedia('(prefers-color-scheme: dark)');
  function apply(){
    const resolved=preference==='system'?(media.matches?'dark':'light'):preference;
    document.documentElement.dataset.theme=resolved;
    document.body.dataset.theme=resolved;
    const button=document.getElementById('themeToggle');
    if(button){
      const icon=button.querySelector('.theme-toggle-icon');
      const label=button.querySelector('.theme-toggle-label');
      if(icon)icon.textContent=preference==='system'?'◐':preference==='dark'?'☀':'☾';
      if(label)label.textContent=preference==='system'?'System':preference==='dark'?'Dark':'Light';
      button.setAttribute('aria-label','Colour theme: '+preference+'. Activate to change theme.');
      button.title='Colour theme: '+preference+' (click to change)';
    }
  }
  document.addEventListener('DOMContentLoaded',()=>{
    apply();
    const button=document.getElementById('themeToggle');
    if(button)button.addEventListener('click',()=>{
      preference=preference==='system'?'light':preference==='light'?'dark':'system';
      localStorage.setItem(key,preference);apply();
    });
  });
  media.addEventListener?.('change',()=>{if(preference==='system')apply();});
  apply();
})();

// COMRADE MKT CEO portal. Admin membership is verified through public.admin_users.
const SUPABASE_URL='https://kmkfexumqgutclcsqlja.supabase.co';
const SUPABASE_PUBLISHABLE_KEY='sb_publishable_9-v-BWV98TFsUxXT7zSVPg_NoxTGTjL';
const {createClient}=window.supabase;
const db=createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY);
const loginPanel=document.getElementById('loginPanel'),dashboard=document.getElementById('dashboard'),loginForm=document.getElementById('loginForm'),loginMessage=document.getElementById('loginMessage'),logoutButton=document.getElementById('logoutButton'),listingMessage=document.getElementById('listingMessage'),listingRows=document.getElementById('listingRows');
const money=v=>'KES '+Number(v||0).toLocaleString('en-KE');
// Personal admin desk: hiding a case here never deletes the marketplace record.
async function getDeskArchives(type){
 const {data:{user}}=await db.auth.getUser();if(!user)return new Set();
 const {data,error}=await db.from('admin_desk_archives').select('item_id').eq('admin_id',user.id).eq('item_type',type);
 if(error)throw error;return new Set((data||[]).map(x=>String(x.item_id)));
}
async function clearFromDesk(type,id){
 const {data:{user}}=await db.auth.getUser();if(!user)throw new Error('Admin session expired. Please sign in again.');
 const {error}=await db.from('admin_desk_archives').upsert({admin_id:user.id,item_type:type,item_id:id},{onConflict:'admin_id,item_type,item_id',ignoreDuplicates:true});
 if(error)throw error;
 await logAdminAction('desk_item_cleared',type,id,'Cleared '+type.replace(/_/g,' ')+' from this admin desk');
}
async function clearCompletedFromDesk(type,ids){
 if(!ids.length){alert('There are no completed items to clear.');return;}
 if(!confirm('Clear '+ids.length+' completed item(s) from your admin desk? The original records and audit history will be kept.'))return;
 try{for(const id of ids)await clearFromDesk(type,id);if(type==='profile_report')await loadProfileReports();else await loadSuspensionAppeals();}
 catch(e){alert('Could not clear items: '+e.message);}
}

function showLogin(message='',isError=false){dashboard.classList.add('hidden');loginPanel.classList.remove('hidden');logoutButton.classList.add('hidden');loginMessage.textContent=message;loginMessage.className='message'+(message?(isError?' error':' success'):'');}
function showDashboard(user){loginPanel.classList.add('hidden');dashboard.classList.remove('hidden');logoutButton.classList.remove('hidden');document.getElementById('welcomeText').textContent='Signed in as '+(user.email||'CEO administrator')+'.';}
async function verifyAdmin(user){const {data,error}=await db.from('admin_users').select('id').eq('id',user.id).maybeSingle();if(error)throw new Error('Could not verify administrator access: '+error.message);if(!data)throw new Error('This account is not registered as a COMRADE MKT administrator.');}
function escapeHtml(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function metric(id,v){document.getElementById(id).textContent=v==null?'—':Number(v).toLocaleString('en-KE');}
async function moderateListing(id,currentStatus,title){
 const nextStatus=currentStatus==='removed'?'active':'removed';
 const action=nextStatus==='removed'?'remove':'restore';
 if(!window.confirm('Are you sure you want to '+action+' "'+title+'"?'+(nextStatus==='removed'?' It will be hidden from students.':' It will become visible to students again.')))return;
 const result=await db.from('products').update({status:nextStatus}).eq('id',id).select('id').maybeSingle();
 if(result.error){listingMessage.textContent='Could not '+action+' listing: '+result.error.message;listingMessage.className='message error';return;}
 if(!result.data){listingMessage.textContent='No listing was changed. Check the CEO update policy.';listingMessage.className='message error';return;}
 listingMessage.textContent='Listing '+(nextStatus==='removed'?'removed from the marketplace.':'restored to active listings.');listingMessage.className='message success';await logAdminAction(nextStatus==='removed'?'listing_removed':'listing_restored','product',id,(nextStatus==='removed'?'Removed ':'Restored ')+title);
 await loadDashboardData();await loadControlCentre();
}
async function loadDashboardData(){
 const refresh=document.getElementById('refreshButton');refresh.disabled=true;listingMessage.textContent='Loading marketplace figures…';listingMessage.className='message';
 const [pr,ar,sr,ur]=await Promise.all([db.from('products').select('id,title,price,category,seller_id,status,created_at',{count:'exact'}).order('created_at',{ascending:false}).limit(50),db.from('products').select('id',{count:'exact',head:true}).eq('status','active'),db.from('products').select('id',{count:'exact',head:true}).eq('status','sold'),db.from('profiles').select('id',{count:'exact',head:true})]);
 refresh.disabled=false;
 if(pr.error){listingMessage.textContent='Could not load listings: '+pr.error.message+'. Check the dashboard database setup.';listingMessage.className='message error';return;}
 if(ar.error||sr.error||ur.error){const issue=[ar.error,sr.error,ur.error].filter(Boolean)[0];listingMessage.textContent='Some overview figures are unavailable: '+issue.message+'. Check the dashboard database setup.';listingMessage.className='message error';}
 const items=pr.data||[];
 metric('totalCount',pr.count??items.length);metric('activeCount',ar.error?null:(ar.count??0));metric('soldCount',sr.error?null:(sr.count??0));metric('studentCount',ur.error?null:(ur.count??0));
 let hiddenListings;try{hiddenListings=await getDeskArchives('listing');}catch(e){listingMessage.textContent='Could not load desk preferences: '+e.message;listingMessage.className='message error';return;}
 const deskItems=items.filter(x=>!hiddenListings.has(String(x.id)));
 listingRows.innerHTML=deskItems.map(x=>{const s=String(x.status||'unknown').toLowerCase();const cls=['active','sold','removed'].includes(s)?'status-'+s:'';return '<tr><td>'+escapeHtml(x.title)+'</td><td>'+money(x.price)+'</td><td>'+escapeHtml(x.category||'Other')+'</td><td>'+escapeHtml(String(x.seller_id||'').slice(0,8))+'…</td><td><span class="status-pill '+cls+'">'+escapeHtml(s)+'</span></td><td><button class="button button-small '+(s==='removed'?'button-restore':'button-remove')+'" type="button" data-action="moderate" data-id="'+escapeHtml(x.id)+'" data-status="'+escapeHtml(s)+'" data-title="'+escapeHtml(x.title)+'">'+(s==='removed'?'Restore':'Remove')+'</button> <button class="button button-small button-clear-desk" type="button" data-clear-listing="'+escapeHtml(x.id)+'">Clear from desk</button></td></tr>';}).join('');
 if(!deskItems.length)listingRows.innerHTML='<tr><td colspan="7">Your desk is clear. Listings remain safely stored in the marketplace.</td></tr>';
 if(!pr.error&&!ar.error&&!sr.error&&!ur.error){listingMessage.textContent='Overview updated successfully. Showing the latest '+items.length+' listings.';listingMessage.className='message success';}
 document.getElementById('lastUpdated').textContent='Updated '+new Date().toLocaleTimeString('en-KE',{hour:'2-digit',minute:'2-digit'});
}


let suspensionAppeals=[];
async function loadSuspensionAppeals(){
 const box=document.getElementById('appealCases'),message=document.getElementById('appealsMessage'),button=document.getElementById('refreshAppealsButton');
 button.disabled=true;message.textContent='Loading account review requests…';message.className='message';
 const {data,error}=await db.from('suspension_appeals').select('id,user_id,explanation,supporting_information,status,admin_response,created_at,reviewed_at').order('created_at',{ascending:false}).limit(200);
 button.disabled=false;if(error){message.textContent='Could not load appeals: '+error.message;message.className='message error';box.innerHTML='';return;}
 suspensionAppeals=data||[];const ids=[...new Set(suspensionAppeals.map(x=>x.user_id))];let profiles=[];
 if(ids.length){const p=await db.from('profiles').select('id,display_name,is_suspended').in('id',ids);if(!p.error)profiles=p.data||[];}
 const map=new Map(profiles.map(p=>[p.id,p]));
 let hiddenAppeals;try{hiddenAppeals=await getDeskArchives('suspension_appeal');}catch(e){message.textContent='Could not load desk preferences: '+e.message;message.className='message error';return;}
 const visibleAppeals=suspensionAppeals.filter(x=>!hiddenAppeals.has(String(x.id)));
 const completedAppeals=suspensionAppeals.filter(x=>['approved','declined'].includes(String(x.status).toLowerCase())&&!hiddenAppeals.has(String(x.id)));
 message.textContent=visibleAppeals.length+' account review request(s) on your desk.';message.className='message success';
 const clearAll=completedAppeals.length?'<button class="button button-outline" type="button" id="clearCompletedAppeals">Clear completed ('+completedAppeals.length+')</button>':'';
 box.innerHTML=clearAll+(visibleAppeals.length?visibleAppeals.map(x=>{const p=map.get(x.user_id)||{};return '<article class="report-case"><div class="report-case-top"><div><strong>'+escapeHtml(p.display_name||'Marketplace member')+'</strong><span class="report-count">Submitted '+new Date(x.created_at).toLocaleString('en-KE')+'</span></div><span class="report-status">'+escapeHtml(x.status)+'</span></div><p><b>Member explanation:</b> '+escapeHtml(x.explanation)+'</p>'+(x.supporting_information?'<p><b>Supporting information:</b> '+escapeHtml(x.supporting_information)+'</p>':'')+'<label>Admin response<textarea data-appeal-response="'+x.id+'" maxlength="1500" rows="2" placeholder="Explain the review decision to the member…">'+escapeHtml(x.admin_response||'')+'</textarea></label><div class="report-action-buttons"><button class="button button-outline" data-appeal-action="reviewing" data-appeal-id="'+x.id+'">Mark reviewing</button><button class="button button-primary" data-appeal-action="approved" data-appeal-id="'+x.id+'" data-user-id="'+x.user_id+'">Approve &amp; reinstate</button><button class="button button-remove" data-appeal-action="declined" data-appeal-id="'+x.id+'">Maintain suspension</button>'+(['approved','declined'].includes(String(x.status).toLowerCase())?'<button class="button button-clear-desk" type="button" data-clear-appeal="'+x.id+'">Clear from desk</button>':'')+'</div></article>';}).join(''):'<p class="message">No account review requests on your desk.</p>');
}
async function decideSuspensionAppeal(id,userId,status){
 const response=document.querySelector('[data-appeal-response="'+id+'"]')?.value.trim()||'';
 if(status==='approved'){
  const lift=await db.rpc('admin_set_profile_suspension',{target_user_id:userId,should_suspend:false,reason:null});
  if(lift.error){alert('Could not reinstate account: '+lift.error.message);return;}
 }
 const user=(await db.auth.getUser()).data.user;
 const result=await db.from('suspension_appeals').update({status,admin_response:response||null,reviewed_at:new Date().toISOString(),reviewed_by:user.id}).eq('id',id);
 if(result.error){alert('Could not save appeal decision: '+result.error.message);return;}
 await logAdminAction('appeal_'+status,'suspension_appeal',id,'Appeal decision: '+status,{response});await loadSuspensionAppeals();await loadStudents();await loadControlCentre();
}
document.getElementById('refreshAppealsButton').addEventListener('click',loadSuspensionAppeals);
document.getElementById('appealCases').addEventListener('click',event=>{const b=event.target.closest('[data-appeal-action]');if(!b)return;b.disabled=true;decideSuspensionAppeal(b.dataset.appealId,b.dataset.userId,b.dataset.appealAction);});

let studentProfiles=[];
let controlDataCache={};
async function logAdminAction(action,targetType,targetId,summary,metadata={}){try{const {data}=await db.auth.getUser();if(!data.user)return;const out=await db.from('admin_activity_logs').insert({actor_id:data.user.id,action,target_type:targetType,target_id:targetId||null,summary,metadata});if(out.error)console.warn('Admin action log unavailable:',out.error.message);}catch(e){console.warn('Admin action log unavailable:',e.message);}}
async function loadControlCentre(){
 const msg=document.getElementById('controlMessage'),refresh=document.getElementById('refreshControlButton');refresh.disabled=true;msg.textContent='Refreshing operational indicators…';msg.className='message';
 const [profiles,reports,appeals,transactions,logs]=await Promise.all([
  db.from('profiles').select('id,is_suspended',{count:'exact'}).eq('is_suspended',true),
  db.from('profile_reports').select('id,status',{count:'exact'}),
  db.from('suspension_appeals').select('id,status',{count:'exact'}),
  db.from('marketplace_transactions').select('id,product_id,buyer_id,seller_id,status,created_at').order('created_at',{ascending:false}).limit(100),
  db.from('admin_activity_logs').select('id,action,target_type,target_id,summary,created_at').order('created_at',{ascending:false}).limit(12)
 ]);
 refresh.disabled=false;
 const failures=[profiles,reports,appeals,transactions,logs].filter(x=>x.error);
 if(profiles.error)metric('suspendedCount',null);else metric('suspendedCount',profiles.count??profiles.data?.length??0);
 if(reports.error)metric('openReportCount',null);else metric('openReportCount',(reports.data||[]).filter(x=>['open','reviewing','pending'].includes(String(x.status).toLowerCase())).length);
 if(appeals.error)metric('pendingAppealCount',null);else metric('pendingAppealCount',(appeals.data||[]).filter(x=>['pending','reviewing'].includes(x.status)).length);
 const tx=transactions.data||[];if(transactions.error)metric('completedTransactionCount',null);else metric('completedTransactionCount',tx.filter(x=>x.status==='completed').length);
 const profileIds=[...new Set(tx.flatMap(x=>[x.buyer_id,x.seller_id]).filter(Boolean))],productIds=[...new Set(tx.map(x=>x.product_id).filter(Boolean))];
 const [pRows,iRows]=await Promise.all([
  profileIds.length?db.from('profiles').select('id,display_name').in('id',profileIds):Promise.resolve({data:[],error:null}),
  productIds.length?db.from('products').select('id,title').in('id',productIds):Promise.resolve({data:[],error:null})
 ]);
 const people=new Map((pRows.data||[]).map(x=>[x.id,x.display_name||'Member'])),items=new Map((iRows.data||[]).map(x=>[x.id,x.title||'Marketplace item']));
 document.getElementById('salesActivityRows').innerHTML=transactions.error?'<tr><td colspan="5">Could not load transactions: '+escapeHtml(transactions.error.message)+'</td></tr>':tx.map(x=>'<tr><td>'+escapeHtml(items.get(x.product_id)||'Marketplace item')+'</td><td>'+escapeHtml(people.get(x.buyer_id)||String(x.buyer_id||'').slice(0,8))+'</td><td>'+escapeHtml(people.get(x.seller_id)||String(x.seller_id||'').slice(0,8))+'</td><td><span class="status-pill '+(x.status==='completed'?'status-active':'')+'">'+escapeHtml(x.status||'pending')+'</span></td><td>'+(x.created_at?new Date(x.created_at).toLocaleString('en-KE'):'—')+'</td></tr>').join('')||'<tr><td colspan="5">No marketplace transactions recorded yet.</td></tr>';
 document.getElementById('adminActivityRows').innerHTML=logs.error?'<p class="message">Activity log not available yet. Run the admin activity SQL setup.</p>':(logs.data||[]).map(x=>'<article class="activity-entry"><strong>'+escapeHtml(x.summary)+'</strong><span>'+escapeHtml(x.action.replace(/_/g,' '))+' · '+new Date(x.created_at).toLocaleString('en-KE')+'</span></article>').join('')||'<p class="message">No admin actions recorded yet.</p>';
 msg.textContent=failures.length?('Some indicators could not load: '+failures.map(x=>x.error.message).join(' · ')):'Control centre refreshed successfully.';msg.className='message '+(failures.length?'error':'success');
}
document.getElementById('refreshControlButton').addEventListener('click',loadControlCentre);

let profileReports=[];
async function loadProfileReports(){
 const box=document.getElementById('reportCases'),message=document.getElementById('reportsMessage'),button=document.getElementById('refreshReportsButton');
 button.disabled=true;message.textContent='Loading confidential reports…';message.className='message';
 const {data,error}=await db.from('profile_reports').select('id,reported_user_id,reporter_id,reason,details,status,admin_notes,created_at,reviewed_at').order('created_at',{ascending:false}).limit(200);
 button.disabled=false;
 if(error){message.textContent='Could not load reports: '+error.message;message.className='message error';box.innerHTML='';return;}
 profileReports=data||[];
 const ids=[...new Set(profileReports.flatMap(r=>[r.reported_user_id,r.reporter_id]))];
 let profiles=[];
 if(ids.length){const p=await db.from('profiles').select('id,display_name,is_suspended,suspension_reason').in('id',ids);if(!p.error)profiles=p.data||[];}
 const map=new Map(profiles.map(p=>[p.id,p]));
 const counts=new Map();profileReports.forEach(r=>counts.set(r.reported_user_id,(counts.get(r.reported_user_id)||0)+1));
 let hiddenReports;try{hiddenReports=await getDeskArchives('profile_report');}catch(e){message.textContent='Could not load desk preferences: '+e.message;message.className='message error';return;}
 const visibleReports=profileReports.filter(r=>!hiddenReports.has(String(r.id)));
 const completedReports=profileReports.filter(r=>['resolved','dismissed'].includes(String(r.status).toLowerCase())&&!hiddenReports.has(String(r.id)));
 message.textContent=visibleReports.length+' report(s) on your desk.';message.className='message success';
 const clearAll=completedReports.length?'<button class="button button-outline" type="button" id="clearCompletedReports">Clear completed ('+completedReports.length+')</button>':'';
 box.innerHTML=clearAll+(visibleReports.length?visibleReports.map(r=>{
  const target=map.get(r.reported_user_id)||{},reporter=map.get(r.reporter_id)||{};
  const suspended=!!target.is_suspended;
  return '<article class="report-case"><div class="report-case-top"><div><strong>'+escapeHtml(target.display_name||'Marketplace member')+'</strong><span class="report-count">'+(counts.get(r.reported_user_id)||1)+' report(s) against this profile</span></div><span class="report-status status-'+escapeHtml(r.status)+'">'+escapeHtml(r.status)+'</span></div><p><b>Reason:</b> '+escapeHtml(r.reason)+'</p><p><b>Details:</b> '+escapeHtml(r.details)+'</p><small>Reported by '+escapeHtml(reporter.display_name||'Member')+' · '+new Date(r.created_at).toLocaleString('en-KE')+'</small>'+(r.admin_notes?'<p><b>Admin review notes:</b> '+escapeHtml(r.admin_notes)+'</p>':'')+'<div class="report-actions"><label>Review notes<textarea data-notes-for="'+r.id+'" maxlength="1500" rows="2" placeholder="Record what was checked and the decision…">'+escapeHtml(r.admin_notes||'')+'</textarea></label><div class="report-action-buttons"><button class="button button-outline" type="button" data-report-status="reviewing" data-report-id="'+r.id+'">Open review</button><button class="button button-primary" type="button" data-report-status="resolved" data-report-id="'+r.id+'">Resolve</button><button class="button button-outline" type="button" data-report-status="dismissed" data-report-id="'+r.id+'">Dismiss</button>'+(['resolved','dismissed'].includes(String(r.status).toLowerCase())?'<button class="button button-clear-desk" type="button" data-clear-report="'+r.id+'">Clear from desk</button>':'')+'<button class="button '+(suspended?'button-restore':'button-remove')+'" type="button" data-suspend-user="'+r.reported_user_id+'" data-suspended="'+suspended+'">'+(suspended?'Reinstate account':'Suspend account')+'</button></div></div></article>';
 }).join(''):'<p class="message">Your reports desk is clear.</p>');
}
async function updateReportStatus(id,status){
 const notes=document.querySelector('[data-notes-for="'+id+'"]')?.value.trim()||null;
 const result=await db.from('profile_reports').update({status,admin_notes:notes,reviewed_at:new Date().toISOString(),reviewed_by:(await db.auth.getUser()).data.user.id}).eq('id',id);
 if(result.error){alert('Could not update review: '+result.error.message);return;}
 await logAdminAction('profile_report_'+status,'profile_report',id,'Updated profile report to '+status,{notes:notes||''});await loadProfileReports();await loadControlCentre();
}
async function toggleProfileSuspension(id,isSuspended){
 const reason=isSuspended?null:(prompt('Reason for suspending this account (visible to admins only):')||'');
 if(!isSuspended&&!reason.trim())return;
 const user=(await db.auth.getUser()).data.user;
 const result=await db.rpc('admin_set_profile_suspension',{target_user_id:id,should_suspend:!isSuspended,reason:isSuspended?null:reason});
 if(result.error){alert('Could not change account status: '+result.error.message);return;}
 await logAdminAction(isSuspended?'account_reinstated':'account_suspended','profile',id,isSuspended?'Reinstated marketplace account':'Suspended marketplace account',{reason:reason||''});await loadProfileReports();await loadStudents();await loadControlCentre();
}
document.getElementById('refreshReportsButton').addEventListener('click',loadProfileReports);
document.getElementById('reportCases').addEventListener('click',event=>{
 const status=event.target.closest('[data-report-status]');
 if(status){status.disabled=true;updateReportStatus(status.dataset.reportId,status.dataset.reportStatus);return;}
 const suspend=event.target.closest('[data-suspend-user]');
 if(suspend){suspend.disabled=true;toggleProfileSuspension(suspend.dataset.suspendUser,suspend.dataset.suspended==='true');}
});

async function loadStudents(){
 const button=document.getElementById('loadStudentsButton'),message=document.getElementById('studentMessage');
 button.disabled=true;message.textContent='Loading all student profiles…';message.className='message';
 const pageSize=500;let allStudents=[],from=0;
 try{
  while(true){
   const {data,error}=await db.from('profiles').select('id,display_name,created_at,is_suspended').order('created_at',{ascending:false}).order('id',{ascending:false}).range(from,from+pageSize-1);
   if(error)throw error;
   const page=data||[];allStudents=allStudents.concat(page);
   if(page.length<pageSize)break;
   from+=pageSize;
  }
  studentProfiles=allStudents;renderStudents();
  message.textContent='Loaded all '+studentProfiles.length.toLocaleString('en-KE')+' student profiles.';message.className='message success';
 }catch(error){
  message.textContent='Could not load all student profiles: '+error.message;message.className='message error';
 }finally{button.disabled=false;}
}
function renderStudents(){
 const term=document.getElementById('studentSearch').value.trim().toLowerCase();
 const matches=studentProfiles.filter(p=>String(p.display_name||'').toLowerCase().includes(term)||String(p.id||'').toLowerCase().includes(term));
 document.getElementById('studentRows').innerHTML=matches.map(p=>'<tr><td><strong>'+escapeHtml(p.display_name||'Unnamed student')+'</strong><small class="student-id">'+escapeHtml(p.id)+'</small></td><td>'+ (p.created_at?new Date(p.created_at).toLocaleDateString('en-KE'):'—')+'</td><td><span class="status-pill '+(p.is_suspended?'status-removed':'status-active')+'">'+(p.is_suspended?'Suspended':'Active')+'</span></td><td><button class="button button-outline button-small" type="button" data-student-id="'+escapeHtml(p.id)+'">View activity</button></td></tr>').join('')||'<tr><td colspan="4">No matching students found.</td></tr>';
}
async function viewStudentActivity(id){
 const panel=document.getElementById('studentActivity');panel.classList.remove('hidden');panel.textContent='Loading student activity…';
 const {data,error}=await db.from('products').select('title,status,created_at,price').eq('seller_id',id).order('created_at',{ascending:false}).limit(50);
 if(error){panel.textContent='Could not load student activity: '+error.message;return;}
 const items=data||[];
 panel.innerHTML='<h3>Listing activity</h3><p>'+items.length+' listings found (maximum 50).</p>'+(items.length?'<ul>'+items.map(x=>'<li><strong>'+escapeHtml(x.title)+'</strong> — '+money(x.price)+' · '+escapeHtml(x.status)+' · '+(x.created_at?new Date(x.created_at).toLocaleDateString('en-KE'):'')+'</li>').join('')+'</ul>':'<p>This student has no listings.</p>');
}
document.getElementById('loadStudentsButton').addEventListener('click',loadStudents);
document.getElementById('studentSearch').addEventListener('input',renderStudents);
document.getElementById('studentRows').addEventListener('click',event=>{const button=event.target.closest('[data-student-id]');if(button)viewStudentActivity(button.dataset.studentId);});
async function handleSession(session){
 if(!session?.user){showLogin();return;}
 try{await verifyAdmin(session.user);}
 catch(e){await db.auth.signOut();showLogin(e.message,true);return;}
 // A dashboard data request must never sign the CEO out. Authentication and
 // dashboard loading are separate so a temporary table/query issue cannot block access.
 showDashboard(session.user);
 const tasks=[loadDashboardData,loadProfileReports,loadSuspensionAppeals,loadStudents,loadControlCentre];
 const results=await Promise.allSettled(tasks.map(task=>Promise.resolve().then(task)));
 const failed=results.filter(result=>result.status==='rejected');
 if(failed.length)console.error('Some admin dashboard sections failed to load:',failed.map(result=>result.reason));
}
loginForm.addEventListener('submit',async e=>{
 e.preventDefault();
 const button=document.getElementById('loginSubmit'),form=new FormData(loginForm);
 button.disabled=true;button.textContent='Verifying…';loginMessage.textContent='';
 try{
  const {data,error}=await db.auth.signInWithPassword({email:String(form.get('email')).trim(),password:String(form.get('password'))});
  if(error){showLogin(error.message,true);return;}
  await handleSession(data.session);
 }catch(error){showLogin('Sign-in could not be completed: '+(error?.message||'Please try again.'),true);}
 finally{button.disabled=false;button.textContent='Sign in securely';}
});
logoutButton.addEventListener('click',async()=>{await db.auth.signOut();showLogin('You have signed out.');});
document.getElementById('refreshButton').addEventListener('click',loadDashboardData);
listingRows.addEventListener('click',async event=>{
 const clear=event.target.closest('[data-clear-listing]');if(clear){if(!confirm('Clear this listing from your admin desk? It will not be deleted or changed on the marketplace.'))return;clear.disabled=true;try{await clearFromDesk('listing',clear.dataset.clearListing);await loadDashboardData();}catch(e){alert(e.message);clear.disabled=false;}return;}
 const button=event.target.closest('[data-action="moderate"]');if(button)moderateListing(button.dataset.id,button.dataset.status,button.dataset.title);
});
document.getElementById('reportCases').addEventListener('click',async event=>{
 const b=event.target.closest('[data-clear-report]');if(b){if(!confirm('Clear this completed report from your desk? The report record will be kept.'))return;b.disabled=true;try{await clearFromDesk('profile_report',b.dataset.clearReport);await loadProfileReports();}catch(e){alert(e.message);b.disabled=false;}}
 if(event.target.id==='clearCompletedReports'){const ids=profileReports.filter(x=>['resolved','dismissed'].includes(String(x.status).toLowerCase())).map(x=>x.id);await clearCompletedFromDesk('profile_report',ids);}
});
document.getElementById('appealCases').addEventListener('click',async event=>{
 const b=event.target.closest('[data-clear-appeal]');if(b){if(!confirm('Clear this completed appeal from your desk? The appeal record will be kept.'))return;b.disabled=true;try{await clearFromDesk('suspension_appeal',b.dataset.clearAppeal);await loadSuspensionAppeals();}catch(e){alert(e.message);b.disabled=false;}}
 if(event.target.id==='clearCompletedAppeals'){const ids=suspensionAppeals.filter(x=>['approved','declined'].includes(String(x.status).toLowerCase())).map(x=>x.id);await clearCompletedFromDesk('suspension_appeal',ids);}
});
db.auth.onAuthStateChange((_event,session)=>{if(!session)showLogin();});
(async()=>{const {data,error}=await db.auth.getSession();if(error){showLogin(error.message,true);return;}await handleSession(data.session);})();