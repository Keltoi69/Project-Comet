import {confirmedSkillRank} from '../data/comet-skill-examples.mjs';
import {actorKey,resolveActor} from './comet-token-instances.mjs';
import { showCricDialog } from '../utils/dialog-v14.mjs';
import { safeSetting } from './rule-settings.mjs';

const ATTRIBUTES = ['mind', 'precision', 'tact', 'power', 'resistance'];

function rootElement(html) {
  return html?.querySelector ? html : (html?.[0] ?? html);
}

async function actorById(id) {return canvas?.tokens?.placeables?.find(t=>actorKey(t.actor)===id)?.actor??game.actors?.get(id)??await resolveActor(id);}

function skillRank(actor, skillName = '') {
  const key = String(skillName || '').trim().toLowerCase();
  if (!key) return 0;
  const skill = (actor.system?.skills ?? []).find(s => String(s.name || '').trim().toLowerCase() === key);
  return confirmedSkillRank(skill);
}

function participantOptions() {
  const selected = new Set((canvas?.tokens?.controlled ?? []).map(t => actorKey(t.actor)).filter(Boolean));
  const byId = new Map();
  for (const token of canvas?.tokens?.placeables ?? []) if (token.actor) byId.set(actorKey(token.actor), token.actor);
  for (const actor of game.actors ?? []) byId.set(actorKey(actor), actor);
  return Array.from(byId.values()).filter(Boolean).sort((a, b) => a.name.localeCompare(b.name)).map(actor => ({ actor, checked: selected.has(actorKey(actor)) }));
}

function resolveTie(winners, rolls, initiatorId, attribute) {
  const rule = safeSetting('contestedTieRule', 'defender');
  if (winners.length <= 1) return winners[0] ?? null;
  if (rule === 'initiator') return winners.find(r => actorKey(r.actor) === initiatorId) ?? winners[0];
  if (rule === 'higherAttribute') {
    const high = Math.max(...winners.map(r => Number(r.actor.system?.attributes?.[attribute] || 0)));
    const attrWinners = winners.filter(r => Number(r.actor.system?.attributes?.[attribute] || 0) === high);
    return attrWinners.length === 1 ? attrWinners[0] : null;
  }
  if (rule === 'wm') return null;
  return winners.find(r => actorKey(r.actor) !== initiatorId) ?? null;
}

export class CrichtonisContestedActionService {
  static async openDialog() {
    if (!game.user?.isGM) ui.notifications.info('A WasteMaster can use the toolbar contested-action launcher; owners can still roll normal checks from sheets.');
    const actors = participantOptions();
    const actorRows = actors.map(({ actor, checked }) => `<label class="cric-check-row"><input type="checkbox" name="participants" value="${foundry.utils.escapeHTML(actorKey(actor))}" ${checked ? 'checked' : ''}/> ${foundry.utils.escapeHTML(actor.name)} <small>${actor.type}</small></label>`).join('') || '<p>No actors found.</p>';
    const attrOptions = ATTRIBUTES.map(a => `<option value="${a}">${a}</option>`).join('');
    const content = `<form class="crichtonis-dialog cric-contested-dialog">
      <p>Select two or more actors. The first checked actor is treated as the initiator; all others oppose that action.</p>
      <div class="cric-grid cric-grid-2">
        <label>Initiator / shared attribute<select name="attribute">${attrOptions}</select></label>
        <label>Difficulty for each check<input type="number" name="difficulty" value="1" min="0" /></label>
        <label>Skill name, if any<input type="text" name="skill" placeholder="Stealth, Deception, Grappling..." /></label>
        <label>Context / stakes<input type="text" name="context" placeholder="Sneak past overseer, resist grapple..." /></label>
      </div>
      <div class="cric-contested-list">${actorRows}</div>
      <p class="hint">Core reference: contested checks compare success totals; the overseer example succeeds only if the opposing check exceeds the acting character's noted successes.</p>
    </form>`;
    const result = await new Promise(resolve => showCricDialog({
      title: 'Crichtonis Contested Action',
      content,
      buttons: {
        roll: { label: 'Resolve Contest', callback: html => {
          const form = rootElement(html)?.querySelector('form');
          const participants = Array.from(form?.querySelectorAll('input[name="participants"]:checked') ?? []).map(el => el.value);
          resolve({ participants, attribute: form?.attribute?.value || 'mind', difficulty: Number(form?.difficulty?.value || 1), skill: form?.skill?.value || '', context: form?.context?.value || '' });
        } },
        cancel: { label: 'Cancel', callback: () => resolve(null) }
      },
      default: 'roll',
      close: () => resolve(null)
    }));
    if (!result) return null;
    return this.resolve(result);
  }

  static async resolve({ participants = [], attribute = 'mind', difficulty = 1, skill = '', context = '' } = {}) {
    const ids = participants.filter(Boolean);
    if (ids.length < 2) return ui.notifications.warn('Select at least two actors for a contested action.');
    const initiatorId = ids[0];
    const rolls = [];
    for (const id of ids) {
      const actor = await actorById(id);
      if (!actor?.flipCheck) continue;
      const rank = skillRank(actor, skill);
      const roll = actor.flipCheck(attribute, difficulty, rank, { forceFlip: true, context: { type: 'contested', forceFlip: true, skill, tags: [skill, attribute].filter(Boolean) } });
      rolls.push({ actor, rank, roll });
    }
    if (rolls.length < 2) return ui.notifications.warn('Could not resolve at least two contest participants.');
    const high = Math.max(...rolls.map(r => r.roll.successes));
    const winners = rolls.filter(r => r.roll.successes === high);
    const winner = resolveTie(winners, rolls, initiatorId, attribute);
    const tieText = winners.length > 1 ? (winner ? `Tie resolved by setting: ${foundry.utils.escapeHTML(winner.actor.name)}.` : 'Tie unresolved: WasteMaster/table decides.') : '';
    const rows = rolls.map((r, index) => `<tr><td>${index === 0 ? 'Initiator' : 'Opposition'}</td><td>${foundry.utils.escapeHTML(r.actor.name)}</td><td>${r.rank}</td><td>${r.roll.successes}</td><td>${r.roll.target}</td><td>${r.roll.pass ? 'Pass' : 'Fail'}</td></tr>`).join('');
    const content = `<div class="cric-chat-card"><h3>Contested Action${context ? `: ${foundry.utils.escapeHTML(context)}` : ''}</h3><p><strong>Trait:</strong> ${foundry.utils.escapeHTML(attribute)}${skill ? ` + ${foundry.utils.escapeHTML(skill)}` : ''} | <strong>Difficulty:</strong> ${difficulty}</p><table><thead><tr><th>Side</th><th>Actor</th><th>Skill</th><th>Successes</th><th>Needed</th><th>Check</th></tr></thead><tbody>${rows}</tbody></table><p><strong>Winner:</strong> ${winner ? foundry.utils.escapeHTML(winner.actor.name) : 'WasteMaster/table decision'}</p>${tieText ? `<p>${tieText}</p>` : ''}<p class="hint">Contested Actions, p. 168: compare success totals; the opposition must exceed the acting character's relevant successes to stop the action in the example.</p></div>`;
    return ChatMessage.create({ content, speaker: ChatMessage.getSpeaker({ actor: actorById(initiatorId) }), flags: { crichtonis: { contestedAction: true } } });
  }
}
