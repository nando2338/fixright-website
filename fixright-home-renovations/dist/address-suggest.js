// Suggests project addresses while the customer types. If the service fails, the form keeps working by hand.
(()=>{
const form=document.querySelector('#quote'),street=form.elements.street,list=document.querySelector('#addressList'),panel=document.querySelector('#addressPanel'),status=document.querySelector('#addressStatus');
const cache=new Map();
let timer,version=0,items=[],active=-1,off=false,failures=0;
const t=(en,es)=>document.documentElement.lang==='es'?es:en;
function close(){version++;clearTimeout(timer);panel.hidden=true;items=[];active=-1;list.replaceChildren();status.textContent='';street.setAttribute('aria-expanded','false');street.removeAttribute('aria-activedescendant');}
function mark(i){
  active=i;
  [...list.children].forEach((o,n)=>o.setAttribute('aria-selected',String(n===i)));
  if(i<0)street.removeAttribute('aria-activedescendant');else{street.setAttribute('aria-activedescendant',list.children[i].id);list.children[i].scrollIntoView({block:'nearest'});}
}
function choose(i){
  const s=items[i];
  for(const k of ['street','city','state','zip']){form.elements[k].value=s[k];form.elements[k].dispatchEvent(new Event('change',{bubbles:true}));}
  close();
  form.elements[s.zip?'unit':'zip'].focus();
}
function show(found){
  items=found;
  if(!items.length){close();return;}
  list.setAttribute('aria-label',t('Suggested addresses','Direcciones sugeridas'));
  list.replaceChildren(...items.map((s,i)=>{
    const o=document.createElement('li'),place=document.createElement('small');
    o.id='addressOption'+i;o.setAttribute('role','option');
    place.textContent=s.city+', '+s.state+(s.zip?' '+s.zip:'');
    o.append(s.street,place);
    o.addEventListener('click',()=>choose(i));
    return o;
  }));
  mark(-1);panel.hidden=false;street.setAttribute('aria-expanded','true');
  // Our list replaces the browser's own, so the two do not overlap.
  street.autocomplete='off';
  status.textContent=t(items.length+' suggested addresses. Use the arrow keys to choose.',items.length+' direcciones sugeridas. Usa las flechas para elegir.');
}
async function search(query){
  const mine=++version,key=query.toLowerCase();
  if(cache.has(key)){show(cache.get(key));return;}
  try{
    const r=await fetch('/api/fixright-address',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({query}),signal:AbortSignal.timeout(6000)});
    if(r.status===503||r.status===404)off=true;
    if(!r.ok)throw Error();
    const found=(await r.json()).suggestions;
    if(!Array.isArray(found))throw Error();
    failures=0;cache.set(key,found);
    if(mine===version&&document.activeElement===street)show(found);
  }catch{
    if(++failures>=3)off=true;
    if(mine===version)close();
  }
}
street.addEventListener('input',e=>{
  clearTimeout(timer);version++;
  const query=street.value.replace(/\s+/g,' ').trim();
  // Browser autofill sends no inputType; it already fills every field.
  if(off||!e.inputType||query.length<4||!/\p{L}{2}/u.test(query)){close();return;}
  timer=setTimeout(()=>search(query),300);
});
street.addEventListener('keydown',e=>{
  if(panel.hidden||e.isComposing)return;
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();const n=items.length,step=e.key==='ArrowDown'?1:-1;mark(active<0?(step>0?0:n-1):(active+step+n)%n);}
  else if(e.key==='Enter'&&active>=0){e.preventDefault();choose(active);}
  else if(e.key==='Escape'){e.preventDefault();close();}
});
// Keep focus in the field while the customer taps an option.
panel.addEventListener('mousedown',e=>{if(!e.target.closest('a'))e.preventDefault();});
street.closest('.address-search').addEventListener('focusout',e=>{if(!e.currentTarget.contains(e.relatedTarget))close();});
document.querySelector('#lang').addEventListener('click',close);
})();
