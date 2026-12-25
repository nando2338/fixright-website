import { createHash } from 'node:crypto';
import { availability, book, slot, uuid, ZONE } from './booking.mjs';

const EMAIL=/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const PHONE=/(?:\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}/g;
export const SERVICES=['Kitchen','Bathroom','Basement','Flooring','Painting and drywall','Wallpaper','Trim and doors','Other'];
// Phone and email never reach the AI provider: it only learns that they were given.
// A six-digit number may be the invoice number that opens a client's project, so it is hidden too.
export const redact=s=>s.replace(EMAIL,'[email provided]').replace(PHONE,'[phone provided]').replace(/(?<![\d$.,-]|\$ )\d{6}(?![\d,-])/g,'[6-digit number hidden]');
export function contactFrom(texts){
  const all=texts.join('\n');
  return {phone:all.match(PHONE)?.at(-1)?.trim()||'',email:all.match(EMAIL)?.at(-1)||''};
}
export const tools=[
  {type:'function',name:'check_availability',strict:true,description:'Look up open visit start times for one date in Atlanta time.',
    parameters:{type:'object',additionalProperties:false,required:['date'],properties:{date:{type:'string',description:'YYYY-MM-DD'}}}},
  {type:'function',name:'submit_request',strict:true,description:'Schedule a home visit or an estimate appointment. Call only after repeating all details and receiving a clear yes. The phone and email are attached automatically.',
    parameters:{type:'object',additionalProperties:false,required:['kind','name','address','service','work','date','time','customer_confirmed'],properties:{
      kind:{type:'string',enum:['visit','estimate'],description:'estimate if the customer asked for an estimate; visit if they asked for a visit'},name:{type:'string'},
      address:{type:'string',description:'Street, unit if any, city, state and ZIP'},
      service:{type:'string',enum:SERVICES},work:{type:'string',description:'Short description of the work'},
      date:{type:['string','null'],description:'YYYY-MM-DD; null only for an estimate when the customer refuses to choose a date'},
      time:{type:['string','null'],description:'24-hour HH:MM on the hour or half hour; null only when date is null'},
      customer_confirmed:{type:'boolean',description:'True only if the customer agreed to the repeated details and to FixRight using them to respond'}}}},
  {type:'function',name:'report_access_problem',strict:true,description:'Leave the team a message about an existing client who cannot get into "Mi obra" / "My project". It does not check, change or unlock anything. The phone and email are attached automatically.',
    parameters:{type:'object',additionalProperties:false,required:['name','problem','customer_confirmed'],properties:{
      name:{type:'string'},problem:{type:'string',description:'What happens when they try to sign in, in one sentence, without invoice numbers or phone digits'},
      customer_confirmed:{type:'boolean',description:'True only if the customer agreed that FixRight contacts them about this'}}}}
];
export function upcomingDays(now=Date.now()){
  const f=new Intl.DateTimeFormat('en-US',{timeZone:ZONE,weekday:'long',year:'numeric',month:'2-digit',day:'2-digit'});
  return Array.from({length:15},(_,i)=>{const p=Object.fromEntries(f.formatToParts(now+i*86400000).map(x=>[x.type,x.value]));return p.weekday+' '+p.year+'-'+p.month+'-'+p.day;});
}
const text=(v,max)=>typeof v==='string'?v.replace(/[\x00-\x1f\x7f]/g,' ').trim().slice(0,max):'';
function stableId(...parts){
  const h=createHash('sha256').update(JSON.stringify(parts)).digest('hex');
  return [h.slice(0,8),h.slice(8,12),h.slice(12,16),h.slice(16,20),h.slice(20,32)].join('-');
}
// store/calendar are null while the calendar is disabled; deliver sends the request to the team.
export function visitActions({conversation,contact,language,store=null,calendar=null,canBook=false,digestSecret,deliver,origin='chat de la página',now=Date.now()}){
  return {
    async check_availability({date}){
      if(!store||!calendar)return {status:'calendar_not_connected',note:'Accept any future weekday start from 09:00 to 16:00 as a preference.'};
      return availability({date,store,calendar,now});
    },
    async submit_request(a){
      const estimate=a.kind==='estimate',visit=!estimate||!!a.date;
      const d={name:text(a.name,100),phone:contact.phone,email:contact.email,address:text(a.address,300),service:SERVICES.includes(a.service)?a.service:'Other',description:text(a.work,1000)};
      const missing=['name','phone','address','description'].filter(k=>!d[k]);
      if(missing.length)return {status:'incomplete',missing};
      if(a.customer_confirmed!==true)return {status:'incomplete',missing:['customer confirmation']};
      if(visit&&!slot(a.date,a.time,now))return {status:'invalid_time',note:'Visits start Monday-Friday, 09:00 to 16:00, on the hour or half hour, within 90 days.'};
      if(!uuid(conversation))return {status:'failed'};
      const id=visit?stableId(conversation,a.date,a.time):stableId(conversation,'estimate',d.phone);
      const when=visit?{date:a.date,time:a.time}:{};
      let booked=false;
      if(visit&&canBook&&store&&calendar){
        const r=await book({body:{request_id:id,kind:a.kind,...when,...d},store,calendar,digestSecret,now});
        if(r.status==='unavailable')return {status:'unavailable'};
        booked=r.status==='confirmed';
      }
      const sent=await deliver(id,{'form-name':'fixright-estimates','bot-field':'',request_type:estimate?'Estimate inquiry':'Visit and estimate',
        name:d.name,phone:d.phone,email:d.email,contact_method:'Phone',street:d.address,unit:'',city:'',state:'',zip:'',service:d.service,
        work:(booked?'CITA YA AGENDADA en el calendario. ':visit?'PENDIENTE: confirmar horario con el cliente. ':'')+'Origen: '+origin+'. '+d.description,
        visit_date:when.date||'',visit_window:when.time||'',alternate_date:'',language,timezone:ZONE,contact_consent:'Yes'});
      if(booked)return {status:'confirmed',...when,...(estimate&&{kind:'estimate'})};
      return {status:sent==='sent'?'received':sent==='preview'?'preview':'failed',visit,...when};
    },
    // Anyone can write in the chat, so this only leaves a message: it never looks up a client.
    async report_access_problem(a){
      const name=text(a.name,100),problem=text(a.problem,500);
      const missing=[!name&&'name',!contact.phone&&'phone',!problem&&'problem'].filter(Boolean);
      if(missing.length)return {status:'incomplete',missing};
      if(a.customer_confirmed!==true)return {status:'incomplete',missing:['customer confirmation']};
      if(!uuid(conversation))return {status:'failed'};
      const sent=await deliver(stableId(conversation,'access',contact.phone),{'form-name':'fixright-estimates','bot-field':'',request_type:'Portal access help',
        name,phone:contact.phone,email:contact.email,contact_method:'Phone',street:'',unit:'',city:'',state:'',zip:'',service:'Other',
        work:'AYUDA PARA ENTRAR A "MI OBRA". Origen: '+origin+'. '+problem+' Antes de dar o cambiar datos, llama al teléfono guardado en el perfil del cliente: el del chat no está comprobado.',
        visit_date:'',visit_window:'',alternate_date:'',language,timezone:ZONE,contact_consent:'Yes'});
      return {status:sent==='sent'?'received':sent==='preview'?'preview':'failed',access:true};
    }
  };
}
// Final outcomes are written by the server, so the AI cannot announce a booking that did not happen.
export function outcomeMessage(r,language){
  const es=language==='es',tr=(en,sp)=>es?sp:en;
  const when=r.date?new Intl.DateTimeFormat(es?'es-US':'en-US',{timeZone:'UTC',weekday:'long',month:'long',day:'numeric',hour:'numeric',minute:'2-digit'}).format(new Date(r.date+'T'+r.time+':00Z')):'';
  if(r.status==='confirmed'&&r.kind==='estimate')return tr(`Your estimate appointment is booked: ${when} (Atlanta time). To change it, call (786) 956-7489.`,`Tu cita para el estimado quedó agendada: ${when} (hora de Atlanta). Para cambiarla, llama al (786) 956-7489.`);
  if(r.status==='confirmed')return tr(`Your visit is booked: ${when} (Atlanta time). To change it, call (786) 956-7489.`,`Tu visita quedó agendada: ${when} (hora de Atlanta). Para cambiarla, llama al (786) 956-7489.`);
  if(r.status==='received'&&r.access)return tr('I left the team a message about your access. They will contact you. If it is urgent, call (786) 956-7489.','Le dejé al equipo un recado sobre tu acceso. Te contactarán. Si es urgente, llama al (786) 956-7489.');
  if(r.status==='received')return r.visit?tr(`I sent your visit request for ${when} (Atlanta time) to our team. They will contact you to confirm the time.`,`Envié al equipo tu solicitud de visita para el ${when} (hora de Atlanta). Te contactarán para confirmar el horario.`):tr('I sent your estimate request to our team. They will contact you.','Envié tu solicitud de estimado al equipo. Te contactarán.');
  if(r.status==='preview')return tr('Test site: everything is complete, but nothing was sent.','Sitio de prueba: los datos están completos, pero no se envió nada.');
  if(r.status==='failed')return tr('I could not save your request. Please call us at (786) 956-7489.','No pude guardar tu solicitud. Llámanos al (786) 956-7489, por favor.');
  return null;
}
export function formDelivery({production,getStore,post}){
  return async (id,fields)=>{
    if(!production)return 'preview';
    try{
      const store=getStore();
      const claim=await store.setJSON(id,{status:'dispatching'},{onlyIfNew:true});
      if(!claim.modified)return (await store.get(id,{type:'json',consistency:'strong'}))?.status==='submitted'?'sent':'failed';
      try{await post(fields);}catch{await store.setJSON(id,{status:'uncertain'});console.warn('Chat request needs reconciliation',id);return 'failed';}
      await store.setJSON(id,{status:'submitted'}).catch(()=>{});
      return 'sent';
    }catch{console.warn('Chat request storage unavailable',id);return 'failed';}
  };
}
// The AI sometimes takes far longer than usual to answer. Asks again when an answer is late
// (or fails) and keeps the first one that arrives. Asking has no side effects: actions run afterwards.
export function firstAnswer(ask,{every=4000,attempts=3,wait=22000}={}){
  return new Promise((resolve,reject)=>{
    const stop=new AbortController();let started=0,failed=0,timer;
    const limit=setTimeout(()=>{if(stop.signal.aborted)return;clearTimeout(timer);reject(Error('AI too slow'));stop.abort();},wait);
    const start=()=>{
      clearTimeout(timer);const n=started++;
      if(started<attempts)timer=setTimeout(start,every);
      Promise.resolve().then(()=>ask(stop.signal,n)).then(r=>{if(stop.signal.aborted)return;clearTimeout(timer);clearTimeout(limit);resolve(r);stop.abort();},e=>{
        if(stop.signal.aborted)return;
        if(++failed===attempts){clearTimeout(limit);reject(e);}else if(failed===started)start();
      });
    };
    start();
  });
}
// Netlify cuts a request after 30 seconds without a reply, so all AI answers together get 22.
export async function converse({create,actions,input,language,deadline=Date.now()+22000}){
  const items=[...input];
  for(let round=0;round<4&&Date.now()<deadline;round++){
    const result=await create(items,round===3,deadline-Date.now());
    const calls=(result.output||[]).filter(x=>x.type==='function_call');
    if(!calls.length){
      // The AI can send the same message twice in one answer; show it once.
      const said=(result.output||[]).filter(x=>x.type==='message').map(m=>(m.content||[]).map(c=>c.text||'').join('').trim()).filter(Boolean);
      return [...new Set(said)].join('\n')||result.output_text?.trim()||'';
    }
    items.push(...result.output);
    for(const call of calls){
      let r;
      try{r=Object.hasOwn(actions,call.name)?await actions[call.name](JSON.parse(call.arguments)):{status:'invalid'};}catch{r={status:'failed'};}
      const final=['submit_request','report_access_problem'].includes(call.name)&&outcomeMessage(r,language);
      if(final)return final;
      items.push({type:'function_call_output',call_id:call.call_id,output:JSON.stringify(r)});
    }
  }
  return '';
}
