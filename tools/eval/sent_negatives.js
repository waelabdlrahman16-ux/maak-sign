// False-statement check: slides 4 s and 8 s windows over tracked signing of OTHER people (no library sentences) and counts what the sentence reader would state.
// Usage: node sent_negatives.js <neg_pack.json {chunk:[frames]}> [sentences.json]
const fs=require('fs'),S=require('../../sent.js');
const BASE=JSON.parse(fs.readFileSync(process.argv[3]||__dirname+'/../../sentences.json'));
const NEG=JSON.parse(fs.readFileSync(process.argv[2]));
const Q=F=>S.bothSides(F,F.map(f=>f.t*1000));const W=[];
for(const key in NEG){const F=NEG[key];for(const len of [4,8])for(let a=F[0].t;a+len<=F[F.length-1].t;a+=2){const w=F.filter(f=>f.t>=a&&f.t<a+len);if(w.filter(f=>f.L||f.R).length<len*6)continue;W.push(S.match(Q(w),BASE))}}

for(const [mx,gp] of [[1.45,1.08],[1.35,1.08],[1.30,1.10],[1.25,1.10],[1.20,1.12]]){S.SURE.max=mx;S.SURE.gap=gp;const c={};let tot=0;
 for(const r of W){const d=S.decide(r);const e=d&&BASE.find(s=>s.k===d);if(e&&!e.x){tot++;c[e.ar]=(c[e.ar]||0)+1}}
 console.log('max',mx,'gap',gp,'false statements',tot,'/',W.length,JSON.stringify(c))}
S.SURE.max=1.45;S.SURE.gap=1.08;{const c={};let tot=0;for(const r of W){const d=S.decide(r);const e=d&&BASE.find(s=>s.k===d);if(e&&!e.x&&e.ar!=='ده غريب'){tot++;c[e.ar]=(c[e.ar]||0)+1}}console.log('live rules: false statements',tot,'/',W.length,JSON.stringify(c))}
