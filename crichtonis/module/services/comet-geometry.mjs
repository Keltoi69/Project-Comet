// D23/D28: purely geometric applicability, never a new Block or damage formula.
const EPS=1e-7;
const cross=(a,b)=>a.x*b.y-a.y*b.x;
const sub=(a,b)=>({x:a.x-b.x,y:a.y-b.y});
const near=(a,b)=>Math.abs(a-b)<EPS;
export function parseVertices(text){
 const rows=String(text??'').trim().split(/[;\n]+/).filter(Boolean).map(r=>r.trim().split(/[,\s]+/).map(Number));
 if(rows.some(r=>r.length!==2||!r.every(Number.isFinite)))throw Error('Enter each vertex as x,y, separated by semicolons.');
 return rows.map(([x,y])=>({x,y}));
}
export function rotatePoints(points,origin,angle=0){
 const r=angle*Math.PI/180,c=Math.cos(r),s=Math.sin(r);
 return points.map(p=>({x:origin.x+(p.x-origin.x)*c-(p.y-origin.y)*s,y:origin.y+(p.x-origin.x)*s+(p.y-origin.y)*c}));
}
export function polygonFor(layer){
 if(Array.isArray(layer.vertices)&&layer.vertices.length>=3)return layer.vertices.map(p=>({x:Number(p.x),y:Number(p.y)}));
 const {x,y,width:w,height:h}=layer;
 if(![x,y,w,h].every(Number.isFinite)||w<=0||h<=0)return [];
 return rotatePoints([{x,y},{x:x+w,y},{x:x+w,y:y+h},{x,y:y+h}],{x:x+w/2,y:y+h/2},Number(layer.rotation??0));
}
function edgeCross(a,b,c,d){
 const v=sub(b,a),w=sub(d,c),den=cross(v,w);
 if(Math.abs(den)<EPS)return null;
 const r=sub(c,a),t=cross(r,w)/den,u=cross(r,v)/den;
 return t>=-EPS&&t<=1+EPS&&u>=-EPS&&u<=1+EPS?Math.max(0,Math.min(1,t)):null;
}
export function pointInPolygon(p,poly){
 let inside=false;
 for(let i=0,j=poly.length-1;i<poly.length;j=i++){
  const a=poly[j],b=poly[i],v=sub(b,a),u=sub(p,a);
  if(Math.abs(cross(v,u))<EPS&&p.x>=Math.min(a.x,b.x)-EPS&&p.x<=Math.max(a.x,b.x)+EPS&&p.y>=Math.min(a.y,b.y)-EPS&&p.y<=Math.max(a.y,b.y)+EPS)return 'boundary';
  if((a.y>p.y)!==(b.y>p.y)&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)inside=!inside;
 }
 return inside?'inside':'outside';
}
export function validatePolygon(poly){
 if(!Array.isArray(poly)||poly.length<3||poly.length>128||poly.some(p=>![p.x,p.y].every(Number.isFinite)))throw Error('Cover needs 3–128 finite vertices.');
 const distinct=new Set(poly.map(p=>p.x+','+p.y));if(distinct.size!==poly.length)throw Error('Polygon contains duplicate vertices.');
 let area=0;for(let i=0;i<poly.length;i++)area+=cross(poly[i],poly[(i+1)%poly.length]);
 if(Math.abs(area)<EPS)throw Error('Polygon area must be positive.');
 for(let i=0;i<poly.length;i++)for(let j=i+1;j<poly.length;j++){
  if(j===i+1||i===0&&j===poly.length-1)continue;
  const a=poly[i],b=poly[(i+1)%poly.length],c=poly[j],d=poly[(j+1)%poly.length];
  const hit=edgeCross(a,b,c,d);
  const on=(p,q,r)=>Math.abs(cross(sub(r,q),sub(p,q)))<EPS&&p.x>=Math.min(q.x,r.x)-EPS&&p.x<=Math.max(q.x,r.x)+EPS&&p.y>=Math.min(q.y,r.y)-EPS&&p.y<=Math.max(q.y,r.y)+EPS;
  if(hit!==null||on(a,c,d)||on(b,c,d))throw Error('Self-intersecting polygons are not supported.');
 }
 return poly;
}
export function drawingPolygon(d){
 if(!d)return null;
 const {x,y,rotation=0}=d,s=d.shape??{},w=Number(s.width),h=Number(s.height);
 if(![x,y,w,h,rotation].every(Number.isFinite)||w<=0||h<=0)throw Error('Drawing has invalid bounds.');
 if(!['p','r','polygon','rectangle'].includes(String(s.type)))throw Error('Use a native rectangle or polygon drawing, not a freehand or ellipse drawing.');
 let local;
 if(['p','polygon'].includes(s.type)){
  const a=s.points??[];if(!Array.isArray(a)||a.length%2)throw Error('Drawing polygon points are invalid.');
  local=[];for(let i=0;i<a.length;i+=2)local.push({x:x+Number(a[i]),y:y+Number(a[i+1])});
  if(local.length>3&&local[0].x===local.at(-1).x&&local[0].y===local.at(-1).y)local.pop();
 }else local=[{x,y},{x:x+w,y},{x:x+w,y:y+h},{x,y:y+h}];
 return validatePolygon(rotatePoints(local,{x:x+w/2,y:y+h/2},rotation));
}
export function coverIntersection(a,b,layer,{level=null}={}){
 if(!a||!b||![a.x,a.y,b.x,b.y].every(Number.isFinite))return {t:null,ambiguous:true};
 if(layer.level&&level&&layer.level!==level)return {t:null,ambiguous:false};
 const poly=polygonFor(layer);
 if(poly.length<3)return {t:null,ambiguous:true};
 const s=pointInPolygon(a,poly),e=pointInPolygon(b,poly);
 // Endpoint inside footprint or on edge: not automatically a qualifying barrier.
 if(s!=='outside'||e!=='outside')return {t:null,ambiguous:true};
 const hits=[0,1];
 for(let i=0;i<poly.length;i++){const t=edgeCross(a,b,poly[i],poly[(i+1)%poly.length]);if(t!==null)hits.push(t)}
 const ts=[...hits].sort((x,y)=>x-y).filter((v,i,arr)=>i===0||!near(v,arr[i-1]));
 const az=Number(a.z??0),bz=Number(b.z??0),bottom=layer.bottom==null?null:Number(layer.bottom),top=layer.top==null?null:Number(layer.top);
 for(let i=0;i<ts.length-1;i++){
  const lo=ts[i],hi=ts[i+1],mid=(lo+hi)/2,p={x:a.x+(b.x-a.x)*mid,y:a.y+(b.y-a.y)*mid};
  if(pointInPolygon(p,poly)!=='inside')continue;
  if(layer.facing!=null){
   // 0 is map north; clockwise angles. Protected side is the explicit incoming direction.
   const bearing=(Math.atan2(a.x-b.x,-(a.y-b.y))*180/Math.PI+360)%360,delta=Math.abs(((bearing-Number(layer.facing)+540)%360)-180);
   if(delta>Number(layer.arc??180)/2+EPS)continue;
  }
  if(a.level&&b.level&&a.level!==b.level)return {t:null,ambiguous:true};
  if(!Number.isFinite(az)||!Number.isFinite(bz))return {t:null,ambiguous:true};
  if(bottom===null||top===null){if(!near(az,bz))return {t:null,ambiguous:true};return {t:lo,ambiguous:false}}
  if(near(az,bz)){if(az>=bottom-EPS&&az<=top+EPS)return {t:lo,ambiguous:false};continue}
  const u=(bottom-az)/(bz-az),v=(top-az)/(bz-az),entry=Math.max(lo,Math.min(u,v)),exit=Math.min(hi,Math.max(u,v));
  if(entry<=exit+EPS)return {t:entry,ambiguous:false};
 }
 // Glancing/tangent rays never automatically spend HP.
 return {t:null,ambiguous:false};
}
export function validateGeometry(layer){
 validatePolygon(polygonFor(layer));
 const hasBounds=layer.bottom!=null||layer.top!=null;
 if(hasBounds&&(!Number.isFinite(layer.bottom)||!Number.isFinite(layer.top)||layer.bottom>layer.top))throw Error('Specify both valid height bounds in scene elevation units.');
 if(layer.facing!=null&&(!Number.isFinite(layer.facing)||layer.facing<0||layer.facing>=360||!Number.isFinite(layer.arc)||layer.arc<=0||layer.arc>360))throw Error('Facing must be 0–359.999 with an arc greater than zero and at most 360.');
 return layer;
}
