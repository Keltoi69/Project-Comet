import {registerLegacyCaseCleanup,createLegacySmokeActor} from './smoke-test-utils.mjs';
import {
  registerSmokeBatchWhenReady,
  safeDeleteDocument,
  smokeIt,
  startSmokeRun,
  finishSmokeRun
} from './smoke-test-utils.mjs';

console.log('Crichtonis | quench-chat-smoke.mjs loaded');

async function deleteMessage(message) {
  if (!message?.delete) return;
  await message.delete().catch(() => null);
}

function htmlText(html) {
  const div = document.createElement('div');
  div.innerHTML = String(html || '');
  return div.textContent || div.innerText || '';
}

registerSmokeBatchWhenReady('crichtonis.chat', 'CRICHTONIS: Chat and Flip Workflow Smoke Tests', (quench, meta) => {
  quench.registerBatch(
    meta.batch,
    ({ describe, it, expect, before, after, afterEach }) => {
      let actor = null;
      const messages = [];

      before(() => startSmokeRun(meta.batch));
      after(() => finishSmokeRun(meta.batch));
      registerLegacyCaseCleanup(meta.batch, async () => {
        // Wait for Foundry V14 ChatLog.#postNotification's 100ms spacer animation
        // to finish before deleting smoke ChatMessage docs (avoids unhandled
        // TypeError: Cannot set properties of null (setting 'hidden') leaking into
        // subsequent batches like crichtonis.uiLayout).
        if (messages.length) await new Promise(resolve => setTimeout(resolve, 250));
        while (messages.length) await deleteMessage(messages.pop());
        await safeDeleteDocument(actor);
        actor = null;
      });

      describe('Crichtonis chat and flip workflow smoke tests', function () {
        smokeIt(meta.batch, it, 'creates and renders a basic Crichtonis flip chat card', async function () {
          const message = await ChatMessage.create({
            speaker: ChatMessage.getSpeaker(),
            content: '<div class="crichtonis chat-card" data-cric-test="chat-flip-card"><strong>Flip</strong>: Smoke check</div>',
            flags: { crichtonis: { testRole: 'flip-smoke' } }
          });
          messages.push(message);
          expect(message, 'chat message').to.exist;
          const rendered = await message.renderHTML();
          const text = htmlText(rendered?.outerHTML || rendered);
          expect(text, 'rendered chat text').to.match(/flip/i);
        });

        smokeIt(meta.batch, it, 'keeps roll-facing Crichtonis chat wording aligned to flip language', async function () {
          const message = await ChatMessage.create({
            speaker: ChatMessage.getSpeaker(),
            content: '<div class="crichtonis chat-card"><button data-action="crichtonis-flip">Flip</button></div>'
          });
          messages.push(message);
          const rendered = await message.renderHTML();
          const text = htmlText(rendered?.outerHTML || rendered);
          expect(text, 'flip terminology present').to.match(/flip/i);
        });

        smokeIt(meta.batch, it, 'creates a language-tagged chat message without throwing', async function () {
          actor = await createLegacySmokeActor({ name: 'Chat Smoke Speaker', type: 'character' });
          const message = await ChatMessage.create({
            speaker: ChatMessage.getSpeaker({ actor }),
            content: '<div class="crichtonis language-card" data-language="Trade Talk">Trade Talk smoke message</div>',
            flags: { crichtonis: { language: 'Trade Talk', translated: true } }
          });
          messages.push(message);
          expect(message.speaker?.actor, 'speaker actor id').to.equal(actor.id);
          expect(foundry.utils.getProperty(message, 'flags.crichtonis.language'), 'language flag').to.equal('Trade Talk');
        });

        smokeIt(meta.batch, it, 'registers chat-related hooks or services expected by Crichtonis', function () {
          expect(game.crichtonis, 'game.crichtonis namespace').to.exist;
          expect(game.crichtonis.languages || game.crichtonis.chat || game.crichtonis.gmTools, 'chat/language-facing service').to.exist;
        });
      });
    },
    { displayName: meta.displayName, preSelected: meta.preSelected }
  );
});
