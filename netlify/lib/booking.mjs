import { createHash, createHmac } from 'node:crypto';

export const ZONE = 'America/New_York';
const HOUR = 3600000;
const formatter = new Intl.DateTimeFormat('en-CA', {timeZone:ZONE,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const day = ms => formatter.formatToParts(ms).reduce((a,p)=>(a[p.type]=p.value,a),{});
const local = ms => { const p=day(ms); return {date:p.year+'-'+p.month+'-'+p.day, time:p.hour+':'+p.minute}; };
export const uuid = s => typeof s==='string' && /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(s);
const validDate = d => typeof d==='string' && /^20\d{2}-\d{2}-\d{2}$/.test(d) && Number.isFinite(Date.parse(d+'T00:00:00Z')) && new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d;
export function slot(date,time,now=Date.now()){
  if(!validDate(date)||typeof time!=='string'||!/^\d{2}:(00|30)$/.test(time)) return null;
  const [h,m]=time.split(':').map(Number);
  const weekday=new Date(date+'T00:00:00Z').getUTCDay();
  if(weekday===0||weekday===6||h<9||h>16||(h===16&&m!==0))return null;
  // Business hours in New York are unambiguous, including DST transition weeks.
  const guess=Date.parse(date+'T'+time+':00Z');
  const start=[4,5].map(x=>guess+x*HOUR).find(ms=>local(ms).date===date&&local(ms).time===time);
  if(start===undefined||start<=now||start>now+90*24*HOUR)return null;
  return {date,time,start:new Date(start).toISOString(),end:new Date(start+HOUR).toISOString()};
}
export const overlaps=(a,b)=>Date.parse(a.start)<Date.parse(b.end)&&Date.parse(b.start)<Date.parse(a.end);
function checkedRanges(ranges){
  if(!Array.isArray(ranges)||ranges.some(x=>!x||!Number.isFinite(Date.parse(x.start))||!Number.isFinite(Date.parse(x.end))||Date.parse(x.start)>=Date.parse(x.end)))throw Error('invalid availability');
  return ranges;
}
export async function availability({date,store,calendar,now=Date.now()}){
  if(!validDate(date))return {status:'invalid'};
  const slots=[];
  for(let h=9;h<=16;h++) for(const m of [0,30]){
    const s=slot(date,String(h).padStart(2,'0')+':'+String(m).padStart(2,'0'),now);
    if(s)slots.push(s);
  }
  if(!slots.length)return {status:'available',date,slots:[]};
  try{
    const [a,b]=await Promise.all([store.busy(slots[0].start,slots.at(-1).end),calendar.busy(slots[0].start,slots.at(-1).end)]);
    const busy=[...checkedRanges(a),...checkedRanges(b)];
    return {status:'available',date,slots:slots.filter(s=>!busy.some(b=>overlaps(s,b))).map(s=>s.time)};
  }catch{return {status:'pending',reason:'availability_unverified'};}
}
const clean = (s,max,required=false) => typeof s==='string' && s.trim().length<=max && (!required||s.trim()) && !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(s) ? s.trim() : null;
function input(body){
  if(!uuid(body?.request_id))return null;
  const customer={name:clean(body.name,120,true),phone:clean(body.phone,40,true),email:clean(body.email??'',180),address:clean(body.address,400,true),service:clean(body.service,160,true),description:clean(body.description??'',1500)};
  if(Object.values(customer).includes(null)||!/^\+?[0-9 ()\-.]{7,40}$/.test(customer.phone)||(customer.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customer.email)))return null;
  return customer;
}
const pending=reason=>({status:'pending',reason});
const fromRow=(row,fingerprint)=>!row?pending('reservation_unverified'):row.fingerprint!==fingerprint?{status:'invalid',reason:'request_id_reused'}:row.state==='confirmed'?{status:'confirmed',request_id:row.request_id,start:row.slot_start,end:row.slot_end}:row.state==='canceled'?{status:'canceled'}:pending('review_required');
export async function book({body,store,calendar,digestSecret,now=Date.now()}){
  const customer=input(body), s=slot(body?.date,body?.time,now);
  if(!customer||!s)return {status:'invalid',reason:'invalid_request_or_slot'};
  const requestId=body.request_id.toLowerCase();
  const fingerprint=createHmac('sha256',digestSecret).update(JSON.stringify([s.start,customer])).digest('hex');
  const eventId=createHash('sha256').update('fixright-booking:'+requestId).digest('hex');
  const row={request_id:requestId,fingerprint,slot_start:s.start,slot_end:s.end,event_id:eventId,state:'holding'};
  // A DB exclusion constraint, not a read-before-write, serializes all overlapping slots.
  let existing;
  try{
    existing=await store.get(requestId);
    if(existing)return fromRow(existing,fingerprint);
    const lock=await store.reserve(row);
    if(lock==='duplicate')return fromRow(await store.get(requestId),fingerprint);
    if(lock==='conflict'){
      existing=await store.get(requestId);
      return existing?fromRow(existing,fingerprint):{status:'unavailable'};
    }
    if(lock!=='reserved')return pending('reservation_unverified');
  }catch{return pending('reservation_unverified');}
  // We own the reservation lock; no other channel may insert an overlapping lock.
  try{
    const busy=checkedRanges(await calendar.busy(s.start,s.end));
    if(busy.some(b=>overlaps(s,b))){
      await store.transition(requestId,'holding','released');
      return {status:'unavailable'};
    }
  }catch{
    try{await store.transition(requestId,'holding','released');}catch{}
    return pending('availability_unverified');
  }
  try{
    const event=await calendar.create({id:eventId,summary:body.kind==='estimate'?'FixRight | Estimate':'FixRight | Visit',location:customer.address,
      description:['Request: '+requestId,'Name: '+customer.name,'Phone: '+customer.phone,'Email: '+customer.email,'Service: '+customer.service,'Project: '+customer.description,'30 min evaluation + 30 min travel.'].join('\n'),
      start:{dateTime:s.start,timeZone:ZONE},end:{dateTime:s.end,timeZone:ZONE},visibility:'private',transparency:'opaque',extendedProperties:{private:{fixright_request_id:requestId}}});
    if(event.id!==eventId||event.status!=='confirmed'||Date.parse(event.start?.dateTime)!==Date.parse(s.start)||Date.parse(event.end?.dateTime)!==Date.parse(s.end))throw Error('unverified event');
    const saved=await store.transition(requestId,'holding','confirmed');
    if(!saved)throw Error('unverified commit');
    return {status:'confirmed',request_id:requestId,start:s.start,end:s.end};
  }catch{
    // Calendar might have written the event even if the response was lost. Keep
    // the full block; never blindly retry or release it.
    try{await store.transition(requestId,'holding','uncertain');}catch{}
    return pending('calendar_write_unverified');
  }
}
