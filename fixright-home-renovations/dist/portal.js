// Use only a public Supabase publishable key. Keep auth sessions in memory.
const projectURL='',publishableKey='';
const en=document.documentElement.lang!=='es',tr=(a,b)=>en?a:b;
const ui=document.getElementById('portal');
let session=null,project='',role='';
function node(tag,label,parent=ui){
 const n=document.createElement(tag);n.textContent=label;parent.append(n);return n;
}
function statusError(){document.getElementById('feedback').textContent=tr('Unable to complete this action. Check access and try again.','No se pudo completar la acción. Revisa tu acceso e inténtalo de nuevo.')}
function action(label,fn,parent){
 const b=node('button',label,parent);b.type='button';b.onclick=async()=>{b.disabled=true;try{await fn()}catch{statusError()}finally{b.disabled=false}};return b
}
async function api(path,data,method=data?'POST':'GET'){
 const headers={apikey:publishableKey,'Content-Type':'application/json'};
 if(session)headers.Authorization='Bearer '+session;
 const r=await fetch(projectURL+path,{headers,method,body:data?JSON.stringify(data):undefined,credentials:'omit'});
 if(!r.ok){if(r.status===401&&session){session=null;login()}throw Error()}
 const s=await r.text();return s?JSON.parse(s):null;
}
function start(title){ui.replaceChildren();node('h2',title);node('p','').id='feedback';document.getElementById('feedback').role='status'}
function field(label,type,parent=ui){let n=node('input','',node('label',label,parent));n.type=type;n.required=true;return n}
function login(){
 start(tr('Project access','Acceso a mi obra'));
 const f=node('form',''),email=field('Email','email',f),pwd=field(tr('Password','Contraseña'),'password',f);pwd.minLength=10;
 const go=node('button',tr('Sign in','Entrar'),f);
 f.onsubmit=async e=>{e.preventDefault();go.disabled=true;try{const r=await api('/auth/v1/token?grant_type=password',{email:email.value,password:pwd.value});session=r.access_token;await home()}catch{statusError()}finally{go.disabled=false}};
 for(const create of [true,false])action(create?tr('Sign up','Crear cuenta'):tr('Reset password','Recuperar contraseña'),async()=>{
 if(!email.reportValidity()||(create&&!pwd.reportValidity()))return;
 await api(create?'/auth/v1/signup':'/auth/v1/recover?redirect_to='+encodeURIComponent(location.origin+location.pathname),create?{email:email.value,password:pwd.value}:{email:email.value});
 pwd.value='';document.getElementById('feedback').textContent=tr('Check your email for further instructions.','Revisa tu correo para continuar.')})
}
async function home(){
 start(tr('My projects','Mis obras'));
 action(tr('Sign out','Salir'),async()=>{try{await api('/auth/v1/logout',{})}finally{session=null;login()}});
 const rows=await api('/rest/v1/fr_members?select=role,project_id,fr_projects(title)');
 if(!session)return;
 if(!rows.length)node('p',tr('Your account has no assigned projects.','Tu cuenta aún no tiene obras asignadas.'));
 for(const r of rows)action(r.fr_projects.title,()=>{role=r.role;project=r.project_id;return show()})
}
async function show(){
 const selected=project,q='?project_id=eq.'+selected,staff=['admin','crew'].includes(role),privateArea=['client','admin'].includes(role);
 const [reports,bills,msg]=await Promise.all([api('/rest/v1/fr_reports'+q+'&order=created_at.desc'),privateArea?api('/rest/v1/fr_payments'+q):[],privateArea?api('/rest/v1/fr_messages'+q+'&order=created_at.desc'):[]]);
 if(!session||selected!==project)return;
 start(tr('Progress','Avances'));action(tr('All projects','Mis obras'),home);
 if(staff){const p=field(tr('Progress (%)','Avance (%)'),'number');p.min=0;p.max=100;
 const n=field(tr('Work completed','Trabajo realizado'),'text');n.maxLength=1500;
 action(tr('Submit for review','Enviar a revisión'),async()=>{if(p.reportValidity()&&n.reportValidity()){await api('/rest/v1/fr_reports',{project_id:project,progress:+p.value,note:n.value});await show()}})}
 for(const r of reports){node('p',new Date(r.created_at).toLocaleDateString()+' · '+r.progress+'% · '+r.note+(r.approved?' ✓':tr(' (pending)',' (pendiente)')));
 if(role==='admin'&&!r.approved)action(tr('Approve','Aprobar'),async()=>{await api('/rest/v1/fr_reports?id=eq.'+r.id,{approved:true},'PATCH');await show()})}
 if(privateArea){
 node('h3',tr('Payments','Pagos'));for(const b of bills)node('p',b.description+' · USD '+Number(b.amount_usd).toFixed(2)+(b.paid?' ✓':tr(' due',' pendiente')));
 node('h3',tr('Messages','Mensajes'));const m=field(tr('Message','Mensaje'),'text');m.maxLength=1500;
 action(tr('Send','Enviar'),async()=>{if(m.reportValidity()){await api('/rest/v1/fr_messages',{project_id:project,body:m.value});await show()}});
 for(const item of msg)node('p',new Date(item.created_at).toLocaleString()+' · '+item.body)}
}
if(projectURL&&publishableKey){
 const hash=new URLSearchParams(location.hash.slice(1));history.replaceState(null,'',location.pathname);
 if(hash.get('type')==='recovery'&&hash.get('access_token')){
 session=hash.get('access_token');start(tr('Reset password','Recuperar contraseña'));const pass=field(tr('New password','Nueva contraseña'),'password');pass.minLength=10;
 action(tr('Save','Guardar'),async()=>{if(pass.reportValidity()){await api('/auth/v1/user',{password:pass.value},'PUT');session=null;login()}})
 }else login()
}
