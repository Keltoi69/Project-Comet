// Offline validation of the published religion catalog and its actual source pages.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {artworkSubjects,artworkDestinations,packagedArtworkPaths} from '../module/services/comet-religion-artwork-contract.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const json=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const c=json('data/religion-artwork.json'),p=packagedArtworkPaths(c);
assert.equal(c.subjects.length,29);assert.equal(artworkSubjects(c).length,30);assert.deepEqual(p.missing,[]);
const packs=['pantheons','world-lore','core-v3-reference'],sources=new Map();
for(const pack of packs)for(const j of json('compendium-source/'+pack+'.json'))sources.set('Compendium.crichtonis.crichtonis-'+pack+'.JournalEntry.'+j._id,j);
const provenance=json('data/religion-artwork-provenance.json');assert.equal(provenance.images.length,30);
const planned=new Set(),paths=new Set();
for(const s of artworkSubjects(c)){
 const src=p.assigned[s.key],local=path.join(root,src.replace(/^systems\/crichtonis\//,''));
 assert(!paths.has(src));paths.add(src);const bytes=fs.readFileSync(local);
 assert(bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP',src);
 const origin=provenance.images.find(x=>x.subject===s.key);assert(origin,src);assert.equal(origin.asset,src);assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),origin.assetSha256);
 for(const t of artworkDestinations(s)){
  const j=sources.get(t.uuid);assert(j,t.uuid);assert.equal(j.name,t.name);assert.equal(j.flags.crichtonis.cometReligionSubject,s.ownerSubject??s.key);
  const pages=j.pages.filter(x=>x.flags?.crichtonis?.cometReligionArtwork===s.key);
  assert.equal(pages.length,1,t.uuid);const page=pages[0];assert.match(page._id,/^[a-zA-Z0-9]{16}$/);assert.equal(page._id,t.pageId);assert.equal(page.type,'image');assert.equal(page.src,src);assert.equal(page.ownership.default,-1);planned.add(t.uuid+'.'+page._id);
 }
}
const actual=[...sources].flatMap(([uuid,j])=>j.pages.filter(x=>x.flags?.crichtonis?.cometReligionArtwork).map(x=>uuid+'.'+x._id));
assert.equal(actual.length,66);assert.equal(planned.size,66);assert(actual.every(r=>planned.has(r)));assert.equal(paths.size,30);
console.log('PASS: 30 WebP assets, 66 managed image pages, '+new Set(actual.map(a=>a.split('.').slice(0,-1).join('.'))).size+' journals; exact IDs, permission inheritance and image paths verified.');
