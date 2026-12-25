import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHandler} from '../netlify/functions/fixright-portal-login.mjs';
import {totals,arrange,liveStore,sampleStore} from '../fixright-home-renovations/dist/portal-data.js';
const client='00000000-0000-4000-8000-0000000000c1',project='11111111-1111-4111-8111-111111111111';
const site='https://fixrightga.com',env=k=>({FIXRIGHT_SUPABASE_URL:'https://x.supabase.co/',FIXRIGHT_SUPABASE_SECRET_KEY:'secret-key'})[k];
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
  const s=supabase({status:'ok',project,email:null}),r=await enter(createHandler({readEnv:env,fetcher:s.fetcher}));
  assert.equal(r.status,200);
  assert.deepEqual(await r.json(),{status:'ok',session:{access_token:'a',refresh_token:'r',expires_in:3600}});
  assert.deepEqual([s.calls[0].body.p_invoice,s.calls[0].body.p_phone4],['FR-1024','4821']);
  assert(!JSON.stringify(s.calls).includes('203.0.113.9'));
  const member=s.calls.find(c=>c.path.endsWith('fr_members')).body;
  assert.equal(member.project_id,project);assert.equal(member.user_id,client);
  const again=supabase({status:'ok',project,email:'obra-1@clientes.fixrightga.com'});
  await enter(createHandler({readEnv:env,fetcher:again.fetcher}));
  assert.deepEqual(again.paths(),['fr_login','generate_link','verify']);
});
test('wrong, locked and malformed entries never reach the accounts',async()=>{
  for(const [found,request,status,calls] of [[{status:'wrong'},{},401,1],[{status:'locked'},{},429,1],[{},{body:{invoice:'FR-1',phone4:'12'}},400,0],[{},{body:{invoice:'--',phone4:'1234'}},400,0],[{},{origin:'https://other.test'},403,0],[{},{context:{}},502,0]]){
    const s=supabase(found),r=await enter(createHandler({readEnv:env,fetcher:s.fetcher}),request);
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
  await Promise.all([store.isStaff(),store.projects()]);
  assert.equal(renewals,1);
  box.v=JSON.stringify({access:'old',refresh:'r1',until:0});valid=false;
  const other=liveStore('https://x','pk',{storage,fetcher:async()=>Response.json({},{status:400})});
  await assert.rejects(other.isStaff(),{code:'signin'});
  assert.equal(other.signedIn(),false);assert.equal(box.v,null);
});
test('the sample shows a client one project and the team all of them',async()=>{
  const s=sampleStore(a=>a);
  assert.equal((await s.projects()).length,1);assert.equal(await s.project('kitchen'),null);
  s.view(true);assert.equal((await s.projects()).length,2);
});
