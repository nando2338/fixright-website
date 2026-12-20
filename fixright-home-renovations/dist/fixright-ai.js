(() => {
  async function ask(message,lang,assistant,history=[]){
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
    form.onsubmit=async e=>{e.preventDefault();const q=input.value.trim();if(!q||button.disabled)return;const version=selection,name=select.value;input.value='';button.disabled=true;select.disabled=true;output.textContent=tr('Thinking…','Pensando…');try{const answer=await ask(q,lang,name,history);if(root.isConnected&&version===selection){output.textContent=answer;history.push({role:'user',content:q},{role:'assistant',content:answer});}}catch{output.textContent=tr('AI is temporarily unavailable. Please use the estimate form or call (770) 402-6784.','La IA no está disponible temporalmente. Usa el formulario o llama al (770) 402-6784.');}finally{button.disabled=false;select.disabled=false;}};
  }
  window.FixRightAI={ask,mountReception};
})();