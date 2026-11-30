(() => {
'use strict';
const stateKey='maartens-brokvagt-pages-v1';
const queueKey='brokkommission-progress-outbox-v1';
const sentKey='brokkommission-progress-sent-v1';
const states=['pending','contacted','examined','hospital','booked','operated','fit','watching'];
let busy=false;
const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key)||'null')??fallback}catch{return fallback}};
function code(){
  try{return [localStorage.getItem('brokkommission-correspondence-invitation')].find(value=>/^[a-f0-9]{64}$/.test(value||''))||''}catch{return ''}
}
function show(text){const field=document.getElementById('progressSyncStatus');if(field)field.textContent=text;}
function snapshot(){
  const state=read(stateKey,null);if(!state||!states.includes(state.status))return null;
  return {status:state.status,receipts:new Set((Array.isArray(state.seenDays)?state.seenDays:[]).filter(day=>typeof day==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(day))).size};
}
function capture(){
  if(!code()){show('Automatisk deling afventer dit personlige invitationslink.');return;}
  const value=snapshot();if(!value)return;
  const fingerprint=JSON.stringify(value);const queue=read(queueKey,[]);
  const last=queue.length?queue[queue.length-1].fingerprint:read(sentKey,'');
  if(last!==fingerprint){
    const id=Array.from(crypto.getRandomValues(new Uint8Array(32)),byte=>byte.toString(16).padStart(2,'0')).join('');
    queue.push({id,...value,fingerprint});
    try{localStorage.setItem(queueKey,JSON.stringify(queue));}catch{show('Deling kunne ikke gemmes. Behold appen åben og prøv igen.');return;}
  }
  flush();
}
async function flush(){
  if(busy)return;
  const invitation=code();const endpoint=window.BROK_PUSH_ENDPOINT;
  if(!invitation){show('Automatisk deling afventer dit personlige invitationslink.');return;}
  if(!endpoint)return;
  busy=true;
  try{
    let queue=read(queueKey,[]);
    while(queue.length){
      const item=queue[0];
      show('Sender opdatering til madklubben …');
      const res=await fetch(new URL('/club/progress',endpoint),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code:invitation,id:item.id,status:item.status,receipts:item.receipts}),credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(12000)});
      if(!res.ok)throw new Error('sync_failed');
      localStorage.setItem(sentKey,JSON.stringify(item.fingerprint));
      // Re-read so a status change made during the request stays in the queue.
      queue=read(queueKey,[]).filter(pending=>pending.id!==item.id);
      localStorage.setItem(queueKey,JSON.stringify(queue));
    }
    show('Fremgang og kvitteringer er delt med madklubben.');
  }catch{show('Opdateringen afventer forbindelse. Appen prøver automatisk igen.');}
  finally{busy=false;}
}
window.addEventListener('brok-progress-changed',capture);
window.addEventListener('online',capture);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)capture()});
setInterval(()=>{if(!document.hidden)capture()},60000);
capture();
})();
