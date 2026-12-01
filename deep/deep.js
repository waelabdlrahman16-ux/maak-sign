/* Maak deep reader (continuous Egyptian Sign Language -> Arabic words), runs fully on the phone.
   1. frameRawFace(result,W,H): one HolisticLandmarker result -> the tracker frame of track.py frame_raw (hands, hipY, 20 face points).
   2. feats(frames): exact port of build_pairs.feats -> 47 numbers per frame (float16-rounded, like the training data).
   3. Reader: 12 fps rolling buffer; while the hands are up, every ~0.5 s runs the word model (ONNX) on the last
      up-to-240 frames, applies per-word thresholds with hysteresis, and gives the words in the order their scores peaked.
   Works as a browser <script> (window.MaakDeep) and in node (require('./deep.js')). No video or frames leave the device. */
(function(root){
'use strict';
const FPS=12,STEP=1000/FPS;
const FACE=[70,63,105,66,107,336,296,334,293,300,159,145,386,374,13,14,78,308,1,152]; // eyebrows, eyelids, lips, nose tip, chin (track.py)

/* ---------- exact numeric helpers (match CPython / numpy bit for bit) ---------- */
// math.hypot: CPython's is correctly rounded here; V8's Math.hypot differs in the last bit ~1/3 of the time. Double-double version:
function split(a){const c=134217729*a,h=c-(c-a);return [h,a-h]}
function twoProd(a,b){const p=a*b,[ah,al]=split(a),[bh,bl]=split(b);return [p,((ah*bh-p)+ah*bl+al*bh)+al*bl]}
function hypot(x,y){x=Math.abs(x);y=Math.abs(y);if(x<y){const t=x;x=y;y=t}
  if(x===0)return 0;if(!isFinite(x))return x;if(x>1e150||x<1e-150)return Math.hypot(x,y);
  const [p1,e1]=twoProd(x,x),[p2,e2]=twoProd(y,y),s=p1+p2,bb=s-p1,es=(p1-(s-bb))+(p2-bb),lo=es+e1+e2;
  let r=Math.sqrt(s);const [rr,er]=twoProd(r,r);return r+((s-rr)-er+lo)/(2*r)}
// Python round(x,3): exact decimal rounding, ties to even (toFixed breaks exact ties upward; exact ties are x = odd/16)
function round3(x){if(!isFinite(x))return x;const q=x*16;
  if(Number.isInteger(q)&&Math.abs(q)%2===1){const a=Math.abs(x),n=Math.floor(a*1000),r=(n%2===0?n:n+1)/1000;return x<0?-r:r}
  return parseFloat(x.toFixed(3))}
// CPython 3.12+ sum() of floats (Neumaier compensated); start value int 0
function pysum(arr){if(!arr.length)return 0;let f=0+arr[0],c=0;
  for(let i=1;i<arr.length;i++){const x=arr[i],t=f+x;if(Math.abs(f)>=Math.abs(x))c+=(f-t)+x;else c+=(x-t)+f;f=t}
  if(c&&isFinite(c))f+=c;return f}
const fr=Math.fround;
const _dv=new DataView(new ArrayBuffer(8));
// numpy float32 -> float16 (round to nearest, ties to even), returned as a JS number
function f16(x){if(x!==x||!isFinite(x)||x===0)return x;const a=Math.abs(x);if(a>=65520)return x>0?Infinity:-Infinity;
  let q;if(a<6.103515625e-05)q=5.960464477539063e-08;else{_dv.setFloat64(0,a);const e=((_dv.getUint16(0)>>4)&0x7ff)-1023;q=Math.pow(2,e-10)}
  const n=a/q,fl=Math.floor(n),d=n-fl;const r=d>0.5?fl+1:d<0.5?fl:(fl%2===0?fl:fl+1);const v=r*q;return x<0?-v:v}

/* ---------- 1. tracker frame (track.py frame_raw) from a tasks-vision HolisticLandmarker result ---------- */
function frameRawFace(r,W,H){
  const P=r&&r.poseLandmarks&&r.poseLandmarks[0];if(!P||!P.length)return null;   // track.py: no pose -> {} (only 't')
  const asp=W/H,a=P[11],b=P[12];const mx=(a.x+b.x)/2*asp,my=(a.y+b.y)/2;const w=hypot((a.x-b.x)*asp,a.y-b.y)||1;
  const hand=h=>h&&h.length?h.map(p=>[round3((p.x*asp-mx)/w),round3((p.y-my)/w)]):null;
  const FL=r.faceLandmarks&&r.faceLandmarks[0];
  const face=FL&&FL.length?FACE.map(k=>[round3((FL[k].x*asp-mx)/w),round3((FL[k].y-my)/w)]):null;
  return {L:hand(r.leftHandLandmarks&&r.leftHandLandmarks[0]),R:hand(r.rightHandLandmarks&&r.rightHandLandmarks[0]),hipY:round3((P[23].y-my)/w),F:face};
}

/* ---------- 2. features (build_pairs.py feats) ---------- */
function ang(a,b,c){const u0=a[0]-b[0],u1=a[1]-b[1],v0=c[0]-b[0],v1=c[1]-b[1];const d=(hypot(u0,u1)*hypot(v0,v1))||1;
  return Math.acos(Math.max(-1,Math.min(1,(u0*v0+u1*v1)/d)))/Math.PI}
const Z16=new Array(16).fill(0),Z9=new Array(9).fill(0);
function hand(h,mir){
  if(!h||!h.length)return Z16;
  h=h.map(p=>mir?[-p[0],p[1]]:[p[0],p[1]]);
  const s=hypot(h[9][0]-h[0][0],h[9][1]-h[0][1])||1e-3;const f=[h[0][0],h[0][1]];
  for(const [m,p,t] of [[2,3,4],[5,6,8],[9,10,12],[13,14,16],[17,18,20]])
    f.push(hypot(h[t][0]-h[0][0],h[t][1]-h[0][1])/s/2.2,ang(h[m],h[p],h[t]));
  const o=Math.atan2(h[9][1]-h[0][1],h[9][0]-h[0][0]);
  f.push(Math.cos(o)*.5,Math.sin(o)*.5,hypot(h[4][0]-h[8][0],h[4][1]-h[8][1])/s/2,1.0);
  return f}
function motion(seq){const v=[];for(const h of seq)if(h&&h.length)v.push(h[0]);
  if(v.length<2)return 0;const mx=pysum(v.map(p=>p[0]))/v.length,my=pysum(v.map(p=>p[1]))/v.length;
  return pysum(v.map(p=>hypot(p[0]-mx,p[1]-my)))/v.length+v.length/seq.length}
function face(f,mir){
  if(!f||!f.length)return Z9;
  const d=(a,b)=>hypot(f[a][0]-f[b][0],f[a][1]-f[b][1]);const h=d(18,19)||1e-3;
  const brows=[(f[10][1]-f[2][1])/h,(f[12][1]-f[7][1])/h];
  const mouth=[d(14,15)/h,d(16,17)/h];
  const nx=mir?-f[18][0]:f[18][0];const tilt=(f[19][0]-f[18][0])/h*(mir?-1:1);
  return brows.concat(mouth,[nx,f[18][1],tilt,(f[13][1]-f[12][1])/h,1.0])}
const NF=47,VCOL=[0,1,16,17,36,37];
/* frames: array of tracker frames ({L,R,hipY,F,t}; null/{} = no person). Returns {T,nfeat:47,data:Float32Array(T*47)} holding
   exactly the float16 values numpy gives. */
function feats(F){
  const T=F.length,L=F.map(f=>f?f.L:null),R=F.map(f=>f?f.R:null);
  let D=L,N=R,mir=false;if(motion(R)>motion(L)){D=R;N=L;mir=true}
  const X=new Float32Array(T*41);
  for(let t=0;t<T;t++){const row=hand(D[t],mir).concat(hand(N[t],mir),face(F[t]?F[t].F:null,mir));X.set(row,t*41)}
  const out=new Float32Array(T*NF);
  for(let t=0;t<T;t++){
    for(let k=0;k<41;k++)out[t*NF+k]=f16(X[t*41+k]);
    for(let j=0;j<6;j++)out[t*NF+41+j]=t?f16(fr(fr(X[t*41+VCOL[j]]-X[(t-1)*41+VCOL[j]])*3)):0}
  return {T,nfeat:NF,data:out}}
/* (x-mu)/sd in float32, first L frames, padded with zeros + mask False up to padTo (eval scripts pad to 240) */
function normalise(fe,meta,padTo){
  const nf=meta.nfeat,T=Math.min(fe.T,meta.L),P=padTo?Math.max(padTo,T):T;
  const x=new Float32Array(P*nf),mask=new Uint8Array(P);
  for(let t=0;t<T;t++){mask[t]=1;for(let k=0;k<nf;k++)x[t*nf+k]=fr(fr(fe.data[t*nf+k]-meta.mu[k])/meta.sd[k])}
  return {x,mask,P,T}}

/* ---------- ONNX runtime glue (onnxruntime-web in the page, onnxruntime-node in tests) ---------- */
async function createInfer(ort,model,opts){
  const sess=await ort.InferenceSession.create(model,Object.assign({executionProviders:['wasm'],graphOptimizationLevel:'all'},opts||{}));
  const infer=async(x,mask,P,nf)=>{const o=await sess.run({x:new ort.Tensor('float32',x,[1,P,nf]),mask:new ort.Tensor('bool',mask,[1,P])});return o.probs.data};
  infer.session=sess;return infer}
async function predict(infer,meta,frames,pad=true){
  const fe=feats(frames.slice(-meta.L));const n=normalise(fe,meta,pad?meta.L:0);return infer(n.x,n.mask,n.P,meta.nfeat)}

/* ---------- 3. streaming reader ---------- */
const handUp=f=>!!f&&['L','R'].some(k=>f[k]&&f[k].length&&f[k][0][1]<(f.hipY===undefined?2.5:f.hipY)-0.55); // build_pairs crop rule
class Reader{
  /* opts: infer (from createInfer), meta (meta.json), thresholds ({word:thr,_default:0.5}), onUpdate(state), onSentence(text,pieces)
     every: ms between model runs (500), win: frames per run (<=240), pad: pad to 240 like training/eval (true),
     confirm: runs in a row above threshold to show a word (2; the last run of a sentence counts as one), strong: show at once above this share of the way to 1 (0.5),
     maxNew: at most this many new words per run, strongest (score/threshold) first, the rest wait (3),
     offRatio: word stays until its score falls below thr*offRatio (0.7), release: runs below that to let go (2),
     endGap: ms with hands down that ends a sentence (1000), minFrames: smallest window (8) */
  constructor(o){Object.assign(this,{every:500,win:240,pad:true,confirm:2,strong:0.5,maxNew:3,offRatio:0.7,release:2,endGap:1000,minFrames:8,maxGapSlots:2,thresholds:{}},o);
    const V=this.meta.vocab,def=this.thresholds._default!==undefined?this.thresholds._default:0.5;
    this.thr=Float32Array.from(V,w=>this.thresholds[w]!==undefined?this.thresholds[w]:def);this.reset()}
  reset(){this.nextT=null;this.pre=[];this.sess=null;this.busy=false;this.pending=null;this.S=new Map();this.pieces=[];this.lastRun=0;this.runs=0;this.ms=0}
  /* call with every tracker frame (frameRawFace result, or null when nobody is seen) and its time in ms */
  push(frame,tMs){const f=frame||{};
    if(this.nextT===null)this.nextT=tMs;
    if(tMs+0.001<this.nextT)return;                                   // keep 12 frames a second (track.py sampling)
    let k=0;while(tMs>=this.nextT+STEP&&k<this.maxGapSlots){this._frame(f,this.nextT);this.nextT+=STEP;k++} // slow phone: repeat to keep time scale
    if(tMs>=this.nextT+STEP)this.nextT=tMs;                            // long stall: resync
    this._frame(f,tMs);this.nextT+=STEP}
  _frame(f,t){const up=handUp(f);
    if(!this.sess){this.pre.push(f);if(this.pre.length>3)this.pre.shift();
      if(up){this.sess={fr:this.pre.slice(),t0:t,first:this.pre.length-1,lastUp:this.pre.length-1,lastUpT:t,n:0};this.pre=[];this.pieces=[];this.S=new Map()}
      return}
    const s=this.sess;s.fr.push(f);s.n++;const i=s.fr.length-1;
    if(up){s.lastUp=i;s.lastUpT=t}
    if(s.fr.length>this.meta.L+FPS*10){const cut=s.fr.length-this.meta.L-FPS*2;s.fr.splice(0,cut);s.lastUp-=cut;s.first=Math.max(0,s.first-cut)}
    if(t-s.lastUpT>=this.endGap){this._end(t);return}
    if(t-this.lastRun>=this.every&&t-s.lastUpT<=this.every&&s.fr.length>=this.minFrames){this.lastRun=t;this._run(s.fr.slice(-this.win),t,false)}}
  async _run(frames,t,final){
    if(this.busy){if(final)this.pending=[frames,t];return}          // one run at a time; the final one waits its turn
    this.busy=true;const t0=(typeof performance!=='undefined'?performance:Date).now();
    try{const p=await predict(this.infer,this.meta,frames,this.pad);this.ms=(typeof performance!=='undefined'?performance:Date).now()-t0;this.runs++;this._update(p,t,final,frames.length)}
    catch(e){if(this.onError)this.onError(e)}
    finally{this.busy=false;if(this.pending){const q=this.pending;this.pending=null;this._run(q[0],q[1],true)}}}
  _end(t){const s=this.sess;this.sess=null;this.pre=[];
    const crop=s.fr.slice(Math.max(0,s.first-3),s.lastUp+4);           // build_pairs: F[up[0]-3 : up[-1]+4]
    if(crop.length>=this.minFrames)this._run(crop.slice(-this.win),t,true);else this._finish()}
  _finish(){for(const p of this.pieces)p.final=true;const text=this.text();if(this.onSentence&&this.pieces.length)this.onSentence(text,this.pieces.slice());this.S=new Map()}
  text(){return this.pieces.slice().sort((a,b)=>a.peakT-b.peakT).map(p=>p.w).join(' ')}
  _update(p,t,final,T){const V=this.meta.vocab,cand=[];
    for(let j=0;j<V.length;j++){const thr=this.thr[j];let st=this.S.get(j);
      if(!st){if(p[j]<thr)continue;st={on:false,hits:0,miss:0,peak:0,peakT:t,piece:null};this.S.set(j,st)}
      if(!st.on){
        if(p[j]>=thr){st.hits++;if(p[j]>st.peak){st.peak=p[j];st.peakT=t}
          if(st.hits>=this.confirm||p[j]>=thr+(1-thr)*this.strong)cand.push([j,st,p[j]/thr])}
        else this.S.delete(j)}
      else{if(p[j]>st.peak){st.peak=p[j];st.peakT=t;st.piece.p=p[j];st.piece.peakT=t}
        if(p[j]<thr*this.offRatio){if(++st.miss>=this.release){st.piece.final=true;this.S.delete(j)}}else st.miss=0}}
    cand.sort((a,b)=>b[2]-a[2]);for(const [j,st] of cand.slice(0,this.maxNew)){st.on=true;st.miss=0;st.piece={w:V[j],j,p:st.peak,peakT:st.peakT,final:false};this.pieces.push(st.piece)}
    if(this.onUpdate){const idx=Array.from(p.keys()).sort((a,b)=>p[b]-p[a]).slice(0,5);
      this.onUpdate({t,T,final,ms:this.ms,text:this.text(),pieces:this.pieces.slice(),top5:idx.map(j=>({w:V[j],p:p[j],thr:this.thr[j]})),probs:p})}
    if(final)this._finish()}
  /* end the current sentence now (e.g. camera stopped) */
  flush(t){if(this.sess)this._end(t===undefined?(this.sess.lastUpT+this.endGap):t)}
}
const API={FACE,FPS,frameRawFace,feats,normalise,predict,createInfer,Reader,handUp,_:{hypot,round3,pysum,f16,ang,hand,motion,face}};
root.MaakDeep=API;if(typeof module!=='undefined'&&module.exports)module.exports=API;
})(typeof globalThis!=='undefined'?globalThis:this);
