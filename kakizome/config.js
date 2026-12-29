/* Shared, data-only settings. Does not read storage or make any network requests. */
(function(global){
'use strict';
const defaults=Object.freeze({schemaVersion:1,template:'sheep-calligraphy',publicUrl:'https://kenichi32.github.io/ar-nenga-2027/kakizome/',printGuide:'スマートフォンでAR年賀状をお楽しみください。',printGuideSub:'QRコードを読み取って、絵柄全体にかざしてください。',hornColor:'#211917',hornShape:'classic',markerFrame:'washi',greetingFont:'strokes',commentFont:'sans',greeting:'謹賀新年',comment:'笑顔あふれる一年になりますように',year:'2027',seal:'未',backgroundColor:'#00b2b3',textColor:'#ffce71',commentColor:'#ffffff',sealColor:'#b34238',costume:'deel',sheepPhone:true,drumEnabled:true,sheepScale:1,sheepX:0,sheepY:0,duration:19,bowEnabled:true,sparklesEnabled:true});
const bounds=Object.freeze({sheepScale:[.65,1.35],sheepX:[-.35,.35],sheepY:[-.20,.20],duration:[10,35]});
const lengths=Object.freeze({greeting:24,comment:60,year:12,seal:2,printGuide:36,printGuideSub:48});
const choices={template:['sheep-calligraphy'],hornShape:['classic','compact'],markerFrame:['washi','geometric'],greetingFont:['strokes','serif','sans'],commentFont:['sans','serif'],costume:['none','deel']};
const colors=['hornColor','backgroundColor','textColor','commentColor','sealColor'];
function validate(value){
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('JSONは設定オブジェクトである必要があります。');
 if(value.schemaVersion!==undefined&&value.schemaVersion!==1)throw Error('未対応の設定バージョンです。');
 const out={...defaults};
 for(const [key,v] of Object.entries(value)){
  if(!Object.prototype.hasOwnProperty.call(defaults,key))throw Error('未対応の設定項目: '+key);
  if(key==='schemaVersion')continue;
  if(key==='publicUrl'){if(typeof v!=='string'||v.length>512)throw Error('公開URLが正しくありません。');let u;try{u=new URL(v)}catch{throw Error('公開URLをHTTPS形式で入力してください。')}if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash)throw Error('公開URLには公開HTTPSアドレスのみ指定できます。');out[key]=u.href;}else if(Object.prototype.hasOwnProperty.call(choices,key)){if(!choices[key].includes(v))throw Error(key+' の選択値が不正です。');out[key]=v;}else if(Object.prototype.hasOwnProperty.call(lengths,key)){
   if(typeof v!=='string'||Array.from(v).length>lengths[key]||(/[\u0000-\u0008\u000b-\u001f\u007f]/u).test(v))throw Error(key+' の文字数または形式が正しくありません。');
   if(key==='greeting'&&!v.trim())throw Error('挨拶文を入力してください。');
   if(key!=='comment'&&/\n/u.test(v))throw Error(key+' には改行を使用できません。');
   out[key]=v;
  }else if(colors.includes(key)){
   if(typeof v!=='string'||!/^#[0-9a-f]{6}$/i.test(v))throw Error(key+' は #RRGGBB 形式の色を指定してください。');out[key]=v.toLowerCase();
  }else if(Object.prototype.hasOwnProperty.call(bounds,key)){
   const [lo,hi]=bounds[key];if(typeof v!=='number'||!Number.isFinite(v)||v<lo||v>hi)throw Error(key+' は '+lo+'〜'+hi+' の値を指定してください。');const step=key==='duration'?1:.05;if(Math.abs(v/step-Math.round(v/step))>1e-7)throw Error(key+' の刻み幅は '+step+' です。');out[key]=v;
  }else if(typeof defaults[key]==='boolean'){
   if(typeof v!=='boolean')throw Error(key+' は true または false を指定してください。');out[key]=v;
  }
 }
 return out;
}
global.NengaConfig={defaults,bounds,lengths,validate};
})(window);
