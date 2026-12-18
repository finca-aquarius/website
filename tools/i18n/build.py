# Builds /nl, /de and /es versions of every page from the English pages plus the translation tables.
import re, json, html, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import seo
import pathlib; ROOT=str(pathlib.Path(__file__).resolve().parents[2])+'/'
PAGES=['index','apartments','kitchen','activities','camping','culture','book']
LANGS=['nl','de','es','fr']
NAMES={'en':'English','nl':'Nederlands','de':'Deutsch','es':'Español','fr':'Français'}
def load(*files):
    d={}
    for f in files:
        for line in open(f,encoding='utf-8'):
            line=line.rstrip('\n')
            if not line.strip(): continue
            parts=[p.strip() for p in line.split(' || ')]
            if len(parts)!=len(LANGS)+1: sys.exit('bad line: '+line[:80])
            d[parts[0]]=dict(zip(LANGS,parts[1:]))
    return d
HT=load(*[str(pathlib.Path(__file__).parent/f) for f in ('t_html1.txt','t_html2.txt','t_js.txt','t_reviews.txt')])
JS=load(str(pathlib.Path(__file__).parent/'t_js.txt'))
missing={}
def tr(s,lang,page):
    key=' '.join(s.split())
    if key in HT: return HT[key][lang]
    if re.search('[a-z]{3}',key): missing.setdefault(key,set()).add(page)
    return None

def tr_text(m,lang,page):
    raw=m.group(1)
    txt=html.unescape(raw)
    if not txt.strip(): return m.group(0)
    t=tr(txt,lang,page)
    if t is None: return m.group(0)
    lead=raw[:len(raw)-len(raw.lstrip())]; trail=raw[len(raw.rstrip()):]
    return '>'+lead+html.escape(t,quote=False)+trail+'<'

def tr_attr(m,lang,page):
    name,val=m.group(1),m.group(2)
    t=tr(html.unescape(val),lang,page)
    if t is None: return m.group(0)
    return f'{name}="{html.escape(t)}"'

def lang_switch(page,cur):
    out=[]
    for l in ['en','nl','de','es','fr']:
        if l==cur: out.append(f'<span class="on" lang="{l}" aria-current="true">{l.upper()}</span>'); continue
        if cur=='en': href=f'{l}/{page}.html'
        else: href=f'../{page}.html' if l=='en' else f'../{l}/{page}.html'
        out.append(f'<a href="{href}" lang="{l}" hreflang="{l}" title="{NAMES[l]}">{l.upper()}</a>')
    return ''.join(out)

def fix_switch(h,page,cur):
    return re.sub(r'(<div class="lang-inline[^"]*" aria-label=")([^"]*)(">).*?(</div>)',
                  lambda m: m.group(1)+m.group(2)+m.group(3)+lang_switch(page,cur)+m.group(4), h, flags=re.S)

def add_head(h,page,cur):
    alts=''.join(f'<link rel="alternate" hreflang="{l}" href="{("" if cur=="en" else "../")+("" if l=="en" else l+"/")+page}.html">' for l in ['en','nl','de','es','fr'])
    h=re.sub(r'<link rel="alternate" hreflang[^>]*>','',h)
    return h.replace('</head>',alts+'\n</head>',1)

def add_i18n(h,prefix):
    h=h.replace(f'<script src="{prefix}assets/i18n.js"></script>\n','')
    i=h.find('<script src="'+prefix+'assets/')
    if i<0: return h
    return h[:i]+f'<script src="{prefix}assets/i18n.js"></script>\n'+h[i:]

def translate_finca(js,lang):
    m=re.search(r'window\.FINCA = (\{.*?\});</script>',js)
    if not m: return js
    D=json.loads(m.group(1))
    g=lambda s: HT.get(s,{}).get(lang,s)
    for r in D['rooms']:
        for k in ('name','view','text','rating'): r[k]=g(r[k])
        r['img']='../'+r['img']
        for p in r.get('photos',[]): p['label']=g(p['label']); p['src']='../'+p['src']
    for p in D['photos']: p['label']=g(p['label']); p['src']='../'+p['src']
    for s in D['seasons']: s[0]=g(s[0])
    return js[:m.start(1)]+json.dumps(D,ensure_ascii=False)+js[m.end(1):]

for page in PAGES:
    src=open(ROOT+page+'.html',encoding='utf-8').read()
    # English page: working language switch and i18n script
    en=fix_switch(src,page,'en'); en=add_head(en,page,'en'); en=add_i18n(en,'')
    en=seo.head(en,page,'en')
    _m=re.search(r'window\.FINCA = (\{.*?\});</script>',en)
    en=seo.static_cards(en, json.loads(_m.group(1)) if _m else None, lambda x: x)
    open(ROOT+page+'.html','w',encoding='utf-8').write(en)
    for lang in LANGS:
        h=en
        parts=re.split(r'(<script\b.*?</script>|<style\b.*?</style>)',h,flags=re.S)
        out=[]
        for p in parts:
            if p.startswith('<script'):
                out.append(translate_finca(p,lang))
            elif p.startswith('<style'):
                out.append(p)
            else:
                p=re.sub(r'>([^<>]+)<',lambda m: tr_text(m,lang,page),p)
                p=re.sub(r'\b(alt|title|aria-label|placeholder|content)="([^"]*)"',lambda m: tr_attr(m,lang,page) if re.search('[A-Za-z]{2}',m.group(2)) and m.group(1)!='content' or (m.group(1)=='content' and ' ' in m.group(2)) else m.group(0),p)
                out.append(p)
        h=''.join(out)
        h=h.replace('<html lang="en"',f'<html lang="{lang}"',1)
        h=re.sub(r'((?:src|href|poster)=")assets/',r'\1../assets/',h)
        h=re.sub(r'url\((["\']?)assets/',r'url(\1../assets/',h)
        h=re.sub(r'srcset="([^"]*)"',lambda m:'srcset="'+re.sub(r'(^|,\s*)assets/',r'\1../assets/',m.group(1))+'"',h)
        h=fix_switch(h,page,lang); h=add_head(h,page,lang)
        h=seo.head(h,page,lang)
        _m=re.search(r'window\.FINCA = (\{.*?\});</script>',h)
        h=seo.static_cards(h, json.loads(_m.group(1)) if _m else None, lambda x, _l=lang: HT.get(x,{}).get(_l,x))
        os.makedirs(ROOT+lang,exist_ok=True)
        open(f'{ROOT}{lang}/{page}.html','w',encoding='utf-8').write(h)

# the script-side translations
js_d={l:{k:v[l] for k,v in JS.items()} for l in LANGS}
open(ROOT+'assets/i18n.js','w',encoding='utf-8').write(
"""// Translations for texts the scripts write (booking, calendar, date picker). English is the source.
(function () {
  var L = (document.documentElement.lang || 'en').slice(0, 2);
  var D = """+json.dumps(js_d,ensure_ascii=False,indent=0)+""";
  var d = D[L] || {};
  window.T = function (s, v) {
    var t = d[s] || s;
    return String(t).replace(/\\{(\\w+)\\}/g, function (m, k) { return v && k in v ? v[k] : m; });
  };
})();
""")
rev=set()
for k,pg in sorted(missing.items()):
    print(sorted(pg), k[:110])

open(ROOT+'sitemap.xml','w',encoding='utf-8').write(seo.sitemap(PAGES))
open(ROOT+'robots.txt','w',encoding='utf-8').write(seo.ROBOTS)
open(ROOT+'llms.txt','w',encoding='utf-8').write(seo.LLMS)
