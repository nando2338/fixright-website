import { getStore } from '@netlify/blobs';
import { blobLocks, googleCalendar } from './booking-adapters.mjs';
import { bookingEnabled, calendarEnabled } from './booking-gate.mjs';
import { formDelivery } from './chat-visit.mjs';

const open=name=>getStore({name,consistency:'strong'});
// Previews keep their own locks so tests never block a real slot.
export const lockStore=context=>blobLocks(open('fixright-booking-'+(context?.deploy?.context==='production'?'live':'preview')));
// Everything a chat or form request needs: calendar access when enabled, and the notice to the team.
export function requestServices(env,context){
  let store=null,calendar=null;
  if(calendarEnabled(env,context))try{calendar=googleCalendar(env);store=lockStore(context);}catch{calendar=null;console.warn('Calendar configuration incomplete');}
  const deliver=formDelivery({production:context?.deploy?.context==='production',getStore:()=>open('fixright-chat-requests'),
    post:async fields=>{const r=await fetch('https://fixrightga.com/',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams(fields),signal:AbortSignal.timeout(5000),redirect:'error'});if(!r.ok)throw Error('Form submission not accepted');}});
  return {store,calendar,deliver,canBook:!!calendar&&bookingEnabled(env,context),digestSecret:env('FIXRIGHT_BOOKING_DIGEST_SECRET')};
}
