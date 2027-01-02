import {reviewGuidedReceipts} from './comet-guided-receipts.mjs';
import {openActorArtwork} from './comet-actor-artwork.mjs';
import {openReligionArtwork} from './comet-religion-artwork.mjs';
import {reviewBeaconTags} from './comet-special-effects.mjs';
import {activeWM} from './comet-integrity.mjs';
import {openCalendar} from './comet-calendar-service.mjs';
import {CrichtonisLanguageChatService} from './language-chat-service.mjs';
import {openMountedPairs} from './comet-mounted-pair.mjs';
import {canOpenWMNotices,WM_NOTICE_TOOL_IDS,openCometGuide,openCometNotice} from './comet-welcome-service.mjs';
import {openPartyManagement,partyInbox} from './comet-party-service.mjs';
import {openSettlementManagement} from './comet-settlement-service.mjs';
import {openEncounterStaging,openAdventurePreparation,openNPCProfileRoster} from './comet-encounter-staging.mjs';
import {inspectInstances} from './comet-token-instances.mjs';
import {manageVendors,inventoryInbox,inventoryRecovery} from './comet-loot-market.mjs';
import {openSessionConsole} from './comet-session-console.mjs';
import {CometAdvancementService} from './comet-advancement-service.mjs';
import {openAdventureStaging} from './comet-adventure-service.mjs';
import { openEncounterPrep, openLootRecord, openSessionSummary } from './comet-wm-workspace.mjs';
import { openWMDashboard } from './comet-dashboard-service.mjs';
import { CometCampaignService,trackerDialog,advancementDialog,revealHandoutDialog } from './comet-campaign-service.mjs';
import { CometRoundService } from './comet-round-service.mjs';
import { CometCoverService } from './comet-cover-service.mjs';
import { CrichtonisContestedActionService } from './contested-action-service.mjs';
import { CrichtonisSurvivalService } from './survival-service.mjs';
import { CrichtonisCombatService } from './combat-service.mjs';

const TOOL_COOLDOWN_MS = 650;
const LAST_TOOL_CLICK = new Map();
const RUNNING_TOOLS=new Set();

function rootElement(html) {
  return html?.querySelector ? html : (html?.[0] ?? html);
}

function shouldThrottle(name) {
  const now = Date.now();
  const last = LAST_TOOL_CLICK.get(name) ?? 0;
  if ((now - last) < TOOL_COOLDOWN_MS) return true;
  LAST_TOOL_CLICK.set(name, now);
  return false;
}

export const ACTIVE_WM_TOOLS=new Set(['comet-settlement-manager','comet-party-manager','comet-vendor-manager','comet-stage-encounter','comet-inventory-inbox','comet-inventory-recovery','comet-party-inbox','comet-round-movement','comet-calendar','comet-languages','comet-mounted-pairs','comet-beacon-review','comet-religion-artwork','comet-actor-artwork','comet-guided-reconciliation','comet-npc-profile-roster']);
export function activeWMToolNotice(name,user,gm){return ACTIVE_WM_TOOLS.has(name)&&(!user?.isGM||gm&&gm.id!==user.id)?'Active WasteMaster only.':null;}
function launchTool(name, fn) {
  return async (event) => {
    event?.preventDefault?.();
    event?.stopPropagation?.();
    if (!game.user?.isGM) return ui.notifications.warn('Only a WasteMaster / GM can use this Crichtonis tool.');
    if(WM_NOTICE_TOOL_IDS.includes(name)&&!canOpenWMNotices())return;
    const wmNotice=activeWMToolNotice(name,game.user,game.users?.activeGM);if(wmNotice)return ui.notifications.warn(wmNotice);
    if (RUNNING_TOOLS.has(name)) return ui.notifications.info('This WasteMaster tool is already open.');
    if (shouldThrottle(name)) return null;
    const requirement=wmToolRequirement(name);
    if(requirement)return ui.notifications.warn(requirement);
    RUNNING_TOOLS.add(name);
    try {
      return await fn();
    } catch (err) {
      if(!activeWM()&&/active WasteMaster|designated active|active WM/i.test(String(err?.message??err)))return ui.notifications.warn('Active WasteMaster only.');
      console.error(`Crichtonis | GM tool failed: ${name}`, err);
      ui.notifications.error(`Crichtonis tool failed: ${name}. See console for details.`);
      return null;
    }finally{RUNNING_TOOLS.delete(name);}
  };
}

const TOOL_DEFINITIONS = {
  "comet-calendar":{name:"comet-calendar",title:"Trade Tribes Calendar and rest",icon:"fas fa-calendar-days",order:976,fn:openCalendar,sidebarOnly:true},
  "comet-languages":{name:"comet-languages",title:"Languages and fonts",icon:"fas fa-language",order:977,fn:()=>CrichtonisLanguageChatService.openSettingsDialog(),sidebarOnly:true},
  "comet-mounted-pairs":{name:"comet-mounted-pairs",title:"Link rider and vehicle tokens",icon:"fas fa-horse",order:1005,fn:openMountedPairs,sidebarOnly:true},
  'comet-welcome':{name:'comet-welcome',title:'Welcome to Crichtonis',icon:'fas fa-hand-sparkles',order:900,fn:()=>openCometNotice('welcome'),sidebarOnly:true},
  'comet-release-notes':{name:'comet-release-notes',title:'What has changed',icon:'fas fa-scroll',order:901,fn:()=>openCometNotice('release'),sidebarOnly:true},
  'comet-feature-guides':{name:'comet-feature-guides',title:'WasteMaster feature guides',icon:'fas fa-book-open',order:902,fn:()=>openCometGuide('WasteMaster feature guide index'),sidebarOnly:true},
  'comet-quench':{name:'comet-quench',title:'Quench development tests',icon:'fas fa-flask',order:1100,fn:()=>{if(!game.crichtonis?.quench?.open)throw Error('Quench launcher is not available yet; wait for world initialization.');return game.crichtonis.quench.open();},sidebarOnly:true},
  'comet-vendor-manager':{name:'comet-vendor-manager',title:'Vendor management',icon:'fas fa-store',order:1002,fn:manageVendors,sidebarOnly:true},
  'comet-inventory-recovery':{name:'comet-inventory-recovery',title:'Inventory transaction recovery',icon:'fas fa-clipboard-check',order:1003,fn:inventoryRecovery,sidebarOnly:true},
  'comet-party-manager':{name:'comet-party-manager',title:'Party management',icon:'fas fa-users',order:998,fn:openPartyManagement},
  'comet-party-inbox':{name:'comet-party-inbox',title:'Party stock requests',icon:'fas fa-boxes-stacked',order:999,fn:partyInbox},
  'comet-settlement-manager':{name:'comet-settlement-manager',title:'Settlement management',icon:'fas fa-city',order:1000,fn:openSettlementManagement},
  "comet-stage-encounter":{name:"comet-stage-encounter",title:"Encounter staging area",icon:"fas fa-users",order:994,fn:openEncounterStaging},
  "comet-guided-reconciliation":{name:"comet-guided-reconciliation",title:"Guided ability reconciliation",icon:"fas fa-clipboard-check",order:992,fn:reviewGuidedReceipts},
  "comet-npc-profile-roster":{name:"comet-npc-profile-roster",title:"Adventure NPC profile review queue",icon:"fas fa-user-check",order:993,fn:openNPCProfileRoster,sidebarOnly:true},
  "comet-actor-artwork":{name:"comet-actor-artwork",title:"NPC and companion artwork",icon:"fas fa-images",order:993,fn:openActorArtwork,sidebarOnly:true},
  "comet-religion-artwork":{name:"comet-religion-artwork",title:"Religion journal artwork",icon:"fas fa-image",order:993,fn:openReligionArtwork},
  "comet-beacon-review":{name:"comet-beacon-review",title:"Review beacon tags",icon:"fas fa-location-dot",order:994,fn:reviewBeaconTags},
  "comet-prepare-map":{name:"comet-prepare-map",title:"Adventure map preparation",icon:"fas fa-map",order:995,fn:openAdventurePreparation},
  "comet-instances":{name:"comet-instances",title:"Independent NPC instances",icon:"fas fa-user-group",order:996,fn:inspectInstances},
  "comet-inventory-inbox":{name:"comet-inventory-inbox",title:"Loot and trading requests",icon:"fas fa-coins",order:997,fn:inventoryInbox},

  "comet-session-console":{name:"comet-session-console",title:"WasteMaster session console",icon:"fas fa-list-check",order:978,fn:openSessionConsole},
  "comet-adventure-staging":{name:"comet-adventure-staging",title:"Adventure staging sources",icon:"fas fa-map",order:993,fn:openAdventureStaging},
  "comet-encounter-prep":{name:"comet-encounter-prep",title:"Encounter preparation",icon:"fas fa-list-check",order:990,fn:openEncounterPrep},
  "comet-loot":{name:"comet-loot",title:"Encounter loot ledger",icon:"fas fa-box-open",order:991,fn:openLootRecord},
  "comet-session-summary":{name:"comet-session-summary",title:"Session wrap-up",icon:"fas fa-clipboard-list",order:992,fn:openSessionSummary},
  "comet-combat-dashboard":{name:"comet-combat-dashboard",title:"WasteMaster combat dashboard",icon:"fas fa-table-columns",order:979,fn:openWMDashboard},
  "comet-trackers":{name:"comet-trackers",title:"Campaign clock and Heat",icon:"fas fa-clock",order:987,fn:trackerDialog},
  "comet-advancement":{name:"comet-advancement",title:"Character advancement",icon:"fas fa-book",order:988,fn:()=>CometAdvancementService.dialog()},
  "comet-reveal":{name:"comet-reveal",title:"Reveal selected source handout",icon:"fas fa-eye",order:989,fn:revealHandoutDialog},
  "comet-character-journals": {name:"comet-character-journals",title:"Character history and notes",icon:"fas fa-book",order:985,fn:()=>CometCampaignService.openJournals()},
  "comet-campaign-board": {name:"comet-campaign-board",title:"WasteMaster campaign journal",icon:"fas fa-book-open",order:986,fn:()=>CometCampaignService.openCampaign()},
  "comet-round-movement": {name:"comet-round-movement",title:"Record round movement",icon:"fas fa-shoe-prints",order:983,fn:()=>CometRoundService.openDialog()},
  "comet-shared-cover": {name:"comet-shared-cover",title:"Designate shared cover",icon:"fas fa-shield-alt",order:984,fn:()=>CometCoverService.openDialog()},
  'crichtonis-contested-action': {
    name: 'crichtonis-contested-action',
    title: 'Crichtonis Contested Action',
    icon: 'fas fa-people-arrows',
    order: 980,
    fn: () => CrichtonisContestedActionService.openDialog()
  },
  'crichtonis-daily-survival': {
    name: 'crichtonis-daily-survival',
    title: 'Crichtonis Daily Survival / Rest Upkeep',
    icon: 'fas fa-campground',
    order: 981,
    fn: () => CrichtonisSurvivalService.openDailyUpkeepDialog()
  },
  'crichtonis-roll-initiative': {
    name: 'crichtonis-roll-initiative',
    title: 'Crichtonis Initiative',
    icon: 'fas fa-coins',
    order: 982,
    fn: () => CrichtonisCombatService.rollInitiativeForSelected()
  }
};

function makeTool(definition) {
  const handler = launchTool(definition.name, definition.fn);
  return {
    name: definition.name,
    title: definition.title,
    label: definition.title,
    icon: definition.icon,
    button: true,
    toggle: false,
    visible: true,
    order: definition.order,
    onChange: handler
  };
}

function appendToolToControl(control, tool) {
  if (!control) return false;
  if (Array.isArray(control.tools)) {
    const existing = control.tools.find(t => t.name === tool.name);
    if (existing) Object.assign(existing, tool);
    else control.tools.push(tool);
    return true;
  }
  if (control.tools instanceof Map) {
    control.tools.set(tool.name, tool);
    return true;
  }
  if (control.tools && typeof control.tools === 'object') {
    control.tools[tool.name] = tool;
    return true;
  }
  control.tools = [tool];
  return true;
}

function candidateControls(controls) {
  if (Array.isArray(controls)) return controls;
  if (controls && typeof controls === 'object') return Object.values(controls);
  return [];
}

function addTool(controls, tool) {
  const candidates = candidateControls(controls);
  let tokenControl = candidates.find(c => ['token', 'tokens'].includes(c?.name ?? c?.id));
  if (!tokenControl) tokenControl = candidates.find(c => c?.tools) ?? candidates[0];
  return appendToolToControl(tokenControl, tool);
}

function bindDefenseButtons(message, html) {
  const root = rootElement(html);
  if (!root?.querySelectorAll) return;
  for (const btn of root.querySelectorAll('[data-cric-defense]')) {
    if (btn.dataset.cricBound === '1') continue;
    btn.dataset.cricBound = '1';
    btn.addEventListener('click', ev => {
      ev.preventDefault();
      const defense = btn.dataset.cricDefense || 'none';
      const select = root.querySelector('[data-cric-blocker-select]');
      CrichtonisCombatService.resolvePendingDefenseMessage(message, defense, Array.from(select?.selectedOptions??[]).map(o=>o.value).filter(Boolean),root.querySelector('[data-cric-followup]')?.value||'none',!!root.querySelector('[data-cric-cover]')?.checked);
    });
  }
}

export function wmToolRequirement(name,{scene=globalThis.canvas?.scene,selected=globalThis.canvas?.tokens?.controlled??[],combat=globalThis.game?.combat}={}){
  if(name==='crichtonis-roll-initiative'&&(!scene||!selected.length)&&!combat?.combatants?.size)return 'Open a scene and select tokens, or create an encounter with combatants, before rolling initiative.';
  if(name==='comet-round-movement'&&!selected.some(t=>t.actor))return 'Select the participant token in an active encounter before recording movement.';
  if(['comet-shared-cover','comet-instances'].includes(name)&&!scene)return 'Open the scene containing the relevant placeables before using this tool.';
  return null;
}
const TOOL_HINTS={
 'crichtonis-roll-initiative':'Select tokens or an encounter.',
 'comet-round-movement':'Select a participant token in combat.',
 'comet-shared-cover':'Requires an open scene.',
 'comet-instances':'Requires an open scene.',
 'comet-character-journals':'Choose a character if none is selected.',
 'comet-party-inbox':'Opens pending requests, if any.',
 'comet-inventory-inbox':'Opens pending requests, if any.',
 'comet-vendor-manager':'Requires an accessible vendor token in the active scene.',
 'comet-inventory-recovery':'Opens incomplete receipts, if any.'
};

// Native V14 sidebar registration: a separate tab, never alter the Settings content.
export function registerWasteMasterSidebar(){
  const {AbstractSidebarTab,Sidebar}=foundry.applications.sidebar;
  const {HandlebarsApplicationMixin}=foundry.applications.api;
  class WasteMasterSidebar extends HandlebarsApplicationMixin(AbstractSidebarTab) {
    static tabName='cometWM';
    static DEFAULT_OPTIONS={classes:['crichtonis-wm-sidebar'],window:{title:'WasteMaster Tools'},actions:{launchTool:WasteMasterSidebar.launch}};
    static PARTS={tools:{template:'systems/crichtonis/templates/wm-sidebar.hbs',root:true}};
    _canRender(options){return !!game.user?.isGM&&super._canRender(options);}
    async _prepareContext(options){
      const context=await super._prepareContext(options);
      const tools=game.user?.isGM?Object.values(TOOL_DEFINITIONS).filter(def=>!WM_NOTICE_TOOL_IDS.includes(def.name)||canOpenWMNotices()).sort((a,b)=>a.order-b.order):[];
      return {...context,tools:tools.map(({name,title,icon})=>({name,title,icon,hint:TOOL_HINTS[name]}))};
    }
    static async launch(event,target){
      if(!game.user?.isGM)return;
      const def=TOOL_DEFINITIONS[target.dataset.tool];
      if(def)await launchTool(def.name,def.fn)(event);else ui.notifications.warn('This WasteMaster tool is unavailable. Reload the sidebar.');
    }
  }
  CONFIG.ui.cometWM=WasteMasterSidebar;
  Sidebar.TABS.cometWM={gmOnly:true,tooltip:'WasteMaster Tools',icon:'fa-solid fa-compass'};
}

export class CrichtonisGmToolsService {
  static register() {
    Hooks.on('getSceneControlButtons', controls => {
      if (!game.user?.isGM) return;
      for (const definition of Object.values(TOOL_DEFINITIONS)) if(!definition.sidebarOnly)addTool(controls, makeTool(definition));
      const drawings=candidateControls(controls).find(c=>['drawings','drawing'].includes(c?.name??c?.id));
      if(drawings){appendToolToControl(drawings,makeTool({name:'comet-drawing-cover',title:'Designate cover',icon:'fas fa-shield-alt',order:950,fn:()=>CometCoverService.openDialog()}));appendToolToControl(drawings,makeTool({name:'comet-drawing-cover-manage',title:'Manage cover',icon:'fas fa-tools',order:951,fn:()=>CometCoverService.manageDialog()}));}
      // V14 SceneControl record, alongside walls, lights and drawings. The native drawing bounds are used for design.
      if (!Array.isArray(controls)) controls.cometCover={name:'cometCover',title:'Crichtonis Cover',icon:'fas fa-shield-alt',order:Object.keys(controls).length,visible:game.user.isGM,activeTool:'designate',tools:{
        designate:makeTool({name:'designate',title:'Designate cover from drawing or geometry',icon:'fas fa-vector-square',order:0,fn:()=>CometCoverService.openDialog()}),
        manage:makeTool({name:'manage',title:'Manage / repair / attack cover',icon:'fas fa-shield-alt',order:1,fn:()=>CometCoverService.manageDialog()})
      }};

    });

    registerWasteMasterSidebar();
  }

  static openContestedAction() {
    return launchTool('crichtonis-contested-action', TOOL_DEFINITIONS['crichtonis-contested-action'].fn)();
  }

  static openDailySurvival() {
    return launchTool('crichtonis-daily-survival', TOOL_DEFINITIONS['crichtonis-daily-survival'].fn)();
  }

  static rollInitiative() {
    return launchTool('crichtonis-roll-initiative', TOOL_DEFINITIONS['crichtonis-roll-initiative'].fn)();
  }
}
