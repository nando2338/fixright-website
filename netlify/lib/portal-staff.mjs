// The database keeps the same list (permisos.sql).
const PARTS=['clientes','avances','pagos','sugerencias','inventario'];
// Gives another person access to the parts the owner chose. Only the owner can: the database answers who is asking.
export function cleanStaff(x){
  if(x?.user!==undefined)return /^[0-9a-f-]{36}$/i.test(x.user)?{user:x.user}:null;
  const name=String(x?.name??'').trim(),email=String(x?.email??'').trim().toLowerCase();
  const parts=Array.isArray(x?.parts)&&x.parts.every(p=>PARTS.includes(p))?PARTS.filter(p=>x.parts.includes(p)):[];
  return parts.length&&name&&name.length<=120&&email.length<=200&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)?{name,email,parts}:null;
}
// Returns a one-time token with which that person chooses their own password. Nothing is emailed.
export async function staffLink({user,name,email,parts,token,url,key,secret,fetcher=fetch}){
  const call=(path,body,apikey,bearer,method='POST',headers)=>fetcher(url+path,{method,headers:{apikey,Authorization:'Bearer '+bearer,'Content-Type':'application/json',...headers},body:body&&JSON.stringify(body),signal:AbortSignal.timeout(6000)});
  const admin=(path,body,method,headers)=>call(path,body,secret,secret,method,headers);
  const team=await call('/rest/v1/rpc/fr_team',{},key,token);
  if(team.status===401)return {status:'signin'};
  if(!team.ok)throw Error('Supabase fr_team '+team.status);
  const members=await team.json();
  if(!members.length)return {status:'forbidden'};
  let made=null;
  if(user){
    email=members.find(m=>m.user_id===user&&!m.owner)?.email;
    if(!email)return {status:'invalid'};
  }else{
    const r=await admin('/auth/v1/admin/users',{email,email_confirm:true});
    if(r.status===422)return {status:'taken'};
    if(!r.ok)throw Error('Supabase users '+r.status);
    made=(await r.json()).id;
  }
  try{
    if(made){
      const saved=await admin('/rest/v1/fr_staff',{user_id:made,name,role:'admin',parts},'POST',{Prefer:'return=minimal'});
      if(!saved.ok)throw Error('Supabase staff '+saved.status);
    }
    const r=await admin('/auth/v1/admin/generate_link',{type:'recovery',email});
    if(!r.ok)throw Error('Supabase link '+r.status);
    const {hashed_token}=await r.json();
    if(!hashed_token)throw Error('Unexpected Supabase response');
    return {status:'ok',token:hashed_token};
  }catch(e){
    // Without this, trying again would say that the email is already in use.
    if(made)await admin('/auth/v1/admin/users/'+made,undefined,'DELETE').catch(()=>{});
    throw e;
  }
}
