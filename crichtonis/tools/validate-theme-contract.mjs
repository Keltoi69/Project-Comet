// Node-only smoke of actual theme settings plumbing (not a browser layout test).
import assert from 'node:assert/strict';
import {registerThemeSettings,applyThemeSettings} from '../module/ui/theme-manager.mjs';
import {COMET_THEMES} from '../module/ui/comet-theme-presets.mjs';
const style=()=>{const values=new Map();return {setProperty:(k,v)=>values.set(k,v),getPropertyValue:k=>values.get(k)};};
globalThis.document={documentElement:{style:style(),dataset:{}},body:{style:style()},querySelectorAll:()=>[]};
const settings=new Map(), specs=new Map();
globalThis.game={settings:{register:(_scope,key,spec)=>{settings.set(key,spec.default);specs.set(key,spec)},get:(_scope,key)=>settings.get(key)}};
registerThemeSettings();
const set=(k,v)=>{settings.set(k,v);specs.get(k).onChange();};
for(const [key,theme] of Object.entries(COMET_THEMES)){
 set('preset',key);
 for(const target of [document.documentElement,document.body]){
  assert.equal(target.style.getPropertyValue('--crichtonis-sheet-bg'),theme.bg);
  assert.equal(target.style.getPropertyValue('--cric-accent'),theme.accent);
 }
 assert.equal(document.documentElement.dataset.crichtonisThemePreset,key);
}
set('preset','lost');set('accent','#123456');set('customThemeOverrides',true);assert.equal(document.body.style.getPropertyValue('--cric-accent'),'#123456');
set('customThemeOverrides',false);assert.equal(document.body.style.getPropertyValue('--cric-accent'),COMET_THEMES.lost.accent);
set('themeTextures',false);assert.equal(document.documentElement.dataset.crichtonisThemeTexture,'false');
set('density','compact');assert.equal(document.body.style.getPropertyValue('--crichtonis-density-scale'),'0.88');
set('tabWidth',200);assert.equal(document.body.style.getPropertyValue('--cric-tab-width'),'200px');
set('preset','wasteland');assert.equal(document.documentElement.dataset.crichtonisThemePreset,'wasteland');
console.log('PASS: all five society theme tokens on root and body; override, texture, density, tab-width and legacy reset contracts. Native appearance remains unverified.');
