import {gemCorruption} from './comet-v35-contract.mjs';
function clean(value) { return String(value ?? '').trim(); }
function numeric(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}
function list(value) {
  if (Array.isArray(value)) return value.map(v => clean(v)).filter(Boolean);
  return clean(value).split(/[,;|]+/).map(v => clean(v)).filter(Boolean);
}
function canDirectlyModifyGemSlots(user = game.user) {
  const assistantRole = Number(CONST?.USER_ROLES?.ASSISTANT ?? 3);
  return !!user?.isGM || Number(user?.role ?? 0) >= assistantRole;
}

function canHostAcceptSlot(host) {
  const sys = host?.system ?? {};
  const contexts = sys.gemHost?.contexts ?? sys.gemSlotTypes ?? sys.contexts ?? [];
  if (sys.gemHost?.socketable === true || Number(sys.gemSlots || 0) > 0) return true;
  if (Array.isArray(contexts) && contexts.length) return true;
  return ['weapon','armor','gear','tool','vehicle','mount','trinket','augmentation','synapsearm','mountModule'].includes(host?.type);
}

function chat(actor, title, body) {
  return ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="cric-chat-card"><h3>${foundry.utils.escapeHTML(title)}</h3>${body}</div>`
  });
}

export class CrichtonisGemWorkbenchService {
  static async addGemSlot(actor, hostItemId, { slotType = 'universal', source = 'Gem workbench' } = {}) {
    const host = actor?.items?.get(hostItemId);
    if (!host) return ui.notifications.warn('Choose a valid item to receive a gem slot.');
    if(host.type==='synapsearm')return ui.notifications.warn('Synapsearms use rail mounts: MK2 permits one Gem on an open rail; no ordinary extra sockets.');
    if (!canHostAcceptSlot(host)) return ui.notifications.warn(`${host.name} is not marked as a valid gem host. Use a Mechanic/Spellbrand crafting workflow or enable a gem host context first.`);
    if (!canDirectlyModifyGemSlots(game.user)) {
      await game.crichtonis?.approval?.post?.(actor, { type: 'gem-slot-addition', label: `Add ${slotType || 'universal'} gem slot to ${host.name}`, itemUuid: host.uuid, status: 'pending', reason: 'Player requested gem slot addition; Mechanic/Spellbrand workflow or WM approval required.' }, { whisper: true, createChat: true });
      await chat(actor, 'Gem Slot Request Submitted', `<p>${foundry.utils.escapeHTML(host.name)} needs WM/Assistant GM approval before a new gem slot is added.</p>`);
      return host;
    }
    const current = Math.max(0, Number(host.system?.gemSlots || 0));
    const slotTypes = Array.from(new Set([...list(host.system?.gemSlotTypes), clean(slotType || 'universal')].filter(Boolean)));
    const audit = { by: game.user?.name || 'WM', at: new Date().toISOString(), source, slotType: slotType || 'universal' };
    await host.update({
      'system.gemSlots': current + 1,
      'system.gemSlotTypes': slotTypes,
      'system.gemHost.socketable': true,
      'system.gemHost.lastSlotAudit': audit,
      'system.notes': [host.system?.notes, `${source}: added ${slotType || 'universal'} gem slot by ${audit.by}.`].filter(Boolean).join('\n')
    });
    await actor.refreshGemSockets?.(host.id);
    await chat(actor, 'Gem Slot Added', `<p><strong>${foundry.utils.escapeHTML(host.name)}</strong> now has ${current + 1} gem slot(s).</p>`);
    return host;
  }

  static async repairGem(actor, gemItemId, { amount = 1, source = 'Gem workbench' } = {}) {
    const gem = actor?.items?.get(gemItemId);
    if (!gem || gem.type !== 'gem') return ui.notifications.warn('Choose a gem to repair.');
    const hp = Math.max(0, Number(gem.system?.itemHealth || 0));
    const max = Number(gem.getFlag?.('crichtonis', 'maxItemHealth') || gem.system?.maxItemHealth || 0);
    if (!(max>0)) return ui.notifications.warn('WM must record an explicit maximum Gem HP before repair.');
    const next = Math.min(max, hp + Math.max(1, Number(amount || 1)));
    await gem.update({ 'system.itemHealth': next, 'system.notes': [gem.system?.notes, `${source}: repaired to ${next} HP.`].filter(Boolean).join('\n') });
    await chat(actor, 'Gem Repaired', `<p><strong>${foundry.utils.escapeHTML(gem.name)}</strong> repaired to ${next} HP.</p>`);
    return gem;
  }

  static tinyGemFraction(gem) {
    const size = clean(gem?.system?.gemSize || gem?.system?.size).toLowerCase();
    if (size.includes('tiny')) return 0.25;
    if (size.includes('small')) return 1;
    if (size.includes('reg') || size.includes('medium')) return 4;
    if (size.includes('big') || size.includes('large')) return 16;
    return numeric(gem?.system?.powerLevel, 1) || 1;
  }

  static async combineGems(actor, gemIds = [], { name = '' } = {}) {
    const gems = [...new Set(gemIds)].map(id => actor?.items?.get(id)).filter(g => g?.type === 'gem');
    if(gems.some(g=>g.system?.encapsulated===true||g.flags?.crichtonis?.toilerShard||actor.items.some(h=>(h.system?.embeddedGems??[]).includes(g.id))))return ui.notifications.warn('Only loose exposed Gems may be combined. Body Gems, sealed currency and mounted Gems are protected.');
    if (gems.length < 2) return ui.notifications.warn('Select at least two owned gems to combine.');
    const first = gems[0];
    const totalPower = gems.reduce((sum, gem) => sum + numeric(gem.system?.powerLevel, 0), 0);
    const totalCorruption = gems.reduce((sum, gem) => sum + gemCorruption(gem), 0);
    const combinedName = clean(name) || `Combined ${first.system?.gemType || 'Gem'} Power Source`;
    const combined = foundry.utils.deepClone(first.toObject());
    delete combined._id;
    combined.name = combinedName;
    combined.system ??= {};
    combined.system.powerLevel = totalPower;
    combined.system.corruption = totalCorruption;
    combined.system.encapsulated = false;
    combined.system.gemSize = totalPower < 1 ? 'tiny-fractional' : totalPower < 2 ? 'small' : totalPower < 3 ? 'reg' : 'big';
    combined.system.notes = [combined.system.notes, `Gem workbench: combined from ${gems.map(g => g.name).join(', ')}. Fractional/tiny value total: ${totalPower}.`].filter(Boolean).join('\n');
    combined.flags ??= {};
    combined.flags.crichtonis = { ...(combined.flags.crichtonis ?? {}), gemWorkbenchCombined: true, sourceGemNames: gems.map(g => g.name) };
    const [created] = await actor.createEmbeddedDocuments('Item', [combined]);
    await actor.deleteEmbeddedDocuments('Item', gems.map(g => g.id));
    await actor.refreshGemSockets?.();
    await chat(actor, 'Gems Combined', `<p>Created <strong>${foundry.utils.escapeHTML(created.name)}</strong> with power <strong>${totalPower}</strong> and corruption <strong>${totalCorruption}</strong>.</p>`);
    return created;
  }
}
