import {test} from 'node:test';
import assert from 'node:assert/strict';
import {cleanQuery,suggest,toSuggestions} from '../netlify/lib/address-suggest.mjs';
import {createHandler} from '../netlify/functions/fixright-address.mjs';
const place=(x={})=>({street:'Peachtree Street Northeast',city:'Atlanta',state_code:'GA',postcode:'30309',housenumber:'1280',...x});
const call=(handler,query,origin='https://fixrightga.com')=>handler(new Request('https://fixrightga.com/api/fixright-address',{method:'POST',headers:{origin},body:JSON.stringify({query})}));
test('a known address fills every field',()=>{
  assert.deepEqual(toSuggestions('1280 peach',[place()]),[{street:'1280 Peachtree Street Northeast',city:'Atlanta',state:'GA',zip:'30309'}]);
});
test('an unknown house number keeps what was typed and leaves the ZIP empty',()=>{
  for(const housenumber of [undefined,'77'])assert.deepEqual(toSuggestions('1282 peach',[place({housenumber})]),[{street:'1282 Peachtree Street Northeast',city:'Atlanta',state:'GA',zip:''}]);
});
test('other states, incomplete places and duplicates are left out',()=>{
  assert.equal(toSuggestions('1280 peach',[place({state_code:'AL'}),place({city:undefined}),place({street:undefined}),null,place(),place()]).length,1);
  assert.deepEqual(toSuggestions('1280 peach',undefined),[]);
});
test('one address written in several ways is shown once, with its ZIP',()=>{
  assert.deepEqual(toSuggestions('1280 peach',[place({housenumber:undefined}),place(),place({street:'Peachtree Street NE'})]).map(s=>s.zip),['30309']);
  assert.equal(toSuggestions('1280 peach',[place(),place({postcode:'30361'})]).length,2);
});
test('short or number-only text is not looked up',()=>{assert.equal(cleanQuery('12 P'),'');assert.equal(cleanQuery('12345'),'');assert.equal(cleanQuery(7),'');assert.equal(cleanQuery(' 12  Oak '),'12 Oak');});
test('when only towns or shops match, streets are searched without the house number',async()=>{
  const urls=[];
  const fetcher=async u=>{const p=new URL(u).searchParams;urls.push(p);return Response.json({results:p.get('type')==='street'?[place({street:'McEver Road',city:'Flowery Branch',housenumber:undefined})]:[{city:'McDonough',state_code:'GA'}]});};
  const r=await (await call(createHandler({readEnv:()=>'k',fetcher}),'6000 Mc')).json();
  assert.equal(r.suggestions[0].street,'6000 McEver Road');assert.equal(urls.length,3);assert.equal(urls[2].get('text'),'Mc');
});
test('an address that only one of the two searches finds is still suggested',async()=>{
  for(const good of ['search','autocomplete'])for(const other of ['empty','error','slow']){
    const fetcher=async u=>new URL(u).pathname.endsWith('/'+good)?Response.json({results:[place()]}):other==='empty'?Response.json({results:[]}):other==='error'?new Response('',{status:500}):new Promise(()=>{});
    assert.equal((await suggest('1280 Peachtree Street','k',fetcher,5)).length,1,good+' '+other);
  }
});
test('streets that start as typed come first',()=>{
  assert.equal(toSuggestions('1280 peach',[place({street:'Oak Street'}),place()])[0].street,'1280 Peachtree Street Northeast');
});
test('the endpoint is off without a key, rejects other sites and hides failures',async()=>{
  let urls=[];
  const fetcher=async u=>{urls.push(new URL(u));return Response.json({results:[place()]});};
  assert.equal((await call(createHandler({readEnv:()=>undefined,fetcher}),'1280 peach')).status,503);
  const on=createHandler({readEnv:()=>'secret-key',fetcher});
  assert.equal((await call(on,'1280 peach','https://other.test')).status,403);
  assert.equal(urls.length,0);
  const r=await call(on,'1280 peach'),body=await r.text();
  assert.equal(r.status,200);assert.equal(JSON.parse(body).suggestions.length,1);assert(!body.includes('secret-key'));
  assert.equal(urls[0].searchParams.get('text'),'1280 peach');
  assert.equal((await call(createHandler({readEnv:()=>'k',fetcher:async()=>{throw Error('down');}}),'1280 peach')).status,502);
});
