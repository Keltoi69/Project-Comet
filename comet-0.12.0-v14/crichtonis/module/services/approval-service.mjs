import { CricDialogV2 } from '../utils/dialog-v14.mjs';
const MODULE_ID = 'crichtonis';

export function canUseCrichtonisApprovalWorkflow(user = game.user) {
  const roles = globalThis.CONST?.USER_ROLES ?? {};
  const assistantRole = Number(roles.ASSISTANT ?? roles.ASSISTANT_GAMEMASTER ?? 3);
  return !!user && (user.isGM || Number(user.role ?? 0) >= assistantRole);
}

function safeHtml(value = '') { return foundry.utils.escapeHTML(String(value ?? '')); }
function clone(value) { return foundry.utils.deepClone(value ?? null); }
function requestList(actor) {
  const list = actor?.getFlag?.(MODULE_ID, 'persistentApprovalRequests');
  return Array.isArray(list) ? clone(list) : [];
}
function approverIds() {
  return game.users?.filter?.(u => canUseCrichtonisApprovalWorkflow(u)).map(u => u.id) ?? [];
}

async function openApprovalPopup(request = {}) {
  if (!canUseCrichtonisApprovalWorkflow(game.user)) return null;
  const content = `<div class="cric-dialog"><h3>${safeHtml(request.label || request.type || 'Crichtonis Approval')}</h3><p><strong>${safeHtml(request.actorName || 'Crichtonis actor')}</strong></p><p>${safeHtml(request.reason || request.note || 'Review the pending Crichtonis request.')}</p><p class="hint">Central approval state: pending -> approved/rejected -> applied.</p></div>`;
  ui.notifications?.warn?.(`${request.actorName || 'Crichtonis actor'} requests Crichtonis approval: ${request.label || request.type || 'approval request'}.`);
  if (foundry?.applications?.api?.DialogV2?.wait) {
    const action = await CricDialogV2.wait({ window: { title: 'Crichtonis Approval Request' }, content, buttons: [{ action: 'open', label: 'Open Actor', default: true }, { action: 'dismiss', label: 'Dismiss' }], modal: false, rejectClose: false }).catch(() => null);
    if (action === 'open' && request.actorUuid) {
      const actor = await fromUuid(request.actorUuid).catch(() => null);
      actor?.sheet?.render?.(true);
    }
  }
  return request;
}

export class CrichtonisApprovalService {
  static _registered = false;

  static register() {
    if (this._registered) return;
    this._registered = true;
    Hooks.on('createChatMessage', async message => {
      if(!canUseCrichtonisApprovalWorkflow(game.user))return;
      const recipients=Array.from(message.whisper??[]);
      if(recipients.length&&!recipients.includes(game.user.id))return;
      const author=message.author;
      if(!author)return;
      const request = message.getFlag?.(MODULE_ID, 'approvalRequest') || message.getFlag?.(MODULE_ID, 'optionalApprovalRequest');
      if (request && !message.getFlag?.(MODULE_ID,'optionalApprovalRequest')) await this.receiveRequest(request);
      const settingsRequest = message.getFlag?.(MODULE_ID, 'assistantSettingsRequest');
      if (settingsRequest && canUseCrichtonisApprovalWorkflow(author)) await this.receiveAssistantSettingsRequest({...settingsRequest,requestedBy:author.id,requestedByName:author.name});
    });
  }

  static async receiveRequest(request = {}) {
    if (!request || !canUseCrichtonisApprovalWorkflow(game.user)) return null;
    const whisper = Array.isArray(request.whisper) ? request.whisper : [];
    if (whisper.length && !whisper.includes(game.user.id)) return null;
    return openApprovalPopup(request);
  }

  static async post(actor, payload = {}, { whisper = true, createChat = true } = {}) {
    if (!actor?.setFlag) return null;
    const existing = requestList(actor);
    const duplicate = existing.find(r => r.type === payload.type && payload.threshold !== undefined && Number(r.threshold || 0) === Number(payload.threshold || 0) && String(r.status || 'pending') === 'pending');
    if (duplicate) return duplicate;
    const request = {
      id: payload.id || foundry.utils.randomID?.() || `${Date.now()}-${Math.random()}`,
      actorUuid: actor.uuid,
      actorName: actor.name,
      status: 'pending',
      createdAt: new Date().toISOString(),
      ...clone(payload)
    };
    existing.push(request);
    await actor.setFlag(MODULE_ID, 'persistentApprovalRequests', existing);
    if (createChat) {
      const recipients = whisper ? approverIds() : [];
      const content = `<div class="cric-chat-card"><h3>Crichtonis Approval Request</h3><p><strong>${safeHtml(actor.name)}</strong> requests approval: ${safeHtml(request.label || request.type || 'Crichtonis request')}.</p><p>${safeHtml(request.reason || '')}</p><p class="hint">Central approval state: pending -> approved/rejected -> applied.</p></div>`;
      await ChatMessage.create({ whisper: recipients, content, flags: { [MODULE_ID]: { approvalRequest: { ...request, whisper: recipients } } } });
    }
    return request;
  }

  static async update(actor, requestId, status, extra = {}) {
    if (!actor?.setFlag || !requestId) return null;
    const requests = requestList(actor);
    const idx = requests.findIndex(r => r.id === requestId);
    if (idx < 0) return null;
    requests[idx] = { ...requests[idx], ...clone(extra), status, updatedAt: new Date().toISOString(), updatedBy: game.user?.id || '' };
    await actor.setFlag(MODULE_ID, 'persistentApprovalRequests', requests);
    return requests[idx];
  }

  static async resolveForItem(actor, item, status = 'approved') {
    if (!actor?.setFlag || !item) return null;
    const requests = requestList(actor);
    let changed = false;
    for (const request of requests) {
      const related = [request.itemId, request.itemUuid, request.uuid, request.pendingItemId].filter(Boolean);
      if (related.includes(item.id) || related.includes(item.uuid) || request.label === item.name) {
        request.status = status;
        request.updatedAt = new Date().toISOString();
        request.updatedBy = game.user?.id || '';
        changed = true;
      }
    }
    if (changed) await actor.setFlag(MODULE_ID, 'persistentApprovalRequests', requests);
    return changed;
  }

  static async submitWorldSettingsRequest(kind, payload = {}, { label = 'Crichtonis Settings Change' } = {}) {
    if (game.user?.isGM) return { applied: true, payload };
    if (!canUseCrichtonisApprovalWorkflow(game.user)) {
      ui.notifications?.warn?.('Only a GM/Assistant GM can submit Crichtonis world-setting changes.');
      return null;
    }
    const request = { id: foundry.utils.randomID?.() || `${Date.now()}`, kind, label, payload: clone(payload), requestedBy: game.user?.id || '', requestedByName: game.user?.name || '', createdAt: new Date().toISOString() };
    const recipients = approverIds();
    await ChatMessage.create({ whisper: recipients, content: `<div class="cric-chat-card"><h3>${safeHtml(label)}</h3><p>${safeHtml(game.user?.name || 'Assistant GM')} submitted a world settings change for GM application.</p><pre>${safeHtml(JSON.stringify(payload, null, 2))}</pre></div>`, flags: { [MODULE_ID]: { assistantSettingsRequest: { ...request, whisper: recipients } } } });
    ui.notifications?.info?.('Crichtonis settings change submitted to active GMs.');
    return { submitted: true, request };
  }

  static async receiveAssistantSettingsRequest(request = {}) {
    if (!game.user?.isGM) return null;
    const whisper = Array.isArray(request.whisper) ? request.whisper : [];
    if (whisper.length && !whisper.includes(game.user.id)) return null;
    ui.notifications?.warn?.(`${request.requestedByName || 'Assistant GM'} submitted ${request.label || 'a Crichtonis settings change'}. Apply manually from the related settings menu if appropriate.`);
    return request;
  }

  static async openQueue(actor = null) {
    const requests = actor ? requestList(actor) : [];
    const rows = requests.map(r => `<tr><td>${safeHtml(r.label || r.type)}</td><td>${safeHtml(r.status)}</td><td>${safeHtml(r.reason || '')}</td></tr>`).join('') || '<tr><td colspan="3">No persistent approval requests on this actor.</td></tr>';
    return CricDialogV2?.wait?.({ window: { title: 'Crichtonis Approval Queue' }, content: `<div class="cric-dialog"><table><thead><tr><th>Request</th><th>Status</th><th>Reason</th></tr></thead><tbody>${rows}</tbody></table></div>`, buttons: [{ action: 'close', label: 'Close', default: true }], rejectClose: false });
  }
}
