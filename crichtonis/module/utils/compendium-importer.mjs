async function ensureCompendium(metadata) {
  const existing = game.packs.find(p => p.collection === `world.${metadata.name}`);
  if (existing) return existing;
  return foundry.documents.collections.CompendiumCollection.createCompendium(metadata, { renderSheet: false });
}

async function upsertDocuments(pack, docs, documentName) {
  await pack.configure({ locked: false });
  const existingIndex = await pack.getIndex({ fields: ['name'] });
  const existingByName = new Map(existingIndex.map(e => [e.name, e._id]));
  const creates = [];
  const updates = [];
  for (const doc of docs) {
    const id = existingByName.get(doc.name);
    if (id) updates.push({ _id: id, ...doc });
    else creates.push(doc);
  }
  const cls = documentName === 'Item' ? CONFIG.Item.documentClass : documentName === 'Actor' ? CONFIG.Actor.documentClass : getDocumentClass(documentName);
  if (creates.length) await cls.createDocuments(creates, { pack: pack.collection, keepId: false });
  if (updates.length) await cls.updateDocuments(updates, { pack: pack.collection });
  await pack.configure({ locked: true });
}

export async function importCrichtonisCompendiums() {
  if (!game.user.isGM) return ui.notifications.warn('Only a WasteMaster can import Crichtonis compendiums.');

  const sources = [
    { metadata: { label: 'Crichtonis Origins', name: 'crichtonis-origins', type: 'Item', package: 'world', system: 'crichtonis' }, path: 'systems/crichtonis/compendium-source/origins.json', documentName: 'Item' },
    { metadata: { label: 'Crichtonis Feats', name: 'crichtonis-feats', type: 'Item', package: 'world', system: 'crichtonis' }, path: 'systems/crichtonis/compendium-source/feats.json', documentName: 'Item' },
    { metadata: { label: 'Crichtonis Psy Powers', name: 'crichtonis-psy-powers', type: 'Item', package: 'world', system: 'crichtonis' }, path: 'systems/crichtonis/compendium-source/psy-powers.json', documentName: 'Item' },
    { metadata: { label: 'Crichtonis Mounts and Vehicles', name: 'crichtonis-mounts-vehicles', type: 'Item', package: 'world', system: 'crichtonis' }, path: 'systems/crichtonis/compendium-source/mounts-vehicles.json', documentName: 'Item' },
    { metadata: { label: 'Crichtonis Conditions and Illnesses', name: 'crichtonis-conditions', type: 'Item', package: 'world', system: 'crichtonis' }, path: 'systems/crichtonis/compendium-source/conditions.json', documentName: 'Item' },
    { metadata: { label: 'Crichtonis Adversaries', name: 'crichtonis-adversaries', type: 'Actor', package: 'world', system: 'crichtonis' }, path: 'systems/crichtonis/compendium-source/adversaries.json', documentName: 'Actor' },
    { metadata: { label: 'Crichtonis Pantheons', name: 'crichtonis-pantheons', type: 'JournalEntry', package: 'world', system: 'crichtonis' }, path: 'systems/crichtonis/compendium-source/pantheons.json', documentName: 'JournalEntry' },
    { metadata: { label: 'Crichtonis Gazetteer', name: 'crichtonis-gazetteer', type: 'JournalEntry', package: 'world', system: 'crichtonis' }, path: 'systems/crichtonis/compendium-source/gazetteer.json', documentName: 'JournalEntry' },
    { metadata: { label: 'Crichtonis Rules Reference', name: 'crichtonis-rules-reference', type: 'JournalEntry', package: 'world', system: 'crichtonis' }, path: 'systems/crichtonis/compendium-source/rules-reference.json', documentName: 'JournalEntry' }
  ];

  for (const source of sources) {
    const response = await fetch(source.path);
    const docs = await response.json();
    const pack = await ensureCompendium(source.metadata);
    await upsertDocuments(pack, docs, source.documentName);
  }

  ui.notifications.info('Crichtonis compendiums are ready in this world.');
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
    button.innerHTML = '<i class="fas fa-book"></i> Import Crichtonis Packs';
    button.addEventListener('click', () => importCrichtonisCompendiums());
    header.appendChild(button);
  });
}
