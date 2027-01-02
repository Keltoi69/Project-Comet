import {waitForProvisioning} from '../services/comet-background-work.mjs';
import {requireQuenchDependency,collections} from './quench-guard.mjs';
import {registerSmokeBatchWhenReady,smokeIt,startSmokeRun,finishSmokeRun} from './smoke-test-utils.mjs';
export const ok=(v,m='Expected truthy value')=>{if(!v)throw Error(m);};
export const eq=(a,b,m='Values differ')=>{if(!Object.is(a,b))throw Error(m+': '+JSON.stringify(a)+' !== '+JSON.stringify(b));};
export const near=(a,b,m='Numeric mismatch')=>ok(Math.abs(a-b)<1e-7,m+': '+a+' !== '+b);
export const throws=(fn,pattern)=>{let err;try{fn()}catch(e){err=e}ok(err,'Expected exception');if(pattern)ok(pattern.test(String(err.message)),String(err.message));};
export async function rejects(fn,pattern){let err;try{await fn()}catch(e){err=e}ok(err,'Expected rejection');if(pattern)ok(pattern.test(String(err.message)),String(err.message));}
export const rows=c=>Array.from(c??[]);
export const uid=()=>foundry.utils.randomID();
const scope='crichtonis',marker='cometQuenchFixture';
export class Fixtures {
  constructor(){this.id=uid();this.name='[COMET QUENCH '+this.id+']';this.docs=[];this.apps=[];}
  data(data){return {...data,name:this.name+' '+(data.name??data.type??'fixture'),ownership:{default:0,...data.ownership},flags:{...data.flags,[scope]:{...data.flags?.[scope],[marker]:this.id}}};}
  track(d){ok(d?.uuid,'Document creation returned no document');this.docs.push(d);return d;}
  async create(cls,data){return this.track(await cls.create(this.data(data)));}
  async actor(type='character',data={}){
    const d=await this.create(Actor,{type,...data});
    // Core createActor hook provisions the two linked journals asynchronously.
    if(type==='character'){const end=Date.now()+8000;while(Date.now()<end&&!d.getFlag(scope,'cometJournals'))await new Promise(r=>setTimeout(r,50));ok(d.getFlag(scope,'cometJournals'),'Linked character journals not provisioned');}
    return d;
  }
  item(type='gear',data={}){return this.create(Item,{type,...data});}
  async embed(a,type='gear',data={}){const [d]=await a.createEmbeddedDocuments('Item',[this.data({type,...data})]);ok(d,'Embedded item creation returned nothing');return d;}
  journal(data={}){return this.create(JournalEntry,{pages:[],...data});}
  scene(data={}){return this.create(Scene,{active:false,width:1000,height:1000,padding:.25,grid:{size:100,distance:5,units:'ft'},...data});}
  async campaign(){requireQuenchDependency(!game.journal.some(j=>j.getFlag(scope,'cometJournalKind')==='wmCampaign'),'This case requires its own campaign journal; an existing journal will not be overwritten');return this.journal({name:'WM transaction ledger',flags:{crichtonis:{cometJournalKind:'wmCampaign'}}});}
  async combat(actors){requireQuenchDependency(!game.combat,'This case requires its own combat; an existing encounter will not be overwritten');const c=await this.create(Combat,{active:true,round:0,turn:null});await c.createEmbeddedDocuments('Combatant',actors.map((a,i)=>({actorId:a.id,name:a.name,initiative:actors.length-i})));c.setupTurns();await c.startCombat();eq(c.round,1,"Native encounter started at round one");eq(game.combat?.id,c.id,'Native encounter not active');return c;}
  async render(doc,selectors=[]){
    const app=doc.sheet;ok(app,'Document has no registered sheet');this.apps.push(app);
    await app.render({force:true});
    const end=Date.now()+12000;
    while(Date.now()<end){let el=app.element;el=el?.jquery?el[0]:el;if(el?.isConnected&&app.rendered){for(const s of selectors)ok(el.querySelector(s)||el.matches(s),'Missing own-sheet selector '+s);return el;}await new Promise(r=>setTimeout(r,75));}
    throw Error('Sheet did not render: '+doc.uuid);
  }
  async cleanup(){
    const errors=[];
    for(const a of this.apps.reverse())try{await a.close({force:true});}catch(e){errors.push(String(e));}
    // Advancement creates linked notes/history; select by exact fixture actor UUID and known journal kind,
    // never a fuzzy name. Party publication is explicitly tracked by the calling case.
    const actorIds=new Set(this.docs.filter(d=>d.documentName==='Actor').map(d=>d.uuid));
    for(const uuid of actorIds)await waitForProvisioning(uuid);
    for(const a of game.actors??[])if(a.getFlag(scope,'controlledAssetActor')&&actorIds.has(a.getFlag(scope,'ownerActorUuid')||a.system?.asset?.ownerActorUuid)&&!this.docs.includes(a))this.docs.push(a);
    for(const j of game.journal??[])if(actorIds.has(j.getFlag(scope,'cometActorUuid'))&&['advancementHistory','playerNotes','wmActorAnnex'].includes(j.getFlag(scope,'cometJournalKind'))&&!this.docs.includes(j))this.docs.push(j);
    for(const d of this.docs.reverse())try{
      if(!(await fromUuid(d.uuid)))continue;
      if(d.documentName==='Actor'&&d.getFlag(scope,marker)===this.id){
        // Production protects private stores from deletion. Remove fixture-only backing flags first.
        for(const k of ['cometContainerBacking','cometPartyBacking'])if(d.getFlag(scope,k))await d.unsetFlag(scope,k);
      }
      await d.delete();
      ok(!(await fromUuid(d.uuid)),'Fixture still exists '+d.uuid);
    }catch(e){errors.push(d.uuid+': '+String(e.message??e));}
    try{await cleanupFixtureFolders(this.id);}catch(e){errors.push(String(e.message??e));}
    if(errors.length)throw Error('Fixture cleanup failed: '+errors.join('; '));
  }
}
// Delete only folders created with this exact fixture ID, after checking all
// current world collections and descendants. Never delete contents or unmarked folders.
export async function cleanupFixtureFolders(id){
 if(!id)throw Error('Fixture ID is required.');
 const owned=()=>Array.from(game.folders??[]).filter(f=>f.type==='Actor'&&f.getFlag(scope,marker)===id);
 const parentId=d=>d.folder?.id??d.folder??null;
 for(let remaining=owned();remaining.length;remaining=owned()){
  const leaves=remaining.filter(f=>!Array.from(game.folders??[]).some(d=>parentId(d)===f.id));
  if(!leaves.length)throw Error('Fixture folders contain unverified children; left intact.');
  for(const f of leaves){
     if(collections.filter(k=>k!=='folders').some(k=>Array.from(game[k]??[]).some(d=>parentId(d)===f.id)))throw Error('Fixture folder not empty: '+f.uuid);
   await f.delete({deleteSubfolders:false,deleteContents:false});
   if(game.folders.has(f.id))throw Error('Fixture folder deletion failed: '+f.uuid);
  }
 }
}
// Cases are recorded in a machine-readable inventory; pure/read-only cases use the same safety gate.
export const quenchInventory=[];
export function batch(id,title,cases){
  quenchInventory.push({id:'crichtonis.comet.'+id,title,cases:cases.map(([name,,kind='native'])=>({name,kind}))});
  registerSmokeBatchWhenReady('crichtonis.comet.'+id,'COMET: '+title,(q,meta)=>{
    q.registerBatch(meta.batch,({describe,it,before,after})=>{
      before(()=>startSmokeRun(meta.batch));after(()=>finishSmokeRun(meta.batch));
      describe(title,function(){
        this.timeout(180000);
        for(const [name,fn,kind='native'] of cases)smokeIt(meta.batch,it,name,async function(){
          const dependencies={gearPacks:'crichtonis-gear-box',lightsPacks:'crichtonis-lights-in-the-deep',pitPacks:'crichtonis-pit-of-perdition','profiles-gear':'crichtonis-gear-box','profiles-lights':'crichtonis-lights-in-the-deep','profiles-pit':'crichtonis-pit-of-perdition'};
          if(dependencies[id])requireQuenchDependency(game.modules?.get(dependencies[id])?.active,'Enable '+dependencies[id]);
          if(id==='baseOnly')requireQuenchDependency(!Object.values(dependencies).some(k=>game.modules?.get(k)?.active),'Disable supplements for independent base test.');
          if(kind!=='native')return fn(null);
          const f=new Fixtures();let bodyError=null;
          try{await fn(f);}catch(e){bodyError=e;}
          try{await f.cleanup();}catch(e){throw Error((bodyError?String(bodyError)+'; ':'')+String(e));}
          if(bodyError)throw bodyError;
        });
      });
    },{displayName:meta.displayName,preSelected:false});
  });
}
