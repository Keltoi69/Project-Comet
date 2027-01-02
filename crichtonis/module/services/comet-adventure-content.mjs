// Explicit local choices replace broad source catalogs. A deliberately empty
// list is meaningful; old scene records without the field retain legacy links.
const list=x=>Array.isArray(x)?x.filter(v=>typeof v==='string'&&v.startsWith('Compendium.')):[];
export const localActorSources=(f={})=>list(f.cometLocalActorSources??f.cometActorSources);
export const adventureSourceRefs=(f={})=>[...new Set([
 ...list([f.cometPreparationIndex,f.cometLocationDossier]),
 ...list(f.cometLocationJournals),...localActorSources(f),
 ...list(f.cometLocalItemSources??f.cometItemSources),...list(f.cometLocalHandoutSources)
])];
