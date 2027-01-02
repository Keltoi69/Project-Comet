export function validateCrichtonisCraftingPlan(plan = {}, actor = null) {
  const errors = [];
  const sourceItemUuid = String(plan.sourceItemUuid || plan.sourceUuid || plan.field0 || '').trim();
  const consumedMaterials = String(plan.consumedMaterials || plan.materials || plan.field1 || '').trim();
  const difficulty = Number(plan.difficulty ?? plan.successTarget ?? plan.field2 ?? 0);
  const workflowType = String(plan.workflowType || plan.craftingWorkflowType || 'genericCraft').trim();
  if (!sourceItemUuid) errors.push('Source item UUID/name is required.');
  if (!consumedMaterials) errors.push('Consumed materials are required.');
  if (!Number.isFinite(difficulty) || difficulty < 1) errors.push('Difficulty/success target must be a positive number.');
  if (!['mechanicRepair','mechanicSocketing','spellbrandInscription','spellbrandPrintPlate','genericCraft'].includes(workflowType)) errors.push(`Unknown crafting workflow type: ${workflowType}`);
  return { ok: errors.length === 0, errors, normalized: { sourceItemUuid, consumedMaterials, difficulty, workflowType, gmMaterialRemovalReminder: 'GM/Assistant GM must remove consumed materials before adding or finalizing crafted items.' } };
}
