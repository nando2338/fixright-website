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
  const typedStreet=query.toLowerCase().replace(/^\d+[a-z]?\s+/,'').split(',')[0],matches=s=>s.street.toLowerCase().replace(/^\d+[a-z]?\s+/,'').startsWith(typedStreet)?0:1;
  return all.filter(s=>s.zip||!known.has(placeKey(s))).sort((a,b)=>matches(a)-matches(b)).slice(0,5);
}
const pause=ms=>new Promise(r=>setTimeout(r,ms));
export async function suggest(query,key,fetcher=fetch,patience=1500){
  const search=async(path,params)=>{
    const url='https://api.geoapify.com/v1/geocode/'+path+'?'+new URLSearchParams({filter:AREA,bias:ATLANTA,lang:'en',limit:'20',format:'json',apiKey:key,...params});
    const r=await fetcher(url,{signal:AbortSignal.timeout(5000)});
    if(!r.ok)throw Error('address service '+r.status);
    const {results}=await r.json();
    return Array.isArray(results)?results:[];
  };
  // Autocomplete is sometimes slow or misses a complete address that the plain search finds, so ask both.
  // Once one of them has addresses, the other gets a little longer.
  const found=[[],[]];let failed=0;
  const asked=['search','autocomplete'].map((path,i)=>search(path,{text:query}).then(r=>{found[i]=r;},()=>{failed++;}));
  const useful=asked.map(p=>p.then(()=>toSuggestions(query,found.flat()).length?null:new Promise(()=>{})));
  await Promise.race([Promise.all(asked),Promise.race(useful).then(()=>pause(patience))]);
  let list=toSuggestions(query,found.flat());
  // With few letters both answer with towns or shops: look for streets alone.
  const typed=query.replace(/^\d+[a-z]?\s+/i,'');
  if(!list.length&&typed.length>1)list=toSuggestions(query,await search('autocomplete',{text:typed,type:'street'}).catch(e=>{if(failed===2)throw e;return [];}));
  return list;
}
