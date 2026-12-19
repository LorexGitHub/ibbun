import json,re,html,sys
SRC='.'
LV=['N3','N2','N1']
def htitle(t):
    t=re.sub(r'\s*[(（][^()（）]*[)）]\s*$','',t).strip()
    t=re.sub(r'[(（][^()（）]*[A-Za-z][^()（）]*[)）]','',t)
    t=re.sub(r'Noun\d?|Verb(る)?|(?<![A-Za-z])[AB](?![A-Za-z])|verb-ru','～',t)
    t=t.replace('+','').replace(' ','').replace('　','')
    t=re.sub(r'[～〜~]+','～',t).rstrip('。')
    return t
def ttitle(t):
    t=t.replace('N+','～').replace('ー','～')
    alt=re.findall(r'[（(]([^)）]*)[)）]',t)
    t=re.sub(r'[（(][^)）]*[)）]','',t).strip()
    t=re.sub(r'[～〜~]+','～',t)
    return t,alt
def key(t):
    return re.sub(r'[～〜~。、，,？?…\s/・!！「」]','',t)
def load():
    H=[];T=[]
    for L in LV:
        for i,x in enumerate(json.load(open(f'{SRC}/h{L}.json',encoding='utf8'))):
            p=htitle(x['title'])
            H.append(dict(level=L,idx=i,raw=x['title'],pat=p,key=key(p),expl=x['short_explanation']))
        for gid,m in re.findall(r'grammarid=(\d+)"[^>]*>([^<]+)</a>',open(f'{SRC}/t{L}.html',encoding='utf8',errors='replace').read()):
            p,alt=ttitle(html.unescape(m).strip())
            T.append(dict(level=L,gid=gid,raw=html.unescape(m).strip(),pat=p,alt=alt,key=key(p)))
    return H,T
