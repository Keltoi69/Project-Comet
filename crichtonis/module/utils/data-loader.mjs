async function fetchJson(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`Crichtonis failed to load ${path}`);
  return response.json();
}

const ORIGIN_GROUPS={species:'species',society:'societies',background:'backgrounds',occupation:'occupations'};
export function groupCreationOrigins(raw,reference={}){
  const grouped=Object.fromEntries(Object.values(ORIGIN_GROUPS).map(k=>[k,[]]));
  if(!Array.isArray(raw)&&(!raw||typeof raw!=='object'))throw Error('Crichtonis origin source has an unsupported format.');
  const records=Array.isArray(raw)?raw:Object.entries(ORIGIN_GROUPS).flatMap(([type,key])=>(raw[key]??[]).map(row=>({...row,type:row.type??type})));
  for(const row of records){
    const key=ORIGIN_GROUPS[row.type];
    if(!key||!String(row.name??'').trim())throw Error('Invalid Crichtonis origin record: '+String(row.name??row.type));
    const system=row.system??{},wf=system.workbookFields??row.workbookFields??{};
    const entry={...row,description:row.description??system.description??wf.Description??'',kitText:row.kitText??system.kitText??wf['Kit Text']??'',statsText:row.statsText??system.statsText??wf['Stats Text']??'',limitations:row.limitations??wf.Limitations??'',keyAttributes:row.keyAttributes??wf['Key Attributes for the Role']??'',commonSociety:row.commonSociety??wf['Common Society to find this role']??'',notes:row.notes??system.notes??''};
    if(row.type==='occupation')entry.variant=row.variant??reference.validation?.occupationVariants?.[row.name]??wf['Role Type Lost/Degenerate/Middle Way']??'';
    if(grouped[key].some(x=>x.name===entry.name))throw Error('Duplicate Crichtonis origin: '+key+' / '+entry.name);
    grouped[key].push(entry);
  }
  for(const [key,rows] of Object.entries(grouped))if(!rows.length)throw Error('Crichtonis origin group is empty: '+key);
  return grouped;
}
let loading=null;
export function loadCrichtonisData(){
  if(!loading)loading=fetchCrichtonisData().catch(err=>{loading=null;throw err});
  return loading;
}
export async function ensureCrichtonisData(){
  if(Object.values(ORIGIN_GROUPS).every(key=>Array.isArray(game.crichtonis?.data?.origins?.[key])&&game.crichtonis.data.origins[key].length))return game.crichtonis.data;
  const data=await loadCrichtonisData();
  game.crichtonis??={};game.crichtonis.data=data;return data;
}
async function fetchCrichtonisData() {
  const [originRecords, equipment, parsers, reference, gemContextFixtures, gemContextAliases, compendiumSourceRegistry] = await Promise.all([
    fetchJson('systems/crichtonis/compendium-source/origins.json'),
    fetchJson('systems/crichtonis/data/equipment.json'),
    fetchJson('systems/crichtonis/data/parsers.json'),
    fetchJson('systems/crichtonis/data/reference.json'),
    fetchJson('systems/crichtonis/data/gem-context-fixtures.json'),
    fetchJson('systems/crichtonis/data/gem-context-aliases.json'),
    fetchJson('systems/crichtonis/data/compendium-source-registry.json')
  ]);

  const origins=groupCreationOrigins(originRecords,reference);
  const languageRows = reference.languageTable ?? [];
  const languages = languageRows.slice(1).map(r => ({ name: r[0], region: r[1], racial: r[2], race: r[3], written: r[4], description: r[5] }));
  const currencyRows = reference.currencyTable ?? [];
  const currencies = currencyRows.slice(1).map(r => ({ description: r[0], name: r[1], society: r[2], convertible: r[3] }));

  return {
    origins,
    equipment,
    parsers,
    reference: { ...reference, languages, currencies, gemContextFixtures, gemContextAliases, compendiumSourceRegistry },
    index: {
      societyByName: Object.fromEntries((origins.societies ?? []).map(o => [o.name, o])),
      backgroundByName: Object.fromEntries((origins.backgrounds ?? []).map(o => [o.name, o])),
      speciesByName: Object.fromEntries((origins.species ?? []).map(o => [o.name, o])),
      occupationByName: Object.fromEntries((origins.occupations ?? []).map(o => [o.name, o])),
      featByName: Object.fromEntries((equipment.feats ?? []).map(o => [o.name.toLowerCase(), o])),
      mountVehicleByName: Object.fromEntries((equipment.mountsVehicles ?? []).map(o => [o.name.toLowerCase(), o])),
      coreEquipmentByName: Object.fromEntries([...(equipment.coreEquipment ?? []), ...(equipment.gems ?? [])].map(o => [o.name.toLowerCase(), o])),
      gemByName: Object.fromEntries((equipment.gems ?? []).map(o => [o.name.toLowerCase(), o])),
      conditionByName: Object.fromEntries((reference.conditions ?? reference.conditionTable?.slice?.(1)?.map(r => ({ name: r[0], description: r[1], curable: r[2] })) ?? []).map(o => [o.name.toLowerCase(), o])),
      languageByName: Object.fromEntries(languages.map(o => [o.name.toLowerCase(), o]))
    }
  };
}
