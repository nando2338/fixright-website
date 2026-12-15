const menuButton=document.getElementById('menu');
menuButton.onclick=()=>menuButton.setAttribute('aria-expanded',document.querySelector('header nav').classList.toggle('open'));
let frame=0;
function slide(delta){
 const pictures=[63,122,150,101];
 frame=(frame+delta+pictures.length)%pictures.length;
 document.querySelector('.mast img').src='work'+pictures[frame]+'.webp';
 document.querySelectorAll('.pager label').forEach((el,i)=>el.hidden=i!==frame);
}
const box=document.querySelector('dialog');
for(const link of document.querySelectorAll('.portfolio a')){
 link.onclick=e=>{
 if(e.ctrlKey||e.metaKey||e.shiftKey)return;
 e.preventDefault();
 box.querySelector('img').src=link.href;
 box.querySelector('p').textContent=link.innerText.replace('→','');
 box.showModal();
 };
}
box.onclick=e=>{if(e.target===box)box.close()};
const callPopup=document.getElementById('contactBox');
document.querySelector('.phone-fab').onclick=e=>{e.preventDefault();callPopup.showModal()};
callPopup.onclick=e=>{if(e.target===callPopup)callPopup.close()};
const application=document.querySelector('#contractor'),requestForm=application||document.querySelector('#quote');
if(requestForm){
 const output=document.getElementById(application?'contractor-result':'receipt');
 output.className='outbound';
 let previews=[];
 requestForm.oninput=()=>{output.replaceChildren();previews.forEach(u=>URL.revokeObjectURL(u));previews=[]};
 requestForm.onsubmit=e=>{
 e.preventDefault();requestForm.oninput();
 const files=[...requestForm.querySelector('[type=file]').files];
 if(files.length>5){output.textContent=txt('Choose up to five photos.','Elige hasta cinco fotos.');return}
 const data=new FormData(requestForm),get=k=>String(data.get(k)||'').trim();
 const body=(application?[txt('Subcontractor application','Solicitud de subcontratista'),get('name'),get('company'),get('email'),get('phone'),get('trade'),get('area'),get('availability'),get('experience')]:[txt('Estimate request','Solicitud de cotización'),get('name'),get('phone'),get('street'),get('unit'),get('city')+', '+get('state')+' '+get('zip'),get('work'),get('time')]).filter(Boolean).join('\n');
 output.textContent=body+'\n\n';
 for(const file of files){if(!file.type.startsWith('image/'))continue;let img=new Image();img.src=URL.createObjectURL(file);previews.push(img.src);img.alt=file.name;output.append(img)}
 output.append(document.createElement('br'),txt('Review before sending. Attach any photos manually in Messages.','Revisa el texto antes de enviarlo. Adjunta las fotos manualmente en Mensajes.'));
 const sms=document.createElement('a');sms.href='sms:+17869567489'+(/iPad|iPhone/.test(navigator.userAgent)?'&':'?')+'body='+encodeURIComponent(body);sms.textContent=txt('Open Messages','Abrir Mensajes');output.append(sms);
 const copy=document.createElement('button');copy.type='button';copy.textContent=txt('Copy text','Copiar texto');copy.onclick=async()=>{try{await navigator.clipboard.writeText(body);copy.textContent=txt('Copied','Copiado')}catch{copy.textContent=txt('Select the text above to copy','Selecciona el texto de arriba para copiarlo')}};output.append(copy);
 output.scrollIntoView({block:'center'})
 };
}
