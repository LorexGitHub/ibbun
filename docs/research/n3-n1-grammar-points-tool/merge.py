import re
from load import load
# Tanos grammarid -> hanabira keys (level:key or level:key#idx). Manual judgement where normalised keys differ.
ALIAS={
'365':['N3:てはじめて'],'382':['N2:をはじめ'],'399':['N3:くらい'],'405':['N3:に関して'],'416':['N3:ふりをする'],
'438':['N3:ずに'],'439':['N3:によれば'],'440':['N3:かわりに'],'469':['N3:たびに'],'473':['N2:に過ぎない'],
'477':['N3:において','N2:において'],'370':['N3:わけだ','N2:わけだ'],'388':['N3:といっても'],'415':['N2:にかけては'],
'435':['N2:上で'],'454':['N2:ものだから'],'470':['N1:からに至るまで'],'472':['N1:差し支えない'],'324':['N1:差し支えない'],
'475':['N2:を通じて'],'480':['N1:ごとく'],'481':['N2:でたまらない'],'290':['N1:かと思いきや'],'295':['N1:ごとき/ごとく'],
'297':['N1:を皮切りに/を皮切りにして'],'299':['N1:たが最後'],'303':['N1:なくしてはない'],'304':['N1:なしにはない'],
'306':['N1:足る'],'312':['N1:に堪えない'],'315':['N1:に即して'],'318':['N1:ばものを'],'320':['N1:のいかんだ'],
'326':['N1:にあるまじき'],'329':['N1:にはあたらない'],'330':['N1:に難くない'],'333':['N1:たりともない'],
'334':['N1:嫌いがある'],'335':['N1:始末だ'],'338':['N3:わりには'],'340':['N2:だけましだ'],'342':['N1:を踏まえて'],
'345':['N1:がゆえに'],'351':['N1:ですら'],'357':['N1:にひきかえは'],'358':['N1:はおろかも'],'360':['N3:ようになった'],
'445':['N3:ようにしましょう'],'467':['N2:とともに'],'466':['N1:に限る'],'390':['N1:に限る'],'452':['N3:ように#111'],
'463':['N2:一方'],'395':['N2:ものだ'],
}
# Tanos entries that look matched by key but are a different point
NOMATCH={'369'}
def build():
    H,T=load()
    def find(spec):
        lv,k=spec.split(':');idx=None
        if '#' in k: k,idx=k.split('#');idx=int(idx)
        k=re.sub(r'[～〜~。、，,？?…\s/・!！「」]','',k) if '/' not in k else k.replace('/','')
        r=[h for h in H if h['level']==lv and h['key']==k and (idx is None or h['idx']==idx)]
        assert r,spec
        return r
    for h in H: h['tanos']=[]
    tonly=[]
    for t in T:
        hs=[]
        if t['gid'] in ALIAS:
            for s in ALIAS[t['gid']]: hs+=find(s)
        elif t['gid'] not in NOMATCH:
            hs=[h for h in H if h['key']==t['key']]
        for h in hs: h['tanos'].append(t)
        if not hs: tonly.append(t)
    return H,T,tonly
