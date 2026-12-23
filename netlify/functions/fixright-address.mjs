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
    if(!query)return reply(200,{status:'ok',suggestions:[]});
    try{return reply(200,{status:'ok',suggestions:await suggest(query,key,fetcher)});}catch{return reply(502,{status:'failed'});}
  };
}
export default createHandler();
