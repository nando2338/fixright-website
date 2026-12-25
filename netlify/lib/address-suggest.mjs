// Address suggestions for the estimate form, from Geoapify (OpenStreetMap and open address data).
// Metro Atlanta, from Cartersville and Gainesville to Griffin and Athens.
const AREA='rect:-85.3,33.05,-83.3,34.6',ATLANTA='proximity:-84.388,33.749';
const text=(v,n)=>typeof v==='string'?v.replace(/[\x00-\x1f\x7f]/g,' ').replace(/\s+/g,' ').trim().slice(0,n):'';
export const cleanQuery=v=>{const q=text(v,120);return q.length>=4&&/\p{L}{2}/u.test(q)?q:'';};
const DIRECTIONS={north:'n',south:'s',east:'e',west:'w',northeast:'ne',northwest:'nw',southeast:'se',southwest:'sw'};
const placeKey=s=>(s.street+'|'+s.city).toLowerCase().replace(/[a-z]+/g,w=>DIRECTIONS[w]||w);
export function toSuggestions(query,results){
  const typed=/^(\d+[a-z]?)\s/i.exec(query)?.[1].toLowerCase()||'',seen=new Set(),known=new Set(),all=[];
  for(const r of Array.isArray(results)?results:[]){
    const road=text(r?.street,100),city=text(r?.city,80);
    if(!road||!city||String(r.state_code).toUpperCase()!=='GA')continue;
    const found=text(r.housenumber,12),exact=!!found&&found.toLowerCase().startsWith(typed);
    // Unknown house number: keep the one the customer typed. A long street crosses several ZIP codes, so leave the ZIP to them.
    const number=exact?found:typed;
    const zip=exact&&/^\d{5}/.exec(text(r.postcode,10))?.[0]||'';
    const s={street:(number?number+' ':'')+road,city,state:'GA',zip},place=placeKey(s),key=place+'|'+zip;
    if(seen.has(key))continue;
    seen.add(key);all.push(s);
    if(zip)known.add(place);
  }
  // Drop the version without a ZIP when the same address is listed with one.
  return all.filter(s=>s.zip||!known.has(placeKey(s))).slice(0,5);
}
export async function suggest(query,key,fetcher=fetch){
  const search=async params=>{
    const url='https://api.geoapify.com/v1/geocode/autocomplete?'+new URLSearchParams({filter:AREA,bias:ATLANTA,lang:'en',limit:'20',format:'json',apiKey:key,...params});
    const r=await fetcher(url,{signal:AbortSignal.timeout(4000)});
    if(!r.ok)throw Error('address service '+r.status);
    return toSuggestions(query,(await r.json()).results);
  };
  const found=await search({text:query});
  if(found.length)return found;
  // With few letters the service answers with towns or shops: look for streets alone.
  const street=query.replace(/^\d+[a-z]?\s+/i,'');
  return street.length>1?search({text:street,type:'street'}):found;
}
