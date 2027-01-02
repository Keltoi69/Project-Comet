import { CrichtonisContestedActionService } from '../services/contested-action-service.mjs';
import { CrichtonisSurvivalService } from '../services/survival-service.mjs';
import { CrichtonisCombatService } from '../services/combat-service.mjs';

function resolveSpeakerActor() {
  const speaker = ChatMessage.getSpeaker();
  const actor = speaker?.actor ? game.actors?.get?.(speaker.actor) : null;
  if (actor) return actor;
  const token = canvas?.tokens?.controlled?.[0];
  return token?.actor ?? null;
}

function whisperInfo(content) {
  ChatMessage.create({
    content,
    whisper: ChatMessage.getWhisperRecipients('GM').map(u => u.id)
  });
}

function helpHtml() {
  return `
  <h3>Crichtonis Commands</h3>
  <p><code>/cric-help</code> Show this help.</p>
  <p><code>/cric-consume-ration</code> Consume one ration on the speaker actor.</p>
  <p><code>/cric-consume-water</code> Consume one water item on the speaker actor.</p>
  <p><code>/cric-advance-day</code> Advance the survival clocks by one day for the speaker actor.</p>
  <p><code>/cric-survival</code> Open the WasteMaster daily survival/rest upkeep dialog.</p>
  <p><code>/cric-contest</code> Open the WasteMaster contested action dialog.</p>
  <p><code>/cric-initiative</code> Roll Crichtonis initiative for selected tokens.</p>
  <p><code>/cric-finalize</code> Finalize character creation.</p>
  <p><code>/cric-reopen</code> Reopen character creation.</p>
  <p><code>/cric-flip &lt;attribute&gt; [difficulty] [skillRank]</code> Make a coin-flip check for the active actor.</p>`;
}

async function executeCommand(message) {
  const parts = String(message || '').trim().split(/\s+/);
  const [command, ...args] = parts;
  const actor = resolveSpeakerActor();
  switch (command) {
    case '/cric-help':
      whisperInfo(helpHtml());
      return true;
    case '/cric-consume-ration':
      if (!actor?.consumeRation) return ui.notifications.warn('No active Crichtonis actor is available.');
      await actor.consumeRation();
      return true;
    case '/cric-consume-water':
      if (!actor?.consumeWater) return ui.notifications.warn('No active Crichtonis actor is available.');
      await actor.consumeWater();
      return true;
    case '/cric-advance-day':
      if (!actor?.advanceDay) return ui.notifications.warn('No active Crichtonis actor is available.');
      await actor.advanceDay();
      return true;
    case '/cric-survival':
      if (!game.user?.isGM) return ui.notifications.warn('Only a WasteMaster / GM can open the daily survival dialog.');
      await CrichtonisSurvivalService.openDailyUpkeepDialog();
      return true;
    case '/cric-contest':
      if (!game.user?.isGM) return ui.notifications.warn('Only a WasteMaster / GM can open the contested action dialog.');
      await CrichtonisContestedActionService.openDialog();
      return true;
    case '/cric-initiative':
      if (!game.user?.isGM) return ui.notifications.warn('Only a WasteMaster / GM can roll initiative from this command.');
      await CrichtonisCombatService.rollInitiativeForSelected();
      return true;
    case '/cric-finalize':
      if (!actor?.finalizeCreation) return ui.notifications.warn('No active Crichtonis actor is available.');
      await actor.finalizeCreation();
      return true;
    case '/cric-reopen':
      if (!actor?.reopenCreation) return ui.notifications.warn('No active Crichtonis actor is available.');
      await actor.reopenCreation();
      return true;
    case '/cric-flip': {
      if (!actor?.rollAttribute) return ui.notifications.warn('No active Crichtonis actor is available.');
      const attribute = String(args[0] || '').toLowerCase();
      const valid = ['mind', 'precision', 'tact', 'power', 'resistance'];
      if (!valid.includes(attribute)) return ui.notifications.warn('Usage: /cric-flip <mind|precision|tact|power|resistance> [difficulty] [skillRank]');
      const difficulty = Number(args[1] || 2);
      const skillRank = Number(args[2] || 0);
      await actor.rollAttribute(attribute, { difficulty, skillRank, label: `Coin Flip: ${attribute}` });
      return true;
    }
    default:
      return false;
  }
}

export function registerCrichtonisChatCommands() {
  Hooks.on('chatMessage', (_log, message) => {
    const text = String(message || '').trim();
    if (!text.startsWith('/cric-')) return true;
    executeCommand(text);
    return false;
  });
}
