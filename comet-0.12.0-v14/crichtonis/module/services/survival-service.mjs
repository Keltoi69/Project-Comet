import { showCricDialog } from '../utils/dialog-v14.mjs';
import { safeSetting } from './rule-settings.mjs';

function rootElement(html) {
  return html?.querySelector ? html : (html?.[0] ?? html);
}

function candidateActors() {
  const selected = new Set((canvas?.tokens?.controlled ?? []).map(t => t.actor?.id).filter(Boolean));
  const byId = new Map();
  for (const token of canvas?.tokens?.placeables ?? []) if (token.actor) byId.set(token.actor.id, token.actor);
  for (const actor of game.actors ?? []) if (['character', 'npc'].includes(actor.type)) byId.set(actor.id, actor);
  return Array.from(byId.values()).sort((a, b) => a.name.localeCompare(b.name)).map(actor => ({ actor, checked: selected.has(actor.id) || (selected.size === 0 && actor.type === 'character') }));
}

export class CrichtonisSurvivalService {
  static async openDailyUpkeepDialog() {
    const actors = candidateActors();
    const actorRows = actors.map(({ actor, checked }) => `<label class="cric-check-row"><input type="checkbox" name="actors" value="${actor.id}" ${checked ? 'checked' : ''}/> ${foundry.utils.escapeHTML(actor.name)} <small>${actor.type}</small></label>`).join('') || '<p>No actors found.</p>';
    const autoConsume = safeSetting('survivalAutoConsume', true) ? 'checked' : '';
    const content = `<form class="crichtonis-dialog cric-survival-dialog">
      <p>Daily survival uses the core flip rules: starvation flips 1 coin per day since last ration; dehydration flips 2 coins per day since last water. Each failed flip deals 1 torso damage.</p>
      <label><input type="checkbox" name="consume" ${autoConsume}/> Auto-consume one ration and one water when available</label>
      <label><input type="checkbox" name="skipDamage" /> WM override: advance counters/clocks but do not apply starvation/dehydration damage</label>
      <div class="cric-contested-list">${actorRows}</div>
    </form>`;
    const result = await new Promise(resolve => showCricDialog({
      title: 'Crichtonis Daily Survival / Rest Upkeep',
      content,
      buttons: {
        apply: { label: 'Advance Day', callback: html => {
          const form = rootElement(html)?.querySelector('form');
          resolve({
            actorIds: Array.from(form?.querySelectorAll('input[name="actors"]:checked') ?? []).map(el => el.value),
            consume: !!form?.consume?.checked,
            skipDamage: !!form?.skipDamage?.checked
          });
        } },
        cancel: { label: 'Cancel', callback: () => resolve(null) }
      },
      default: 'apply',
      close: () => resolve(null)
    }));
    if (!result) return null;
    const actorsToAdvance = result.actorIds.map(id => game.actors.get(id)).filter(Boolean);
    if (!actorsToAdvance.length) return ui.notifications.warn('No actors selected for daily survival upkeep.');
    for (const actor of actorsToAdvance) await actor.advanceDay?.({ consume: result.consume, skipDamage: result.skipDamage, postChat: true });
    return actorsToAdvance;
  }
}
