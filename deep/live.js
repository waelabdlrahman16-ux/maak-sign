/* Maak live sign reader (1 Dec 2026): the counter model (deep/model.onnx) reads a whole signed phrase on the phone.
   Video and frames never leave the device. One phrase = hands up ... hands down.
   Rule ("not sure" instead of guessing), measured on 5 signers the model never saw (303 clips):
   state the phrase only if its score is >= 0.95 and >= 0.30 ahead of the next one -> 198 stated, 194 right, 4 wrong;
   otherwise ask «did you mean?» with the top 3 (93 of the 105 asked have the right phrase among them).
   Ordinary signing without a counter phrase: 0 of 216 stated.
   One-hand rule (2 Dec): with the second hand hidden (phone held in the other hand), the same 303 clips gave 31 wrong
   statements (10%) instead of 4. So when the second hand is seen in under 10% of the phrase's hand frames, Maak never
   states, it always asks: 0 wrong, right phrase still among the 3 choices for 224 of 303. Normal clips: no change (287/303). */
(function(){
'use strict';
const L={ready:false,failed:false,onResult:null,last:null};
let meta=null,reader=null,booting=null;
let anyHand=0,twoHands=0;   /* frames since the last phrase with at least one hand / with both hands */
L.boot=function(){
  if(booting)return booting;
  booting=(async()=>{
    const base=window.MAAK_DEEP_BASE||new URL('./deep/',location.href).href; /* /app sets MAAK_DEEP_BASE (7 Dec) */
    const ort=await import(base+'ort/ort.wasm.bundle.min.mjs');
    ort.env.wasm.wasmPaths={wasm:base+'ort/ort-wasm-simd-threaded.wasm'};ort.env.wasm.numThreads=1;
    meta=await (await fetch(base+'meta.json')).json();
    const infer=await MaakDeep.createInfer(ort,base+'model.onnx');
    /* one model run per phrase, on the cropped phrase when the hands come down (every: never during signing) */
    reader=new MaakDeep.Reader({infer,meta,thresholds:{_default:2},every:1e12,endGap:700,
      onUpdate:u=>{if(u.final)decide(u.probs,u.T)},onError:e=>{console.warn('maak deep',e)}});
    L.ready=true;
  })().catch(e=>{L.failed=true;console.warn('maak deep failed, using the old reader',e)});
  return booting;
};
function decide(p,T){
  const R=meta.rule,ph=meta.phrases;
  const sc=ph.map(x=>{let s=0;for(const w of x.w)s+=p[w];return s/x.w.length});
  const o=sc.map((s,i)=>i).sort((a,b)=>sc[b]-sc[a]);
  const oneHand=anyHand>0&&twoHands/anyHand<0.1;anyHand=twoHands=0;
  const sure=!oneHand&&sc[o[0]]>=R.state_if_top_at_least&&sc[o[0]]-sc[o[1]]>=R.and_ahead_of_second_by;
  /* choices shown to the customer: the best 3 with different meanings (e.g. «كام» and «بكام» are one choice) */
  const top=[],seen=new Set();for(const i of o){const k=ph[i].en;if(seen.has(k))continue;seen.add(k);top.push({ar:ph[i].ar,en:ph[i].en,score:sc[i]});if(top.length===3)break}
  L.last={sure,top,frames:T,oneHand};
  if(L.onResult)L.onResult(L.last);
}
L.push=function(r,W,H,ms){if(!L.ready||!reader)return;const f=MaakDeep.frameRawFace(r,W,H);
  if(f&&(f.L||f.R)){anyHand++;if(f.L&&f.R)twoHands++}
  reader.push(f,ms)};
L.flush=function(ms){if(reader)reader.flush(ms)};
L.reset=function(){if(reader)reader.reset();L.last=null;anyHand=twoHands=0};
window.MaakLive=L;
})();
