// "Mi obra": what each client sees, and the same screens with editing tools for FixRight's team.
import {projectURL,publishableKey} from './portal-config.js';
import {liveStore,sampleStore,totals,PortalError} from './portal-data.js';

// lang, language, txt and smallPhoto come from the page's shared scripts.
const root=document.getElementById('mi-obra');
const live=!!(projectURL&&publishableKey);
const demo=!live||new URLSearchParams(location.search).has('ejemplo');
const store=demo?sampleStore(txt):liveStore(projectURL,publishableKey);
let staff=false,current=null,loadedAt=0,turn=0;

function h(tag,props,...children){
  const n=document.createElement(tag);
  for(const [k,v] of Object.entries(props||{})){
    if(v===undefined||v===null||v===false)continue;
    if(k.startsWith('on'))n.addEventListener(k.slice(2),v);
    else if(k in n&&k!=='list')n[k]=v;
    else n.setAttribute(k,v===true?'':v);
  }
  n.append(...children.flat().filter(c=>c!==null&&c!==undefined&&c!==false));
  return n;
}
const money=c=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(c/100);
const day=d=>d?new Date(d.length===10?d+'T12:00':d).toLocaleDateString(lang==='es'?'es-US':'en-US',{day:'numeric',month:'long',year:'numeric'}):'';
const today=()=>{const d=new Date();return new Date(d-d.getTimezoneOffset()*6e4).toISOString().slice(0,10);};
const PROJECT={planning:()=>txt('Planning','En preparación'),active:()=>txt('In progress','En obra'),paused:()=>txt('Paused','En pausa'),done:()=>txt('Finished','Terminada')};
const ESTIMATE={pending:()=>txt('Awaiting approval','Por aprobar'),approved:()=>txt('Approved','Aprobado'),declined:()=>txt('Declined','No aprobado')};
const SUGGESTION={new:()=>txt('Sent','Enviada'),reviewing:()=>txt('Under review','En revisión'),accepted:()=>txt('Accepted','Aceptada'),declined:()=>txt('Not possible','No es posible')};
const METHOD={cash:()=>txt('Cash','Efectivo'),check:()=>txt('Check','Cheque'),zelle:()=>'Zelle',card:()=>txt('Card','Tarjeta'),transfer:()=>txt('Bank transfer','Transferencia'),other:()=>txt('Other','Otro')};
const choices=x=>Object.entries(x).map(([value,label])=>[value,label()]);
const ERRORS={
  network:()=>txt('No connection. Check your internet and try again.','Sin conexión. Revisa tu internet e intenta de nuevo.'),
  credentials:()=>txt('The email or password is not correct.','El correo o la contraseña no son correctos.'),
  link:()=>txt('This link has expired or was already used. Ask FixRight for a new one.','Este enlace venció o ya se usó. Pídele uno nuevo a FixRight.'),
  password:()=>txt('Choose a different password with at least 10 characters.','Elige otra contraseña de al menos 10 caracteres.'),
  large:()=>txt('That file is larger than 50 MB. Shorten the video or record it in lower quality.','Ese archivo pesa más de 50 MB. Recorta el video o grábalo en menor calidad.'),
  type:()=>txt('That file type cannot be used. Choose JPG photos, MP4 or MOV videos, or a PDF.','Ese tipo de archivo no se puede usar. Elige fotos JPG, videos MP4 o MOV, o un PDF.'),
  disabled:()=>txt('Access links are not set up in Netlify yet.','Los enlaces de acceso aún no están configurados en Netlify.'),
  failed:()=>txt('We could not complete this. Try again.','No se pudo completar. Intenta de nuevo.')
};
const explain=e=>(ERRORS[e instanceof PortalError?e.code:'failed']||ERRORS.failed)();

// Runs one action at a time per form or button and shows what went wrong beside it.
async function run(button,note,job){
  if(button.disabled)return;
  button.disabled=true;note.textContent='';
  try{await job();}
  catch(e){
    if(e.code==='signin')return login();
    if(!(e instanceof PortalError))console.error(e);
    note.textContent=explain(e);note.className='p-note p-bad';
  }finally{button.disabled=false;}
}
function button(label,job,kind='plain'){
  const note=h('span',{className:'p-note',role:'status'});
  const b=h('button',{type:'button',className:'p-btn p-'+kind,onclick:()=>run(b,note,job)},label);
  return h('span',{className:'p-action'},b,note);
}
// fields: {name,label,type,value,options,...input properties}
function form(fields,save,submit,cancel){
  const note=h('p',{className:'p-note',role:'status'}),go=h('button',{type:'submit',className:'p-btn p-main'},submit);
  const f=h('form',{className:'p-form',onsubmit:e=>{
    e.preventDefault();
    run(go,note,()=>{
      const values={};
      for(const {name,type} of fields){const el=f.elements[name];values[name]=type==='file'?[...el.files]:type==='password'?el.value:el.value.trim();}
      return save(values,text=>{note.className='p-note';note.textContent=text;});
    });
  }},fields.map(({name,label,type='text',value='',options,hint,...rest})=>{
    let input;
    if(options)input=h('select',{name,...rest},options.map(([v,text])=>h('option',{value:v,selected:v===value},text)));
    else if(type==='textarea')input=h('textarea',{name,value,...rest});
    else input=h('input',{name,type,...(type==='file'?{}:{value}),...rest});
    return h('label',{},label,input,hint&&h('small',{},hint));
  }),h('div',{className:'p-row'},go,cancel&&h('button',{type:'button',className:'p-btn p-plain',onclick:cancel},txt('Cancel','Cancelar'))),note);
  return f;
}
// A button that opens a form in its place.
function opener(label,build,kind='main'){
  const spot=h('div',{className:'p-opener'}),close=()=>spot.replaceChildren(h('button',{type:'button',className:'p-btn p-'+kind,onclick:()=>{spot.replaceChildren(build(close));spot.querySelector('input,textarea,select')?.focus();}},label));
  close();return spot;
}
const chip=(label,state)=>h('span',{className:'p-chip p-'+state},label);
const empty=text=>h('p',{className:'p-empty'},text);
const show=(...nodes)=>root.replaceChildren(...nodes.flat().filter(Boolean));
const go=hash=>{if(location.hash.slice(1)===hash)route();else location.hash=hash;};

function login(){
  turn++;current=null;
  show(h('h1',{},txt('My project','Mi obra')),
    h('p',{className:'p-lead'},txt('Sign in to see the progress, photos, estimates and payments of your project.','Entra para ver los avances, las fotos, los estimados y los pagos de tu obra.')),
    form([
      {name:'email',label:txt('Email','Correo'),type:'email',required:true,autocomplete:'username'},
      {name:'password',label:txt('Password','Contraseña'),type:'password',required:true,autocomplete:'current-password'}
    ],async v=>{await store.signIn(v.email,v.password);await route();},txt('Sign in','Entrar')),
    h('p',{},txt('First time here, or forgot your password? Ask us for a private link: ','¿Es tu primera vez u olvidaste tu contraseña? Pídenos un enlace privado: '),h('a',{href:'sms:+17869567489'},'(786) 956-7489')),
    h('p',{},h('a',{href:'portal.html?ejemplo'},txt('See a sample project','Ver una obra de ejemplo'))));
}
function welcome(access,type){
  turn++;let used=false;
  show(h('h1',{},txt('Welcome','Te damos la bienvenida')),
    h('p',{className:'p-lead'},txt('Choose the password you will use to see your project.','Elige la contraseña con la que vas a entrar a ver tu obra.')),
    form([{name:'password',label:txt('New password','Contraseña nueva'),type:'password',required:true,minLength:10,autocomplete:'new-password',hint:txt('At least 10 characters.','Al menos 10 caracteres.')}],
      async v=>{
        if(!used){await store.useLink(access,type);used=true;}
        await store.setPassword(v.password);
        history.replaceState(null,'',location.pathname);await route();
      },txt('Save and enter','Guardar y entrar')),
    h('p',{},h('a',{href:'portal.html'},txt('I already have a password','Ya tengo contraseña'))));
}
function topBar(){
  if(demo){
    const as=(on,label)=>h('button',{type:'button',className:'p-switch','aria-pressed':String(staff===on),onclick:()=>{store.view(on);go('');}},label);
    return h('div',{className:'p-demo'},h('p',{},h('strong',{},txt('Sample project. ','Obra de ejemplo. ')),txt('The names and amounts are invented and nothing is saved.','Los nombres y montos son inventados y nada se guarda.')),
      h('div',{className:'p-row'},as(false,txt('Client view','Vista del cliente')),as(true,txt('FixRight view','Vista de FixRight'))));
  }
  return h('div',{className:'p-bar'},h('span',{},staff?txt('FixRight team','Equipo FixRight'):''),button(txt('Sign out','Salir'),async()=>{await store.signOut();history.replaceState(null,'',location.pathname);login();}));
}
function progress(value){
  return h('div',{className:'p-progress'},h('div',{className:'p-track',role:'progressbar','aria-label':txt('Project progress','Avance de la obra'),'aria-valuenow':String(value),'aria-valuemin':'0','aria-valuemax':'100'},h('span',{style:'width:'+value+'%'})),h('strong',{},value+'%'));
}
const projectFields=(p={})=>[
  {name:'title',label:txt('Project name','Nombre de la obra'),value:p.title,required:true,maxLength:140},
  {name:'address',label:txt('Address','Dirección'),value:p.address,maxLength:200},
  {name:'status',label:txt('Status','Estado'),value:p.status||'active',options:choices(PROJECT)},
  {name:'start_date',label:txt('Start date','Fecha de inicio'),type:'date',value:p.start_date||''},
  {name:'target_date',label:txt('Expected finish','Entrega estimada'),type:'date',value:p.target_date||''}
];
const datesOrNull=v=>({...v,start_date:v.start_date||null,target_date:v.target_date||null});

function list(projects){
  show(topBar(),h('h1',{},staff?txt('Projects','Obras'):txt('My projects','Mis obras')),
    staff&&opener(txt('New project','Nueva obra'),close=>form(projectFields(),async v=>{const p=await store.save('projects',datesOrNull(v));go('obra/'+p.id+'/acceso');},txt('Create project','Crear obra'),close)),
    projects.length?h('ul',{className:'p-list'},projects.map(p=>{
      const t=totals(p);
      return h('li',{},h('a',{className:'p-project',href:'#obra/'+p.id},
        h('span',{className:'p-row'},h('strong',{},p.title),chip(PROJECT[p.status](),p.status),staff&&p.unread>0&&chip(p.unread+' '+txt(p.unread===1?'new suggestion':'new suggestions',p.unread===1?'sugerencia nueva':'sugerencias nuevas'),'new')),
        p.address&&h('span',{className:'p-dim'},p.address),progress(p.progress),
        t.agreed>0&&h('span',{className:'p-dim'},txt('Balance: ','Balance: ')+money(t.balance))));
    })):empty(staff?txt('Create your first project to begin.','Crea tu primera obra para empezar.'):txt('Your account does not have a project yet. Call us at (786) 956-7489.','Tu cuenta todavía no tiene una obra. Llámanos al (786) 956-7489.')));
}

const reload=()=>route();
const erase=(kind,row,question)=>button(txt('Delete','Borrar'),async()=>{if(!confirm(question))return;await store.remove(kind,row);await reload();});
const tools=(...items)=>staff&&h('div',{className:'p-row p-tools'},items);
const editor=(build)=>opener(txt('Edit','Editar'),build,'plain');

const fileField=(accept,extra)=>({name:'files',type:'file',accept,...extra});
async function sendFiles(p,files,update,tell,caption=''){
  let failed=null;
  for(const [i,original] of files.entries()){
    const place=files.length>1?' ('+(i+1)+'/'+files.length+')':'';
    try{
      tell(txt('Uploading','Subiendo')+place+'…');
      const file=original.type.startsWith('image/')?await smallPhoto(original):original;
      const path=await store.upload(p.id,file,n=>tell(txt('Uploading','Subiendo')+place+' '+Math.round(n*100)+'%'));
      try{await store.save('media',{project_id:p.id,update_id:update,kind:file.type.startsWith('video/')?'video':'photo',path,caption});}
      catch(e){await store.removeFiles([path]).catch(()=>{});throw e;}
    }catch(e){if(e.code==='signin')throw e;failed=e;}
  }
  return failed;
}
function picture(m){
  const label=m.caption||txt('Project photo','Foto de la obra');
  if(!m.url)return empty(txt('This file could not be loaded.','No se pudo cargar este archivo.'));
  if(m.kind==='video')return h('video',{src:m.url,controls:true,preload:'metadata',playsInline:true,'aria-label':m.caption||txt('Project video','Video de la obra')});
  return h('button',{type:'button',className:'p-photo','aria-label':txt('Enlarge: ','Ampliar: ')+label,onclick:()=>{
    const box=document.querySelector('dialog');box.querySelector('img').src=m.url;box.querySelector('img').alt=label;box.querySelector('p').textContent=m.caption;box.showModal();
  }},h('img',{src:m.url,alt:label,loading:'lazy'}));
}
const TABS={
  avances:{label:()=>txt('Progress','Avances'),draw(p){
    const fields=(u={})=>[
      {name:'happened_on',label:txt('Date','Fecha'),type:'date',value:u.happened_on||today(),required:true},
      {name:'progress',label:txt('Overall progress (%)','Avance total de la obra (%)'),type:'number',min:0,max:100,step:1,inputMode:'numeric',value:String(u.progress??p.progress),required:true},
      {name:'note',label:txt('What was done and what comes next','Qué se hizo y qué sigue'),type:'textarea',value:u.note,required:true,maxLength:2000}];
    return [
      staff&&opener(txt('Add progress','Agregar avance'),close=>form([...fields(),fileField('image/*,video/mp4,video/quicktime,video/webm',{label:txt('Photos and videos','Fotos y videos'),multiple:true,hint:txt('Up to 50 MB per video.','Hasta 50 MB por video.')})],
        async({files,...v},tell)=>{
          const u=await store.save('updates',{project_id:p.id,...v,progress:+v.progress});
          const failed=await sendFiles(p,files,u.id,tell);
          await reload();
          if(failed)root.querySelector('.p-body')?.prepend(h('p',{className:'p-note p-bad',role:'alert'},txt('The progress was saved, but not every file. ','El avance se guardó, pero no todos los archivos. ')+explain(failed)));
        },txt('Publish progress','Publicar avance'),close)),
      p.updates.length?h('ol',{className:'p-updates'},p.updates.map(u=>{
        const files=p.media.filter(m=>m.update_id===u.id);
        return h('li',{},h('div',{className:'p-row'},h('strong',{},day(u.happened_on)),h('span',{className:'p-dim'},u.progress+'%')),h('p',{className:'p-text'},u.note),
          files.length>0&&h('div',{className:'p-gallery'},files.map(m=>h('figure',{},picture(m)))),
          tools(editor(close=>form(fields(u),async v=>{await store.save('updates',{id:u.id,...v,progress:+v.progress});await reload();},txt('Save','Guardar'),close)),erase('updates',u,txt('Delete this progress entry? Its photos stay in the gallery.','¿Borrar este avance? Sus fotos se quedan en la galería.'))));
      })):empty(txt('There is no progress to show yet. Each update will appear here.','Aún no hay avances. Aquí aparecerá cada novedad de la obra.'))];
  }},
  fotos:{label:()=>txt('Photos and videos','Fotos y videos'),draw:p=>[
    staff&&opener(txt('Upload photos or videos','Subir fotos o videos'),close=>form([fileField('image/*,video/mp4,video/quicktime,video/webm',{label:txt('Files','Archivos'),multiple:true,required:true,hint:txt('Up to 50 MB per video.','Hasta 50 MB por video.')}),{name:'caption',label:txt('Description (optional)','Descripción (opcional)'),maxLength:200}],
      async(v,tell)=>{const failed=await sendFiles(p,v.files,null,tell,v.caption);await reload();if(failed)root.querySelector('.p-body')?.prepend(h('p',{className:'p-note p-bad',role:'alert'},txt('Some files were not uploaded. ','Algunos archivos no se subieron. ')+explain(failed)));},txt('Upload','Subir'),close)),
    p.media.length?h('div',{className:'p-gallery p-large'},p.media.map(m=>h('figure',{},picture(m),h('figcaption',{},[m.caption,day(p.updates.find(u=>u.id===m.update_id)?.happened_on||m.created_at)].filter(Boolean).join(' · ')),
      tools(erase('media',m,txt('Delete this file? This cannot be undone.','¿Borrar este archivo? No se puede deshacer.')))))):empty(txt('Photos and videos of your project will appear here.','Aquí aparecerán las fotos y los videos de la obra.'))]},
  estimados:{label:()=>txt('Estimates','Estimados'),draw(p){
    const fields=(e={})=>[
      {name:'title',label:txt('Work','Trabajo'),value:e.title,required:true,maxLength:140},
      {name:'amount_usd',label:txt('Amount (USD)','Monto (USD)'),type:'number',min:0,max:9999999999,step:'0.01',inputMode:'decimal',value:e.amount_usd===undefined?'':String(e.amount_usd),required:true},
      {name:'detail',label:txt('What it includes','Qué incluye'),type:'textarea',value:e.detail,maxLength:4000},
      {name:'issued_on',label:txt('Date','Fecha'),type:'date',value:e.issued_on||today(),required:true},
      {name:'status',label:txt('Status','Estado'),value:e.status||'pending',options:choices(ESTIMATE),hint:txt('Only approved estimates count toward the total.','Solo los aprobados suman al total de la obra.')}];
    return [
      staff&&opener(txt('Add estimate','Agregar estimado'),close=>form([...fields(),fileField('application/pdf',{label:txt('PDF (optional)','PDF (opcional)')})],
        async({files,...v},tell)=>{
          let file_path=null;
          if(files[0]){tell(txt('Uploading…','Subiendo…'));file_path=await store.upload(p.id,files[0]);}
          try{await store.save('estimates',{project_id:p.id,...v,file_path});}
          catch(e){if(file_path)await store.removeFiles([file_path]).catch(()=>{});throw e;}
          await reload();
        },txt('Save estimate','Guardar estimado'),close)),
      p.estimates.length?h('ul',{className:'p-list'},p.estimates.map(e=>h('li',{className:'p-item'},
        h('div',{className:'p-split'},h('strong',{},e.title),h('strong',{className:'p-money'},money(totals({estimates:[{...e,status:'approved'}],payments:[]}).agreed))),
        h('div',{className:'p-row'},chip(ESTIMATE[e.status](),e.status),h('span',{className:'p-dim'},day(e.issued_on))),
        e.detail&&h('p',{className:'p-text'},e.detail),
        e.url&&h('p',{},h('a',{href:e.url,target:'_blank',rel:'noopener'},txt('Open PDF','Abrir PDF'))),
        tools(editor(close=>form(fields(e),async v=>{await store.save('estimates',{id:e.id,...v});await reload();},txt('Save','Guardar'),close)),erase('estimates',e,txt('Delete this estimate? This cannot be undone.','¿Borrar este estimado? No se puede deshacer.')))))):empty(txt('Estimates for your project will appear here.','Aquí aparecerán los estimados de la obra.'))];
  }},
  pagos:{label:()=>txt('Payments','Pagos'),draw(p){
    const fields=(x={})=>[
      {name:'amount_usd',label:txt('Amount received (USD)','Monto recibido (USD)'),type:'number',min:'0.01',max:9999999999,step:'0.01',inputMode:'decimal',value:x.amount_usd===undefined?'':String(x.amount_usd),required:true},
      {name:'paid_on',label:txt('Payment date','Fecha del pago'),type:'date',value:x.paid_on||today(),required:true},
      {name:'method',label:txt('Payment method','Forma de pago'),value:x.method||'zelle',options:choices(METHOD)},
      {name:'note',label:txt('Note (the client can see it)','Nota (el cliente la ve)'),value:x.note,maxLength:300}];
    return [
      staff&&opener(txt('Record payment','Registrar pago'),close=>form(fields(),async v=>{await store.save('payments',{project_id:p.id,...v});await reload();},txt('Save payment','Guardar pago'),close)),
      p.payments.length?h('ul',{className:'p-list'},p.payments.map(x=>h('li',{className:'p-item'},
        h('div',{className:'p-split'},h('strong',{},day(x.paid_on)),h('strong',{className:'p-money'},money(totals({estimates:[],payments:[x]}).paid))),
        h('span',{className:'p-dim'},[METHOD[x.method](),x.note].filter(Boolean).join(' · ')),
        tools(editor(close=>form(fields(x),async v=>{await store.save('payments',{id:x.id,...v});await reload();},txt('Save','Guardar'),close)),erase('payments',x,txt('Delete this payment? The balance will change.','¿Borrar este pago? El balance va a cambiar.')))))):empty(txt('Payments we receive will appear here.','Aquí aparecerán los pagos recibidos.')),
      !staff&&h('p',{className:'p-dim'},txt('Something does not match? Call us at (786) 956-7489.','¿Algo no coincide? Llámanos al (786) 956-7489.'))];
  }},
  sugerencias:{label:()=>txt('Suggestions','Sugerencias'),draw:p=>[
    !staff&&form([{name:'body',label:txt('Your suggestion or request','Tu sugerencia o pedido'),type:'textarea',required:true,maxLength:1500}],async v=>{await store.save('suggestions',{project_id:p.id,body:v.body});await reload();},txt('Send suggestion','Enviar sugerencia')),
    p.suggestions.length?h('ul',{className:'p-list'},p.suggestions.map(s=>h('li',{className:'p-item'},
      h('div',{className:'p-row'},chip(staff&&s.status==='new'?txt('New','Nueva'):SUGGESTION[s.status](),s.status),h('span',{className:'p-dim'},day(s.created_at))),
      h('p',{className:'p-text'},s.body),
      s.reply&&h('div',{className:'p-reply'},h('strong',{},'FixRight'),h('p',{className:'p-text'},s.reply)),
      tools(opener(s.reply?txt('Edit reply','Editar respuesta'):txt('Reply','Responder'),close=>form([
        {name:'reply',label:txt('Reply','Respuesta'),type:'textarea',value:s.reply,maxLength:1500},
        {name:'status',label:txt('Status','Estado'),value:s.status==='new'?'reviewing':s.status,options:choices(SUGGESTION).slice(1)}],
        async v=>{await store.save('suggestions',{id:s.id,...v});await reload();},txt('Save reply','Guardar respuesta'),close),'plain'))))):staff&&empty(txt('The client has not sent suggestions yet.','El cliente aún no ha enviado sugerencias.'))]},
  acceso:{staff:true,label:()=>txt('Details and access','Datos y acceso'),draw(p){
    
    const invite=async email=>{
      const link=await store.invite(p.id,email);
      await refresh();
      // The screen was redrawn with the new client; the link goes on the new one.
      const spot=root.querySelector('.p-link');
      const input=h('input',{readOnly:true,value:link,'aria-label':txt('Private link','Enlace privado'),onfocus:e=>e.target.select()});
      const message=txt('Hi! This is your private link to see your project with FixRight: ','¡Hola! Este es tu enlace privado para ver tu obra con FixRight: ')+link;
      spot.replaceChildren(h('strong',{},txt('Link for ','Enlace para ')+email),input,
        h('p',{className:'p-dim'},txt('Send it only to this client. It works once and expires in 24 hours.','Envíalo solo a este cliente. Sirve una vez y vence en 24 horas.')),
        h('div',{className:'p-row'},button(txt('Copy link','Copiar enlace'),async()=>{await navigator.clipboard.writeText(link);input.select();},'main'),h('a',{className:'p-btn p-plain',href:'sms:?&body='+encodeURIComponent(message)},txt('Send by text','Enviar por mensaje'))));
      spot.classList.add('p-item');
    };
    return [
      h('h2',{},txt('Clients with access','Clientes con acceso')),
      h('div',{className:'p-link',role:'status'}),
      p.members.length?h('ul',{className:'p-list'},p.members.map(m=>h('li',{className:'p-item'},h('strong',{},m.email),h('div',{className:'p-row p-tools'},
        button(txt('New link','Enlace nuevo'),()=>invite(m.email)),
        button(txt('Remove access','Quitar acceso'),async()=>{if(!confirm(txt('Remove this client’s access to the project?','¿Quitarle a este cliente el acceso a la obra?')))return;await store.remove('members',m);await reload();}))))):empty(txt('No client can see this project yet.','Ningún cliente puede ver esta obra todavía.')),
      opener(txt('Give access to a client','Dar acceso a un cliente'),close=>form([{name:'email',label:txt('Client’s email','Correo del cliente'),type:'email',required:true,maxLength:200}],v=>invite(v.email.toLowerCase()),txt('Create private link','Crear enlace privado'),close)),
      h('h2',{},txt('Project details','Datos de la obra')),
      form(projectFields(p),async v=>{await store.save('projects',{id:p.id,...datesOrNull(v)});await reload();},txt('Save changes','Guardar cambios'))];
  }}
};
function draw(p,tab){
  const t=totals(p),many=staff||current.many;
  const fact=(label,value,extra)=>h('div',{className:'p-fact '+(extra||'')},h('dt',{},label),h('dd',{},value));
  const names=Object.entries(TABS).filter(([,x])=>staff||!x.staff);
  show(topBar(),many&&h('a',{className:'p-back',href:'#'},staff?txt('‹ All projects','‹ Todas las obras'):txt('‹ My projects','‹ Mis obras')),
    h('h1',{},p.title),
    h('div',{className:'p-row'},chip(PROJECT[p.status](),p.status),p.address&&h('span',{className:'p-dim'},p.address),p.target_date&&p.status!=='done'&&h('span',{className:'p-dim'},txt('Expected finish: ','Entrega estimada: ')+day(p.target_date))),
    h('section',{className:'p-summary','aria-label':txt('Summary','Resumen')},progress(p.progress),
      h('dl',{},fact(txt('Approved total','Total aprobado'),t.agreed?money(t.agreed):'—'),fact(txt('Paid','Pagado'),money(t.paid)),
        t.agreed&&t.balance<0?fact(txt('Credit','Saldo a favor'),money(-t.balance),'p-due'):fact(txt('Balance','Balance pendiente'),t.agreed?money(t.balance):'—','p-due'))),
    h('nav',{className:'p-tabs','aria-label':txt('Project sections','Secciones de la obra')},names.map(([key,x])=>h('a',{href:'#obra/'+p.id+'/'+key,'aria-current':key===tab?'page':null},x.label(),staff&&key==='sugerencias'&&p.unread>0&&h('span',{className:'p-count'},String(p.unread))))),
    h('div',{className:'p-body'},TABS[tab].draw(p).flat().filter(Boolean)));
  const nav=root.querySelector('.p-tabs'),on=nav.querySelector('[aria-current]');
  nav.scrollLeft=on.offsetLeft-nav.offsetLeft-20;
}
async function refresh(){
  const p=await store.project(current.id);
  if(p){current.project=p;loadedAt=Date.now();draw(p,current.tab);}
}
async function route(){
  const hash=new URLSearchParams(location.hash.slice(1));
  if(!demo&&hash.get('access'))return welcome(hash.get('access'),hash.get('type')==='recovery'?'recovery':'invite');
  if(!store.signedIn())return login();
  const mine=++turn;
  if(!root.childElementCount)show(h('p',{role:'status'},txt('Loading…','Cargando…')));
  try{
    staff=await store.isStaff();
    let [,id,tab]=location.hash.slice(1).split('/');
    if(!location.hash.startsWith('#obra/'))id='';
    if(!TABS[tab]||(TABS[tab].staff&&!staff))tab='avances';
    // Moving between sections of the same project does not need the network again.
    if(id&&current?.project?.id===id&&current.staff===staff&&current.tab!==tab&&Date.now()-loadedAt<3e6){if(mine===turn){current.tab=tab;draw(current.project,tab);}return;}
    let many=false;
    if(!id||!staff){
      const projects=await store.projects();
      if(mine!==turn)return;
      many=projects.length>1;
      if(!id&&(staff||projects.length!==1)){current=null;return list(projects);}
      id||=projects[0].id;
    }
    const project=await store.project(id);
    if(mine!==turn)return;
    if(!project){current=null;return go('');}
    current={id,tab,staff,many,project};loadedAt=Date.now();draw(project,tab);
  }catch(e){
    if(mine!==turn)return;
    if(e.code==='signin')return login();
    if(!(e instanceof PortalError))console.error(e);
    show(topBar(),h('p',{className:'p-note p-bad',role:'alert'},explain(e)),button(txt('Try again','Intentar de nuevo'),reload,'main'));
  }
}
language(); // The photo viewer is added after the page first sets its language.
addEventListener('hashchange',route);
document.getElementById('lang').addEventListener('click',()=>{if(demo)store.translate();route();});
// Private photo links last one hour; renew them when someone returns to the page.
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&current&&Date.now()-loadedAt>3e6&&!root.querySelector('.p-form'))reload();});
route();
