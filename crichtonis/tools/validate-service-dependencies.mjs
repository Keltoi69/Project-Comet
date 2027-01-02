// Static ESM graph gate. Include re-exports and side-effect imports; lazy imports are
// deliberately outside the initialization graph. No Foundry globals or packages required.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
function walk(dir){return fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(dir,e.name)):[path.join(dir,e.name)]);}
const files=[path.join(root,'crichtonis.mjs'),...walk(path.join(root,'module')).filter(p=>p.endsWith('.mjs'))];
const allowed=new Set(files);
const graph=new Map(files.map(f=>[f,[...fs.readFileSync(f,'utf8').matchAll(/(?:\bfrom\s*|^\s*import\s*)['"]([^'"]+)['"]/gm)].map(m=>path.resolve(path.dirname(f),m[1])).filter(p=>allowed.has(p))]));
let index=0;const indices=new Map(),low=new Map(),stack=[],onStack=new Set(),cycles=[];
function visit(v){
 indices.set(v,index);low.set(v,index++);stack.push(v);onStack.add(v);
 for(const w of graph.get(v)){
  if(!indices.has(w)){visit(w);low.set(v,Math.min(low.get(v),low.get(w)));}
  else if(onStack.has(w))low.set(v,Math.min(low.get(v),indices.get(w)));
 }
 if(low.get(v)===indices.get(v)){
  const component=[];let w;do{w=stack.pop();onStack.delete(w);component.push(w);}while(w!==v);
  if(component.length>1||graph.get(v).includes(v))cycles.push(component.map(p=>path.relative(root,p)).sort());
 }
}
for(const f of files)if(!indices.has(f))visit(f);
console.log(JSON.stringify({modules:files.length,staticEdges:[...graph.values()].reduce((n,a)=>n+a.length,0),cyclicComponents:cycles},null,2));
assert.equal(cycles.length,0,'Static ESM dependency cycles remain');
