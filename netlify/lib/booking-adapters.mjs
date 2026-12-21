const required=(env,k)=>{const v=env(k);if(!v)throw Error('missing configuration');return v;};
async function json(url,init={}){
  const r=await fetch(url,{...init,signal:AbortSignal.timeout(7000),redirect:'error'});
  const data=await r.json().catch(()=>null);
  if(!r.ok){const e=Error('external request failed');e.code=data?.code;e.status=r.status;throw e;}
  if(data===null)throw Error('invalid external response');
  return data;
}
export function database(env){
  const url=new URL(required(env,'FIXRIGHT_BOOKING_SUPABASE_URL'));
  if(url.protocol!=='https:'||!/^([a-z0-9-]+)\.supabase\.co$/.test(url.hostname)||url.port||url.username||url.password||url.pathname!=='/'||url.search||url.hash)throw Error('invalid DB URL');
  const key=required(env,'FIXRIGHT_BOOKING_SUPABASE_SECRET');
  if(!key.startsWith('sb_secret_')&&!key.startsWith('eyJ'))throw Error('invalid DB credential');
  const base=url.origin+'/rest/v1/fixright_booking_slots';
  const headers={apikey:key,'Content-Type':'application/json',...(key.startsWith('eyJ')?{Authorization:'Bearer '+key}:{})};
  const request=(query='',init={})=>json(base+query,{...init,headers:{...headers,...init.headers}});
  const byId=id=>'?request_id=eq.'+encodeURIComponent(id);
  return {
    async get(id){const r=await request(byId(id)+'&select=request_id,fingerprint,slot_start,slot_end,event_id,state');if(!Array.isArray(r)||r.length>1)throw Error('bad DB response');return r[0]||null;},
    async reserve(row){
      try{const r=await request('?select=request_id,state',{method:'POST',headers:{Prefer:'return=representation'},body:JSON.stringify(row)});if(r?.length!==1||r[0].request_id!==row.request_id||r[0].state!=='holding')throw Error('bad insert response');return 'reserved';}
      catch(e){if(e.code==='23505')return 'duplicate';if(e.code==='23P01')return 'conflict';throw e;}
    },
    async transition(id,from,to){const r=await request(byId(id)+'&state=eq.'+from+'&select=request_id,state',{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({state:to,updated_at:new Date().toISOString()})});return r?.length===1&&r[0].request_id===id&&r[0].state===to;},
    async busy(start,end){
      const q=new URLSearchParams({select:'slot_start,slot_end',state:'in.(holding,confirmed,uncertain)',slot_start:'lt.'+end,slot_end:'gt.'+start,limit:'100'});
      const r=await request('?'+q);
      if(!Array.isArray(r)||r.length>=100)throw Error('incomplete DB response');
      return r.map(x=>({start:x.slot_start,end:x.slot_end}));
    }
  };
}
export function googleCalendar(env){
  const id=required(env,'FIXRIGHT_GOOGLE_CALENDAR_ID');
  if(!id.endsWith('@group.calendar.google.com'))throw Error('dedicated calendar required');
  const clientId=required(env,'FIXRIGHT_GOOGLE_CLIENT_ID');
  const clientSecret=required(env,'FIXRIGHT_GOOGLE_CLIENT_SECRET');
  const refresh=required(env,'FIXRIGHT_GOOGLE_REFRESH_TOKEN');
  let token;
  async function authorization(){
    if(!token){
      const data=await json('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:clientId,client_secret:clientSecret,refresh_token:refresh,grant_type:'refresh_token'})});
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
