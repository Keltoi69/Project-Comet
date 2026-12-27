import { CometCampaignService,trackerDialog,advancementDialog,revealHandoutDialog } from './comet-campaign-service.mjs';
import { CometRoundService } from './comet-round-service.mjs';
import { CometCoverService } from './comet-cover-service.mjs';
import { CrichtonisContestedActionService } from './contested-action-service.mjs';
import { CrichtonisSurvivalService } from './survival-service.mjs';
import { CrichtonisCombatService } from './combat-service.mjs';

const TOOL_COOLDOWN_MS = 650;
const LAST_TOOL_CLICK = new Map();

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

function launchTool(name, fn) {
  return async (event) => {
    event?.preventDefault?.();
    event?.stopPropagation?.();
    if (!game.user?.isGM) return ui.notifications.warn('Only a WasteMaster / GM can use this Crichtonis tool.');
    if (shouldThrottle(name)) return null;
    try {
      return await fn();
    } catch (err) {
      console.error(`Crichtonis | GM tool failed: ${name}`, err);
      ui.notifications.error(`Crichtonis tool failed: ${name}. See console for details.`);
      return null;
    }
  };
}

const TOOL_DEFINITIONS = {
  "comet-trackers":{name:"comet-trackers",title:"Campaign clock and Heat",icon:"fas fa-clock",order:987,fn:trackerDialog},
  "comet-advancement":{name:"comet-advancement",title:"Record approved advancement",icon:"fas fa-book",order:988,fn:advancementDialog},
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
    icon: 'fas fa-hourglass-start',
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
    onClick: handler,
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
      CrichtonisCombatService.resolvePendingDefenseMessage(message, defense, select?.value || '');
    });
  }
}

function bindSceneControlFallbacks() {
  if (document.body?.dataset?.cricGmToolsDelegated === '1') return;
  if (document.body?.dataset) document.body.dataset.cricGmToolsDelegated = '1';
  document.addEventListener('click', async (event) => {
    const target = event.target?.closest?.([
      '[data-tool="crichtonis-contested-action"]',
      '[data-control="crichtonis-contested-action"]',
      '[data-action="crichtonis-contested-action"]',
      '[aria-label="Crichtonis Contested Action"]',
      '[title="Crichtonis Contested Action"]',
      '[data-tool="crichtonis-daily-survival"]',
      '[data-control="crichtonis-daily-survival"]',
      '[data-action="crichtonis-daily-survival"]',
      '[aria-label="Crichtonis Daily Survival / Rest Upkeep"]',
      '[title="Crichtonis Daily Survival / Rest Upkeep"]',
      '[data-tool="crichtonis-roll-initiative"]',
      '[data-control="crichtonis-roll-initiative"]',
      '[data-action="crichtonis-roll-initiative"]',
      '[aria-label="Crichtonis Initiative"]',
      '[title="Crichtonis Initiative"]'
    ].join(','));
    if (!target) return;
    const title = target.getAttribute('title') || target.getAttribute('aria-label') || '';
    const key = target.dataset?.tool || target.dataset?.control || target.dataset?.action ||
      (title.includes('Contested') ? 'crichtonis-contested-action' : title.includes('Survival') ? 'crichtonis-daily-survival' : title.includes('Initiative') ? 'crichtonis-roll-initiative' : '');
    const definition = TOOL_DEFINITIONS[key];
    if (!definition) return;
    await launchTool(key, definition.fn)(event);
  }, true);
}


function repairFoundrySettingsScroll(root) {
  const settingsTab = root?.closest?.('#settings, .sidebar-tab[data-tab="settings"], .tab[data-tab="settings"]') ?? root?.querySelector?.('#settings, .sidebar-tab[data-tab="settings"], .tab[data-tab="settings"]');
  const sidebar = settingsTab?.closest?.('#sidebar, aside.sidebar, .sidebar') ?? document.querySelector('#sidebar');
  const sidebarContent = settingsTab?.closest?.('#sidebar-content, .sidebar-content') ?? sidebar?.querySelector?.('#sidebar-content, .sidebar-content');
  const scrollTargets = [settingsTab, settingsTab?.querySelector?.('.settings-sidebar'), settingsTab?.querySelector?.('.scrollable')].filter(Boolean);

  if (sidebar) Object.assign(sidebar.style, {
    minHeight: '0',
    maxHeight: '100vh',
    overflow: 'hidden'
  });
  if (sidebarContent) Object.assign(sidebarContent.style, {
    minHeight: '0',
    maxHeight: 'calc(100vh - 2.5rem)',
    overflow: 'hidden'
  });
  for (const target of scrollTargets) Object.assign(target.style, {
    minHeight: '0',
    maxHeight: 'calc(100vh - 4rem)',
    overflowY: 'auto',
    overflowX: 'hidden',
    scrollbarGutter: 'stable'
  });
}

function injectSettingsButtons(app, html) {
  if (!game.user?.isGM) return;
  const root = rootElement(html);
  if (!root?.querySelector) return;
  if (root.querySelector('[data-cric-gm-settings-panel]')) return;
  const panel = document.createElement('section');
  panel.dataset.cricGmSettingsPanel = '1';
  panel.className = 'cric-panel cric-gm-settings-panel';
  panel.innerHTML = `
    <h3>Crichtonis WasteMaster Tools</h3>
    <div class="cric-row-actions">
      <button type="button" data-cric-gm-tool="crichtonis-contested-action"><i class="fas fa-people-arrows"></i> Contested Action</button>
      <button type="button" data-cric-gm-tool="crichtonis-daily-survival"><i class="fas fa-campground"></i> Daily Survival / Rest</button>
      <button type="button" data-cric-gm-tool="crichtonis-roll-initiative"><i class="fas fa-hourglass-start"></i> Initiative</button>
    </div>
    <p class="hint">Fallback launchers remain usable even when no active scene/canvas controls are available.</p>`;
  panel.addEventListener('click', async event => {
    const button = event.target?.closest?.('[data-cric-gm-tool]');
    if (!button) return;
    const key = button.dataset.cricGmTool;
    const definition = TOOL_DEFINITIONS[key];
    if (!definition) return;
    await launchTool(key, definition.fn)(event);
  });
  const target = root.querySelector('#settings-game, .settings-sidebar, .tab[data-tab="settings"], section, form') ?? root;
  target.appendChild(panel);
  repairFoundrySettingsScroll(root);
  window.setTimeout(() => repairFoundrySettingsScroll(root), 0);
  window.setTimeout(() => repairFoundrySettingsScroll(root), 250);
}

export class CrichtonisGmToolsService {
  static register() {
    Hooks.on('getSceneControlButtons', controls => {
      if (!game.user?.isGM) return;
      for (const definition of Object.values(TOOL_DEFINITIONS)) addTool(controls, makeTool(definition));
    });

    Hooks.once('ready', () => {
      if (game.user?.isGM) bindSceneControlFallbacks();
    });

    Hooks.on('renderSettings', injectSettingsButtons);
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
