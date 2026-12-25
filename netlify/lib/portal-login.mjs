// Lets a client in with an invoice number and the last four digits of their phone.
import {createHmac,randomUUID} from 'node:crypto';
export function cleanLogin(x){
  const invoice=String(x?.invoice??'').trim(),phone4=String(x?.phone4??'').trim();
  return invoice.length<=40&&/[a-z0-9]/i.test(invoice)&&/^\d{4}$/.test(phone4)?{invoice,phone4}:null;
}
export async function login({invoice,phone4,ip,url,secret,fetcher=fetch}){
  const post=(path,body,headers)=>fetcher(url+path,{method:'POST',headers:{apikey:secret,Authorization:'Bearer '+secret,'Content-Type':'application/json',...headers},body:JSON.stringify(body),signal:AbortSignal.timeout(6000)});
  const read=async r=>{if(!r.ok)throw Error('Supabase '+new URL(r.url||url).pathname+' '+r.status);return r.status===204?null:r.json();};
  // The database counts failed attempts and decides; the address is stored only as a keyed hash.
  const found=await read(await post('/rest/v1/rpc/fr_login',{p_invoice:invoice,p_phone4:phone4,p_ip:createHmac('sha256',secret).update(ip).digest('hex')}));
  if(found.status!=='ok')return {status:found.status==='locked'?'locked':'wrong'};
  let email=found.email;
  if(!email){
    // An internal account for this project. Nothing is ever emailed to it.
    email='obra-'+randomUUID()+'@clientes.fixrightga.com';
    const user=await read(await post('/auth/v1/admin/users',{email,email_confirm:true}));
    const saved=await post('/rest/v1/fr_members',{project_id:found.project,user_id:user.id,email},{Prefer:'return=minimal'});
    if(!saved.ok)throw Error('Supabase members '+saved.status);
  }
  const link=await read(await post('/auth/v1/admin/generate_link',{type:'magiclink',email}));
  const s=await read(await post('/auth/v1/verify',{type:link.verification_type||'magiclink',token_hash:link.hashed_token}));
  if(!s.access_token||!s.refresh_token)throw Error('Unexpected Supabase response');
  return {status:'ok',session:{access_token:s.access_token,refresh_token:s.refresh_token,expires_in:s.expires_in}};
}
