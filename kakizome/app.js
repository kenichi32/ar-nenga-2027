'use strict';
const $=id=>document.getElementById(id),root=new URL('.',location.href),version=new URL(document.currentScript.src).search;
window.AFRAME_CDN_ROOT=new URL('vendor/aframe/',root).href;
const loaded=new Map();
function script(file){if(!loaded.has(file)){const task=new Promise((ok,no)=>{const el=document.createElement('script');el.src=new URL(file+version,root).href;el.async=true;el.onload=ok;el.onerror=()=>{el.remove();no(Error(file+' の読み込みに失敗しました。'));};document.head.append(el)});loaded.set(file,task);task.catch(()=>loaded.delete(file))}return loaded.get(file)}
const timeout=(p,ms,msg)=>{let id;return Promise.race([p,new Promise((_,no)=>id=setTimeout(()=>no(new Error(msg)),ms))]).finally(()=>clearTimeout(id))};
// Let Safari paint each step before beginning expensive JavaScript work.
async function step(c,label){if(!isActive(c))throw new DOMException('終了しました','AbortError');st(label);await new Promise(ok=>setTimeout(ok,85));if(!isActive(c))throw new DOMException('終了しました','AbortError')}
async function libraries(c){
 const stages=[
  ['vendor/aframe/aframe-v1.5.0-csp.min.js','3Dエンジンを読み込み中…',()=>window.AFRAME?.THREE],
  ['vendor/mind-ar/mindar-image-aframe.prod.js','画像認識エンジンを読み込み中…',()=>window.MINDAR?.IMAGE?.Controller],
  ['config.js','設定を読み込み中…',()=>window.NengaConfig],
  ['marker.js','年賀状の絵柄を準備中…',()=>window.MarkerDesign],
  ['drum-art.js','ドラムのイラストを読み込み中…',()=>window.NengaDrumArt],
  ['kakizome.js','書き初め演出を読み込み中…',()=>window.Kakizome],
  ['kakizome-aframe.js','3D演出を準備中…',()=>window.AFRAME?.components?.['kakizome-show']]
 ];
 for(const [file,label,check] of stages){
  await step(c,label);
  await timeout(script(file),25000,label.replace('…','')+'に時間がかかっています。再試行してください。');
  if(!check())throw Error(label.replace('…','')+'に失敗しました。');
 }
 await step(c,'年賀状の設定を確認中…');
 const res=await timeout(fetch('./config.json'+version,{cache:'no-cache',credentials:'same-origin',signal:c.abort.signal}),15000,'設定データの取得がタイムアウトしました。');if(!res.ok)throw Error('設定ファイルを読み込めません。');
 window.NENGA_SETTINGS=NengaConfig.validate(await timeout(res.json(),15000,'設定データの取得がタイムアウトしました。'));
}
async function getMind(c){await step(c,'画像認識データを読み込み中…');const r=await timeout(fetch('./targets.mind'+version,{credentials:'same-origin',cache:'no-cache',signal:c.abort.signal}),20000,'認識データの取得がタイムアウトしました。');if(!r.ok||r.headers.get('content-type')?.includes('text/html'))throw Error('認識データがありません。');return timeout(r.arrayBuffer(),20000,'認識データの取得がタイムアウトしました。')}
let mode='',session=0,active=null;
const st=text=>$('stage-status').textContent=text;
const isActive=c=>active===c&&!c.closed&&!document.hidden;
const zoomLevels=[1,1.25,1.5];
function setZoom(c,step){c.zoom=step;$('scene-wrap').style.transform='scale('+zoomLevels[step]+')';$('zoom').textContent='拡大 '+zoomLevels[step]+'×';}
function setComment(c,show){
 const text=window.NENGA_SETTINGS?.comment?.trim()||'',el=$('large-comment');el.replaceChildren();
 // Add safe wrapping opportunities between words on narrow landscape sidebars.
 if(typeof Intl.Segmenter==='function'){
  el.classList.add('segmented');
  const lines=text.split('\n');lines.forEach((line,i)=>{
   if(i)el.append(document.createElement('br'));
   const words=[...new Intl.Segmenter('ja',{granularity:'word'}).segment(line)];
   words.forEach((word,j)=>{if(j)el.append(document.createElement('wbr'));el.append(document.createTextNode(word.segment));});
  });
 }else{el.classList.remove('segmented');el.textContent=text;}
 el.hidden=!show||!text;
}
function stopController(controller){
 if(!controller)return;
 try{controller.stopProcessVideo()}catch{}
 // Give an in-flight worker match time to return before disposing resources.
 setTimeout(()=>{try{controller.dispose()}catch{}try{controller.worker?.terminate()}catch{}},220);
}
const stopTracks=stream=>{try{stream?.getTracks().forEach(track=>track.stop())}catch{}};
function dispose(c){
 if(!c||c.closed)return;
 c.closed=true;c.abort.abort();
 if(c.cleanupLayout)c.cleanupLayout();
 clearTimeout(c.rebuildTimer);clearInterval(c.poll);clearTimeout(c.commentTimer);
 if(c.resetTracking)c.resetTracking();
 // Stop every track even if AR initialization did not complete.
 stopTracks(c.stream);
 if(c.video){stopTracks(c.video.srcObject);try{c.video.pause();c.video.srcObject=null}catch{}c.video.remove()}
 stopController(c.controller);
 if(c.scene){const system=c.scene.systems?.['mindar-image-system'];if(system)system.stop=()=>{};try{c.scene.pause()}catch{}try{c.scene.remove()}catch{}try{c.scene.renderer?.dispose()}catch{}}
 if(active===c)active=null;
 $('scene-wrap').querySelectorAll('video').forEach(v=>{stopTracks(v.srcObject);try{v.srcObject=null}catch{}v.remove()});
}
function endStage(){session++;const c=active;dispose(c);$('scene-wrap').replaceChildren();$('scene-wrap').style.transform='';$('stage').hidden=true;document.body.style.overflow='';}
function errorStage(c,e){if(!isActive(c))return;dispose(c);$('reticle').hidden=true;$('retry').hidden=false;$('zoom').hidden=true;$('large-comment').hidden=true;st(e?.name==='NotAllowedError'?'カメラが許可されませんでした。Safari / Chromeの設定を確認してください。':e?.message||'起動できませんでした。')}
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
// Stabilize small tracking fluctuations without pinning AR to the screen.
// Translation units correspond to the target image pixels. Quaternion slerp
// avoids distorted rotations caused by averaging 4x4 matrices directly.
function createPoseFilter(T,targetWidth){
 const p=new T.Vector3(),q=new T.Quaternion(),scale=new T.Vector3();
 const targetP=new T.Vector3(),targetQ=new T.Quaternion(),targetS=new T.Vector3(),matrix=new T.Matrix4(),output=new T.Matrix4();
 const deadP=Math.max(2,targetWidth*.0055),deadQ=Math.PI/180*.75,deadS=.0025;
 let initialized=false,last=0;
 function update(values,now){
  matrix.fromArray(values);matrix.decompose(targetP,targetQ,targetS);
  if(!initialized){p.copy(targetP);q.copy(targetQ);scale.copy(targetS);initialized=true;last=now;return output.compose(p,q,scale).toArray();}
  const dt=Math.min(.09,Math.max(.012,(now-last)/1000));last=now;
  const distance=p.distanceTo(targetP),angle=q.angleTo(targetQ),sizeDistance=scale.distanceTo(targetS);
  // Rapid intentional movements catch up faster, but tiny jitter is held still.
  const tau=Math.max(.12,.28-.16*Math.min(1,Math.max(distance/(targetWidth*.16),angle/.30)));
  const alpha=1-Math.exp(-dt/tau);
  if(distance>deadP)p.lerp(targetP,alpha*(1-deadP/distance));
  if(angle>deadQ)q.slerp(targetQ,alpha*(1-deadQ/angle));
  if(sizeDistance>deadS)scale.lerp(targetS,alpha*(1-deadS/sizeDistance));
  return output.compose(p,q,scale).toArray();
 }
 return {update};
}
function requestCamera(c){
 st('カメラの使用を許可してください');
 // Called directly from the tap handler, before loading libraries, for iOS.
 const request=navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:960,max:1280},height:{ideal:720,max:1280},frameRate:{ideal:24,max:30}}});
 request.then(stream=>{if(!isActive(c))stopTracks(stream);else c.stream=stream}).catch(()=>{});
 return timeout(request,60000,'カメラの許可待ちがタイムアウトしました。');
}
async function startCamera(c, data){
 const system=c.scene.systems['mindar-image-system'];
 if(!system)throw Error('ARエンジンを起動できません。');
 const stream=c.stream;
 if(!stream||!isActive(c)){stopTracks(stream);return}
 await step(c,'カメラ映像を準備中…');
 c.stream=stream;
 const video=document.createElement('video');c.video=video;
 video.autoplay=true;video.muted=true;video.defaultMuted=true;video.playsInline=true;video.setAttribute('playsinline','');video.setAttribute('aria-hidden','true');video.className='ar-camera-video';
 $('scene-wrap').prepend(video);system.container=$('scene-wrap');system.video=video;
 video.srcObject=stream;await waitVideo(c);if(!isActive(c))return;
 // MindAR's InputLoader draws using video.width/height, not video.videoWidth/Height.
 // A CSS-sized video has width/height DOM properties of 0 unless set explicitly.
 video.width=video.videoWidth;video.height=video.videoHeight;
 await timeout(video.play(),15000,'カメラ映像を再生できませんでした。');if(!isActive(c))return;
 // MindAR precomputes image tensors and its projection matrix at the initial
 // video dimensions. Rebuild both after the actual camera frame size changes.
 const Controller=window.MINDAR.IMAGE.Controller;
 function dimensions(){return [video.videoWidth,video.videoHeight]}
 const poses=new Map(),lossTimers=new Map();
 function resetTracking(){
  for(const timer of lossTimers.values())clearTimeout(timer);
  lossTimers.clear();poses.clear();
 }
 c.resetTracking=resetTracking;
 function hideAnchors(){resetTracking();for(const a of system.anchorEntities)a.el.updateWorldMatrix(null);}
 function applyTrackedPose(a,worldMatrix,targetWidth){
  const index=a.targetIndex;
  if(worldMatrix===null){
   // Hold through a brief detection dropout rather than flashing/restarting.
   if(!lossTimers.has(index))lossTimers.set(index,setTimeout(()=>{
    lossTimers.delete(index);poses.delete(index);if(isActive(c))a.el.updateWorldMatrix(null);
   },450));
   return;
  }
  const pending=lossTimers.get(index);if(pending){clearTimeout(pending);lossTimers.delete(index);}
  let filter=poses.get(index);
  if(!filter){filter=createPoseFilter(AFRAME.THREE,targetWidth);poses.set(index,filter);}
  a.el.updateWorldMatrix(filter.update(worldMatrix,performance.now()));
 }
 function fit(){
  if(!isActive(c)||!c.controller||!video.videoWidth||!video.videoHeight)return;
  try{system._resize()}catch{}
 }
 function rebuild(){
  if(!isActive(c))return;
  const [w,h]=dimensions();if(!w||!h)return;
  if(c.controller&&c.inputW===w&&c.inputH===h&&!c.forceRebuild){fit();return;}
  c.forceRebuild=false;
  const previous=c.controller;c.controller=null;system.controller=null;
  stopController(previous);hideAnchors();
  video.width=w;video.height=h;
  c.inputW=w;c.inputH=h;
  const controller=new Controller({inputWidth:w,inputHeight:h,maxTrack:system.maxTrack,filterMinCF:system.filterMinCF,filterBeta:system.filterBeta,missTolerance:system.missTolerance,warmupTolerance:system.warmupTolerance,onUpdate:update=>{
   if(!isActive(c)||c.controller!==controller||video.videoWidth!==w||video.videoHeight!==h||update.type!=='updateMatrix')return;
   for(const a of system.anchorEntities)if(a.targetIndex===update.targetIndex)applyTrackedPose(a,update.worldMatrix,controller.markerDimensions?.[a.targetIndex]?.[0]||1110);
  }});
  c.controller=controller;system.controller=controller;
  const {dimensions:targetSizes}=controller.addImageTargetsFromBuffer(data);if(!targetSizes?.length)throw Error('認識データが正しくありません。');
  for(const {el,targetIndex} of system.anchorEntities)if(targetIndex<targetSizes.length)el.setupMarker(targetSizes[targetIndex]);
  fit();controller.dummyRun(video);
  st('年賀状を枠に合わせてください');$('reticle').hidden=false;
  $('zoom').hidden=false;controller.processVideo(video);
 }
 function schedule(force=false){
  if(!isActive(c))return;
  const [w,h]=dimensions();if(!w||!h)return;
  if(force)c.forceRebuild=true;
  if(c.controller&&(c.inputW!==w||c.inputH!==h||c.forceRebuild)){
   // Stop the old frame loop immediately; allow the browser camera to settle.
   const old=c.controller;c.controller=null;system.controller=null;stopController(old);hideAnchors();
   st('向きに合わせて認識を調整中…');$('reticle').hidden=false;
  }
  if(!c.controller){
   clearTimeout(c.rebuildTimer);c.rebuildTimer=setTimeout(()=>{try{rebuild()}catch(e){errorStage(c,e)}},240);
  }else{fit();requestAnimationFrame(fit);}
 }
 // Debounce orientation changes (including a delayed intrinsic video resize on iOS).
 let orientation=$('stage').clientWidth>$('stage').clientHeight;
 const viewportChanged=()=>{const next=$('stage').clientWidth>$('stage').clientHeight;const rotated=next!==orientation;orientation=next;schedule(rotated)};
 const videoChanged=()=>schedule();
 const rotated=()=>{schedule(true)};
 window.addEventListener('resize',viewportChanged);
 window.addEventListener('orientationchange',rotated);
 window.visualViewport?.addEventListener('resize',viewportChanged);
 video.addEventListener('resize',videoChanged);
 const observer=typeof ResizeObserver==='function'?new ResizeObserver(viewportChanged):null;
 observer?.observe($('stage'));
 c.cleanupLayout=()=>{window.removeEventListener('resize',viewportChanged);window.removeEventListener('orientationchange',rotated);window.visualViewport?.removeEventListener('resize',viewportChanged);video.removeEventListener('resize',videoChanged);observer?.disconnect();}
 // A few mobile browsers omit the video resize event.
 c.poll=setInterval(()=>{if(isActive(c)&&c.controller&&(video.videoWidth!==c.inputW||video.videoHeight!==c.inputH))schedule()},250);
 for(const track of stream.getTracks())track.addEventListener('ended',()=>{if(isActive(c))errorStage(c,new Error('カメラが停止しました。もう一度お試しください。'))},{once:true});
 await step(c,'画像認識を初期化中…');
 rebuild();
}
async function openStage(next){
 const run=++session;dispose(active);$('scene-wrap').replaceChildren();
 const c={run,closed:false,abort:new AbortController(),scene:null,stream:null,controller:null,video:null,zoom:0};active=c;mode=next;
 $('zoom').textContent='拡大 1×';
 $('stage').hidden=false;$('stage').dataset.mode=next;$('scene-wrap').style.transform='';document.body.style.overflow='hidden';for(const id of ['retry','reticle','zoom','large-comment'])$(id).hidden=true;st('ARを起動中…');
 try{
  if(next==='ar'&&(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia))throw Error('カメラが利用できません。HTTPSのURLをSafari / Chromeで開いてください。');
  if(next==='ar'){const stream=await requestCamera(c);if(!isActive(c)){stopTracks(stream);return}c.stream=stream;}
  await libraries(c);if(!isActive(c))return;
  let data=null;if(next==='ar'){data=await getMind(c);if(!isActive(c))return;}
  await step(c,'3D画面を初期化中…');
  const s=document.createElement('a-scene');c.scene=s;s.setAttribute('embedded','');s.setAttribute('vr-mode-ui','enabled: false');s.setAttribute('device-orientation-permission-ui','enabled: false');s.setAttribute('renderer','colorManagement: true; alpha: true; antialias: false; maxCanvasWidth: 1000; maxCanvasHeight: 1000');s.setAttribute('loading-screen','enabled: false');s.setAttribute('inspector','url: vendor/disabled-inspector.js');
  if(next==='ar')s.setAttribute('mindar-image','imageTargetSrc: targets.mind; autoStart: false; uiScanning: no; uiLoading: no; uiError: no');
  else s.setAttribute('background','color: #1b3f43');
  s.innerHTML='<a-entity light="type: ambient; intensity: 1.2"></a-entity><a-entity light="type: directional; intensity: 2; color: #fff3dc" position="-2 3 4"></a-entity><a-entity light="type: directional; intensity: 0.8; color: #b3e7ff" position="2 -1 2"></a-entity><a-camera position="'+(next==='ar'?'0 0 0':'0 0 1.45')+'" look-controls="enabled: false" wasd-controls="enabled: false"></a-camera><a-entity id="anchor" '+(next==='ar'?'mindar-image-target="targetIndex: 0"':'position="0 -0.02 0"')+'><a-entity kakizome-show></a-entity></a-entity>';
  const anchor=s.querySelector('#anchor');if(next==='ar'){
   anchor.addEventListener('targetFound',()=>{if(isActive(c)){
    st('認識しました！');$('reticle').hidden=true;
    // Keep the recognition trigger, then offer a readable message after the animation.
    clearTimeout(c.commentTimer);c.commentTimer=setTimeout(()=>{if(isActive(c)&&anchor.object3D.visible)setComment(c,true)},(window.NENGA_SETTINGS?.duration||19)*1000);
   }});
   anchor.addEventListener('targetLost',()=>{if(isActive(c)){clearTimeout(c.commentTimer);setComment(c,false);st('年賀状を探しています');$('reticle').hidden=false;}});
  }
  const ready=new Promise((ok,no)=>{s.addEventListener('loaded',ok,{once:true});s.addEventListener('render-target-loaded',()=>{const canvas=s.canvas;if(canvas)canvas.addEventListener('webglcontextlost',()=>{if(isActive(c))errorStage(c,new Error('3D描画が停止しました。Safariの他のタブを閉じて再試行してください。'))},{once:true})},{once:true});});$('scene-wrap').append(s);if(!s.hasLoaded)await timeout(ready,20000,'3D画面の準備がタイムアウトしました。Safariの他のタブを閉じて再試行してください。');if(!isActive(c))return;
  if(next==='ar')await startCamera(c,data);else st('羊と花火の3D演出');
 }catch(e){errorStage(c,e)}
}
$('start').onclick=()=>openStage('ar');$('retry').onclick=()=>openStage(mode);$('close').onclick=endStage;
$('zoom').onclick=()=>{if(active&&mode==='ar')setZoom(active,(active.zoom+1)%zoomLevels.length)};

document.addEventListener('visibilitychange',()=>{if(document.hidden)endStage()});
window.addEventListener('pagehide',endStage);
window.addEventListener('beforeunload',endStage);
