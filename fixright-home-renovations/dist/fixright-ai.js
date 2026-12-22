(() => {
  async function ask(message,lang,assistant,history=[]){
    // Only use explicit dates; never infer a customer date or invent availability.
    const match=message.match(/\b(20\d{2}-\d{2}-\d{2})\b/g);
    const schedule=/\b(visit|appointment|available|availability|schedule|book|visita|cita|disponib\w*|agenda\w*|reserv\w*|horario)\b/i.test(message)||(/^20\d{2}-\d{2}-\d{2}$/.test(message.trim()));
    if(schedule&&match?.length===1){
      const es=lang==='es',date=match[0];
      try {
        const r=await fetch('/api/fixright-booking',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'availability',date}),signal:AbortSignal.timeout(18000)});
        const j=await r.json();
        if(r.status===503&&j.status==='pending'&&j.reason==='disabled')return es?'Con gusto revisaremos tu solicitud para el '+date+'. Atendemos de lunes a viernes, de 9 a. m. a 5 p. m. (Atlanta). Envíanos tu horario preferido en el formulario y el equipo confirmará la disponibilidad.':'We would be happy to review your visit request for '+date+'. We work Monday through Friday, 9 AM to 5 PM (Atlanta). Send your preferred time through the form and our team will confirm availability.';
        if(!r.ok||j.status!=='available'||j.date!==date||!Array.isArray(j.slots)||!j.slots.every(t=>/^\d{2}:\d{2}$/.test(t)))throw Error('unavailable');
        const labels=j.slots.map(t=>{const [h,m]=t.split(':');return (Number(h)%12||12)+':'+m+(Number(h)<12?(es?' a. m.':' AM'):(es?' p. m.':' PM'));});
        if(!labels.length)return es?'No encontré horarios libres para el '+date+'. Elige otra fecha o envía una solicitud para revisión.':'I did not find open times for '+date+'. Choose another date or send a request for review.';
        return es?'Para el '+date+' figuran estos horarios libres ahora (Atlanta): '+labels.join(', ')+'. Puedes elegir uno en el formulario de visita. Todavía no hay una cita reservada.':'For '+date+', these times are currently open (Atlanta): '+labels.join(', ')+'. Choose one in the visit form. No appointment is booked yet.';
      }catch{return es?'No pude comprobar la agenda en este momento. Puedes enviar tu solicitud de visita para revisión; no hay una cita confirmada.':'I could not verify the calendar right now. You can send a visit request for review; no appointment is confirmed.';}
    }
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),22000);
    try{
      const r=await fetch('/api/fixright-chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({message:message.slice(0,500),lang,assistant,history:history.slice(-8)}),signal:controller.signal});
      if(!r.ok)throw Error(r.status===429?'rate-limit':'unavailable');
      const j=await r.json();
      if(j.source!=='ai'||typeof j.reply!=='string'||!j.reply.trim())throw Error('unavailable');
      return j.reply;
    }finally{clearTimeout(timer)}
  }
  function mountReception(root,lang){
    const es=lang==='es',tr=(a,b)=>es?b:a;
    const section=document.createElement('section'),article=document.createElement('article'),aside=document.createElement('aside');article.className='call';section.append(article,aside);root.replaceChildren(section);
    const title=document.createElement('h1');title.textContent=tr('Talk to FixRight','Habla con FixRight');article.append(title);
    const select=document.createElement('select');select.setAttribute('aria-label',tr('Choose your AI assistant','Elige tu asistente IA'));
    ['Luna','Toby'].forEach(x=>{const o=new Option(x,x);select.append(o);});article.append(select);
    const mascot=document.createElement('img');mascot.width=100;mascot.height=100;mascot.alt='Luna';mascot.src='fixright-dog-spot.svg';article.append(mascot);
    const output=document.createElement('p');output.className='bubble';output.setAttribute('role','status');output.setAttribute('aria-live','polite');output.textContent=tr('Hello, I am Luna. How can I help with your renovation?','Hola, soy Luna. ¿Cómo puedo ayudarte con tu remodelación?');article.append(output);
    const listen=document.createElement('button');listen.type='button';listen.textContent=tr('Read answer aloud','Escuchar respuesta');listen.onclick=()=>{if(!window.speechSynthesis||!window.SpeechSynthesisUtterance)return;window.speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(output.textContent);u.lang=es?'es-US':'en-US';window.speechSynthesis.speak(u);};article.append(listen);
    const form=document.createElement('form'),label=document.createElement('label'),input=document.createElement('textarea'),button=document.createElement('button');label.textContent=tr('Your message','Tu mensaje');input.required=true;input.maxLength=500;input.rows=3;label.append(input);button.type='submit';button.className='primary';button.textContent=tr('Send to assistant','Enviar al asistente');form.append(label,button);aside.append(form);
    const link=document.createElement('a');link.href='/estimate';link.className='btn';link.textContent=tr('Request a visit or estimate','Solicitar visita o estimado');aside.append(link);
    const privacy=document.createElement('p');privacy.textContent=tr('AI-powered chat with optional device speech. No telephone or microphone connection. Do not share addresses, contact, payment or access details here. Use the estimate form. Visits need confirmation.','Chat con IA y lectura opcional del dispositivo. No conectado a teléfono ni micrófono. No compartas direcciones, datos de contacto, pagos ni códigos aquí. Usa el formulario. Las visitas requieren confirmación.');aside.append(privacy);
    const history=[];let selection=0;
    select.onchange=()=>{selection++;history.length=0;mascot.alt=select.value;mascot.src='fixright-dog-'+(select.value==='Luna'?'spot':'gold')+'.svg';output.textContent=tr('Hi, I am ','Hola, soy ')+select.value+'. '+tr('How can I help?','¿En qué te ayudo?');};
    form.onsubmit=async e=>{e.preventDefault();const q=input.value.trim();if(!q||button.disabled)return;const version=selection,name=select.value;input.value='';button.disabled=true;select.disabled=true;output.textContent=tr('Thinking…','Pensando…');try{const answer=await ask(q,lang,name,history);if(root.isConnected&&version===selection){output.textContent=answer;history.push({role:'user',content:q},{role:'assistant',content:answer});}}catch{output.textContent=tr('AI is temporarily unavailable. Please use the estimate form or call (786) 956-7489.','La IA no está disponible temporalmente. Usa el formulario o llama al (786) 956-7489.');}finally{button.disabled=false;select.disabled=false;}};
  }
  window.FixRightAI={ask,mountReception};
})();
