const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
const storage=new Map([['maartens-brokvagt-pages-v1',JSON.stringify({status:'examined',seenDays:['2026-11-30','2026-11-30']})],['brokkommission-correspondence-invitation','c'.repeat(64)]]);
const listeners={},calls=[];let fail=true;let timer;
const box={textContent:''};const localStorage={getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)};
const context={localStorage,window:{BROK_PUSH_ENDPOINT:'https://api.test',addEventListener:(name,fn)=>listeners[name]=fn},document:{hidden:false,getElementById:()=>box,addEventListener(){}},crypto:require('node:crypto').webcrypto,URL,AbortSignal,setInterval:fn=>timer=fn,fetch:async(url,opt)=>{calls.push(JSON.parse(opt.body));return {ok:!fail}}};
const settle=()=>new Promise(resolve=>setImmediate(resolve));
(async()=>{
 vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'../progress-client.js'),'utf8'),context);await settle();
 assert.equal(calls.length,1);assert.equal(calls[0].receipts,1);assert.match(box.textContent,/afventer forbindelse/);
 fail=false;listeners.online();await settle();assert.equal(calls[1].id,calls[0].id);assert.equal(JSON.parse(storage.get('brokkommission-progress-outbox-v1')).length,0);
 timer();await settle();assert.equal(calls.length,2);
 storage.set('maartens-brokvagt-pages-v1',JSON.stringify({status:'hospital',seenDays:['2026-11-30']}));listeners['brok-progress-changed']();await settle();assert.equal(calls.length,3);assert.equal(calls[2].status,'hospital');assert.notEqual(calls[2].id,calls[1].id);
 storage.delete('brokkommission-correspondence-invitation');storage.set('brokkommission-club-author-invite','b'.repeat(64));
 vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'../progress-client.js'),'utf8'),context);await settle();assert.equal(calls.length,3);
 console.log('PASS: automatic sync, unique receipts, offline retry keeps id, unchanged state sends nothing, changed status sends once');
})();
