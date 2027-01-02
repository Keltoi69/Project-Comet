import {registerSmokeBatchWhenReady, safeDeleteDocument, smokeIt, startSmokeRun, finishSmokeRun} from './smoke-test-utils.mjs';
// Never delete an unrelated document based on a name or a regex.
registerSmokeBatchWhenReady('crichtonis.cleanup','CRICHTONIS: Scoped Cleanup', (quench,meta)=>{
  quench.registerBatch(meta.batch,({describe,it,expect,before,after})=>{
    before(()=>startSmokeRun(meta.batch));after(()=>finishSmokeRun(meta.batch));
    describe('Scoped fixture deletion',()=>{
      smokeIt(meta.batch,it,'deletes only the two documents it created',async()=>{
        const ids=[];
        try {
          ids.push(await Actor.create({name:'Comet cleanup '+foundry.utils.randomID(),type:'character',ownership:{default:0}}));
          ids.push(await Item.create({name:'Comet cleanup '+foundry.utils.randomID(),type:'gear',ownership:{default:0}}));
          expect(ids.every(Boolean)).to.equal(true);
        } finally {for(const d of ids.reverse())await safeDeleteDocument(d);}
        for(const d of ids)expect(await fromUuid(d.uuid)).to.not.exist;
      });
    });
  },{displayName:meta.displayName,preSelected:false});
});
