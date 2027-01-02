import {batch,eq,ok} from './quench-fixtures.mjs';
import {sourceActionIssue,actionSelectionIssue,hazardExposureIssue} from '../services/comet-source-actions.mjs';
const uuid='Compendium.private.encounter-reference.JournalEntry.abcdefghijklmnop';
const actor={type:'npc',uuid:'Actor.abcdefghijklmnop',flags:{crichtonis:{cometCastDossier:uuid,cometSourceAnchor:'T46 R2'}}};
const source={version:1,kind:'action',anchor:'T46 R2',printed:'Bite, tangle line',entries:['Bite','tangle line']};
const manual={confirm:true,note:'WM adjudicates',entry:'Bite',mode:'manual'};
const check={...manual,mode:'check',attribute:'power',difficulty:'3'};
const plan={id:'p'},hazard={id:'h',state:'staged',regionId:'r'},scene='Scene.s';
const region={id:'r',parent:{uuid:scene},flags:{crichtonis:{cometHazard:{planId:'p',id:'h'}}},behaviors:[]};
const token={uuid:'Scene.s.Token.t',parent:{uuid:scene},actor};
batch('development37','0.12.37 source actions and hazard exposure',[
 ['accepts exact imported NPC source',()=>eq(sourceActionIssue(actor,source,uuid),''),'pure'],
 ['rejects mismatched source anchor and pack actor',()=>{ok(sourceActionIssue(actor,{...source,anchor:'other'},uuid));ok(sourceActionIssue({...actor,pack:'private'},source,uuid));},'pure'],
 ['rejects fabricated action entries',()=>ok(sourceActionIssue(actor,{...source,entries:['Bite','deal 10 damage']},uuid)),'pure'],
 ['manual tactics remain available without profile approval',()=>eq(actionSelectionIssue(actor,source,manual,'review required'),''),'pure'],
 ['coin checks require reviewed profile and explicit valid difficulty',()=>{ok(actionSelectionIssue(actor,source,check,'review required'));eq(actionSelectionIssue(actor,source,check,''),'');ok(actionSelectionIssue(actor,source,{...check,difficulty:''},''));ok(actionSelectionIssue(actor,source,{...check,difficulty:'1.2'},''));},'pure'],
 ['rejects unconfirmed or invented selections',()=>{ok(actionSelectionIssue(actor,source,{...manual,confirm:false},''));ok(actionSelectionIssue(actor,source,{...manual,entry:'other'},''));},'pure'],
 ['exposure requires linked staged Region and actual token',()=>{eq(hazardExposureIssue(plan,hazard,region,token,scene),'');ok(hazardExposureIssue(plan,{...hazard,state:'prepared'},region,token,scene));ok(hazardExposureIssue(plan,hazard,region,{...token,actor:null},scene));},'pure'],
 ['exposure rejects Region behaviors and wrong scene or plan',()=>{ok(hazardExposureIssue(plan,hazard,{...region,behaviors:[{}]},token,scene));ok(hazardExposureIssue({id:'other'},hazard,region,token,scene));ok(hazardExposureIssue(plan,hazard,region,token,'Scene.other'));},'pure'],
]);
