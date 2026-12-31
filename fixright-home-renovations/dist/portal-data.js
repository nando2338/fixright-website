// Data for "Mi obra": the real store (Supabase) and the sample one share the same methods.
export const cents=x=>Math.round(Number(x||0)*100);
export function totals(project){
  const agreed=project.estimates.filter(e=>e.status==='approved').reduce((n,e)=>n+cents(e.amount_usd),0);
  const paid=project.payments.reduce((n,p)=>n+cents(p.amount_usd),0);
  return {agreed,paid,balance:agreed-paid};
}
// Each line is rounded to the cent, the same way the database does it (estimados.sql).
export const lineCents=i=>Math.round(cents(i.quantity)*cents(i.price)/100);
export function quoteTotals(items,discount){
  const subtotal=items.reduce((n,i)=>n+lineCents(i),0),off=cents(discount);
  return {subtotal,discount:off,total:subtotal-off};
}
// Flooring: measurements in feet and inches, areas in square feet, borders in linear feet.
const two=n=>Math.round(n*100)/100;
export function roomSize(r){
  const long=+r.long_ft+(+r.long_in||0)/12,wide=+r.wide_ft+(+r.wide_in||0)/12;
  return {area:two(long*wide),border:two(2*(long+wide))};
}
export function floorSize(rooms){
  const sizes=rooms.map(roomSize);
  return {area:two(sizes.reduce((n,s)=>n+s.area,0)),border:two(sizes.reduce((n,s)=>n+s.border,0))};
}
// Turns the answers into the lines of the estimate. Every price comes from whoever fills it in.
export function floorLines(a,rooms,floor,tr){
  const {area}=floorSize(rooms),lines=[];
  const add=(description,quantity,unit,price)=>+quantity>0&&lines.push({description,quantity:+quantity,unit,price:+price});
  if(a.buyer==='fixright')add(tr('Material: ','Material: ')+(a.product||floor)+(+a.waste?tr(' (includes '+a.waste+'% extra for cuts)',' (incluye '+a.waste+'% extra por cortes)'):''),two(area*(1+a.waste/100)),'sq ft',a.material_price);
  add(tr('Installation: ','Instalación: ')+floor,area,'sq ft',a.install_price);
  if(a.remove==='yes')add(tr('Remove and haul away the current floor','Quitar y botar el piso actual'),area,'sq ft',a.remove_price);
  if(a.under==='yes')add(tr('Underlayment','Base para el piso (underlayment)'),area,'sq ft',a.under_price);
  if(a.level==='yes')add(tr('Level or repair the subfloor','Nivelar o reparar el subpiso'),1,'',a.level_price);
  if(a.base!=='no')add(a.base==='new'?tr('New baseboards, installed','Zócalos (baseboards) nuevos, instalados'):tr('Remove and reinstall the current baseboards','Quitar y volver a poner los zócalos (baseboards)'),a.base_feet,tr('linear ft','pies lineales'),a.base_price);
  if(a.edges==='yes')add(tr('Transition strips between floors','Transiciones entre pisos'),a.edges_count,tr('pieces','piezas'),a.edges_price);
  if(a.stairs==='yes')add(tr('Stairs','Escalera'),a.stairs_count,tr('steps','escalones'),a.stairs_price);
  if(a.furniture==='yes')add(tr('Move furniture','Mover muebles'),1,'',a.furniture_price);
  return lines;
}
const newest=key=>(a,b)=>b[key].localeCompare(a[key])||String(b.created_at).localeCompare(String(a.created_at));
export function arrange(p){
  p.updates.sort(newest('happened_on'));p.payments.sort(newest('paid_on'));p.estimates.sort(newest('issued_on'));
  p.media.sort(newest('created_at'));p.suggestions.sort(newest('created_at'));
  p.progress=p.updates[0]?.progress??0;
  p.unread=p.suggestions.filter(s=>s.status==='new').length;
  return p;
}
export const MAX_FILE=50*1024*1024;
const BUCKET='fixright-obras',KEY='fixright-portal-session';
const TABLES={updates:'fr_updates',media:'fr_media',estimates:'fr_estimates',payments:'fr_payments',suggestions:'fr_suggestions',projects:'fr_projects',inventory:'fr_inventory',warehouse:'fr_warehouse'};
// Places in the storage room are named like spreadsheet cells: letter for the column, number for the row.
// What the owner can open to each person. The database keeps the same list (permisos.sql).
export const PARTS=['clientes','avances','pagos','sugerencias','inventario'];
export const letter=n=>String.fromCharCode(65+n);
export const cleanSpot=text=>text.toUpperCase().replace(/[\s-]/g,'');
export const spotFits=(spot,size)=>/^[A-Z][1-9]\d?$/.test(spot)&&spot.charCodeAt(0)-65<size.letters&&+spot.slice(1)<=size.numbers;
// Materials that ran out or reached the amount chosen as the warning.
export const isLow=item=>item.kind==='material'&&(+item.quantity===0||(item.minimum!==null&&+item.quantity<=+item.minimum));
export class PortalError extends Error{constructor(code){super(code);this.code=code;}}

export function liveStore(url,key,{fetcher=(...a)=>fetch(...a),storage=localStorage}={}){
  let session=null,refreshing=null,invited=null;
  try{session=JSON.parse(storage.getItem(KEY));}catch{}
  const keep=s=>{
    session=s&&{access:s.access_token,refresh:s.refresh_token,until:Date.now()+(s.expires_in-60)*1000};
    try{session?storage.setItem(KEY,JSON.stringify(session)):storage.removeItem(KEY);}catch{}
  };
  const raw=(path,method,body,token,headers)=>fetcher(url+path,{method,credentials:'omit',headers:{apikey:key,'Content-Type':'application/json',Prefer:'return=representation',...(token&&{Authorization:'Bearer '+token}),...headers},body:body===undefined?undefined:JSON.stringify(body)}).catch(()=>{throw new PortalError('network');});
  async function token(){
    if(!session)throw new PortalError('signin');
    if(Date.now()<session.until)return session.access;
    refreshing??=(async()=>{
      const r=await raw('/auth/v1/token?grant_type=refresh_token','POST',{refresh_token:session.refresh});
      if(r.status>=500)throw new PortalError('network');
      if(!r.ok){keep(null);throw new PortalError('signin');}
      keep(await r.json());
    })().finally(()=>{refreshing=null;});
    await refreshing;return session.access;
  }
  async function api(path,method='GET',body,headers){
    const r=await raw(path,method,body,await token(),headers);
    if(r.status===401){keep(null);throw new PortalError('signin');}
    if(!r.ok)throw new PortalError(r.status===409?'taken':'failed');
    const text=await r.text();return text?JSON.parse(text):null;
  }
  async function sign(paths){
    if(!paths.length)return {};
    const signed=await api('/storage/v1/object/sign/'+BUCKET,'POST',{expiresIn:3600,paths});
    return Object.fromEntries(signed.filter(s=>s.signedURL).map(s=>[s.path,url+'/storage/v1'+s.signedURL]));
  }
  const removeFiles=paths=>api('/storage/v1/object/'+BUCKET,'DELETE',{prefixes:paths});
  return {
    demo:false,
    signedIn:()=>!!session,
    async signIn(email,password){
      const r=await raw('/auth/v1/token?grant_type=password','POST',{email,password});
      if(r.status===400)throw new PortalError('credentials');
      if(!r.ok)throw new PortalError('failed');
      keep(await r.json());
    },
    async clientSignIn(invoice,phone4){
      const r=await fetcher('/api/fixright-portal-login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({invoice,phone4})}).catch(()=>{throw new PortalError('network');});
      const data=await r.json().catch(()=>({}));
      if(data.status==='ok')return keep(data.session);
      throw new PortalError(r.status===429?'locked':r.status===401||r.status===400?'invoice':'failed');
    },
    async signOut(){try{await raw('/auth/v1/logout?scope=local','POST',{},session?.access);}catch{}keep(null);},
    // The administrator's own row: {owner,parts} or nothing.
    async role(){return (await api('/rest/v1/fr_staff?select=owner,parts&role=eq.admin'))[0]||null;},
    inventory:()=>api('/rest/v1/fr_inventory?select=*'),
    warehouse:async()=>(await api('/rest/v1/fr_warehouse?select=*'))[0],
    async move(item,change){
      const [row]=await api('/rest/v1/rpc/fr_inventory_move','POST',{p_id:item.id,p_change:change});
      if(!row)throw new PortalError('failed');
      return row;
    },
    team:()=>api('/rest/v1/rpc/fr_team','POST',{}),
    async removeStaff(user){if(!await api('/rest/v1/rpc/fr_team_remove','POST',{p_user:user}))throw new PortalError('failed');},
    async setParts(user,parts){if(!await api('/rest/v1/rpc/fr_team_set','POST',{p_user:user,p_parts:parts}))throw new PortalError('failed');},
    // A new administrator ({name,email,parts}) or a new link for one already on the list ({user}).
    async staffLink(row){
      const r=await fetcher('/api/fixright-portal-staff',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+await token()},body:JSON.stringify(row)}).catch(()=>{throw new PortalError('network');});
      const data=await r.json().catch(()=>({}));
      if(data.status==='ok')return data.token;
      if(data.status==='signin')keep(null);
      throw new PortalError({signin:'signin',taken:'email'}[data.status]||'failed');
    },
    // The link works once, so its session is kept in case the password has to be corrected.
    async choosePassword(link,password){
      if(invited?.link!==link){
        const r=await raw('/auth/v1/verify','POST',{type:'recovery',token_hash:link});
        if(r.status>=500||r.status===429)throw new PortalError('failed');
        if(!r.ok)throw new PortalError('link');
        invited={link,session:await r.json()};
      }
      const r=await raw('/auth/v1/user','PUT',{password},invited.session.access_token);
      if(r.status===422)throw new PortalError('weak');
      if(!r.ok)throw new PortalError('failed');
      keep(invited.session);invited=null;
    },
    async projects(){
      const rows=await api('/rest/v1/fr_projects?select=*,updates:fr_updates(progress,happened_on,created_at),estimates:fr_estimates(id,title,items,amount_usd,status,client_name,issued_on,created_at),payments:fr_payments(amount_usd,paid_on,created_at),suggestions:fr_suggestions(status,created_at),access:fr_access(name,invoice)&order=created_at.desc');
      return rows.map(p=>arrange({...p,access:[p.access].flat()[0]||null,media:[]}));
    },
    async project(id){
      const rows=await api('/rest/v1/fr_projects?id=eq.'+encodeURIComponent(id)+'&select=*,updates:fr_updates(*),media:fr_media!fr_media_project_id_fkey(*),estimates:fr_estimates(*),payments:fr_payments(*),suggestions:fr_suggestions(*),access:fr_access(*)');
      if(!rows.length)return null;
      const p=arrange(rows[0]);
      p.access=[p.access].flat()[0]||null;
      if(p.access){
        const [tries]=await api('/rest/v1/fr_login_attempts?key=eq.'+encodeURIComponent('inv:'+p.access.invoice_key));
        p.access.locked=!!tries&&(tries.failures>=10||Date.parse(tries.locked_until)>Date.now());
      }
      const links=await sign([...p.media.map(m=>m.path),...p.estimates.map(e=>e.file_path).filter(Boolean)]);
      for(const m of p.media)m.url=links[m.path];
      for(const e of p.estimates)e.url=links[e.file_path];
      return p;
    },
    async save(kind,row){
      const {id,...rest}=row;
      const rows=await api('/rest/v1/'+TABLES[kind]+(id?'?id=eq.'+id:''),id?'PATCH':'POST',rest);
      if(!rows?.length)throw new PortalError('failed');
      return rows[0];
    },
    async remove(kind,row){
      const path=row.path||row.file_path;
      if(path)await removeFiles([path]);
      await api('/rest/v1/'+TABLES[kind]+'?id=eq.'+row.id,'DELETE');
    },
    removeFiles,
    async upload(project,file,onProgress=()=>{}){
      const extension={'image/jpeg':'jpg','image/png':'png','image/webp':'webp','video/mp4':'mp4','video/quicktime':'mov','video/webm':'webm','application/pdf':'pdf'}[file.type];
      if(!extension)throw new PortalError('type');
      if(file.size>MAX_FILE)throw new PortalError('large');
      const path=project+'/'+crypto.randomUUID()+'.'+extension,access=await token();
      await new Promise((done,fail)=>{
        const x=new XMLHttpRequest();
        x.open('POST',url+'/storage/v1/object/'+BUCKET+'/'+path);
        x.setRequestHeader('apikey',key);x.setRequestHeader('Authorization','Bearer '+access);x.setRequestHeader('Content-Type',file.type);
        x.upload.onprogress=e=>e.lengthComputable&&onProgress(e.loaded/e.total);
        x.onload=()=>x.status<300?done():fail(new PortalError(x.status===413?'large':'failed'));
        x.onerror=()=>fail(new PortalError('network'));
        x.send(file);
      });
      return path;
    },
    async saveAccess(project,row){
      if(row)await api('/rest/v1/fr_access?on_conflict=project_id','POST',{project_id:project,...row},{Prefer:'resolution=merge-duplicates'});
      else await api('/rest/v1/fr_access?project_id=eq.'+project,'DELETE');
    },
    unlock:access=>api('/rest/v1/fr_login_attempts?key=eq.'+encodeURIComponent('inv:'+access.invoice_key),'DELETE')
  };
}

// Invented names, amounts and dates. The photos are the ones already published on the site.
export function sampleStore(tr){
  let staff=false,next=100;
  const id=()=>'sample-'+next++,at=d=>d+'T15:00:00Z';
  const files={};
  const make=()=>[
    {id:'bath',title:tr('Primary bathroom','Baño principal'),address:'Atlanta, GA',status:'active',start_date:'2026-12-01',target_date:'2027-01-15',created_at:at('2026-12-01'),
      updates:[
        {id:'u3',happened_on:'2026-12-22',progress:65,note:tr('Tile is going up in the shower. Next step: grout and seal the joints.','Estamos instalando la cerámica de la ducha. Próximo paso: aplicar y sellar las juntas.'),created_at:at('2026-12-22')},
        {id:'u2',happened_on:'2026-12-14',progress:40,note:tr('Plumbing is in place and the shower is waterproofed.','La plomería quedó lista y la ducha ya está impermeabilizada.'),created_at:at('2026-12-14')},
        {id:'u1',happened_on:'2026-12-03',progress:15,note:tr('We removed the old bathtub, tile and vanity.','Retiramos la bañera, la cerámica y el mueble anteriores.'),created_at:at('2026-12-03')}],
      media:[
        {id:'m1',update_id:'u3',kind:'photo',url:'bath.jpg',caption:tr('Shower wall','Pared de la ducha'),created_at:at('2026-12-22')},
        {id:'m2',update_id:null,kind:'video',url:'apartment.mp4',caption:tr('Walkthrough','Recorrido'),created_at:at('2026-12-21')},
        {id:'m3',update_id:'u2',kind:'photo',url:'work63.webp',caption:'',created_at:at('2026-12-14')}],
      estimates:[
        {id:'e2',title:tr('Heated floor (additional)','Piso con calefacción (adicional)'),detail:tr('Materials and installation. The thermostat is included.','Material e instalación. El termostato está incluido.'),amount_usd:1200,client_name:tr('Sample client','Cliente de ejemplo'),discount_usd:75,valid_until:'2027-01-19',terms:tr('50% to begin and 50% when finished.','50% para empezar y 50% al terminar.'),
          items:[{description:tr('Heating mat','Malla de calefacción'),quantity:60,unit:'sq ft',price:12.5},{description:tr('Installation and electrical connection','Instalación y conexión eléctrica'),quantity:1,unit:'',price:525}],status:'pending',issued_on:'2026-12-20',created_at:at('2026-12-20')},
        {id:'e1',title:tr('Primary bathroom remodel','Remodelación del baño principal'),detail:tr('Demolition, plumbing, waterproofing, tile, vanity and paint.','Demolición, plomería, impermeabilización, cerámica, mueble y pintura.'),amount_usd:10000,status:'approved',issued_on:'2026-11-24',created_at:at('2026-11-24')}],
      payments:[
        {id:'p2',paid_on:'2026-12-15',amount_usd:3000,method:'zelle',note:tr('Second payment','Segundo pago'),created_at:at('2026-12-15')},
        {id:'p1',paid_on:'2026-12-01',amount_usd:3000,method:'check',note:tr('Deposit','Depósito inicial'),created_at:at('2026-12-01')}],
      suggestions:[{id:'s1',body:tr('Could we add a shelf inside the shower?','¿Podemos poner una repisa dentro de la ducha?'),status:'accepted',reply:tr('Yes. It will be on the back wall, at the height you choose.','Sí. Irá en la pared del fondo, a la altura que prefieras.'),created_at:at('2026-12-10')}],
      access:{name:tr('Sample client','Cliente de ejemplo'),phone:'4045550123',invoice:'123456',locked:false}},
    {id:'kitchen',title:tr('Kitchen','Cocina'),address:'Decatur, GA',status:'planning',start_date:'2027-01-18',target_date:null,created_at:at('2026-11-20'),
      updates:[],media:[],estimates:[{id:'e3',title:tr('Kitchen remodel','Remodelación de cocina'),detail:'',amount_usd:18500,status:'pending',issued_on:'2026-12-18',created_at:at('2026-12-18')}],payments:[],suggestions:[],access:null}
  ];
  const stock=()=>[
    {kind:'tool',name:tr('Table saw','Sierra de mesa'),quantity:1,status:'in_use',location:tr('Bathroom project','Obra del baño'),spot:'C4',note:tr('10-inch blade','Disco de 10 pulgadas')},
    {kind:'tool',name:tr('Cordless drill','Taladro inalámbrico'),quantity:3,status:'available',location:tr('Van','Camioneta'),spot:'A1',note:''},
    {kind:'tool',name:tr('Tile cutter','Cortadora de cerámica'),quantity:1,status:'repair',location:tr('Repair shop','Taller de reparación'),spot:'A1',note:''},
    {kind:'material',name:tr('White grout','Boquilla blanca'),quantity:2,unit:tr('bags','bolsas'),minimum:3,location:'',spot:'B3',note:''},
    {kind:'material',name:tr('Drywall screws','Tornillos para drywall'),quantity:8,unit:tr('boxes','cajas'),minimum:2,location:tr('Van','Camioneta'),spot:'B1',note:''},
    {kind:'material',name:tr('White wall paint','Pintura blanca de pared'),quantity:4.5,unit:tr('gallons','galones'),minimum:2,location:'',spot:'B3',note:tr('Satin','Satinada')}
  ].map((item,i)=>({unit:'',minimum:null,spot:'',status:'available',...item,id:'item-'+i}));
  const people=()=>[
    {user_id:'boss',name:tr('You','Tú'),email:'dueno@example.com',owner:true,entered:true,parts:[]},
    {user_id:'site',name:tr('Site lead (sample)','Encargado de obra (ejemplo)'),email:'obra@example.com',owner:false,entered:true,parts:['avances','inventario']},
    {user_id:'office',name:tr('Office (sample)','Oficina (ejemplo)'),email:'oficina@example.com',owner:false,entered:true,parts:['clientes','pagos','sugerencias']}
  ];
  let members=people(),as=null; // as: whose screen the owner is trying out
  let all=make(),items=stock(),size={id:true,letters:6,numbers:6};
  // Like the database, it leaves out what the person being tried out cannot open.
  const hidden={clientes:{access:null},avances:{updates:[],media:[]},pagos:{estimates:[],payments:[]},sugerencias:{suggestions:[]}};
  const copy=p=>arrange(Object.assign(structuredClone(p),{estimates:structuredClone(p.estimates).filter(e=>staff||e.status!=='draft')},...Object.keys(hidden).filter(x=>staff&&as&&!as.parts.includes(x)).map(x=>structuredClone(hidden[x]))));
  const owner=row=>all.find(p=>p.id===row.project_id);
  return {
    demo:true,
    get staff(){return staff;},
    get as(){return as;},
    view(asStaff,person=null){staff=asStaff;as=person;},
    translate(){all=make();items=stock();members=people();as=null;},
    signedIn:()=>true,
    signOut:async()=>{},
    role:async()=>{const m=members.find(m=>as?m.user_id===as.user_id:m.owner);return staff?{owner:m.owner,parts:[...m.parts]}:null;},
    team:async()=>structuredClone(members),
    async setParts(user,parts){members.find(m=>m.user_id===user).parts=parts;},
    async removeStaff(user){members=members.filter(m=>m.user_id!==user);},
    async staffLink(row){if(!row.user)members.push({...row,user_id:id(),owner:false,entered:false});return 'ejemplo';},
    inventory:async()=>staff?structuredClone(items):[],
    warehouse:async()=>({...size}),
    async move(item,change){const row=items.find(x=>x.id===item.id);row.quantity=Math.max(row.quantity+change,0);return {...row};},
    projects:async()=>(staff?all:all.slice(0,1)).map(copy),
    async project(key){const p=all.find(p=>p.id===key);return p&&(staff||p===all[0])?copy(p):null;},
    async save(kind,row){
      if(kind==='warehouse')return size={...size,...row};
      if(kind==='inventory'){
        const old=items.find(x=>x.id===row.id),made={...old,...row,id:old?.id||id()};
        items=[...items.filter(x=>x!==old),made];return {...made};
      }
      if(kind==='projects'){
        const old=all.find(p=>p.id===row.id);
        if(old)return Object.assign(old,row);
        const p={...row,id:id(),created_at:new Date().toISOString(),updates:[],media:[],estimates:[],payments:[],suggestions:[],access:null};all.unshift(p);return p;
      }
      if(row.id)for(const p of all){const old=p[kind].find(x=>x.id===row.id);if(old)return Object.assign(old,row);}
      const made={status:'new',reply:'',...row,id:id(),created_at:new Date().toISOString(),url:files[row.path||row.file_path]};
      owner(row)[kind].push(made);return made;
    },
    async remove(kind,row){
      if(kind==='inventory'){items=items.filter(x=>x.id!==row.id);return;}
      for(const p of all)p[kind]=p[kind].filter(x=>x.id!==row.id);
      if(kind==='updates')for(const p of all)for(const m of p.media)if(m.update_id===row.id)m.update_id=null;
    },
    removeFiles:async()=>{},
    async upload(project,file,onProgress=()=>{}){if(file.size>MAX_FILE)throw new PortalError('large');const path=project+'/'+id();files[path]=URL.createObjectURL(file);onProgress(1);return path;},
    async saveAccess(project,row){all.find(p=>p.id===project).access=row&&{...row,locked:false};},
    unlock:async()=>{}
  };
}
