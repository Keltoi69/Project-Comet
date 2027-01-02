// Original proposed theme palette. Pure presentation; no connection to character Society.
export const COMET_THEMES = Object.freeze({
 degenerate:{label:'The Degenerates',canonical:'The Degenerates',source:'CR 38',material:'Oxidized alloy / circuit tracks',motif:'circuit',bg:'#101C20',panel:'#1B2B30',alt:'#253A3F',border:'#58777C',accent:'#A1F1E4',accentText:'#102326',text:'#EFF7F4',muted:'#B5CCCC',coin:'#788D92',coinLight:'#DBE6DE',coinDark:'#354F53',heading:'Trebuchet MS, Arial, sans-serif',body:'Segoe UI, Arial, sans-serif'},
 lost:{label:'The Lost',canonical:'The Lost',source:'CR 36',material:'Gold and lapis / star and arch',motif:'comet',bg:'#101C31',panel:'#1C2D47',alt:'#243B53',border:'#957A4B',accent:'#FFE1A0',accentText:'#1E2430',text:'#FFF4D7',muted:'#D4DFEA',coin:'#25496D',coinLight:'#F8DEA0',coinDark:'#142840',heading:'Georgia, Times New Roman, serif',body:'Segoe UI, Arial, sans-serif'},
 wild:{wear:false,label:'The Wild Ones',canonical:'The Wild Ones',source:'CR 44',material:'Fresh carved wood and copper / branching thorn',motif:'thorn',bg:'#1D2318',panel:'#2B3426',alt:'#394532',border:'#6E7755',accent:'#E3EDAF',accentText:'#212A19',text:'#F4ECCD',muted:'#BAC496',coin:'#8C7351',coinLight:'#E1C8A5',coinDark:'#4D3B29',heading:'Georgia, Times New Roman, serif',body:'Segoe UI, Arial, sans-serif'},
 prime:{wear:false,label:'The Prime Ones',canonical:'The Prime Ones',source:'CR 42',material:'Brushed silver / geometric rosette',motif:'rosette',bg:'#F6F4EF',panel:'#FFFDF7',alt:'#E4E8EA',border:'#5E7886',accent:'#24455E',accentText:'#FFFFFF',text:'#202D39',muted:'#3A4F5C',coin:'#A0AEB8',coinLight:'#F5F5EB',coinDark:'#556571',heading:'Georgia, Times New Roman, serif',body:'Segoe UI, Arial, sans-serif'},
 survivalists:{label:'The Survivalists',canonical:'The Survivalists',source:'CR 40',material:'Riveted brass / patched wheel',motif:'rivet',bg:'#272019',panel:'#3A2F25',alt:'#4D3F30',border:'#90795A',accent:'#FFD198',accentText:'#2C2016',text:'#FFF4E1',muted:'#DBC6A6',coin:'#A67948',coinLight:'#F2D59C',coinDark:'#57432C',heading:'Trebuchet MS, Arial, sans-serif',body:'Segoe UI, Arial, sans-serif'}
});
export function coinFaceLabel(result){if(result!==0&&result!==1)throw Error('Expected settled coin result (0 or 1).');return result?'Heads':'Tails';}
export function normalizeReceipt(receipt){
 if(!receipt||typeof receipt.id!=='string'||!receipt.id||!Array.isArray(receipt.groups))throw Error('Missing roll receipt.');
 return {id:receipt.id,groups:receipt.groups.map(g=>{if(!Array.isArray(g.flips)||g.flips.some(f=>f!==0&&f!==1))throw Error('Invalid coin result.');return {label:String(g.label??'Coin check'),flips:g.flips.slice(),autoSuccesses:Number.isSafeInteger(g.autoSuccesses)&&g.autoSuccesses>=0?g.autoSuccesses:0}})};
}
export function mayAnimate(message,user){
 if(!user?.id||!message||message.visible!==true||message.isContentVisible!==true)return false;
 // The adapter must obtain these booleans from Foundry and honor actual access.
 const recipients=Array.from(message.whisper??[],x=>typeof x==='string'?x:x?.id);
 if(message.blind&&!user.isGM)return false;
 if(recipients.length&&!recipients.includes(user.id)&&!(user.isGM&&message.isContentVisible===true)&&message.author?.id!==user.id)return false;
 return true;
}
// Paint original coin relief, supplied canvas; no external images, models or libraries.
export function drawCoin(canvas,theme,face){
 const c=canvas.getContext('2d'),w=canvas.width,h=canvas.height,R=w*.455; c.clearRect(0,0,w,h);c.save();c.translate(w/2,h/2);const G=c.createRadialGradient(-R*.3,-R*.40,R*.05,0,0,R);
 G.addColorStop(0,theme.coinLight);G.addColorStop(.48,theme.coin);G.addColorStop(.92,theme.coinDark);G.addColorStop(1,theme.coinLight);c.fillStyle=G;c.beginPath();c.arc(0,0,R,0,Math.PI*2);c.fill();c.lineWidth=w*.013;c.strokeStyle=theme.coinDark;c.stroke();
 for(const rad of [.90,.76]){c.beginPath();c.arc(0,0,R*rad,0,Math.PI*2);c.strokeStyle=theme.coinLight;c.lineWidth=w*.008;c.stroke()}
 c.lineCap='round';c.lineJoin='round';
 const path=(points,color=theme.coinDark,line=w*.018)=>{c.beginPath();for(let i=0;i<points.length;i++){const [x,y]=points[i];if(i)c.lineTo(x*R,y*R);else c.moveTo(x*R,y*R)}c.strokeStyle=color;c.lineWidth=line;c.stroke()};
 for(let i=0;i<40;i++){const a=i*Math.PI/20;path([[Math.cos(a)*.91,Math.sin(a)*.91],[Math.cos(a)*.97,Math.sin(a)*.97]],theme.coinDark,w*.006)}
 if(theme.wear!==false){let seed=face+123;for(let i=0;i<120;i++){seed=(seed*1664525+1013904223)>>>0;const a=(seed%6283)/1000;seed=(seed*1664525+1013904223)>>>0;const r=(seed%870)/1000;const x=Math.cos(a)*r*R,y=Math.sin(a)*r*R;c.globalAlpha=.14;c.strokeStyle=i%2?theme.coinDark:theme.coinLight;c.lineWidth=1.2;c.beginPath();c.moveTo(x,y);c.lineTo(x+R*.035,y-R*.017);c.stroke()}c.globalAlpha=1}
 c.save(); c.scale(face===1?1:-1,1);
 if(theme.motif==='circuit'){for(let i=0;i<4;i++){c.save();c.rotate(i*Math.PI/2);path([[0,-.65],[0,-.32],[.22,-.10],[.46,-.10],[.56,-.24]]);c.beginPath();c.arc(.56*R,-.24*R,.055*R,0,Math.PI*2);c.fillStyle=theme.coinDark;c.fill();c.restore()}c.strokeStyle=theme.coinDark;c.strokeRect(-.15*R,-.15*R,.30*R,.30*R)}
 if(theme.motif==='comet'){c.beginPath();c.moveTo(-.6*R,.15*R);c.bezierCurveTo(-.1*R,-.72*R,.7*R,-.6*R,.62*R,.13*R);c.bezierCurveTo(.53*R,.68*R,-.07*R,.65*R,-.38*R,.34*R);c.strokeStyle=theme.coinLight;c.lineWidth=w*.057;c.stroke();for(let i=0;i<8;i++){const a=i*Math.PI/4;path([[-.42+Math.cos(a)*.06,.21+Math.sin(a)*.06],[-.42+Math.cos(a)*.21,.21+Math.sin(a)*.21]],theme.coinLight,w*.03)}}
 if(theme.motif==='star'){for(let i=0;i<8;i++){const a=i*Math.PI/4;path([[Math.cos(a)*.12,Math.sin(a)*.12],[Math.cos(a)*.62,Math.sin(a)*.62]],theme.coinDark,w*.025)}c.beginPath();c.arc(0,0,.33*R,0,2*Math.PI);c.stroke();path([[-.45,.4],[-.45,.18],[0,-.45],[.45,.18],[.45,.4]])}
 if(theme.motif==='thorn'){path([[0,.64],[0,-.60]]);for(let i=0;i<4;i++){let y=.30-i*.22;path([[0,y],[.27,y-.15],[.39,y-.13]]);path([[0,y],[-.27,y-.15],[-.39,y-.13]])}}
 if(theme.motif==='rosette'){for(let i=0;i<8;i++){c.save();c.rotate(i*Math.PI/4);path([[0,-.63],[.14,-.38],[0,-.12],[-.14,-.38],[0,-.63]]);c.restore()}c.beginPath();c.arc(0,0,.13*R,0,2*Math.PI);c.fillStyle=theme.coinDark;c.fill()}
 if(theme.motif==='rivet'){c.beginPath();c.arc(0,0,.53*R,0,2*Math.PI);c.stroke();for(let i=0;i<6;i++){const a=i*Math.PI/3;c.beginPath();c.arc(Math.cos(a)*.57*R,Math.sin(a)*.57*R,.07*R,0,2*Math.PI);c.fillStyle=theme.coinDark;c.fill();path([[0,0],[Math.cos(a)*.40,Math.sin(a)*.40]])}c.strokeRect(-.13*R,-.13*R,.26*R,.26*R)}
 c.restore();
 // Both outcomes unmistakably labelled, regardless of colour or glyph.
 const label=coinFaceLabel(face).toUpperCase();c.font='bold '+Math.round(w*.10)+'px Arial';c.textAlign='center';c.textBaseline='middle';c.fillStyle=theme.coinDark;c.fillRect(-R*.56,R*.39,R*1.12,R*.25);c.fillStyle=theme.coinLight;c.fillText(label,0,R*.515);c.restore();
}
