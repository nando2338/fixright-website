import {test} from 'node:test';
import assert from 'node:assert/strict';
import {contactFrom,converse,firstAnswer,formDelivery,outcomeMessage,redact,upcomingDays,visitActions} from '../netlify/lib/chat-visit.mjs';
import {bookingEnabled} from '../netlify/lib/booking-gate.mjs';
const now=Date.parse('2026-12-21T12:00:00Z'),conversation='00000000-0000-4000-8000-000000000001';
const args=(x={})=>({kind:'visit',name:'Cliente de Prueba',address:'1 Prueba Street, Atlanta GA 30303',service:'Painting and drywall',work:'Pintar una sala',date:'2027-01-05',time:'10:00',customer_confirmed:true,...x});
function backend(){
  const rows=new Map(),events=[];
  const store={async get(id){return rows.get(id)||null;},async reserve(r){if([...rows.values()].some(x=>x.slot_start===r.slot_start&&x.state!=='released'))return 'conflict';rows.set(r.request_id,{...r});return 'reserved';},async transition(id,from,to){rows.get(id).state=to;return true;},async busy(){return [];}};
  const calendar={async busy(){return [];},async create(e){events.push(e);return {...e,status:'confirmed'};}};
  return {store,calendar,events};
}
const make=(x={})=>{const sent=[];return {sent,actions:visitActions({conversation,contact:{phone:'555-010-1234',email:''},language:'es',now,digestSecret:'x'.repeat(32),deliver:async(id,f)=>{sent.push([id,f]);return 'sent';},...x})};};
test('phone and email are kept from the AI but used in the request',()=>{
  const t='Soy Ana, 555-010-1234 y ana@example.com';
  assert.equal(redact(t),'Soy Ana, [phone provided] y [email provided]');
  assert.deepEqual(contactFrom(['Call 555-010-9999',t]),{phone:'555-010-1234',email:'ana@example.com'});
});
test('without a calendar the visit goes to the team as pending, never confirmed',async()=>{
  const x=make(),r=await x.actions.submit_request(args());
  assert.equal(r.status,'received');assert.equal(x.sent[0][1].visit_date,'2027-01-05');assert.match(x.sent[0][1].work,/PENDIENTE/);
  assert.doesNotMatch(outcomeMessage(r,'es'),/agendada/);
});
test('with a calendar the visit is booked once; another customer cannot take the slot',async()=>{
  const b=backend(),x=make({...b,canBook:true});
  const r=await x.actions.submit_request(args());assert.equal(r.status,'confirmed');assert.match(outcomeMessage(r,'es'),/agendada: martes, 5 de enero/);
  await x.actions.submit_request(args());assert.equal(b.events.length,1);
  const y=make({...b,canBook:true,conversation:'00000000-0000-4000-8000-000000000002'});
  assert.equal((await y.actions.submit_request(args())).status,'unavailable');assert.equal(y.sent.length,0);
});
test('an uncertain calendar write is reported as pending',async()=>{
  const b=backend();b.calendar.create=async()=>{throw Error('network');};
  assert.equal((await make({...b,canBook:true}).actions.submit_request(args())).status,'received');
});
test('missing data, no confirmation, weekends and off-hours send nothing',async()=>{
  const x=make();
  for(const a of [{name:''},{address:''},{customer_confirmed:false},{date:'2027-01-03'},{time:'16:30'},{date:null}])assert(['incomplete','invalid_time'].includes((await x.actions.submit_request(args(a))).status));
  assert.deepEqual((await make({contact:{phone:'',email:''}}).actions.submit_request(args())).missing,['phone']);
  assert.equal(x.sent.length,0);
});
test('a written estimate needs no date',async()=>{const x=make();assert.equal((await x.actions.submit_request(args({kind:'estimate',date:null,time:null}))).status,'received');assert.equal(x.sent[0][1].request_type,'Estimate inquiry');});
test('an estimate with a date is booked like a visit and labeled as an estimate',async()=>{
  const b=backend(),x=make({...b,canBook:true}),r=await x.actions.submit_request(args({kind:'estimate'}));
  assert.equal(r.status,'confirmed');assert.equal(b.events[0].summary,'FixRight | Estimate');assert.equal(x.sent[0][1].request_type,'Estimate inquiry');assert.match(x.sent[0][1].work,/CITA YA AGENDADA/);
  assert.match(outcomeMessage(r,'es'),/estimado quedó agendada: martes, 5 de enero/);assert.match(outcomeMessage(r,'en'),/estimate appointment is booked/);
});
test('delivery: once in production, never from previews, failures are not called sent',async()=>{
  const m=new Map();let posts=0;
  const getStore=()=>({async setJSON(k,v,o){if(o?.onlyIfNew&&m.has(k))return {modified:false};m.set(k,v);return {modified:true};},async get(k){return m.get(k);}});
  const d=formDelivery({production:true,getStore,post:async()=>{posts++;}});
  assert.equal(await d('a',{}),'sent');assert.equal(await d('a',{}),'sent');assert.equal(posts,1);
  assert.equal(await formDelivery({production:false,getStore,post:async()=>{posts++;}})('b',{}),'preview');assert.equal(posts,1);
  assert.equal(await formDelivery({production:true,getStore,post:async()=>{throw Error();}})('c',{}),'failed');
});
test('conversation loop runs tools and replaces the AI text with the real outcome',async()=>{
  const x=make(),replies=[
    {output:[{type:'function_call',name:'check_availability',call_id:'1',arguments:'{"date":"2027-01-05"}'}]},
    {output:[{type:'function_call',name:'submit_request',call_id:'2',arguments:JSON.stringify(args())}]}];
  const r=await converse({actions:x.actions,language:'es',input:[],create:async()=>replies.shift()});
  assert.match(r,/Envié al equipo/);assert.equal(x.sent.length,1);
  assert.equal(await converse({actions:x.actions,language:'es',input:[],create:async()=>({output:[],output_text:'¿Cuál es la dirección?'})}),'¿Cuál es la dirección?');
});
test('each environment needs its own switches to book',()=>{
  const env=x=>({FIXRIGHT_BOOKING_CONTEXT:x,FIXRIGHT_AVAILABILITY_ENABLED:'true',FIXRIGHT_BOOKING_ENABLED:'true',FIXRIGHT_GOOGLE_SERVICE_ACCOUNT:JSON.stringify({client_email:'bot@example.test',private_key:'test-only'})});
  const on=(e,context)=>bookingEnabled(k=>e[k],{deploy:{context}});
  assert.equal(on(env('production'),'production'),true);assert.equal(on(env('deploy-preview'),'production'),false);assert.equal(on(env('production'),'branch-deploy'),false);assert.equal(on({},'production'),false);
});
test('upcoming days use the Atlanta date',()=>{assert.equal(upcomingDays(Date.parse('2026-12-23T02:00:00Z'))[0],'Tuesday 2026-12-22');});
test('a late or failed AI answer is asked again; the first answer wins and the rest are canceled',async()=>{
  let n=0,signals=[];
  assert.equal(await firstAnswer(s=>{signals.push(s);return ++n===1?new Promise(()=>{}):'ok';},{every:5}),'ok');assert.equal(n,2);assert(signals[0].aborted);
  n=0;assert.equal(await firstAnswer(async()=>{if(++n===1)throw Error('x');return 'ok';},{every:1000}),'ok');
  n=0;assert.equal(await firstAnswer(async()=>{n++;return 'ok';},{every:5}),'ok');await new Promise(r=>setTimeout(r,20));assert.equal(n,1);
  n=0;await assert.rejects(firstAnswer(async()=>{n++;throw Error('down');},{every:5}),/down/);assert.equal(n,3);
  const tried=[];await assert.rejects(firstAnswer((s,k)=>{tried.push(k);return new Promise(()=>{});},{every:5,wait:40}),/too slow/);assert.deepEqual(tried,[0,1,2]);
});
test('a message repeated by the AI is shown once',async()=>{
  const m={type:'message',content:[{type:'output_text',text:'¿Cuál es la dirección?'}]};
  assert.equal(await converse({actions:{},language:'es',input:[],create:async()=>({output:[m,m],output_text:'xx'})}),'¿Cuál es la dirección?');
});
test('basement and wallpaper requests keep their service instead of Other',async()=>{
  for(const service of ['Basement','Wallpaper']){const x=make();await x.actions.submit_request(args({service}));assert.equal(x.sent[0][1].service,service);}
});
test('a client who cannot get in leaves a message for the team; nothing is looked up or unlocked',async()=>{
  const a={name:'Cliente de Prueba',problem:'Dice demasiados intentos.',customer_confirmed:true},x=make();
  const r=await x.actions.report_access_problem(a);
  assert.deepEqual(r,{status:'received',access:true});assert.match(outcomeMessage(r,'es'),/recado sobre tu acceso/);assert.match(outcomeMessage(r,'en'),/about your access/);
  const f=x.sent[0][1];assert.equal(f.request_type,'Portal access help');assert.equal(f.phone,'555-010-1234');assert.match(f.work,/MI OBRA.*no está comprobado/);
  assert.equal((await x.actions.report_access_problem({...a,customer_confirmed:false})).status,'incomplete');
  assert.deepEqual((await make({contact:{phone:'',email:''}}).actions.report_access_problem(a)).missing,['phone']);
  assert.equal(x.sent.length,1);
  assert.match(outcomeMessage(await make({deliver:async()=>'failed'}).actions.report_access_problem(a),'es'),/Llámanos/);
  const y=make();
  assert.match(await converse({actions:y.actions,language:'es',input:[],create:async()=>({output:[{type:'function_call',name:'report_access_problem',call_id:'1',arguments:JSON.stringify(a)}]})}),/recado/);
});
test('a possible invoice number never reaches the AI; amounts, ZIP codes and phones still work',()=>{
  assert.equal(redact('Mi factura es 123456.'),'Mi factura es [6-digit number hidden].');
  assert.equal(redact('$150000, 30303, 555-010-1234'),'$150000, 30303, [phone provided]');
});
