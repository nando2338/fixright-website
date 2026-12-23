import { createSign } from 'node:crypto';
const required=(env,k)=>{const v=env(k);if(!v)throw Error('missing configuration');return v;};
async function json(url,init={}){
  const r=await fetch(url,{...init,signal:AbortSignal.timeout(7000),redirect:'error'});
  const data=await r.json().catch(()=>null);
  if(!r.ok){const e=Error('external request failed');e.code=data?.code;e.status=r.status;throw e;}
  if(data===null)throw Error('invalid external response');
  return data;
}
// Short-lived locks in Netlify Blobs. The calendar is the record of booked visits;
// a lock only stops two web requests from taking the same slot at the same moment.
const HALF=1800000;
const cells=(start,end)=>{const keys=[];for(let t=Date.parse(start);t<Date.parse(end);t+=HALF)keys.push('slot/'+new Date(t).toISOString());return keys;};
export function blobLocks(blobs){
  const read=key=>blobs.get(key,{type:'json',consistency:'strong'});
  const free=async row=>{for(const k of cells(row.slot_start,row.slot_end))if((await read(k))?.request_id===row.request_id)await blobs.delete(k);};
  return {
    get:async id=>await read('request/'+id)||null,
    async reserve(row){
      if(!(await blobs.setJSON('request/'+row.request_id,row,{onlyIfNew:true})).modified)return 'duplicate';
      for(const k of cells(row.slot_start,row.slot_end))
        if(!(await blobs.setJSON(k,{request_id:row.request_id},{onlyIfNew:true})).modified){
          await free(row);await blobs.delete('request/'+row.request_id);return 'conflict';
        }
      return 'reserved';
    },
    async transition(id,from,to){
      const row=await read('request/'+id);
      if(row?.state!==from)return false;
      if(to==='released')await blobs.delete('request/'+id);
      else await blobs.setJSON('request/'+id,{...row,state:to});
      // An uncertain write keeps its slot blocked until a person checks the calendar.
      if(to!=='uncertain')await free(row);
      return true;
    },
    async busy(start,end){
      const found=await Promise.all(cells(start,end).map(async k=>await read(k)?k.slice(5):null));
      return found.filter(Boolean).map(t=>({start:t,end:new Date(Date.parse(t)+HALF).toISOString()}));
    }
  };
}
export function googleCalendar(env){
  const id=required(env,'FIXRIGHT_GOOGLE_CALENDAR_ID');
  if(!id.endsWith('@group.calendar.google.com'))throw Error('dedicated calendar required');
  const account=JSON.parse(required(env,'FIXRIGHT_GOOGLE_SERVICE_ACCOUNT'));
  if(!account.client_email||!account.private_key)throw Error('invalid service account');
  let token;
  async function authorization(){
    if(!token){
      const part=x=>Buffer.from(JSON.stringify(x)).toString('base64url'),iat=Math.floor(Date.now()/1000);
      const unsigned=part({alg:'RS256',typ:'JWT'})+'.'+part({iss:account.client_email,scope:'https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/calendar.freebusy',aud:'https://oauth2.googleapis.com/token',iat,exp:iat+600});
      const assertion=unsigned+'.'+createSign('RSA-SHA256').update(unsigned).sign(account.private_key,'base64url');
      const data=await json('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion})});
      if(typeof data.access_token!=='string'||!data.access_token)throw Error('missing access token');token=data.access_token;
    }
    return {Authorization:'Bearer '+token,'Content-Type':'application/json'};
  }
  return {
    async busy(start,end){
      const data=await json('https://www.googleapis.com/calendar/v3/freeBusy',{method:'POST',headers:await authorization(),body:JSON.stringify({timeMin:start,timeMax:end,timeZone:'America/New_York',items:[{id}]})});
      const result=data.calendars?.[id];
      if(!result||result.errors?.length||!Array.isArray(result.busy)||Date.parse(data.timeMin)!==Date.parse(start)||Date.parse(data.timeMax)!==Date.parse(end))throw Error('incomplete calendar result');
      return result.busy;
    },
    async create(event){return json('https://www.googleapis.com/calendar/v3/calendars/'+encodeURIComponent(id)+'/events?sendUpdates=none',{method:'POST',headers:await authorization(),body:JSON.stringify(event)});}
  };
}
