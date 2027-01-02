import fs from 'node:fs';import assert from 'node:assert/strict';
assert.ok(!fs.existsSync('assets/portraits'));
for(const f of fs.readdirSync('compendium-source').filter(f=>f.endsWith('.json'))){
 const d=fs.readFileSync('compendium-source/'+f,'utf8');
 assert.ok(!d.includes('assets/portraits/'),f+' contains deferred portraits');
 assert.ok(!d.includes('"cometPortraitArtwork"'),f+' contains deferred metadata');
}
assert.ok(!fs.existsSync('module/tests/quench-comet-development44.mjs'));
console.log('PASS: generated NPC portraits/tokens, metadata and standalone art test deferred.');
