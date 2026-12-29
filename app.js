'use strict';
const $=id=>document.getElementById(id);
const root=new URL('.',location.href);
const CDN={aframe:'https://aframe.io/releases/1.5.0/aframe.min.js',mindar:'https://cdn.jsdelivr.net/npm/mind-ar@1.2.5/dist/mindar-image-aframe.prod.js',compiler:'https://cdn.jsdelivr.net/npm/mind-ar@1.2.5/dist/mindar-image.prod.js',qr:'https://cdn.jsdelivr.net/npm/qrcodejs@1.0.0/qrcode.min.js'};
const loaded=new Map();
function script(url){if(!loaded.has(url))loaded.set(url,new Promise((ok,no)=>{let s=document.createElement('script');s.src=url;s.onload=ok;s.onerror=()=>{loaded.delete(url);s.remove();no(new Error('ライブラリを読み込めません。通信環境を確認してください。'))};document.head.append(s)}));return loaded.get(url)}
const timeout=(p,ms,msg)=>Promise.race([p,new Promise((_,no)=>setTimeout(()=>no(new Error(msg)),ms))]);
let qrImage=null;
$('url').value=root.href;
async function makeQR(){try{const u=new URL($('url').value);if(u.protocol!=='https:'&&u.protocol!=='http:')throw Error('http または https のURLを入力してください。');$('qrstatus').textContent='QRコードを生成中…';await script(CDN.qr);$('qr').replaceChildren();new QRCode($('qr'),{text:u.href,width:320,height:320,colorDark:'#000000',colorLight:'#ffffff',correctLevel:QRCode.CorrectLevel.M});qrImage=$('qr').querySelector('canvas');$('qrstatus').textContent='QRコードのリンク先：'+u.href;}catch(e){$('qrstatus').textContent=e.message;}}
$('makeqr').onclick=makeQR;$('url').addEventListener('change',makeQR);makeQR();
function download(url,name){const a=document.createElement('a');a.href=url;a.download=name;a.click()}
$('saveqr').onclick=()=>{if(!qrImage)return $('qrstatus').textContent='QRコードを生成してから保存してください。';const c=document.createElement('canvas');c.width=c.height=400;const ctx=c.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,400,400);ctx.imageSmoothingEnabled=false;ctx.drawImage(qrImage,40,40,320,320);download(c.toDataURL('image/png'),'nenga2027-qr.png')};
$('printbtn').onclick=()=>{if(qrImage)window.print();else $('qrstatus').textContent='QRコードの生成をお待ちください。'};
let dbPromise;
function db(){return dbPromise??=new Promise((ok,no)=>{if(!window.indexedDB)return no(Error('no cache'));const r=indexedDB.open('nenga-ar-2027',1);r.onupgradeneeded=()=>r.result.createObjectStore('data');r.onsuccess=()=>ok(r.result);r.onerror=no})}
async function cacheRead(){try{const d=await db();return await new Promise((ok,no)=>{let r=d.transaction('data').objectStore('data').get('marker-v1');r.onsuccess=()=>ok(r.result);r.onerror=no})}catch{return null}}
async function cacheWrite(data){try{const d=await db();d.transaction('data','readwrite').objectStore('data').put(data,'marker-v1')}catch{}}
let mindPromise=null;
async function getMind(status){if(!mindPromise)mindPromise=(async()=>{let data=await cacheRead();if(data)return data;try{let res=await fetch('./targets.mind');if(res.ok&&!res.headers.get('content-type')?.includes('text/html')){const b=await res.arrayBuffer();if(b.byteLength>1000)return b}}catch{}status('画像認識データを初回準備中…');await script(CDN.aframe);await script(CDN.mindar);if(!window.MINDAR?.IMAGE?.Compiler)await script(CDN.compiler);const Compiler=window.MINDAR?.IMAGE?.Compiler;if(!Compiler)throw Error('画像認識ライブラリを読み込めません。');const img=new Image();img.src=new URL('marker.png',root).href;await img.decode();const compiler=new Compiler();await compiler.compileImageTargets([img],p=>status('画像認識データを準備中 '+Math.round(p)+'%'));data=await compiler.exportData();await cacheWrite(data);return data})().catch(e=>{mindPromise=null;throw e});return mindPromise}
$('savemind').onclick=async()=>{const b=$('savemind');b.disabled=true;try{const data=await timeout(getMind(t=>$('qrstatus').textContent=t),180000,'認識データの生成がタイムアウトしました。');const u=URL.createObjectURL(new Blob([data],{type:'application/octet-stream'}));download(u,'targets.mind');setTimeout(()=>URL.revokeObjectURL(u),2000);$('qrstatus').textContent='認識データを保存しました。無料公開する際に同じフォルダに置くと初回待ち時間を短縮できます。'}catch(e){$('qrstatus').textContent=e.message}finally{b.disabled=false}};
let registered=false,glyphs=null;
async function libraries(ar){await script(CDN.aframe);if(ar)await script(CDN.mindar);if(!glyphs){const r=await fetch('./glyphs.json');if(!r.ok)throw Error('文字データが読み込めません。');glyphs=await r.json()}if(!registered){registerSculpture();registered=true}}
function registerSculpture(){const T=AFRAME.THREE;AFRAME.registerComponent('nenga-sculpture',{
 init(){const scene=new T.Group();this.el.setObject3D('sculpture',scene);this.scene=scene;const gold=new T.MeshStandardMaterial({color:0xffcb62,metalness:.63,roughness:.28}),wool=new T.MeshStandardMaterial({color:0xfff3d5,roughness:.8}),skin=new T.MeshStandardMaterial({color:0x34464a,roughness:.65}),pink=new T.MeshStandardMaterial({color:0xe3a1a0}),black=new T.MeshStandardMaterial({color:0x111b19}),white=new T.MeshStandardMaterial({color:0xffffff});
 const sphere=new T.SphereGeometry(1,20,14);
 function ball(parent,mat,x,y,z,sx,sy,sz){const m=new T.Mesh(sphere,mat);m.position.set(x,y,z);m.scale.set(sx,sy,sz);parent.add(m);return m}
 const base=new T.Mesh(new T.CylinderGeometry(.35,.37,.035,48),gold);base.rotation.x=Math.PI/2;base.position.set(0,-.03,.025);scene.add(base);
 const sheep=new T.Group();sheep.position.set(0,-.055,.16);scene.add(sheep);this.sheep=sheep;
 ball(sheep,wool,0,.015,0,.245,.185,.155);
 // fluffy fleece, irregular lobes across the solid body
 for(let i=0;i<34;i++){const phi=Math.acos(1-2*(i+.5)/34),theta=i*2.39996;ball(sheep,wool,.205*Math.sin(phi)*Math.cos(theta),.145*Math.cos(phi)+.015,.13*Math.sin(phi)*Math.sin(theta),.071,.071,.071)}
 for(const x of [-.145,.145])for(const z of [-.08,.08])ball(sheep,skin,x,-.17,z,.042,.099,.041);
 ball(sheep,skin,0,.068,.15,.123,.12,.094);
 for(const side of [-1,1]){const e=ball(sheep,skin,side*.126,.109,.13,.079,.032,.032);e.rotation.z=side*-.39;const i=ball(sheep,pink,side*.142,.11,.15,.046,.015,.018);i.rotation.z=side*-.39;ball(sheep,white,side*.047,.091,.227,.024,.026,.012);ball(sheep,black,side*.047,.089,.238,.012,.014,.008);ball(sheep,pink,side*.074,.037,.226,.021,.012,.008)}
 ball(sheep,skin,0,.029,.236,.025,.017,.012);for(let i=-2;i<=2;i++)ball(sheep,wool,i*.037,.159,.163,.045,.052,.039);
 ball(sheep,wool,0,.046,-.17,.057,.057,.068);
 // true extruded outline geometry for Japanese characters, from the font glyph data.
 const textGroup=new T.Group();const scale=.137/glyphs.units;let offset=-(glyphs.glyphs.reduce((a,g)=>a+g.width,0)*scale)/2;
 for(const g of glyphs.glyphs){const path=new T.ShapePath();for(const [op,pts] of g.commands){const p=pts.map(([x,y])=>[x*scale,y*scale]);if(op==='moveTo')path.moveTo(...p[0]);else if(op==='lineTo')path.lineTo(...p[0]);else if(op==='curveTo')path.bezierCurveTo(...p[0],...p[1],...p[2]);else if(op==='qCurveTo'&&p.length===2)path.quadraticCurveTo(...p[0],...p[1]);else if(op==='closePath')path.currentPath?.closePath()}
 const shapes=path.toShapes(false);if(shapes.length){const geom=new T.ExtrudeGeometry(shapes,{depth:.017,bevelEnabled:true,bevelThickness:.002,bevelSize:.001,bevelSegments:1,curveSegments:5});const mesh=new T.Mesh(geom,gold);mesh.position.x=offset;textGroup.add(mesh)}offset+=g.width*scale}
 textGroup.position.set(0,.225,.17);scene.add(textGroup);this.textGroup=textGroup;
 // radial firework bursts rendered in actual 3D space
 this.bursts=[];const cols=[0xffcf69,0xff6b6e,0x95e2d8];for(let i=0;i<3;i++){const count=54,geom=new T.BufferGeometry(),pos=new Float32Array(count*3);geom.setAttribute('position',new T.BufferAttribute(pos,3));const material=new T.PointsMaterial({color:cols[i],size:.012,transparent:true,opacity:0,depthWrite:false,blending:T.AdditiveBlending});const points=new T.Points(geom,material);points.frustumCulled=false;scene.add(points);const dirs=[];for(let j=0;j<count;j++){const theta=j*Math.PI*2/count;dirs.push([Math.cos(theta)*(.8+Math.sin(j*8.1)*.2),Math.sin(theta)*(.8+Math.cos(j*7.1)*.2),Math.sin(j*5.7)*.33])}this.bursts.push({geom,material,dirs,center:[[-.39,.19,.1],[.39,.14,.14],[.04,.42,.12]][i]})}
 },
 tick(time){if(!this.sheep)return;let t=time/1000;this.sheep.position.y=-.055+.035*(1+Math.sin(t*3));this.sheep.rotation.y=Math.sin(t*1.5)*.38;this.textGroup.rotation.y=Math.sin(t*1.1)*.11;this.bursts.forEach((b,i)=>{let age=(t+i*.85)%2.7;let radius=.03+Math.min(1,age/1.5)*.27;let a=b.geom.attributes.position;for(let j=0;j<b.dirs.length;j++){const d=b.dirs[j];a.setXYZ(j,b.center[0]+d[0]*radius,b.center[1]+d[1]*radius-age*age*.018,b.center[2]+d[2]*radius)}a.needsUpdate=true;b.material.opacity=Math.max(0,1-age/1.9)})},
 remove(){if(this.scene){const geoms=new Set(),mats=new Set();this.scene.traverse(o=>{if(o.geometry)geoms.add(o.geometry);if(o.material)mats.add(o.material)});geoms.forEach(g=>g.dispose());mats.forEach(m=>m.dispose());this.el.removeObject3D('sculpture')}}
})}
let mode='',session=0,scene=null,mindURL=null;
function st(text){$('stage-status').textContent=text}
function clean(){const s=scene;scene=null;if(s){try{s.systems['mindar-image-system']?.stop()}catch{}try{s.pause()}catch{}s.remove()}$('scene-wrap').querySelectorAll('video').forEach(v=>{v.srcObject?.getTracks().forEach(t=>t.stop());v.remove()});$('scene-wrap').replaceChildren();if(mindURL){URL.revokeObjectURL(mindURL);mindURL=null}}
async function openStage(next){const run=++session;clean();mode=next;$('stage').hidden=false;document.body.style.overflow='hidden';$('retry').hidden=true;$('reticle').hidden=true;$('switch').textContent=next==='ar'?'プレビューへ':'ARカメラへ';$('stage-title').textContent=next==='ar'?'AR年賀状':'3Dプレビュー';$('stage-help').textContent=next==='ar'?'年賀状の絵柄にスマホをかざしてください。':'カメラなしで演出だけを確認できます。';st('演出を読み込み中…');try{
 if(next==='ar'&&(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia))throw Error('カメラが利用できません。HTTPSのURLをSafari / Chromeで開いてください。');
 await timeout(libraries(next==='ar'),35000,'ライブラリの読み込みに時間がかかっています。');if(run!==session)return;
 if(next==='ar'){const data=await timeout(getMind(s=>{if(run===session)st(s)}),180000,'認識データの生成がタイムアウトしました。');if(run!==session)return;mindURL=URL.createObjectURL(new Blob([data],{type:'application/octet-stream'}))}
 const s=document.createElement('a-scene');scene=s;s.setAttribute('embedded','');s.setAttribute('vr-mode-ui','enabled: false');s.setAttribute('device-orientation-permission-ui','enabled: false');s.setAttribute('renderer','colorManagement: true; alpha: true; antialias: true');s.setAttribute('loading-screen','enabled: false');
 if(next==='ar')s.setAttribute('mindar-image','imageTargetSrc: '+mindURL+'; autoStart: false; uiScanning: no; uiLoading: no; uiError: no');
 else s.setAttribute('background','color: #1b3f43');
 s.innerHTML='<a-entity light="type: ambient; intensity: 1.2"></a-entity><a-entity light="type: directional; intensity: 2; color: #fff3dc" position="-2 3 4"></a-entity><a-entity light="type: directional; intensity: 0.8; color: #b3e7ff" position="2 -1 2"></a-entity><a-camera position="'+(next==='ar'?'0 0 0':'0 0 1.45')+'" look-controls="enabled: false" wasd-controls="enabled: false"></a-camera><a-entity id="anchor" '+(next==='ar'?'mindar-image-target="targetIndex: 0"':'position="0 -0.02 0"')+'><a-entity nenga-sculpture></a-entity></a-entity>';
 const anchor=s.querySelector('#anchor');
 if(next==='ar'){anchor.addEventListener('targetFound',()=>{if(run!==session)return;st('認識しました！ 謹賀新年');$('reticle').hidden=true});anchor.addEventListener('targetLost',()=>{if(run!==session)return;st('年賀状を探しています');$('reticle').hidden=false});s.addEventListener('arReady',()=>{if(run!==session)return;st('年賀状を枠に合わせてください');$('reticle').hidden=false});s.addEventListener('arError',()=>{if(run!==session)return;st('カメラを開始できませんでした。権限を確認してください。');$('retry').hidden=false})}
 const ready=new Promise(ok=>s.addEventListener('loaded',ok,{once:true}));$('scene-wrap').append(s);if(!s.hasLoaded)await timeout(ready,35000,'3Dシーンの準備に失敗しました。');if(run!==session)return;
 if(next==='ar'){st('カメラの使用を許可してください');const system=s.systems['mindar-image-system'];if(!system)throw Error('ARエンジンを起動できません。');Promise.resolve(system.start()).catch(e=>{if(run===session){st('カメラを開始できません。権限・ブラウザを確認してください。');$('retry').hidden=false}})}else st('羊と花火の3D演出');
 }catch(e){if(run!==session)return;st(e.message||'起動できませんでした。');$('retry').hidden=false}}
$('start').onclick=()=>openStage('ar');$('preview').onclick=()=>openStage('preview');$('retry').onclick=()=>openStage(mode);$('switch').onclick=()=>openStage(mode==='ar'?'preview':'ar');$('close').onclick=()=>{session++;clean();$('stage').hidden=true;document.body.style.overflow=''};window.addEventListener('pagehide',()=>{session++;clean()});
