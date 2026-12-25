import { projectURL, publishableKey } from '../../fixright-home-renovations/dist/portal-config.js';
import { cleanStaff, staffLink } from '../lib/portal-staff.mjs';

const reply=(status,data)=>Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const env=k=>globalThis.Netlify?.env?.get(k)??process.env[k];
export const config={path:'/api/fixright-portal-staff',method:'POST',rateLimit:{action:'rate_limit',windowLimit:15,windowSize:60,aggregateBy:['ip','domain']}};
const CODES={ok:200,invalid:400,signin:401,forbidden:403,taken:409};
export function createHandler({readEnv=env,url=projectURL,key=publishableKey,fetcher}={}){
  return async req=>{
    if(req.method!=='POST')return reply(405,{status:'invalid'});
    if(req.headers.get('origin')!==new URL(req.url).origin)return reply(403,{status:'invalid'});
    const secret=readEnv('FIXRIGHT_SUPABASE_SECRET_KEY');
    if(!url||!secret)return reply(503,{status:'disabled'});
    const token=req.headers.get('authorization')?.match(/^Bearer (\S+)$/)?.[1];
    if(!token)return reply(401,{status:'signin'});
    let input;
    try{const raw=await req.text();if(raw.length>1000)return reply(413,{status:'invalid'});input=cleanStaff(JSON.parse(raw));}catch{}
    if(!input)return reply(400,{status:'invalid'});
    try{const r=await staffLink({...input,token,url,key,secret,fetcher});return reply(CODES[r.status],r);}
    catch(e){console.error('fixright-portal-staff',e.message);return reply(502,{status:'failed'});}
  };
}
export default createHandler();
