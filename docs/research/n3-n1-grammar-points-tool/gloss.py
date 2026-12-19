import re
def gloss(e):
    q=re.findall(r"(?<![A-Za-z])['\"‘“]([^'\"’”]+?)['\"’”](?![A-Za-z])",e)
    q=[x.strip(' .,') for x in q if 0<len(x.strip())<40]
    if q: return '; '.join(dict.fromkeys(q[:3]))
    s=e.strip().rstrip('.')
    s=re.sub(r"^(It )?(is )?(Used to |Use to |Used when |Used for )?(express(es|ing)?|indicat(es|ing)|describ(es|ing)|show(s|ing)|emphasiz(es|ing)|refer(s|ring) to|convey(s|ing)|denot(es|ing))\s+(that\s+|the (idea|meaning|sense|feeling|fact) (of|that)\s+|an?\s+|the\s+)?",'',s,flags=re.I)
    s=re.sub(r'^(Used to |Use to )','',s,flags=re.I)
    s=re.split(r'[;.]',s)[0].strip()
    if len(s)>70: s=s[:70].rsplit(' ',1)[0]+' …'
    return s[:1].lower()+s[1:]
