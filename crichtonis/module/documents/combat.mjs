import {npcProfileIssue} from '../services/comet-npc-profile.mjs';
import {receiptFor} from '../ui/comet-coin-renderer.mjs';
import { CrichtonisCombatService } from '../services/combat-service.mjs';
import { flipCoins } from '../dice/coin-roller.mjs';

// Native tracker roll-all, roll-NPC, and individual roll all delegate here.
// Reject formula overrides rather than accidentally using core dice initiative.
export class CrichtonisCombat extends foundry.documents.Combat {
  prepareDerivedData() {
    super.prepareDerivedData();
    this.initializeTurnState();
  }
  initializeTurnState() {
    this.turns ??= [];
    this.current ??= this._getCurrentState();
    this.previous ??= {...this.current};
  }
  _onCreate(data,options,userId) {
    this.initializeTurnState();
    super._onCreate(data,options,userId);
  }
  async _manageTurnEvents() {
    if (!this.combatants.size) return;
    return super._manageTurnEvents();
  }
  async startCombat() {
    if (!this.combatants.size) {
      ui.notifications.warn("Add at least one combatant before starting the encounter.");
      return this;
    }
    return super.startCombat();
  }
  async rollInitiative(ids, {formula=null, updateTurn=true, messageMode=null}={}) {
    if (formula && formula!=='0') {
      ui.notifications?.warn?.('Crichtonis initiative uses coins, not a dice formula.');
      return this;
    }
    const currentId=this.combatant?.id, changes=[], rows=[];
    for (const id of new Set(Array.isArray(ids)?ids:[ids])) {
      const c=this.combatants.get(id);
      if (!c?.actor?.flipCheck || (!game.user.isGM&&!c.isOwner) || c.initiative!=null) continue;
      const issue=npcProfileIssue(c.actor);if(issue){ui.notifications.warn(c.name+': '+issue);continue;}
      const result=CrichtonisCombatService.initiativeCheck(c.actor);
      // Values are recorded separately, without modifying the initiative total.
      changes.push({_id:c.id,initiative:result.initiative,
        'flags.crichtonis.initiativePrecision':result.precision});
      const name=foundry.utils.escapeHTML(c.name??c.actor.name);
      rows.push({hidden:c.hidden,name,result});
    }
    if(!changes.length)return this;
    // Assign a real tie coin only where both initiative and Precision tie.
    // Native owner-only rolls cannot update other combatants; remaining exact
    // ties are explicitly left to WM instead of fabricating extra initiative.
    const changedById=new Map(changes.map(c=>[c._id,c]));
    const groups=new Map();
    for(const c of this.combatants.values()) {
      const pending=changedById.get(c.id);
      const i=pending?.initiative??c.initiative;
      const p=pending?.['flags.crichtonis.initiativePrecision']??c.getFlag?.('crichtonis','initiativePrecision');
      if(!Number.isFinite(i)||!Number.isFinite(p))continue;
      const key=i+':'+p;const group=groups.get(key)??[];group.push(c);groups.set(key,group);
    }
    for(const group of groups.values()){
      if(group.length<2||!group.some(c=>changedById.has(c.id)))continue;
      if(game.user.isGM && group.length===2 && group.every(c=>changedById.has(c.id))){
        const coin=flipCoins(1).successes;
        changedById.get(group[0].id)['flags.crichtonis.initiativeCoin']=coin;
        changedById.get(group[1].id)['flags.crichtonis.initiativeCoin']=1-coin;
      }else ui.notifications?.info?.('Exact initiative and Precision tie: WasteMaster resolves by coin flip or approved override.');
    }
    await this.updateEmbeddedDocuments('Combatant',changes);
    if(updateTurn&&currentId&&this.turn!=null) {
      const turn=this.turns.findIndex(c=>c.id===currentId);
      if(turn>=0&&turn!==this.turn)await this.update({turn},{crichtonisInitiativeReorder:true});
    }
    // Do not disclose hidden combatants; no unsourced re-roll or numeric bonus.
    for(const {hidden,name,result} of rows) {
      const msg={
        flags:{crichtonis:{coinVisualReceipt:receiptFor(result.roll,'Initiative')}},
        content:`<p><strong>${name}</strong>: initiative ${result.initiative} (Precision ${result.precision}, ${result.roll.successes} actual coin successes). Exact remaining ties: WM review.</p>`
      };
      if(hidden)msg.whisper=game.users.filter(u=>u.isGM).map(u=>u.id);
      else ChatMessage.applyMode(msg,messageMode??undefined);
      await ChatMessage.create(msg);
    }
    return this;
  }
  _sortCombatants(a,b) {
    if (a.initiative!=null && b.initiative!=null && a.initiative===b.initiative) {
      const pa=a.getFlag('crichtonis','initiativePrecision'),pb=b.getFlag('crichtonis','initiativePrecision');
      if(Number.isFinite(pa)&&Number.isFinite(pb)&&pa!==pb)return pb-pa;
      const ca=a.getFlag('crichtonis','initiativeCoin'),cb=b.getFlag('crichtonis','initiativeCoin');
      if(Number.isFinite(ca)&&Number.isFinite(cb)&&ca!==cb)return cb-ca;
    }
    return super._sortCombatants(a,b);
  }
}
