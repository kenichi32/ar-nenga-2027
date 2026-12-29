/* Original procedural 3D animation. No I/O, no camera, no dependencies except the passed-in THREE. */
(function(global){
'use strict';
const DURATION=19, TAU=Math.PI*2;
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)), smooth=t=>{t=clamp(t);return t*t*(3-2*t)}, mix=(a,b,t)=>a+(b-a)*t;
// Hand-authored calligraphic centerlines, in approximate standard stroke order.
// A stroke uses normalized 0..100 coordinates, with y increasing down the page.
const KANJI=[
 // 謹: 言 + 堇
 [[[16,5],[25,14]],[[5,23],[41,23]],[[10,35],[36,35]],[[10,46],[36,46]],[[11,59],[11,83]],[[11,59],[36,59],[35,82]],[[11,82],[35,82]],
 [[48,15],[96,15]],[[60,5],[60,26]],[[82,5],[82,26]],[[52,32],[52,49]],[[52,32],[90,32],[89,49]],[[52,49],[89,49]],[[49,60],[94,60]],[[46,72],[96,72]],[[71,49],[71,89]],[[43,89],[98,89]]],
 // 賀: 加 + 貝
 [[[18,4],[18,20],[14,33],[5,42]],[[6,14],[43,14],[40,37],[33,40]],[[53,8],[53,36]],[[53,8],[86,8],[85,36]],[[53,36],[85,36]],
 [[27,46],[27,78]],[[27,46],[74,46],[74,78]],[[27,57],[74,57]],[[27,68],[74,68]],[[27,78],[74,78]],[[36,83],[28,91],[13,97]],[[65,83],[78,92],[88,97]]],
 // 新: 立 + 木 + 斤
 [[[22,4],[28,12]],[[6,20],[49,20]],[[13,25],[20,38]],[[41,25],[35,38]],[[4,44],[52,44]],[[6,57],[48,57]],[[27,46],[27,90]],[[22,64],[12,77],[3,85]],[[32,65],[43,78]],
 [[94,8],[63,17]],[[63,17],[63,54],[59,75],[51,90]],[[63,39],[99,39]],[[83,39],[83,94]]],
 // 年
 [[[27,5],[21,19],[9,34]],[[23,20],[88,20]],[[17,41],[83,41]],[[31,41],[31,66]],[[5,66],[96,66]],[[56,20],[56,95]]]
];
// Fit a short comment on one line. For longer text, balance line lengths
// and prefer Japanese word boundaries; explicit newlines always take precedence.
function commentLayout(ctx,text,style){
 const family=style==='serif'?'"Yu Mincho","Hiragino Mincho ProN",serif':'"Hiragino Sans","Yu Gothic",Meiryo,sans-serif';
 const setFont=size=>{ctx.font='500 '+size+'px '+family};
 const maxWidth=970,maxHeight=232;
 let lines=text.trim().split('\n');
 setFont(55);
 if(lines.length===1){
  const chars=Array.from(lines[0]),w=ctx.measureText(lines[0]).width;
  // Up to 24 characters stay together, including Japanese sentence endings.
  // Wider long comments use two or three balanced rows.
  if(chars.length>24&&w>maxWidth*55/40){
   const count=Math.min(3,Math.ceil(w/(maxWidth*55/45)));
   const boundaries=new Set();
   if(typeof Intl.Segmenter==='function'){
    const segments=new Intl.Segmenter('ja',{granularity:'word'}).segment(lines[0]);
    for(const seg of segments)boundaries.add(Array.from(lines[0].slice(0,seg.index)).length);
   }
   const noStart=/^[、。，．！？!?：；）】」』》〉…ーっゃゅょぁぃぅぇぉゎッャュョァィゥェォ]/u;
   const noEnd=/[（【「『《〈]$/u;
   const parts=[];let start=0;
   for(let row=0;row<count-1;row++){
    const left=count-row,target=ctx.measureText(chars.slice(start).join('')).width/left;
    let best=0,bestScore=Infinity;
    // Keep the lines balanced rather than filling a row to the last possible character.
    for(let end=start+1;end<=chars.length-(left-1);end++){
     const part=chars.slice(start,end).join('');
     if(noEnd.test(part)||noStart.test(chars[end]||''))continue;
     const width=ctx.measureText(part).width;
     const score=Math.abs(width-target)+(boundaries.size&&!boundaries.has(end)?55*.55:0);
     if(score<bestScore){best=end;bestScore=score}
    }
    if(!best)best=start+Math.max(1,Math.round((chars.length-start)/left));
    parts.push(chars.slice(start,best).join('').trim());start=best;
   }
   parts.push(chars.slice(start).join('').trim());lines=parts;
  }
 }
 let fontSize=55;
 while(fontSize>1){
  setFont(fontSize);
  if(lines.every(line=>ctx.measureText(line).width<=maxWidth)&&lines.length*fontSize*1.25<=maxHeight)break;
  fontSize--;
 }
 setFont(fontSize);
 return {lines,fontSize,lineHeight:fontSize*1.25,font:ctx.font};
}
function create(T,options={}){
 const cfg=global.NengaConfig.validate(options.config||{}),duration=cfg.duration,lightweight=options.showCard===false;
 const root=new T.Group(), width=MarkerDesign.width,height=MarkerDesign.height;
 const exact=cfg.greeting==='謹賀新年'&&cfg.greetingFont==='strokes',glyphs=Array.from(cfg.greeting),textures=[];
 const allMats=[],geoms=new Set();
 const mat=(color,opts={})=>{const m=new T.MeshStandardMaterial({color,roughness:.5,...opts});allMats.push(m);return m};
 const mesh=(geo,m,parent=root)=>{geoms.add(geo);const o=new T.Mesh(geo,m);parent.add(o);return o};
 const sphere=new T.SphereGeometry(1,lightweight?16:24,lightweight?12:16),gold=mat(cfg.textColor,{metalness:.55,roughness:.3}),ivory=mat(0xfffdf2,{roughness:.7}),black=mat(0x241b19,{roughness:.65}),hornMaterial=mat(cfg.hornColor,{roughness:.65}),faceMat=mat(0xfffdfa,{roughness:.64}),teal=mat(cfg.backgroundColor,{roughness:.88}),edge=mat(new T.Color(cfg.backgroundColor).multiplyScalar(.50)),pink=mat(0xe9b6a9);
 const ball=(p,m,x,y,z,sx,sy,sz)=>{const o=mesh(sphere,m,p);o.position.set(x,y,z);o.scale.set(sx,sy,sz);return o};
 const line=(pts,r,m,p=root)=>mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(a=>new T.Vector3(...a))),Math.max(8,pts.length*3),r,8,false),m,p);
 // Physical preview card. In AR, showCard:false leaves the physical card visible.
 const card=new T.Group();root.add(card);card.visible=options.showCard!==false;
 const cardFace=new T.MeshBasicMaterial({color:cfg.backgroundColor,toneMapped:false});allMats.push(cardFace);
 const board=mesh(new T.BoxGeometry(width,height,.055),cardFace,card);board.position.z=-.028;
 const base=mesh(new T.BoxGeometry(width+.025,height+.025,.035),edge,card);base.position.z=-.059;
 // Paper and cover are generated by exactly the same marker renderer as the print export.
 const markerTex=lightweight?null:new T.CanvasTexture(MarkerDesign.render(cfg));if(markerTex&&T.SRGBColorSpace)markerTex.colorSpace=T.SRGBColorSpace;
 const markerMat=new T.MeshBasicMaterial({map:markerTex,toneMapped:false});allMats.push(markerMat);if(markerTex)textures.push(markerTex);
 const completedCardTex=options.showCard===false?null:new T.CanvasTexture(MarkerDesign.render(cfg,false));if(completedCardTex){if(T.SRGBColorSpace)completedCardTex.colorSpace=T.SRGBColorSpace;textures.push(completedCardTex);}
 const paper=mesh(new T.PlaneGeometry(width,height),markerMat,card);paper.position.z=.006;
 const coverTex=new T.CanvasTexture(MarkerDesign.cover(cfg));if(T.SRGBColorSpace)coverTex.colorSpace=T.SRGBColorSpace;
 const coverMat=new T.MeshBasicMaterial({map:coverTex,transparent:true,alphaTest:.015,depthWrite:false,toneMapped:false});allMats.push(coverMat);textures.push(coverTex);
 const cover=mesh(new T.PlaneGeometry(width,height),coverMat);cover.position.z=.016;cover.visible=false;
 function hornPoints(side){return MarkerDesign.hornPoints(side,cfg)}
 // Sheep: original 3D model, reference's elongated white face, dark spiral horns and ears.
 const sheep=new T.Group();root.add(sheep);
 const body=ball(sheep,ivory,0,-.39,.13,.37,.31,.25);
 for(let i=0;i<10;i++){let a=i*TAU/10;if(cfg.costume==='none')ball(sheep,ivory,.26*Math.cos(a),-.39+.20*Math.sin(a),.13,.135,.13,.145)}
 const legs=[];for(const side of [-1,1]){const leg=new T.Group();sheep.add(leg);leg.position.set(side*.16,-.6,.16);ball(leg,ivory,0,-.09,0,.08,.15,.085);ball(leg,black,0,-.205,.02,.085,.065,.09);legs.push(leg)}
 const head=new T.Group();sheep.add(head);head.position.set(0,.03,.25);
 const horns=new T.Group();head.add(horns);
 for(const side of [-1,1])line(hornPoints(side).map(([x,y,z])=>[x,y,z-.04]),.047,hornMaterial,horns);
 ball(head,faceMat,0,.02,.045,.285,.43,.195);
 for(const side of [-1,1]){const e=ball(head,faceMat,side*.30,.18,.045,.18,.061,.085);e.rotation.z=side*-.29;const inside=ball(head,pink,side*.345,.18,.112,.092,.025,.026);inside.rotation.z=side*-.29}
 const eyes=[];for(const side of [-1,1])eyes.push(ball(head,black,side*.105,.09,.221,.033,.038,.024));
 line([[-.052,-.213,.201],[0,-.23,.209],[.052,-.213,.201]],.021,black,head);
 line([[0,-.23,.209],[0,-.257,.199]],.014,black,head);
 // Original deel-inspired travel coat, with gold piping and a vermilion waist sash.
 const coat=new T.Group();sheep.add(coat);coat.visible=cfg.costume==='deel';
 const fabric=mat(0x223b57,{roughness:.94}),trim=mat(0xd6a94e,{roughness:.74}),sash=mat(0xa84435,{roughness:.9});
 if(cfg.costume==='deel'){
  const profile=[[0,-.724],[.34,-.724],[.383,-.65],[.397,-.51],[.378,-.34],[.31,-.21],[.24,-.147],[.19,-.13],[0,-.13]].map(([x,y])=>new T.Vector2(x,y));
  const robe=mesh(new T.LatheGeometry(profile,40),fabric,coat);robe.position.z=.14;robe.scale.z=.79;
  function ring(radius,y,thick,m){
   const o=mesh(new T.TorusGeometry(radius,thick,8,64),m,coat);o.rotation.x=Math.PI/2;o.position.set(0,y,.14);o.scale.y=.79;return o;
  }
  ring(.349,-.696,.014,trim);ring(.204,-.14,.014,trim);
  // The asymmetric overlap of the robe and the ornamental collar.
  line([[-.13,-.15,.272],[.015,-.21,.372],[.13,-.29,.414],[.12,-.40,.435],[.10,-.50,.448],[.06,-.61,.437],[.045,-.70,.395]],.016,trim,coat);
  const belt=mesh(new T.CylinderGeometry(.401,.405,.081,40),sash,coat);belt.position.set(0,-.47,.14);belt.scale.z=.80;
  ring(.404,-.432,.012,trim);ring(.407,-.509,.010,trim);
  ball(coat,sash,.20,-.47,.408,.067,.064,.035);
  const tail=mesh(new T.BoxGeometry(.067,.18,.027),sash,coat);tail.position.set(.225,-.56,.407);tail.rotation.z=.24;
  const tail2=mesh(new T.BoxGeometry(.041,.15,.025),sash,coat);tail2.position.set(.16,-.55,.42);tail2.rotation.z=-.18;
 }
 const arms=[];for(const side of [-1,1]){const arm=new T.Group();sheep.add(arm);arm.position.set(side*.29,-.32,.26);ball(arm,cfg.costume==='deel'?fabric:ivory,0,-.10,0,.09,.18,.085);if(cfg.costume==='deel'){const cuff=mesh(new T.CylinderGeometry(.091,.084,.036,24),trim,arm);cuff.position.set(0,-.205,.004);}ball(arm,black,0,-.24,.01,.085,.075,.09);arms.push(arm)}
 // Small toy phone raised briefly before the brush appears.
 const phone=new T.Group();arms[0].add(phone);
 const phoneBack=mat(0x283239,{roughness:.48}),phoneScreen=mat(0x55878a,{roughness:.35,emissive:0x173334,emissiveIntensity:.3});
 const handset=mesh(new T.BoxGeometry(.15,.24,.037),phoneBack,phone);
 mesh(new T.BoxGeometry(.125,.19,.006),phoneScreen,phone).position.z=.022;
 ball(phone,black,0,.104,.023,.013,.008,.003);
 phone.position.set(-.018,-.24,.08);phone.rotation.z=.10;
 // Illustrated companion: use the original locally embedded transparent PNG.
 let drum=null,drumMat=null,drumHeight=1.4;
 if(cfg.drumEnabled&&global.NengaDrumArt){
  const src=global.NengaDrumArt,tex=new T.Texture();tex.colorSpace=T.SRGBColorSpace||tex.colorSpace;textures.push(tex);
  const img=src.image;
  if(img.complete&&img.naturalWidth){tex.image=img;tex.needsUpdate=true;}else img.addEventListener('load',()=>{tex.image=img;tex.needsUpdate=true},{once:true});
  drumMat=new T.MeshBasicMaterial({map:tex,transparent:true,alphaTest:.012,opacity:0,toneMapped:false,depthWrite:false});allMats.push(drumMat);
  // Keep the chibi companion smaller than the portrait illustration and align feet with the sheep.
  const aspect=src.width/src.height;drumHeight=Math.min(1.40,1.08/aspect);
  drum=mesh(new T.PlaneGeometry(drumHeight*aspect,drumHeight),drumMat);drum.renderOrder=5;drum.name='drum-illustration';drum.visible=false;
 }

 // Oversized calligraphy brush: pointed bristles, ferrule, wood and decorative cap.
 const brush=new T.Group();root.add(brush);
 const bristle=mat(0x30251e,{roughness:.9}),wood=mat(0x8b4c31,{roughness:.62}),metal=mat(0xc49a51,{metalness:.6,roughness:.35});
 let b=mesh(new T.ConeGeometry(.095,.28,24),bristle,brush);b.rotation.z=Math.PI;b.position.y=.14;
 b=mesh(new T.CylinderGeometry(.068,.09,.10,20),metal,brush);b.position.y=.32;
 b=mesh(new T.CylinderGeometry(.034,.065,.82,18),wood,brush);b.position.y=.78;
 b=mesh(new T.CylinderGeometry(.043,.039,.08,16),black,brush);b.position.y=1.22;
 // Build chronological stroke list. Card plane XY, y up; brush-to-ink mapping is shared.
 const strokeList=[];const boxW=.73,boxH=.76,spacing=.075,totalW=4*boxW+3*spacing;
 for(let k=0;k<KANJI.length;k++)for(let j=0;j<KANJI[k].length;j++){
  const pts=KANJI[k][j].map(([x,y])=>new T.Vector3(-totalW/2+k*(boxW+spacing)+x/100*boxW,.79-y/100*boxH,.034));
  const curve=new T.CatmullRomCurve3(pts,false,'centripetal');const len=curve.getLength();
  strokeList.push({curve,len,k,j})
 }
 // For other greetings, lay out text cells and reveal each glyph along a brush sweep.
 // This is deliberately not presented as correct calligraphy stroke order.
 const cells=[];
 if(!exact){
  strokeList.length=0;
  const count=glyphs.length,rows=Math.ceil(count/8),perRow=Math.ceil(count/rows),cellH=.80/rows,cellW=Math.min(.76,3.20/perRow);
  for(let k=0;k<count;k++){
   const row=Math.floor(k/perRow),col=k%perRow,cols=Math.min(perRow,count-row*perRow);
   const x=-cols*cellW/2+col*cellW,y=.82-row*cellH;
   cells.push({glyph:glyphs[k],x,y,w:cellW,h:cellH});
   const curve=new T.CatmullRomCurve3([new T.Vector3(x+.035,y-cellH*.52,.034),new T.Vector3(x+cellW*.50,y-cellH*.43,.034),new T.Vector3(x+cellW-.035,y-cellH*.52,.034)],false,'centripetal');
   strokeList.push({curve,len:curve.getLength(),k,j:0});
  }
 }
 const writeStart=4.7,writeEnd=15.2,transfer=.037,drawTotal=writeEnd-writeStart-(strokeList.length-1)*transfer;
 const lengthTotal=strokeList.reduce((s,p)=>s+Math.sqrt(p.len),0);
 let cursor=writeStart;
 for(const s of strokeList){s.start=cursor;s.duration=drawTotal*Math.sqrt(s.len)/lengthTotal;s.end=s.start+s.duration;cursor=s.end+transfer}
 const inkCanvas=document.createElement('canvas');inkCanvas.width=lightweight?1024:1536;inkCanvas.height=lightweight?624:936;
 const ctx=inkCanvas.getContext('2d'),inkTex=new T.CanvasTexture(inkCanvas);if(T.SRGBColorSpace)inkTex.colorSpace=T.SRGBColorSpace;
 const inkMat=new T.MeshBasicMaterial({map:inkTex,transparent:true,depthWrite:false});allMats.push(inkMat);
 const ink=mesh(new T.PlaneGeometry(width,height),inkMat);ink.position.z=.021;ink.renderOrder=2;
 const solid=new T.Group();root.add(solid);
 if(exact)for(const s of strokeList){const c=new T.CatmullRomCurve3(s.curve.getPoints(Math.max(6,Math.ceil(s.len*65))).map(v=>new T.Vector3(v.x,v.y,.038)));const o=mesh(new T.TubeGeometry(c,Math.max(9,Math.ceil(s.len*70)),.020,8,false),gold,solid);o.userData.stroke=s;}
 const sparkGroup=new T.Group();root.add(sparkGroup);const sparks=[];
 const sparkMat=mat(0xffd876,{metalness:.3,emissive:0x735017,emissiveIntensity:.3});
 for(let i=0;i<(lightweight?32:52);i++){const o=mesh(new T.OctahedronGeometry(1),sparkMat,sparkGroup);sparks.push(o)}
 // The small red seal appears on completion, not on the printed design.
 const seal=new T.Group();root.add(seal);seal.position.set(cfg.drumEnabled?1.63:1.45,-.80,.03);
 const red=mat(cfg.sealColor);mesh(new T.BoxGeometry(.25,.25,.024),red,seal);
 const sealCanvas=document.createElement('canvas');sealCanvas.width=128;sealCanvas.height=128;const sc=sealCanvas.getContext('2d');sc.clearRect(0,0,128,128);sc.strokeStyle='#fff8da';sc.lineWidth=5;sc.strokeRect(12,12,104,104);sc.fillStyle='#fff8da';sc.font='bold '+(Array.from(cfg.seal).length>1?49:78)+'px serif';sc.textAlign='center';sc.textBaseline='middle';sc.fillText(cfg.seal,64,69,101);
 const sealTex=new T.CanvasTexture(sealCanvas),sealMat=new T.MeshBasicMaterial({map:sealTex,transparent:true});allMats.push(sealMat);const st=mesh(new T.PlaneGeometry(.25,.25),sealMat,seal);st.position.z=.014;
 // A compact year mark balances the final artwork without revealing the surprise on paper.
 const yearCanvas=document.createElement('canvas');yearCanvas.width=512;yearCanvas.height=160;const yc=yearCanvas.getContext('2d');
 yc.clearRect(0,0,512,160);yc.font='600 114px Georgia, serif';yc.fillStyle=cfg.textColor;yc.textAlign='center';yc.textBaseline='middle';yc.fillText(Array.from(cfg.year).join(' '),256,78,480);yc.strokeStyle=cfg.textColor;yc.lineWidth=2;yc.beginPath();yc.moveTo(68,145);yc.lineTo(444,145);yc.stroke();
 const yearTex=new T.CanvasTexture(yearCanvas);if(T.SRGBColorSpace)yearTex.colorSpace=T.SRGBColorSpace;
 const yearMat=new T.MeshBasicMaterial({map:yearTex,transparent:true,toneMapped:false,depthWrite:false});allMats.push(yearMat);
 const year=mesh(new T.PlaneGeometry(1.24,.39),yearMat);year.position.set(cfg.drumEnabled?-.92:-.83,cfg.comment.trim()?-.86:-.55,.027);year.renderOrder=2;
 // Display the final comment, fitting natural lines within the lower-left area.
 const commentCanvas=document.createElement('canvas');commentCanvas.width=1024;commentCanvas.height=250;
 const cc=commentCanvas.getContext('2d');cc.fillStyle=cfg.commentColor;cc.textAlign='center';cc.textBaseline='middle';
 const layout=commentLayout(cc,cfg.comment,cfg.commentFont);
 const {lines,lineHeight}=layout;
 lines.forEach((line,i)=>cc.fillText(line,512,125+(i-(lines.length-1)/2)*lineHeight,970));
 const commentTex=new T.CanvasTexture(commentCanvas);if(T.SRGBColorSpace)commentTex.colorSpace=T.SRGBColorSpace;textures.push(commentTex);
 const commentMat=new T.MeshBasicMaterial({map:commentTex,transparent:true,toneMapped:false,depthWrite:false});allMats.push(commentMat);
 const comment=mesh(new T.PlaneGeometry(cfg.drumEnabled?1.75:2.02,.49),commentMat);comment.position.set(cfg.drumEnabled?-.90:-.66,-.43,.038);comment.renderOrder=3;
 function toPixel(v){return [(v.x/width+.5)*inkCanvas.width,(.5-v.y/height)*inkCanvas.height]}
 function drawGlyph(ctx,cell,f,color){
  const x=(cell.x/width+.5)*inkCanvas.width,y=(.5-cell.y/height)*inkCanvas.height;
  const w=cell.w/width*inkCanvas.width,h=cell.h/height*inkCanvas.height;
  ctx.save();ctx.beginPath();ctx.rect(x,y,w*clamp(f),h);ctx.clip();
  ctx.font='700 '+Math.floor(Math.min(h*.85,w*.86))+'px '+(cfg.greetingFont==='sans'?'"Yu Gothic",Meiryo,sans-serif':'"Yu Mincho","Hiragino Mincho ProN","Noto Serif CJK JP",serif');
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=color;ctx.fillText(cell.glyph,x+w/2,y+h*.53,w*.95);ctx.restore()
 }
 if(!exact){
  // Layer a dark side and a colored front: a floating layered text plane, not a glyph extrusion.
  for(const [color,depth] of [[new T.Color(cfg.textColor).multiplyScalar(.40).getStyle(),.008],[new T.Color(cfg.textColor).multiplyScalar(.62).getStyle(),.029],[cfg.textColor,.052]]){
   const c=document.createElement('canvas');c.width=inkCanvas.width;c.height=inkCanvas.height;const cx=c.getContext('2d');
   cells.forEach(cell=>drawGlyph(cx,cell,1,color));const tex=new T.CanvasTexture(c);if(T.SRGBColorSpace)tex.colorSpace=T.SRGBColorSpace;textures.push(tex);
   const m=new T.MeshBasicMaterial({map:tex,transparent:true,alphaTest:.02,toneMapped:false});allMats.push(m);const plane=mesh(new T.PlaneGeometry(width,height),m,solid);plane.position.z=.034+depth;
  }
 }
 function drawInk(t){
  ctx.clearRect(0,0,inkCanvas.width,inkCanvas.height);ctx.lineJoin='round';ctx.lineCap='round';
  for(const s of strokeList){if(t<s.start)break;const f=clamp((t-s.start)/s.duration);if(f<=0)continue;if(!exact){drawGlyph(ctx,cells[s.k],f,cfg.textColor);continue;}let n=Math.max(2,Math.ceil(s.len*80*f));
   const p=s.curve.getPointAt(0);ctx.beginPath();ctx.moveTo(...toPixel(p));for(let j=1;j<=n;j++)ctx.lineTo(...toPixel(s.curve.getPointAt(j/n*f)));
   ctx.strokeStyle=new T.Color(cfg.textColor).multiplyScalar(.45).getStyle();ctx.lineWidth=22*inkCanvas.width/1536;ctx.stroke();ctx.strokeStyle=cfg.textColor;ctx.lineWidth=16*inkCanvas.width/1536;ctx.stroke();
  }inkTex.needsUpdate=true;
 }
 const up=new T.Vector3(0,1,0),tip=new T.Vector3(),hand=new T.Vector3(),axis=new T.Vector3();
 function positionBrush(tipPos,handPos){brush.position.copy(tipPos);handPos.x+=cfg.sheepX;handPos.y+=cfg.sheepY;axis.copy(handPos).sub(tipPos);const dist=axis.length();axis.normalize();brush.quaternion.setFromUnitVectors(up,axis);brush.scale.y*=clamp(dist/.88,.65,1.7);}
 function getTip(t){
  for(let i=0;i<strokeList.length;i++){const s=strokeList[i];if(t<=s.end)return s.curve.getPointAt(clamp((t-s.start)/s.duration));
   if(i+1<strokeList.length&&t<strokeList[i+1].start){const next=strokeList[i+1],f=smooth((t-s.end)/(next.start-s.end));const p=s.curve.getPointAt(1).lerp(next.curve.getPointAt(0),f);p.z+=.16*Math.sin(Math.PI*f);return p}
  }return strokeList.at(-1).curve.getPointAt(1)
 }
 let lastInk=-1;
 function update(elapsed){
  const t=clamp(elapsed/duration)*DURATION;
  cover.visible=t>=2.37&&!card.visible;
  if(completedCardTex){const tex=t>=2.37?completedCardTex:markerTex;if(markerMat.map!==tex){markerMat.map=tex;markerMat.needsUpdate=true}}
  const emerging=smooth((t-.72)/1.65),walk=smooth((t-2.7)/1.3);
  sheep.visible=t>.72;sheep.scale.setScalar(.001+emerging*(1-.001));sheep.position.set(0,-.04,.04+.14*emerging);
  head.rotation.x=0;sheep.rotation.set(0,0,0);
  horns.visible=t>=2.37;
  body.visible=t>1.05;coat.visible=cfg.costume==='deel'&&t>1.05;legs.forEach(v=>v.visible=t>1.05);arms.forEach(v=>{v.visible=t>1.05;v.rotation.z=0});
  const blink=Math.max(0,1-Math.abs((t-2.55)/.13),1-Math.abs((t-18.7)/.13));eyes.forEach(e=>e.scale.y=.038*(1-.92*blink));
  brush.visible=t>3.15&&t<16.1;brush.scale.setScalar(smooth((t-3.15)/.75)*(1-smooth((t-15.7)/.40)));
  const show=smooth((t-3.0)/1.4);
  sheep.scale.setScalar(mix(emerging,.49,show));sheep.position.set(mix(0,-1.14,walk),mix(-.04,-.52,walk),.20);
  if(t>=writeStart&&t<=writeEnd){
   tip.copy(getTip(t));
   // Follow brush in x, keeping the character below text. Same point drives the ink and bristles.
   sheep.position.x=clamp(tip.x-.27,-1.38,1.35);
   sheep.position.y=-.58;
   sheep.rotation.z=0;
   arms[1].rotation.z=.9;arms[0].rotation.z=-.18;
   hand.set(sheep.position.x+.20,sheep.position.y-.02,.36);
   positionBrush(tip,hand);
  }else if(t<writeStart){
   const p=smooth((t-3.15)/1.5);
   tip.copy(new T.Vector3(-1.45,-.74,.07)).lerp(strokeList[0].curve.getPointAt(0),p);
   hand.set(sheep.position.x+.20,sheep.position.y-.02,.30+.15*p);
   positionBrush(tip,hand);
  }else{
   const settle=smooth((t-writeEnd)/1.1);sheep.position.set(mix(1.2,cfg.drumEnabled?1.13:.97,settle),-.58,.23);sheep.rotation.z=0;arms[1].rotation.z=.25*(1-settle);
   tip.copy(getTip(writeEnd)).lerp(new T.Vector3(1.54,-.83,.055),settle);hand.set(sheep.position.x+.17,-.55,.37);positionBrush(tip,hand);
   const bow=cfg.bowEnabled&&t>16.9&&t<18.3?Math.sin(Math.PI*clamp((t-16.9)/1.4)):0;sheep.rotation.x=.44*bow;head.rotation.x=.19*bow;sheep.position.y-=.075*bow;
  }
  // The phone is raised only after the sheep is fully formed; it disappears as the brush comes out.
  phone.visible=cfg.sheepPhone&&t>=2.38&&t<3.52;
  if(phone.visible){const q=smooth((t-2.38)/.22)*(1-smooth((t-3.24)/.28));arms[0].rotation.z=-1.12*q;phone.rotation.z=.10+.98*q;phone.scale.setScalar(.7+.3*q);}
  sheep.position.x+=cfg.sheepX;sheep.position.y+=cfg.sheepY;sheep.scale.multiplyScalar(cfg.sheepScale);
  // The companion remains on the card through the completed greeting.
  // Early entrance is larger; gradually settle in the lower center beside the sheep.
  if(drum){
   const enter=smooth((t-2.85)/.55),settle=smooth((t-6.0)/1.5),shift=smooth((t-10.0)/2.2);
   const size=mix(.76+.24*enter,.56,settle);
   drum.visible=enter>.005;drumMat.opacity=enter;
   drum.position.set(mix(1.48-.39*enter,.39,shift),-.99+drumHeight*.5*size,.10);
   drum.rotation.z=0;drum.scale.setScalar(size);
  }
  const inkTime=clamp(t,0,writeEnd);if(Math.abs(inkTime-lastInk)>.006){drawInk(inkTime);lastInk=inkTime}
  const lift=smooth((t-15.25)/1.5);solid.visible=t>=15.25;solid.position.z=.25*lift;ink.visible=t>=writeStart&&lift<.999;inkMat.opacity=1-.86*lift;
  seal.scale.setScalar(.001+.999*smooth((t-16.0)/.65));seal.visible=!!cfg.seal.trim()&&t>16;year.visible=!!cfg.year.trim()&&t>16.2;yearMat.opacity=smooth((t-16.2)/.65);comment.visible=!!cfg.comment.trim()&&t>18.0;commentMat.opacity=smooth((t-18.0)/.75);
  sparks.forEach((o,i)=>{
    const age=t-15.3-(i%8)*.055,active=age>=0&&age<2.75;
    o.visible=active&&cfg.sparklesEnabled;if(!o.visible)return;const f=age/2.75,a=i*2.39996,r=(.10+f*.82)*(1+(i%4)*.18);
    o.position.set(Math.cos(a)*r,.43+Math.sin(a)*r,.14+Math.sin(f*Math.PI)*(.20+(i%5)*.05));o.scale.setScalar(.025*Math.sin(Math.PI*clamp(f+.04))*(1+(i%3)*.24));o.rotation.set(a+age,a/2,age*2)
  });
 }
 function chapter(elapsed){const t=clamp(elapsed/duration)*DURATION;return t<.72?'黒い渦巻き':t<3.15?'羊の誕生':t<writeStart?(cfg.drumEnabled&&t>=2.9?'ドラムが登場':'筆を取り出す'):t<writeEnd?'書き初め · '+glyphs[Math.min(glyphs.length-1,strokeList.find(s=>s.end>=t)?.k??glyphs.length-1)]:t<16.9?'文字が浮かび上がる':t<18.3?'新年のご挨拶':t<18.95&&cfg.comment.trim()?'一言コメント':'完成'}
 function dispose(){for(const g of geoms)g.dispose();for(const m of allMats)m.dispose();for(const t of [inkTex,sealTex,yearTex,...textures])t.dispose();root.removeFromParent()}
 update(0);return {root,update,dispose,chapter,duration,strokeCount:exact?strokeList.length:0,mode:exact?'strokes':'glyphs',markerWidth:width};
}
global.Kakizome={create,commentLayout,duration:DURATION};
})(window);
