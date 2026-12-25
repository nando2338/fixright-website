// Creates a private sign-in link for a client. Supabase does not email it: the owner sends it.
const EMAIL=/^[^\s@"'<>()]{1,64}@[^\s@"'<>()]+\.[^\s@"'<>()]{2,}$/;
const UUID=/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export function cleanRequest(x){
  const email=String(x?.email??'').trim().toLowerCase(),project=String(x?.project??'');
  return EMAIL.test(email)&&email.length<=200&&UUID.test(project)?{email,project}:null;
}
export async function createAccess({email,project,token,url,secret,fetcher=fetch}){
  const call=(path,{method='GET',body,bearer=secret,headers={}}={})=>fetcher(url+path,{method,headers:{apikey:secret,Authorization:'Bearer '+bearer,'Content-Type':'application/json',...headers},body:body&&JSON.stringify(body),signal:AbortSignal.timeout(9000)});
  const read=async r=>{if(!r.ok)throw Error('Supabase '+r.status);return r.json();};
  const me=await call('/auth/v1/user',{bearer:token});
  if(me.status===401||me.status===403)return {status:'signin'};
  const id=(await read(me)).id;
  if(!UUID.test(id||''))return {status:'signin'};
  if(!(await read(await call('/rest/v1/fr_staff?select=user_id&user_id=eq.'+id))).length)return {status:'forbidden'};
  if(!(await read(await call('/rest/v1/fr_projects?select=id&id=eq.'+project))).length)return {status:'invalid'};
  const link=type=>call('/auth/v1/admin/generate_link',{method:'POST',body:{type,email}});
  let type='invite',r=await link(type);
  // An account that already exists gets a link to choose a new password instead.
  if(r.status===422){type='recovery';r=await link(type);}
  const made=await read(r);
  if(!UUID.test(made.id||'')||!made.hashed_token)throw Error('Unexpected Supabase response');
  const saved=await call('/rest/v1/fr_members?on_conflict=project_id,user_id',{method:'POST',body:{project_id:project,user_id:made.id,email},headers:{Prefer:'resolution=merge-duplicates,return=minimal'}});
  if(!saved.ok)throw Error('Supabase '+saved.status);
  return {status:'ok',type,token:made.hashed_token};
}
