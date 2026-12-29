'use strict';
const $=id=>document.getElementById(id),root=new URL('.',location.href),version=new URL(document.currentScript.src).search;
window.AFRAME_CDN_ROOT=new URL('vendor/aframe/',root).href;
const loaded=new Map();
function script(file){if(!loaded.has(file)){const task=new Promise((ok,no)=>{const s=document.createElement('script');s.src=new URL(file+version,root).href;s.async=false;s.onload=ok;s.onerror=()=>{s.remove();no(Error('ライブラリの読み込みに失敗しました。'));};document.head.append(s)});loaded.set(file,task);task.catch(()=>loaded.delete(file))}return loaded.get(file)}
const timeout=(p,ms,msg)=>{let id;return Promise.race([p,new Promise((_,no)=>id=setTimeout(()=>no(new Error(msg)),ms))]).finally(()=>clearTimeout(id))};
let libraryPromise;
async function libraries(){if(!libraryPromise)libraryPromise=(async()=>{
 await script('vendor/aframe/aframe-v1.5.0-csp.min.js');if(!window.AFRAME?.THREE)throw Error('A-Frameの初期化に失敗しました。');
 await script('vendor/mind-ar/mindar-image-aframe.prod.js');if(!window.MINDAR?.IMAGE?.Controller)throw Error('MindARの初期化に失敗しました。');
 await script('config.js');await script('marker.js');await script('kakizome.js');await script('kakizome-aframe.js');
 const res=await fetch('./config.json'+version,{cache:'no-cache',credentials:'same-origin'});if(!res.ok)throw Error('設定ファイルを読み込めません。');window.NENGA_SETTINGS=NengaConfig.validate(await res.json());
})().catch(e=>{libraryPromise=null;throw e});return libraryPromise}
async function getMind(){const r=await fetch('./targets.mind'+version,{credentials:'same-origin',cache:'no-cache'});if(!r.ok||r.headers.get('content-type')?.includes('text/html'))throw Error('認識データがありません。');return r.arrayBuffer()}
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
 $('stage').hidden=false;document.body.style.overflow='hidden';$('retry').hidden=true;$('reticle').hidden=true;st('演出を読み込み中…');
 try{
  if(next==='ar'&&(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia))throw Error('カメラが利用できません。HTTPSのURLをSafari / Chromeで開いてください。');
  await timeout(libraries(next==='ar'),35000,'ライブラリの読み込みに時間がかかっています。');if(!isActive(c))return;
  let data=null;if(next==='ar'){data=await timeout(getMind(t=>{if(isActive(c))st(t)}),180000,'認識データの生成がタイムアウトしました。');if(!isActive(c))return;}
  const s=document.createElement('a-scene');c.scene=s;s.setAttribute('embedded','');s.setAttribute('vr-mode-ui','enabled: false');s.setAttribute('device-orientation-permission-ui','enabled: false');s.setAttribute('renderer','colorManagement: true; alpha: true; antialias: true');s.setAttribute('loading-screen','enabled: false');s.setAttribute('inspector','url: vendor/disabled-inspector.js');
  if(next==='ar')s.setAttribute('mindar-image','imageTargetSrc: targets.mind; autoStart: false; uiScanning: no; uiLoading: no; uiError: no');
  else s.setAttribute('background','color: #1b3f43');
  s.innerHTML='<a-entity light="type: ambient; intensity: 1.2"></a-entity><a-entity light="type: directional; intensity: 2; color: #fff3dc" position="-2 3 4"></a-entity><a-entity light="type: directional; intensity: 0.8; color: #b3e7ff" position="2 -1 2"></a-entity><a-camera position="'+(next==='ar'?'0 0 0':'0 0 1.45')+'" look-controls="enabled: false" wasd-controls="enabled: false"></a-camera><a-entity id="anchor" '+(next==='ar'?'mindar-image-target="targetIndex: 0"':'position="0 -0.02 0"')+'><a-entity kakizome-show></a-entity></a-entity>';
  const anchor=s.querySelector('#anchor');if(next==='ar'){anchor.addEventListener('targetFound',()=>{if(isActive(c)){st('認識しました！');$('reticle').hidden=true}});anchor.addEventListener('targetLost',()=>{if(isActive(c)){st('年賀状を探しています');$('reticle').hidden=false}});}
  const ready=new Promise(ok=>s.addEventListener('loaded',ok,{once:true}));$('scene-wrap').append(s);if(!s.hasLoaded)await timeout(ready,35000,'3Dシーンの準備に失敗しました。');if(!isActive(c))return;
  if(next==='ar')await startCamera(c,data);else st('羊と花火の3D演出');
 }catch(e){errorStage(c,e)}
}
$('start').onclick=()=>openStage('ar');$('retry').onclick=()=>openStage(mode);$('close').onclick=endStage;
document.addEventListener('visibilitychange',()=>{if(document.hidden)endStage()});
window.addEventListener('pagehide',endStage);
window.addEventListener('beforeunload',endStage);
