// Address suggestions for the estimate form, from Geoapify (OpenStreetMap and open address data).
const GEORGIA='rect:-85.61,30.35,-80.75,35.01',ATLANTA='proximity:-84.388,33.749';
const text=(v,n)=>typeof v==='string'?v.replace(/[\x00-\x1f\x7f]/g,' ').replace(/\s+/g,' ').trim().slice(0,n):'';
export const cleanQuery=v=>{const q=text(v,120);return q.length>=4&&/\p{L}{2}/u.test(q)?q:'';};
export function toSuggestions(query,results){
  const typed=/^(\d+[a-z]?)\s/i.exec(query)?.[1].toLowerCase()||'',seen=new Set(),out=[];
  for(const r of Array.isArray(results)?results:[]){
    const road=text(r?.street,100),city=text(r?.city,80);
    if(!road||!city||String(r.state_code).toUpperCase()!=='GA')continue;
    const found=text(r.housenumber,12),exact=!!found&&found.toLowerCase().startsWith(typed);
    // Unknown house number: keep the one the customer typed. A long street crosses several ZIP codes, so leave the ZIP to them.
    const number=exact?found:typed;
    const zip=exact&&/^\d{5}/.exec(text(r.postcode,10))?.[0]||'';
    const s={street:(number?number+' ':'')+road,city,state:'GA',zip},key=[s.street,city,zip].join('|').toLowerCase();
    if(seen.has(key))continue;
    seen.add(key);out.push(s);
    if(out.length===5)break;
  }
  return out;
}
export async function suggest(query,key,fetcher=fetch){
  const url='https://api.geoapify.com/v1/geocode/autocomplete?'+new URLSearchParams({text:query,filter:GEORGIA,bias:ATLANTA,lang:'en',limit:'10',format:'json',apiKey:key});
  const r=await fetcher(url,{signal:AbortSignal.timeout(4000)});
  if(!r.ok)throw Error('address service '+r.status);
  return toSuggestions(query,(await r.json()).results);
}
