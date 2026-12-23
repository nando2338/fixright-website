import { createHmac } from 'node:crypto';

// Single switch for calendar access, shared by the booking API and the chat.
// Each environment stays off until its own Netlify variables turn it on.
const ALLOWED_CONTEXTS=['deploy-preview','production'];
export function calendarEnabled(readEnv,context){
  const current=context?.deploy?.context;
  return ALLOWED_CONTEXTS.includes(current)&&readEnv('FIXRIGHT_BOOKING_CONTEXT')===current&&readEnv('FIXRIGHT_AVAILABILITY_ENABLED')==='true';
}
// Key for the request fingerprints saved with each booking. Derived from the Google key,
// so there is no second secret to configure. Empty when the Google key is missing or invalid.
export function digestKey(readEnv){
  try{
    const {private_key}=JSON.parse(readEnv('FIXRIGHT_GOOGLE_SERVICE_ACCOUNT'));
    return private_key?createHmac('sha256',private_key).update('fixright-booking-fingerprint').digest('hex'):'';
  }catch{return '';}
}
export const bookingEnabled=(readEnv,context)=>calendarEnabled(readEnv,context)&&readEnv('FIXRIGHT_BOOKING_ENABLED')==='true'&&!!digestKey(readEnv);
