const MODULE_ID = 'crichtonis';

function safe(value = '') { return foundry.utils.escapeHTML(String(value ?? '')); }
function actorName(actor) { return actor?.name || 'Vehicle'; }

export class CrichtonisVehicleCombatService {
  static actionDefinitions(actor = null) {
    const vehicleType = String(actor?.system?.vehicle?.vehicleType || actor?.system?.asset?.subtype || 'vehicle');
    const fuel = String(actor?.system?.vehicle?.fuel || actor?.system?.assetSystems?.fuelGemUuid || 'fuel/gem core');
    return [
      { id: 'movement', label: 'Vehicle Movement', attribute: 'precision', difficulty: 2, note: `Use handling, terrain, crew readiness, and ${vehicleType} speed to resolve movement.` },
      { id: 'chase', label: 'Chase / Pursuit', attribute: 'precision', difficulty: 4, note: 'Compare speed, terrain tags, cargo load, and rider/pilot control. Apply penalties if overburdened.' },
      { id: 'ramming', label: 'Ramming / Impact', attribute: 'power', difficulty: 4, note: 'Resolve impact against frame/controls/propulsion and occupants. Cargo may shift or spill.' },
      { id: 'mountedWeapon', label: 'Mounted Weapon / Hardpoint', attribute: 'precision', difficulty: 3, note: 'Use mounted weapon profile, hardpoint notes, crew position, and current speed.' },
      { id: 'gemExhaust', label: 'Gem Exhaust / Fuel Effect', attribute: 'mind', difficulty: 3, note: `Trigger or adjudicate the contextual vehicle gem/fuel effect from ${fuel}.` },
      { id: 'cargoHazard', label: 'Cargo / Crew Hazard', attribute: 'resistance', difficulty: 3, note: 'Check passengers, strapped cargo, overburdened penalties, and container integrity.' },
      { id: 'breakdown', label: 'Breakdown / Field Repair', attribute: 'mind', difficulty: 4, note: 'Use Mechanic/Scrapper tools, module condition, frame/engine/control damage, and available materials.' }
    ];
  }

  static actionById(id, actor = null) {
    return this.actionDefinitions(actor).find(a => a.id === id) ?? this.actionDefinitions(actor)[0];
  }

  static async resolveVehicleAction(actor, actionId, options = {}) {
    if (!actor?.flipCheck) return null;
    const action = this.actionById(actionId, actor);
    const roll = actor.flipCheck(action.attribute, action.difficulty, Number(options.skillRank || 0), { context: { type: 'vehicle-combat', tags: ['vehicle', action.id, action.attribute], forceFlip: true } });
    const consequences = [];
    const components = actor.system?.assetSystems?.components ?? [];
    if (action.id === 'ramming' && roll.pass) consequences.push('Apply ramming damage to the target and to the vehicle frame/controls if the WM rules the impact severe.');
    if (action.id === 'breakdown') consequences.push(roll.pass ? 'Breakdown stabilized or repaired enough for continued use.' : 'Breakdown worsens; mark a component damaged or disabled.');
    if (action.id === 'cargoHazard') consequences.push(roll.pass ? 'Cargo/crew remain stable.' : 'Cargo shifts, passengers are endangered, or a container/component is damaged.');
    return { action, roll, components, consequences };
  }


  static async postVehicleActionCard(actor, actionId, options = {}) {
    if (!actor) return null;
    const action = this.actionById(actionId, actor);
    const content = `<div class="cric-chat-card cric-vehicle-action-card" data-vehicle-action="${safe(action.id)}" data-actor-uuid="${safe(actor.uuid)}">
      <h3>${safe(action.label)}</h3>
      <p><strong>Vehicle:</strong> ${safe(actorName(actor))}</p>
      <p><strong>Suggested flip:</strong> ${safe(action.attribute)} vs difficulty ${safe(action.difficulty)}</p>
      <p>${safe(action.note)}</p>
      <p class="hint">WM/Assistant GM should apply cargo, crew, component damage, terrain, mounted occupation benefits, and gem-context effects before resolving. Use the Resolve button for semi-automated flip guidance.</p>
      <button type="button" data-cric-workflow-action="vehicleActionResolve" data-cric-vehicle-action-resolve="${safe(action.id)}" data-actor-uuid="${safe(actor.uuid)}">Resolve Vehicle Action</button>
    </div>`;
    return ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content, flags: { [MODULE_ID]: { vehicleAction: { actorUuid: actor.uuid, actionId: action.id, difficulty: action.difficulty, attribute: action.attribute } }, crichtonis: { vehicleAction: { actorUuid: actor.uuid, actionId: action.id, difficulty: action.difficulty, attribute: action.attribute } } } });
  }
}