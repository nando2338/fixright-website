// Suggests project addresses while the customer types, in the estimate form and in the chat.
// If the service fails, everything keeps working by hand.
(()=>{
const style=document.createElement('style');
style.textContent=`.address-search{position:relative}
.address-panel{background:#fff;color:#102b40;border:1px solid #9faebb;border-radius:8px;box-shadow:0 10px 24px #102b4033;overflow:hidden;text-align:left}
.address-search .address-panel{position:absolute;z-index:5;left:0;right:0;top:100%}
.address-panel.in-chat{margin:.4rem 0}
.address-panel ul{list-style:none;margin:0;padding:0;max-height:18rem;overflow-y:auto}
.address-panel.in-chat ul{max-height:11.5rem}
.address-panel li{margin:0;padding:.6rem .75rem;cursor:pointer;border-bottom:1px solid #e6ebef;overflow-wrap:anywhere;font-size:.95rem;line-height:1.35}
.address-panel li small{display:block;color:#4b6476;font-size:.82rem}
.address-panel li:hover,.address-panel li[aria-selected=true]{background:#e3edf4}
.address-panel>p{margin:0;padding:.35rem .75rem;font-size:.72rem}.address-panel>p a{display:inline;margin:0;color:#4b6476;font-weight:400}
.address-panel>.address-hint{padding:.6rem .75rem;font-size:.9rem;color:#4b6476}
.address-status{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}`;
document.head.append(style);
const t=(en,es)=>document.documentElement.lang==='es'?es:en;
const cache=new Map();
let count=0,off=false,failures=0;
// queryOf: text to look up, or '' for none. choose: what to do with the picked address.
// filled: true when the browser already completed the address. hints: tell the customer when it is searching or found nothing.
function attach({input,place,queryOf,choose,className='',filled=()=>false,hints=false}){
  const id='address'+(++count),panel=document.createElement('div'),list=document.createElement('ul'),credit=document.createElement('p'),hint=document.createElement('p'),status=document.createElement('p');
  panel.className='address-panel '+className;panel.hidden=true;list.id=id;list.setAttribute('role','listbox');
  credit.innerHTML='<a href="https://www.geoapify.com/" target="_blank" rel="noopener">Powered by Geoapify</a> · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a>';
  status.className='address-status';status.setAttribute('role','status');
  hint.className='address-hint';hint.hidden=true;panel.append(list,hint,credit);place(panel,status);
  // The browser's own address list would cover ours.
  input.autocomplete='off';
  for(const [k,v] of Object.entries({role:'combobox','aria-autocomplete':'list','aria-expanded':'false','aria-controls':id}))input.setAttribute(k,v);
  let timer,version=0,items=[],active=-1;
  function close(){version++;clearTimeout(timer);panel.hidden=true;hint.hidden=true;credit.hidden=false;items=[];active=-1;list.replaceChildren();status.textContent='';input.setAttribute('aria-expanded','false');input.removeAttribute('aria-activedescendant');}
  function tell(text){close();if(!hints)return;hint.textContent=text;hint.hidden=false;credit.hidden=true;panel.hidden=false;status.textContent=text;}
  function mark(i){
    active=i;
    [...list.children].forEach((o,n)=>o.setAttribute('aria-selected',String(n===i)));
    if(i<0)input.removeAttribute('aria-activedescendant');else{input.setAttribute('aria-activedescendant',list.children[i].id);list.children[i].scrollIntoView({block:'nearest'});}
  }
  function pick(i){const s=items[i];close();choose(s);}
  function show(found){
    if(!found.length){tell(t('No matches yet. Keep typing, or enter the address by hand.','Todavía no hay coincidencias. Sigue escribiendo o pon la dirección a mano.'));return;}
    hint.hidden=true;credit.hidden=false;
    items=found;
    list.setAttribute('aria-label',t('Suggested addresses','Direcciones sugeridas'));
    list.replaceChildren(...items.map((s,i)=>{
      const o=document.createElement('li'),town=document.createElement('small');
      o.id=id+'-'+i;o.setAttribute('role','option');
      town.textContent=s.city+', '+s.state+(s.zip?' '+s.zip:'');
      o.append(s.street,town);
      o.addEventListener('click',()=>pick(i));
      return o;
    }));
    mark(-1);panel.hidden=false;input.setAttribute('aria-expanded','true');
    status.textContent=t(items.length+' suggested addresses. Use the arrow keys to choose.',items.length+' direcciones sugeridas. Usa las flechas para elegir.');
  }
  async function search(query){
    const key=query.toLowerCase();
    if(cache.has(key)){show(cache.get(key));return;}
    if(!items.length)tell(t('Searching addresses…','Buscando direcciones…'));
    const mine=++version,controller=new AbortController(),limit=setTimeout(()=>controller.abort(),12000);
    try{
      const r=await fetch('/api/fixright-address',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({query}),signal:controller.signal});
      if(r.status===503||r.status===404)off=true;
      if(!r.ok)throw Error();
      const found=(await r.json()).suggestions;
      if(!Array.isArray(found))throw Error();
      failures=0;if(found.length)cache.set(key,found);
      if(mine===version&&document.activeElement===input)show(found);
    }catch{
      if(++failures>=3)off=true;
      if(mine===version)close();
    }finally{clearTimeout(limit);}
  }
  input.addEventListener('input',e=>{
    clearTimeout(timer);version++;
    const query=queryOf(input.value).replace(/\s+/g,' ').trim();
    if(off||query.length<4||!/\p{L}{2}/u.test(query)){close();return;}
    const typed=!!e.inputType;
    timer=setTimeout(()=>{if(typed||!filled())search(query);else close();},300);
  });
  input.addEventListener('keydown',e=>{
    if(panel.hidden||!items.length||e.isComposing)return;
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();const n=items.length,step=e.key==='ArrowDown'?1:-1;mark(active<0?(step>0?0:n-1):(active+step+n)%n);}
    else if(e.key==='Enter'&&active>=0){e.preventDefault();pick(active);}
    else if(e.key==='Escape'){e.preventDefault();close();}
  });
  // Keep focus in the field while the customer taps an option.
  panel.addEventListener('mousedown',e=>{if(!e.target.closest('a'))e.preventDefault();});
  for(const el of [input,panel])el.addEventListener('focusout',e=>{if(e.relatedTarget!==input&&!panel.contains(e.relatedTarget))close();});
  input.form?.addEventListener('submit',close);
  document.querySelector('#lang')?.addEventListener('click',close);
}
// In the chat, only the answer to a question about the address is looked up, starting at the house number.
function chat(input,lastQuestion){
  const found=v=>/direcci[oó]n|address|ubicaci[oó]n|located|location|\bzip\b/i.test(lastQuestion())?/\d{1,6}[a-z]?\s+\p{L}.*/iu.exec(v):null;
  attach({input,className:'in-chat',place:(...els)=>input.form.before(...els),queryOf:v=>found(v)?.[0]||'',choose:s=>{
    const at=found(input.value)?.index??0;
    input.value=(input.value.slice(0,at)+[s.street,s.city,(s.state+' '+s.zip).trim()].join(', ')).slice(0,input.maxLength>0?input.maxLength:500);
    input.focus();
  }});
}
window.FixRightAddress={chat};
const form=document.querySelector('#quote'),street=form?.elements.street;
if(street)attach({input:street,hints:true,filled:()=>!!form.elements.zip.value,place:(...els)=>{const box=document.createElement('div'),label=street.closest('label');box.className='address-search';label.before(box);box.append(label,...els);},queryOf:v=>v,choose:s=>{
  for(const k of ['street','city','state','zip']){form.elements[k].value=s[k];form.elements[k].dispatchEvent(new Event('change',{bubbles:true}));}
  form.elements[s.zip?'unit':'zip'].focus();
}});
const question=document.querySelector('#chatForm #question');
if(question)chat(question,()=>[...document.querySelectorAll('#transcript .bubble.bot')].pop()?.textContent||'');
})();
