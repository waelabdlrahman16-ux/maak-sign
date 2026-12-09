# Usage: python3 repro_model_eval.py <repo> <pairs.npz> <fold0 video ids, comma-separated> [held-out TV ids file]
# Data stays private (not in this repo). Reproduces tests/index.html numbers (9 Dec review).
# Read-only re-run of the live deep/model.onnx on the 1 Dec pairs file (pairs_1dec.npz, 38,447 pairs = log line "pairs 38447").
import sys,re,json,collections,itertools,numpy as np,onnxruntime as ort
REPO,NPZ=sys.argv[1],sys.argv[2]
meta=json.load(open(REPO+'/deep/meta.json'));V=meta['vocab'];PH=meta['phrases'];mu=np.array(meta['mu'],np.float32);sd=np.array(meta['sd'],np.float32)
def norm(w):
    w=re.sub('[إأآا]','ا',w);w=w.replace('ى','ي').replace('ة','ه').replace('ـ','')
    return re.sub(r'^(وال|بال|فال|لل|ال)','',w) if len(w)>4 else w
def toks(t):return [norm(w) for w in re.sub(r'[^ء-ي ]',' ',str(t)).split() if w not in ('و','يا')]
ci={w:k for k,w in enumerate(V)}
P=np.load(NPZ,allow_pickle=True);X=P['X'];vid=[str(v) for v in P['video']];sig=[str(s) for s in P['signer']];txt=[str(t) for t in P['text']];st=P['start']
fold0=set(sys.argv[3].split(','));HS={'kg:A','kg:B','kg:C','kg:D','kg:E'}
TVH=set(open(sys.argv[4]).read().split()) if len(sys.argv)>4 else set()  # held-out TV video ids, kept outside the repo
lab=[st[i]<0 or vid[i].startswith('esl:') for i in range(len(vid))]
test=[i for i in range(len(vid)) if vid[i] in fold0 or sig[i] in HS or vid[i] in TVH]
kg=[i for i in test if sig[i] in HS]
neg=[i for i in test if not lab[i] and vid[i] not in fold0 and not any(w in ci for w in toks(txt[i]))]
s49=[i for i in test if lab[i] and not sig[i].startswith('kg:') and any(w in ci for w in toks(txt[i]))]
s=ort.InferenceSession(REPO+'/deep/model.onnx')
def prob(i):
    x0=((X[i].astype(np.float32)-mu)/sd)[:300][-240:];x=np.zeros((1,240,47),np.float32);x[0,:len(x0)]=x0;m=np.zeros((1,240),bool);m[0,:len(x0)]=True
    return s.run(None,{'x':x,'mask':m})[0][0]
PR={i:prob(i) for i in kg+neg+s49}
SC={i:np.array([np.mean([PR[i][w] for w in p['w']]) for p in PH]) for i in PR}
SETS=[frozenset(p['w']) for p in PH]
def truth(t):
    tw=frozenset(ci[w] for w in toks(t) if w in ci)
    for p,S in zip(PH,SETS):
        if S==tw:return p['en']
    return None
def dec(i,t,g):
    sc=SC[i];o=np.argsort(-sc,kind='stable');sure=sc[o[0]]>=t and sc[o[0]]-sc[o[1]]>=g
    top=[];seen=set()
    for j in o:
        k=PH[j]['en']
        if k in seen:continue
        seen.add(k);top.append(j)
        if len(top)==3:break
    return sure,top
def run(ids,t=0.95,g=0.30):
    c=collections.Counter()
    for i in ids:
        en=truth(txt[i]);sure,top=dec(i,t,g);ok=PH[top[0]]['en']==en;in3=any(PH[j]['en']==en for j in top)
        c['n']+=1;c['top1']+=ok
        if sure:c['stated']+=1;c['stated_right' if ok else 'stated_wrong']+=1
        else:c['asked']+=1;c['asked_in3' if in3 else 'asked_not_in3']+=1
    c['on_screen']=c['stated_right']+c['asked_in3'];return dict(c)
out={}
out['kg303']=run(kg);out['neg_n']=len(neg);out['neg_stated']=sum(dec(i,.95,.30)[0] for i in neg);out['sent']=run(s49)
out['kg_per_signer']={S:run([i for i in kg if sig[i]==S]) for S in sorted(HS)}
out['kg_per_word']={w:run([i for i in kg if txt[i]==w]) for w in sorted(set(txt[i] for i in kg))}
# what the 4 wrong statements were
out['wrong_examples']=[(sig[i],txt[i],PH[dec(i,.95,.30)[1][0]]['ar']) for i in kg if dec(i,.95,.30)[0] and PH[dec(i,.95,.30)[1][0]]['en']!=truth(txt[i])]
# sensitivity of the rule
grid=[(t,g) for t in (0.80,0.85,0.90,0.95,0.97,0.99) for g in (0.0,0.1,0.2,0.3,0.4)]
out['grid']={f'{t},{g}':(lambda r:(r.get('stated_right',0),r.get('stated_wrong',0),r.get('asked',0),sum(dec(i,t,g)[0] for i in neg)))(run(kg,t,g)) for t,g in grid}
# nested: pick the rule on 4 test signers (min wrong+neg, then max stated right), score on the 5th
nest=collections.Counter();picks=[]
for S in sorted(HS):
    tr=[i for i in kg if sig[i]!=S];te=[i for i in kg if sig[i]==S]
    best=None
    for t,g in grid:
        r=run(tr,t,g);neg_s=sum(dec(i,t,g)[0] for i in neg)
        key=(r.get('stated_wrong',0)+neg_s>0, -r.get('stated_right',0)) if False else None
        # same aim as the deployed rule: wrong statements at most ~1% of clips, no negatives stated, then most stated right
        okr=r.get('stated_wrong',0)<=0.0133*len(tr) and neg_s==0
        k=(not okr,-r.get('stated_right',0))
        if best is None or k<best[0]:best=(k,t,g)
    picks.append((S,best[1],best[2]));nest.update(run(te,best[1],best[2]))
out['nested_rule_picks']=picks;out['nested_result']=dict(nest)
print(json.dumps(out,ensure_ascii=False,indent=1,default=int))
