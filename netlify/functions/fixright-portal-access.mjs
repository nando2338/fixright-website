import { cleanRequest, createAccess } from '../lib/portal-access.mjs';

const reply=(status,data)=>Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const env=k=>globalThis.Netlify?.env?.get(k)??process.env[k];
export const config={path:'/api/fixright-portal-access',method:'POST',rateLimit:{action:'rate_limit',windowLimit:20,windowSize:60,aggregateBy:['ip','domain']}};
const CODES={ok:200,signin:401,forbidden:403,invalid:400};
export function createHandler({readEnv=env,fetcher}={}){
  return async req=>{
    if(req.method!=='POST')return reply(405,{status:'invalid'});
    const origin=new URL(req.url).origin;
    if(req.headers.get('origin')!==origin)return reply(403,{status:'invalid'});
    const url=readEnv('FIXRIGHT_SUPABASE_URL')?.replace(/\/+$/,''),secret=readEnv('FIXRIGHT_SUPABASE_SECRET_KEY');
    if(!url||!secret)return reply(503,{status:'disabled'});
    const token=/^Bearer (\S+)$/.exec(req.headers.get('authorization')||'')?.[1];
    if(!token)return reply(401,{status:'signin'});
    let input;
    try{const raw=await req.text();if(raw.length>1000)return reply(413,{status:'invalid'});input=cleanRequest(JSON.parse(raw));}catch{return reply(400,{status:'invalid'});}
    if(!input)return reply(400,{status:'invalid'});
    try{
      const made=await createAccess({...input,token,url,secret,fetcher});
      // The token travels after "#", so it never reaches server logs.
      return reply(CODES[made.status],made.status==='ok'?{status:'ok',link:origin+'/portal.html#'+new URLSearchParams({access:made.token,type:made.type})}:made);
    }catch(e){console.error('fixright-portal-access',e.message);return reply(502,{status:'failed'});}
  };
}
export default createHandler();
