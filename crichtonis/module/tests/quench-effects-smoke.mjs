import {registerLegacyCaseCleanup,createLegacySmokeActor} from './smoke-test-utils.mjs';
import {projectedConditionChanges,conditionSpeedFromEffects} from '../services/comet-condition-stack.mjs';
import {compileRange,validateDirect} from '../services/comet-range-contract.mjs';
import {validLightProfile,LIGHT_PRESETS,remainingLight} from '../services/comet-light-service.mjs';
import {mayAnimate} from '../ui/comet-theme-presets.mjs';
import {
  registerSmokeBatchWhenReady,
  safeDeleteDocument,
  smokeIt,
  startSmokeRun,
  finishSmokeRun
} from './smoke-test-utils.mjs';

console.log('Crichtonis | quench-effects-smoke.mjs loaded');

registerSmokeBatchWhenReady('crichtonis.effects', 'CRICHTONIS: Active Effect and Condition Lifecycle Smoke Tests', (quench, meta) => {
  quench.registerBatch(
    meta.batch,
    ({ describe, it, expect, before, after, afterEach }) => {
      let actor = null;
      let item = null;

      before(() => startSmokeRun(meta.batch));
      after(() => finishSmokeRun(meta.batch));
      registerLegacyCaseCleanup(meta.batch, async () => {
        await safeDeleteDocument(item);
        item = null;
        await safeDeleteDocument(actor);
        actor = null;
      });

      describe('Crichtonis active effect and condition lifecycle smoke tests', function () {
        smokeIt(meta.batch,it,'projects overlapping visibility conditions without doubling penalties',async function(){
          actor=await createLegacySmokeActor({name:'Comet condition projection',type:'character'});
          const make=(name,status,m)=>({name,changes:[],flags:{crichtonis:{coreStatus:true,statusId:status,modifiers:m}}});
          const effects=await actor.createEmbeddedDocuments('ActiveEffect',[make('Darkness','crichtonis.in-darkness',{precision:-1,speedPenalty:1}),make('Blind','crichtonis.blinded',{precision:-2,speedPenalty:2})]);
          const changes=projectedConditionChanges(actor.effects);
          expect(changes.get(effects[0].id).length).to.equal(0);
          expect(changes.get(effects[1].id)[0].value).to.equal('-2');
          expect(conditionSpeedFromEffects(actor.effects)).to.equal(2);
        });
        smokeIt(meta.batch,it,'rejects a beyond-range target and private coin receipt',async function(){
          const source={uuid:'S.A',scene:'S',level:0,elevation:0},target={uuid:'S.B',scene:'S',level:0,elevation:0,distanceFt:31,lineOfEffect:true};
          expect(validateDirect({source,target,range:compileRange('30 ft',{exactSourceVerified:true}),activeScene:'S'}).status).to.equal('blocked');
          expect(mayAnimate({visible:true,isContentVisible:false},{id:'not-recipient'})).to.equal(false);
        });
        smokeIt(meta.batch,it,'rejects unconfirmed fuel and preserves prepaid light time',async function(){
          expect(validLightProfile({...LIGHT_PRESETS.lantern,confirmed:true})).to.equal(false);
          expect(validLightProfile({...LIGHT_PRESETS.lantern,confirmed:true,fuelId:'owned-fuel'})).to.equal(true);
          expect(remainingLight({remaining:60,started:0,end:60,lastWorldTime:20},10)).to.equal(40);
        });

        smokeIt(meta.batch, it, 'creates and removes an ActiveEffect on a character actor', async function () {
          actor = await createLegacySmokeActor({ name: 'Effect Smoke Character', type: 'character' });
          const effects = await actor.createEmbeddedDocuments('ActiveEffect', [{
            name: 'Effect Smoke Bonus',
            icon: 'icons/svg/aura.svg',
            changes: [],
            disabled: false
          }]);
          expect(effects.length, 'created effects').to.equal(1);
          expect(actor.effects.get(effects[0].id), 'effect exists on actor').to.exist;
          await actor.deleteEmbeddedDocuments('ActiveEffect', [effects[0].id]);
          expect(actor.effects.get(effects[0].id), 'effect removed from actor').to.equal(undefined);
        });

        smokeIt(meta.batch, it, 'creates a condition item and embeds it without schema failure', async function () {
          actor = await createLegacySmokeActor({ name: 'Effect Smoke Condition Actor', type: 'character' });
          const embedded = await actor.createEmbeddedDocuments('Item', [{
            name: 'Effect Smoke Condition',
            type: 'condition',
            system: { slug: 'effect-smoke-condition', stackingRule: 'replace' }
          }]);
          expect(embedded.length, 'embedded condition count').to.equal(1);
          expect(embedded[0].type, 'embedded condition type').to.equal('condition');
        });

        smokeIt(meta.batch, it, 'keeps Crichtonis condition service available for lifecycle handling', function () {
          expect(game.crichtonis?.conditions, 'condition service').to.exist;
        });

        smokeIt(meta.batch, it, 'creates gem-compatible effect source data without corrupting item schema', async function () {
          item = await Item.create({
            name: 'Effect Smoke Gem Source',
            type: 'gem',
            system: { slug: 'effect-smoke-gem-source', gemType: 'smoke', gemSlots: 0 }
          });
          expect(item, 'gem item').to.exist;
          expect(item.type, 'gem item type').to.equal('gem');
        });
      });
    },
    { displayName: meta.displayName, preSelected: meta.preSelected }
  );
});
