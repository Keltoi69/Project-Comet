export const WIZARD_STEP_ORDER = ["identity", "origins", "kits", "stats", "story", "review"];
export function furthestWizardStep(current,visited){
 return WIZARD_STEP_ORDER[Math.max(0,WIZARD_STEP_ORDER.indexOf(current),WIZARD_STEP_ORDER.indexOf(visited))];
}
export function wizardStepReachable(target,current,visited){
 const i=WIZARD_STEP_ORDER.indexOf(target);return i>=0&&i<=WIZARD_STEP_ORDER.indexOf(furthestWizardStep(current,visited));
}
