import {test} from 'node:test';
import assert from 'node:assert/strict';
import {slot,availability,book,overlaps} from '../netlify/lib/booking.mjs';
import {createHandler} from '../netlify/functions/fixright-booking.mjs';
const now=Date.parse('2026-12-21T12:00:00Z'), date='2026-12-22';
const req=(n=1,time='09:00')=>({request_id:'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),date,time,name:'Internal test',phone:'555-010-1234',address:'Test address, not a real job',service:'Test',description:'Internal test'});
function setup(){
  const rows=new Map(), events=[], occupied=[];
  const rowRange=x=>({start:x.slot_start,end:x.slot_end});
  const active=x=>['holding','confirmed','uncertain'].includes(x.state);
  const store={
    async get(id){let row=rows.get(id);return row?{...row}:null;},
    async reserve(row){if(rows.has(row.request_id))return 'duplicate';if([...rows.values()].some(x=>active(x)&&overlaps(rowRange(x),rowRange(row))))return 'conflict';rows.set(row.request_id,{...row});return 'reserved';},
    async transition(id,from,to){const row=rows.get(id);if(row?.state!==from)return false;row.state=to;return true;},
    async busy(start,end){return [...rows.values()].filter(active).map(rowRange).filter(x=>overlaps(x,{start,end}));}
  };
  const calendar={async busy(start,end){return [...occupied,...events.map(e=>({start:e.start.dateTime,end:e.end.dateTime}))].filter(x=>overlaps(x,{start,end}));},async create(event){events.push(event);return {...event,status:'confirmed'};}};
  const run=body=>book({body,store,calendar,now,digestSecret:'test-only-key-not-used-in-production'});
  return {rows,store,calendar,run,events,occupied};
}
test('Atlanta 9 am winter and summer offsets; one-hour blocks',()=>{
  assert.equal(slot(date,'09:00',now).start,'2026-12-22T14:00:00.000Z');
  assert.equal(slot(date,'16:00',now).end,'2026-12-22T22:00:00.000Z');
  assert.equal(slot('2027-03-15','09:00',Date.parse('2027-03-01')).start,'2027-03-15T13:00:00.000Z');
});
test('rejects weekends, past, malformed dates, off-hours and non-half-hour requests',()=>{
  for(const [d,t] of [['2026-12-26','09:00'],['2026-12-25','16:30'],['2026-12-18','09:00'],['2026-02-30','09:00'],[date,'08:30'],[date,'09:15'],[date,'17:00'],[date,'9:00']])assert.equal(slot(d,t,now),null);
  assert.equal(slot('2026-12-21','09:00',Date.parse('2026-12-21T14:00:00Z')),null);
});
test('two simultaneous channels cannot book the same slot',async()=>{
  const x=setup(), result=await Promise.all([x.run(req(1)),x.run(req(2))]);
  assert.deepEqual(result.map(r=>r.status).sort(),['confirmed','unavailable']);
  assert.equal(x.events.length,1);
});
test('half-hour overlap blocked; touching endpoints allowed',async()=>{
  const x=setup();assert.equal((await x.run(req(1))).status,'confirmed');assert.equal((await x.run(req(2,'09:30'))).status,'unavailable');assert.equal((await x.run(req(3,'10:00'))).status,'confirmed');assert.equal(x.events.length,2);
});
test('identical requests concurrent and sequential are idempotent',async()=>{
  const x=setup();await Promise.all([x.run(req()),x.run(req())]);assert.equal((await x.run(req())).status,'confirmed');assert.equal(x.events.length,1);
  assert.equal((await x.run({...req(),address:'Different'})).status,'invalid');
});
test('existing calendar block prevents booking',async()=>{
  const x=setup(),s=slot(date,'09:00',now);x.occupied.push(s);assert.equal((await x.run(req())).status,'unavailable');assert.equal(x.events.length,0);
  assert.equal(x.rows.get(req().request_id).state,'released');
});
test('availability combines calendar and DB; returns no personal data',async()=>{
  const x=setup();await x.run(req());x.occupied.push(slot(date,'13:00',now));const result=await availability({date,store:x.store,calendar:x.calendar,now});
  assert.equal(result.status,'available');for(const t of ['09:00','09:30','12:30','13:00','13:30'])assert(!result.slots.includes(t));assert(result.slots.includes('10:00'));
  assert(!JSON.stringify(result).includes('Internal test'));
});
test('untrusted calendar response fails closed',async()=>{
  const x=setup();x.calendar.busy=async()=>null;assert.equal((await x.run(req())).status,'pending');assert.equal(x.events.length,0);assert.equal((await availability({date,store:x.store,calendar:x.calendar,now})).status,'pending');
});
test('calendar timeout after creation retains lock and prevents duplicate event',async()=>{
  const x=setup();const old=x.calendar.create;x.calendar.create=async e=>{await old(e);throw Error('network');};assert.equal((await x.run(req())).status,'pending');assert.equal(x.rows.get(req().request_id).state,'uncertain');assert.equal((await x.run(req())).status,'pending');assert.equal((await x.run(req(2))).status,'unavailable');assert.equal(x.events.length,1);
});
test('DB transition failure after event never confirms and preserves collision protection',async()=>{
  const x=setup();x.store.transition=async()=>{throw Error('network');};assert.equal((await x.run(req())).status,'pending');assert.equal((await x.run(req(2))).status,'unavailable');
});
test('DB access failure does not create any event',async()=>{
  const x=setup();x.store.reserve=async()=>{throw Error('network');};assert.equal((await x.run(req())).status,'pending');assert.equal(x.events.length,0);
});
test('invalid contact details rejected',async()=>{const x=setup();assert.equal((await x.run({...req(),phone:'a'})).status,'invalid');assert.equal(x.events.length,0);});
const env={FIXRIGHT_BOOKING_CONTEXT:'deploy-preview',FIXRIGHT_AVAILABILITY_ENABLED:'true',FIXRIGHT_BOOKING_ENABLED:'true',FIXRIGHT_BOOKING_TOKEN:'a'.repeat(32),FIXRIGHT_BOOKING_DIGEST_SECRET:'b'.repeat(32)};
const context={deploy:{context:'deploy-preview'}};
const post=(action,token)=>new Request('https://example.test/api/fixright-booking',{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify({action,date,...req()})});
test('public booking API rejects missing and incorrect token',async()=>{
  const h=createHandler({readEnv:k=>env[k],makeStore:()=>{throw Error('must not access');}});
  assert.equal((await h(post('book'),context)).status,401);assert.equal((await h(post('book','wrong'),context)).status,401);
});
test('feature switch and context default to disabled; no backend called',async()=>{
  const h=createHandler({readEnv:k=>env[k],makeStore:()=>{throw Error('must not access');}});
  assert.equal((await h(post('book',env.FIXRIGHT_BOOKING_TOKEN),{deploy:{context:'production'}})).status,503);
  const disabled=createHandler({readEnv:k=>k==='FIXRIGHT_BOOKING_ENABLED'?'false':env[k],makeStore:()=>{throw Error('must not access');}});
  const r=await disabled(post('book',env.FIXRIGHT_BOOKING_TOKEN),context);assert.equal(r.status,503);assert.equal((await r.json()).reason,'disabled');
});

test('production is locked even with every environment feature switch enabled',async()=>{
  let backendCalled=false;
  const h=createHandler({readEnv:k=>k==='FIXRIGHT_BOOKING_CONTEXT'?'production':env[k],makeStore:()=>{backendCalled=true;throw Error('must not access');},makeCalendar:()=>{backendCalled=true;throw Error('must not access');}});
  for(const action of ['availability','book']){
    const r=await h(post(action,env.FIXRIGHT_BOOKING_TOKEN),{deploy:{context:'production'}});
    assert.equal(r.status,503);assert.equal((await r.json()).reason,'disabled');
  }
  assert.equal(backendCalled,false);
});
