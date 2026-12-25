import { cleanQuery, suggest } from '../lib/address-suggest.mjs';

const reply=(status,data)=>Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const env=k=>globalThis.Netlify?.env?.get(k)??process.env[k];
export const config={path:'/api/fixright-address',method:'POST',rateLimit:{action:'rate_limit',windowLimit:60,windowSize:60,aggregateBy:['ip','domain']}};
export function createHandler({readEnv=env,fetcher}={}){
  return async req=>{
    if(req.method!=='POST')return reply(405,{status:'invalid'});
    if(req.headers.get('origin')!==new URL(req.url).origin)return reply(403,{status:'invalid'});
    let query;
    try{const raw=await req.text();if(raw.length>1000)return reply(413,{status:'invalid'});query=cleanQuery(JSON.parse(raw)?.query);}catch{return reply(400,{status:'invalid'});}
    const key=readEnv('FIXRIGHT_GEOAPIFY_KEY');
    if(!key)return reply(503,{status:'disabled'});
    // Temporary comparison, only in deploy previews; removed before merging.
    if(new URL(req.url).searchParams.get('compare')&&new URL(req.url).hostname.startsWith('deploy-preview-')){
      const near='proximity:-84.1,34.0',rect='rect:-85.3,33.05,-83.3,34.6',street=query.replace(/^\d+\s+/,'');
      const V={rect:['autocomplete',{text:query,filter:rect,bias:near}],us:['autocomplete',{text:query,filter:'countrycode:us',bias:near}],circle:['autocomplete',{text:query,filter:'circle:-84.2,33.95,95000',bias:near}],nobias:['autocomplete',{text:query,filter:rect}],usga:['autocomplete',{text:query+', GA',filter:'countrycode:us',bias:near}],street:['autocomplete',{text:street,type:'street',filter:rect,bias:near}],search:['search',{text:query,filter:rect,bias:near}],searchga:['search',{text:query+', GA',filter:'countrycode:us',bias:near}]};
      const out={};
      for(const [k,[path,q]] of Object.entries(V)){const t=Date.now();try{const r=await fetch('https://api.geoapify.com/v1/geocode/'+path+'?'+new URLSearchParams({...q,limit:'10',format:'json',lang:'en',apiKey:key}),{signal:AbortSignal.timeout(5000)});const d=await r.json();out[k]=r.status+' '+(Date.now()-t)+'ms '+(d.results||[]).slice(0,2).map(x=>[x.result_type,x.housenumber,x.street,x.city].join(',')).join('|');}catch(e){out[k]=e.name+' '+(Date.now()-t);}}
      return reply(200,out);
    }
    if(!query)return reply(200,{status:'ok',suggestions:[]});
    try{return reply(200,{status:'ok',suggestions:await suggest(query,key,fetcher)});}catch{return reply(502,{status:'failed'});}
  };
}
export default createHandler();
