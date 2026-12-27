function rootElement(html) {
  return html?.querySelector ? html : (html?.[0] ?? html);
}

function normalizeActionName(name = '') {
  return String(name || '').trim();
}

export function canUseCrichtonisApprovalWorkflow(user = game.user) {
  const roles = globalThis.CONST?.USER_ROLES ?? {};
  const assistantRole = Number(roles.ASSISTANT ?? roles.ASSISTANT_GAMEMASTER ?? 3);
  return !!user && (user.isGM || Number(user.role ?? 0) >= assistantRole);
}

export class CrichtonisChatWorkflowService {
  static actions = new Map();
  static _registered = false;

  static register() {
    if (this._registered) return;
    this._registered = true;
    Hooks.on('renderChatMessageHTML', (message, html, context) => this.bindMessage(message, html, context));
    // Legacy fallback for worlds/modules still emitting the v12/v13-era hook shape.
  }

  static registerAction(action, handler, options = {}) {
    const key = normalizeActionName(action);
    if (!key || typeof handler !== 'function') return false;
    this.actions.set(key, { handler, options });
    return true;
  }

  static registerActions(entries = {}) {
    for (const [action, handler] of Object.entries(entries)) this.registerAction(action, handler);
  }

  static bindMessage(message, html, context = {}) {
    const root = rootElement(html);
    if (!root?.querySelectorAll) return;
    const selectors = [
      '[data-cric-workflow-action]',
      '[data-action]',
      '[data-cric-defense]'
    ];
    for (const button of root.querySelectorAll(selectors.join(','))) {
      const action = normalizeActionName(button.dataset.cricWorkflowAction || button.dataset.action || (button.dataset.cricDefense ? 'resolveDefense' : ''));
      if (!action || !this.actions.has(action)) continue;
      const bindKey = `cricWorkflowBound${action}`;
      if (button.dataset[bindKey] === '1') continue;
      button.dataset[bindKey] = '1';
      button.addEventListener('click', async event => {
        event.preventDefault();
        event.stopPropagation();
        await this.dispatch(action, { event, button, message, root, context });
      });
    }
  }

  static async dispatch(action, payload = {}) {
    const entry = this.actions.get(normalizeActionName(action));
    if (!entry) return ui.notifications?.warn?.(`Unknown Crichtonis workflow action: ${action}`);
    try {
      return await entry.handler(payload);
    } catch (err) {
      console.error(`Crichtonis | Chat workflow action failed: ${action}`, err);
      ui.notifications?.error?.(`Crichtonis workflow failed: ${action}. See console for details.`);
      return null;
    }
  }

  static flags(message) {
    return message?.flags?.crichtonis ?? {};
  }

  static async actorFromMessage(message) {
    const flags = this.flags(message);
    if (flags.actorUuid) return fromUuid(flags.actorUuid).catch(() => null);
    if (flags.actorId) return game.actors?.get?.(flags.actorId) ?? null;
    if (message?.speaker?.actor) return game.actors?.get?.(message.speaker.actor) ?? null;
    return null;
  }

  static async markPersistentRequest(actor, matcher = {}, status = 'approved', extra = {}) {
    if (!actor?.getFlag || !actor?.setFlag) return false;
    const requests = Array.isArray(actor.getFlag('crichtonis', 'persistentApprovalRequests'))
      ? foundry.utils.deepClone(actor.getFlag('crichtonis', 'persistentApprovalRequests'))
      : [];
    let changed = false;
    const next = requests.map(request => {
      const sameId = matcher.id && request.id === matcher.id;
      const sameType = matcher.type && request.type === matcher.type;
      const sameItem = matcher.itemUuid && request.itemUuid === matcher.itemUuid;
      const sameItemId = matcher.itemId && (request.itemId === matcher.itemId || String(request.itemUuid || '').endsWith(`.${matcher.itemId}`));
      const sameLabel = matcher.label && request.label === matcher.label;
      const matches = sameId || (sameType && (sameItem || sameItemId || sameLabel || (!matcher.itemUuid && !matcher.itemId && !matcher.label)));
      if (!matches || String(request.status || 'pending') !== 'pending') return request;
      changed = true;
      return { ...request, status, resolvedBy: game.user?.id || '', resolvedByName: game.user?.name || '', resolvedAt: new Date().toISOString(), ...extra };
    });
    if (changed) await actor.setFlag('crichtonis', 'persistentApprovalRequests', next);
    return changed;
  }
}
