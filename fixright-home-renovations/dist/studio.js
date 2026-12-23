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
const quoteForm=document.querySelector('#quote');
if(quoteForm)quoteForm.oninput=()=>document.getElementById('receipt').replaceChildren();
// Phone photos are reduced so five of them fit in Netlify's 8 MB form limit.
async function smallPhoto(file){
 try{
  const image=await createImageBitmap(file),scale=Math.min(1,1600/Math.max(image.width,image.height));
  const canvas=document.createElement('canvas');
  canvas.width=Math.round(image.width*scale);canvas.height=Math.round(image.height*scale);
  canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
  const blob=await new Promise(done=>canvas.toBlob(done,'image/jpeg',.8));
  if(blob&&blob.size<file.size)return new File([blob],file.name.replace(/\.[^.]*$/,'')+'.jpg',{type:'image/jpeg'});
 }catch{} // A format this browser cannot read is sent as it is.
 return file;
}
const application=document.querySelector('#contractor');
if(application){
 const output=document.getElementById('contractor-result'),picker=document.getElementById('work-photos'),button=application.querySelector('[type=submit]');
 const messages={
  sending:()=>txt('Sending your application…','Enviando tu solicitud…'),
  sent:()=>txt('Thank you. We received your application and will contact you if there is a good fit.','Gracias. Recibimos tu solicitud y te contactaremos si hay una oportunidad para ti.'),
  many:()=>txt('Choose no more than five photos.','Elige un máximo de cinco fotos.'),
  type:()=>txt('Choose photos only.','Elige solo fotos.'),
  large:()=>txt('Those photos are too large. Choose fewer photos and try again.','Esas fotos pesan demasiado. Elige menos fotos e intenta de nuevo.'),
  failed:()=>txt('We could not send your application. Please try again or call (786) 956-7489.','No pudimos enviar tu solicitud. Intenta de nuevo o llama al (786) 956-7489.')
 };
 let state='';
 const show=next=>{state=next;output.textContent=state?messages[state]():'';};
 document.getElementById('lang').addEventListener('click',()=>show(state));
 application.addEventListener('input',()=>{if(state!=='sending')show('');});
 application.addEventListener('submit',async e=>{
  e.preventDefault();
  if(button.disabled)return;
  const files=[...picker.files];
  if(files.length>5)return show('many');
  if(files.some(f=>f.type&&!f.type.startsWith('image/')))return show('type');
  button.disabled=true;show('sending');
  try{
   const data=new FormData(application),clean=k=>String(data.get(k)||'').trim();
   data.set('language',lang);
   data.set('subject','FixRight · Solicitud de trabajo: '+clean('name')+' · '+clean('trade'));
   const photos=await Promise.all(files.map(smallPhoto));
   if(photos.reduce((sum,f)=>sum+f.size,0)>7.5*1024*1024)return show('large');
   for(let i=1;i<=5;i++){if(photos[i-1])data.set('photo_'+i,photos[i-1]);else data.delete('photo_'+i);}
   const response=await fetch('/',{method:'POST',body:data,signal:AbortSignal.timeout(45000)});
   if(!response.ok)throw Error('Application not accepted');
   application.reset();show('sent');
  }catch{show('failed');}finally{button.disabled=false;}
 });
}
