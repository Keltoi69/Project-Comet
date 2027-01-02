import {dayEventId,currentDate} from './comet-calendar-service.mjs';
import {activeWM} from './comet-integrity.mjs';
import {actorKey,resolveActor} from './comet-token-instances.mjs';
import { showCricDialog } from '../utils/dialog-v14.mjs';
import { safeSetting } from './rule-settings.mjs';

function rootElement(html) {
  return html?.querySelector ? html : (html?.[0] ?? html);
}

function candidateActors() {
  const selected = new Set((canvas?.tokens?.controlled ?? []).map(t => actorKey(t.actor)).filter(Boolean));
  const byId = new Map();
  for (const token of canvas?.tokens?.placeables ?? []) if (token.actor) byId.set(actorKey(token.actor), token.actor);
  for (const actor of game.actors ?? []) if (['character', 'npc'].includes(actor.type)&&!actor.getFlag?.('crichtonis','cometContainerBacking')&&!actor.getFlag?.('crichtonis','cometPartyBacking')) byId.set(actorKey(actor), actor);
  return Array.from(byId.values()).sort((a, b) => a.name.localeCompare(b.name)).map(actor => ({ actor, checked: selected.has(actorKey(actor)) || (selected.size === 0 && actor.type === 'character') }));
}

export class CrichtonisSurvivalService {
  static async openDailyUpkeepDialog() {
    if(!activeWM())return ui.notifications.warn("Active WasteMaster only.");
    const eventId=dayEventId(), date=currentDate();
    const actors = candidateActors();
    const actorRows = actors.map(({ actor, checked }) => `<label class="cric-check-row"><input type="checkbox" name="actors" value="${foundry.utils.escapeHTML(actorKey(actor))}" ${checked ? 'checked' : ''}/> ${foundry.utils.escapeHTML(actor.name)} <small>${actor.type}</small></label>`).join('') || '<p>No actors found.</p>';
    const autoConsume = safeSetting('survivalAutoConsume', true) ? 'checked' : '';
    const content = `<form class="crichtonis-dialog cric-survival-dialog">
      <p>Apply upkeep for ${foundry.utils.escapeHTML(date.label)}. This does not advance world time. To move time, use Merchant calendar and rest.</p>
      <p>Daily survival uses the core flip rules: starvation flips 1 coin per day since last ration; dehydration flips 2 coins per day since last water. Each failed flip deals 1 torso damage.</p>
      <label><input type="checkbox" name="consume" ${autoConsume}/> Auto-consume one ration and one water when available</label>
      <label><input type="checkbox" name="skipDamage" /> WM override: advance counters/clocks but do not apply starvation/dehydration damage</label>
      <div class="cric-contested-list">${actorRows}</div>
    </form>`;
    const result = await new Promise(resolve => showCricDialog({
      title: 'Crichtonis Daily Survival / Rest Upkeep',
      content,
      buttons: {
        apply: { label: 'Apply current day upkeep', callback: html => {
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
    const actorsToAdvance = (await Promise.all(result.actorIds.map(id => resolveActor(id)))).filter(Boolean);
    if (!actorsToAdvance.length) return ui.notifications.warn('No actors selected for daily survival upkeep.');
    for (const actor of actorsToAdvance) await actor.advanceDay?.({ consume: result.consume, skipDamage: result.skipDamage, postChat: true, eventId });
    return actorsToAdvance;
  }
}
