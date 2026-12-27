const SHAPE_ALIASES = {
  cone: 'cone', cones: 'cone', spray: 'cone', arc: 'cone', breath: 'cone',
  line: 'line', ray: 'line', beam: 'line', path: 'line', streak: 'line',
  burst: 'burst', blast: 'burst', circle: 'burst', radius: 'burst', explosion: 'burst', sphere: 'burst',
  aura: 'aura', emanation: 'aura', pulse: 'aura', field: 'aura',
  zone: 'zone', area: 'zone', template: 'zone', terrain: 'zone', cloud: 'zone', wall: 'zone',
  multi: 'multi', multitarget: 'multi', 'multi-target': 'multi', selected: 'multi'
};


function clean(value) {
  return String(value ?? '').trim();
}

function lower(value) {
  return clean(value).toLowerCase();
}

function firstNumber(...values) {
  for (const value of values) {
    const match = clean(value).replace(/,/g, '').match(/-?\d+(?:\.\d+)?/);
    if (match) return Number(match[0]);
  }
  return 0;
}

function normalizeShape(value = '') {
  const text = lower(value).replace(/\s+/g, '-');
  if (!text) return '';
  if (SHAPE_ALIASES[text]) return SHAPE_ALIASES[text];
  for (const [needle, shape] of Object.entries(SHAPE_ALIASES)) {
    if (text.includes(needle)) return shape;
  }
  return '';
}

function profileShape(profile = {}) {
  return normalizeShape(profile.templateShape || profile.rangeTemplate || profile.targetClass || profile.resolutionModel);
}

function uniqueActors(actors) {
  const seen = new Set();
  const out = [];
  for (const actor of actors) {
    if (!actor?.id || seen.has(actor.id)) continue;
    seen.add(actor.id);
    out.push(actor);
  }
  return out;
}

function selectedTargetActors() {
  return Array.from(game?.user?.targets ?? [])
    .map(token => token?.actor)
    .filter(Boolean);
}

function getActiveToken(actor) {
  return actor?.getActiveTokens?.()?.[0] ?? actor?.token?.object ?? canvas?.tokens?.controlled?.find(t => t?.actor?.id === actor?.id) ?? null;
}


function sceneUnitsPerPixel() {
  const dim = canvas?.scene?.dimensions ?? {};
  const distance = Number(dim.distance || 5);
  const size = Number(dim.size || canvas?.grid?.size || 100);
  return size > 0 ? distance / size : 1;
}

// Foundry V14 Region shapes use canvas pixels. Match the prior Crichtonis
// targeting geometry, including token rotation (0 faces up).
export function regionShapeForProfile(shape, origin, direction, distance, width, unitsPerPixel) {
  if (![origin.x, origin.y, direction, distance, width, unitsPerPixel].every(Number.isFinite) || distance<=0 || width<=0 || unitsPerPixel<=0) throw Error('Invalid area geometry');
  const x=origin.x,y=origin.y,radius=distance/unitsPerPixel;
  if (shape==='burst'||shape==='aura') return {type:'circle',hole:false,x,y,radius,gridBased:false};
  if (shape==='cone') return {type:'cone',hole:false,x,y,radius,angle:Math.min(360,width),rotation:((direction-90)%360+360)%360,curvature:'round',gridBased:false};
  if (shape!=='line'&&shape!=='zone') throw Error('Unsupported area shape');
  const w=width/unitsPerPixel/2;
  const corners=shape==='line' ? [[0,-w],[radius,-w],[radius,w],[0,w]] : [[-w,-radius/2],[w,-radius/2],[w,radius/2],[-w,radius/2]];
  const points=corners.flatMap(([a,b])=>{const p=rotatePoint(a,b,90-direction);return [x+p.x,y+p.y];});
  return {type:'polygon',hole:false,points};
}
function tokenLevelId(token) {
  const level=token?.document?.level;
  return typeof level==='string'?level:level?.id??null;
}

function tokenCenter(token) {
  return token?.center ?? { x: token?.x ?? token?.document?.x ?? 0, y: token?.y ?? token?.document?.y ?? 0 };
}

function rotatePoint(dx, dy, degrees) {
  const theta = -Number(degrees || 0) * Math.PI / 180;
  const cos = Math.cos(theta);
  const sin = Math.sin(theta);
  return { x: dx * cos - dy * sin, y: dx * sin + dy * cos };
}

function angularDelta(a, b) {
  let delta = ((a - b + 540) % 360) - 180;
  return Math.abs(delta);
}

function dispositionMatches(sourceToken, targetToken, profile = {}) {
  const targetActor = targetToken?.actor;
  if (!targetActor) return false;
  if (targetActor.id === sourceToken?.actor?.id) return lower(profile.targetDisposition || profile.targetClass).includes('self') || profile.areaAffectsAllies;
  const sourceDisposition = Number(sourceToken?.document?.disposition ?? sourceToken?.disposition ?? 0);
  const targetDisposition = Number(targetToken?.document?.disposition ?? targetToken?.disposition ?? 0);
  const sameSide = sourceDisposition && targetDisposition && sourceDisposition === targetDisposition;
  if (sameSide) return !!profile.areaAffectsAllies || lower(profile.targetDisposition).includes('ally');
  return profile.areaAffectsEnemies !== false;
}

export class CrichtonisAreaTemplateService {
  static normalizeShape(value = '') {
    return normalizeShape(value);
  }

  static isAreaProfile(profile = {}) {
    const shape = profileShape(profile);
    return ['cone', 'line', 'burst', 'aura', 'zone'].includes(shape);
  }

  static isMultiTargetProfile(profile = {}) {
    const shape = profileShape(profile);
    const maxTargets = Number(profile.maxTargets || 0);
    return shape === 'multi' || maxTargets > 1 || lower(profile.targetClass).includes('multi');
  }

  static templateDistance(profile = {}) {
    const shape = profileShape(profile);
    const fallback = shape === 'line' ? 30 : shape === 'cone' ? 15 : shape === 'zone' ? 15 : 10;
    return firstNumber(profile.templateDistance, profile.rangeTemplate, profile.range, profile.activation?.range) || fallback;
  }

  static templateWidth(profile = {}) {
    const shape = profileShape(profile);
    if (shape === 'cone') return Number(profile.templateAngle || 53) || 53;
    if (shape === 'line') return firstNumber(profile.templateWidth, profile.width, profile.rangeTemplate) || 5;
    if (shape === 'zone') return firstNumber(profile.templateWidth, profile.width, profile.rangeTemplate) || this.templateDistance(profile);
    return firstNumber(profile.templateWidth, profile.width) || this.templateDistance(profile);
  }

  static maxTargets(profile = {}) {
    const explicit = Number(profile.maxTargets || profile.targetCount || 0);
    if (Number.isFinite(explicit) && explicit > 0) return Math.trunc(explicit);
    return this.isAreaProfile(profile) ? 999 : (this.isMultiTargetProfile(profile) ? 99 : 1);
  }

  static targetActorsForProfile(actor, profile = {}, explicitTargetActor = null) {
    const disposition = lower(profile.targetDisposition || profile.targetClass || 'enemy');
    const shape = profileShape(profile);
    let targets = [];
    if (explicitTargetActor) targets.push(explicitTargetActor);
    if (disposition === 'self' || profile.targetClass === 'self') targets.push(actor);
    targets.push(...selectedTargetActors());
    if (!targets.length && this.isAreaProfile(profile)) targets.push(...this.actorsInArea(actor, profile));
    if (!targets.length && (shape === 'aura' || disposition.includes('self'))) targets.push(actor);
    const max = this.maxTargets(profile);
    return uniqueActors(targets).slice(0, max);
  }


  static actorsInArea(actor, profile = {}) {
    const shape = profileShape(profile);
    if (!['cone', 'line', 'burst', 'aura', 'zone'].includes(shape)) return [];
    const sourceToken = getActiveToken(actor);
    if (!sourceToken || !canvas?.tokens?.placeables) return [];
    const origin = tokenCenter(sourceToken);
    const unitsPerPixel = sceneUnitsPerPixel();
    const maxDistance = this.templateDistance(profile);
    const width = this.templateWidth(profile);
    const direction = Number(sourceToken.document?.rotation ?? sourceToken.rotation ?? 0);
    const angle = shape === 'cone' ? width : Number(profile.templateAngle || 53) || 53;
    const candidates = [];
    for (const token of canvas.tokens.placeables) {
      if (!token?.actor || !dispositionMatches(sourceToken, token, profile)) continue;
      // No automatic cross-level or vertical targeting; WM can select explicitly.
      if (tokenLevelId(sourceToken)!==tokenLevelId(token) || Number(sourceToken.document?.elevation??0)!==Number(token.document?.elevation??0)) continue;
      const center = tokenCenter(token);
      const dx = center.x - origin.x;
      const dy = center.y - origin.y;
      const distance = Math.hypot(dx, dy) * unitsPerPixel;
      let inside = false;
      if (shape === 'burst' || shape === 'aura') inside = distance <= maxDistance;
      else if (shape === 'cone') {
        const tokenAngle = Math.atan2(dy, dx) * 180 / Math.PI + 90;
        inside = distance <= maxDistance && angularDelta(tokenAngle, direction) <= angle / 2;
      }
      else if (shape === 'line') {
        const local = rotatePoint(dx, dy, direction - 90);
        inside = local.x >= 0 && (local.x * unitsPerPixel) <= maxDistance && Math.abs(local.y * unitsPerPixel) <= width / 2;
      }
      else if (shape === 'zone') {
        const local = rotatePoint(dx, dy, direction - 90);
        inside = Math.abs(local.x * unitsPerPixel) <= width / 2 && Math.abs(local.y * unitsPerPixel) <= maxDistance / 2;
      }
      if (inside) candidates.push(token.actor);
    }
    return uniqueActors(candidates).slice(0, this.maxTargets(profile));
  }

  static templateSummary(profile = {}) {
    const shape = profileShape(profile) || 'single target';
    if (shape === 'multi') return `multi-target; up to ${this.maxTargets(profile)} selected targets`;
    if (!this.isAreaProfile(profile)) return 'single selected target';
    return `${shape}; ${this.templateDistance(profile)} ft ${shape === 'line' ? `x ${this.templateWidth(profile)} ft` : shape === 'cone' ? `cone angle ${this.templateWidth(profile)} degrees` : 'radius/side'}`;
  }

  static async createAreaRegion(actor, item, profile = {}) {
    const shape = profileShape(profile);
    if (!['cone','line','burst','aura','zone'].includes(shape)) return null;
    const scene=globalThis.canvas?.scene;
    const token=getActiveToken(actor);
    if (!scene?.createEmbeddedDocuments || !token) return null;
    const cls=CONFIG.Region?.documentClass;
    if (!cls?.canUserCreate?.(game.user)) {
      ui.notifications?.info?.('WasteMaster placement of the area Region required.');
      return null;
    }
    const direction=Number(token.document?.rotation??0),origin=tokenCenter(token);
    const level=tokenLevelId(token);
    const color=clean(profile.templateColor)||String(game.user.color||'#ff6400');
    const regionData={
      name:item?.name||'Crichtonis Area',
      color,
      displayMeasurements:true,highlightMode:'shapes',
      ...(level?{levels:[level]}:{}),
      shapes:[regionShapeForProfile(shape,origin,direction,this.templateDistance(profile),this.templateWidth(profile),sceneUnitsPerPixel())],
      flags:{crichtonis:{actorId:actor?.id??'',itemId:item?.id??'',itemName:item?.name??'',shape,profile:foundry.utils.deepClone(profile)}}
    };
    try {
      const [region]=await scene.createEmbeddedDocuments('Region',[regionData]);
      return region??null;
    } catch(error) {
      console.warn('Crichtonis | Region placement requires WM review',error);
      ui.notifications?.warn?.('Area Region was not placed; verify geometry and resolve manually.');
      return null;
    }
  }
}
