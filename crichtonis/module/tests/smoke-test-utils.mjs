import {waitForProvisioning} from '../services/comet-background-work.mjs';
import {worldDocuments,assertCaseSafe,assertCaseClean,QuenchBlockedError} from './quench-guard.mjs';
const legacyTeardowns=new Map();
export function registerLegacyCaseCleanup(batch,cleanup){legacyTeardowns.set(batch,cleanup);}
export function createLegacySmokeActor(data){
  const fixture=foundry.utils.randomID();
  return Actor.create({...data,flags:{...data.flags,crichtonis:{...data.flags?.crichtonis,cometQuenchFixture:fixture}}});
}
const REPORT_HOOK_FLAG = '__crichtonisSmokeReportHookRegistered';

export function ensureSmokeGlobals() {
  globalThis.crichtonisSmokeRuns ??= {};
  globalThis.crichtonisLastQuenchReport ??= null;
  globalThis.crichtonisRegisteredSmokeBatches ??= [];
  return globalThis.crichtonisSmokeRuns;
}

export function registerQuenchReportCapture() {
  ensureSmokeGlobals();
  if (globalThis[REPORT_HOOK_FLAG]) return;
  globalThis[REPORT_HOOK_FLAG] = true;

  Hooks.on('crichtonisBackgroundError', (detail) => {
    const current=globalThis.crichtonisCurrentSmokeCase;
    if(!current)return;
    const run=currentSmokeRun(current.batch);
    run?.backgroundDiagnostics.push({case:current.name,...detail,at:Date.now()});
  });
  Hooks.on('error',(location,error,detail={})=>{
    const current=globalThis.crichtonisCurrentSmokeCase;
    if(!current)return;
    const run=currentSmokeRun(current.batch);
    if(run&&run.nativeDiagnostics.length<500)run.nativeDiagnostics.push({case:current.name,location:String(location),message:String(error?.message??error),stack:String(error?.stack??''),source:String(detail?.uuid??detail?.document?.uuid??'')});
  });
  Hooks.on('quenchReports', (report) => {
    try {
      globalThis.crichtonisLastQuenchReport = typeof report?.json === 'string' ? JSON.parse(report.json) : report;
    } catch (err) {
      console.warn('Crichtonis | Could not parse Quench report JSON', err, report);
      globalThis.crichtonisLastQuenchReport = report;
    }
  });
}

export function startSmokeRun(batch) {
  ensureSmokeGlobals();
  globalThis.crichtonisSmokeRuns[batch] = {
    batch,
    startedAt: Date.now(),
    finishedAt: null,
    tests: 0,
    passes: 0,
    failures: 0,
    pending: 0,
    blocked: 0,
    blockedDetails: [],
    failureDetails: [],
    backgroundDiagnostics: [],
    nativeDiagnostics: []
  };
  return globalThis.crichtonisSmokeRuns[batch];
}

export function finishSmokeRun(batch) {
  ensureSmokeGlobals();
  const run = globalThis.crichtonisSmokeRuns[batch];
  if (!run) return null;
  run.finishedAt = Date.now();
  run.durationMs = run.finishedAt - run.startedAt;
  return run;
}

export function currentSmokeRun(batch) {
  ensureSmokeGlobals();
  return globalThis.crichtonisSmokeRuns[batch] ?? null;
}

export function recordSmokePass(batch) {
  const run = currentSmokeRun(batch) ?? startSmokeRun(batch);
  run.tests += 1;
  run.passes += 1;
  return run;
}

export function recordSmokeFailure(batch, name, err) {
  const run = currentSmokeRun(batch) ?? startSmokeRun(batch);
  run.tests += 1;
  run.failures += 1;
  const detail = {
    name,
    message: String(err?.message || err),
    stack: String(err?.stack || ''),
    records: err?.records??[]
  };
  run.failureDetails.push(detail);
  console.error(`Crichtonis | Smoke failure in ${batch}: ${name}
${detail.message}`);
  console.error(`Crichtonis | Smoke failure detail`, detail);
  return run;
}

export function smokeIt(batch, it, name, fn) {
  it(name, async function () {
    try {
      // Check before any test body, including direct legacy Quench selection.
      assertCaseSafe();
      const baseline=worldDocuments();
      const run=currentSmokeRun(batch)??startSmokeRun(batch);
      const before=run.backgroundDiagnostics.length;
      globalThis.crichtonisCurrentSmokeCase={batch,name};
      let bodyError;
      try { await fn.call(this); } catch(err) { bodyError=err; }
      try { await legacyTeardowns.get(batch)?.call(this); } catch(err) {
        if(bodyError) { err.message=String(bodyError.message??bodyError)+'; cleanup: '+err.message; }
        bodyError=err;
      }
      try { assertCaseClean(baseline); } catch(err) {
        if(bodyError) { err.message=String(bodyError.message??bodyError)+'; '+err.message; }
        throw err;
      }
      if(bodyError) throw bodyError;
      if(run.backgroundDiagnostics.length>before){const err=Error('System background workflow failed during case');err.records=run.backgroundDiagnostics.slice(before);throw err;}
      recordSmokePass(batch);
    } catch (err) {
      if (err instanceof QuenchBlockedError) {
        const run=currentSmokeRun(batch) ?? startSmokeRun(batch);
        run.tests++;run.pending++;run.blocked++;
        run.blockedDetails.push({name,code:err.code,message:err.message});
        console.warn('Crichtonis | Blocked test',batch,name,err.message);
        this.skip(); // Mocha records a pending test; Comet report differentiates the cause.
        return;
      }
      recordSmokeFailure(batch, name, err);
      throw err;
    } finally {globalThis.crichtonisCurrentSmokeCase=null;}
  });
}

function rememberRegisteredBatch(batch) {
  ensureSmokeGlobals();
  const registered = globalThis.crichtonisRegisteredSmokeBatches;
  if (!registered.includes(batch)) registered.push(batch);
  globalThis.crichtonisRegisteredSmokeBatchSet ??= {};
  globalThis.crichtonisRegisteredSmokeBatchSet[batch] = true;
}

export function registerSmokeBatchWhenReady(batch, displayName, registerFn, { preSelected = false } = {}) {
  registerQuenchReportCapture();

  const register = (quenchInstance) => {
    if (!quenchInstance) return false;
    const flag = `__${batch.replace(/[^A-Za-z0-9]/g, '_')}Registered`;
    if (quenchInstance[flag]) {
      rememberRegisteredBatch(batch);
      return true;
    }
    registerFn(quenchInstance, { batch, displayName, preSelected });
    quenchInstance[flag] = true;
    rememberRegisteredBatch(batch);
    console.log(`Crichtonis | Quench batch registered: ${batch}`);
    return true;
  };

  Hooks.once('quenchReady', register);
  Hooks.once('ready', () => {
    if (globalThis.quench) register(globalThis.quench);
  });
  setTimeout(() => {
    if (globalThis.quench) register(globalThis.quench);
  }, 1000);
}

export function getActorTypes() {
  const fromSystem = game.system?.documentTypes?.Actor;
  if (Array.isArray(fromSystem) && fromSystem.length) return fromSystem;

  const fromConfig = CONFIG.Actor?.dataModels;
  if (fromConfig && typeof fromConfig === 'object') return Object.keys(fromConfig);

  return [];
}

export function getItemTypes() {
  const fromSystem = game.system?.documentTypes?.Item;
  if (Array.isArray(fromSystem) && fromSystem.length) return fromSystem;

  const fromConfig = CONFIG.Item?.dataModels;
  if (fromConfig && typeof fromConfig === 'object') return Object.keys(fromConfig);

  return [];
}

export async function createSmokeActor(type, name, data = {}) {
  return createLegacySmokeActor(foundry.utils.mergeObject({ name, type }, data, { inplace: false, insertKeys: true, overwrite: true }));
}

export async function createSmokeItem(type, name, parent = null, data = {}) {
  const itemData = foundry.utils.mergeObject({ name, type }, data, { inplace: false, insertKeys: true, overwrite: true });
  if (parent) return parent.createEmbeddedDocuments('Item', [itemData]).then((items) => items[0]);
  return Item.create(itemData);
}

export async function safeDeleteDocument(doc) {
  if (!doc?.delete) return;
  if (doc.collection?.has && doc.id && !doc.collection.has(doc.id)) return;
  const fixture=doc.documentName==='Actor'&&doc.getFlag('crichtonis','cometQuenchFixture');
  if(doc.documentName==='Actor'){
    await waitForProvisioning(doc.uuid);
    if(doc.type==='character'){const end=Date.now()+8000;while(Date.now()<end&&!doc.getFlag('crichtonis','cometJournals'))await new Promise(r=>setTimeout(r,50));}
    const linked=Array.from(game.journal??[]).filter(j=>j.getFlag('crichtonis','cometActorUuid')===doc.uuid&&['advancementHistory','playerNotes','wmActorAnnex'].includes(j.getFlag('crichtonis','cometJournalKind')));
    for(const j of linked)await safeDeleteDocument(j);
    const assets=Array.from(game.actors??[]).filter(a=>a.getFlag('crichtonis','controlledAssetActor')&&a.getFlag('crichtonis','ownerActorUuid')===doc.uuid);
    for(const a of assets)await safeDeleteDocument(a);
  }
  await doc.delete();
  if (doc.collection?.has?.(doc.id)) throw Error('Fixture cleanup failed: '+doc.uuid);
  if(fixture){const {cleanupFixtureFolders}=await import('./quench-fixtures.mjs');await cleanupFixtureFolders(fixture);}
}

export async function safeCloseApplication(app) {
  if (!app) return;
  try {
    await app.close?.({ force: true });
  } catch (err) {
    try {
      await app.close?.();
    } catch (secondErr) {
      throw new AggregateError([err,secondErr],'Smoke application did not close; preserve fixture for reconciliation.');
    }
  }
}



export function collectionValues(value) {
  if (!value) return [];
  if (Array.isArray(value)) return value.filter(Boolean);
  if (value instanceof Map) return Array.from(value.values()).filter(Boolean);
  if (typeof value.values === 'function') {
    try { return Array.from(value.values()).filter(Boolean); } catch (_) {}
  }
  if (Array.isArray(value.contents)) return value.contents.filter(Boolean);
  if (Array.isArray(value.documents)) return value.documents.filter(Boolean);
  if (value.contents && typeof value.contents.values === 'function') {
    try { return Array.from(value.contents.values()).filter(Boolean); } catch (_) {}
  }
  if (value.documentCollection && typeof value.documentCollection.values === 'function') {
    try { return Array.from(value.documentCollection.values()).filter(Boolean); } catch (_) {}
  }
  if (typeof value[Symbol.iterator] === 'function') {
    try {
      return Array.from(value, (entry) => Array.isArray(entry) && entry.length === 2 ? entry[1] : entry).filter(Boolean);
    } catch (_) {}
  }
  if (typeof value === 'object') return Object.values(value).filter(Boolean);
  return [];
}

export function compactSmokeError(prefix, failures, { limit = 80 } = {}) {
  const shown = failures.slice(0, limit);
  const more = failures.length > limit ? `\n... and ${failures.length - limit} more` : '';
  return `${prefix}:\n${shown.join('\n')}${more}`;
}

export async function templateContains(path, patterns = []) {
  try {
    const response = await fetch(path);
    if (!response.ok) return false;
    const text = await response.text();
    return patterns.every((pattern) => pattern instanceof RegExp ? pattern.test(text) : text.includes(String(pattern)));
  } catch (_) {
    return false;
  }
}

export async function waitForApplicationSelector(app, selectors, { timeoutMs = 8000 } = {}) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const found = queryApplication(app, selectors);
    if (found) return found;
    await new Promise((resolve) => setTimeout(resolve, 75));
  }
  return null;
}

export function indexEntries(index, pack = null) {
  const sources = [index, index?.contents, index?.documents, pack?.index, pack?.index?.contents, pack?.contents, pack?.documents];
  const entries = [];
  for (const source of sources) {
    for (const entry of collectionValues(source)) {
      if (!entry) continue;
      // Compendium index collections sometimes yield Document instances and sometimes plain index rows.
      if (!entries.includes(entry)) entries.push(entry);
    }
    if (entries.length) break;
  }
  return entries;
}
export function packById(packId) {
  const direct = game.packs.get(packId);
  if (direct) return direct;
  const short = String(packId).replace(/^crichtonis\./, '');
  return game.packs.find?.((pack) => pack.collection === packId || pack.collection === short || pack.metadata?.name === short || pack.metadata?.id === short || pack.metadata?.label === short) || null;
}

export async function loadPackDocuments(packId, { limit = 9999 } = {}) {
  const pack = packById(packId);
  if (!pack) throw new Error(`Missing pack: ${packId}`);
  const entries = indexEntries(await pack.getIndex(), pack).slice(0, limit);
  const docs = [];
  if (entries.length) {
    for (const entry of entries) {
      const id = entry?._id || entry?.id;
      if (!id) throw new Error(`Missing document ID in pack ${packId}`);
      const doc = await pack.getDocument(id);
      if (!doc) throw new Error(`Missing live document ${packId}:${id}`);
      docs.push(doc);
    }
  } else if (typeof pack.getDocuments === 'function') {
    docs.push(...collectionValues(await pack.getDocuments()).slice(0, limit));
  }
  if (limit > 0 && !docs.length) throw new Error(`No live documents found in ${packId}`);
  return docs;
}
export function applicationRoot(app) {
  const candidates = [];
  const push = (el) => {
    if (!el) return;
    if (el.jquery && el[0]) el = el[0];
    if (Array.isArray(el) && el[0]) el = el[0];
    if (el?.querySelector || el?.matches) candidates.push(el);
  };

  push(app?.element);
  push(app?.element?.[0]);
  push(app?._element);
  push(app?._element?.[0]);
  push(app?.form);
  push(app?.window?.content);
  push(app?.window?.element);

  const id = app?.id || app?.appId || app?.options?.id || app?.constructor?.DEFAULT_OPTIONS?.id;
  if (id) {
    const escaped = globalThis.CSS?.escape ? CSS.escape(String(id)) : String(id).replace(/[^A-Za-z0-9_-]/g, '\\$&');
    push(document.getElementById(String(id)));
    push(document.querySelector(`[data-appid="${escaped}"], [data-application-id="${escaped}"], .application#${escaped}, .app#${escaped}`));
  }

  const title = app?.title || app?.options?.title || app?.constructor?.DEFAULT_OPTIONS?.window?.title;
  if (title) {
    const windows = Array.from(document.querySelectorAll('.application, .app, section.window-app, foundry-application, form.application'));
    const match = windows.find((el) => String(el.textContent || '').includes(title));
    push(match);
  }


  return candidates.find((el) => el?.isConnected !== false) || candidates[0] || null;
}

export function queryApplication(app, selectors) {
  const roots = [applicationRoot(app), app?.element, app?.element?.[0]].filter(root=>root&&root.isConnected!==false);
  const list = Array.isArray(selectors) ? selectors : [selectors];
  for (const selector of list) {
    if (!selector) continue;
    for (const root of roots) {
      try {
        if (root?.matches?.(selector)) return root;
        const found = root?.querySelector?.(selector);
        if (found) return found;
      } catch (_) {
        // Ignore invalid smoke selectors and continue.
      }
    }
  }
  return null;
}

export function applicationText(app) {
  const root = applicationRoot(app);
  return String(root?.innerText || root?.textContent || '');
}

export async function waitForApplicationRender(app, { timeoutMs = 8000 } = {}) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const root = applicationRoot(app);
    const element = app?.element;
    const rendered = app?.rendered === true && (root?.isConnected === true || element?.isConnected === true || element?.[0]?.isConnected === true);
    if (rendered) return true;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  return false;
}

export async function renderAndClose(app, expect) {
  expect(app, 'application exists').to.exist;
  expect(app.render, 'application has render method').to.be.a('function');
  app.render(true);
  const rendered = await waitForApplicationRender(app, { timeoutMs: 12000 });
  expect(rendered, 'application rendered').to.equal(true);
  await safeCloseApplication(app);
}
