import {flipCoins} from '../dice/coin-roller.mjs';
import {receiptFor} from './comet-coin-renderer.mjs';
export function validateManualFlips(count,target){
 const n=Number(count),t=target===''||target==null?null:Number(target);
 if(!Number.isSafeInteger(n)||n<1||n>100)throw Error('Choose 1–100 coins.');
 if(t!==null&&(!Number.isSafeInteger(t)||t<0||t>100))throw Error('Enter a required number of heads from 0–100, or leave it blank.');
 return {n,t};
}
export async function manualCoinFlip(count,target,mode){
 const {n,t}=validateManualFlips(count,target),roll=flipCoins(n),receipt=receiptFor(roll,'Manual coin flip');
 const speaker=ChatMessage.getSpeaker(),data={speaker,content:'<div class="cric-chat-card"><h3>Manual coin flip</h3><p>'+n+' coins · <strong>'+roll.successes+' heads</strong> · '+(n-roll.successes)+' tails</p><p>'+roll.flips.map(f=>f?'H':'T').join(' ')+'</p>'+(t===null?'':'<p>Required heads: '+t+' · '+(roll.successes>=t?'Success':'Failure')+'</p>')+'<p class="hint">Raw flips only; no automatic Actor or item effects.</p></div>',flags:{crichtonis:{manualFlip:true,coinVisualReceipt:receipt}}};
 if(typeof ChatMessage.applyMode!=='function')throw Error('Foundry message visibility API unavailable.');
 return ChatMessage.create(ChatMessage.applyMode(data,mode||undefined)??data);
}
export function renderFlipBar(app,html){
 const root=html?.querySelector?html:html?.[0];if(!root||root.querySelector('.comet-manual-flip'))return;
 const form=root.matches?.('#chat-form')?root:root.querySelector('#chat-form')??(/chat/i.test(app?.id??app?.constructor?.name??'')?root.querySelector('form'):null);
 if(!form)return;
 const bar=document.createElement('div');bar.className='comet-manual-flip';
 bar.innerHTML='<label>Coins<input type="number" class="comet-flip-count" aria-label="Number of coins" value="3" min="1" max="100" step="1"></label><label>Required heads<input type="number" class="comet-flip-target" min="0" max="100" step="1" placeholder="Optional"></label><label>Visibility<select class="comet-flip-mode"><option value="">Chat default</option><option value="public">Public</option><option value="gm">WasteMaster</option><option value="blind">Blind</option><option value="self">Self</option></select></label><button type="button" class="comet-flip-submit"><i class="fas fa-coins"></i> Flip</button>';
 form.prepend(bar);const btn=bar.querySelector('button');
 bar.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.matches('input')){e.preventDefault();btn.click();}});
 btn.addEventListener('click',async()=>{if(btn.disabled)return;btn.disabled=true;try{await manualCoinFlip(bar.querySelector('.comet-flip-count').value,bar.querySelector('.comet-flip-target').value,bar.querySelector('.comet-flip-mode').value);}catch(e){ui.notifications.warn(e.message);}finally{btn.disabled=false;}});
}
export function applySettingsScroll(app,html){
 if(app!==game.settings?.sheet&&!/SettingsConfig/i.test(app?.constructor?.name??''))return;
 const root=html?.querySelector?html:html?.[0]??app.element;if(!root?.querySelector)return;
 const panel=root.querySelector('[data-application-part="main"] .scrollable')??root.querySelector('.tab[data-tab="system"],section[data-tab="system"],[data-tab="system"][data-group="categories"]:not(a):not(button)');
 if(panel){panel.classList.add('comet-settings-scroll');const windowContent=panel.closest('.window-content');windowContent?.classList.add('comet-settings-window');}
}
let registered=false;
export function registerChatTools(){
 if(registered)return;registered=true;
 Hooks.on('renderChatLog',renderFlipBar);
 Hooks.on('renderApplicationV2',(app,html)=>{if(/chat/i.test(app?.id??app?.constructor?.name??''))renderFlipBar(app,html);applySettingsScroll(app,html);});
 Hooks.on('renderSettingsConfig',applySettingsScroll);
}
