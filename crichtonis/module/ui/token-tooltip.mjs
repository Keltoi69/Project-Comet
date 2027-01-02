const TOOLTIP_ID = 'crichtonis-token-tooltip';

const CRIC_STATUS_DEFINITIONS = [
  { id: 'dead', effectId: 'CricStatus000001', name: 'Dead (WM designation)', img: 'icons/svg/skull.svg' },
  { id: 'unconscious', effectId: 'CricStatus000002', name: 'Unconscious (WM designation)', img: 'icons/svg/unconscious.svg' },
  { id: 'crichtonis.on-fire', effectId: 'CricStatus000003', name: 'On Fire / Burning', img: 'icons/svg/fire.svg' },
  { id: 'crichtonis.starving', effectId: 'CricStatus000004', name: 'Starving', img: 'icons/svg/chest.svg' },
  { id: 'crichtonis.dehydrated', effectId: 'CricStatus000005', name: 'Dehydrated', img: 'systems/crichtonis/assets/icons/status/droplet.svg' },
  { id: 'crichtonis.irradiated', effectId: 'CricStatus000006', name: 'Irradiated / Glowing Plague', img: 'icons/svg/biohazard.svg' },
  { id: 'crichtonis.dysentery', effectId: 'CricStatus000007', name: 'Dysentery', img: 'icons/svg/blood.svg' },
  { id: 'crichtonis.gangrene', effectId: 'CricStatus000008', name: 'Gangrene', img: 'icons/svg/acid.svg' },
  { id: 'crichtonis.frostbite', effectId: 'CricStatus000009', name: 'Frostbite', img: 'systems/crichtonis/assets/icons/status/ice-aura.svg' },
  { id: 'crichtonis.burned', effectId: 'CricStatus000010', name: 'Burned', img: 'icons/svg/fire.svg' },
  { id: 'crichtonis.concussed', effectId: 'CricStatus000011', name: 'Concussed', img: 'systems/crichtonis/assets/icons/status/daze.svg' },
  { id: 'crichtonis.head-trauma', effectId: 'CricStatus000012', name: 'Head Trauma', img: 'systems/crichtonis/assets/icons/status/daze.svg' },
  { id: 'crichtonis.blinded', effectId: 'CricStatus000013', name: 'Blinded', img: 'icons/svg/blind.svg' },
  { id: 'crichtonis.invisible', effectId: 'CricStatus000014', name: 'Invisible', img: 'icons/svg/invisible.svg' },
  { id: 'crichtonis.obscured-by-smoke', effectId: 'CricStatus000015', name: 'Obscured by Smoke', img: 'systems/crichtonis/assets/icons/status/smoke.svg' },
  { id: 'crichtonis.in-darkness', effectId: 'CricStatus000016', name: 'In Darkness', img: 'systems/crichtonis/assets/icons/status/daze.svg' },
  { id: 'crichtonis.electrocuted', effectId: 'CricStatus000017', name: 'Electrocuted', img: 'icons/svg/lightning.svg' },
  { id: 'crichtonis.stunned', effectId: 'CricStatus000018', name: 'Stunned', img: 'systems/crichtonis/assets/icons/status/daze.svg' },
  { id: 'crichtonis.paralyzed', effectId: 'CricStatus000019', name: 'Paralyzed', img: 'icons/svg/paralysis.svg' },
  { id: 'crichtonis.poisoned', effectId: 'CricStatus000020', name: 'Poisoned', img: 'icons/svg/poison.svg' },
  { id: 'crichtonis.bleeding', effectId: 'CricStatus000021', name: 'Bleeding', img: 'icons/svg/blood.svg' },
  { id: 'crichtonis.acid-burned', effectId: 'CricStatus000022', name: 'Acid-Burned', img: 'icons/svg/acid.svg' },
  { id: 'crichtonis.mounted', effectId: 'CricStatus000023', name: 'Mounted', img: 'icons/svg/wing.svg' },
  { id: 'crichtonis.airborne', effectId: 'CricStatus000024', name: 'Airborne', img: 'icons/svg/wing.svg' },
  { id: 'crichtonis.overburdened', effectId: 'CricStatus000025', name: 'Overburdened', img: 'systems/crichtonis/assets/icons/defaults/feature-icons/weight.svg' },
  { id: 'crichtonis.wounded-head', effectId: 'CricStatus000026', name: 'Wounded Head', img: 'icons/svg/blood.svg' },
  { id: 'crichtonis.wounded-left-arm', effectId: 'CricStatus000027', name: 'Wounded Left Arm', img: 'icons/svg/blood.svg' },
  { id: 'crichtonis.wounded-right-arm', effectId: 'CricStatus000028', name: 'Wounded Right Arm', img: 'icons/svg/blood.svg' },
  { id: 'crichtonis.wounded-torso', effectId: 'CricStatus000029', name: 'Wounded Torso', img: 'icons/svg/blood.svg' },
  { id: 'crichtonis.wounded-left-leg', effectId: 'CricStatus000030', name: 'Wounded Left Leg', img: 'icons/svg/blood.svg' },
  { id: 'crichtonis.wounded-right-leg', effectId: 'CricStatus000031', name: 'Wounded Right Leg', img: 'icons/svg/blood.svg' },
  { id: 'crichtonis.wounded-hands-feet', effectId: 'CricStatus000032', name: 'Wounded Hands / Feet', img: 'icons/svg/blood.svg' }
];

export function buildCrichtonisStatusEffects(reference = {}) {
  // The logical status key is not an ActiveEffect document ID. Foundry V14
  // uses _id when constructing an effect from CONFIG.statusEffects. The fixed
  // IDs are explicit, unique and stable across clients, refreshes and reordering.
  const effects = CRIC_STATUS_DEFINITIONS.map((entry) => ({
    _id: entry.effectId,
    id: entry.id,
    name: entry.name,
    label: entry.name,
    title: entry.name,
    img: entry.img,
    icon: entry.img,
    src: entry.img,
    hud: true,
    statuses: [entry.id],
    description: reference?.conditions?.find?.(c => c.name === entry.name)?.system?.description || entry.name
  }));

  // V14 docs describe CONFIG.statusEffects as an object keyed by id, but some
  // runtime paths in current Foundry builds still iterate it with Array.map().
  // Return an array that also exposes id-keyed properties so both access styles
  // remain compatible.
  for (const effect of effects) {
    effects[effect.id] = effect;
    effects[effect._id] = effect;
  }
  return effects;
}

function getStatusConfig(statusId) {
  return (CONFIG.statusEffects ?? []).find((entry) => entry?.id === statusId || entry?._id === statusId);
}

export function getCrichtonisStatusDefinitions() {
  return CRIC_STATUS_DEFINITIONS.map((entry) => ({ ...entry }));
}

function ensureTooltipEl() {
  let el = document.getElementById(TOOLTIP_ID);
  if (!el) {
    el = document.createElement('div');
    el.id = TOOLTIP_ID;
    el.className = 'cric-token-tooltip';
    document.body.appendChild(el);
  }
  return el;
}

function clampPosition(left, top, width = 320) {
  const margin = 12;
  const maxLeft = Math.max(margin, window.innerWidth - width - margin);
  const maxTop = Math.max(margin, window.innerHeight - 180 - margin);
  return {
    left: Math.max(margin, Math.min(left, maxLeft)),
    top: Math.max(margin, Math.min(top, maxTop))
  };
}

function actorArmorTotal(actor) {
  return actor.items
    .filter((item) => item.type === 'armor' && item.system?.equipped)
    .reduce((sum, item) => sum + Number(item.system?.armorBonus || 0), 0);
}

function actorConditions(actor) {
  const effects = Array.from(CONFIG.statusEffects ?? []);
  const allowed = new Set(effects.map((e) => e.id));
  const active = [];
  for (const effect of actor.effects) {
    const statuses = Array.from(effect.statuses || []);
    for (const statusId of statuses) {
      if (!allowed.has(statusId)) continue;
      const cfg = getStatusConfig(statusId);
      if (cfg) active.push({ id: statusId, name: cfg.name, img: cfg.img });
    }
  }
  return active;
}

function actorSummary(actor) {
  const system = actor.system || {};
  const attrs = system.attributes || {};
  const torso = system.limbs?.torso || {};
  const head = system.limbs?.head || {};
  return {
    species: system.species || 'Unknown',
    society: system.society || 'Unaligned',
    occupation: system.occupation || 'Untrained',
    faction: system.faction || '',
    dynamicPower: Number(system.resources?.dynamicPower ?? system.resources?.power ?? 0),
    corruption: Number(system.resources?.corruption || 0),
    torso: `${Number(torso.hp || 0)}/${Number(torso.max || 0)}`,
    head: `${Number(head.hp || 0)}/${Number(head.max || 0)}`,
    armor: actorArmorTotal(actor),
    movement: {
      base: Number(system.movement?.speed || 0),
      effective: Number(system.movement?.effectiveSpeed ?? system.movement?.speed ?? 0),
      dodge: Number(system.movement?.dodgeDistance ?? 0),
      travel: Number(system.movement?.travelSpeed ?? system.movement?.effectiveSpeed ?? 0),
      penalty: Number(system.encumbrance?.penalty || 0),
      overburdened: !!system.encumbrance?.overburdened
    },
    attrs,
    conditions: actorConditions(actor)
  };
}

function canSeeTooltip(actor) {
  if (!actor) return false;
  if (game.user?.isGM) return true;
  return actor.testUserPermission(game.user, CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER);
}

export function hideCrichtonisTokenTooltip() {
  const el = document.getElementById(TOOLTIP_ID);
  if (el) el.remove();
}

export function showCrichtonisTokenTooltip(token) {
  const actor = token?.actor;
  if (!actor || !canSeeTooltip(actor)) return;

  const el = ensureTooltipEl();
  const summary = actorSummary(actor);
  const rect = token.mesh?.getBounds?.();
  const pos = rect
    ? clampPosition(rect.right + 16, rect.top + 8)
    : clampPosition(window.innerWidth / 2, window.innerHeight / 2);

  const conditionsHtml = summary.conditions.length
    ? summary.conditions.map((condition) => `
      <span class="cric-token-tooltip-condition" title="${foundry.utils.escapeHTML(condition.name)}">
        <img src="${condition.img}" alt="${foundry.utils.escapeHTML(condition.name)}" />
        <span>${foundry.utils.escapeHTML(condition.name)}</span>
      </span>`).join('')
    : '<span class="cric-token-tooltip-muted">No tracked conditions</span>';

  el.innerHTML = `
    <div class="cric-token-tooltip-header">
      <div>
        <div class="cric-token-tooltip-title">${foundry.utils.escapeHTML(actor.name)}</div>
        <div class="cric-token-tooltip-subtitle">${foundry.utils.escapeHTML(summary.species)} · ${foundry.utils.escapeHTML(summary.society)} · ${foundry.utils.escapeHTML(summary.occupation)}</div>
      </div>
      ${summary.faction ? `<div class="cric-token-tooltip-faction">${foundry.utils.escapeHTML(summary.faction)}</div>` : ''}
    </div>
    <div class="cric-token-tooltip-grid">
      <div><label>Mind</label><strong>${Number(summary.attrs.mind || 0)}</strong></div>
      <div><label>Precision</label><strong>${Number(summary.attrs.precision || 0)}</strong></div>
      <div><label>Tact</label><strong>${Number(summary.attrs.tact || 0)}</strong></div>
      <div><label>Power</label><strong>${Number(summary.attrs.power || 0)}</strong></div>
      <div><label>Resistance</label><strong>${Number(summary.attrs.resistance || 0)}</strong></div>
      <div><label>Armor</label><strong>${summary.armor}</strong></div>
      <div><label>Torso</label><strong>${summary.torso}</strong></div>
      <div><label>Head</label><strong>${summary.head}</strong></div>
      <div><label>Dynamic Power</label><strong>${summary.dynamicPower}</strong></div>
      <div><label>Corruption</label><strong>${summary.corruption}</strong></div>
      <div><label>Speed</label><strong>${summary.movement.effective}</strong></div>
      <div><label>Dodge</label><strong>${summary.movement.dodge}</strong></div>
      <div><label>Penalty</label><strong>${summary.movement.penalty}</strong></div>
    </div>
    ${summary.movement.overburdened ? '<div class="cric-token-tooltip-section"><span class="cric-overburdened-badge">Overburdened movement penalty active</span></div>' : ''}
    <div class="cric-token-tooltip-section">
      <label>Status Effects</label>
      <div class="cric-token-tooltip-conditions">${conditionsHtml}</div>
    </div>`;

  el.style.left = `${pos.left}px`;
  el.style.top = `${pos.top}px`;
  el.classList.add('visible');
}

export function registerCrichtonisTokenTooltipHooks() {
  Hooks.on('hoverToken', (token, hovered) => {
    if (hovered) showCrichtonisTokenTooltip(token);
    else hideCrichtonisTokenTooltip();
  });

  Hooks.on('canvasPan', () => hideCrichtonisTokenTooltip());
  Hooks.on('deleteToken', () => hideCrichtonisTokenTooltip());
  Hooks.on('controlToken', () => hideCrichtonisTokenTooltip());
  Hooks.on('sightRefresh', () => hideCrichtonisTokenTooltip());
}
