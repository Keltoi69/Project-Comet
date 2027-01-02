import {escapeMarkup,safeMediaPath} from '../utils/comet-safe-markup.mjs';
import {serialFor} from '../services/comet-integrity.mjs';
import { CricDialogV2 } from '../utils/dialog-v14.mjs';
const APPEARANCE_FLAG = 'appearance';

function getAppearanceData(doc) {
  const raw = foundry.utils.deepClone(doc.getFlag('crichtonis', APPEARANCE_FLAG) ?? {});
  raw.identities ??= [];
  raw.statusArt ??= {};
  raw.backgroundImage ??= '';
  raw.activeIdentityId ??= '';
  return raw;
}

async function setAppearanceData(doc, data) {
  return doc.setFlag('crichtonis', APPEARANCE_FLAG, data);
}

function currentActiveStatusId(actor) {
  const ids = actor.getTrackedStatuses?.().map(s => s.id) ?? [];
  return ids.find(id => !!getAppearanceData(actor).statusArt?.[id]) ?? '';
}

function resolveTokenImage(actor) {
  const appearance = getAppearanceData(actor);
  const activeStatus = currentActiveStatusId(actor);
  if (activeStatus && safeMediaPath(appearance.statusArt?.[activeStatus])) return safeMediaPath(appearance.statusArt[activeStatus]);
  const identity = appearance.identities.find(i => i.id === appearance.activeIdentityId);
  if (safeMediaPath(identity?.img)) return safeMediaPath(identity.img);
  return safeMediaPath(appearance.baseTokenImage)||safeMediaPath(actor.img)||'icons/svg/mystery-man.svg';
}

function resolveTokenName(actor) {
  const appearance = getAppearanceData(actor);
  const identity = appearance.identities.find(i => i.id === appearance.activeIdentityId);
  return identity?.tokenName || actor.name;
}

async function applyTokenImageState(actor, tokens = actor.getActiveTokens?.() ?? []) {
  const img = resolveTokenImage(actor);
  const name = resolveTokenName(actor);
  const documents=new Map(tokens.map(t=>{const d=t.document??t;return [d.uuid,d];}));
  if(actor.isToken&&actor.token)documents.set(actor.token.uuid,actor.token);
  for (const token of documents.values()) {
    if(!game.user?.isGM&&!token.isOwner)continue;
    const update = {};
    if ((token.texture?.src ?? '') !== img) update['texture.src'] = img;
    if ((token.name ?? '') !== name) update['name'] = name;
    if (Object.keys(update).length) await token.update(update);
  }
  // Synthetic actors must never update the shared prototype.
  if(actor.isToken)return;
  const proto = actor.prototypeToken ?? {};
  const protoUpdate = {};
  if ((proto.texture?.src ?? '') !== img) protoUpdate['prototypeToken.texture.src'] = img;
  if ((proto.name ?? '') !== name) protoUpdate['prototypeToken.name'] = name;
  if (Object.keys(protoUpdate).length) await actor.update(protoUpdate);
}

export async function captureControlledTokenAsIdentity(actor, identityName = '') {
  const token = canvas.tokens?.controlled?.find(t => t.actor?.id === actor.id) ?? actor.getActiveTokens?.()[0];
  if (!token) return ui.notifications.warn('Select or control a token for this actor first.');
  const appearance = getAppearanceData(actor);
  const id = foundry.utils.randomID();
  appearance.identities.push({
    id,
    name: identityName || token.name || actor.name,
    tokenName: token.name || actor.name,
    img: token.texture?.src || actor.img,
    disposition: token.document?.disposition ?? 0,
    scaleX: token.document?.texture?.scaleX ?? 1,
    scaleY: token.document?.texture?.scaleY ?? 1,
    tint: token.document?.texture?.tint ?? ''
  });
  await setAppearanceData(actor, appearance);
  return id;
}

export async function applyIdentity(actor, identityId) {
  const appearance = getAppearanceData(actor);
  appearance.activeIdentityId = identityId || '';
  await setAppearanceData(actor, appearance);
  await applyTokenImageState(actor);
}

export async function deleteIdentity(actor, identityId) {
  const appearance = getAppearanceData(actor);
  appearance.identities = appearance.identities.filter(i => i.id !== identityId);
  if (appearance.activeIdentityId === identityId) appearance.activeIdentityId = '';
  await setAppearanceData(actor, appearance);
  await applyTokenImageState(actor);
}

export async function saveStatusArtMappings(actor, mappings = {}) {
  const appearance = getAppearanceData(actor);
  appearance.statusArt = Object.fromEntries(Object.entries(mappings).filter(([, v]) => typeof v === 'string' && v.trim()));
  await setAppearanceData(actor, appearance);
  await applyTokenImageState(actor);
}

export async function saveBackgroundImage(doc, path = '') {
  const appearance = getAppearanceData(doc);
  appearance.backgroundImage = path || '';
  await setAppearanceData(doc, appearance);
}

export function getDocumentBackgroundImage(doc) {
  return getAppearanceData(doc).backgroundImage || '';
}

export function getActorAppearanceContext(actor) {
  const appearance = getAppearanceData(actor);
  return {
    identities: appearance.identities,
    activeIdentityId: appearance.activeIdentityId,
    statusArt: appearance.statusArt,
    backgroundImage: appearance.backgroundImage,
    resolvedTokenImage: resolveTokenImage(actor)
  };
}

export function shouldRefreshAppearance(actor,userId,user,designatedGM){
  if(!actor?.system||!user||!(actor.isOwner||user.isGM))return false;
  // If a designated WM exists, it is the only writer for replicated effect hooks.
  return designatedGM?user.id===designatedGM.id:userId===user.id;
}
export function registerAppearanceHooks() {
  const refresh = (effect,userId) => {
    const actor=effect.parent instanceof Actor?effect.parent:null;
    if(!shouldRefreshAppearance(actor,userId,game.user,game.users?.activeGM)||!Object.keys(getAppearanceData(actor).statusArt).length)return;
    void serialFor('appearance:'+actor.uuid,async()=>{
      if(!shouldRefreshAppearance(actor,userId,game.user,game.users?.activeGM))return;
      if(!actor.isToken&&!actor.getActiveTokens)return;
      await applyTokenImageState(actor);
    }).catch(error=>console.warn('Crichtonis | Token appearance update needs review',error));
  };
  Hooks.on('createActiveEffect',(effect,_options,userId)=>refresh(effect,userId));
  Hooks.on('deleteActiveEffect',(effect,_options,userId)=>refresh(effect,userId));
  Hooks.on('updateActiveEffect',(effect,_changes,_options,userId)=>refresh(effect,userId));

  Hooks.on('renderTokenHUD', async (hud, html, tokenDocument) => {
    const root = html?.querySelector ? html : html?.[0];
    const actor = tokenDocument?.actor;
    if (!root || !actor || !game.user?.can('TOKEN_CONFIGURE')) return;
    if (root.querySelector('.cric-identity-hud')) return;
    const col = root.querySelector('.left') ?? root;
    const wrap = document.createElement('div');
    wrap.className = 'control-icon cric-identity-hud';
    wrap.title = 'Crichtonis Identities';
    wrap.innerHTML = '<i class="fas fa-mask"></i>';
    wrap.addEventListener('click', async ev => {
      ev.preventDefault();
      const appearance = getAppearanceData(actor);
      const buttons = appearance.identities.map(identity => `
        <button type="button" class="cric-identity-choice" data-identity-id="${escapeMarkup(identity.id)}">
          <img src="${escapeMarkup(safeMediaPath(identity.img)||safeMediaPath(actor.img)||'')}" alt="${escapeMarkup(identity.name)}" />
          <span>${escapeMarkup(identity.name)}</span>
        </button>`).join('') || '<p>No saved identities yet.</p>';
      const html = `<div class="cric-identity-dialog">
        <div class="cric-identity-grid">${buttons}</div>
        <div class="cric-row-between" style="margin-top:8px;"><button type="button" data-action="capture">Capture Current Token</button><button type="button" data-action="revert">Revert</button></div>
      </div>`;
      const result = await CricDialogV2.wait({
        window: { title: `${actor.name} Identities` },
        content: html,
        buttons: [{ action: 'close', label: 'Close' }],
        render: (event, dialog) => {
          const droot = dialog.element;
          for (const btn of droot.querySelectorAll('.cric-identity-choice')) {
            btn.addEventListener('click', async e => {
              await applyIdentity(actor, e.currentTarget.dataset.identityId);
              dialog.close();
            });
          }
          droot.querySelector('[data-action="capture"]')?.addEventListener('click', async () => {
            const name = `Identity ${appearance.identities.length + 1}`;
            await captureControlledTokenAsIdentity(actor, name);
            dialog.close();
          });
          droot.querySelector('[data-action="revert"]')?.addEventListener('click', async () => {
            await applyIdentity(actor, '');
            dialog.close();
          });
        }
      });
      return result;
    });
    col.appendChild(wrap);
  });
}
