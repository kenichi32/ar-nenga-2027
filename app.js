'use strict';
const $=id=>document.getElementById(id);
const root=new URL('.',location.href);
const LOCAL={aframe:'vendor/aframe/aframe-v1.5.0-csp.min.js',mindar:'vendor/mind-ar/mindar-image-aframe.prod.js',qr:'vendor/qrcodejs/qrcode.min.js'};
// All optional A-Frame asset roots are same-origin; unused remote VR features are blocked by CSP.
window.AFRAME_CDN_ROOT=new URL('vendor/aframe/',root).href;
const loaded=new Map();
// A successful script download does not guarantee that JavaScript initialized.
const checks={
 [LOCAL.aframe]:{name:'A-Frame',ready:()=>!!(window.AFRAME?.THREE&&window.AFRAME?.registerComponent)},
 [LOCAL.mindar]:{name:'MindAR',ready:()=>!!(window.MINDAR?.IMAGE?.Controller&&window.AFRAME?.systems?.['mindar-image-system'])},
 [LOCAL.qr]:{name:'QRコード',ready:()=>typeof window.QRCode==='function'}
};
function script(url){
 if(!loaded.has(url)){
  const check=checks[url];
  const task=new Promise((ok,no)=>{
   const s=document.createElement('script');
   s.src=new URL(url,root).href;
   s.async=false;
   function fail(message){s.remove();no(Error(message))}
   s.onload=()=>{if(check&&!check.ready())fail(check.name+'の初期化に失敗しました。ページを再読み込みしてください。');else ok()};
   s.onerror=()=>fail((check?.name||'ライブラリ')+'を読み込めません。通信環境と公開ファイルを確認してください。');
   document.head.append(s);
  });
  loaded.set(url,task);
  task.catch(()=>{if(loaded.get(url)===task)loaded.delete(url)});
 }
 return loaded.get(url);
}
const timeout=(p,ms,msg)=>{let id;return Promise.race([p,new Promise((_,no)=>id=setTimeout(()=>no(new Error(msg)),ms))]).finally(()=>clearTimeout(id))};
let qrImage=null;
$('url').value=root.protocol==='https:'?root.href:'';
async function makeQR(){try{const u=new URL($('url').value);if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash)throw Error('認証情報・クエリ・フラグメントを含まない公開HTTPSのURLを入力してください。');$('qrstatus').textContent='QRコードを生成中…';await script(LOCAL.qr);$('qr').replaceChildren();new window.QRCode($('qr'),{text:u.href,width:320,height:320,colorDark:'#000000',colorLight:'#ffffff',correctLevel:window.QRCode.CorrectLevel.M});qrImage=$('qr').querySelector('canvas');$('qrstatus').textContent='QRコードのリンク先：'+u.href;}catch(e){$('qrstatus').textContent=e.message;}}
$('makeqr').onclick=makeQR;$('url').addEventListener('change',makeQR);makeQR();
function download(url,name){const a=document.createElement('a');a.href=url;a.download=name;a.click()}
$('saveqr').onclick=()=>{if(!qrImage)return $('qrstatus').textContent='QRコードを生成してから保存してください。';const c=document.createElement('canvas');c.width=c.height=400;const ctx=c.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,400,400);ctx.imageSmoothingEnabled=false;ctx.drawImage(qrImage,40,40,320,320);download(c.toDataURL('image/png'),'nenga2027-qr.png')};
$('printbtn').onclick=()=>{if(qrImage)window.print();else $('qrstatus').textContent='QRコードの生成をお待ちください。'};
let dbPromise;
function db(){return dbPromise??=new Promise((ok,no)=>{if(!window.indexedDB)return no(Error('no cache'));const r=indexedDB.open('nenga-ar-2027',1);r.onupgradeneeded=()=>r.result.createObjectStore('data');r.onsuccess=()=>ok(r.result);r.onerror=no})}
async function cacheRead(){try{const d=await db();return await new Promise((ok,no)=>{let r=d.transaction('data').objectStore('data').get('marker-privacy-v2');r.onsuccess=()=>ok(r.result);r.onerror=no})}catch{return null}}
async function cacheWrite(data){try{const d=await db();d.transaction('data','readwrite').objectStore('data').put(data,'marker-privacy-v2')}catch{}}
let mindPromise=null;
async function getMind(status){if(!mindPromise)mindPromise=(async()=>{let data;try{let res=await fetch('./targets.mind',{credentials:'same-origin'});if(res.ok&&!res.headers.get('content-type')?.includes('text/html')){const b=await res.arrayBuffer();if(b.byteLength>1000)return b}}catch{}data=await cacheRead();if(data)return data;status('画像認識データを初回準備中…');await script(LOCAL.aframe);await script(LOCAL.mindar);const Compiler=window.MINDAR?.IMAGE?.Compiler;if(!Compiler)throw Error('画像認識ライブラリを読み込めません。');const img=new Image();img.src=new URL('marker.png',root).href;await img.decode();const compiler=new Compiler();await compiler.compileImageTargets([img],p=>status('画像認識データを準備中 '+Math.round(p)+'%'));data=await compiler.exportData();await cacheWrite(data);return data})().catch(e=>{mindPromise=null;throw e});return mindPromise}
$('savemind').onclick=async()=>{const b=$('savemind');b.disabled=true;try{const data=await timeout(getMind(t=>$('qrstatus').textContent=t),180000,'認識データの生成がタイムアウトしました。');const u=URL.createObjectURL(new Blob([data],{type:'application/octet-stream'}));download(u,'targets.mind');setTimeout(()=>URL.revokeObjectURL(u),2000);$('qrstatus').textContent='認識データを保存しました。無料公開する際に同じフォルダに置くと初回待ち時間を短縮できます。'}catch(e){$('qrstatus').textContent=e.message}finally{b.disabled=false}};
let registered=false,glyphs=null;
async function libraries(ar){await script(LOCAL.aframe);if(ar)await script(LOCAL.mindar);if(!glyphs){const r=await fetch('./glyphs.json',{credentials:'same-origin'});if(!r.ok)throw Error('文字データが読み込めません。');glyphs=await r.json()}if(!registered){registerSculpture();registered=true}}
function registerSculpture(){const AFRAME=window.AFRAME;const T=AFRAME.THREE;AFRAME.registerComponent('nenga-sculpture',{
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
// Session-owned camera. MindAR's built-in start() is deliberately not called:
// the exact stream, video, worker and resize listener belong to a single session.
let mode='',session=0,active=null;
const st=text=>$('stage-status').textContent=text;
const isActive=c=>active===c&&!c.closed&&!document.hidden;
const stopTracks=stream=>{try{stream?.getTracks().forEach(track=>track.stop())}catch{}};
function dispose(c){
 if(!c||c.closed)return;
 c.closed=true;c.abort.abort();
 if(c.resize)window.removeEventListener('resize',c.resize);
 // Stop every track even if AR initialization did not complete.
 stopTracks(c.stream);
 if(c.video){stopTracks(c.video.srcObject);try{c.video.pause();c.video.srcObject=null}catch{}c.video.remove()}
 if(c.controller){try{c.controller.stopProcessVideo()}catch{}try{c.controller.dispose()}catch{}try{c.controller.worker?.terminate()}catch{}}
 if(c.scene){const system=c.scene.systems?.['mindar-image-system'];if(system)system.stop=()=>{};try{c.scene.pause()}catch{}try{c.scene.remove()}catch{}}
 if(active===c)active=null;
 $('scene-wrap').querySelectorAll('video').forEach(v=>{stopTracks(v.srcObject);try{v.srcObject=null}catch{}v.remove()});
}
function endStage(){session++;const c=active;dispose(c);$('scene-wrap').replaceChildren();$('stage').hidden=true;document.body.style.overflow='';}
function errorStage(c,e){if(!isActive(c))return;dispose(c);$('reticle').hidden=true;$('retry').hidden=false;st(e?.name==='NotAllowedError'?'カメラが許可されませんでした。Safari / Chromeの設定を確認してください。':e?.message||'起動できませんでした。')}
function waitVideo(c){
 return new Promise((resolve,reject)=>{
  const v=c.video;let timer;
  function finish(err){clearTimeout(timer);v.removeEventListener('loadedmetadata',ready);v.removeEventListener('error',fail);c.abort.signal.removeEventListener('abort',abort);err?reject(err):resolve()}
  function ready(){if(v.videoWidth&&v.videoHeight)finish()}
  function fail(){finish(new Error('カメラの映像を取得できませんでした。'))}
  function abort(){finish(new DOMException('終了しました','AbortError'))}
  v.addEventListener('loadedmetadata',ready);v.addEventListener('error',fail,{once:true});c.abort.signal.addEventListener('abort',abort,{once:true});
  timer=setTimeout(()=>finish(new Error('カメラ映像の準備がタイムアウトしました。')),15000);ready();
 });
}
async function startCamera(c, data){
 const system=c.scene.systems['mindar-image-system'];
 if(!system)throw Error('ARエンジンを起動できません。');
 st('カメラの使用を許可してください');
 // If the user closes the experience before a delayed permission request
 // finishes, the newly returned stream is stopped without attaching it.
 const request=navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'}}});
 request.then(stream=>{if(!isActive(c))stopTracks(stream);else c.stream=stream}).catch(()=>{});
 const stream=await timeout(request,60000,'カメラの許可待ちがタイムアウトしました。');
 if(!isActive(c)){stopTracks(stream);return}
 c.stream=stream;
 const video=document.createElement('video');c.video=video;
 video.autoplay=true;video.muted=true;video.defaultMuted=true;video.playsInline=true;video.setAttribute('playsinline','');video.setAttribute('aria-hidden','true');video.className='ar-camera-video';
 $('scene-wrap').prepend(video);system.container=$('scene-wrap');system.video=video;
 video.srcObject=stream;await waitVideo(c);if(!isActive(c))return;
 // MindAR's InputLoader draws using video.width/height, not video.videoWidth/Height.
 // A CSS-sized video has width/height DOM properties of 0 unless set explicitly.
 video.width=video.videoWidth;video.height=video.videoHeight;
 await timeout(video.play(),15000,'カメラ映像を再生できませんでした。');if(!isActive(c))return;
 const Controller=window.MINDAR.IMAGE.Controller;
 const controller=new Controller({inputWidth:video.videoWidth,inputHeight:video.videoHeight,maxTrack:system.maxTrack,filterMinCF:system.filterMinCF,filterBeta:system.filterBeta,missTolerance:system.missTolerance,warmupTolerance:system.warmupTolerance,onUpdate:update=>{
  if(!isActive(c)||update.type!=='updateMatrix')return;
  for(const a of system.anchorEntities)if(a.targetIndex===update.targetIndex)a.el.updateWorldMatrix(update.worldMatrix);
 }});
 c.controller=controller;system.controller=controller;
 // Use the locally loaded compiled target directly rather than a network URL.
 const {dimensions}=controller.addImageTargetsFromBuffer(data);if(!dimensions?.length)throw Error('認識データが正しくありません。');
 for(const {el,targetIndex} of system.anchorEntities)if(targetIndex<dimensions.length)el.setupMarker(dimensions[targetIndex]);
 c.resize=()=>{if(isActive(c))try{system._resize()}catch{}};
 c.resize();window.addEventListener('resize',c.resize);
 await controller.dummyRun(video);if(!isActive(c))return;
 st('年賀状を枠に合わせてください');$('reticle').hidden=false;
 for(const track of stream.getTracks())track.addEventListener('ended',()=>{if(isActive(c))errorStage(c,new Error('カメラが停止しました。もう一度お試しください。'))},{once:true});
 controller.processVideo(video);
}
async function openStage(next){
 const run=++session;dispose(active);$('scene-wrap').replaceChildren();
 const c={run,closed:false,abort:new AbortController(),scene:null,stream:null,controller:null,video:null,resize:null};active=c;mode=next;
 $('stage').hidden=false;document.body.style.overflow='hidden';$('retry').hidden=true;$('reticle').hidden=true;$('switch').textContent=next==='ar'?'プレビューへ':'ARカメラへ';$('stage-title').textContent=next==='ar'?'AR年賀状':'3Dプレビュー';$('stage-help').textContent=next==='ar'?'年賀状の絵柄にスマホをかざしてください。閉じるとカメラを停止します。':'カメラなしで演出だけを確認できます。';st('演出を読み込み中…');
 try{
  if(next==='ar'&&(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia))throw Error('カメラが利用できません。HTTPSのURLをSafari / Chromeで開いてください。');
  await timeout(libraries(next==='ar'),35000,'ライブラリの読み込みに時間がかかっています。');if(!isActive(c))return;
  let data=null;if(next==='ar'){data=await timeout(getMind(t=>{if(isActive(c))st(t)}),180000,'認識データの生成がタイムアウトしました。');if(!isActive(c))return;}
  const s=document.createElement('a-scene');c.scene=s;s.setAttribute('embedded','');s.setAttribute('vr-mode-ui','enabled: false');s.setAttribute('device-orientation-permission-ui','enabled: false');s.setAttribute('renderer','colorManagement: true; alpha: true; antialias: true');s.setAttribute('loading-screen','enabled: false');s.setAttribute('inspector','url: vendor/disabled-inspector.js');
  if(next==='ar')s.setAttribute('mindar-image','imageTargetSrc: targets.mind; autoStart: false; uiScanning: no; uiLoading: no; uiError: no');
  else s.setAttribute('background','color: #1b3f43');
  s.innerHTML='<a-entity light="type: ambient; intensity: 1.2"></a-entity><a-entity light="type: directional; intensity: 2; color: #fff3dc" position="-2 3 4"></a-entity><a-entity light="type: directional; intensity: 0.8; color: #b3e7ff" position="2 -1 2"></a-entity><a-camera position="'+(next==='ar'?'0 0 0':'0 0 1.45')+'" look-controls="enabled: false" wasd-controls="enabled: false"></a-camera><a-entity id="anchor" '+(next==='ar'?'mindar-image-target="targetIndex: 0"':'position="0 -0.02 0"')+'><a-entity nenga-sculpture></a-entity></a-entity>';
  const anchor=s.querySelector('#anchor');if(next==='ar'){anchor.addEventListener('targetFound',()=>{if(isActive(c)){st('認識しました！ 謹賀新年');$('reticle').hidden=true}});anchor.addEventListener('targetLost',()=>{if(isActive(c)){st('年賀状を探しています');$('reticle').hidden=false}});}
  const ready=new Promise(ok=>s.addEventListener('loaded',ok,{once:true}));$('scene-wrap').append(s);if(!s.hasLoaded)await timeout(ready,35000,'3Dシーンの準備に失敗しました。');if(!isActive(c))return;
  if(next==='ar')await startCamera(c,data);else st('羊と花火の3D演出');
 }catch(e){errorStage(c,e)}
}
$('start').onclick=()=>openStage('ar');$('preview').onclick=()=>openStage('preview');$('retry').onclick=()=>openStage(mode);$('switch').onclick=()=>openStage(mode==='ar'?'preview':'ar');$('close').onclick=endStage;
document.addEventListener('visibilitychange',()=>{if(document.hidden)endStage()});
window.addEventListener('pagehide',endStage);
window.addEventListener('beforeunload',endStage);
