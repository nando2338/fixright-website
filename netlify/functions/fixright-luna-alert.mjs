import { getStore } from '@netlify/blobs';
import { handle } from '../lib/luna-alert.mjs';
export default async (req, context) => {
  const production = context.deploy.context === 'production';
  const key = Netlify.env.get('FIXRIGHT_RETELL_WEBHOOK_KEY');
  const agent=Netlify.env.get('FIXRIGHT_LUNA_AGENT_ID');
  const number=Netlify.env.get('FIXRIGHT_LUNA_PHONE');
  const ignored=(Netlify.env.get('FIXRIGHT_LUNA_IGNORED_CALL_IDS')??'').split(',').filter(Boolean);
  const enabled = production && Netlify.env.get('FIXRIGHT_LUNA_ALERTS_ENABLED')==='true';
  // No preview or branch deploy may send a real form notification.
  if (!enabled) return new Response('Inactive',{status:503,headers:{'Cache-Control':'no-store'}});
  const store=getStore({name:'fixright-luna-alerts',consistency:'strong'});
  return handle(req,{key,agent,number,ignored,store,enabled,testOnly:Netlify.env.get('FIXRIGHT_LUNA_ALERTS_LIVE')!=='true',submit:async fields=>{
    const response=await fetch('https://fixrightga.com/',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams(fields),signal:AbortSignal.timeout(3000),redirect:'error'});
    if(!response.ok)throw Error('Form submission not accepted');
  }});
};
