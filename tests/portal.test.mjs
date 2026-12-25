import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHandler} from '../netlify/functions/fixright-portal-access.mjs';
import {cleanRequest} from '../netlify/lib/portal-access.mjs';
import {totals,arrange,liveStore,sampleStore} from '../fixright-home-renovations/dist/portal-data.js';
const staff='00000000-0000-4000-8000-00000000000a',client='00000000-0000-4000-8000-0000000000c1',project='11111111-1111-4111-8111-111111111111';
const site='https://fixrightga.com',env=k=>({FIXRIGHT_SUPABASE_URL:'https://x.supabase.co/',FIXRIGHT_SUPABASE_SECRET_KEY:'secret-key'})[k];
const ask=(handler,{body={email:' Client@Example.com ',project},token='user-token',origin=site}={})=>handler(new Request(site+'/api/fixright-portal-access',{method:'POST',headers:{origin,...(token&&{authorization:'Bearer '+token})},body:JSON.stringify(body)}));
function supabase({user=staff,exists=false,projects=[{id:project}]}={}){
  const calls=[];
  const fetcher=async(url,o)=>{
    const path=url.replace('https://x.supabase.co',''),body=o.body&&JSON.parse(o.body);calls.push({path,body,auth:o.headers.Authorization});
    if(path==='/auth/v1/user')return user?Response.json({id:user}):Response.json({},{status:401});
    if(path.startsWith('/rest/v1/fr_staff'))return Response.json(path.endsWith(staff)?[{user_id:staff}]:[]);
    if(path.startsWith('/rest/v1/fr_projects'))return Response.json(projects);
    if(path==='/auth/v1/admin/generate_link')return exists&&body.type==='invite'?Response.json({},{status:422}):Response.json({id:client,hashed_token:'hash'});
    if(path.startsWith('/rest/v1/fr_members'))return new Response(null,{status:201});
    throw Error(path);
  };
  return {calls,fetcher,changed:()=>calls.some(c=>/generate_link|fr_members/.test(c.path))};
}
test('the team gets a private link and the client is tied to that project only',async()=>{
  const s=supabase(),r=await ask(createHandler({readEnv:env,fetcher:s.fetcher})),text=await r.text();
  assert.equal(r.status,200);
  assert.equal(JSON.parse(text).link,site+'/portal.html#access=hash&type=invite');
  assert(!text.includes('secret-key'));
  assert.equal(s.calls[0].auth,'Bearer user-token');
  assert.deepEqual(s.calls.at(-1).body,{project_id:project,user_id:client,email:'client@example.com'});
});
test('a client with an account gets a link to choose a new password',async()=>{
  const s=supabase({exists:true});
  assert.match((await (await ask(createHandler({readEnv:env,fetcher:s.fetcher}))).json()).link,/type=recovery$/);
});
test('clients, strangers and other sites cannot create access',async()=>{
  for(const [options,request,status] of [[{user:client},{},403],[{user:null},{},401],[{},{token:''},401],[{},{origin:'https://other.test'},403],[{projects:[]},{},400],[{},{body:{email:'bad',project}},400]]){
    const s=supabase(options);
    assert.equal((await ask(createHandler({readEnv:env,fetcher:s.fetcher}),request)).status,status);
    assert(!s.changed());
  }
  assert.equal((await ask(createHandler({readEnv:()=>undefined}))).status,503);
  assert.equal(cleanRequest({email:'a@b.co',project:project+'&x=1'}),null);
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
