import {batch,ok,eq,rejects} from './quench-fixtures.mjs';
import {configureMap} from '../services/comet-map-transaction.mjs';
import {sceneMapFingerprint,stagingMapReady} from '../services/comet-map-draft.mjs';
import {CrichtonisGemSocketManager as Gems} from '../services/gem-socket-manager.mjs';
import {sheetAction} from '../utils/comet-sheet-action.mjs';
const key='cometStagingReadiness';
function mockScene(fail=''){
 const level={id:'level',background:{src:'old.webp'}},flags={};
 const s={width:1200,height:900,padding:.25,grid:{size:50,distance:5,units:'ft',type:1},initialLevel:'level',levels:[level],
  async setFlag(_scope,k,v){flags[k]=structuredClone(v);},
  getFlag(_scope,k){return flags[k]},
  async updateEmbeddedDocuments(_kind,rows){if(fail==='level')throw Error('injected failure');level.background.src=rows[0]['background.src']},
  async update(v){if(fail==='scene')throw Error('injected failure');s.width=v.width;s.height=v.height;s.grid.size=v['grid.size'];s.grid.distance=v['grid.distance'];s.grid.units=v['grid.units'];}
 };
 return s;
}
const req={level:'level',map:'new.webp',width:1500,height:1000,gridSize:100,distance:5};
const auth=s=>({authorize:()=>true,userId:'wm',expectedFingerprint:sceneMapFingerprint(s,'level')});
const gem=id=>({id,name:id,type:'gem',system:{}});
const host=(id,slots,ids,extra={})=>({id,name:id,type:'gear',system:{gemSlots:slots,embeddedGems:ids,equipped:true,...extra}});
const actor=(...items)=>({items:new Map(items.map(i=>[i.id,i]))});
batch('development29','0.12.29 integrity, reference and interface regressions',[
 ['Map change commits only after the Level, grid and persisted receipt agree',async()=>{const s=mockScene();const r=await configureMap(s,req,auth(s));eq(r.state,'committed');ok(stagingMapReady(s,s.getFlag('crichtonis',key)));eq(s.width,1500);eq(s.levels[0].background.src,'new.webp');},'pure'],
 ['Failed second map write leaves a durable invalid receipt and original geometry snapshot',async()=>{const s=mockScene('scene');await rejects(()=>configureMap(s,req,auth(s)),/incomplete/);const r=s.getFlag('crichtonis',key);eq(r.state,'needs-reconciliation');eq(r.before.background,'old.webp');eq(r.before.width,1200);eq(s.levels[0].background.src,'new.webp');ok(!stagingMapReady(s,r));},'pure'],
 ['Map operation rejects stale confirmation and secondary WasteMaster',async()=>{const s=mockScene(),a=auth(s);s.width++;await rejects(()=>configureMap(s,req,a),/changed/);await rejects(()=>configureMap(s,req,{...auth(s),authorize:()=>false}),/WasteMaster/);ok(!s.getFlag('crichtonis',key));},'pure'],
 ['Zero or reduced Gem capacity suspends ordinary effects without removing inventory; explicit upgrades survive',()=>{const g=gem('gem'),g2=gem('gem2'),h=host('host',2,['gem','gem2']),a=actor(g,g2,h);eq(Gems.socketedGems(a,h).length,2);h.system.gemSlots=1;eq(Gems.socketedGems(a,h).length,0);eq(h.system.embeddedGems.length,2);h.system.gemSlots=0;eq(Gems.socketedGems(a,h).length,0);h.system.installedUpgrades=[{ownedItemId:'gem'}];eq(Gems.socketedGems(a,h).map(x=>x.id).join(','),'gem');},'pure'],
 ['Physical Gem assigned to two distinct hosts cannot activate twice',()=>{const g=gem('gem'),h=host('h',1,['gem']),h2=host('h2',1,['gem']),a=actor(g,h,h2);eq(Gems.socketedGems(a,h).length,0);eq(Gems.socketedGems(a,h2).length,0);},'pure'],
 ['Guarded async UI rejects repeated clicks and releases controls after completion',async()=>{const app={},button={tagName:'BUTTON',disabled:false},event={currentTarget:button,preventDefault(){}};let release,calls=0;const action=sheetAction(app,'test',async()=>{calls++;await new Promise(r=>{release=r})});const p=action(event);ok(button.disabled);await action(event);eq(calls,1);release();await p;ok(!button.disabled);},'pure'],
 ['Core credits, complete pantheon summaries and chapter navigation resolve',async()=>{const pack=game.packs.get('crichtonis.crichtonis-core-v3-reference'),docs=await pack.getDocuments(),get=n=>docs.find(d=>d.name.startsWith(n+' — '));const text=d=>Array.from(d.pages).map(p=>p.text.content).join('');ok(text(get('003')).includes('Disclaimer'));ok(text(get('003')).includes('Playtesters'));for(const n of ['020','024','031','042','059','063','079','120'])ok(text(get(n)).includes('@UUID['),n);const index=new DOMParser().parseFromString(text(get('271')),'text/html');const rows=Array.from(index.querySelectorAll('tbody tr')).slice(1);eq(rows.length,29);for(const row of rows){ok(row.cells[0].textContent.includes('@UUID[')||row.cells[0].querySelector('a.content-link'));ok(!row.cells[2].textContent.trim().endsWith('...'));}},'read'],
 ['All management templates contain source-linked overview, region, law and security',async()=>{const docs=await game.packs.get('crichtonis.crichtonis-settlement-management').getDocuments();eq(docs.length,13);for(const d of docs){const s=Array.from(d.pages)[0].system;for(const field of ['overview','region','law','security'])ok(String(s[field]??'').trim(),d.name+' '+field);}},'read'],
 ['Location index includes all nine megacities and DarkLands without auto-provisioned stock',async()=>{const docs=await game.packs.get('crichtonis.crichtonis-settlements').getDocuments(),hub=docs.find(d=>d.getFlag('crichtonis','cometLocationIndex'));ok(hub);const text=Array.from(hub.pages)[0].text.content;for(const n of ['Elysium Prime','Zenithopolis','Aetheria Prime','Serenopolis','Lumina','Zenovia','Horizonopolis','The Sink','NeoVista','DarkLands'])ok(text.includes(n),n);},'read']
]);
