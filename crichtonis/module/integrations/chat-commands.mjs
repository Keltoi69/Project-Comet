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
  <p><code>/cric-advance-day</code> Advance the survival clocks by one day.</p>
  <p><code>/cric-finalize</code> Finalize character creation.</p>
  <p><code>/cric-reopen</code> Reopen character creation.</p>`;
}

async function executeCommand(message) {
  const [command] = String(message || '').trim().split(/\s+/);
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
    case '/cric-finalize':
      if (!actor?.finalizeCreation) return ui.notifications.warn('No active Crichtonis actor is available.');
      await actor.finalizeCreation();
      return true;
    case '/cric-reopen':
      if (!actor?.reopenCreation) return ui.notifications.warn('No active Crichtonis actor is available.');
      await actor.reopenCreation();
      return true;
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
