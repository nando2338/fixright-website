import { createHmac, timingSafeEqual } from 'node:crypto';
export function verify(raw, signature, key, now = Date.now()) {
  const m = /^v=(\d{13}),d=([a-f0-9]{64})$/i.exec(signature ?? '');
  if (!key || !m || Math.abs(now - Number(m[1])) > 300_000) return false;
  const actual = createHmac('sha256', key).update(raw).update(m[1]).digest();
  return timingSafeEqual(actual, Buffer.from(m[2], 'hex'));
}
const safe = (s, max = 1000) => typeof s === 'string' ? s.replace(/[\x00-\x1f\x7f]/g,' ').trim().slice(0,max) : '';
const known = (s,n) => /^(unknown|not provided|n\/a|none|desconocido|no proporcionado|no disponible)$/i.test(s.trim()) ? '' : safe(s,n);
const fields = ['Request Type','Name','Callback Number','Email','Project Address','Service','Scope','Preferred Date and Time','Alternative Date','Preferred Contact Method','Language','Consent'];
function extract(s) {
  const re = new RegExp('(?:^|,\\s*|;\\s*|\\n)(' + fields.join('|') + '):\\s*','gi');
  const found = [...s.matchAll(re)];
  const out = {};
  for (let i=0;i<found.length;i++) {
    const m=found[i];
    out[m[1].toLowerCase()] = s.slice(m.index+m[0].length,found[i+1]?.index ?? s.length).trim();
  }
  return out;
}
export function mapCall(payload,{agent,number,ignored=[]}={}) {
  const c = payload?.call;
  if (payload?.event !== 'call_analyzed' || !agent || !number || c?.agent_id !== agent || c?.call_type !== 'phone_call' || c?.direction !== 'inbound' || c?.to_number !== number || c?.call_status !== 'ended' || !/^call_[a-z0-9]{12,80}$/i.test(c?.call_id ?? '') || ignored.includes(c.call_id)) return null;
  const report = c.call_analysis?.custom_analysis_data?.fixright_visit_request;
  const testEvidence = [report,c.call_analysis?.call_summary, ...(Array.isArray(c.transcript_object)?c.transcript_object.filter(x=>x?.role==='user').map(x=>x.content):[])].filter(x=>typeof x==='string').join(' ');
  if (/automated twilio|trunking verification system/i.test(testEvidence)) return null;
  if (/\b(internal test|prueba interna|test call)\b/i.test(testEvidence)) {
    return {id:c.call_id,fields:{'form-name':'fixright-estimates','bot-field':'',name:'PRUEBA INTERNA Luna',request_type:'Estimate inquiry',phone:'',email:'',street:'',unit:'',city:'',state:'',zip:'',service:'Other',work:'PRUEBA INTERNA de notificación telefónica. ID: '+c.call_id+'. No es un cliente real. No contactar ni agendar.',visit_date:'',alternate_date:'',visit_window:'',language:'es',timezone:'America/New_York',contact_consent:''}};
  }
  if (typeof report !== 'string' || !report.trim() || report.length > 16000) return null;
  const d = extract(report);
  const type = d['request type'] ?? '';
  // A report must explicitly describe a commercial request; never forward automated tests or unsupported contacts.
  if (!/\b(estimate|quote|visit|appointment|estimado|presupuesto|cotizaci[oó]n|visita|cita|callback|devoluci[oó]n)\b/i.test(type) || /\b(internal test|prueba interna|test call|automated twilio)\b/i.test(report+' '+(c.call_analysis?.call_summary??''))) return null;
  const consent = /^\s*(yes|sí|si|true)\b/i.test(d.consent ?? '');
  // Without affirmative consent, keep only a generic alert and the call reference.
  const email = consent ? known(d.email??'',150) : '';
  const phone = consent ? known(d['callback number']??'',30) : '';
  const name = consent ? known(d.name??'',100) : '';
  const address = consent ? known(d['project address']??'',300) : '';
  const service = consent ? known(d.service??'',100) : '';
  const scope = consent ? known(d.scope??'',350) : '';
  const preferred = consent ? known(d['preferred date and time']??'',100) : '';
  const alternate = consent ? known(d['alternative date']??'',100) : '';
  const contact = consent ? known(d['preferred contact method']??'',30) : '';
  const lang = /spanish|español/i.test(d.language??'') ? 'es' : 'en';
  const method = /email|correo/i.test(contact)?'Email':/text|sms|mensaje/i.test(contact)?'Text':/phone|llamada/i.test(contact)?'Phone':'';
  const text = ['Origen: Luna (llamada telefónica). ID: '+c.call_id, 'Tipo: '+safe(type,100), 'Estado: revisión manual; no hay visita ni precio confirmados.', consent?'Consentimiento: sí.':'Consentimiento no confirmado: revisar en Retell sin contactar.', ...(consent ? ['Trabajo: '+(scope||'No indicado'),'Dirección dictada: '+(address||'No indicada'),'Horario solicitado: '+(preferred||'No indicado'),'Alternativa: '+(alternate||'No indicada'),'Verificar teléfono, correo y dirección antes de contactar.'] : [])].join('\n');
  return {id:c.call_id, fields:{'form-name':'fixright-estimates','bot-field':'', 'request_type':'Estimate inquiry',name,phone,email:/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)?email:'',contact_method:method,street:address,unit:'',city:'',state:'',zip:'',service,work:text,visit_date:'',visit_window:'',alternate_date:'',language:lang,timezone:'America/New_York',contact_consent:consent?'Yes':''}};
}
export async function handle(req,{key,store,submit,agent,number,ignored,testOnly=true,enabled=true,now=Date.now()}) {
  const respond=(status,msg)=>new Response(msg??null,{status,headers:{'Cache-Control':'no-store','Content-Type':'text/plain'}});
  if (req.method!=='POST') return respond(405,'Method not allowed');
  if (!key || !agent || !number || !enabled) return respond(503,'Inactive');
  const raw=await req.text();
  if (raw.length>2_000_000) return respond(413,'Too large');
  if (!verify(raw,req.headers.get('x-retell-signature'),key,now)) return respond(401,'Unauthorized');
  let payload;try{payload=JSON.parse(raw)}catch{return respond(400,'Invalid JSON')}
  const lead=mapCall(payload,{agent,number,ignored});
  if(!lead)return respond(204);
  if(testOnly && lead.fields.name!=='PRUEBA INTERNA Luna')return respond(204);
  try {
    // Atomic creation; a retry cannot create another form submission. Ambiguous outcomes are retained for manual reconciliation.
    const claimed=await store.setJSON(lead.id,{status:'dispatching',at:new Date(now).toISOString()},{onlyIfNew:true});
    if(!claimed.modified){const existing=await store.get(lead.id,{type:'json',consistency:'strong'});return existing?.status==='submitted'?respond(204):respond(409,'Pending reconciliation');}
    try{await submit(lead.fields);await store.setJSON(lead.id,{status:'submitted',at:new Date(now).toISOString()});return respond(204);}
    catch{await store.setJSON(lead.id,{status:'uncertain',at:new Date(now).toISOString()});console.warn('Luna delivery needs reconciliation',lead.id);return respond(503,'Pending reconciliation');}
  }catch{console.warn('Luna storage unavailable',lead.id);return respond(503,'Unavailable');}
}
