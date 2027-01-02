import {batch,eq,ok} from './quench-fixtures.mjs';
import {formValues} from '../services/comet-form-service.mjs';
import {approvedMusclePower,dermalReduction} from '../services/comet-mutation-contract.mjs';
import {formValues as legacyForm} from '../services/comet-equipment-service.mjs';
import {approvedMusclePower as legacyPower} from '../services/comet-mutation-service.mjs';
import {COMET_THEMES} from '../ui/comet-theme-presets.mjs';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function wait(fn,label){const end=Date.now()+8000;while(Date.now()<end){const value=fn();if(value)return value;await sleep(50);}throw Error(label);}
function checkScroll(container,target){
 ok(container&&target,'Scrollable region missing');
 target.scrollIntoView({block:'nearest'});
 const c=container.getBoundingClientRect(),t=target.getBoundingClientRect();
 ok(t.bottom<=c.bottom+3&&t.top>=c.top-3,'Control clipped after scrolling: '+target.textContent);
}
batch('development40','0.12.40 dependency and native UI acceptance',[
 ['Form contract preserves checked booleans, empty values and compatibility exports',()=>{
  eq(formValues,legacyForm);const fields={check:{type:'checkbox',checked:false},name:{value:'Example'}};
  eq(JSON.stringify(formValues({elements:{namedItem:k=>fields[k]}},['check','name','missing'])),JSON.stringify({check:false,name:'Example',missing:''}));
 },'pure'],
 ['Passive mutation calculations remain non-stacking and preserve old exports',()=>{
  eq(approvedMusclePower,legacyPower);const items=['Bulky','Enhanced Musculature','Hulking'].map(name=>({type:'mutation',name}));eq(approvedMusclePower(items),3);
  eq(dermalReduction([{name:'Dermal Plates',type:'mutation'}],'torso',{eligiblePhysical:true}),1);
  eq(dermalReduction([{name:'Dermal Plates',type:'mutation'}],'torso',{eligiblePhysical:false}),0);
 },'pure'],
 ['Native wizard kit dialog retains focus when builder is reopened; cancel preserves pending selection',async f=>{
  const a=await f.actor('character',{flags:{crichtonis:{creationWorkflow:'wizard'}}});
  await a.applyCreationSelections({species:'Toilers',society:'The Wild Ones',background:'Guide',occupation:'The Spirited',notify:false});
  await a.ensureCreationChoiceCoverage();
  await a.update({'system.creation.step':'kits','system.creation.furthestStep':'kits'});
  const {openCrichtonisCreationWizard}=await import('../sheets/creation-wizard.mjs');
  const app=openCrichtonisCreationWizard(a);f.apps.push(app);await app._crichtonisRenderPromise;
  const root=app.element;const start=await wait(()=>root.querySelector('.cric-wizard-resolve-all-choices'),'Kit resolution control missing');
  const before=a.system.creation.pendingChoices.length;start.focus();start.click();
  let modal;
  try{
   modal=await wait(()=>document.querySelector('dialog:modal'),'Native modal kit resolver did not open');
   await wait(()=>modal.contains(document.activeElement),'Native kit dialog did not acquire focus');
   eq(openCrichtonisCreationWizard(a),app);await sleep(200);
   ok(modal.isConnected&&modal.matches(':modal'),'Reopening wizard displaced the modal');
   ok(modal.contains(document.activeElement),'Focus escaped the native modal');
  }finally{
   if(modal?.isConnected){const close=modal.querySelector('[data-action="close"]');if(close)close.click();else modal.close();}
   await wait(()=>!app._choiceResolutionGuard.promise,'Choice workflow did not settle after cancellation');
  }
  eq(a.system.creation.pendingChoices.length,before,'Cancelling changed pending selections');
  ok(app.element?.isConnected,'Wizard closed with the modal');
 }],
 ['Native wizard sidebar actions and footer remain usable at 660px height',async f=>{
  const a=await f.actor('character',{flags:{crichtonis:{creationWorkflow:'wizard'}}});
  const {openCrichtonisCreationWizard}=await import('../sheets/creation-wizard.mjs');
  const app=openCrichtonisCreationWizard(a);f.apps.push(app);await app._crichtonisRenderPromise;
  app.setPosition({height:660,width:850});await sleep(100);
  const root=app.element;const sidebar=root.querySelector('.cric-wizard__sidebar');checkScroll(sidebar,sidebar.querySelector('.cric-wizard-open-sheet'));
  const footer=root.querySelector('.cric-wizard__footer');ok(footer?.getBoundingClientRect().height>0,'Wizard footer hidden');
  const shell=root.getBoundingClientRect();ok(footer.getBoundingClientRect().bottom<=shell.bottom+3,'Wizard footer extends beyond shell');
 }],
 ['Native companion tab rail and identity fields fit a compact sheet',async f=>{
  const a=await f.actor('companion');const root=await f.render(a,['.cric-sheet-tabs','.cric-identity-fields']);
  a.sheet.setPosition({height:660,width:850});await sleep(100);
  const rail=root.querySelector('.cric-sheet-tabs');const last=rail.querySelector('a:last-child');checkScroll(rail,last);
  for(const input of root.querySelectorAll('.cric-identity-fields input')){const r=input.getBoundingClientRect();if(r.width)ok(r.right<=root.getBoundingClientRect().right+2,'Input extends beyond sheet');}
 }],
 ['Native society theme switch colors open wizard and restores client setting',async f=>{
  const original=game.settings.get('crichtonis','preset'),overrides=game.settings.get('crichtonis','customThemeOverrides');
  const a=await f.actor('character',{flags:{crichtonis:{creationWorkflow:'wizard'}}});
  const {openCrichtonisCreationWizard}=await import('../sheets/creation-wizard.mjs');
  const app=openCrichtonisCreationWizard(a);f.apps.push(app);await app._crichtonisRenderPromise;
  try{await game.settings.set('crichtonis','customThemeOverrides',false);for(const [key,theme] of Object.entries(COMET_THEMES)){
   await game.settings.set('crichtonis','preset',key);const sheet=await wait(()=>{const r=app.element?.isConnected?app.element:document.getElementById(app.id);return r?.querySelector?.('.cric-wizard')||r||null;},`Wizard element missing (id=${app.id}, rendered=${app.rendered}, tag=${app.element?.tagName}, cls=${app.element?.className})`);
   eq(getComputedStyle(sheet).getPropertyValue('--crichtonis-sheet-accent').trim().toLowerCase(),theme.accent.toLowerCase());
   eq(document.documentElement.dataset.crichtonisThemePreset,key);
  }}finally{await game.settings.set('crichtonis','customThemeOverrides',overrides);await game.settings.set('crichtonis','preset',original);}
 }],
]);
