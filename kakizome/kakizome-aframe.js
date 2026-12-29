/* Optional adapter, not used by the local editor. Load config.js and kakizome.js after A-Frame. */
(function(){
'use strict';
if(!window.AFRAME||!window.Kakizome||!window.NengaConfig)throw Error('Load A-Frame, config.js and kakizome.js before this adapter.');
AFRAME.registerComponent('kakizome-show',{
 schema:{autoplay:{type:'boolean',default:false}},
 init(){
  // Set this data-only object before creating the scene (e.g. parsed from a local config file).
  const config=NengaConfig.validate(window.NENGA_SETTINGS||{});
  this.anim=Kakizome.create(AFRAME.THREE,{config,showCard:false,showPrinted:false});
  this.anim.root.scale.setScalar(1/this.anim.markerWidth);
  this.el.setObject3D('kakizome-show',this.anim.root);
  this.t=0;this.running=this.data.autoplay;
  this.anchor=this.el.parentElement;
  this.found=()=>{this.t=0;this.anim.update(0);this.running=true};
  this.lost=()=>{this.running=false;this.t=0;this.anim.update(0)};
  this.anchor?.addEventListener('targetFound',this.found);
  this.anchor?.addEventListener('targetLost',this.lost);
  this.el.addEventListener('kakizome-replay',this.found);
 },
 tick(time,delta){if(!this.running)return;this.t=Math.min(this.anim.duration,this.t+Math.max(0,delta)/1000);this.anim.update(this.t);if(this.t>=this.anim.duration)this.running=false},
 pause(){this.running=false},
 remove(){this.running=false;this.anchor?.removeEventListener('targetFound',this.found);this.anchor?.removeEventListener('targetLost',this.lost);this.el.removeEventListener('kakizome-replay',this.found);this.el.removeObject3D('kakizome-show');this.anim.dispose()}
});
})();
