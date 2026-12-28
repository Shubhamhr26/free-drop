# Adds growth features to your existing index.html without changing the design.
# Run from the free-drop folder:  python patch_index.py
import re, sys, shutil, os

SITE = 'https://shubhamhr26.github.io/free-drop/'
if not os.path.exists('index.html'):
    sys.exit('index.html not found. Open the terminal inside the free-drop folder first.')
s = open('index.html', encoding='utf-8').read()
if 'fd-saved-v1' in s:
    sys.exit('index.html already has these features. Nothing to do.')

gc = input('GoatCounter code (the part before .goatcounter.com), or press Enter to skip: ').strip().lower()
if gc and not re.fullmatch(r'[a-z0-9-]+', gc):
    sys.exit('That code looks wrong. Use only letters, numbers and dashes.')
tg = input('Telegram channel link (like https://t.me/yourchannel), or press Enter to skip: ').strip()
if tg and not re.match(r'^https://(t\.me|telegram\.me)/[A-Za-z0-9_+/-]+$', tg):
    print('Telegram link skipped: it must look like https://t.me/yourchannel')
    tg = ''

analytics = ('<script data-goatcounter="https://%s.goatcounter.com/count" async src="https://gc.zgo.at/count.js"></script>' % gc) if gc else ''
analytics_tag = analytics

HEAD = '''<meta name="theme-color" content="#080b15">
<link rel="icon" href="favicon.svg" type="image/svg+xml">
<link rel="canonical" href="SITE">
<link rel="alternate" type="application/rss+xml" title="Free Drop: new free games" href="feed.xml">
<meta property="og:type" content="website"><meta property="og:site_name" content="Free Drop">
<meta property="og:title" content="Free Drop: free PC games on Epic, Steam and Xbox">
<meta property="og:description" content="Live free-game radar with countdown timers. Never miss a free game again.">
<meta property="og:url" content="SITE"><meta property="og:image" content="SITEog-image.png">
<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="Free Drop: free PC games on Epic, Steam and Xbox">
<meta name="twitter:description" content="Live free-game radar with countdown timers."><meta name="twitter:image" content="SITEog-image.png">
'''.replace('SITE', SITE) + analytics

CSS = r'''
/* Growth update */
footer .links{display:flex;gap:18px;flex-wrap:wrap}
.saved{margin:14px 0 0;padding:12px 18px;border-radius:20px;border:1px solid #b7ff8838;background:#b7ff880d;color:var(--lime);font:700 14px var(--hud);letter-spacing:.4px}
.next{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:14px}
.nx{display:flex;gap:12px;align-items:center;padding:10px;border:1px solid #d6dfff30;border-radius:22px;background:#ffffff08}
.nx img{width:96px;height:54px;object-fit:cover;border-radius:12px;flex:none}
.nt{min-width:0}.nt b{display:block;font:700 14px/1.35 var(--head);overflow-wrap:anywhere}.nt span{display:block;color:#b5c0dc;font:600 12px var(--hud);margin-top:3px}
'''

HTML_SAVED = '<div class="saved" id="saved" role="status" hidden></div>\n<a class="soon" id="soon" target="_blank" rel="noopener noreferrer" hidden>'
HTML_NEXT = '''<div class="empty" id="empty" hidden></div></section>
<section id="nextWrap" aria-labelledby="nextHeading" hidden><div class="section-heading"><h2 id="nextHeading">Coming next</h2><span>Announced free games</span></div><ul class="next" id="next"></ul></section>'''

tglink = ('<a href="%s" target="_blank" rel="noopener noreferrer">Telegram ↗</a>' % tg) if tg else ''
FOOT = '<span class="links"><a href="archive.html">Archive</a><a href="feed.xml">RSS</a>' + tglink + '<a href="https://github.com/Shubhamhr26/free-drop" target="_blank" rel="noopener noreferrer">GitHub ↗</a></span>'

BTNS = r'''const share=make('button','mark','📤');share.type='button';share.title='Share this drop';share.setAttribute('aria-label','Share '+g.t);share.onclick=()=>shareGame(g);const cal=make('button','mark','⏰');cal.type='button';cal.title='Add a reminder to your calendar';cal.setAttribute('aria-label','Add a reminder for '+g.t+' to your calendar');cal.onclick=()=>{beep();calendar(g);};actions.append(a,cal,share,mark);'''

JS = r'''
/* ---- Growth update: share, calendar reminder, savings counter, coming next ---- */
const SITE='SITE_URL';
let upcoming=[],saved={};
try{saved=JSON.parse(localStorage.getItem('fd-saved-v1')||'{}')||{};}catch{}
function shareGame(g){const how=g.k==='keep'?'free to keep':'free to play for a limited time';const text='FREE on '+(g.s==='Epic'?'Epic Games':g.s)+': '+g.t+' ('+how+'). Grab it before it ends:';beep();if(navigator.share){navigator.share({title:g.t+' is free',text,url:SITE}).catch(()=>{});return;}window.open('https://wa.me/?text='+encodeURIComponent(text+' '+SITE),'_blank','noopener');}
function calendar(g){const f=ms=>new Date(ms).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');const end=Date.parse(g.e),esc=v=>String(v).replace(/[\\;,]/g,m=>'\\'+m).replace(/\r?\n/g,'\\n');const body=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Free Drop//EN','BEGIN:VEVENT','UID:'+end+'-'+g.t.replace(/[^a-z0-9]/gi,'-')+'@free-drop','DTSTAMP:'+f(Date.now()),'DTSTART:'+f(end-3*36e5),'DTEND:'+f(end),'SUMMARY:'+esc('Claim free game: '+g.t),'DESCRIPTION:'+esc('Free on '+g.s+' until the offer ends. '+(safeURL(g.u)||SITE)),'BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:Free game ending soon','TRIGGER:-PT15M','END:VALARM','END:VEVENT','END:VCALENDAR'].join('\r\n');const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([body],{type:'text/calendar'}));a.download=g.t.replace(/[^a-z0-9]+/gi,'-').toLowerCase()+'-reminder.ics';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),1500);}
function money(g){const m=String(g.originalPrice||'').match(/^([^\d\s-]*)\s*([\d.,]+)/);if(!m)return null;let n=m[2];n=/,\d{1,2}$/.test(n)?n.replace(/\./g,'').replace(',','.'):n.replace(/,/g,'');const v=parseFloat(n);return Number.isFinite(v)&&v>0?{c:m[1]||'',n:v}:null;}
function savings(g){const k=key(g);if(marked.has(k)&&g.k==='keep'){const m=money(g);if(m)saved[k]=m;}else delete saved[k];try{localStorage.setItem('fd-saved-v1',JSON.stringify(saved));}catch{}}
function updateSaved(){const box=$('saved'),by={};let n=0;for(const v of Object.values(saved)){by[v.c]=(by[v.c]||0)+v.n;n++;}box.hidden=!n;if(n)box.textContent='YOU SAVED '+Object.entries(by).map(([c,t])=>c+t.toFixed(2)).join(' + ')+' ON '+n+' CLAIMED GAME'+(n>1?'S':'')+' (LISTED PRICES, THIS DEVICE)';}
function renderNext(){const box=$('nextWrap'),ul=$('next');ul.replaceChildren();const items=upcoming.filter(u=>Date.parse(u.start)>Date.now()).slice(0,6);box.hidden=!items.length;for(const u of items){const li=make('li','nx'),img=safeURL(u.image);if(img){const i=make('img');i.alt='';i.loading='lazy';i.decoding='async';i.referrerPolicy='no-referrer';i.onerror=()=>i.remove();i.src=img;li.append(i);}const t=make('div','nt');t.append(make('b','',u.t),make('span','',(u.s==='Epic'?'EPIC GAMES':u.s)+' // free from '+new Date(u.start).toLocaleString([],{weekday:'short',day:'numeric',month:'short',hour:'numeric',minute:'2-digit'})));li.append(t);ul.append(li);}}
'''.replace('SITE_URL', SITE)

patches = [
  ('<meta name="theme-color" content="#080b15">', HEAD),
  ('</style>', CSS + '</style>'),
  ('<a class="soon" id="soon" target="_blank" rel="noopener noreferrer" hidden>', HTML_SAVED),
  ('<div class="empty" id="empty" hidden></div></section>', HTML_NEXT),
  ('<a href="https://github.com/Shubhamhr26/free-drop" target="_blank" rel="noopener noreferrer">GitHub ↗</a>', FOOT),
  ('actions.append(a,mark);', BTNS),
  ("save();beep();if($('hideMarked').checked)", "save();savings(g);beep();if($('hideMarked').checked)"),
  ('function updateStats(active){const now=Date.now();', 'function updateStats(active){updateSaved();const now=Date.now();'),
  ('const stamp=new Date(d.updated);', "upcoming=Array.isArray(d.upcoming)?d.upcoming.filter(u=>u&&typeof u.t==='string'&&Number.isFinite(Date.parse(u.start))):[];const stamp=new Date(d.updated);"),
  ("loaded=true;status('LIVE TRACKER',false);render();", "loaded=true;status('LIVE TRACKER',false);render();renderNext();"),
  ('load();setInterval(tick,1000);setInterval(load,15*60000);', JS + 'load();setInterval(tick,1000);setInterval(load,15*60000);'),
]
for anchor, _ in patches:
    n = s.count(anchor)
    if n != 1:
        sys.exit('Could not patch safely: expected 1 match, found %d for: %s\nNo file was changed.' % (n, anchor[:70]))
shutil.copyfile('index.html', 'index.backup.html')
for anchor, new in patches:
    s = s.replace(anchor, new)
open('index.html', 'w', encoding='utf-8').write(s)

if analytics_tag and os.path.exists('archive.html'):
    a = open('archive.html', encoding='utf-8').read()
    if 'goatcounter' not in a and a.count('</head>') == 1:
        open('archive.html', 'w', encoding='utf-8').write(a.replace('</head>', analytics_tag + '\n</head>'))
print('Done. Backup saved as index.backup.html')
