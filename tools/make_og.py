# أداة اختيارية: تولّد صور معاينة الروابط (1200×630) في static/og/
# تحتاج Python + playwright + Chrome. ليست مطلوبة للنشر: المسألة التي ليس لها صورة تأخذ og/default.png تلقائيًا.
# الاستعمال: python3 tools/make_og.py           (يولّد الناقص فقط)
#            python3 tools/make_og.py --all     (يعيد توليد الكل)
import asyncio, glob, html, json, os, sys
from playwright.async_api import async_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
S = os.path.join(ROOT, 'static')
site = json.load(open(os.path.join(ROOT, 'content/site.json'), encoding='utf-8'))
items = [json.load(open(f, encoding='utf-8')) for f in sorted(glob.glob(os.path.join(ROOT, 'content/masail/[!_]*.json')))]
secs = {s['id']: s['name'] for s in site['sections']}
e = html.escape

CSS = f"""
@font-face{{font-family:Amiri;font-weight:400;src:url(file://{S}/fonts/amiri-arabic-400-normal.woff2)}}
@font-face{{font-family:Amiri;font-weight:700;src:url(file://{S}/fonts/amiri-arabic-700-normal.woff2)}}
@font-face{{font-family:Cinzel;font-weight:700;src:url(file://{S}/fonts/cinzel-latin-700-normal.woff2)}}
*{{box-sizing:border-box}}html,body{{margin:0;width:1200px;height:630px;overflow:hidden}}
body{{background:#1B3B36;color:#F4EFEA;font-family:Amiri,serif;direction:rtl;position:relative;
background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='220' height='220' viewBox='0 0 220 220'%3E%3Cg fill='none' stroke='%23C5A059' stroke-width='1.4' opacity='.22'%3E%3Crect x='55' y='55' width='110' height='110'/%3E%3Crect x='55' y='55' width='110' height='110' transform='rotate(45 110 110)'/%3E%3Ccircle cx='110' cy='110' r='38'/%3E%3C/g%3E%3C/svg%3E")}}
.frame{{position:absolute;inset:26px;border:3px solid #C5A059;border-radius:22px}}
.top{{position:absolute;top:52px;right:70px;left:70px;display:flex;justify-content:space-between;align-items:center}}
.brand{{display:flex;align-items:center;gap:16px;direction:ltr}}
.brand img{{width:84px;border-radius:6px}}
.brand b{{font:700 28px Cinzel;color:#C5A059;display:block}}.brand small{{font-size:24px;color:#d9e2de;direction:rtl;display:block}}
.badge{{display:flex;align-items:center;gap:18px;font-size:40px;font-weight:700;color:#C5A059}}
.badge span{{font:800 46px system-ui,Arial;background:#C5A059;color:#1B3B36;border-radius:12px;padding:6px 16px}}
.q{{position:absolute;top:190px;bottom:110px;right:80px;left:80px;display:flex;align-items:center;justify-content:center;text-align:center;font-weight:700;line-height:1.5}}
.foot{{position:absolute;bottom:52px;right:70px;left:70px;display:flex;justify-content:space-between;font-size:26px;color:#C5A059}}
.home h1{{font-size:120px;color:#C5A059;margin:0;line-height:1.1}}.home p{{margin:0;font-size:52px;font-weight:700}}
"""

def page(body):
    return f'<!DOCTYPE html><html lang="ar"><head><meta charset="utf-8"><style>{CSS}</style></head><body><div class="frame"></div>{body}</body></html>'

brand = f'<div class="brand"><img src="file://{ROOT}/tools/logo-src.png"><div><b>{e(site["brand"])}</b><small>{e(site["title"])} · {e(site["subtitle"])}</small></div></div>'

AR = lambda x: str(x).translate(str.maketrans('0123456789','٠١٢٣٤٥٦٧٨٩'))
def badge_of(it):
    sec = next(x for x in site['sections'] if x['id'] == it['sec'])
    if not sec.get('badge'): return it['n']
    same = [x['n'] for x in items if x['sec'] == it['sec']]
    same.sort(key=lambda n: int(''.join(c for c in n if c.isdigit()) or 0))
    return f"{sec['badge']} {AR(same.index(it['n']) + 1)}"
def q_page(it):
    q = it['q']; size = 64 if len(q) < 45 else 56 if len(q) < 70 else 48 if len(q) < 95 else 42
    return page(f'<div class="top">{brand}<div class="badge">{e(it["t"])}<span style="font-family:{'Amiri' if not it['n'].isdigit() else 'system-ui,Arial'}">{e(badge_of(it))}</span></div></div>'
                f'<div class="q" style="font-size:{size}px">{e(q)}</div>'
                f'<div class="foot"><span>{e(secs[it["sec"]])}</span><span dir="ltr" style="font-family:system-ui,Arial">{e(site["handle"])}</span></div>')

def home_page():
    return page(f'<div class="q home" style="top:60px;bottom:60px;flex-direction:column;gap:6px">'
                f'<img src="file://{ROOT}/tools/logo-src.png" style="width:150px;border-radius:8px;margin-bottom:10px">'
                f'<h1>{e(site["title"])}</h1><p>{e(site["subtitle"])}</p>'
                f'<p style="font-size:26px;font-weight:400;color:#C5A059;margin-top:18px" dir="ltr"><span style="font-family:Cinzel">{e(site["brand"])}</span> · <span style="font-family:system-ui,Arial">{e(site["handle"])}</span></p></div>')

async def main():
    force = '--all' in sys.argv
    jobs = [('default', home_page())] + [(it['n'], q_page(it)) for it in items]
    jobs = [(n, h) for n, h in jobs if force or not os.path.exists(os.path.join(S, 'og', f'{n}.png'))]
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), args=['--no-sandbox', '--allow-file-access-from-files'])
        pg = await b.new_page(viewport={'width': 1200, 'height': 630})
        tmp = os.path.join(ROOT, 'tools', '_og.html')
        for n, h in jobs:
            open(tmp, 'w', encoding='utf-8').write(h)
            await pg.goto('file://' + tmp); await pg.evaluate('document.fonts.ready')
            await pg.screenshot(path=os.path.join(S, 'og', f'{n}.png'))
        os.remove(tmp) if os.path.exists(tmp) else None
        try:
            from PIL import Image  # ضغط اختياري
            for n, _ in jobs:
                f = os.path.join(S, 'og', f'{n}.png')
                Image.open(f).convert('RGB').quantize(colors=128).save(f, optimize=True)
        except ImportError:
            pass
        await b.close()
    print(f'{len(jobs)} صورة')

asyncio.run(main())
