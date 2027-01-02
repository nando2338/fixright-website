// "Mi obra": what each client sees, and the same screens with editing tools for FixRight's team.
import {projectURL,publishableKey} from './portal-config.js';
import {liveStore,sampleStore,totals,quoteTotals,lineCents,roomSize,floorSize,floorLines,isLow,PARTS,letter,cleanSpot,spotFits,PortalError} from './portal-data.js';
import {estimatePdf,fileName} from './estimate-pdf.js';

// lang, language, txt and smallPhoto come from the page's shared scripts.
const root=document.getElementById('mi-obra');
const live=!!(projectURL&&publishableKey);
const demo=!live||new URLSearchParams(location.search).has('ejemplo');
const store=demo?sampleStore(txt):liveStore(projectURL,publishableKey);
// staff: someone from FixRight. can(part): what the owner lets that person open.
let staff=false,owner=false,parts=[],current=null,loadedAt=0,turn=0;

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
const ESTIMATE={draft:()=>txt('Draft · only the team sees it','Borrador · solo lo ve el equipo'),pending:()=>txt('Awaiting approval','Por aprobar'),approved:()=>txt('Approved','Aprobado'),declined:()=>txt('Declined','No aprobado')};
const SUGGESTION={new:()=>txt('Sent','Enviada'),reviewing:()=>txt('Under review','En revisión'),accepted:()=>txt('Accepted','Aceptada'),declined:()=>txt('Not possible','No es posible')};
const METHOD={cash:()=>txt('Cash','Efectivo'),check:()=>txt('Check','Cheque'),zelle:()=>'Zelle',card:()=>txt('Card','Tarjeta'),transfer:()=>txt('Bank transfer','Transferencia'),other:()=>txt('Other','Otro')};
const can=(...any)=>owner||any.some(x=>parts.includes(x));
const onProjects=()=>can('clientes','avances','pagos','sugerencias');
const PART={clientes:()=>txt('Clients and project details','Clientes y datos de la obra'),avances:()=>txt('Progress, photos and videos','Avances, fotos y videos'),pagos:()=>txt('Estimates, payments and balance','Estimados, pagos y balance'),sugerencias:()=>txt('Client suggestions','Sugerencias de los clientes'),inventario:()=>txt('Tools and materials','Herramientas y materiales')};
const PART_HINT={clientes:()=>txt('Creates projects and sees phones and invoice numbers.','Crea obras y ve teléfonos y números de factura.'),avances:()=>txt('Publishes what the client sees of the work.','Publica lo que el cliente ve de su obra.'),pagos:()=>txt('Sees and changes every amount.','Ve y cambia todos los montos.'),sugerencias:()=>txt('Reads them and answers.','Las lee y las contesta.'),inventario:()=>txt('Sees and changes the inventory.','Ve y cambia el inventario.')};
const choices=x=>Object.entries(x).map(([value,label])=>[value,label()]);
const ERRORS={
  network:()=>txt('No connection. Check your internet and try again.','Sin conexión. Revisa tu internet e intenta de nuevo.'),
  credentials:()=>txt('The email or password is not correct.','El correo o la contraseña no son correctos.'),
  invoice:()=>txt('The invoice number or the phone digits do not match. Check them and try again.','El número de factura o los números del teléfono no coinciden. Revísalos e intenta de nuevo.'),
  locked:()=>txt('Too many attempts. Wait an hour or call us at (786) 956-7489.','Demasiados intentos. Espera una hora o llámanos al (786) 956-7489.'),
  taken:()=>txt('Another project already uses that invoice number.','Otra obra ya usa ese número de factura.'),
  email:()=>txt('That email already has an account.','Ese correo ya tiene una cuenta.'),
  link:()=>txt('This link was already used or has expired. Ask FixRight’s owner for a new one.','Este enlace ya se usó o venció. Pídele uno nuevo al dueño de FixRight.'),
  weak:()=>txt('Choose a different password: longer and not one you already used.','Elige otra contraseña: más larga y que no hayas usado antes.'),
  parts:()=>txt('Check at least one part.','Marca al menos una parte.'),
  match:()=>txt('The two passwords are not the same.','Las dos contraseñas no son iguales.'),
  large:()=>txt('That file is larger than 50 MB. Shorten the video or record it in lower quality.','Ese archivo pesa más de 50 MB. Recorta el video o grábalo en menor calidad.'),
  type:()=>txt('That file type cannot be used. Choose JPG photos, MP4 or MOV videos, or a PDF.','Ese tipo de archivo no se puede usar. Elige fotos JPG, videos MP4 o MOV, o un PDF.'),
  spot:()=>txt('That position is not in your storage. Check it, or change the storage size in “Storage”.','Esa posición no existe en tu almacén. Revísala o cambia el tamaño en “Almacén”.'),
  smaller:()=>txt('Some things are in positions that would disappear. Move them first.','Hay cosas en posiciones que desaparecerían. Muévelas primero.'),
  dates:()=>txt('“Valid until” must be after the date of the estimate.','“Válido hasta” tiene que ser después de la fecha del estimado.'),
  share:()=>txt('Your phone did not open the share menu. Tap the button again.','Tu teléfono no abrió el menú para compartir. Toca el botón otra vez.'),
  area:()=>txt('Write the length and width of at least one area.','Escribe el largo y el ancho de al menos un área.'),
  discount:()=>txt('The discount is larger than the sum of the lines.','El descuento es mayor que la suma de los renglones.'),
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
      for(const {name,type,read} of fields){if(type==='node'){if(read)values[name]=read();continue;}const el=f.elements[name];values[name]=type==='checks'?[...f.querySelectorAll('[name='+name+']:checked')].map(x=>x.value):type==='file'?[...el.files]:type==='password'?el.value:el.value.trim();}
      return save(values,text=>{note.className='p-note';note.textContent=text;});
    });
  }},fields.map(({name,label,type='text',value='',options,hint,node,...rest})=>{
    if(type==='node')return node;
    if(type==='checks')return h('fieldset',{className:'p-checks'},h('legend',{},label),options.map(([v,text,about])=>h('label',{},h('input',{type:'checkbox',name,value:v,checked:value.includes(v)}),h('span',{},text,h('small',{},about)))));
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
const show=(...nodes)=>root.replaceChildren(...nodes.flat(2).filter(Boolean));
const go=hash=>{if(location.hash.slice(1)===hash)route();else location.hash=hash;};

function login(){
  turn++;current=null;
  const team=/^#(equipo|inventario|estimados)/.test(location.hash);
  show(h('h1',{},team?txt('FixRight team','Equipo FixRight'):txt('My project','Mi obra')),
    !team&&h('p',{className:'p-lead'},txt('Sign in to see the progress, photos, estimates and payments of your project.','Entra para ver los avances, las fotos, los estimados y los pagos de tu obra.')),
    team?form([
      {name:'email',label:txt('Email','Correo'),type:'email',required:true,autocomplete:'username'},
      {name:'password',label:txt('Password','Contraseña'),type:'password',required:true,autocomplete:'current-password'}
    ],async v=>{await store.signIn(v.email,v.password);if(location.hash==='#equipo')history.replaceState(null,'',location.pathname);await route();},txt('Sign in','Entrar'))
    :form([
      {name:'invoice',label:txt('Invoice number','Número de factura'),required:true,maxLength:40,inputMode:'numeric',autocomplete:'off',hint:txt('The 6 digits on the invoice FixRight gave you.','Los 6 números de la factura que te dio FixRight.')},
      {name:'phone4',label:txt('Last 4 digits of your phone','Últimos 4 números de tu teléfono'),required:true,inputMode:'numeric',pattern:'[0-9]{4}',maxLength:4,autocomplete:'off',title:'1234'}
    ],async v=>{await store.clientSignIn(v.invoice,v.phone4);await route();},txt('See my project','Ver mi obra')),
    !team&&h('p',{},txt('Cannot get in? Call us at ','¿No puedes entrar? Llámanos al '),h('a',{href:'tel:+17869567489'},'(786) 956-7489')),
    h('p',{},team?h('a',{href:'#'},txt('I am a client','Soy cliente')):h('a',{href:'#equipo'},txt('FixRight team','Equipo FixRight'))));
}
function topBar(){
  if(demo){
    const as=(on,label)=>h('button',{type:'button',className:'p-switch','aria-pressed':String(staff===on&&!store.as),onclick:()=>{store.view(on);go('');}},label);
    return h('div',{className:'p-demo'},h('p',{},h('strong',{},txt('Sample project. ','Obra de ejemplo. ')),txt('The names and amounts are invented and nothing is saved.','Los nombres y montos son inventados y nada se guarda.')),
      h('div',{className:'p-row'},as(false,txt('Client view','Vista del cliente')),as(true,txt('FixRight view','Vista de FixRight')),store.as&&h('strong',{},txt('You are seeing the screen of: ','Estás viendo la pantalla de: ')+store.as.name)));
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
const clientFields=(a={})=>[
  {name:'name',label:txt('Client’s name','Nombre del cliente'),value:a.name,required:true,maxLength:120,autocomplete:'off'},
  {name:'phone',label:txt('Phone','Teléfono'),type:'tel',value:a.phone,required:true,maxLength:20,autocomplete:'off',pattern:'([^0-9]*[0-9]){10,15}[^0-9]*',title:txt('10 digits','10 números'),hint:txt('The last 4 digits are the client’s password.','Los últimos 4 números son la clave del cliente.')},
  {name:'invoice',label:txt('Invoice number','Número de factura'),value:a.invoice,required:true,maxLength:40,autocomplete:'off',pattern:'.*[A-Za-z0-9].*',hint:txt('The client signs in with it.','Con él entra el cliente.')}
];
const clientData=({name,phone,invoice})=>({name,phone:phone.replace(/\D/g,''),invoice});
const datesOrNull=v=>({...v,start_date:v.start_date||null,target_date:v.target_date||null});

function list(projects){
  show(topBar(),h('h1',{},staff?txt('Clients and projects','Clientes y obras'):txt('My projects','Mis obras')),
    staff&&can('pagos','inventario')&&h('div',{className:'p-row p-menu'},can('pagos')&&h('a',{className:'p-btn p-plain',href:'#estimados'},txt('Estimates','Estimados')),can('inventario')&&h('a',{className:'p-btn p-plain',href:'#inventario'},txt('Tools and materials','Herramientas y materiales')),owner&&h('a',{className:'p-btn p-plain',href:'#administradores'},txt('People with access','Personas con acceso'))),
    staff&&can('clientes')&&opener(txt('New client','Nuevo cliente'),close=>{
      let made; // Kept so that correcting a repeated invoice does not create the project twice.
      return form([...clientFields(),...projectFields()],async({name,phone,invoice,...v})=>{
        made=await store.save('projects',{...(made&&{id:made.id}),...datesOrNull(v)});
        await store.saveAccess(made.id,clientData({name,phone,invoice}));
        go('obra/'+made.id+'/acceso');
      },txt('Create client','Crear cliente'),close);
    }),
    projects.length?h('ul',{className:'p-list'},projects.map(p=>{
      const t=totals(p),quoted=p.estimates.find(e=>e.client_name)?.client_name;
      return h('li',{},h('a',{className:'p-project',href:'#obra/'+p.id},
        h('span',{className:'p-row'},h('strong',{},p.title),chip(PROJECT[p.status](),p.status),staff&&p.unread>0&&chip(p.unread+' '+txt(p.unread===1?'new suggestion':'new suggestions',p.unread===1?'sugerencia nueva':'sugerencias nuevas'),'new')),
        (p.access||p.address||staff&&quoted)&&h('span',{className:'p-dim'},[staff&&(p.access?p.access.name+' · '+txt('Invoice ','Factura ')+p.access.invoice:quoted),p.address].filter(Boolean).join(' · ')),(!staff||can('avances'))&&progress(p.progress),
        t.agreed>0&&h('span',{className:'p-dim'},txt('Balance: ','Balance: ')+money(t.balance))));
    })):empty(can('clientes')?txt('Create your first client to begin.','Crea tu primer cliente para empezar.'):txt('There are no projects yet.','Todavía no hay obras.')));
}

const reload=()=>route();
// Whoever opens this link chooses their own password. It is not used until they press the button.
function welcome(link){
  turn++;current=null;
  show(h('h1',{},txt('FixRight team','Equipo FixRight')),h('p',{className:'p-lead'},txt('Create your password to manage FixRight’s projects.','Crea tu contraseña para administrar las obras de FixRight.')),
    form([
      {name:'password',label:txt('New password','Contraseña nueva'),type:'password',required:true,minLength:10,maxLength:72,autocomplete:'new-password',hint:txt('At least 10 characters.','Al menos 10 caracteres.')},
      {name:'again',label:txt('Repeat the password','Repite la contraseña'),type:'password',required:true,autocomplete:'new-password'}
    ],async v=>{
      if(v.password!==v.again)throw new PortalError('match');
      await store.choosePassword(link,v.password);history.replaceState(null,'',location.pathname);await route();
    },txt('Save and sign in','Guardar y entrar')));
}
const partsField=(value=[])=>({name:'parts',type:'checks',label:txt('What this person can open','Qué puede abrir esta persona'),value,options:PARTS.map(x=>[x,PART[x](),PART_HINT[x]()])});
const someParts=v=>{if(!v.parts.length)throw new PortalError('parts');return v.parts;};
function team(members,made){
  const send=(token,name)=>team(members,{name,url:location.origin+location.pathname+'#invitacion/'+token});
  const message=made&&txt('Hi! Create your password for the FixRight portal here: ','¡Hola! Crea tu contraseña para el portal de FixRight aquí: ')+made.url;
  show(topBar(),h('a',{className:'p-back',href:'#'},txt('‹ All clients','‹ Todos los clientes')),h('h1',{},txt('People with access','Personas con acceso')),
    h('p',{className:'p-lead'},txt('You choose what each person can open. Only you can give, change or remove access.','Tú eliges qué puede abrir cada persona. Solo tú puedes dar, cambiar o quitar el acceso.')),
    made&&h('div',{className:'p-item p-reply',role:'status'},h('strong',{},txt('Link for ','Enlace para ')+made.name),
      h('p',{className:'p-text'},txt('Send it only to that person. With it they choose their password. It works once and expires in one hour.','Envíalo solo a esa persona. Con él elige su contraseña. Sirve una vez y vence en una hora.')),
      h('input',{type:'text',readOnly:true,value:made.url,'aria-label':txt('Link','Enlace'),onfocus:e=>e.target.select()}),
      h('div',{className:'p-row p-tools'},button(txt('Copy link','Copiar enlace'),async()=>{await navigator.clipboard.writeText(made.url);root.querySelector('.p-reply .p-note').textContent=txt('Copied','Copiado');},'main'),
        h('a',{className:'p-btn p-plain',href:'sms:?&body='+encodeURIComponent(message)},txt('Send by text','Enviar por mensaje')))),
    opener(txt('Add person','Agregar persona'),close=>form([
      {name:'name',label:txt('Name','Nombre'),required:true,maxLength:120,autocomplete:'off'},
      {name:'email',label:txt('Email','Correo'),type:'email',required:true,maxLength:200,autocomplete:'off',hint:txt('They sign in with it.','Con él va a entrar.')},
      partsField()
    ],async v=>{someParts(v);const token=await store.staffLink(v);members=await store.team();send(token,v.name);},txt('Create access','Crear acceso'),close)),
    h('ul',{className:'p-list'},members.map(m=>h('li',{className:'p-item'},
      h('div',{className:'p-row'},h('strong',{},m.name||m.email),m.owner?chip(txt('Owner','Dueño'),'active'):!m.entered&&chip(txt('Has not signed in yet','Todavía no ha entrado'),'pending')),
      m.name&&h('span',{className:'p-dim'},m.email),
      h('p',{className:'p-text'},m.owner?txt('Can open everything.','Puede abrir todo.'):m.parts.length===PARTS.length?txt('Can open everything, except this page.','Puede abrir todo, menos esta página.'):m.parts.length?txt('Can open: ','Puede abrir: ')+PARTS.filter(x=>m.parts.includes(x)).map(x=>PART[x]()).join(' · '):txt('Cannot open anything yet.','Todavía no puede abrir nada.')),
      !m.owner&&h('div',{className:'p-row p-tools'},
        opener(txt('Change what they can open','Cambiar lo que puede abrir'),close=>form([partsField(m.parts)],async v=>{await store.setParts(m.user_id,someParts(v));team(await store.team());},txt('Save','Guardar'),close),'plain'),
        demo&&h('button',{type:'button',className:'p-btn p-plain',onclick:()=>{store.view(true,m);go('');}},txt('See their screen','Ver su pantalla')),
        button(txt('New password link','Enlace para nueva contraseña'),async()=>send(await store.staffLink({user:m.user_id}),m.name)),
        button(txt('Remove access','Quitar acceso'),async()=>{if(!confirm(txt('Remove access for ','¿Quitarle el acceso a ')+m.name+'?'))return;await store.removeStaff(m.user_id);team(await store.team());}))))));
}
// Tools and materials. Clients and employees cannot open this, and the database refuses them too.
const ITEM={available:()=>txt('Available','Disponible'),in_use:()=>txt('In use','En uso'),repair:()=>txt('Being repaired','En reparación'),lost:()=>txt('Lost','Perdida')};
function inventory(items,size,view){
  let search='',onlyLow=false,spot='';
  const board=view==='board';
  const amount=n=>new Intl.NumberFormat(lang==='es'?'es-US':'en-US').format(n);
  const plain=s=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
  const byName=(a,b)=>a.name.localeCompare(b.name,lang);
  const known=key=>[...new Set(items.map(i=>i[key]).filter(Boolean))].map(value=>h('option',{value}));
  const suggestions=[h('datalist',{id:'p-places'}),h('datalist',{id:'p-units'})];
  const last=()=>letter(size.letters-1)+size.numbers;
  const fields=(kind,i={})=>{
    const tool=kind==='tool';
    return [
      {name:'name',label:tool?txt('Tool','Herramienta'):txt('Material','Material'),value:i.name,required:true,maxLength:140,autocomplete:'off'},
      {name:'quantity',label:txt('How many are there','Cuánto hay'),type:'number',min:0,max:9999999,step:tool?1:'0.01',inputMode:tool?'numeric':'decimal',value:String(i.quantity??1),required:true},
      ...(tool?[{name:'status',label:txt('Status','Estado'),value:i.status||'available',options:choices(ITEM)}]
        :[{name:'unit',label:txt('Measured in (optional)','Se cuenta en (opcional)'),value:i.unit,maxLength:30,list:'p-units',autocomplete:'off',placeholder:txt('boxes, gallons, bags…','cajas, galones, bolsas…')},
          {name:'minimum',label:txt('Buy more when this many are left (optional)','Comprar más cuando queden (opcional)'),type:'number',min:0,max:9999999,step:'0.01',inputMode:'decimal',value:String(i.minimum??'')}]),
      {name:'spot',label:txt('Position in storage (optional)','Posición en el almacén (opcional)'),value:i.spot,maxLength:5,autocomplete:'off',autocapitalize:'characters',placeholder:'B3',hint:txt('A letter and a number, from A1 to ','Una letra y un número, de A1 a ')+last()+'.'},
      {name:'location',label:tool?txt('If it is not in storage: where it is or who has it','Si no está en el almacén: dónde está o quién la tiene'):txt('If it is not in storage: where it is','Si no está en el almacén: dónde está'),value:i.location,maxLength:140,list:'p-places',autocomplete:'off'},
      {name:'note',label:txt('Note (optional)','Nota (opcional)'),type:'textarea',value:i.note,maxLength:1000,placeholder:tool?txt('Brand, model or serial number','Marca, modelo o número de serie'):txt('Brand, color or store','Marca, color o tienda')}];
  };
  const save=async(v,kind,old)=>{
    const place=cleanSpot(v.spot);
    if(place&&place!==old?.spot&&!spotFits(place,size))throw new PortalError('spot');
    const row=await store.save('inventory',{...(old?{id:old.id}:{kind}),...v,spot:place,quantity:+v.quantity,...(kind==='material'&&{minimum:v.minimum===''?null:+v.minimum})});
    items=[...items.filter(i=>i.id!==row.id),row];refresh();
  };
  const add=(kind,place,style)=>opener(kind==='tool'?txt('Add tool','Agregar herramienta'):txt('Add material','Agregar material'),close=>form(fields(kind,{spot:place}),async v=>{await save(v,kind);close();},txt('Add to inventory','Agregar al inventario'),close),style);
  const list=h('ul',{className:'p-list'}),tabs=h('nav',{className:'p-tabs','aria-label':txt('Inventory sections','Secciones del inventario')});
  const low=h('button',{type:'button',className:'p-btn p-switch',onclick:()=>{onlyLow=!onlyLow;refresh();}});
  const grid=h('div',{className:'p-sheet',tabIndex:0,role:'region','aria-label':txt('Storage map','Mapa del almacén')}),inside=h('section',{className:'p-inside','aria-live':'polite'});
  function entry(i){
    const tool=i.kind==='tool';
    const step=(change,label)=>{
      const b=button(change>0?'+1':'−1',async()=>{
        const row=await store.move(i,change);
        items=items.map(x=>x.id===row.id?row:x);refresh();
        list.querySelector('[data-step="'+row.id+change+'"]')?.focus();
      });
      const inner=b.querySelector('button');inner.dataset.step=i.id+change;inner.setAttribute('aria-label',label+': '+i.name);
      return b;
    };
    return h('li',{className:'p-item'},
      h('div',{className:'p-split'},h('strong',{},i.name),h('strong',{className:'p-money'},amount(i.quantity)+(i.unit?' '+i.unit:''))),
      h('div',{className:'p-row'},!board&&i.spot&&h('a',{className:'p-spot',href:'#inventario/almacen/'+i.spot,'aria-label':txt('Position ','Posición ')+i.spot},i.spot),tool?chip(ITEM[i.status](),i.status):isLow(i)&&chip(+i.quantity===0?txt('Out of stock','Se acabó'):txt('Running low','Queda poco'),'pending'),i.location&&h('span',{className:'p-dim'},i.location)),
      i.note&&h('p',{className:'p-text p-dim'},i.note),
      h('div',{className:'p-row p-tools'},!tool&&[step(-1,txt('Take one away','Restar uno')),step(1,txt('Add one','Sumar uno'))],
        editor(close=>form(fields(i.kind,i),v=>save(v,i.kind,i),txt('Save','Guardar'),close)),
        button(txt('Delete','Borrar'),async()=>{if(!confirm(txt('Delete this from the inventory? ','¿Borrar esto del inventario? ')+i.name))return;await store.remove('inventory',i);items=items.filter(x=>x.id!==i.id);refresh();})));
  }
  function choose(place){
    spot=place;history.replaceState(null,'','#inventario/almacen/'+place);refresh();
    grid.querySelector('[aria-pressed=true]')?.focus();
    inside.scrollIntoView({block:'nearest'});
  }
  function drawBoard(){
    const at={};
    for(const i of [...items].sort(byName))if(i.spot)(at[i.spot]??=[]).push(i);
    const cell=place=>{
      const things=at[place]||[],names=things.map(i=>i.name).join(', ');
      return h('td',{},h('button',{type:'button',className:things.length?'p-cell p-full':'p-cell','aria-pressed':String(place===spot),'aria-label':place+': '+(names||txt('empty','vacía')),onclick:()=>choose(place)},
        things.length>0&&h('span',{},things[0].name),things.length>1&&h('b',{},txt('and '+(things.length-1)+' more','y '+(things.length-1)+' más'))));
    };
    const across=Array.from({length:size.letters},(_,n)=>letter(n)),{scrollLeft,scrollTop}=grid;
    grid.replaceChildren(h('table',{style:'min-width:'+(36+92*size.letters)+'px'},h('thead',{},h('tr',{},h('td',{}),across.map(l=>h('th',{scope:'col'},l)))),
      h('tbody',{},Array.from({length:size.numbers},(_,n)=>h('tr',{},h('th',{scope:'row'},String(n+1)),across.map(l=>cell(l+(n+1))))))));
    grid.scrollLeft=scrollLeft;grid.scrollTop=scrollTop;
    const things=at[spot]||[];
    list.replaceChildren(...things.map(entry));
    inside.replaceChildren(...(spot?[h('h2',{},txt('Position ','Posición ')+spot),things.length?list:empty(txt('Nothing is stored here.','Aquí no hay nada guardado.')),
      h('div',{className:'p-row p-tools'},add('tool',spot,'plain'),add('material',spot,'plain'))]
      :[empty(txt('Tap a position to see what is there or to add something.','Toca una posición para ver qué hay o para agregar algo.'))]));
  }
  function refresh(){
    tabs.replaceChildren(...[['tool','#inventario',txt('Tools','Herramientas')],['material','#inventario/materiales',txt('Materials','Materiales')],['board','#inventario/almacen',txt('Storage','Almacén')]].map(([k,href,label])=>h('a',{href,'aria-current':k===view?'page':null},label)));
    suggestions[0].replaceChildren(...known('location'));suggestions[1].replaceChildren(...known('unit'));
    if(board)return drawBoard();
    const mine=items.filter(i=>i.kind===view).sort(byName),short=mine.filter(isLow);
    if(!short.length)onlyLow=false;
    const found=(onlyLow?short:mine).filter(i=>plain([i.name,i.spot,i.location,i.note].join(' ')).includes(plain(search)));
    low.hidden=!short.length;low.textContent=txt('To buy','Por comprar')+' ('+short.length+')';low.setAttribute('aria-pressed',String(onlyLow));
    list.replaceChildren(...found.map(entry));
    if(!found.length)list.append(h('li',{},empty(mine.length?txt('Nothing matches your search.','No hay nada con esa búsqueda.'):view==='tool'?txt('Add your first tool.','Agrega tu primera herramienta.'):txt('Add your first material.','Agrega tu primer material.'))));
  }
  const resize=()=>opener(txt('Change storage size','Cambiar tamaño del almacén'),close=>form([
    {name:'letters',label:txt('Letters (columns)','Letras (columnas)'),value:letter(size.letters-1),options:Array.from({length:26},(_,n)=>[letter(n),txt('A to ','De la A a la ')+letter(n)])},
    {name:'numbers',label:txt('Numbers (rows)','Números (filas)'),type:'number',min:1,max:99,step:1,inputMode:'numeric',value:String(size.numbers),required:true}
  ],async v=>{
    const next={letters:v.letters.charCodeAt(0)-64,numbers:+v.numbers};
    // A smaller room must not hide what is already placed.
    if(items.some(i=>i.spot&&spotFits(i.spot,size)&&!spotFits(i.spot,next)))throw new PortalError('smaller');
    size=await store.save('warehouse',{id:true,...next});
    if(spot&&!spotFits(spot,size))spot='';
    refresh();close();
  },txt('Save size','Guardar tamaño'),close),'plain');
  if(board){const asked=location.hash.split('/')[2]||'';if(spotFits(asked,size))spot=asked;}
  refresh();
  show(topBar(),onProjects()&&h('a',{className:'p-back',href:'#'},txt('‹ All clients','‹ Todos los clientes')),h('h1',{},txt('Inventory','Inventario')),
    h('p',{className:'p-lead'},txt('Clients never see this.','Los clientes nunca ven esto.')),tabs,
    board?[grid,inside,resize()]:[add(view),
      h('div',{className:'p-row p-find'},h('input',{type:'search',placeholder:txt('Search by name or place','Buscar por nombre o lugar'),'aria-label':txt('Search the inventory','Buscar en el inventario'),oninput:e=>{search=e.target.value.trim();refresh();}}),low),list],
    suggestions);
}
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
// part: what someone from FixRight needs to open that section. Clients see all but the ones marked staff.
const TABS={
  avances:{part:'avances',label:()=>txt('Progress','Avances'),draw(p){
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
  fotos:{part:'avances',label:()=>txt('Photos and videos','Fotos y videos'),draw:p=>[
    staff&&opener(txt('Upload photos or videos','Subir fotos o videos'),close=>form([fileField('image/*,video/mp4,video/quicktime,video/webm',{label:txt('Files','Archivos'),multiple:true,required:true,hint:txt('Up to 50 MB per video.','Hasta 50 MB por video.')}),{name:'caption',label:txt('Description (optional)','Descripción (opcional)'),maxLength:200}],
      async(v,tell)=>{const failed=await sendFiles(p,v.files,null,tell,v.caption);await reload();if(failed)root.querySelector('.p-body')?.prepend(h('p',{className:'p-note p-bad',role:'alert'},txt('Some files were not uploaded. ','Algunos archivos no se subieron. ')+explain(failed)));},txt('Upload','Subir'),close)),
    p.media.length?h('div',{className:'p-gallery p-large'},p.media.map(m=>h('figure',{},picture(m),h('figcaption',{},[m.caption,day(p.updates.find(u=>u.id===m.update_id)?.happened_on||m.created_at)].filter(Boolean).join(' · ')),
      tools(erase('media',m,txt('Delete this file? This cannot be undone.','¿Borrar este archivo? No se puede deshacer.')))))):empty(txt('Photos and videos of your project will appear here.','Aquí aparecerán las fotos y los videos de la obra.'))]},
  estimados:{part:'pagos',label:()=>txt('Estimates','Estimados'),draw(p){
    const fields=(e={})=>[
      {name:'title',label:txt('Work','Trabajo'),value:e.title,required:true,maxLength:140},
      {name:'amount_usd',label:txt('Amount (USD)','Monto (USD)'),type:'number',min:0,max:9999999999,step:'0.01',inputMode:'decimal',value:e.amount_usd===undefined?'':String(e.amount_usd),required:true},
      {name:'detail',label:txt('What it includes','Qué incluye'),type:'textarea',value:e.detail,maxLength:4000},
      {name:'issued_on',label:txt('Date','Fecha'),type:'date',value:e.issued_on||today(),required:true},
      {name:'status',label:txt('Status','Estado'),value:e.status||'pending',options:choices(ESTIMATE).slice(1),hint:txt('Only approved estimates count toward the total.','Solo los aprobados suman al total de la obra.')}];
    return [
      staff&&newEstimate('#obra/'+p.id+'/estimados/'),
      staff&&opener(txt('Add one already made (amount or PDF)','Agregar uno ya hecho (monto o PDF)'),close=>form([...fields(),fileField('application/pdf',{label:txt('PDF (optional)','PDF (opcional)')})],
        async({files,...v},tell)=>{
          let file_path=null;
          if(files[0]){tell(txt('Uploading…','Subiendo…'));file_path=await store.upload(p.id,files[0]);}
          try{await store.save('estimates',{project_id:p.id,...v,file_path});}
          catch(e){if(file_path)await store.removeFiles([file_path]).catch(()=>{});throw e;}
          await reload();
        },txt('Save estimate','Guardar estimado'),close),'plain'),
      p.estimates.length?h('ul',{className:'p-list'},p.estimates.map(e=>h('li',{className:'p-item'},
        h('div',{className:'p-split'},h('strong',{},e.title),h('strong',{className:'p-money'},money(totals({estimates:[{...e,status:'approved'}],payments:[]}).agreed))),
        h('div',{className:'p-row'},chip(ESTIMATE[e.status](),e.status),h('span',{className:'p-dim'},day(e.issued_on))),
        e.items?.length?h('p',{},h('a',{href:'#obra/'+p.id+'/estimados/'+e.id},txt('See the full estimate','Ver el estimado completo'))):e.detail&&h('p',{className:'p-text'},e.detail),
        e.url&&h('p',{},h('a',{href:e.url,target:'_blank',rel:'noopener'},txt('Open PDF','Abrir PDF'))),
        tools(e.items?.length?h('a',{className:'p-btn p-plain',href:'#obra/'+p.id+'/estimados/'+e.id+'/editar'},txt('Edit','Editar')):editor(close=>form(fields(e),async v=>{await store.save('estimates',{id:e.id,...v});await reload();},txt('Save','Guardar'),close)),erase('estimates',e,txt('Delete this estimate? This cannot be undone.','¿Borrar este estimado? No se puede deshacer.')))))):empty(txt('Estimates for your project will appear here.','Aquí aparecerán los estimados de la obra.'))];
  }},
  pagos:{part:'pagos',label:()=>txt('Payments','Pagos'),draw(p){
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
  sugerencias:{part:'sugerencias',label:()=>txt('Suggestions','Sugerencias'),draw:p=>[
    !staff&&form([{name:'body',label:txt('Your suggestion or request','Tu sugerencia o pedido'),type:'textarea',required:true,maxLength:1500}],async v=>{await store.save('suggestions',{project_id:p.id,body:v.body});await reload();},txt('Send suggestion','Enviar sugerencia')),
    p.suggestions.length?h('ul',{className:'p-list'},p.suggestions.map(s=>h('li',{className:'p-item'},
      h('div',{className:'p-row'},chip(staff&&s.status==='new'?txt('New','Nueva'):SUGGESTION[s.status](),s.status),h('span',{className:'p-dim'},day(s.created_at))),
      h('p',{className:'p-text'},s.body),
      s.reply&&h('div',{className:'p-reply'},h('strong',{},'FixRight'),h('p',{className:'p-text'},s.reply)),
      tools(opener(s.reply?txt('Edit reply','Editar respuesta'):txt('Reply','Responder'),close=>form([
        {name:'reply',label:txt('Reply','Respuesta'),type:'textarea',value:s.reply,maxLength:1500},
        {name:'status',label:txt('Status','Estado'),value:s.status==='new'?'reviewing':s.status,options:choices(SUGGESTION).slice(1)}],
        async v=>{await store.save('suggestions',{id:s.id,...v});await reload();},txt('Save reply','Guardar respuesta'),close),'plain'))))):staff&&empty(txt('The client has not sent suggestions yet.','El cliente aún no ha enviado sugerencias.'))]},
  acceso:{part:'clientes',staff:true,label:()=>txt('Client and details','Cliente y datos'),draw(p){
    const a=p.access;
    const edit=(label,kind)=>opener(label,close=>form(clientFields(a||{name:p.estimates.find(e=>e.client_name)?.client_name}),async v=>{await store.saveAccess(p.id,clientData(v));await reload();},txt('Save client','Guardar cliente'),close),kind);
    const message=txt('Hi! You can follow your project with FixRight at https://fixrightga.com/portal.html. Sign in with your invoice number and the last 4 digits of your phone.','¡Hola! Puedes seguir tu obra con FixRight en https://fixrightga.com/portal.html. Entra con tu número de factura y los últimos 4 números de tu teléfono.');
    return [
      h('h2',{},txt('Client','Cliente')),
      a?h('div',{className:'p-item'},
        h('p',{className:'p-text'},h('strong',{},a.name),h('br'),txt('Phone: ','Teléfono: ')+a.phone,h('br'),txt('Invoice: ','Factura: ')+a.invoice),
        a.locked&&h('div',{className:'p-row'},chip(txt('Locked after several failed attempts','Bloqueada por varios intentos fallidos'),'pending'),button(txt('Unlock','Desbloquear'),async()=>{await store.unlock(a);await reload();})),
        h('div',{className:'p-row p-tools'},edit(txt('Edit','Editar'),'plain'),h('a',{className:'p-btn p-plain',href:'sms:'+a.phone+'?&body='+encodeURIComponent(message)},txt('Text the instructions','Enviar instrucciones por mensaje')),
          button(txt('Remove access','Quitar acceso'),async()=>{if(!confirm(txt('Remove the client’s access to this project?','¿Quitarle al cliente el acceso a esta obra?')))return;await store.saveAccess(p.id,null);await reload();})))
      :[empty(txt('The client cannot get in yet. Add their name, phone and invoice number.','El cliente todavía no puede entrar. Agrega su nombre, teléfono y número de factura.')),edit(txt('Add client','Agregar cliente'),'main')],
      h('h2',{},txt('Project details','Datos de la obra')),
      form(projectFields(p),async v=>{await store.save('projects',{id:p.id,...datesOrNull(v)});await reload();},txt('Save changes','Guardar cambios'))];
  }}
};
// An estimate made here is an estimate with lines. p is null for someone who has no project yet.
function quoteLines(start,changed){
  const box=h('div',{className:'q-lines'}),many=()=>[...box.children];
  const cell=(name,label,props)=>h('label',{className:'q-'+name},label,h('input',{'data-field':name,autocomplete:'off',...props}));
  const add=(i={})=>{
    const line=h('div',{className:'q-line',role:'group','aria-label':txt('Line','Renglón')},
      cell('description',txt('Work or material','Trabajo o material'),{type:'text',value:i.description||'',required:true,maxLength:500}),
      cell('quantity',txt('Quantity','Cantidad'),{type:'number',min:'0.01',max:9999999,step:'0.01',inputMode:'decimal',value:String(i.quantity??1),required:true}),
      cell('unit',txt('Unit','Unidad'),{type:'text',value:i.unit||'',maxLength:30,list:'q-units',placeholder:'sq ft'}),
      cell('price',txt('Price each','Precio c/u'),{type:'number',min:0,max:99999999,step:'0.01',inputMode:'decimal',value:String(i.price??''),required:true}),
      h('div',{className:'q-end'},h('output',{}),h('button',{type:'button',className:'p-btn p-plain q-drop',onclick:()=>{line.remove();changed();box.querySelector('input')?.focus();}},txt('Remove line','Quitar renglón'))));
    box.append(line);return line;
  };
  // Enter moves on to a new line instead of saving a half-written estimate.
  box.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.matches('input')){e.preventDefault();add().querySelector('input').focus();changed();}});
  (start.length?start:[{}]).forEach(add);
  const read=()=>many().map(line=>{const v=Object.fromEntries([...line.querySelectorAll('input')].map(x=>[x.dataset.field,x.value.trim()]));return {...v,quantity:+v.quantity,price:+v.price};});
  return {read,node:h('fieldset',{className:'p-checks q-set'},h('legend',{},txt('Lines of the estimate','Renglones del estimado')),h('datalist',{id:'q-units'},['sq ft',txt('hours','horas'),txt('days','días'),txt('pieces','piezas')].map(value=>h('option',{value}))),
    box,h('button',{type:'button',className:'p-btn p-plain',onclick:()=>{add().querySelector('input').focus();changed();}},txt('Add line','Agregar renglón'))),
    amounts(){const items=read();many().forEach((line,n)=>{line.querySelector('output').textContent=money(lineCents(items[n]));line.querySelector('.q-drop').hidden=items.length===1;});return items;}};
}
const newEstimate=base=>h('div',{className:'p-row p-menu'},h('a',{className:'p-btn p-main',href:base+'piso'},txt('Flooring estimate','Estimado de piso')),h('a',{className:'p-btn p-plain',href:base+'nuevo'},txt('Another job (blank)','Otro trabajo (en blanco)')));
// Every estimate, from all projects.
function estimates(projects){
  const all=projects.flatMap(p=>p.estimates.map(e=>({...e,p}))).sort((a,b)=>b.issued_on.localeCompare(a.issued_on)||String(b.created_at).localeCompare(String(a.created_at)));
  show(topBar(),h('a',{className:'p-back',href:'#'},txt('‹ All clients','‹ Todos los clientes')),h('h1',{},txt('Estimates','Estimados')),
    can('clientes')||projects.length?[h('p',{className:'p-lead'},txt('Choose the job to begin.','Elige el trabajo para empezar.')),newEstimate('#estimados/')]:empty(txt('Someone who can create clients has to add the first project.','Primero alguien que pueda crear clientes tiene que agregar una obra.')),
    all.length?h('ul',{className:'p-list'},all.map(e=>h('li',{},h('a',{className:'p-project',href:'#obra/'+e.p.id+'/estimados'+(e.items?.length?'/'+e.id:'')},
      h('span',{className:'p-split'},h('strong',{},e.title),h('strong',{className:'p-money'},money(totals({estimates:[{...e,status:'approved'}],payments:[]}).agreed))),
      h('span',{className:'p-dim'},[e.client_name||e.p.access?.name||e.p.title,day(e.issued_on)].filter(Boolean).join(' · ')),chip(ESTIMATE[e.status](),e.status))))):empty(txt('There are no estimates yet.','Todavía no hay estimados.')));
}
const FLOOR={laminate:()=>txt('laminate flooring','piso laminado'),vinyl:()=>txt('vinyl plank flooring (LVP)','piso de vinil (LVP)'),hardwood:()=>txt('solid hardwood flooring','piso de madera sólida'),engineered:()=>txt('engineered wood flooring','piso de madera de ingeniería'),tile:()=>txt('tile flooring','piso de cerámica o porcelanato'),carpet:()=>txt('carpet','alfombra'),other:()=>txt('flooring','piso')};
// Remembers the last prices on this device, so they are typed once.
const PRICES='fixright-piso-precios';
function floorSurvey(p,projects){
  let saved={};try{saved=(!demo&&JSON.parse(localStorage.getItem(PRICES)))||{};}catch{}
  const yesNo=[['',txt('Choose','Elige')],['yes',txt('Yes','Sí')],['no','No']];
  const part=text=>({type:'node',node:h('h2',{},text)});
  const ask=(name,label,options=yesNo,extra)=>({name,label,options,required:true,value:'',...extra});
  const price=(name,label,when)=>({name,label,when,type:'number',min:0,max:99999999,step:'0.01',inputMode:'decimal',required:true,value:saved[name]??''});
  const count=(name,label,when)=>({name,label,when,type:'number',min:1,max:9999,step:1,inputMode:'numeric',required:true});
  const box=h('div',{}),area=h('p',{className:'q-sum',role:'status'});
  const cell=(name,label,props)=>h('label',{className:'q-'+name},label,h('input',{'data-field':name,autocomplete:'off',...props}));
  const feet=(name,label)=>cell(name,label,{type:'number',min:0,max:9999,step:'0.01',inputMode:'decimal',required:true});
  const inches=(name,label)=>cell(name,label,{type:'number',min:0,max:'11.99',step:'0.01',inputMode:'decimal',placeholder:'0'});
  const addRoom=()=>{
    const room=h('div',{className:'q-line q-room',role:'group','aria-label':txt('Room','Cuarto o área')},
      cell('description',txt('Room or area','Cuarto o área'),{type:'text',required:true,maxLength:80,placeholder:txt('Living room','Sala')}),
      feet('long_ft',txt('Length: feet','Largo: pies')),inches('long_in',txt('Inches','Pulgadas')),feet('wide_ft',txt('Width: feet','Ancho: pies')),inches('wide_in',txt('Inches','Pulgadas')),
      h('div',{className:'q-end'},h('output',{}),h('button',{type:'button',className:'p-btn p-plain q-drop',onclick:()=>{room.remove();refresh();box.querySelector('input').focus();}},txt('Remove area','Quitar área'))));
    box.append(room);return room;
  };
  addRoom();
  const read=()=>[...box.children].map(r=>Object.fromEntries([...r.querySelectorAll('input')].map(x=>[x.dataset.field,x.value.trim()])));
  const is=(name,...values)=>a=>values.includes(a(name));
  const fields=[
    part(txt('1. Measurements','1. Medidas')),
    {type:'node',name:'rooms',read,node:h('fieldset',{className:'p-checks q-set'},h('legend',{},txt('Measure each room. A closet or hallway goes as another area.','Mide cada cuarto. Un clóset o pasillo va como otra área.')),box,
      h('button',{type:'button',className:'p-btn p-plain',onclick:()=>{addRoom().querySelector('input').focus();refresh();}},txt('Add area','Agregar área')))},
    {type:'node',node:area},
    part(txt('2. The new floor','2. El piso nuevo')),
    ask('floor',txt('What floor will be installed?','¿Qué piso se va a instalar?'),[['',txt('Choose','Elige')],...choices(FLOOR).map(([v,t])=>[v,v==='other'?txt('Another','Otro'):t[0].toUpperCase()+t.slice(1)])]),
    {name:'product',label:txt('Brand, color or model (optional)','Marca, color o modelo (opcional)'),maxLength:120,autocomplete:'off'},
    ask('buyer',txt('Who buys the floor?','¿Quién compra el piso?'),[['',txt('Choose','Elige')],['fixright','FixRight'],['client',txt('The client','El cliente')]]),
    {name:'waste',label:txt('Extra for cuts and waste (%)','Extra por cortes y desperdicio (%)'),type:'number',min:0,max:50,step:1,inputMode:'numeric',value:'10',required:true,hint:txt('10% is common. Raise it for diagonal layouts or rooms with many corners.','Lo común es 10%. Súbelo si va en diagonal o hay muchas esquinas.')},
    price('material_price',txt('Price of the floor per sq ft (USD)','Precio del piso por sq ft (USD)'),is('buyer','fixright')),
    price('install_price',txt('Labor to install, per sq ft (USD)','Mano de obra de instalar, por sq ft (USD)')),
    ask('under',txt('Does it need underlayment?','¿Lleva base debajo (underlayment)?')),
    price('under_price',txt('Underlayment per sq ft (USD)','Base por sq ft (USD)'),is('under','yes')),
    part(txt('3. What is there now','3. Lo que hay ahora')),
    ask('remove',txt('Does the current floor have to be removed?','¿Hay que quitar el piso actual?')),
    price('remove_price',txt('Remove and haul away, per sq ft (USD)','Quitarlo y botarlo, por sq ft (USD)'),is('remove','yes')),
    ask('level',txt('Does the subfloor need leveling or repair?','¿Hay que nivelar o reparar el subpiso?')),
    price('level_price',txt('Price for the whole repair (USD)','Precio de todo el arreglo (USD)'),is('level','yes')),
    ask('furniture',txt('Is there furniture to move?','¿Hay que mover muebles?')),
    price('furniture_price',txt('Price to move furniture (USD)','Precio por mover muebles (USD)'),is('furniture','yes')),
    part(txt('4. Edges and stairs','4. Bordes y escalera')),
    ask('base',txt('Baseboards','Zócalos (baseboards)'),[['',txt('Choose','Elige')],['no',txt('Leave them alone','No se tocan')],['same',txt('Remove and reinstall the same ones','Quitar y volver a poner los mismos')],['new',txt('Install new ones','Poner nuevos')]]),
    {name:'base_feet',when:is('base','same','new'),label:txt('Linear feet of baseboard','Pies lineales de zócalo'),type:'number',min:'0.01',max:99999,step:'0.01',inputMode:'decimal',required:true,hint:txt('Calculated from the walls of every area. Take off the door openings.','Calculado con las paredes de todas las áreas. Réstale las puertas.')},
    price('base_price',txt('Price per linear foot (USD)','Precio por pie lineal (USD)'),is('base','same','new')),
    ask('edges',txt('Does it need transition strips at doors or other floors?','¿Lleva transiciones en puertas o con otros pisos?')),
    count('edges_count',txt('How many transition strips','Cuántas transiciones'),is('edges','yes')),
    price('edges_price',txt('Price of each one, installed (USD)','Precio de cada una, instalada (USD)'),is('edges','yes')),
    ask('stairs',txt('Are there stairs to cover?','¿Hay escalera que cubrir?')),
    count('stairs_count',txt('How many steps','Cuántos escalones'),is('stairs','yes')),
    price('stairs_price',txt('Price per step (USD)','Precio por escalón (USD)'),is('stairs','yes'))
  ];
  let f,typed=false;
  const refresh=()=>{
    const rooms=read(),total=floorSize(rooms),el=f.elements;
    [...box.children].forEach((r,n)=>{r.querySelector('output').textContent=roomSize(rooms[n]).area+' sq ft';r.querySelector('.q-drop').hidden=rooms.length===1;});
    area.textContent=txt('Total area: ','Área total: ')+total.area+' sq ft';
    if(!typed)el.base_feet.value=total.border||'';
    // A question that does not apply is hidden and does not block the form.
    for(const {name,when} of fields)if(when){const on=when(x=>el[x].value);el[name].closest('label').hidden=!on;el[name].disabled=!on;}
  };
  f=form(fields.map(({when,...x})=>x),async({rooms,...a})=>{
    if(!floorSize(rooms).area)throw new PortalError('area');
    if(!demo)try{localStorage.setItem(PRICES,JSON.stringify({...saved,...Object.fromEntries(Object.entries(a).filter(([k,v])=>k.endsWith('_price')&&v!==''))}));}catch{}
    const floor=FLOOR[a.floor](),side=(ft,inch)=>(+ft||0)+' ft'+(+inch?' '+inch+' in':'');
    const detail=[txt('Measurements:','Medidas:'),...rooms.map(r=>r.description+': '+side(r.long_ft,r.long_in)+' × '+side(r.wide_ft,r.wide_in)+' = '+roomSize(r).area+' sq ft'),
      txt('Total area: ','Área total: ')+floorSize(rooms).area+' sq ft',a.product&&txt('Floor: ','Piso: ')+a.product,a.buyer==='client'&&txt('The client buys the floor. Needed: ','El cliente compra el piso. Hacen falta: ')+Math.ceil(floorSize(rooms).area*(100+ +a.waste)/100)+' sq ft'+txt(', extra for cuts included.',', con el extra por cortes.')].filter(Boolean).join('\n');
    const before=[...root.childNodes];
    quoteEditor(p,null,projects,{title:txt('Installation: ','Instalación de ')+floor,detail,items:floorLines(a,rooms,floor,txt)},()=>{show(...before);scrollTo(0,0);});
    scrollTo(0,0);
  },txt('Continue','Continuar'),()=>go(p?'obra/'+p.id+'/estimados':'estimados'));
  f.classList.add('q-form');
  f.addEventListener('input',e=>{if(e.target.name==='base_feet')typed=true;refresh();});
  refresh();
  show(topBar(),h('a',{className:'p-back',href:p?'#obra/'+p.id+'/estimados':'#estimados'},txt('‹ Back','‹ Volver')),h('h1',{},txt('Flooring estimate','Estimado de piso')),
    h('p',{className:'p-lead'},txt('Answer the questions and the portal does the math. You can change everything before saving.','Contesta las preguntas y el portal hace las cuentas. Puedes cambiar todo antes de guardar.')),f);
}
// start: lines already worked out by a survey; again: returns to its questions.
function quoteEditor(p,e,projects=[],start,again){
  const back=p?'#obra/'+p.id+'/estimados'+(e?'/'+e.id:''):'#estimados',sum=h('p',{className:'q-sum',role:'status'});
  const nameOf=x=>x?.access?.name||x?.estimates.find(y=>y.client_name)?.client_name||'';
  // created is kept so that trying again after a failure does not create the project twice.
  let chosen=p,created=null;
  const refresh=()=>{
    const t=quoteTotals(lines.amounts(),f?.elements.discount_usd.value);
    sum.textContent=txt('Total: ','Total: ')+money(t.total);
  };
  let f;const lines=quoteLines((e||start)?.items||[],()=>refresh());
  f=form([
    ...(!p&&projects.length?[{name:'who',label:txt('Who is it for?','¿Para quién es?'),required:!can('clientes'),options:[['',can('clientes')?txt('Someone new','Una persona nueva'):txt('Choose a client','Elige un cliente')],...projects.map(x=>[x.id,[x.access?.name,x.title].filter(Boolean).join(' · ')])],onchange:x=>{chosen=projects.find(y=>y.id===x.target.value)||null;f.elements.client_name.value=nameOf(chosen);f.elements.address.closest('label').hidden=!!chosen;}}]:[]),
    {name:'client_name',label:txt('Client’s name','Nombre del cliente'),value:e?.client_name??nameOf(p),required:true,maxLength:120,autocomplete:'off'},
    ...(p?[]:[{name:'address',label:txt('Address of the project (optional)','Dirección de la obra (opcional)'),maxLength:200,autocomplete:'off'}]),
    {name:'title',label:txt('Work being estimated','Trabajo del estimado'),value:(e||start)?.title,required:true,maxLength:140,placeholder:txt('Bathroom remodel','Remodelación de baño')},
    {name:'items',type:'node',...lines},
    {name:'discount_usd',label:txt('Discount (USD, optional)','Descuento (USD, opcional)'),type:'number',min:0,max:9999999999,step:'0.01',inputMode:'decimal',value:+e?.discount_usd?String(e.discount_usd):''},
    {type:'node',node:sum},
    {name:'detail',label:txt('What it includes or leaves out (optional)','Qué incluye o qué no incluye (opcional)'),type:'textarea',value:(e||start)?.detail,maxLength:4000},
    {name:'terms',label:txt('Payment and conditions (optional)','Forma de pago y condiciones (opcional)'),type:'textarea',value:e?.terms,maxLength:4000},
    {name:'issued_on',label:txt('Date','Fecha'),type:'date',value:e?.issued_on||today(),required:true},
    {name:'valid_until',label:txt('Valid until (optional)','Válido hasta (opcional)'),type:'date',value:e?.valid_until||''}
  ],async({who,address,...v})=>{
    const t=quoteTotals(v.items,v.discount_usd);
    if(t.total<0)throw new PortalError('discount');
    if(v.valid_until&&v.valid_until<v.issued_on)throw new PortalError('dates');
    if(e?.status==='approved'&&t.total!==totals({estimates:[e],payments:[]}).agreed&&!confirm(txt('This estimate is already approved. The client’s balance will change. Save it?','Este estimado ya está aprobado. El balance del cliente va a cambiar. ¿Guardarlo?')))return;
    const made=chosen||(created??=await store.save('projects',{title:v.title,address,status:'planning'}));
    const row=await store.save('estimates',{...(e?{id:e.id}:{project_id:made.id,status:'draft'}),...v,discount_usd:t.discount/100,amount_usd:t.total/100,valid_until:v.valid_until||null});
    current=null;go('obra/'+made.id+'/estimados/'+row.id);
  },e?txt('Save changes','Guardar cambios'):txt('Generate estimate','Generar estimado'),()=>go(back.slice(1)));
  f.classList.add('q-form');f.addEventListener('input',refresh);refresh();
  show(topBar(),again?h('button',{type:'button',className:'p-btn p-plain q-again',onclick:again},txt('‹ Back to the questions','‹ Volver a las preguntas')):h('a',{className:'p-back',href:back},txt('‹ Back','‹ Volver')),h('h1',{},e?txt('Edit estimate','Editar estimado'):start?txt('Review the estimate','Revisa el estimado'):txt('New estimate','Nuevo estimado')),
    h('p',{className:'p-lead'},p?p.title:txt('For someone new, it creates the project too. The client’s invoice number can wait until they hire you.','Si la persona es nueva, también crea la obra. El número de factura del cliente puede esperar hasta que te contrate.')),
    f);
}
function quoteView(p,e){
  const t=quoteTotals(e.items,e.discount_usd),message=txt('Hi! Your FixRight estimate is ready at https://fixrightga.com/portal.html. Sign in with your invoice number and the last 4 digits of your phone.','¡Hola! Tu estimado de FixRight está listo en https://fixrightga.com/portal.html. Entra con tu número de factura y los últimos 4 números de tu teléfono.');
  const setStatus=async status=>{await store.save('estimates',{id:e.id,status});await reload();};
  const name=fileName([txt('FixRight estimate','Estimado FixRight'),e.client_name,e.title]),company=['FixRight Home Renovations LLC','Atlanta, Georgia','(786) 956-7489','fixrightga.com'];
  const facts=[[txt('Client','Cliente'),e.client_name],[txt('Work','Trabajo'),e.title],[txt('Address','Dirección'),p.address],[txt('Date','Fecha'),day(e.issued_on)],[txt('Valid until','Válido hasta'),day(e.valid_until)]].filter(x=>x[1]);
  const each=i=>(+i.quantity!==1||i.unit)&&new Intl.NumberFormat('en-US').format(i.quantity)+(i.unit?' '+i.unit:'')+' × '+money(Math.round(i.price*100));
  const sections=[[txt('What it includes','Qué incluye'),e.detail],[txt('Payment and conditions','Forma de pago y condiciones'),e.terms]].filter(x=>x[1]);
  const totalRows=[...(t.discount>0?[[txt('Subtotal','Subtotal'),t.subtotal],[txt('Discount','Descuento'),-t.discount]]:[]),[txt('Total','Total'),t.total]];
  // Made as soon as the estimate opens: phones only allow sharing right after the tap.
  let file=null;
  const make=()=>file??=estimatePdf({name,company,heading:txt('Estimate','Estimado'),facts,items:e.items.map(i=>({text:i.description,amount:money(lineCents(i)),detail:each(i)})),totals:totalRows.map(([a,b])=>[a,money(b)]),sections}).catch(x=>{file=null;throw x;});
  make().catch(()=>{});
  const download=async()=>{
    const url=URL.createObjectURL(await make()),a=h('a',{href:url,download:name});
    document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),6e4);
  };
  const share=async()=>{
    try{await navigator.share({files:[await make()],title:name.replace(/\.pdf$/,'')});}
    catch(x){if(x.name!=='AbortError')throw x.name==='NotAllowedError'?new PortalError('share'):x;} // AbortError: they closed the menu.
  };
  let canShare=false;try{canShare=!!navigator.canShare?.({files:[new File(['x'],'x.pdf',{type:'application/pdf'})]});}catch{}
  const print=()=>{
    // The browser suggests the page title as the name of the PDF.
    const old=document.title;document.title=name.replace(/\.pdf$/,'');
    addEventListener('afterprint',()=>{document.title=old;},{once:true});window.print();
  };
  const row=(label,cents,kind)=>h('div',{className:'p-split '+(kind||'')},h('span',{},label),h('span',{className:'p-money'},money(cents)));
  show(topBar(),h('a',{className:'p-back',href:'#obra/'+p.id+'/estimados'},txt('‹ All estimates','‹ Todos los estimados')),
    h('div',{className:'p-row q-status'},chip(ESTIMATE[e.status](),e.status)),
    h('div',{className:'p-row p-tools'},canShare&&button(txt('Share PDF','Compartir PDF'),share,'main'),button(txt('Download PDF','Descargar PDF'),download,canShare?'plain':'main')),
    canShare&&h('p',{className:'p-dim q-hint'},txt('With “Share PDF” you choose the contact and the app: Messages, WhatsApp, email…','Con “Compartir PDF” eliges el contacto y la aplicación: Mensajes, WhatsApp, correo…')),
    h('div',{className:'p-row p-tools'},staff&&e.status==='draft'&&button(txt('Show it to the client','Mostrar al cliente'),()=>setStatus('pending')),
      h('button',{type:'button',className:'p-btn p-plain',onclick:print},txt('Print','Imprimir')),
      staff&&h('a',{className:'p-btn p-plain',href:'#obra/'+p.id+'/estimados/'+e.id+'/editar'},txt('Edit','Editar')),
      staff&&p.access&&e.status==='pending'&&h('a',{className:'p-btn p-plain',href:'sms:'+p.access.phone+'?&body='+encodeURIComponent(message)},txt('Text the client','Avisar por mensaje')),
      staff&&opener(txt('Change status','Cambiar estado'),close=>form([{name:'status',label:txt('Status','Estado'),value:e.status,options:choices(ESTIMATE),hint:txt('Only approved estimates count toward the total.','Solo los aprobados suman al total de la obra.')}],v=>setStatus(v.status),txt('Save','Guardar'),close),'plain')),
    staff&&can('clientes')&&!p.access&&h('p',{className:'p-dim q-hint'},txt('This client cannot sign in yet, so send the PDF. To let them in, add their phone and invoice in “Client and details”.','Este cliente todavía no puede entrar al portal; compártele el PDF. Para que entre, agrega su teléfono y factura en “Cliente y datos”.')),
    h('article',{className:'q-sheet'},
      h('div',{className:'q-head'},h('img',{src:'fixright-logo.png',alt:'FixRight Home Renovations'}),h('p',{},h('strong',{},company[0]),company.slice(1).flatMap(x=>[h('br'),x]))),
      h('h1',{},txt('Estimate','Estimado')),
      h('dl',{className:'q-facts'},facts.map(([a,b])=>h('div',{},h('dt',{},a),h('dd',{},b)))),
      h('ul',{className:'q-items'},e.items.map(i=>h('li',{},h('div',{className:'p-split'},h('span',{},i.description),h('span',{className:'p-money'},money(lineCents(i)))),
        each(i)&&h('span',{className:'p-dim'},each(i))))),
      h('div',{className:'q-total'},totalRows.map(([label,cents],n)=>row(label,cents,n===totalRows.length-1&&'q-grand'))),
      sections.map(([title,text])=>[h('h2',{},title),h('p',{className:'p-text'},text)])));
}
const opens=x=>staff?can(x.part):!x.staff;
function draw(p,tab,item,action){
  if(tab==='estimados'&&item){
    const e=p.estimates.find(x=>x.id===item&&x.items?.length);
    if(staff&&item==='piso')return floorSurvey(p);
    if(staff&&(item==='nuevo'||e&&action==='editar'))return quoteEditor(p,e);
    if(e)return quoteView(p,e);
  }
  const t=totals(p),many=staff||current.many;
  const fact=(label,value,extra)=>h('div',{className:'p-fact '+(extra||'')},h('dt',{},label),h('dd',{},value));
  const names=Object.entries(TABS).filter(([,x])=>opens(x));
  const work=!staff||can('avances'),amounts=!staff||can('pagos');
  show(topBar(),many&&h('a',{className:'p-back',href:'#'},staff?txt('‹ All clients','‹ Todos los clientes'):txt('‹ My projects','‹ Mis obras')),
    h('h1',{},p.title),
    h('div',{className:'p-row'},chip(PROJECT[p.status](),p.status),p.address&&h('span',{className:'p-dim'},p.address),p.target_date&&p.status!=='done'&&h('span',{className:'p-dim'},txt('Expected finish: ','Entrega estimada: ')+day(p.target_date))),
    (work||amounts)&&h('section',{className:'p-summary','aria-label':txt('Summary','Resumen')},work&&progress(p.progress),
      amounts&&h('dl',{},fact(txt('Approved total','Total aprobado'),t.agreed?money(t.agreed):'—'),fact(txt('Paid','Pagado'),money(t.paid)),
        t.agreed&&t.balance<0?fact(txt('Credit','Saldo a favor'),money(-t.balance),'p-due'):fact(txt('Balance','Balance pendiente'),t.agreed?money(t.balance):'—','p-due'))),
    h('nav',{className:'p-tabs','aria-label':txt('Project sections','Secciones de la obra')},names.map(([key,x])=>h('a',{href:'#obra/'+p.id+'/'+key,'aria-current':key===tab?'page':null},x.label(),staff&&key==='sugerencias'&&p.unread>0&&h('span',{className:'p-count'},String(p.unread))))),
    h('div',{className:'p-body'},TABS[tab].draw(p).flat(2).filter(Boolean)));
  const nav=root.querySelector('.p-tabs'),on=nav.querySelector('[aria-current]');
  nav.scrollLeft=on.offsetLeft-nav.offsetLeft-20;
}
async function route(){
  if(!demo&&location.hash.startsWith('#invitacion/'))return welcome(location.hash.slice(12));
  if(!store.signedIn())return login();
  const mine=++turn;
  if(!root.childElementCount)show(h('p',{role:'status'},txt('Loading…','Cargando…')));
  try{
    const role=await store.role();staff=!!role;owner=!!role?.owner;parts=role?.parts||[];
    const mode=staff&&(owner?'owner':parts.join());
    if(owner&&location.hash==='#administradores'){const members=await store.team();if(mine===turn){current=null;team(members);}return;}
    if(staff&&!onProjects()&&!can('inventario')){
      current=null;return show(topBar(),h('h1',{},txt('FixRight team','Equipo FixRight')),empty(txt('You cannot open anything yet. Ask FixRight’s owner to choose what you can see.','Todavía no puedes abrir nada. Pídele al dueño de FixRight que elija qué puedes ver.')));
    }
    if(staff&&can('inventario')&&(location.hash.startsWith('#inventario')||!onProjects())){
      const [items,size]=await Promise.all([store.inventory(),store.warehouse()]);
      if(mine===turn){current=null;inventory(items,size,{materiales:'material',almacen:'board'}[location.hash.split('/')[1]]||'tool');}
      return;
    }
    if(staff&&can('pagos')&&/^#estimados(\/|$)/.test(location.hash)){
      const projects=await store.projects(),which=location.hash.split('/')[1];
      if(mine===turn){current=null;if(which==='piso')floorSurvey(null,projects);else if(which==='nuevo')quoteEditor(null,null,projects);else estimates(projects);}
      return;
    }
    let [,id,tab,item='',action='']=location.hash.slice(1).split('/');
    if(!location.hash.startsWith('#obra/'))id='';
    if(!TABS[tab]||!opens(TABS[tab])){tab=Object.keys(TABS).find(k=>opens(TABS[k]));item='';}
    const place=[tab,item,action].join('/');
    // Moving between sections of the same project does not need the network again.
    if(id&&current?.project?.id===id&&current.mode===mode&&current.place!==place&&Date.now()-loadedAt<3e6){if(mine===turn){current.place=place;draw(current.project,tab,item,action);}return;}
    let many=false;
    if(!id||!staff){
      const projects=await store.projects();
      if(mine!==turn)return;
      // FixRight changed or removed this client's access.
      if(!staff&&!projects.length){await store.signOut();return login();}
      many=projects.length>1;
      if(!id&&(staff||projects.length!==1)){current=null;return list(projects);}
      id||=projects[0].id;
    }
    const project=await store.project(id);
    if(mine!==turn)return;
    if(!project){current=null;return go('');}
    current={id,place,mode,many,project};loadedAt=Date.now();draw(project,tab,item,action);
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
