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
 await script('config.js');await script('marker.js');await script('drum-art.js');await script('kakizome.js');await script('kakizome-aframe.js');
 const res=await fetch('./config.json'+version,{cache:'no-cache',credentials:'same-origin'});if(!res.ok)throw Error('設定ファイルを読み込めません。');window.NENGA_SETTINGS=NengaConfig.validate(await res.json());
})().catch(e=>{libraryPromise=null;throw e});return libraryPromise}
async function getMind(){const r=await fetch('./targets.mind'+version,{credentials:'same-origin',cache:'no-cache'});if(!r.ok||r.headers.get('content-type')?.includes('text/html'))throw Error('認識データがありません。');return r.arrayBuffer()}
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
 if(c.previewFrame)cancelAnimationFrame(c.previewFrame);
 if(c.previewAnim)c.previewAnim.dispose();
 if(c.previewRenderer){c.previewRenderer.dispose();c.previewRenderer.domElement.remove();}
 // Stop every track even if AR initialization did not complete.
 stopTracks(c.stream);
 if(c.video){stopTracks(c.video.srcObject);try{c.video.pause();c.video.srcObject=null}catch{}c.video.remove()}
 stopController(c.controller);
 if(c.scene){const system=c.scene.systems?.['mindar-image-system'];if(system)system.stop=()=>{};try{c.scene.pause()}catch{}try{c.scene.remove()}catch{}}
 if(active===c)active=null;
 $('scene-wrap').querySelectorAll('video').forEach(v=>{stopTracks(v.srcObject);try{v.srcObject=null}catch{}v.remove()});
}
function endStage(){session++;const c=active;dispose(c);$('scene-wrap').replaceChildren();$('scene-wrap').style.transform='';$('stage').hidden=true;document.body.style.overflow='';}
function errorStage(c,e){if(!isActive(c))return;dispose(c);$('reticle').hidden=true;$('retry').hidden=false;$('zoom').hidden=true;$('enlarge').hidden=true;$('read-comment').hidden=true;$('large-comment').hidden=true;st(e?.name==='NotAllowedError'?'カメラが許可されませんでした。Safari / Chromeの設定を確認してください。':e?.message||'起動できませんでした。')}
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
 // MindAR precomputes image tensors and its projection matrix at the initial
 // video dimensions. Rebuild both after the actual camera frame size changes.
 const Controller=window.MINDAR.IMAGE.Controller;
 function dimensions(){return [video.videoWidth,video.videoHeight]}
 function hideAnchors(){for(const a of system.anchorEntities)a.el.updateWorldMatrix(null);}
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
   for(const a of system.anchorEntities)if(a.targetIndex===update.targetIndex)a.el.updateWorldMatrix(update.worldMatrix);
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
 rebuild();
}
// Camera-free full-card view: retains all the artwork, fits the available
// portrait/landscape viewport, and shows the message as large HTML text.
function startPreview(c){
 const T=AFRAME.THREE,wrap=$('scene-wrap'),cfg=window.NENGA_SETTINGS;
 const renderer=new T.WebGLRenderer({antialias:true,alpha:false});
 c.previewRenderer=renderer;renderer.setPixelRatio(Math.min(devicePixelRatio||1,2));renderer.setClearColor(0xe3eee9);
 if(T.SRGBColorSpace)renderer.outputColorSpace=T.SRGBColorSpace;
 renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.18;
 wrap.appendChild(renderer.domElement);
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(35,1,.1,50);
 scene.add(new T.HemisphereLight(0xfff7e2,0x567476,2.1));
 const light=new T.DirectionalLight(0xfff0ce,2.9);light.position.set(-3,4,6);scene.add(light);
 const fill=new T.DirectionalLight(0xc0edff,1.4);fill.position.set(3,-1,4);scene.add(fill);
 const anim=Kakizome.create(T,{config:cfg});c.previewAnim=anim;scene.add(anim.root);
 let time=anim.duration,playing=false,last=0;
 function layout(){
  const w=wrap.clientWidth,h=wrap.clientHeight;if(!w||!h)return;
  renderer.setSize(w,h,false);camera.aspect=w/h;
  // Fit the card and extruded text with a small safety margin.
  const halfV=Math.tan(camera.fov*Math.PI/360);
  const distance=Math.max(2.25/2/halfV,3.7/2/(halfV*camera.aspect))*1.04+.24;
  camera.position.set(0,0,distance);camera.lookAt(0,0,0);camera.updateProjectionMatrix();
 }
 const observer=typeof ResizeObserver==='function'?new ResizeObserver(layout):null;observer?.observe(wrap);
 window.addEventListener('resize',layout);c.cleanupLayout=()=>{observer?.disconnect();window.removeEventListener('resize',layout);};
 $('replay').hidden=false;$('back-ar').hidden=false;$('read-comment').hidden=!cfg.comment.trim();
 function finish(){playing=false;st('完成した年賀状');setComment(c,true);$('replay').textContent='もう一度再生';}
 $('replay').onclick=()=>{time=0;playing=true;last=0;setComment(c,false);st('羊の書き初め');$('replay').textContent='最初から再生';};
 layout();anim.update(time);finish();
 function frame(ts){
  if(!isActive(c))return;
  if(playing){time=Math.min(anim.duration,time+(last?(ts-last)/1000:0));anim.update(time);if(time>=anim.duration)finish();}
  last=ts;renderer.render(scene,camera);c.previewFrame=requestAnimationFrame(frame);
 }
 c.previewFrame=requestAnimationFrame(frame);
}

async function openStage(next){
 const run=++session;dispose(active);$('scene-wrap').replaceChildren();
 const c={run,closed:false,abort:new AbortController(),scene:null,stream:null,controller:null,video:null,zoom:0};active=c;mode=next;
 $('zoom').textContent='拡大 1×';
 $('stage').hidden=false;$('stage').dataset.mode=next;$('scene-wrap').style.transform='';document.body.style.overflow='hidden';for(const id of ['retry','reticle','zoom','enlarge','read-comment','large-comment','replay','back-ar'])$(id).hidden=true;st('演出を読み込み中…');
 try{
  if(next==='ar'&&(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia))throw Error('カメラが利用できません。HTTPSのURLをSafari / Chromeで開いてください。');
  await timeout(libraries(next==='ar'),35000,'ライブラリの読み込みに時間がかかっています。');if(!isActive(c))return;
  let data=null;if(next==='ar'){data=await timeout(getMind(t=>{if(isActive(c))st(t)}),180000,'認識データの生成がタイムアウトしました。');if(!isActive(c))return;}
  if(next==='preview'){startPreview(c);return;}
  const s=document.createElement('a-scene');c.scene=s;s.setAttribute('embedded','');s.setAttribute('vr-mode-ui','enabled: false');s.setAttribute('device-orientation-permission-ui','enabled: false');s.setAttribute('renderer','colorManagement: true; alpha: true; antialias: true');s.setAttribute('loading-screen','enabled: false');s.setAttribute('inspector','url: vendor/disabled-inspector.js');
  if(next==='ar')s.setAttribute('mindar-image','imageTargetSrc: targets.mind; autoStart: false; uiScanning: no; uiLoading: no; uiError: no');
  else s.setAttribute('background','color: #1b3f43');
  s.innerHTML='<a-entity light="type: ambient; intensity: 1.2"></a-entity><a-entity light="type: directional; intensity: 2; color: #fff3dc" position="-2 3 4"></a-entity><a-entity light="type: directional; intensity: 0.8; color: #b3e7ff" position="2 -1 2"></a-entity><a-camera position="'+(next==='ar'?'0 0 0':'0 0 1.45')+'" look-controls="enabled: false" wasd-controls="enabled: false"></a-camera><a-entity id="anchor" '+(next==='ar'?'mindar-image-target="targetIndex: 0"':'position="0 -0.02 0"')+'><a-entity kakizome-show></a-entity></a-entity>';
  const anchor=s.querySelector('#anchor');if(next==='ar'){
   anchor.addEventListener('targetFound',()=>{if(isActive(c)){
    st('認識しました！');$('reticle').hidden=true;$('enlarge').hidden=false;
    $('read-comment').hidden=!window.NENGA_SETTINGS?.comment?.trim();
    // Keep the recognition trigger, then offer a readable message after the animation.
    clearTimeout(c.commentTimer);c.commentTimer=setTimeout(()=>{if(isActive(c)&&anchor.object3D.visible)setComment(c,true)},(window.NENGA_SETTINGS?.duration||19)*1000);
   }});
   anchor.addEventListener('targetLost',()=>{if(isActive(c)){clearTimeout(c.commentTimer);st('年賀状を探しています');$('reticle').hidden=false;}});
  }
  const ready=new Promise(ok=>s.addEventListener('loaded',ok,{once:true}));$('scene-wrap').append(s);if(!s.hasLoaded)await timeout(ready,35000,'3Dシーンの準備に失敗しました。');if(!isActive(c))return;
  if(next==='ar')await startCamera(c,data);else st('羊と花火の3D演出');
 }catch(e){errorStage(c,e)}
}
$('start').onclick=()=>openStage('ar');$('retry').onclick=()=>openStage(mode);$('close').onclick=endStage;
$('zoom').onclick=()=>{if(active&&mode==='ar')setZoom(active,(active.zoom+1)%zoomLevels.length)};
$('enlarge').onclick=()=>openStage('preview');$('back-ar').onclick=()=>openStage('ar');
$('read-comment').onclick=()=>{if(active)setComment(active,$('large-comment').hidden)};

document.addEventListener('visibilitychange',()=>{if(document.hidden)endStage()});
window.addEventListener('pagehide',endStage);
window.addEventListener('beforeunload',endStage);
