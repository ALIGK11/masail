// يبني الموقع الثابت من ملفات content/ إلى مجلد dist/
// الاستعمال:  node build.mjs            (للنشر على Cloudflare Pages)
//             node build.mjs --preview  (روابط بصيغة index.html للمعاينة المحلية)
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.dirname(new URL(import.meta.url).pathname);
const OUT = path.join(ROOT, 'dist');
const PREVIEW = process.argv.includes('--preview');

const site = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/site.json'), 'utf8'));
const dir = path.join(ROOT, 'content/masail');

// ---------- قراءة المسائل والتحقق منها ----------
const REQUIRED = ['n', 'sec', 't', 'q', 'th', 'ou', 'k'];
const SRC_REQ = ['b', 'a', 'p', 'x'];
const secIds = new Set(site.sections.map(s => s.id));
const errors = [];
const items = fs.readdirSync(dir)
  .filter(f => f.endsWith('.json') && !f.startsWith('_'))
  .map(f => {
    let o;
    try { o = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); }
    catch (e) { errors.push(`${f}: ملف JSON غير صالح — ${e.message}`); return null; }
    for (const k of REQUIRED) if (o[k] === undefined || o[k] === '') errors.push(`${f}: الحقل «${k}» ناقص`);
    for (const s of ['th', 'ou']) if (o[s]) for (const k of SRC_REQ) if (!o[s][k]) errors.push(`${f}: الحقل «${s}.${k}» ناقص`);
    if (o.sec && !secIds.has(o.sec)) errors.push(`${f}: القسم «${o.sec}» غير معروف (المتاح: ${[...secIds].join('، ')})`);
    if (o.n && !/^[0-9A-Za-z-]+$/.test(o.n)) errors.push(`${f}: الرقم n يجب أن يكون أرقامًا لاتينية مثل "56"`);
    return o;
  })
  .filter(Boolean)
  .sort((a, b) => String(a.n).localeCompare(String(b.n), 'en', { numeric: true }));
const seen = new Set();
for (const it of items) { if (seen.has(it.n)) errors.push(`الرقم ${it.n} مكرر في أكثر من ملف`); seen.add(it.n); }
if (errors.length) { console.error('توقف البناء:\n- ' + errors.join('\n- ')); process.exit(1); }

const bySec = Object.fromEntries(site.sections.map(s => [s.id, items.filter(i => i.sec === s.id)]));
const secOf = Object.fromEntries(site.sections.map(s => [s.id, s]));

// ---------- أدوات ----------
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const plain = s => String(s ?? '').replace(/\[\[|\]\]/g, '');
// [[...]] تصبح تظليلًا، وبقية النص كما هو حرفًا بحرف
const rich = s => esc(s).replace(/\[\[([\s\S]*?)\]\]/g, '<mark>$1</mark>');
const AR = d => String(d).replace(/[0-9]/g, c => '٠١٢٣٤٥٦٧٨٩'[c]);
const idx = PREVIEW ? 'index.html' : '';
const link = (pre, p) => pre + p + (p.endsWith('/') || p === '' ? idx : '');
const abs = p => site.siteUrl.replace(/\/$/, '') + '/' + p;
const ogFor = n => fs.existsSync(path.join(ROOT, 'static/og', `${n}.png`)) ? `og/${n}.png` : 'og/default.png';
const mUrl = n => `masala/${n}/`;
const sUrl = s => `qism/${s.slug}/`;

function write(rel, html) {
  const f = path.join(OUT, rel);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, html);
}

function layout({ pre, title, desc, url, og, body, active }) {
  const nav = site.sections.map(s =>
    `<a href="${link(pre, sUrl(s))}"${active === s.id ? ' aria-current="page"' : ''}>${esc(s.name)}</a>`).join('');
  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${esc(abs(url))}">
<meta property="og:type" content="article">
<meta property="og:locale" content="ar_AR">
<meta property="og:site_name" content="${esc(site.title)} · ${esc(site.brand)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(abs(url))}">
<meta property="og:image" content="${esc(abs(og))}">
<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:site" content="@ahl_Alistiqama">
<meta name="theme-color" content="#1B3B36">
<link rel="icon" href="${pre}logo.png">
<link rel="preload" href="${pre}fonts/amiri-arabic-400-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${pre}style.css">
</head>
<body>
<a class="skip" href="#main">تخطَّ إلى المحتوى</a>
<header class="top">
  <a class="brand" href="${link(pre, '')}">
    <img src="${pre}logo.png" alt="" width="48" height="43">
    <span><b lang="en" dir="ltr">${esc(site.brand)}</b><small>${esc(site.title)} · ${esc(site.subtitle)}</small></span>
  </a>
  <a class="tosearch" href="${link(pre, '')}#search">بحث</a>
</header>
<nav class="secs scroll" aria-label="الأقسام">${nav}</nav>
<main id="main">
${body}
</main>
<footer class="foot">
  <p>${esc(site.sourcesNote)}</p>
  <p><a href="${esc(site.instagram)}" lang="en" dir="ltr">${esc(site.handle)}</a> · <span lang="en" dir="ltr">${esc(site.brand)}</span></p>
</footer>
<script>window.SITE_ROOT=${JSON.stringify(pre)};window.LINK_IDX=${JSON.stringify(idx)};</script>
<script src="${pre}app.js" defer></script>
</body>
</html>
`;
}

const qRow = (pre, it) => `<li><a class="qrow" href="${link(pre, mUrl(it.n))}">
  <span class="num" lang="en">${esc(it.n)}</span>
  <span class="qt"><b>${esc(it.q)}</b><small>${esc(it.t)}</small></span>
</a></li>`;

// ---------- الصفحة الرئيسية ----------
function home() {
  const pre = '';
  const secs = site.sections.map(s => `
<section class="sec card">
  <header>
    <a href="${link(pre, sUrl(s))}"><small>${esc(s.label)}</small><h2>${esc(s.name)}</h2></a>
    <span class="count">${AR(bySec[s.id].length)} مسألة</span>
  </header>
  <ol class="qlist">${bySec[s.id].map(it => qRow(pre, it)).join('')}</ol>
</section>`).join('');
  const body = `
<section class="hero">
  <img src="logo.png" alt="شعار أهل الاستقامة" width="132" height="119">
  <h1>${esc(site.title)}</h1>
  <p class="sub">${esc(site.subtitle)}</p>
  <p class="tag">${AR(items.length)} مسألة ${esc(site.tagline)}</p>
  <form class="search" id="search" role="search" onsubmit="return false">
    <label for="q">ابحث في المسائل والنصوص</label>
    <input id="q" type="search" autocomplete="off" placeholder="مثال: الشفاعة، الاستواء، جابر بن زيد">
  </form>
  <div id="results" aria-live="polite"></div>
</section>
<div class="secgrid" id="sections">${secs}</div>`;
  write('index.html', layout({ pre, title: site.fullTitle, desc: `${AR(items.length)} مسألة ${site.tagline}`, url: '', og: 'og/default.png', body }));
}

// ---------- صفحة القسم ----------
function section(s) {
  const pre = '../../';
  const body = `
<section class="pagehead">
  <p class="crumb"><a href="${link(pre, '')}">الرئيسية</a> · ${esc(s.label)}</p>
  <h1>${esc(s.name)}</h1>
  <p class="tag">${AR(bySec[s.id].length)} مسألة</p>
</section>
<section class="card"><ol class="qlist">${bySec[s.id].map(it => qRow(pre, it)).join('')}</ol></section>`;
  write(`${sUrl(s)}index.html`, layout({ pre, title: `${s.name} · ${site.title}`, desc: `${s.label}: ${s.name} — ${site.fullTitle}`, url: sUrl(s), og: 'og/default.png', body, active: s.id }));
}

// ---------- صفحة المسألة ----------
function srcCard(src, label, en, kind) {
  return `<article class="src ${kind}">
  <header>
    <span class="pill${en ? '' : ' custom'}">${esc(label)}${en ? ` · <span lang="en">${esc(en)}</span>` : ''}</span>
    <div class="book"><h3>${esc(src.b)}</h3><p>${esc(src.a)} · ${esc(src.p)}</p></div>
  </header>
  <blockquote>${rich(src.x)}</blockquote>
  ${src.x2 ? `<p class="x2">${rich(src.x2)}</p>` : ''}
  ${src.e ? `<p class="en" lang="en" dir="ltr">${esc(src.e)}</p>` : ''}
</article>`;
}

function masala(it, i) {
  const pre = '../../';
  const s = secOf[it.sec];
  const prev = items[i - 1], next = items[i + 1];
  const custom = it.l1 || it.l2;
  const share = { n: it.n, t: it.t, q: it.q, qe: it.qe || '', k: it.k, url: abs(mUrl(it.n)), sec: s.name };
  const body = `
<article class="masala">
  <p class="crumb"><a href="${link(pre, '')}">الرئيسية</a> · <a href="${link(pre, sUrl(s))}">${esc(s.name)}</a></p>
  <div class="mhead"><span class="badge" lang="en">${esc(it.n)}</span><span class="mt">${esc(it.t)}</span></div>
  <section class="qbox">
    <p class="lbl">المسألة · <span lang="en">THE QUESTION</span></p>
    <h1>${esc(it.q)}</h1>
    ${it.qe ? `<p class="en" lang="en" dir="ltr">${esc(it.qe)}</p>` : ''}
  </section>
  ${srcCard(it.th, custom ? (it.l1 || '') : 'من مصادر المذاهب الأخرى', custom ? '' : 'OTHER SCHOOLS', 'th')}
  ${srcCard(it.ou, custom ? (it.l2 || '') : 'من مصادر الإباضية', custom ? '' : 'IBADI SOURCES', custom ? 'th' : 'ou')}
  <section class="answer">
    <h2>الجواب</h2>
    <p>${rich(it.k)}</p>
    ${it.ke ? `<p class="en" lang="en" dir="ltr">${esc(it.ke)}</p>` : ''}
  </section>
  ${it.nt ? `<aside class="note">${rich(it.nt)}</aside>` : ''}
  <div class="actions">
    <button type="button" class="btn gold" data-share-image>صورة للمشاركة</button>
    <button type="button" class="btn" data-copy-link="${esc(abs(mUrl(it.n)))}">نسخ رابط المسألة</button>
  </div>
  <nav class="pager" aria-label="التنقل بين المسائل">
    ${prev ? `<a class="prev" href="${link(pre, mUrl(prev.n))}"><small>المسألة السابقة · ${esc(prev.n)}</small>${esc(prev.t)}</a>` : '<span></span>'}
    ${next ? `<a class="next" href="${link(pre, mUrl(next.n))}"><small>المسألة التالية · ${esc(next.n)}</small>${esc(next.t)}</a>` : '<span></span>'}
  </nav>
</article>
<script type="application/json" id="share-data">${JSON.stringify(share).replace(/</g, '\\u003c')}</script>`;
  write(`${mUrl(it.n)}index.html`, layout({ pre, title: `${it.q} · ${site.title}`, desc: plain(it.k), url: mUrl(it.n), og: ogFor(it.n), body, active: it.sec }));
}

// ---------- فهرس البحث، الخريطة، 404 ----------
function extras() {
  const index = items.map(it => ({
    n: it.n, sec: secOf[it.sec].name, t: it.t, q: it.q, u: mUrl(it.n),
    f: [['السؤال', it.q], ['العنوان', it.t], ['الجواب', plain(it.k)], ['السؤال بالإنجليزية', it.qe], ['الجواب بالإنجليزية', it.ke],
        ['التنبيه', plain(it.nt)],
        ...['th', 'ou'].flatMap(k => [['المصدر', `${it[k].b} · ${it[k].a}`], ['النص', plain(it[k].x)], ['النص', plain(it[k].x2)], ['الترجمة', it[k].e]])]
      .filter(([, v]) => v)
  }));
  write('search.json', JSON.stringify(index));
  const urls = ['', ...site.sections.map(sUrl), ...items.map(i => mUrl(i.n))];
  write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(u => `<url><loc>${esc(abs(u))}</loc></url>`).join('\n')}\n</urlset>\n`);
  write('robots.txt', `User-agent: *\nAllow: /\nSitemap: ${abs('sitemap.xml')}\n`);
  write('404.html', layout({ pre: '/', title: `الصفحة غير موجودة · ${site.title}`, desc: site.fullTitle, url: '', og: 'og/default.png',
    body: `<section class="pagehead"><h1>هذه الصفحة غير موجودة</h1><p class="tag"><a href="/">العودة إلى الرئيسية</a></p></section>` }));
}

// ---------- التنفيذ ----------
fs.rmSync(OUT, { recursive: true, force: true });
fs.cpSync(path.join(ROOT, 'static'), OUT, { recursive: true });
home();
site.sections.forEach(section);
items.forEach(masala);
extras();
console.log(`تم البناء: ${items.length} مسألة في ${site.sections.length} أقسام → dist/${PREVIEW ? ' (معاينة)' : ''}`);
