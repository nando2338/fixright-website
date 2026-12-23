// Single switch for calendar access, shared by the booking API and the chat.
// Production stays locked until a reviewed code change adds it to this list.
const ALLOWED_CONTEXTS=['deploy-preview'];
export function calendarEnabled(readEnv,context){
  const current=context?.deploy?.context;
  return ALLOWED_CONTEXTS.includes(current)&&readEnv('FIXRIGHT_BOOKING_CONTEXT')===current&&readEnv('FIXRIGHT_AVAILABILITY_ENABLED')==='true';
}
export const bookingEnabled=(readEnv,context)=>calendarEnabled(readEnv,context)&&readEnv('FIXRIGHT_BOOKING_ENABLED')==='true'&&(readEnv('FIXRIGHT_BOOKING_DIGEST_SECRET')||'').length>=32;
