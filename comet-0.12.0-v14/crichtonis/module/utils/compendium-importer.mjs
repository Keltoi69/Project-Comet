import { CrichtonisCompendiumSourceRegistry } from './compendium-source-registry.mjs';
async function ensureCompendium(metadata) {
  const existing = game.packs.find(p => p.collection === `world.${metadata.name}`);
  if (existing) return existing;
  return foundry.documents.collections.CompendiumCollection.createCompendium(metadata, { renderSheet: false });
}

// Native system packs are installed automatically. An explicit optional world-copy
// operation must not overwrite an existing document or use keepId on a collision.
export async function copyMissingDocuments(pack, docs, documentName) {
  if(!game.user?.isGM)throw Error('WasteMaster permission required.');
  const cls=CONFIG[documentName]?.documentClass;
  if(!cls)throw Error('Unsupported document class: '+documentName);
  const priorLocked=pack.locked;
  const key=doc=>`${doc.type??''}:${doc.name}`;
  const index=await pack.getIndex({fields:['name','type','flags.crichtonis.importSourceId']});
  const existingIds=new Set(index.map(e=>e.flags?.crichtonis?.importSourceId).filter(Boolean));
  const existingKeys=new Set(index.map(key));
  const creates=[];
  for(const source of docs) {
    if(existingIds.has(source._id)||existingKeys.has(key(source))) continue;
    const {_id,...doc}=foundry.utils.deepClone(source);
    doc.flags??={};doc.flags.crichtonis??={};doc.flags.crichtonis.importSourceId=_id;
    creates.push(doc);
  }
  try {
    if(priorLocked)await pack.configure({locked:false});
    if(creates.length)await cls.createDocuments(creates,{pack:pack.collection,keepId:false});
    return creates.length;
  } finally {
    if(priorLocked)await pack.configure({locked:true});
  }
}

export async function importCrichtonisCompendiums() {
  if (!game.user.isGM) return ui.notifications.warn('Only a WasteMaster can import Crichtonis compendiums.');

  const sources = CrichtonisCompendiumSourceRegistry.importSources();

  for (const source of sources) {
    const response = await fetch(source.path);
    if(!response.ok)throw Error(`Source unavailable: ${source.path} (${response.status})`);
    const docs = await response.json();
    if(!Array.isArray(docs))throw Error(`Invalid source array: ${source.path}`);
    const pack = await ensureCompendium(source.metadata);
    await copyMissingDocuments(pack, docs, source.documentName);
  }

  ui.notifications.info('Missing Crichtonis source entries copied; existing world records were not overwritten.');
}

export function registerCompendiumImportButton() {
  Hooks.on('renderCompendiumDirectory', (app, html) => {
    if (!game.user.isGM) return;
    const root = html?.querySelector ? html : (html?.[0] ?? null);
    if (!root) return;
    if (root.querySelector('.cric-import-compendiums')) return;
    const header = root.querySelector('.directory-header');
    if (!header) return;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'cric-import-compendiums';
    button.innerHTML = '<i class="fas fa-book"></i> Copy Missing Crichtonis Entries';
    button.addEventListener('click', () => importCrichtonisCompendiums());
    header.appendChild(button);
  });
}
