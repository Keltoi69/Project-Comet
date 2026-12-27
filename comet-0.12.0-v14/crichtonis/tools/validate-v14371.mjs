import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
let n=0;
const test=async(label,fn)=>{await fn();console.log('PASS '+label);n++};
const manifests=[path.join(root,'system.json'),...['crichtonis-gear-box','crichtonis-lights-in-the-deep','crichtonis-pit-of-perdition'].map(id=>path.join(root,'..','modules',id,'module.json'))];
const sys=read(manifests[0]),allPacks=new Map();
for(const m of manifests){
 const manifest=read(m),dir=path.dirname(m);
 await test('Manifest and source IDs: '+manifest.id,()=>{
  assert.equal(manifest.id,path.basename(dir));assert.equal(manifest.compatibility.minimum,'14.371');
  assert.equal(manifest.compatibility.maximum,'14');assert.ok(manifest.authors.length);assert.ok(fs.existsSync(path.join(dir,manifest.readme)));
  if(m.endsWith('module.json')){
   assert.deepEqual(manifest.relationships.systems.map(s=>s.id),['crichtonis']);assert.deepEqual(manifest.relationships.requires??[],[]);
  }
  function checkSet(docs,kind,where){
   const seen=new Set();
   for(const d of docs){
    assert.match(d._id,/^[a-zA-Z0-9]{16}$/,where+': '+d.name);
    assert.ok(!seen.has(d._id),'duplicate '+where+': '+d._id);seen.add(d._id);
    if(kind==='Actor'||kind==='Item')assert.ok(sys.documentTypes[kind][d.type],d.name+' has unregistered subtype '+d.type);
    assert.ok(d.name??d.type);
    for(const [field,childType] of [['items','Item'],['effects','ActiveEffect'],['pages','JournalEntryPage'],['levels','Level']]){
     if(Array.isArray(d[field]))checkSet(d[field],childType,where+'/'+d._id);
    }
    if(kind==='ActiveEffect')for(const c of d.changes??[]){assert.ok(c.type&&c.phase);assert.equal(c.mode,undefined);}
   }
  }
  for(const p of manifest.packs){
   assert.equal(p.path,'packs/'+p.name);assert.ok(fs.existsSync(path.join(dir,p.path,'CURRENT')));
   if(['Actor','Item'].includes(p.type))assert.equal(p.system,'crichtonis');
   if(m.endsWith('module.json')){assert.equal(p.ownership.PLAYER,'NONE');assert.equal(p.ownership.TRUSTED,'NONE')}
   const docs=read(path.join(dir,'compendium-source',p.name.replace(/^crichtonis-/,'')+'.json'));
   checkSet(docs,p.type,manifest.id+'.'+p.name);
   allPacks.set(manifest.id+'.'+p.name,{p,docs});
  }
 });
}
await test('Compendium UUID and package asset paths resolve',()=>{
 function walk(value){
  if(typeof value==='string'){
   for(const [,pkg,pack,type,id] of value.matchAll(/Compendium\.([a-z0-9-]+)\.([a-z0-9-]+)\.(?:(Actor|Item|JournalEntry|Scene)\.)?([A-Za-z0-9-]+)/g)){
    if(!pkg.startsWith('crichtonis'))continue;const target=allPacks.get(pkg+'.'+pack);
    assert.ok(target?.docs.some(d=>d._id===id),'Unresolved UUID: '+pkg+'.'+pack+'.'+id);
    if(type)assert.equal(type,target.p.type);
   }
   for(const [asset] of value.matchAll(/(?:systems\/crichtonis|modules\/crichtonis-[a-z-]+)\/[^\s"'<>\]\)]+/g)){
    if(!/\.(?:png|jpg|jpeg|webp|svg|gif|woff2?|hbs|json)$/i.test(asset))continue;
    const local=asset.startsWith('systems/')?path.join(root,asset.slice('systems/crichtonis/'.length)):path.join(root,'..',asset);
    assert.ok(fs.existsSync(local),'Missing asset '+asset);
   }
  }else if(value&&typeof value==='object')Object.values(value).forEach(walk);
 }
 for(const {docs} of allPacks.values())walk(docs);
});
globalThis.CONST={ACTIVE_EFFECT_CHANGE_TYPES:{add:20}};
const {CrichtonisItemEffectService}=await import('../module/services/item-effect-service.mjs');
await test('V14 effect change type and phase',()=>{
 const changes=CrichtonisItemEffectService.changesFromPayload({power:2,speedPenalty:3,cover:1});
 assert.equal(changes.length,3);for(const c of changes){assert.equal(c.type,'add');assert.equal(c.phase,'initial');assert.equal(c.mode,undefined)}
});
const {regionShapeForProfile,CrichtonisAreaTemplateService}=await import('../module/services/area-template-service.mjs');
await test('V14 Region geometry for all five area shapes',()=>{
 const o={x:500,y:500};
 assert.deepEqual(regionShapeForProfile('burst',o,0,10,10,.05),{type:'circle',hole:false,x:500,y:500,radius:200,gridBased:false});
 assert.equal(regionShapeForProfile('aura',o,0,10,10,.05).type,'circle');
 assert.equal(regionShapeForProfile('cone',o,0,15,53,.05).rotation,270);
 const line=regionShapeForProfile('line',o,90,10,5,.05);assert.equal(line.type,'polygon');assert.deepEqual(line.points,[500,450,700,450,700,550,500,550]);
 assert.equal(regionShapeForProfile('zone',o,90,10,5,.05).points.length,8);
 assert.throws(()=>regionShapeForProfile('line',o,0,0,5,.05));
});
globalThis.game={user:{id:'gm',isGM:true,color:'#ff6400'},users:{activeGM:{id:'gm'}},settings:{get:()=>null}};
globalThis.ui={notifications:{warn(){},info(){},error(){}}};
globalThis.CONFIG={Region:{documentClass:{canUserCreate:()=>true}},Item:{documentClass:{}}};
let call;
globalThis.canvas={scene:{dimensions:{distance:5,size:100},createEmbeddedDocuments:async(...args)=>{call=args;return [args[1][0]]}},tokens:{controlled:[],placeables:[]}};
globalThis.foundry={utils:{deepClone:structuredClone,escapeHTML:String},applications:{api:{DialogV2:{}}},documents:{Combat:class{_sortCombatants(){return 0;}}}};
await test('Area writes Region, not removed document type; scopes to token level',async()=>{
 const token={center:{x:100,y:100},document:{rotation:0,level:'level1',elevation:0}};
 await CrichtonisAreaTemplateService.createAreaRegion({id:'a',getActiveTokens:()=>[token]},{id:'i',name:'Cone'},{templateShape:'cone',templateDistance:15});
 assert.equal(call[0],'Region');assert.deepEqual(call[1][0].levels,['level1']);assert.equal(call[1][0].shapes[0].type,'cone');
});
const {showCricDialog,CricDialogV2}=await import('../module/utils/dialog-v14.mjs');
await test('DialogV2 captures live form and strips nested form',async()=>{
 const form={parentElement:{querySelector:()=>form}};
 foundry.applications.api.DialogV2.wait=async options=>{assert.ok(!options.content.includes('<form'));return options.buttons[0].callback({}, {form}, {})};
 const result=await new Promise(resolve=>showCricDialog({title:'Test',content:'<form><input name="x"></form>',buttons:{ok:{label:'OK',callback:h=>resolve(h[0].querySelector('form'))}},close:()=>resolve(null)}));
 assert.equal(result,form);
});
await test('DialogV2 cancellation resolves promptly without accepted callback',async()=>{
 foundry.applications.api.DialogV2.wait=async()=>null;
 const result=await new Promise(resolve=>showCricDialog({title:'Test',content:'Test',buttons:{ok:{label:'OK',callback:()=>resolve(true)}},close:()=>resolve(null)}));
 assert.equal(result,null);
});
const {copyMissingDocuments}=await import('../module/utils/compendium-importer.mjs');
await test('14.371 safe copy does not replace existing records or reuse primary IDs',async()=>{
 let operations=[],created;
 CONFIG.Item.documentClass.createDocuments=async(d,o)=>{created=d;assert.equal(o.keepId,false);};
 const pack={locked:true,collection:'world.test',getIndex:async()=>[{name:'Existing',type:'gear'}],configure:async(d)=>operations.push(d)};
 const count=await copyMissingDocuments(pack,[{_id:'0123456789012345',name:'Existing',type:'gear'},{_id:'1123456789012345',name:'New',type:'gear'}],'Item');
 assert.equal(count,1);assert.equal(created[0]._id,undefined);assert.equal(created[0].flags.crichtonis.importSourceId,'1123456789012345');assert.deepEqual(operations,[{locked:false},{locked:true}]);
});
const {CrichtonisCombat}=await import('../module/documents/combat.mjs');
const {CrichtonisCombatService}=await import('../module/services/combat-service.mjs');
await test('Native tracker routes to coin check; does not reroll existing initiative',async()=>{
 const c=new CrichtonisCombat(),subject={id:'c',name:'Creature',actor:{name:'Creature',flipCheck(){}},initiative:null,isOwner:true};
 const other={id:'x',name:'Already rolled',actor:{flipCheck(){}},initiative:6,isOwner:true};
 c.combatants=new Map([['c',subject],['x',other]]);let changed;
 c.updateEmbeddedDocuments=async(k,docs)=>{assert.equal(k,'Combatant');changed=docs};
 globalThis.ChatMessage={applyMode(){},create:async()=>{}};
 CrichtonisCombatService.initiativeCheck=()=>({precision:4,roll:{successes:2},initiative:6});
 await c.rollInitiative(['c','x']);assert.equal(changed.length,1);assert.equal(changed[0].initiative,6);
});
await test('Turn automation declines non-designated WM',async()=>{
 game.user={id:'second',isGM:true};await CrichtonisCombatService.onCombatTurn({get combatant(){throw Error('Wrong client mutated combat')}});game.user={id:'gm',isGM:true};
});
console.log('PASS: '+n+' V14.371 static/fixture checks (not actual Foundry runtime).');
