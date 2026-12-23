import {test} from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,createVerify} from 'node:crypto';
import {blobLocks,googleCalendar} from '../netlify/lib/booking-adapters.mjs';
import {book} from '../netlify/lib/booking.mjs';
import {createHandler} from '../netlify/functions/fixright-booking.mjs';
const now=Date.parse('2026-12-21T12:00:00Z');
function blobs(){const m=new Map();return {m,async get(k){return structuredClone(m.get(k)??null);},async setJSON(k,v,o){if(o?.onlyIfNew&&m.has(k))return {modified:false};m.set(k,structuredClone(v));return {modified:true};},async delete(k){m.delete(k);}};}
const body=(n,time='10:00')=>({request_id:'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),date:'2027-01-05',time,name:'Prueba',phone:'555-010-1234',address:'1 Prueba St',service:'Other',description:''});
function setup(){
  const b=blobs(),events=[];
  const calendar={async busy(s,e){return events.filter(x=>x.start.dateTime<e&&s<x.end.dateTime).map(x=>({start:x.start.dateTime,end:x.end.dateTime}));},async create(e){events.push(e);return {...e,status:'confirmed'};}};
  return {b,events,calendar,run:x=>book({body:x,store:blobLocks(b),calendar,digestSecret:'k',now})};
}
test('simultaneous and overlapping web requests book once',async()=>{
  const x=setup(),r=await Promise.all([x.run(body(1)),x.run(body(2)),x.run(body(3,'10:30'))]);
  assert(r.filter(y=>y.status==='confirmed').length<=1);assert(x.events.length<=1);
  const y=setup();assert.equal((await y.run(body(1))).status,'confirmed');assert.equal((await y.run(body(2,'10:30'))).status,'unavailable');assert.equal((await y.run(body(3,'11:00'))).status,'confirmed');
});
test('repeating a request does not book twice; deleting the event frees the slot',async()=>{
  const x=setup();await x.run(body(1));assert.equal((await x.run(body(1))).status,'confirmed');assert.equal(x.events.length,1);
  x.events.length=0;assert.equal((await x.run(body(2))).status,'confirmed');
});
test('an uncertain calendar write keeps the slot blocked',async()=>{
  const x=setup();x.calendar.create=async()=>{throw Error('network');};
  assert.equal((await x.run(body(1))).status,'pending');assert.equal((await x.run(body(2))).status,'unavailable');
  assert.equal((await blobLocks(x.b).busy('2027-01-05T14:00:00.000Z','2027-01-05T22:00:00.000Z')).length,2);
});
test('a taken slot can be retried by the same request later',async()=>{
  const x=setup();await x.run(body(1));assert.equal((await x.run(body(2))).status,'unavailable');x.events.length=0;assert.equal((await x.run(body(2))).status,'confirmed');
});
test('Google sign-in uses a valid signed service-account token',async()=>{
  const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:2048,privateKeyEncoding:{type:'pkcs8',format:'pem'},publicKeyEncoding:{type:'spki',format:'pem'}});
  const env={FIXRIGHT_GOOGLE_CALENDAR_ID:'x@group.calendar.google.com',FIXRIGHT_GOOGLE_SERVICE_ACCOUNT:JSON.stringify({client_email:'bot@example.test',private_key:privateKey})};
  const real=globalThis.fetch;let auth;
  globalThis.fetch=async(url,init)=>{
    if(String(url).includes('/token')){const [h,c,s]=init.body.get('assertion').split('.');assert(createVerify('RSA-SHA256').update(h+'.'+c).verify(publicKey,s,'base64url'));assert.equal(JSON.parse(Buffer.from(c,'base64url')).iss,'bot@example.test');return Response.json({access_token:'t'});}
    auth=init.headers.Authorization;const q=JSON.parse(init.body);return Response.json({timeMin:q.timeMin,timeMax:q.timeMax,calendars:{'x@group.calendar.google.com':{busy:[]}}});
  };
  try{assert.deepEqual(await googleCalendar(k=>env[k]).busy('2027-01-05T14:00:00Z','2027-01-05T15:00:00Z'),[]);assert.equal(auth,'Bearer t');}finally{globalThis.fetch=real;}
});
test('website form request books, and is refused from other sites or without consent',async()=>{
  const x=setup(),sent=[];
  const h=createHandler({readEnv:k=>({FIXRIGHT_BOOKING_CONTEXT:'production',FIXRIGHT_AVAILABILITY_ENABLED:'true'})[k],services:()=>({store:blobLocks(x.b),calendar:x.calendar,canBook:true,digestSecret:'k',deliver:async(id,f)=>{sent.push(f);return 'sent';}})});
  const post=(extra={},origin='https://example.test')=>h(new Request('https://example.test/api/fixright-booking',{method:'POST',headers:{'Content-Type':'application/json',origin},body:JSON.stringify({action:'request',...body(9),work:'Pintar',consent:true,...extra})}),{deploy:{context:'production'}});
  const date=new Date(Date.now()+7*864e5);while([0,6].includes(date.getUTCDay()))date.setUTCDate(date.getUTCDate()+1);const d={date:date.toISOString().slice(0,10)};
  assert.equal((await post(d,'https://evil.test')).status,403);assert.equal((await post({...d,website:'spam'})).status,403);assert.equal((await post({...d,consent:false})).status,400);assert.equal(x.events.length,0);
  assert.equal((await (await post(d)).json()).status,'confirmed');assert.match(sent[0].work,/CITA YA AGENDADA/);assert.match(sent[0].work,/formulario/);
});
test('booking stays off without a usable Google key, and the fingerprint key never exposes it',async()=>{
  const {bookingEnabled,digestKey}=await import('../netlify/lib/booking-gate.mjs');
  const env=account=>k=>({FIXRIGHT_BOOKING_CONTEXT:'production',FIXRIGHT_AVAILABILITY_ENABLED:'true',FIXRIGHT_BOOKING_ENABLED:'true',FIXRIGHT_GOOGLE_SERVICE_ACCOUNT:account})[k];
  const context={deploy:{context:'production'}},good=JSON.stringify({client_email:'bot@example.test',private_key:'test-only'});
  for(const bad of [undefined,'','not json','{}','null'])assert.equal(bookingEnabled(env(bad),context),false);
  assert.equal(bookingEnabled(env(good),context),true);
  assert.match(digestKey(env(good)),/^[0-9a-f]{64}$/);
  assert.equal(digestKey(env(good)),digestKey(env(good)));
});
