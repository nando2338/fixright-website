import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {cleanStaff} from '../netlify/lib/portal-staff.mjs';
import {createHandler} from '../netlify/functions/fixright-portal-login.mjs';
import {createHandler as staffHandler} from '../netlify/functions/fixright-portal-staff.mjs';
import {totals,quoteTotals,floorSize,floorLines,arrange,isLow,PARTS,cleanSpot,spotFits,liveStore,sampleStore} from '../fixright-home-renovations/dist/portal-data.js';
import {printable,fileName} from '../fixright-home-renovations/dist/estimate-pdf.js';
const client='00000000-0000-4000-8000-0000000000c1',project='11111111-1111-4111-8111-111111111111';
const site='https://fixrightga.com',env=k=>({FIXRIGHT_SUPABASE_SECRET_KEY:'secret-key'})[k],url='https://x.supabase.co';
const enter=(handler,{body={invoice:' FR-1024 ',phone4:'4821'},origin=site,context={ip:'203.0.113.9'}}={})=>handler(new Request(site+'/api/fixright-portal-login',{method:'POST',headers:{origin},body:JSON.stringify(body)}),context);
function supabase(found){
  const calls=[];
  const fetcher=async(url,o)=>{
    const path=url.replace('https://x.supabase.co',''),body=JSON.parse(o.body);calls.push({path,body});
    if(path==='/rest/v1/rpc/fr_login')return Response.json(found);
    if(path==='/auth/v1/admin/users')return Response.json({id:client});
    if(path==='/rest/v1/fr_members')return new Response(null,{status:201});
    if(path==='/auth/v1/admin/generate_link')return Response.json({hashed_token:'hash',verification_type:'magiclink'});
    if(path==='/auth/v1/verify')return Response.json({access_token:'a',refresh_token:'r',expires_in:3600,user:{email:'internal'}});
    throw Error(path);
  };
  return {calls,fetcher,paths:()=>calls.map(c=>c.path.split('/').pop())};
}
test('the right invoice and phone open a session tied to that project only',async()=>{
  const s=supabase({status:'ok',project,email:null}),r=await enter(createHandler({readEnv:env,url,fetcher:s.fetcher}));
  assert.equal(r.status,200);
  assert.deepEqual(await r.json(),{status:'ok',session:{access_token:'a',refresh_token:'r',expires_in:3600}});
  assert.deepEqual([s.calls[0].body.p_invoice,s.calls[0].body.p_phone4],['FR-1024','4821']);
  assert(!JSON.stringify(s.calls).includes('203.0.113.9'));
  const member=s.calls.find(c=>c.path.endsWith('fr_members')).body;
  assert.equal(member.project_id,project);assert.equal(member.user_id,client);
  const again=supabase({status:'ok',project,email:'obra-1@clientes.fixrightga.com'});
  await enter(createHandler({readEnv:env,url,fetcher:again.fetcher}));
  assert.deepEqual(again.paths(),['fr_login','generate_link','verify']);
});
test('wrong, locked and malformed entries never reach the accounts',async()=>{
  for(const [found,request,status,calls] of [[{status:'wrong'},{},401,1],[{status:'locked'},{},429,1],[{},{body:{invoice:'FR-1',phone4:'12'}},400,0],[{},{body:{invoice:'--',phone4:'1234'}},400,0],[{},{origin:'https://other.test'},403,0],[{},{context:{}},502,0]]){
    const s=supabase(found),r=await enter(createHandler({readEnv:env,url,fetcher:s.fetcher}),request);
    assert.equal(r.status,status);assert.equal(s.calls.length,calls);assert(!(await r.text()).includes('secret-key'));
  }
  assert.equal((await enter(createHandler({readEnv:()=>undefined}))).status,503);
});
test('the balance counts approved estimates only, to the cent',()=>{
  const p={estimates:[{status:'approved',amount_usd:0.1},{status:'approved',amount_usd:'0.20'},{status:'pending',amount_usd:500},{status:'declined',amount_usd:9}],payments:[{amount_usd:0.05},{amount_usd:0.35}]};
  assert.deepEqual(totals(p),{agreed:30,paid:40,balance:-10});
});
test('progress comes from the most recent update',()=>{
  const u=(happened_on,progress,created_at)=>({happened_on,progress,created_at});
  assert.equal(arrange({updates:[u('2026-12-01',10,'1'),u('2026-12-09',50,'2'),u('2026-12-09',55,'3')],payments:[],estimates:[],media:[],suggestions:[]}).progress,55);
});
test('an expired session is renewed once and a rejected one asks to sign in',async()=>{
  const box={v:JSON.stringify({access:'old',refresh:'r1',until:0})},storage={getItem:()=>box.v,setItem:(k,v)=>{box.v=v;},removeItem:()=>{box.v=null;}};
  let renewals=0,valid=true;
  const store=liveStore('https://x','pk',{storage,fetcher:async(url,o)=>{
    if(url.includes('refresh_token')){renewals++;return valid?Response.json({access_token:'new',refresh_token:'r2',expires_in:3600,user:{id:client}}):Response.json({},{status:400});}
    assert.equal(o.headers.Authorization,'Bearer new');return Response.json([]);
  }});
  await Promise.all([store.role(),store.projects()]);
  assert.equal(renewals,1);
  box.v=JSON.stringify({access:'old',refresh:'r1',until:0});valid=false;
  const other=liveStore('https://x','pk',{storage,fetcher:async()=>Response.json({},{status:400})});
  await assert.rejects(other.role(),{code:'signin'});
  assert.equal(other.signedIn(),false);assert.equal(box.v,null);
});
test('the sample shows a client one project and the team all of them',async()=>{
  const s=sampleStore(a=>a);
  assert.equal((await s.projects()).length,1);assert.equal(await s.project('kitchen'),null);
  s.view(true);assert.equal((await s.projects()).length,2);
  // The owner can try out the screen of someone who only has progress.
  s.view(true,(await s.team())[1]);const [p]=await s.projects();
  assert.deepEqual([p.progress,p.payments.length,p.estimates.length,p.access],[65,0,0,null]);
});
test('materials warn when they run out or reach their minimum, and tools never do',()=>{
  const low=(quantity,minimum,kind='material')=>isLow({kind,quantity,minimum});
  assert.deepEqual([low(3,3),low(4,3),low(0,null),low(1,null),low(0,0),low(0,5,'tool')],[true,false,true,false,true,false]);
});
test('storage positions read like spreadsheet cells and must fit the room',()=>{
  const size={letters:3,numbers:12};
  assert.equal(cleanSpot(' b-3 '),'B3');
  assert.deepEqual(['A1','C12','D1','A13','A0','3B','AA1',''].map(s=>spotFits(s,size)),[true,true,false,false,false,false,false,false]);
});
test('the sample inventory stays hidden from the client view and never goes below zero',async()=>{
  const s=sampleStore(a=>a);assert.deepEqual(await s.inventory(),[]);
  s.view(true);const [item]=(await s.inventory()).filter(i=>i.kind==='material');
  assert.equal((await s.move(item,-99)).quantity,0);
});
test('a stock change the database refuses is reported',async()=>{
  const storage={getItem:()=>JSON.stringify({access:'a',refresh:'r',until:Date.now()+1e6}),setItem(){},removeItem(){}},row={id:'i1',quantity:3};
  const store=rows=>liveStore('https://x','pk',{storage,fetcher:async(u,o)=>{assert.deepEqual(JSON.parse(o.body),{p_id:'i1',p_change:1});return Response.json(rows);}});
  assert.deepEqual(await store([row]).move(row,1),row);
  await assert.rejects(store([]).move(row,1),{code:'failed'});
});
const boss={user_id:'00000000-0000-4000-8000-00000000000a',name:'',email:'owner@example.com',owner:true,entered:true},helper={user_id:'00000000-0000-4000-8000-00000000000b',name:'Eva',email:'eva@example.com',owner:false,entered:false};
async function invite(body,{team=[boss,helper],users=200,staff=201,token='caller',origin=site}={}){
  const calls=[],fetcher=async(u,o)=>{
    const path=u.replace(url,'');calls.push({path,method:o.method,auth:o.headers.Authorization,body:o.body&&JSON.parse(o.body)});
    if(path==='/rest/v1/rpc/fr_team')return Response.json(team||{},{status:team?200:401});
    if(path==='/auth/v1/admin/users')return Response.json({id:client},{status:users});
    if(path==='/rest/v1/fr_staff')return new Response(null,{status:staff});
    if(path==='/auth/v1/admin/generate_link')return Response.json({hashed_token:'hash'});
    if(path==='/auth/v1/admin/users/'+client)return Response.json({});
    throw Error(path);
  };
  const r=await staffHandler({readEnv:env,url,key:'pk',fetcher})(new Request(site+'/api/fixright-portal-staff',{method:'POST',headers:{origin,...(token&&{Authorization:'Bearer '+token})},body:JSON.stringify(body)}));
  return {status:r.status,data:await r.json(),calls};
}
test('the owner gets a password link for a new administrator and for one already added',async()=>{
  const a=await invite({name:' Eva ',email:'EVA@Example.com ',parts:['pagos','avances','pagos']});
  assert.deepEqual([a.status,a.data],[200,{status:'ok',token:'hash'}]);
  assert.equal(a.calls[0].auth,'Bearer caller');
  assert.deepEqual(a.calls.find(c=>c.path.endsWith('fr_staff')).body,{user_id:client,name:'Eva',role:'admin',parts:['avances','pagos']});
  assert.deepEqual(a.calls.at(-1).body,{type:'recovery',email:'eva@example.com'});
  const b=await invite({user:helper.user_id});
  assert.equal(b.status,200);assert.deepEqual(b.calls.map(c=>c.path.split('/').pop()),['fr_team','generate_link']);
});
test('nobody else can create administrators, and the owner’s own account gets no link',async()=>{
  const person={name:'Eva',email:'eva@example.com',parts:['avances']};
  for(const [body,options,status,calls] of [[person,{team:[]},403,1],[person,{team:null},401,1],[person,{token:''},401,0],[person,{origin:'https://other.test'},403,0],[{user:boss.user_id},{},400,1],[{user:client},{},400,1],[{user:'x'},{},400,0],[{...person,name:''},{},400,0],[{...person,email:'eva'},{},400,0],[{...person,parts:[]},{},400,0],[{...person,parts:undefined},{},400,0],[{...person,parts:['avances','todo']},{},400,0],[person,{users:422},409,2]]){
    const r=await invite(body,options);assert.equal(r.status,status);assert.equal(r.calls.length,calls);
  }
  const failed=await invite(person,{staff:500});
  assert.equal(failed.status,502);assert.deepEqual([failed.calls.at(-1).method,failed.calls.at(-1).path],['DELETE','/auth/v1/admin/users/'+client]);
});
test('the page, the invitation and the database name the same parts',async()=>{
  const list=text=>[...text.matchAll(/'(\w+)'/g)].map(m=>m[1]);
  const sql=await readFile(new URL('../fixright-home-renovations/supabase/permisos.sql',import.meta.url),'utf8');
  assert.deepEqual(list(sql.match(/check\(parts <@ array\[(.*?)\]/)[1]),PARTS);
  assert.deepEqual(cleanStaff({name:'Eva',email:'eva@example.com',parts:PARTS}).parts,PARTS);
});
test('an invitation is used once even if the first password is rejected',async()=>{
  const box={},storage={getItem:()=>null,setItem:(k,v)=>{box.v=v;},removeItem:()=>{}},seen=[];let weak=true;
  const store=liveStore('https://x','pk',{storage,fetcher:async(u,o)=>{
    seen.push(u.split('/').pop());
    if(u.endsWith('/verify'))return Response.json({access_token:'new',refresh_token:'r',expires_in:3600});
    assert.equal(o.headers.Authorization,'Bearer new');return Response.json({},{status:weak?422:200});
  }});
  await assert.rejects(store.choosePassword('hash','1234567890'),{code:'weak'});assert.equal(store.signedIn(),false);
  weak=false;await store.choosePassword('hash','otra clave larga');
  assert.equal(store.signedIn(),true);assert.deepEqual(seen,['verify','user','user']);
  await assert.rejects(liveStore('https://x','pk',{storage,fetcher:async()=>Response.json({},{status:403})}).choosePassword('old','x'),{code:'link'});
});
test('an estimate adds its lines to the cent and takes the discount off',()=>{
  assert.deepEqual(quoteTotals([{quantity:12.5,price:4.33},{quantity:1,price:300}],'10'),{subtotal:35413,discount:1000,total:34413});
  assert.deepEqual(quoteTotals([{quantity:1.15,price:1.1}],''),{subtotal:127,discount:0,total:127});
});
test('the sample hides a draft from the client until it is shown',async()=>{
  const s=sampleStore(a=>a);s.view(true);
  const e=await s.save('estimates',{project_id:'bath',title:'Q',items:[{description:'x',quantity:1,unit:'',price:5}],amount_usd:5,status:'draft',issued_on:'2026-12-30'});
  const seen=async()=>{s.view(false);const p=await s.project('bath');s.view(true);return p.estimates.some(x=>x.id===e.id);};
  assert.equal(await seen(),false);
  await s.save('estimates',{id:e.id,status:'pending'});
  assert.equal(await seen(),true);
});
test('a flooring estimate turns measurements and answers into lines',()=>{
  const rooms=[{long_ft:'12',long_in:'6',wide_ft:'10',wide_in:''},{long_ft:'5',long_in:'',wide_ft:'3',wide_in:''}],es=(a,b)=>b;
  assert.deepEqual(floorSize(rooms),{area:140,border:61});
  const no={floor:'vinyl',product:'',buyer:'client',waste:'10',material_price:'',install_price:'2',under:'no',remove:'no',level:'no',furniture:'no',base:'no',base_feet:'61',base_price:'',edges:'no',stairs:'no'};
  assert.deepEqual(floorLines(no,rooms,'piso',es),[{description:'Instalación: piso',quantity:140,unit:'sq ft',price:2}]);
  const all=floorLines({...no,buyer:'fixright',material_price:'3.5',under:'yes',under_price:'0.5',remove:'yes',remove_price:'1',level:'yes',level_price:'200',furniture:'yes',furniture_price:'50',base:'new',base_price:'4',edges:'yes',edges_count:'2',edges_price:'25',stairs:'yes',stairs_count:'13',stairs_price:'60'},rooms,'piso',es);
  assert.deepEqual(all.map(i=>[i.quantity,i.price]),[[154,3.5],[140,2],[140,1],[140,0.5],[1,200],[61,4],[2,25],[13,60],[1,50]]);
  assert.equal(quoteTotals(all,0).total,(539+280+140+70+200+244+50+780+50)*100);
});
test('the estimate PDF keeps Spanish text and gets a safe file name',()=>{
  assert.equal(printable('Año “nuevo” — 12 × $4.50 ¿sí? 🏠\n2″'),'Año “nuevo” — 12 × $4.50 ¿sí? \n2"');
  assert.equal(fileName(['Estimado','','Peña/B: "x"']),'Estimado - Pena B x.pdf');
});
