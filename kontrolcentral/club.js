(() => {
'use strict';
const byId=id=>document.getElementById(id);
const tokenKey='brokkommission-club-subscription-token';
const reportKey='brokkommission-club-unsent-report';
const actions=[...document.querySelectorAll('button')];
const codePattern=/^[a-f0-9]{64}$/;
const random=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),byte=>byte.toString(16).padStart(2,'0')).join('');
const inviteKeys={
  member:'brokkommission-club-member-invite',
  author:'brokkommission-club-author-invite'
};
const temporaryCodes={};
const showMode=()=>{
  const invitation=location.hash.match(/^#(madklub|melding)=([a-f0-9]{64})$/);
  const writing=location.hash==='#melding'||invitation?.[1]==='melding';
  const role=writing?'author':'member';
  if(invitation){
    temporaryCodes[role]=invitation[2];
    try{localStorage.setItem(inviteKeys[role],invitation[2]);}catch{}
    history.replaceState(null,'',location.pathname+location.search+(writing?'#melding':''));
  }
  const hasInvite=Boolean(getCode(role));
  byId('author').hidden=!writing||!hasInvite;
  byId('member').hidden=writing||!hasInvite;
  byId('invitation').hidden=hasInvite;
  byId('invitationHelp').textContent=writing
    ?'Brug dit personlige afsenderlink på denne enhed.'
    :'Brug madklubbens invitationslink på denne enhed.';
};
function getCode(role){
  let code=temporaryCodes[role];
  if(!code){try{code=localStorage.getItem(inviteKeys[role]);}catch{}}
  return codePattern.test(code||'')?code:'';
}
window.addEventListener('hashchange',showMode);
showMode();

async function api(path,body){
  const response=await fetch(new URL(path,window.BROK_PUSH_ENDPOINT),{
    method:body?'POST':'GET',
    headers:body?{'Content-Type':'application/json'}:{},
    body:body?JSON.stringify(body):undefined,
    cache:'no-store',
    credentials:'omit',
    signal:AbortSignal.timeout(12000)
  });
  if(!response.ok)throw new Error(response.status===403?'Invitationen blev afvist. Åbn dit nyeste invitationslink.':'Forbindelsen til Kontrolcentralen mislykkedes. Prøv igen.');
  return response.json();
}

const supported='serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window;
async function registration(){
  const reg=await navigator.serviceWorker.register('./sw.js');
  if(reg.active)return reg;
  return Promise.race([
    navigator.serviceWorker.ready,
    new Promise((_,reject)=>setTimeout(()=>reject(new Error('Genindlæs siden og prøv igen.')),10000))
  ]);
}
function decode(value){
  const base64=value.replace(/-/g,'+').replace(/_/g,'/');
  return Uint8Array.from(atob(base64.padEnd(Math.ceil(base64.length/4)*4,'=')),c=>c.charCodeAt(0));
}
function action(button,role,statusField,run){
  byId(button).addEventListener('click',async()=>{
    const status=byId(statusField);
    const code=getCode(role);
    if(!code){showMode();return}
    actions.forEach(item=>{item.disabled=true});
    try{status.textContent=await run(code)}
    catch(error){status.textContent=error.message||'Handlingen mislykkedes. Prøv igen.'}
    finally{actions.forEach(item=>{item.disabled=false})}
  });
}
const stages=['pending','contacted','examined','hospital','booked','operated','fit'];
const labels={pending:'Afventer registrering',contacted:'Lægekonsultation registreret',examined:'Forundersøgelse registreret',hospital:'Hospital kontaktet',booked:'Operationsdato fastlagt',operated:'Operation gennemført',fit:'Tilbage i kampform',watching:'Afventning aftalt med lægen'};
const dateFormat=new Intl.DateTimeFormat('da-DK',{dateStyle:'medium',timeStyle:'short',timeZone:'Europe/Copenhagen'});
let refreshing=false;
async function refresh(code){
  if(refreshing)return;
  refreshing=true;
  try{
    const {reports,latestProgress,total}=await api('/club/reports',{code});
    const list=byId('reports');list.replaceChildren();
    const latest=reports[0];
    const progress=latestProgress||reports.find(report=>Object.hasOwn(labels,report.status));
    byId('latest').textContent=latest?dateFormat.format(latest.created_at):'Ingen endnu';
    byId('total').textContent=String(total??reports.length);
    byId('receipts').textContent=progress?String(progress.receipts):'Ikke delt';
    byId('progressLabel').textContent=progress?labels[progress.status]+' · delt '+dateFormat.format(progress.created_at):'Jonas har endnu ikke delt sin fremgang.';
    byId('martenSays').textContent=progress?'Præsidiet har modtaget Jonas’ situationsrapport. Ringmappen er ajourført.':latest?'En melding er journalført. Præsidiet afventer fortsat Jonas’ delte fremgang.':'Ingen fremgang uden journalføring. Ingen journalføring uden en mår.';
    const milestones=byId('milestones');milestones.replaceChildren();
    const rank=progress?stages.indexOf(progress.status):-1;
    stages.slice(1).forEach((stage,index)=>{
      const item=document.createElement('li');const text=document.createElement('span');const state=document.createElement('small');
      const done=rank>=index+1;
      text.textContent=(done?'☑ ':'☐ ')+labels[stage];state.textContent=done?'REGISTRERET':progress?.status==='watching'?'SAT I BERO':'IKKE DELT';
      if(done)item.className='done';item.append(text,state);milestones.append(item);
    });
    for(const report of reports){
      const item=document.createElement('li');const date=document.createElement('time');date.dateTime=new Date(report.created_at).toISOString();date.textContent=dateFormat.format(report.created_at);
      const title=document.createElement('strong');title.textContent=Object.hasOwn(labels,report.status)?labels[report.status]:'Melding modtaget';item.append(date,title);
      if(Object.hasOwn(labels,report.status)){const detail=document.createElement('p');detail.textContent=report.receipts+' kvitteringer registreret i appen · delt af Jonas';item.append(detail);}
      list.append(item);
    }
    byId('checked').textContent='Senest hentet '+dateFormat.format(Date.now())+' · opdateres hvert minut, mens siden er åben.';
    return reports.length?'Journalen er ajourført.':'Der er endnu ingen meldinger.';
  }finally{refreshing=false;}
}
action('read','member','memberStatus',refresh);
let sharedSnapshot=null;
action('preview','author','authorStatus',async()=>{
  let saved;try{saved=JSON.parse(localStorage.getItem('maartens-brokvagt-pages-v1')||'null')}catch{}
  if(!saved||!Object.hasOwn(labels,saved.status)){byId('progressPreview').hidden=true;sharedSnapshot=null;return 'Ingen sagsstatus fundet. Åbn først Jonas’ app på denne enhed.';}
  const receipts=new Set((Array.isArray(saved.seenDays)?saved.seenDays:[]).filter(day=>typeof day==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(day))).size;
  sharedSnapshot={status:saved.status,receipts};
  byId('previewText').textContent=labels[saved.status]+' · '+receipts+' kvitteringer i alt.';
  byId('progressPreview').hidden=false;
  return 'Kontrollér oplysningerne. Intet er delt endnu.';
});
action('shareProgress','author','authorStatus',async code=>{
  if(!sharedSnapshot)throw new Error('Hent først din fremgang fra appen.');
  const payload={...sharedSnapshot};
  const pendingKey=reportKey+'-progress';
  let pending;try{pending=JSON.parse(sessionStorage.getItem(pendingKey)||'null')}catch{}
  if(!pending||pending.status!==payload.status||pending.receipts!==payload.receipts)pending={id:random(),...payload};
  sessionStorage.setItem(pendingKey,JSON.stringify(pending));
  await api('/club/progress',{code,...pending});sessionStorage.removeItem(pendingKey);
  sharedSnapshot=null;byId('progressPreview').hidden=true;
  return 'Din fremgang er delt med madklubben.';
});
async function autoRefresh(){
  if(document.hidden||byId('member').hidden)return;
  const code=getCode('member');if(!code)return;
  try{byId('memberStatus').textContent=await refresh(code)||''}catch(error){byId('memberStatus').textContent=error.message;}
}
window.addEventListener('hashchange',autoRefresh);
document.addEventListener('visibilitychange',autoRefresh);
setInterval(autoRefresh,60000);
autoRefresh();
action('on','member','memberStatus',async code=>{
  if(!supported)return 'Åbn Kontrolcentralen i en understøttet browser. På iPhone skal du føje siden til hjemmeskærmen først.';
  if(await Notification.requestPermission()!=='granted')return 'Notifikationer er slået fra i browseren.';
  const reg=await registration();
  const {publicKey}=await api('/key');
  const token=localStorage.getItem(tokenKey)||random();
  localStorage.setItem(tokenKey,token);
  const existing=await reg.pushManager.getSubscription();
  const sub=existing||await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:decode(publicKey)});
  try{await api('/club/subscribe',{code,token,subscription:sub.toJSON()});}
  catch(error){if(!existing)await sub.unsubscribe().catch(()=>{});throw error}
  return 'Notifikationer er slået til på denne enhed.';
});
action('off','member','memberStatus',async code=>{
  const token=localStorage.getItem(tokenKey);
  const reg=supported?await navigator.serviceWorker.getRegistration('./sw.js'):null;
  const sub=reg&&await reg.pushManager.getSubscription();
  if(sub)await sub.unsubscribe();
  if(token)await api('/club/unsubscribe',{code,token});
  localStorage.removeItem(tokenKey);
  return 'Notifikationer er slået fra på denne enhed.';
});
action('send','author','authorStatus',async code=>{
  const id=sessionStorage.getItem(reportKey)||random();
  sessionStorage.setItem(reportKey,id);
  await api('/club/report',{code,id});
  sessionStorage.removeItem(reportKey);
  return 'Din melding er sendt til madklubben.';
});
})();

