import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import worker from './worker.mjs';
const db=new DatabaseSync(':memory:');
db.exec(readFileSync(new URL('./club.sql',import.meta.url),'utf8'));
const DB={prepare(sql){let args=[];return {bind(...values){args=values;return this},async run(){const result=db.prepare(sql).run(...args);return {meta:{changes:Number(result.changes)}}},async all(){return {results:db.prepare(sql).all(...args)}},async first(){return db.prepare(sql).get(...args)||null}}}};
const env={DB,APP_ORIGIN:'https://henrikeskelund-spec.github.io',CLUB_MEMBER_LINK_CODE:'a'.repeat(64),CLUB_AUTHOR_LINK_CODE:'b'.repeat(64),ENROLLMENT_CODE:'c'.repeat(64)};
const jobs=[];const ctx={waitUntil(p){jobs.push(p)}};
const call=(path,body)=>worker.fetch(new Request('https://example.test/club/'+path,{method:'POST',headers:{Origin:env.APP_ORIGIN,'Content-Type':'application/json'},body:JSON.stringify(body)}),env,ctx);
test('private progress is author-only, validated, idempotent and retained beyond journal window',async()=>{
 assert.equal((await call('progress',{code:env.CLUB_MEMBER_LINK_CODE,id:'1'.repeat(64),status:'examined',receipts:4})).status,403);
 assert.equal((await call('progress',{code:env.ENROLLMENT_CODE,id:'1'.repeat(64),status:'fiction',receipts:4})).status,400);
 assert.equal((await call('progress',{code:env.ENROLLMENT_CODE,id:'1'.repeat(64),status:'examined',receipts:-1})).status,400);
 for(let i=0;i<2;i++)assert.equal((await call('progress',{code:env.ENROLLMENT_CODE,id:'1'.repeat(64),status:'examined',receipts:4})).status,200);
 await Promise.all(jobs);
 for(let i=0;i<35;i++)db.prepare('INSERT INTO club_report VALUES (?,?)').run(i.toString(16).padStart(64,'0'),Date.now()+i+10);
 assert.equal((await call('reports',{code:env.CLUB_AUTHOR_LINK_CODE})).status,403);
 const res=await call('reports',{code:env.CLUB_MEMBER_LINK_CODE});assert.equal(res.status,200);
 const body=await res.json();assert.equal(body.total,36);assert.equal(body.reports.length,30);assert.equal(body.latestProgress.status,'examined');assert.equal(body.latestProgress.receipts,4);
 assert.ok(body.reports.every(report=>report.status===null));
 assert.equal((await worker.fetch(new Request('https://example.test/club/reports',{method:'POST',headers:{Origin:'https://other.test','Content-Type':'application/json'},body:JSON.stringify({code:env.CLUB_MEMBER_LINK_CODE})}),env,ctx)).status,403);
});

test('existing Jonas invitation permits automatic progress only',async()=>{
 assert.equal((await call('progress',{code:env.ENROLLMENT_CODE,id:'f'.repeat(64),status:'pending',receipts:0})).status,200);
 assert.equal((await call('reports',{code:env.ENROLLMENT_CODE})).status,403);
 assert.equal((await call('progress',{code:env.CLUB_AUTHOR_LINK_CODE,id:'e'.repeat(64),status:'booked',receipts:1})).status,403);
 assert.equal((await call('report',{code:env.ENROLLMENT_CODE,id:'e'.repeat(64)})).status,403);
 await Promise.all(jobs);
});
