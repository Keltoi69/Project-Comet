import { CrichtonisCombat } from './module/documents/combat.mjs';
import { CricDialogV2 } from './module/utils/dialog-v14.mjs';
import { CometCampaignService } from './module/services/comet-campaign-service.mjs';
import { CometCreatureService } from './module/services/comet-creature-service.mjs';
import { CometPsychicService } from './module/services/comet-psychic-service.mjs';
import { CometRoundService } from './module/services/comet-round-service.mjs';
import { CometCoverService } from './module/services/comet-cover-service.mjs';
import {
  CRIC_ATTACK_TYPES,
  CRIC_DAMAGE_TYPES,
  CRIC_TARGET_CLASSES,
  CRIC_TEMPLATE_SHAPES,
  CRIC_LIMB_TARGETS
} from './module/data/mechanics-taxonomy.mjs';
import { CrichtonisActor } from './module/documents/actor.mjs';
import { CrichtonisItem } from './module/documents/item.mjs';
import {
  CrichtonisCharacterData,
  CrichtonisNpcData,
  CrichtonisCompanionData,
  CrichtonisVehicleActorData,
  CrichtonisWeaponData,
  CrichtonisArmorData,
  CrichtonisGearData,
  CrichtonisAmmoData,
  CrichtonisFeatData,
  CrichtonisToilerAffinityData,
  CrichtonisPsyPowerData,
  CrichtonisMutationData,
  CrichtonisAugmentationData,
  CrichtonisMountData,
  CrichtonisVehicleData,
  CrichtonisTrinketData,
  CrichtonisConsumableData,
  CrichtonisMaterialData,
  CrichtonisToolData,
  CrichtonisContainerData,
  CrichtonisMountModuleData,
  CrichtonisKitData,
  CrichtonisLanguageData,
  CrichtonisActionData,
  CrichtonisSkillData,
  CrichtonisArmorModData,
  CrichtonisSpellbrandData,
  CrichtonisPrintPlateData,
  CrichtonisSynapsearmData,
  CrichtonisReferenceData,
  CrichtonisGemData,
  CrichtonisConditionData,
  CrichtonisServiceData,
  CrichtonisOriginData
} from './module/data/models.mjs';
import { CrichtonisActorSheet, CrichtonisNpcSheet, CrichtonisCompanionSheet, CrichtonisVehicleSheet, CrichtonisVendorSheet } from './module/sheets/actor-sheet.mjs';
import { openCrichtonisCreationWizard, getCrichtonisCreationWizard } from './module/sheets/creation-wizard.mjs';
import { CrichtonisItemSheet, CrichtonisLanguageItemSheet, CrichtonisGemItemSheet, CrichtonisControlledAssetItemSheet, CrichtonisOriginItemSheet, CrichtonisReferenceItemSheet } from './module/sheets/item-sheet.mjs';
import { CrichtonisCombatService } from './module/services/combat-service.mjs';
import { CrichtonisConditionEngine } from './module/services/condition-engine.mjs';
import { CrichtonisMovementService } from './module/services/movement-service.mjs';
import { CrichtonisGemSocketManager } from './module/services/gem-socket-manager.mjs';
import { CrichtonisAreaTemplateService } from './module/services/area-template-service.mjs';
import { CrichtonisModifierEngine } from './module/services/modifier-engine.mjs';
import { CrichtonisGemWorkbenchService } from './module/services/gem-workbench-service.mjs';
import { registerCrichtonisRuleSettings } from './module/services/rule-settings.mjs';
import { CrichtonisGmToolsService } from './module/services/gm-tools-service.mjs';
import { CrichtonisContestedActionService } from './module/services/contested-action-service.mjs';
import { CrichtonisSurvivalService } from './module/services/survival-service.mjs';
import { CrichtonisCorruptionService } from './module/services/corruption-service.mjs';
import { CrichtonisWoundService } from './module/services/wound-service.mjs';
import { CrichtonisItemEffectService } from './module/services/item-effect-service.mjs';
import { CrichtonisChatWorkflowService } from './module/services/chat-workflow-service.mjs';
import { CrichtonisApprovalService, canUseCrichtonisApprovalWorkflow } from './module/services/approval-service.mjs';
import { CrichtonisLanguageChatService } from './module/services/language-chat-service.mjs';
import { CrichtonisSettlementVendorService, CrichtonisSettlementJournalSheet } from './module/services/settlement-vendor-service.mjs';
import { CrichtonisControlledAssetService } from './module/services/controlled-asset-service.mjs';
import { CrichtonisVehicleCombatService } from './module/services/vehicle-combat-service.mjs';
import { loadCrichtonisData } from './module/utils/data-loader.mjs';
import { buildCrichtonisStatusEffects, registerCrichtonisTokenTooltipHooks } from './module/ui/token-tooltip.mjs';
import { CrichtonisTokenHUD } from './module/ui/token-hud.mjs';
import { registerCrichtonisDefaultArtHooks } from './module/ui/default-art.mjs';
import { registerCompendiumImportButton } from './module/utils/compendium-importer.mjs';
import { registerAppearanceHooks, getDocumentBackgroundImage, saveBackgroundImage } from './module/ui/appearance-manager.mjs';
import { registerThemeSettings, applyThemeSettings, registerThemeAdapters } from './module/ui/theme-manager.mjs';
import { registerDiceSoNiceSettings, registerDiceSoNiceAdapters } from './module/dice/dice-so-nice-compat.mjs';
import { registerIconSettings, getUiIconClass, hasUiIcon } from './module/ui/icon-manager.mjs';
import { registerCrichtonisChatCommands } from './module/integrations/chat-commands.mjs';
import { registerCrichtonisUiExtenderCompatibility } from './module/integrations/ui-extender-compat.mjs';
import { runCrichtonisMigration0101, registerCrichtonisLegacyMigrationSetting } from './module/migrations/v0101.mjs';
import { validateCrichtonisCraftingPlan } from './module/services/crafting-workflow-validator.mjs';
import { registerCrichtonisAccessibilityLabels } from './module/ui/accessibility-labels.mjs';
import './module/tests/quench-index.mjs';

const LegacyActorSheet = foundry.appv1?.sheets?.ActorSheet;
const LegacyItemSheet = foundry.appv1?.sheets?.ItemSheet;
const { DocumentSheetConfig } = foundry.applications.apps;


function canRespondToCrichtonisApprovalRequest(user = game.user) {
  const assistantRole = globalThis.CONST?.USER_ROLES?.ASSISTANT ?? 3;
  return !!user && (user.isGM || Number(user.role ?? 0) >= assistantRole);
}

function registerCrichtonisApprovalPopupHook() {
  Hooks.on('createChatMessage', async message => {
    const request = message.getFlag?.('crichtonis', 'optionalApprovalRequest');
    if (!request || !canRespondToCrichtonisApprovalRequest(game.user)) return;
    const whisper = Array.isArray(message.whisper) ? message.whisper : [];
    if (whisper.length && !whisper.includes(game.user.id)) return;
    const selections = Array.isArray(request.selections) ? request.selections : [];
    const actorName = request.actorName || 'Crichtonis actor';
    ui.notifications?.warn?.(`${actorName} requests WM approval for optional Crichtonis selection(s).`);
    const content = `<div class="cric-dialog"><p><strong>${foundry.utils.escapeHTML(actorName)}</strong> requests WM approval for optional creation selection(s):</p><ul>${selections.map(s => `<li>${foundry.utils.escapeHTML(String(s))}</li>`).join('')}</ul><p>Open the actor to approve the creation override before finalization.</p></div>`;
    if (foundry?.applications?.api?.DialogV2?.wait) {
      const action = await CricDialogV2.wait({
        window: { title: 'Crichtonis WM Approval Request' },
        content,
        buttons: [
          { action: 'open', label: 'Open Actor', default: true },
          { action: 'dismiss', label: 'Dismiss' }
        ],
        modal: false,
        rejectClose: false
      });
      if (action === 'open' && request.actorUuid) {
        const actor = await fromUuid(request.actorUuid);
        actor?.sheet?.render?.(true);
      }
    }
  });
}

function bindCrichtonisLanguageChoiceSelects(root) {
  const el = root?.querySelector ? root : (root?.[0] ?? null);
  if (!el?.querySelectorAll) return;
  const forms = new Set(Array.from(el.querySelectorAll('.cric-kit-resolver-dialog')).map(f => f));
  for (const form of forms) {
    if (form.dataset.cricLanguageBound === '1') continue;
    form.dataset.cricLanguageBound = '1';
    const update = () => {
      const selects = Array.from(form.querySelectorAll('.cric-language-choice-select'));
      const chosen = new Map();
      for (const select of selects) {
        const root = select.selectedOptions?.[0]?.dataset?.languageRoot || '';
        if (root) chosen.set(root, (chosen.get(root) || 0) + 1);
      }
      for (const select of selects) {
        const ownRoot = select.selectedOptions?.[0]?.dataset?.languageRoot || '';
        for (const option of select.options) {
          const root = option.dataset?.languageRoot || '';
          option.disabled = !!root && root !== ownRoot && chosen.has(root);
        }
      }
    };
    form.addEventListener('change', event => { if (event.target?.classList?.contains('cric-language-choice-select')) update(); });
    update();
  }
}

async function handleCrichtonisOptionalApprovalRequest(request = {}) {
  if (!request || !canRespondToCrichtonisApprovalRequest(game.user)) return;
  const selections = Array.isArray(request.selections) ? request.selections : [];
  const actorName = request.actorName || 'Crichtonis actor';
  const content = `<div class="cric-dialog"><p><strong>${foundry.utils.escapeHTML(actorName)}</strong> requests WM approval for optional creation selection(s):</p><ul>${selections.map(s => `<li>${foundry.utils.escapeHTML(String(s))}</li>`).join('')}</ul><p>Open the actor to approve the creation override before finalization.</p></div>`;
  ui.notifications?.warn?.(`${actorName} requests WM approval for optional Crichtonis selection(s).`);
  if (foundry?.applications?.api?.DialogV2?.wait) {
    const action = await CricDialogV2.wait({
      window: { title: 'Crichtonis WM Approval Request' },
      content,
      buttons: [
        { action: 'open', label: 'Open Actor', default: true },
        { action: 'dismiss', label: 'Dismiss' }
      ],
      modal: false,
      rejectClose: false
    });
    if (action === 'open' && request.actorUuid) {
      const actor = await fromUuid(request.actorUuid);
      actor?.sheet?.render?.(true);
    }
  }
}

async function handleCrichtonisApprovalRequest(request = {}) {
  if (!request || !canRespondToCrichtonisApprovalRequest(game.user)) return;
  const actorName = request.actorName || 'Crichtonis actor';
  const content = `<div class="cric-dialog"><p><strong>${foundry.utils.escapeHTML(actorName)}</strong> requests approval: ${foundry.utils.escapeHTML(request.label || request.type || 'Crichtonis request')}.</p><p>${foundry.utils.escapeHTML(request.reason || '')}</p><p>Open the actor or item to approve/reject the pending content.</p></div>`;
  ui.notifications?.warn?.(`${actorName} requests Crichtonis approval: ${request.label || request.type || 'approval request'}.`);
  if (foundry?.applications?.api?.DialogV2?.wait) {
    const action = await CricDialogV2.wait({ window: { title: 'Crichtonis Approval Request' }, content, buttons: [{ action: 'open', label: 'Open Actor', default: true }, { action: 'dismiss', label: 'Dismiss' }], modal: false, rejectClose: false });
    if (action === 'open' && request.actorUuid) {
      const actor = await fromUuid(request.actorUuid);
      actor?.sheet?.render?.(true);
    }
  }
}

function registerCrichtonisChatWorkflowButtons() {
  CrichtonisChatWorkflowService.register();

  const safe = value => foundry.utils.escapeHTML(String(value ?? ''));
  const loadOraclePsyOptions = async () => {
    const pack = game.packs?.get?.('crichtonis.crichtonis-psy-powers');
    if (!pack) return [];
    const docs = await pack.getDocuments();
    return docs
      .filter(doc => doc.type === 'psypower')
      .filter(doc => Number(doc.system?.tier || doc.system?.progression?.currentTier || 1) === 1)
      .filter(doc => (doc.system?.choiceTags ?? []).map(t => String(t).toLowerCase()).includes('oracle'))
      .filter(doc => !(doc.system?.choiceTags ?? []).map(t => String(t).toLowerCase()).some(t => ['template','reference-only','reference'].includes(t)))
      .sort((a, b) => String(a.name).localeCompare(String(b.name)));
  };

  const openOracleAttachDialog = async (actor, message, { requestStatus = 'applied' } = {}) => {
    if (!actor) return ui.notifications?.warn?.('No actor found for this Oracle workflow.');
    if (!canUseCrichtonisApprovalWorkflow(game.user)) return ui.notifications?.warn?.('Only GM/Assistant GM can approve or attach Oracle manifestations.');
    const powers = await loadOraclePsyOptions();
    if (!powers.length) return ui.notifications?.warn?.('No Oracle-compatible tier-1 psy powers were found.');
    const options = powers.map(p => `<option value="${safe(p.uuid)}">${safe(p.name)}</option>`).join('');
    const result = await CricDialogV2.prompt({
      window: { title: `Attach Oracle Manifestation: ${actor.name}` },
      content: `<form class="cric-dialog"><p>Select a WasteMaster-approved Oracle-compatible tier-1 psy power or expansion manifestation.</p><label>Psy Power <select name="powerUuid">${options}</select></label><label><input type="checkbox" name="sacredSite" value="1" /> Sacred-site/temple amplification applies</label><label>Amplification notes <textarea name="amplificationNotes" rows="3" placeholder="Scale, clarity, range, reliability, or divine sign changes near a temple/sacred site."></textarea></label></form>`,
      ok: { label: 'Attach Approved Manifestation', callback: (event, button) => Object.fromEntries(new FormData(button.form).entries()) },
      rejectClose: false
    }).catch(() => null);
    if (!result?.powerUuid) return null;
    const attached = await actor.attachApprovedPsyPowerToOracle(result.powerUuid, {
      source: 'Oracle Manifestation approval',
      pending: false,
      sacredSiteAmplification: result.sacredSite === '1',
      sacredSiteNotes: result.amplificationNotes || ''
    });
    await CrichtonisChatWorkflowService.markPersistentRequest(actor, { type: 'oracleManifestation', itemUuid: CrichtonisChatWorkflowService.flags(message).itemUuid }, requestStatus, { attachedPowerUuid: attached?.uuid || result.powerUuid, attachedPowerName: attached?.name || '' });
    await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="cric-chat-card"><h3>Oracle Manifestation Applied</h3><p>${safe(actor.name)} receives ${safe(attached?.name || result.powerUuid)} as an approved Oracle manifestation.</p>${result.sacredSite === '1' ? `<p><strong>Sacred-site amplification:</strong> ${safe(result.amplificationNotes || 'Applies by WasteMaster adjudication.')}</p>` : ''}</div>` });
    attached?.sheet?.render?.(true);
    return attached;
  };

  const validateCraftingPlan = (result = {}, fields = []) => {
    const values = Object.fromEntries(Object.entries(result).map(([k, v]) => [k, String(v ?? '').trim()]));
    const errors = [];
    const source = values.field0 || '';
    const materials = values.field1 || '';
    const difficultyText = values.field2 || '';
    if (!source) errors.push('source item is required');
    if (!materials) errors.push('consumed materials are required');
    const number = Number((difficultyText.match(/\d+/) ?? [])[0] || 0);
    if (!number || number < 1) errors.push('difficulty/successes must include a positive number');
    return { ok: !errors.length, errors, difficulty: number, source, materials, values };
  };

  CrichtonisChatWorkflowService.registerAction('resolveDefense', async ({ button, message, root }) => {
    const defense = button?.dataset?.cricDefense || 'none';
    const select = root?.querySelector?.('[data-cric-blocker-select]');
    return CrichtonisCombatService.resolvePendingDefenseMessage(message, defense, select?.value || '',root?.querySelector?.('[data-cric-followup]')?.value||'none',!!root?.querySelector?.('[data-cric-cover]')?.checked);
  });

  CrichtonisChatWorkflowService.registerAction('vehicleActionResolve', async ({ button, message }) => {
    const flags = CrichtonisChatWorkflowService.flags(message);
    const actorUuid = button?.dataset?.actorUuid || flags.vehicleAction?.actorUuid || message?.flags?.crichtonis?.vehicleAction?.actorUuid || message?.flags?.crichtonis?.actorUuid || '';
    const actionId = button?.dataset?.cricVehicleActionResolve || flags.vehicleAction?.actionId || '';
    const actor = actorUuid ? await fromUuid(actorUuid).catch(() => null) : null;
    const result = await CrichtonisVehicleCombatService.resolveVehicleAction(actor, actionId);
    if (!result) return ui.notifications?.warn?.('Could not resolve this vehicle action.');
    const flips = (result.roll?.flips ?? []).map(f => f ? 'Heads' : 'Tails').join(', ') || 'None';
    await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="cric-chat-card"><h3>${safe(result.action.label)} Result</h3><p>${safe(result.action.attribute)} flips: ${safe(flips)}</p><p>Successes: <strong>${result.roll.successes}</strong> vs needed <strong>${result.roll.target}</strong> — <strong>${result.roll.pass ? 'Success' : 'Failure'}</strong></p>${result.consequences.length ? `<ul>${result.consequences.map(c => `<li>${safe(c)}</li>`).join('')}</ul>` : ''}</div>`, flags: { crichtonis: { vehicleActionResult: true, actionId } } });
  });

  CrichtonisChatWorkflowService.registerAction('requestOracleManifestation', async ({ message }) => {
    const actor = await CrichtonisChatWorkflowService.actorFromMessage(message);
    if (!actor) return ui.notifications?.warn?.('No actor found for this Oracle workflow.');
    if(!actor.isOwner&&!game.user.isGM)return ui.notifications?.warn?.('You do not own the requesting actor.');
    await CrichtonisApprovalService.post(actor,{type:'oracleManifestation',label:'Oracle Manifestation',reason:'WasteMaster chooses or approves the manifestation.'});
    return ui.notifications?.info?.('Oracle manifestation approval request sent to active GM/Assistant GM users.');
  });

  CrichtonisChatWorkflowService.registerAction('toggleSacredSiteAmplification', async ({ message }) => {
    const actor = await CrichtonisChatWorkflowService.actorFromMessage(message);
    if (!actor) return ui.notifications?.warn?.('No actor found for this Oracle workflow.');
    await actor.setFlag?.('crichtonis', 'oracleSacredSiteAmplification', true);
    await CrichtonisChatWorkflowService.markPersistentRequest(actor, { type: 'oracleManifestation', itemUuid: CrichtonisChatWorkflowService.flags(message).itemUuid }, 'pending', { sacredSiteAmplification: true });
    return ui.notifications?.info?.(`${actor.name}: sacred-site amplification noted for Oracle manifestation.`);
  });

  CrichtonisChatWorkflowService.registerAction('approveOracleManifestation', async ({ message }) => {
    const actor = await CrichtonisChatWorkflowService.actorFromMessage(message);
    return openOracleAttachDialog(actor, message, { requestStatus: 'applied' });
  });

  CrichtonisChatWorkflowService.registerAction('attachApprovedPsyPower', async ({ message }) => {
    const actor = await CrichtonisChatWorkflowService.actorFromMessage(message);
    return openOracleAttachDialog(actor, message, { requestStatus: 'applied' });
  });

  CrichtonisChatWorkflowService.registerAction('rejectOracleManifestation', async ({ message }) => {
    const actor = await CrichtonisChatWorkflowService.actorFromMessage(message);
    if (!actor) return ui.notifications?.warn?.('No actor found for this Oracle workflow.');
    if (!canUseCrichtonisApprovalWorkflow(game.user)) return ui.notifications?.warn?.('Only GM/Assistant GM can reject Oracle manifestations.');
    await CrichtonisChatWorkflowService.markPersistentRequest(actor, { type: 'oracleManifestation', itemUuid: CrichtonisChatWorkflowService.flags(message).itemUuid }, 'rejected');
    return ui.notifications?.info?.(`${actor.name}: Oracle manifestation rejected.`);
  });

  CrichtonisChatWorkflowService.registerAction('approvePsychshowUpgrade', async ({ message }) => {
    const actor = await CrichtonisChatWorkflowService.actorFromMessage(message);
    if (!actor) return ui.notifications?.warn?.('No actor found for this Psychshow workflow.');
    if (!canUseCrichtonisApprovalWorkflow(game.user)) return ui.notifications?.warn?.('Only GM/Assistant GM can approve Psychshow advancement.');
    const flags = CrichtonisChatWorkflowService.flags(message);
    const threshold = Number(flags.threshold || flags.request?.threshold || 0);
    const ownedPsy = actor.items?.filter?.(i => i.type === 'psypower' && i.system?.progression?.successorUuid) ?? [];
    if (!ownedPsy.length) return ui.notifications?.warn?.(`${actor.name} has no owned psy power with a linked successor.`);
    const options = ownedPsy.map(i => `<option value="${safe(i.id)}">${safe(i.name)} → next tier</option>`).join('');
    const result = await CricDialogV2.prompt({
      window: { title: `Psychshow Psy Advancement: ${actor.name}` },
      content: `<form class="cric-dialog"><p>Select the owned psy power to advance at corruption threshold ${threshold || 'current'}.</p><label>Psy Power <select name="itemId">${options}</select></label></form>`,
      ok: { label: 'Approve and Apply Upgrade', callback: (event, button) => Object.fromEntries(new FormData(button.form).entries()) },
      rejectClose: false
    }).catch(() => null);
    const owned = result?.itemId ? actor.items.get(result.itemId) : null;
    const successorUuid = owned?.system?.progression?.successorUuid || '';
    if (!owned || !successorUuid) return null;
    const next = await actor.approvePsychshowPsyUpgrade(owned.id, successorUuid, { threshold, requestId: flags.request?.id || flags.requestId || '' });
    await CrichtonisChatWorkflowService.markPersistentRequest(actor, { id: flags.request?.id || flags.requestId || '', type: 'psychshowPsyUpgrade' }, 'applied', { fromItemId: owned.id, successorUuid: next?.uuid || successorUuid });
    return next;
  });

  CrichtonisChatWorkflowService.registerAction('rejectPsychshowUpgrade', async ({ message }) => {
    const actor = await CrichtonisChatWorkflowService.actorFromMessage(message);
    if (!actor) return ui.notifications?.warn?.('No actor found for this Psychshow workflow.');
    if (!canUseCrichtonisApprovalWorkflow(game.user)) return ui.notifications?.warn?.('Only GM/Assistant GM can reject Psychshow advancement.');
    const flags = CrichtonisChatWorkflowService.flags(message);
    await CrichtonisChatWorkflowService.markPersistentRequest(actor, { id: flags.request?.id || flags.requestId || '', type: 'psychshowPsyUpgrade' }, 'rejected');
    return ui.notifications?.info?.(`${actor.name}: Psychshow psy advancement request rejected.`);
  });

  CrichtonisChatWorkflowService.registerAction('createCraftingDraft', async ({ message }) => {
    const actor = await CrichtonisChatWorkflowService.actorFromMessage(message);
    if (!actor) return ui.notifications?.warn?.('No actor found for this crafting workflow.');
    if (!canUseCrichtonisApprovalWorkflow(game.user)) return ui.notifications?.warn?.('Only GM/Assistant GM can create draft items from crafting plans.');
    const flags = CrichtonisChatWorkflowService.flags(message);
    const result = flags.result ?? {};
    const fields = flags.fields ?? [];
    const validation = validateCraftingPlan(result, fields);
    if (!validation.ok) return ui.notifications?.warn?.(`Crafting plan needs review: ${validation.errors.join('; ')}.`);
    const [created] = await actor.createEmbeddedDocuments('Item', [{
      name: validation.values.field4 || 'Draft Crafted Item',
      type: 'gear',
      system: {
        description: `${message.content || ''}<p><strong>Validation:</strong> Source item, consumed materials, and difficulty were provided. Difficulty/successes parsed as ${validation.difficulty}.</p><p><strong>GM/Assistant reminder:</strong> Remove or reduce the consumed materials from the actor before adding or finalizing any newly crafted item/socket change.</p>`,
        notes: 'Draft item created from Crichtonis crafting workflow after validation. Final item creation remains manual.',
        category: 'crafted-draft', itemClass: 'gear', selectionGroup: 'gear', creationSearchable: false, creationSearchableScope: 'gmReferenceOnly', choiceTags: ['crafted','draft'],
        craftingValidation: { sourceItem: validation.source, consumedMaterials: validation.materials, difficulty: validation.difficulty, validatedBy: game.user?.id || '', validatedAt: new Date().toISOString() }
      }
    }]);
    await CrichtonisChatWorkflowService.markPersistentRequest(actor, { type: 'craftingPlan', itemUuid: flags.itemUuid }, 'applied', { draftItemUuid: created?.uuid || '' });
    created?.sheet?.render?.(true);
    return created;
  });

  CrichtonisChatWorkflowService.registerAction('refreshGemSockets', async ({ message }) => {
    const actor = await CrichtonisChatWorkflowService.actorFromMessage(message);
    if (!actor) return ui.notifications?.warn?.('No actor found for this socket workflow.');
    await actor.refreshGemSockets?.();
    return ui.notifications?.info?.(`${actor.name}: refreshed gem socket effects.`);
  });
}


function attachImagePicker(app, html, currentPathAccessor = () => app.document?.img ?? app.object?.img ?? '') {
  const doc = app?.document ?? app?.object;
  if (!doc?.update) return;
  const root = html?.querySelector ? html : (html?.[0] ?? null);
  if (!root?.querySelectorAll) return;
  for (const imgEl of root.querySelectorAll('img[data-edit="img"], .profile-img, [data-edit="img"]')) {
    if (imgEl.dataset.cricBound === '1') continue;
    imgEl.dataset.cricBound = '1';
    imgEl.addEventListener('click', ev => {
      ev.preventDefault();
      new foundry.applications.apps.FilePicker.implementation({
        type: 'imagevideo',
        current: currentPathAccessor(),
        callback: async path => {
          if (!path) return;
          await doc.update({ img: path });
          if (app.render) app.render(true);
        }
      }).render(true);
    });
    imgEl.style.cursor = 'pointer';
  }

  for (const trigger of root.querySelectorAll('[data-edit-background="true"]')) {
    if (trigger.dataset.cricBgBound === '1') continue;
    trigger.dataset.cricBgBound = '1';
    trigger.addEventListener('click', ev => {
      ev.preventDefault();
      new foundry.applications.apps.FilePicker.implementation({
        type: 'imagevideo',
        current: getDocumentBackgroundImage(doc),
        callback: async path => {
          await saveBackgroundImage(doc, path || '');
          if (app.render) app.render(true);
        }
      }).render(true);
    });
  }

  for (const trigger of root.querySelectorAll('[data-clear-background="true"]')) {
    if (trigger.dataset.cricBgClearBound === '1') continue;
    trigger.dataset.cricBgClearBound = '1';
    trigger.addEventListener('click', async ev => {
      ev.preventDefault();
      await saveBackgroundImage(doc, '');
      if (app.render) app.render(true);
    });
  }
}


Hooks.once('init', () => {
  try { DocumentSheetConfig.registerSheet(JournalEntry, 'crichtonis', CrichtonisSettlementJournalSheet, { types: ['base'], makeDefault: false, label: 'Crichtonis Settlement Journal' }); } catch (err) { console.warn('Crichtonis settlement sheet registration failed', err); }

  registerCrichtonisTokenTooltipHooks();
  registerCrichtonisDefaultArtHooks();
  registerCompendiumImportButton();
  registerAppearanceHooks();
  registerCrichtonisAccessibilityLabels();
  registerCrichtonisChatCommands();
  registerCrichtonisUiExtenderCompatibility();
  registerThemeSettings();
  registerDiceSoNiceSettings();
  registerIconSettings();
  registerCrichtonisRuleSettings();
  registerCrichtonisLegacyMigrationSetting();
  CrichtonisLanguageChatService.registerSettings();
  CrichtonisSettlementVendorService.registerSettings();
  CrichtonisApprovalService.register();
  registerCrichtonisApprovalPopupHook();
  registerCrichtonisChatWorkflowButtons();
  foundry.applications.handlebars.loadTemplates([
    'systems/crichtonis/templates/actor/partials/durability-conditions.hbs',
    'systems/crichtonis/templates/actor/partials/asset-cargo-panel.hbs',
    'systems/crichtonis/templates/actor/partials/vendor-stock-services.hbs'
  ]);
  CrichtonisLanguageChatService.register();
  CrichtonisSettlementVendorService.register();
  Hooks.on('renderApplicationV2', (app, element) => bindCrichtonisLanguageChoiceSelects(element));
  Hooks.on('renderApplication', (app, html) => bindCrichtonisLanguageChoiceSelects(html));
  CrichtonisGmToolsService.register();
  console.log('Crichtonis | Initializing system');
  CONFIG.statusEffects = buildCrichtonisStatusEffects();
  CONFIG.Token.hudClass = CrichtonisTokenHUD;

  CONFIG.Actor.documentClass = CrichtonisActor;
  CONFIG.Combat.documentClass = CrichtonisCombat;
  CONFIG.Combat.initiative.formula = '0'; // Defensive fallback; native tracker uses coin service.
  CONFIG.time.roundTime = 6; CONFIG.time.turnTime = 0; // D29a
  CONFIG.Item.documentClass = CrichtonisItem;

  CONFIG.Actor.dataModels = { character: CrichtonisCharacterData, npc: CrichtonisNpcData, companion: CrichtonisCompanionData, vehicle: CrichtonisVehicleActorData };
  CONFIG.Item.dataModels = {
    weapon: CrichtonisWeaponData,
    armor: CrichtonisArmorData,
    gear: CrichtonisGearData,
    ammo: CrichtonisAmmoData,
    feat: CrichtonisFeatData,
    toilerAffinity: CrichtonisToilerAffinityData,
    psypower: CrichtonisPsyPowerData,
    mutation: CrichtonisMutationData,
    augmentation: CrichtonisAugmentationData,
    mount: CrichtonisMountData,
    vehicle: CrichtonisVehicleData,
    trinket: CrichtonisTrinketData,
    consumable: CrichtonisConsumableData,
    material: CrichtonisMaterialData,
    tool: CrichtonisToolData,
    container: CrichtonisContainerData,
    mountModule: CrichtonisMountModuleData,
    kit: CrichtonisKitData,
    language: CrichtonisLanguageData,
    action: CrichtonisActionData,
    skill: CrichtonisSkillData,
    armorMod: CrichtonisArmorModData,
    spellbrand: CrichtonisSpellbrandData,
    printPlate: CrichtonisPrintPlateData,
    synapsearm: CrichtonisSynapsearmData,
    service: CrichtonisServiceData,
    reference: CrichtonisReferenceData,
    gem: CrichtonisGemData,
    condition: CrichtonisConditionData,
    society: CrichtonisOriginData,
    background: CrichtonisOriginData,
    species: CrichtonisOriginData,
    occupation: CrichtonisOriginData
  };

  Handlebars.registerHelper('eq', (a, b) => a === b);
  Handlebars.registerHelper('or', (...args) => args.slice(0, -1).some(Boolean));
  Handlebars.registerHelper('join', (arr, sep=', ') => Array.isArray(arr) ? arr.join(sep) : '');
  Handlebars.registerHelper('json', value => JSON.stringify(value, null, 2));
  Handlebars.registerHelper('cricIconClass', name => getUiIconClass(String(name || '')));
  Handlebars.registerHelper('cricHasIcon', name => hasUiIcon(String(name || '')));

  CONFIG.Actor.trackableAttributes = {
    character: { bar: ['resources.corruption', 'limbs.head.hp', 'limbs.torso.hp'], value: ['movement.speed'] },
    npc: { bar: ['resources.corruption', 'limbs.torso.hp'], value: ['movement.speed'] },
    companion: { bar: ['resources.corruption', 'limbs.torso.hp'], value: ['movement.speed'] },
    vehicle: { bar: ['resources.corruption', 'limbs.torso.hp'], value: ['movement.speed'] }
  };

  const ActorDocumentClass = CONFIG.Actor.documentClass;
  const ItemDocumentClass = CONFIG.Item.documentClass;

  if (LegacyActorSheet) DocumentSheetConfig.unregisterSheet(ActorDocumentClass, 'core', LegacyActorSheet, { types: ['character', 'npc', 'companion', 'vehicle'] });
  DocumentSheetConfig.registerSheet(ActorDocumentClass, 'crichtonis', CrichtonisActorSheet, { makeDefault: true, types: ['character'] });
  DocumentSheetConfig.registerSheet(ActorDocumentClass, 'crichtonis', CrichtonisNpcSheet, { makeDefault: true, types: ['npc'] });
  DocumentSheetConfig.registerSheet(ActorDocumentClass, 'crichtonis', CrichtonisVendorSheet, { makeDefault: false, types: ['npc'], label: 'Crichtonis Vendor Sheet' });
  DocumentSheetConfig.registerSheet(ActorDocumentClass, 'crichtonis', CrichtonisCompanionSheet, { makeDefault: true, types: ['companion'] });
  DocumentSheetConfig.registerSheet(ActorDocumentClass, 'crichtonis', CrichtonisVehicleSheet, { makeDefault: true, types: ['vehicle'] });

  const itemTypes = Object.keys(CONFIG.Item.dataModels);
  if (LegacyItemSheet) DocumentSheetConfig.unregisterSheet(ItemDocumentClass, 'core', LegacyItemSheet, { types: itemTypes });
  DocumentSheetConfig.registerSheet(ItemDocumentClass, 'crichtonis', CrichtonisItemSheet, { makeDefault: true, types: itemTypes });
  DocumentSheetConfig.registerSheet(ItemDocumentClass, 'crichtonis', CrichtonisLanguageItemSheet, { makeDefault: true, types: ['language'], label: 'Crichtonis Language Sheet' });
  DocumentSheetConfig.registerSheet(ItemDocumentClass, 'crichtonis', CrichtonisGemItemSheet, { makeDefault: true, types: ['gem'], label: 'Crichtonis Gem Sheet' });
  DocumentSheetConfig.registerSheet(ItemDocumentClass, 'crichtonis', CrichtonisControlledAssetItemSheet, { makeDefault: false, types: ['mount','vehicle','gear','mountModule'], label: 'Crichtonis Controlled Asset Sheet' });
  DocumentSheetConfig.registerSheet(ItemDocumentClass, 'crichtonis', CrichtonisOriginItemSheet, { makeDefault: true, types: ['species','society','background','occupation','kit'], label: 'Crichtonis Origin / Kit Sheet' });
  DocumentSheetConfig.registerSheet(ItemDocumentClass, 'crichtonis', CrichtonisReferenceItemSheet, { makeDefault: true, types: ['reference','skill','condition'], label: 'Crichtonis Reference Sheet' });

  game.crichtonis = foundry.utils.mergeObject(game.crichtonis ?? {}, {
    data: null,
    combat: CrichtonisCombatService,
    mechanics: {
      attackTypes: CRIC_ATTACK_TYPES,
      damageTypes: CRIC_DAMAGE_TYPES,
      targetClasses: CRIC_TARGET_CLASSES,
      templateShapes: CRIC_TEMPLATE_SHAPES,
      limbTargets: CRIC_LIMB_TARGETS
    },
    conditions: CrichtonisConditionEngine,
    wounds: CrichtonisWoundService,
    itemEffects: CrichtonisItemEffectService,
    movement: CrichtonisMovementService,
    gems: CrichtonisGemSocketManager,
    areas: CrichtonisAreaTemplateService,
    modifiers: CrichtonisModifierEngine,
    gemWorkbench: CrichtonisGemWorkbenchService,
    contested: CrichtonisContestedActionService,
    survival: CrichtonisSurvivalService,
    corruption: CrichtonisCorruptionService,
    approval: CrichtonisApprovalService,
    languages: CrichtonisLanguageChatService,
    settlements: CrichtonisSettlementVendorService,
    controlledAssets: CrichtonisControlledAssetService,
    vehicleCombat: CrichtonisVehicleCombatService,
    gmTools: CrichtonisGmToolsService, psychic:CometPsychicService, creature:CometCreatureService, campaign:CometCampaignService, roundMovement:CometRoundService, sharedCover:CometCoverService,
    ui: {
      runLegacyMigration: () => runCrichtonisMigration0101(),
      configureLanguages: () => CrichtonisLanguageChatService.openSettingsDialog(),
      configureSettlementVendors: () => CrichtonisSettlementVendorService.openSettingsDialog(),
      openApprovalQueue: (actor = null) => CrichtonisApprovalService.openQueue(actor),
      markSettlementJournal: (journal = null) => CrichtonisSettlementVendorService.markSettlement(journal ?? ui?.windows?.[Object.keys(ui.windows ?? {}).find(k => ui.windows[k]?.document?.documentName === 'JournalEntry')]?.document ?? null),
      reconcileSettlementVendors: (journal = null, options = {}) => CrichtonisSettlementVendorService.reconcileSettlementVendors(journal, options),
      openControlledAssetDashboard: (actor = null) => CrichtonisControlledAssetService.openRegistryDashboard(actor)
    }
  }, { inplace: false, insertKeys: true, overwrite: true });
});

Hooks.once('ready', async () => {
  applyThemeSettings();
  registerThemeAdapters();
  registerDiceSoNiceAdapters();
  game.crichtonis = game.crichtonis ?? {};
  game.crichtonis.data = await loadCrichtonisData();
  CONFIG.statusEffects = buildCrichtonisStatusEffects(game.crichtonis.data.reference);
  if (game.user.isGM) console.log('Crichtonis | Core data loaded', game.crichtonis.data);
  // No automatic world migration in a private development build.
});

Hooks.on('renderJournalSheet', (app, html) => attachImagePicker(app, html));
Hooks.on('renderJournalPageSheet', (app, html) => attachImagePicker(app, html));
Hooks.on('renderSceneConfig', (app, html) => attachImagePicker(app, html));
Hooks.on('renderActorSheet', (app, html) => attachImagePicker(app, html));
Hooks.on('renderItemSheet', (app, html) => attachImagePicker(app, html));

Hooks.on('createItem', (item, ...args) => { if (args.at(-1) !== game.user?.id) return; if (item?.parent?.syncDerivedLanguages) item.parent.syncDerivedLanguages(); });
Hooks.on('createItem', (item, ...args) => { if (args.at(-1) !== game.user?.id) return; if (item?.parent?.documentName === 'Actor') queueMicrotask(() => CrichtonisItemEffectService.syncActor(item.parent).catch(err => console.warn('Crichtonis | item effect sync failed', err))); });
Hooks.on('createItem', (item, _options, userId) => {
  if (game.user?.id !== userId) return;
  const parent = item?.parent;
  if (parent?.documentName === 'Actor' && ['character','npc'].includes(parent.type) && CrichtonisControlledAssetService.isControlledAssetItem(item) && CrichtonisControlledAssetService.canManageControlledAssets(game.user)) {
    queueMicrotask(() => CrichtonisControlledAssetService.ensureControlledActorForItem(parent, item, { skipPrompt: true, forceCreate: true }).catch(err => console.warn('Crichtonis | Controlled asset actor creation failed.', err)));
  }
});
Hooks.on('updateItem', (item, ...args) => { if (args.at(-1) !== game.user?.id) return; if (item?.parent?.syncDerivedLanguages) item.parent.syncDerivedLanguages(); });
Hooks.on('updateItem', (item, ...args) => { if (args.at(-1) !== game.user?.id) return; if (item?.parent?.documentName === 'Actor') queueMicrotask(() => CrichtonisItemEffectService.syncActor(item.parent).catch(err => console.warn('Crichtonis | item effect sync failed', err))); });
Hooks.on('preDeleteItem', item => CrichtonisControlledAssetService.guardLinkedItemDeletion(item));
Hooks.on('deleteItem', (item, _options, userId) => { if (userId === game.user?.id) CrichtonisControlledAssetService.markLinkedActorOrphaned?.(item); });
Hooks.on('deleteItem', (item, ...args) => { if (args.at(-1) !== game.user?.id) return; if (item?.parent?.syncDerivedLanguages) item.parent.syncDerivedLanguages(); });
Hooks.on('deleteItem', (item, ...args) => { if (args.at(-1) !== game.user?.id) return; if (item?.parent?.documentName === 'Actor') queueMicrotask(() => CrichtonisItemEffectService.syncActor(item.parent).catch(err => console.warn('Crichtonis | item effect sync failed', err))); });
Hooks.on('updateActor', (actor, _changed, _options, userId) => { if (userId !== game.user?.id) return; if (actor?.syncDerivedLanguages) actor.syncDerivedLanguages(); });
Hooks.on('updateActor', (actor, _changed, _options, userId) => { if (userId !== game.user?.id) return; if (actor?.documentName === 'Actor') queueMicrotask(() => CrichtonisItemEffectService.syncActor(actor).catch(() => null)); });

Hooks.on('updateActor', async (actor, changed, _options, userId) => {
  if (userId !== game.user?.id) return;
  if (actor?.type !== 'npc') return;
  const enabled = foundry.utils.getProperty(changed, 'system.vendor.enabled') ?? actor.system?.vendor?.enabled;
  if (enabled === true && actor.setFlag && actor.getFlag('core','sheetClass') !== 'crichtonis.CrichtonisVendorSheet') await actor.setFlag('core', 'sheetClass', 'crichtonis.CrichtonisVendorSheet').catch(() => null);
});
Hooks.on('createActor', async (actor, _options, userId) => {
  if (game.user?.id !== userId) return;
  if(game.user?.isGM&&actor.type==='character')await CometCampaignService.linkedJournals(actor).catch(err=>console.warn('Crichtonis | journal link',err));
  if (actor?.type === 'npc' && actor.system?.vendor?.enabled && actor.setFlag) await actor.setFlag('core', 'sheetClass', 'crichtonis.CrichtonisVendorSheet').catch(() => null);
});


Hooks.on('updateCombat', (combat, changed, options) => {
  if (options?.direction < 0 || options?.crichtonisInitiativeReorder) return; // Rewind is not a new turn.
  if (changed && (Object.prototype.hasOwnProperty.call(changed, 'turn') || Object.prototype.hasOwnProperty.call(changed, 'round'))) CrichtonisCombatService.onCombatTurn(combat).catch(err => console.error('Crichtonis | turn automation', err));
});

Hooks.on('updateToken', (tokenDoc, changed, _options, userId) => { if (userId !== game.user?.id) return; const actor = tokenDoc?.actor; if (!actor?.getFlag) return; if (changed?.x !== undefined || changed?.y !== undefined) { const state = actor.getFlag('crichtonis','coverState'); if (state?.source === 'dodge') actor.update({ 'system.combat.cover': 0 }).then(() => actor.unsetFlag?.('crichtonis','coverState')).catch(() => null); } });
