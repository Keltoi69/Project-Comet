import { confirmCricDialog } from '../utils/dialog-v14.mjs';
// D40a, D137a–c and individually approved D137e profiles.
import { CrichtonisWoundService } from './wound-service.mjs';
export function naturalDamage(power,form,size) {
 if(!Number.isFinite(power)||power<0||!['small','ordinary','large','massive'].includes(size)||!['Bite','Body Slam','Claws','Horns/Tusks','Stinger'].includes(form)) throw Error('Unconfirmed natural attack profile.');
 return Math.max(1,Math.max(1,Math.floor(power/3))+1+({small:-1,ordinary:0,large:1,massive:2}[size]));
}
export async function confirmedNaturalDamage(actor,item){
 const p=item.flags?.crichtonis?.cometNatural;if(!p)return undefined;
 if(!game.user?.isGM){ui.notifications.warn('WasteMaster must confirm natural weapon anatomy and reach.');return null}
 if(!await confirmCricDialog({title:item.name,content:'<p>Confirm the authorized attacking anatomy, size, physical eligibility, Reach and one main action. A secondary effect is a separate approved profile; no automatic condition.</p>'}))return null;
 return naturalDamage(CrichtonisWoundService.effectiveAttribute(actor,'power'),p.form,p.size);
}
