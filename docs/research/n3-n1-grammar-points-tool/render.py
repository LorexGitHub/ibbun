import re,sys
from merge import build
from gloss import gloss
from data import MEAN,TMEAN,NOTE,TNOTE,READ

KANJI=re.compile(r'[一-鿿]')
def hira(s): return ''.join(chr(ord(c)-0x60) if 'ァ'<=c<='ヶ' else c for c in s)
def sortkey(r): return re.sub(r'[～。、？?/（）()\s]','',hira(r['reading'] or r['pattern']))
def fix(m):
    m=m.strip("'\"‘’ ").replace('...','…')
    return m if m.startswith(('I ',"I'")) else m[:1].lower()+m[1:]
def cell(s): return s.replace('|','\\|')

H,T,tonly=build()
rows=[]
for h in H:
    pat='～限り（は）' if (h['level'],h['idx'])==('N1',112) else h['pat']
    k=f"{h['level']}:{h['idx']}"
    notes=[]
    other=sorted({x['level'] for x in H if x['key']==h['key'] and x['level']!=h['level']})
    if other: notes.append('also in hanabira '+', '.join(other))
    if sum(1 for x in H if x['key']==h['key'] and x['level']==h['level'])>1 and k not in NOTE: notes.append(f'listed more than once in hanabira {h["level"]}')
    tl=sorted({t['level'] for t in h['tanos'] if t['level']!=h['level']})
    if tl: notes.append('Tanos level '+', '.join(tl)+'; hanabira level kept')
    if k in NOTE: notes.append(NOTE[k])
    src='hanabira, Tanos' if h['tanos'] else 'hanabira'
    ids=f"h:{h['level']}/{h['idx']}"+''.join(f" t:{t['gid']}" for t in h['tanos'])
    if KANJI.search(pat) and pat not in READ: sys.exit('no reading: '+pat)
    rows.append(dict(level=h['level'],pattern=pat,reading=READ.get(pat,''),meaning=fix(MEAN.get(k) or gloss(h['expl'])),src=src,ids=ids,notes='; '.join(notes)))
for t in tonly:
    pat=t['pat']
    notes=['Tanos only']
    if t['alt']: notes.append('also written '+'/'.join(t['alt']))
    if t['gid'] in TNOTE: notes.append(TNOTE[t['gid']])
    if KANJI.search(pat) and pat not in READ: sys.exit('no reading: '+pat)
    rows.append(dict(level=t['level'],pattern=pat,reading=READ.get(pat,''),meaning=TMEAN[t['gid']],src='Tanos',ids=f"t:{t['gid']}",notes='; '.join(notes)))

count={L:sum(r['level']==L for r in rows) for L in ['N3','N2','N1']}
merged=sum(r['src']=='hanabira, Tanos' for r in rows)
honly=sum(r['src']=='hanabira' for r in rows)
tcount=sum(r['src']=='Tanos' for r in rows)
matchedT=len({t['gid'] for h in H for t in h['tanos']})
stats=dict(count=count,merged=merged,honly=honly,tonly=tcount,matchedT=matchedT,H=len(H),T=len(T))
print(stats,file=sys.stderr)

intro=open(sys.argv[1],encoding='utf8').read()
for k,v in dict(N3=count['N3'],N2=count['N2'],N1=count['N1'],TOTAL=len(rows),MERGED=merged,HONLY=honly,TONLY=tcount,HN=len(H),TN=len(T),TM=matchedT).items():
    intro=intro.replace('{'+k+'}',str(v))
out=[intro]
for L in ['N3','N2','N1']:
    out.append(f'\n## {L}\n\n| pattern | reading | meaning | sources | source ids | notes |\n|---|---|---|---|---|---|')
    for r in sorted((r for r in rows if r['level']==L),key=lambda r:(sortkey(r),r['ids'])):
        out.append('| '+' | '.join(cell(r[c]) for c in ['pattern','reading','meaning','src','ids','notes'])+' |')
print('\n'.join(out))
