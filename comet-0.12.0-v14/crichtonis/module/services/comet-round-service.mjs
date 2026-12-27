import { showCricDialog } from '../utils/dialog-v14.mjs';
// D10/D22/D29: explicit round accounting, independent of initiative order.
import { CrichtonisMovementService } from './movement-service.mjs';
export function roundLedger(previous, encounter, round, allowance) {
  const same = previous?.encounter === encounter && previous?.round === round;
  const spent = same ? Math.max(0, Number(previous.spent)||0) : 0;
  return { encounter, round, spent, allowance, remaining:Math.max(0,allowance-spent) };
}
export function spendDistance(state, distance) {
  if (!Number.isFinite(distance) || distance < 0 || distance > state.remaining) throw Error('Movement exceeds current round allowance.');
  return {...state,spent:state.spent+distance,remaining:state.remaining-distance};
}
export class CometRoundService {
 static current(actor, combat=game.combat) {
  if (!combat?.id || !Number.isInteger(combat.round) || combat.round<1) throw Error('An active encounter round is required.');
  const movement=CrichtonisMovementService.calculate(actor);
  const override=actor.getFlag?.('crichtonis','tacticalAllowance');
  if ((movement.requiresWM || movement.tacticalRideNeedsWM) && !(Number.isFinite(override)&&override>=0)) throw Error('WM must confirm a tactical allowance.');
  const base=Number.isFinite(override)&&override>=0?override:movement.effectiveSpeed;
  const temporal=actor.getFlag?.('crichtonis','cometTemporalMovement');
  return roundLedger(actor.getFlag?.('crichtonis','roundMovement'),combat.id,combat.round,temporal?.encounter===combat.id&&temporal.active&&temporal.round===combat.round?Math.floor(base/2):base);
 }
 static async spend(actor,distance,{dodge=false}={}) {
  if (!game.user?.isGM && !actor.isOwner) throw Error('Movement ledger permission denied.');
  const state=this.current(actor);
  if(dodge && distance>Math.floor(state.allowance/2))throw Error('Dodge movement exceeds half tactical speed.');
  const updated=spendDistance(state,distance);
  await actor.setFlag('crichtonis','roundMovement',updated);return updated;
 }
 static async openDialog() {
  if(!game.user?.isGM)return;
  const actor=canvas.tokens.controlled[0]?.actor;
  if(!actor)return ui.notifications.warn('Select a token before recording movement.');
  let state;try{state=this.current(actor)}catch(e){return ui.notifications.warn(e.message)}
  const val=await new Promise(resolve=>showCricDialog({title:'Record tactical movement',content:`<form><p>Round ${state.round}: ${state.remaining} ft remain from ${state.allowance} ft. Record actual approved path length (including terrain costs).</p><label>Feet <input name="distance" type="number" min="0" max="${state.remaining}" value="0"></label></form>`,buttons:{ok:{label:'Record',callback:h=>resolve(Number((h[0]??h).querySelector('[name=distance]').value))},cancel:{label:'Cancel',callback:()=>resolve(null)}},close:()=>resolve(null)}));
  if(val!==null)try{await this.spend(actor,val)}catch(e){ui.notifications.warn(e.message)}
 }
}
