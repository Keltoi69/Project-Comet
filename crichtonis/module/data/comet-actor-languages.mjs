// Actor language mirrors retain explicit proficiency and notes. Embedded language
// items remain authoritative when present. Legacy names alone do not award literacy.
const bool=v=>v==null||v===''?null:typeof v==='boolean'?v:/^(true|1|yes|on)$/i.test(String(v));
const modes={spokenonly:[true,false,false],speakonly:[true,false,false],spoken:[true,false,false],speakread:[true,true,false],readwrite:[false,true,true],written:[false,true,true],broken:[true,false,false],speakreadwrite:[true,true,true],full:[true,true,true]};
export function normalizeActorLanguages(value){
 const entries=Array.isArray(value)?value:typeof value==='string'?value.split(/[,;|]+/):value&&typeof value==='object'?[value]:[];
 const out=new Map();
 for(const entry of entries){
  const object=entry&&typeof entry==='object',raw=object?entry:{name:entry};
  const name=String(raw.name??raw.language??raw.text??'').trim();
  if(!name||name==='[object Object]')continue;
  const grantMode=String(raw.grantMode??raw.mode??'legacyUnknown').trim()||'legacyUnknown';
  const defaults=modes[grantMode.replace(/[^a-z0-9]/gi,'').toLowerCase()]??[null,null,null];
  const row={name,grantMode,spoken:bool(raw.spoken)??defaults[0],read:bool(raw.read)??defaults[1],write:bool(raw.write)??defaults[2],notes:String(raw.notes??'')};
  const key=name.toLowerCase(),prior=out.get(key);
  if(prior){
   for(const k of ['spoken','read','write'])row[k]=prior[k]===true||row[k]===true?true:prior[k]===false||row[k]===false?false:null;
   row.notes=[...new Set([prior.notes,row.notes].filter(Boolean))].join('\n');
   const modesByMask={'true,true,true':'speakReadWrite','true,true,false':'speakRead','false,true,true':'readWrite','true,false,false':'spokenOnly'};
   row.grantMode=modesByMask[[row.spoken,row.read,row.write].join(',')]??(prior.grantMode===row.grantMode?row.grantMode:'mixed');
   row.name=prior.name;
  }
  out.set(key,row);
 }
 return Array.from(out.values()).sort((a,b)=>a.name.localeCompare(b.name));
}
export const actorLanguageMirrorNames=value=>normalizeActorLanguages(value).map(row=>row.name);
