import { timingSafeEqual } from 'node:crypto';
import { availability, book } from '../lib/booking.mjs';
import { calendarEnabled } from '../lib/booking-gate.mjs';
import { googleCalendar } from '../lib/booking-adapters.mjs';
import { lockStore, requestServices } from '../lib/request-delivery.mjs';
import { visitActions } from '../lib/chat-visit.mjs';

const reply=(status,data)=>Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const env=k=>globalThis.Netlify?.env?.get(k)??process.env[k];
const authorized=(req,secret)=>{
  if(!secret||secret.length<32)return false;
  const actual=Buffer.from(req.headers.get('authorization')||''),wanted=Buffer.from('Bearer '+secret);
  return actual.length===wanted.length&&timingSafeEqual(actual,wanted);
};
export const config={path:'/api/fixright-booking',method:'POST',rateLimit:{action:'rate_limit',windowLimit:12,windowSize:60,aggregateBy:['ip','domain']}};
export function createHandler({readEnv=env,makeStore=(_,context)=>lockStore(context),makeCalendar=googleCalendar,services=requestServices}={}){
  return async (req,context)=>{
    if(req.method!=='POST')return reply(405,{status:'invalid'});
    if(!req.headers.get('content-type')?.includes('application/json'))return reply(415,{status:'invalid'});
    let body;
    try{const raw=await req.text();if(raw.length>10000)return reply(413,{status:'invalid'});body=JSON.parse(raw);if(!body||typeof body!=='object'||Array.isArray(body))throw Error();}catch{return reply(400,{status:'invalid'});}
    if(!['availability','book','request'].includes(body.action))return reply(400,{status:'invalid'});
    if(body.action==='book'&&!authorized(req,readEnv('FIXRIGHT_BOOKING_TOKEN')))return reply(401,{status:'invalid'});
    if(!calendarEnabled(readEnv,context))return reply(503,{status:'pending',reason:'disabled'});
    if(body.action==='book'&&readEnv('FIXRIGHT_BOOKING_ENABLED')!=='true')return reply(503,{status:'pending',reason:'disabled'});
    // Website form: same checks and single-booking rules as the chat.
    if(body.action==='request'){
      const origin=req.headers.get('origin');
      if(origin!==new URL(req.url).origin||body.website)return reply(403,{status:'invalid'});
      const ready=services(readEnv,context);
      if(!ready.canBook)return reply(503,{status:'pending',reason:'disabled'});
      const actions=visitActions({...ready,conversation:body.request_id,language:body.language==='es'?'es':'en',origin:'formulario de la página',contact:{phone:String(body.phone||''),email:String(body.email||'')}});
      const r=await actions.submit_request({kind:'visit',name:body.name,address:body.address,service:body.service,work:body.work,date:body.date,time:body.time,customer_confirmed:body.consent===true});
      return reply({confirmed:200,received:200,preview:200,unavailable:409,failed:503}[r.status]||400,{status:r.status});
    }
    const digestSecret=readEnv('FIXRIGHT_BOOKING_DIGEST_SECRET');
    if(body.action==='book'&&(!digestSecret||digestSecret.length<32))return reply(503,{status:'pending',reason:'configuration'});
    try{
      const store=makeStore(readEnv,context),calendar=makeCalendar(readEnv);
      const data=body.action==='availability'?await availability({date:body.date,store,calendar}):await book({body,store,calendar,digestSecret});
      const code=data.status==='invalid'?400:data.status==='unavailable'?409:data.status==='pending'?503:200;
      return reply(code,data);
    }catch{return reply(503,{status:'pending',reason:'configuration'});}
  };
}
export default createHandler();
