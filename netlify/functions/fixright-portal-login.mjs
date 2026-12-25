import { projectURL } from '../../fixright-home-renovations/dist/portal-config.js';
import { cleanLogin, login } from '../lib/portal-login.mjs';

const reply=(status,data)=>Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const env=k=>globalThis.Netlify?.env?.get(k)??process.env[k];
export const config={path:'/api/fixright-portal-login',method:'POST',rateLimit:{action:'rate_limit',windowLimit:15,windowSize:60,aggregateBy:['ip','domain']}};
const CODES={ok:200,wrong:401,locked:429};
export function createHandler({readEnv=env,url=projectURL,fetcher}={}){
  return async(req,context)=>{
    if(req.method!=='POST')return reply(405,{status:'invalid'});
    if(req.headers.get('origin')!==new URL(req.url).origin)return reply(403,{status:'invalid'});
    const secret=readEnv('FIXRIGHT_SUPABASE_SECRET_KEY');
    if(!url||!secret)return reply(503,{status:'disabled'});
    let input;
    try{const raw=await req.text();if(raw.length>500)return reply(413,{status:'invalid'});input=cleanLogin(JSON.parse(raw));}catch{return reply(400,{status:'invalid'});}
    if(!input)return reply(400,{status:'invalid'});
    // Without an address the per-connection limit could not work, so nobody gets in.
    if(!context?.ip)return reply(502,{status:'failed'});
    try{const r=await login({...input,ip:context.ip,url,secret,fetcher});return reply(CODES[r.status],r);}
    catch(e){console.error('fixright-portal-login',e.message);return reply(502,{status:'failed'});}
  };
}
export default createHandler();
