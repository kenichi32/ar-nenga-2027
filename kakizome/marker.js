/* One shared template: printed curls, 3D horns and the AR cover derive from the same curves. */
(function(global){
'use strict';
const W=3.7,H=2.25,PW=1110,PH=675;
function hornPoints(side,cfg){
 const compact=cfg.hornShape==='compact',pts=[];
 for(let i=0;i<=54;i++){
  const t=i/54,ang=-1-Math.PI*2*(compact?1.28:1.03)*t,rad=(compact?.30:.36)*(1-t)+.070*t;
  pts.push([side*((compact?.43:.48)+Math.cos(ang)*rad),.34+Math.sin(ang)*rad,.015+.012*Math.sin(t*Math.PI)])
 }
 return pts;
}
function printedPoints(side,cfg){return hornPoints(side,cfg).map(([x,y])=>[x*cfg.sheepScale+cfg.sheepX,(y-.01)*cfg.sheepScale+cfg.sheepY]);}
function point(x,y){return [(x/W+.5)*PW,(.5-y/H)*PH]}
function strokeCurls(ctx,cfg,color,extra=0){
 ctx.strokeStyle=color;ctx.lineWidth=(.094*cfg.sheepScale+extra)*PW/W;ctx.lineJoin='round';ctx.lineCap='round';
 for(const side of [-1,1]){const arr=printedPoints(side,cfg);ctx.beginPath();arr.forEach(([x,y],i)=>{const p=point(x,y);if(i)ctx.lineTo(...p);else ctx.moveTo(...p)});ctx.stroke()}
}
function makeCanvas(){const c=document.createElement('canvas');c.width=PW;c.height=PH;return c}
// Preserve the original turquoise artwork. Other backgrounds retain the original
// palette when both inks are visible, otherwise choose high-contrast inks.
function luminance(hex){
 const rgb=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255);
 return rgb.reduce((sum,v,i)=>sum+[.2126,.7152,.0722][i]*(v<=.04045?v/12.92:Math.pow((v+.055)/1.055,2.4)),0);
}
function contrast(a,b){const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)}
function ornamentColors(background){
 const bg=background.toLowerCase(),cream='#fff0c4',deep='#1d3431';
 if(bg==='#00b2b3'||(contrast(bg,cream)>=3&&contrast(bg,deep)>=3))return {ink:cream,dark:deep};
 const light=contrast(bg,'#ffffff')>=contrast(bg,'#000000');
 const main=light?[cream,'#ffffff']:[deep,'#000000'];
 const ink=main.find(c=>contrast(bg,c)>=4.5)||main[1];
 const accents=light?['#ffce71','#ffd9b6','#ffffff','#fff0c4']:['#94601e','#8a571b','#73500c','#532d24','#000000'];
 const dark=accents.find(c=>c!==ink&&contrast(bg,c)>=3)||ink;
 return {ink,dark};
}
function base(ctx,cfg){
 ctx.fillStyle=cfg.backgroundColor;ctx.fillRect(0,0,PW,PH);
 const {ink,dark}=ornamentColors(cfg.backgroundColor);
 ctx.strokeStyle=ink;ctx.lineWidth=2;ctx.strokeRect(18,18,PW-36,PH-36);ctx.lineWidth=1;ctx.strokeRect(26,26,PW-52,PH-52);
 // asymmetric corner ornaments of different silhouettes, with enough edges for image matching.
 function diamond(x,y,r,fill){ctx.beginPath();ctx.moveTo(x,y-r);ctx.lineTo(x+r,y);ctx.lineTo(x,y+r);ctx.lineTo(x-r,y);ctx.closePath();ctx.fillStyle=fill;ctx.fill()}
 function flower(x,y,r,n){ctx.save();ctx.translate(x,y);ctx.fillStyle=ink;for(let i=0;i<n;i++){ctx.rotate(Math.PI*2/n);ctx.beginPath();ctx.ellipse(0,r*.55,r*.32,r*.6,0,0,Math.PI*2);ctx.fill()}ctx.fillStyle=dark;ctx.beginPath();ctx.arc(0,0,r*.18,0,Math.PI*2);ctx.fill();ctx.restore()}
 // Distinct clusters are intentionally outside the central area to preserve the surprise.
 if(cfg.markerFrame==='washi'){
  ctx.strokeStyle=ink;ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(40,122);ctx.quadraticCurveTo(69,48,157,43);ctx.stroke();
  [[60,79,16,5],[104,52,12,5],[132,78,9,5],[74,120,9,4],[1065,579,17,5],[1020,620,12,5],[980,589,10,4]].forEach(a=>flower(...a));
  ctx.beginPath();ctx.moveTo(1065,552);ctx.quadraticCurveTo(1040,638,947,632);ctx.stroke();
 }else{
  [[52,55,13],[77,80,18],[118,48,11],[48,119,8],[1058,620,16],[1027,574,12],[970,628,9]].forEach(([x,y,r],i)=>diamond(x,y,r,i%2?ink:dark));
 }
 // Different thin bar patterns along edges create non-repeating reference features.
 ctx.fillStyle=ink;for(let i=0;i<8;i++){let x=163+i*18;ctx.fillRect(x,35,4+(i*7)%8,9+(i*13)%20)}
 for(let i=0;i<7;i++){let x=PW-166-i*19;ctx.fillRect(x,PH-49,3+(i*5)%10,7+(i*9)%17)}
 ctx.strokeStyle=ink;ctx.lineWidth=2;for(let i=0;i<5;i++){let y=166+i*26;ctx.beginPath();ctx.moveTo(36,y);ctx.lineTo(46+(i*7)%19,y+8);ctx.lineTo(36,y+15);ctx.stroke()}
 for(let i=0;i<4;i++){let y=87+i*23;ctx.beginPath();ctx.arc(PW-52,y,5+i*2,0,Math.PI*1.5);ctx.stroke()}
 // Quiet reference shapes on the upper-right and lower-left, no text spoilers.
 [[997,54,13],[1026,77,7],[1054,49,9],[103,620,14],[73,598,7],[141,597,8]].forEach(([x,y,r],i)=>diamond(x,y,r,i%2?dark:ink));
}
function render(cfg,withHorns=true){const c=makeCanvas(),ctx=c.getContext('2d');base(ctx,cfg);if(withHorns)strokeCurls(ctx,cfg,cfg.hornColor);return c}
// Mask only the printed curl paths. Background is copied from the same printed design.
function cover(cfg){const c=makeCanvas(),ctx=c.getContext('2d');strokeCurls(ctx,cfg,'#ffffff',.022);ctx.globalCompositeOperation='source-in';ctx.drawImage(render(cfg,false),0,0);return c}
function signature(cfg){return JSON.stringify([cfg.template,cfg.backgroundColor,cfg.hornColor,cfg.hornShape,cfg.markerFrame,cfg.sheepScale,cfg.sheepX,cfg.sheepY])}
global.MarkerDesign={width:W,height:H,pixelWidth:PW,pixelHeight:PH,hornPoints,printedPoints,render,cover,signature,ornamentColors};
})(window);
