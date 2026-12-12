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
const SRC_REQ = ['b', 'a', 'p', 'x'];
const secIds = site.sections.map(s => s.id);
const errors = [];
const items = fs.readdirSync(dir)
  .filter(f => f.endsWith('.json') && !f.startsWith('_'))
  .map(f => {
    let o;
    try { o = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); }
    catch (e) { errors.push(`${f}: ملف JSON غير صالح — ${e.message}`); return null; }
    for (const k of ['n', 'sec', 't', 'q', 'k']) if (!o[k]) errors.push(`${f}: الحقل «${k}» ناقص`);
    const srcs = o.src || [o.th, o.ou].filter(Boolean);
    if (!srcs.length) errors.push(`${f}: لا يوجد نص مصدر (th/ou أو src)`);
    srcs.forEach((s, i) => { for (const k of SRC_REQ) if (!s?.[k]) errors.push(`${f}: الحقل «${k}» ناقص في المصدر ${i + 1}`); });
    if (o.sec && !secIds.includes(o.sec)) errors.push(`${f}: القسم «${o.sec}» غير معروف (المتاح: ${secIds.join('، ')})`);
    if (o.n && !/^[0-9A-Za-z-]+$/.test(o.n)) errors.push(`${f}: الرقم n يجب أن يكون أرقامًا أو حروفًا لاتينية مثل "56"`);
    return o;
  })
  .filter(Boolean)
  .sort((a, b) => secIds.indexOf(a.sec) - secIds.indexOf(b.sec) || String(a.n).localeCompare(String(b.n), 'en', { numeric: true }));
const seen = new Set();
for (const it of items) { if (seen.has(it.n)) errors.push(`الرقم ${it.n} مكرر في أكثر من ملف`); seen.add(it.n); }
for (const it of items) for (const r of it.see || []) if (!items.some(x => x.n === r)) errors.push(`${it.n}: «see» يشير إلى مسألة غير موجودة ${r}`);
if (errors.length) { console.error('توقف البناء:\n- ' + errors.join('\n- ')); process.exit(1); }

// ---------- منشور جاهز (شرائح كاروسيل) ----------
const pUrl = n => `post/${n}/`;
const PUI = {
  ar: { q: 'سؤال', a: 'الجواب', th: 'من كتب المذاهب الأخرى', ou: 'من كتب الإباضية', note: 'تنبيه', swipe: 'اسحب للدليل', full: 'المسألة كاملة بالمصادر والصفحات', dl: 'تحميل الصور', back: 'رجوع إلى المسألة', how: 'منشور جاهز: صوّر كل شريحة أو حمّلها صورًا، وانشرها كاروسيل. كل النصوص منقولة بحروفها من مصادرها.', making: 'جارٍ التجهيز…' },
  en: { q: 'Question', a: 'The answer', th: 'From the books of other schools', ou: 'From Ibadi books', note: 'Note', swipe: 'Swipe for the evidence', full: 'Full question with sources and page numbers', dl: 'Download images', back: 'Back to the question', how: 'Ready-made post: screenshot each slide or download them as images and post them as a carousel. Every quoted text is copied word for word from its source.', making: 'Preparing…' }
};
const excerpt = (x, max) => { const t = plain(x); if (t.length <= max) return x; const m = [...String(x).matchAll(/\[\[([\s\S]*?)\]\]/g)].map(r => r[1]); if (m.length) { const j = m.map(v => `[[${v}]]`).join(' … '); if (plain(j).length <= max * 1.25) return '… ' + j + ' …'; return '… [[' + m[0] + ']] …'; } return t.slice(0, max).replace(/\s+\S*$/, '') + ' …'; };
function postPage(L, it) {
  const pre = L.base ? '../../../' : '../../', P = PUI[L.code], ar = L.code === 'ar';
  const brand = `<div class="pbrand"><img src="${pre}logo-192.png" alt=""><span><b>AHL AL-ISTIQAMA</b><small>أهل الاستقامة · <span dir="ltr">${esc(site.handle)}</span></small></span></div>`;
  const slides = [];
  slides.push({ cls: 'cover', html: `${brand}<div class="pmid"><p class="plbl">${P.q} · ${esc(L.badge(it, posInSec(it)))}</p>${ar ? `<h1 class="fit">${esc(it.q)}</h1>` : `<div class="fit cv"><h1>${esc(L.q(it))}</h1><p class="par" lang="ar" dir="rtl">${esc(it.q)}</p></div>`}</div><p class="pfoot">${P.swipe} ${ar ? '←' : '→ · اسحب'}</p>` });
  for (const s of sourcesOf(it)) {
    if (!s || !s.x) continue;
    const lbl = s.label || (s.kind === 'th' ? P.th : P.ou);
    const head = `<p class="ppill ${s.kind}">${esc(lbl)}</p><p class="pbook" lang="ar" dir="rtl"><b>${esc(s.b)}</b><span>${esc(s.a)}${s.p ? ' · ' + esc(s.p) : ''}</span></p>`;
    const body = ar
      ? `<div class="fit"><p class="ptext" lang="ar" dir="rtl">«${rich(excerpt(s.x, 430))}»</p></div>`
      : `<div class="fit"><p class="ptr">${esc(L.e(s) || '')}</p><p class="ptext small" lang="ar" dir="rtl">«${rich(excerpt(s.x, 200))}»</p></div>`;
    slides.push({ cls: 'src ' + s.kind, html: `${brand}${head}${body}` });
  }
  const k = L.k(it);
  slides.push({ cls: 'ans', html: `${brand}<div class="pmid"><p class="plbl">${P.a}${ar ? '' : ' · <span lang="ar">الجواب</span>'}</p><div class="fit pk"><p class="pen"${bidi(k, L)}>${rich(k)}</p>${ar || isAr(k) ? '' : `<p class="par" lang="ar" dir="rtl">${rich(it.k)}</p>`}</div></div>` });
  const nt = String(L.nt(it) || '').replace(/^\s*(تنبيه( للأمانة)?|Note)\s*[:：]\s*/, '');
  if (nt && plain(nt).length < 520 && (ar || !isAr(nt))) slides.push({ cls: 'note', html: `${brand}<div class="pmid"><p class="plbl">${P.note}</p><div class="fit pk"${bidi(nt, L)}>${rich(nt)}</div></div>` });
  const url = abs(L.base + mUrl(it.n)).replace(/^https?:\/\//, '');
  slides.push({ cls: 'end', html: `${brand}<div class="pmid"><p class="plbl">${P.full}${ar ? '' : ' · المسألة كاملة بالمصادر'}</p><p class="purl" dir="ltr">${esc(url)}</p><p class="phandle" dir="ltr">${esc(site.handle)}</p></div>` });
  writeDeck(L, pre, { title: L.q(it), back: L.base + mUrl(it.n), name: `${it.n}-${L.code}`, out: `${L.base}${pUrl(it.n)}index.html`, slides });
}
function writeDeck(L, pre, { title, back, name, out, slides }) {
  const P = PUI[L.code], ar = L.code === 'ar', n = slides.length;
  const html = `<!doctype html><html lang="${L.code}" dir="${L.dir}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} · ${esc(L.title)}</title><meta name="robots" content="noindex"><link rel="canonical" href="${esc(abs(back))}">
<link rel="stylesheet" href="${pre}post.css"></head><body>
<header class="ptop"><a href="${link(pre, back)}">${ar ? '→' : '←'} ${P.back}</a><button type="button" id="pdl" data-making="${P.making}">${P.dl}</button><p>${P.how}</p></header>
<main class="pdeck" data-name="${esc(name)}">
${slides.map((x, i) => `<section class="slide ${x.cls}"><div class="sin">${x.html}<span class="pnum" dir="ltr">${i + 1}/${n}</span></div></section>`).join('\n')}
</main>
<script src="${pre}html-to-image.js" defer></script>
<script src="${pre}post.js" defer></script></body></html>`;
  write(out, html);
}
const pBrand = pre => `<div class="pbrand"><img src="${pre}logo-192.png" alt=""><span><b>AHL AL-ISTIQAMA</b><small>أهل الاستقامة · <span dir="ltr">${esc(site.handle)}</span></small></span></div>`;
// منشور مقالة: شرائح مكتوبة في حقل post من ملف المقالة
function articlePost(L, a) {
  if (!a.post || (L.code !== 'ar' && L.code !== 'en')) return;
  const pre = L.base ? '../../../' : '../../', ar = L.code === 'ar', brand = pBrand(pre), T2 = (o, k) => ar ? o[k] : (o[k + 'En'] || o[k]);
  const slides = a.post.map(x => {
    const AR2 = k => ar || !x[k] ? '' : `<p class="par" lang="ar" dir="rtl">${rich(x[k])}</p>`;
    if (x.t === 'cover') return { cls: 'cover', html: `${brand}<div class="pmid"><p class="plbl">${esc(T2(x, 'lbl') || '')}</p>${ar ? `<h1 class="fit">${esc(x.h)}</h1>` : `<div class="fit cv"><h1>${esc(T2(x, 'h'))}</h1>${AR2('h')}</div>`}</div><p class="pfoot">${ar ? 'اسحب ←' : 'Swipe → · اسحب'}</p>` };
    if (x.t === 'src') {
      const head = `<p class="ppill ou">${esc(T2(x, 'lbl'))}</p><p class="pbook" lang="ar" dir="rtl"><b>${esc(x.b)}</b><span>${esc(x.a)}${x.p ? ' · ' + esc(x.p) : ''}</span></p>`;
      const body = ar ? `<div class="fit"><p class="ptext" lang="ar" dir="rtl">«${rich(x.x)}»</p></div>` : `<div class="fit"><p class="ptr">${esc(x.e)}</p><p class="ptext small" lang="ar" dir="rtl">«${rich(excerpt(x.x, 200))}»</p></div>`;
      return { cls: 'src ou', html: `${brand}${head}${body}` };
    }
    return { cls: x.dark ? 'ans' : 'note', html: `${brand}<div class="pmid">${T2(x, 'lbl') ? `<p class="plbl">${esc(T2(x, 'lbl'))}${ar || !x.lbl ? '' : ` · <span lang="ar">${esc(x.lbl)}</span>`}</p>` : ''}<div class="fit pk"><p class="pen"${bidi(T2(x, 'p'), L)}>${rich(T2(x, 'p'))}</p>${AR2('p')}</div></div>` };
  });
  const url = abs(L.base + 'maqala/' + a.slug + '/').replace(/^https?:\/\//, '');
  slides.push({ cls: 'end', html: `${brand}<div class="pmid"><p class="plbl">${ar ? 'القصة كاملة بمصادرها' : 'The full story with its sources · القصة كاملة بمصادرها'}</p><p class="purl" dir="ltr">${esc(url)}</p><p class="phandle" dir="ltr">${esc(site.handle)}</p></div>` });
  writeDeck(L, pre, { title: aT(L, a), back: L.base + 'maqala/' + a.slug + '/', name: `${a.slug}-${L.code}`, out: `${L.base}post/${a.slug}/index.html`, slides });
}


// ---------- المقالات ----------
const adir = path.join(ROOT, 'content/maqalat');
const articles = (fs.existsSync(adir) ? fs.readdirSync(adir) : [])
  .filter(f => f.endsWith('.json') && !f.startsWith('_'))
  .map(f => { try { return JSON.parse(fs.readFileSync(path.join(adir, f), 'utf8')); } catch (e) { errors.push(`مقالة ${f}: JSON غير صالح — ${e.message}`); return null; } })
  .filter(Boolean).sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
for (const a of articles) {
  if (!a.slug || !/^[a-z0-9-]+$/.test(a.slug)) errors.push(`مقالة: slug غير صالح «${a.slug}»`);
  for (const b of a.blocks || []) if (b.cite) {
    const it = items.find(x => x.n === b.cite);
    if (!it) errors.push(`مقالة ${a.slug}: الاستشهاد بمسألة غير موجودة ${b.cite}`);
    else if (!citeSrc(it, b.src)) errors.push(`مقالة ${a.slug}: المصدر «${b.src}» غير موجود في المسألة ${b.cite}`);
  }
  for (const b of a.blocks || []) if (b.quote) for (const k of ['b', 'a', 'p', 'x']) if (!b.quote[k]) errors.push(`مقالة ${a.slug}: الحقل «${k}» ناقص في نص مقتبس`);
  for (const r of a.see || []) if (!items.some(x => x.n === r)) errors.push(`مقالة ${a.slug}: «see» يشير إلى مسألة غير موجودة ${r}`);
}
if (errors.length) { console.error('توقف البناء:\n- ' + errors.join('\n- ')); process.exit(1); }
function citeSrc(it, src) {
  if (typeof src === 'number') return (it.src ? it.src.map(s => ({ ...s, kind: s.kind || 'ou', label: s.l || null })) : [it.th && { ...it.th, kind: 'th' }, it.ou && { ...it.ou, kind: 'ou' }])[src];
  return it[src] ? { ...it[src], kind: src === 'th' || it.l1 ? 'th' : 'ou' } : null;
}

const kdir = path.join(ROOT, 'content/kutub');
const books = (fs.existsSync(kdir) ? fs.readdirSync(kdir) : []).filter(f => f.endsWith('.json')).map(f => {
  const b = JSON.parse(fs.readFileSync(path.join(kdir, f), 'utf8'));
  const ld = path.join(kdir, b.slug);
  b.lessons = fs.readdirSync(ld).filter(x => x.endsWith('.json')).sort().map(x => JSON.parse(fs.readFileSync(path.join(ld, x), 'utf8')));
  if (b.unit) b.lessons.forEach(l => { l.unit = b.unit; });
  for (const l of b.lessons) for (const r of l.see || []) if (!items.some(x => x.n === r)) errors.push(`${b.slug}/${l.n}: «see» يشير إلى مسألة غير موجودة ${r}`);
  return b;
});
if (errors.length) { console.error('توقف البناء:\n- ' + errors.join('\n- ')); process.exit(1); }
const artsFor = n => articles.filter(a => (a.see || []).includes(n) || (a.blocks || []).some(b => b.cite === n));
const bySec = Object.fromEntries(site.sections.map(s => [s.id, items.filter(i => i.sec === s.id)]));
const secOf = Object.fromEntries(site.sections.map(s => [s.id, s]));
const byN = Object.fromEntries(items.map(i => [i.n, i]));
const sourcesOf = it => it.src
  ? it.src.map(s => ({ ...s, kind: s.kind || 'ou', label: s.l || null }))
  : [{ ...it.th, kind: 'th', label: it.l1 || null }, { ...it.ou, kind: it.l1 || it.l2 ? 'th' : 'ou', label: it.l2 || null }];

// ---------- اللغات ----------
const AR = d => String(d).replace(/[0-9]/g, c => '٠١٢٣٤٥٦٧٨٩'[c]);
const LANGS = {
  ar: {
    code: 'ar', dir: 'rtl', base: '', other: 'en', otherName: 'English', locale: 'ar_AR',
    title: site.title, subtitle: site.subtitle, fullTitle: site.fullTitle, tagline: site.tagline, sourcesNote: site.sourcesNote,
    secName: s => s.name, secLabel: s => s.label, badge: (it, i) => secOf[it.sec].badge ? `${secOf[it.sec].badge} ${AR(i)}` : it.n,
    q: it => it.q, t: it => it.t, k: it => it.k, e: s => s.e, nt: it => it.nt, sh: it => it.sh,
    count: n => `${AR(n)} مسألة`, num: AR,
    ui: {
      skip: 'تخطَّ إلى المحتوى', search: 'بحث', home: 'الرئيسية', sections: 'الأقسام',
      searchLabel: 'ابحث في المسائل والنصوص', searchPh: 'مثال: الشفاعة، الاستواء، جابر بن زيد',
      start: 'ابدأ من هنا', startSub: 'أول ما يُسأل عنه من يتعرّف على المذهب الإباضي',
      qa: 'مسائل وأجوبة', qaSub: 'مسائل يُسأل عنها، بالنصوص من مصادر المذاهب الإسلامية',
      question: 'المسألة', answer: 'الجواب', other: 'من مصادر المذاهب الأخرى', otherEn: 'OTHER SCHOOLS',
      ibadi: 'من مصادر الإباضية', ibadiEn: 'IBADI SOURCES', prev: 'المسألة السابقة', next: 'المسألة التالية',
      share: 'صورة للمشاركة', copy: 'نسخ رابط المسألة', suggest: 'اقترح إضافة أو تصحيحًا', see: 'انظر أيضًا',
      suggestTitle: 'عندك سؤال أو إضافة؟',
      suggestText: 'إن كان عندك سؤال عن المذهب لم تجده هنا، أو نصٌّ يُضاف، أو ملاحظة على مسألة، فراسلنا على إنستغرام.',
      dm: 'راسلنا على إنستغرام', follow: 'تابعنا على إنستغرام',
      dmMsg: it => `بخصوص المسألة ${it.n} («${it.t}»): `, dmGeneral: 'عندي اقتراح لموقع مسائل وأجوبة: ',
      notFound: 'هذه الصفحة غير موجودة', backHome: 'العودة إلى الرئيسية', original: '', noteLbl: '',
      articles: 'مقالات', articlesSub: 'شرحٌ ميسّر لأهم الموضوعات، مبنيٌّ على النصوص الموثّقة', read: 'اقرأ المقالة',
      books: 'كتب', booksSub: 'كتب قصيرة من تراث المذهب، مقسّمة على دروس، مع ترجمتها', lesson: 'الدرس', lessons: 'دروس', author: 'تأليف', startBook: 'ابدأ الدرس الأول', prevL: 'الدرس السابق', nextL: 'الدرس التالي', translation: 'الترجمة الإنجليزية', origText: '', fullQ: 'المسألة كاملة', shLbl: 'شرح المسألة', explain: 'شرحٌ أوسع في مقالة', related: 'مسائل ذات صلة', article: 'مقالة',
      artNote: 'الشرح بأسلوب ميسّر، والنصوص المقتبسة في البطاقات منقولة بحروفها من مصادرها.'
    }
  },
  en: {
    code: 'en', dir: 'ltr', base: 'en/', other: 'ar', otherName: 'العربية', locale: 'en_US',
    title: site.titleEn, subtitle: site.subtitleEn, fullTitle: site.fullTitleEn, tagline: site.taglineEn, sourcesNote: site.sourcesNoteEn,
    secName: s => s.nameEn || s.name, secLabel: s => s.labelEn || s.label,
    badge: (it, i) => secOf[it.sec].badgeEn ? `${secOf[it.sec].badgeEn} ${i}` : it.n,
    q: it => it.tr?.en?.q || it.qe || it.q, t: it => it.tr?.en?.t || it.qe || it.t, k: it => it.tr?.en?.k || it.ke || it.k,
    e: s => s.e, nt: it => it.tr?.en?.nt || it.nt, sh: it => it.she || it.sh,
    count: n => `${n} ${n === 1 ? 'question' : 'questions'}`, num: String,
    ui: {
      skip: 'Skip to content', search: 'Search', home: 'Home', sections: 'Sections',
      searchLabel: 'Search the questions and texts', searchPh: 'e.g. intercession, Jabir ibn Zayd, istiwa',
      start: 'Start here', startSub: 'The first things people ask when they meet the Ibadi school',
      qa: 'Questions & Answers', qaSub: 'Common questions, answered from the sources of the Islamic schools',
      question: 'The question', answer: 'The answer', other: 'From the sources of other schools', otherEn: '',
      ibadi: 'From Ibadi sources', ibadiEn: '', prev: 'Previous', next: 'Next',
      share: 'Share image', copy: 'Copy link', suggest: 'Suggest an addition or correction', see: 'See also',
      suggestTitle: 'Have a question or something to add?',
      suggestText: "If you have a question about the Ibadi school that isn't here, a text to add, or a note on any answer, message us on Instagram.",
      dm: 'Message us on Instagram', follow: 'Follow us on Instagram',
      dmMsg: it => `About question ${it.n}: `, dmGeneral: 'A suggestion for the Questions & Answers site: ',
      notFound: 'Page not found', backHome: 'Back to home', original: 'Original Arabic text', noteLbl: 'Note (Arabic)',
      articles: 'Articles', articlesSub: 'Plain explanations of the main topics, built on the documented texts', read: 'Read the article',
      books: 'Books', booksSub: 'Short classic works of the Ibadi tradition, divided into lessons, with translation', lesson: 'Lesson', lessons: 'lessons', author: 'By', startBook: 'Start the first lesson', prevL: 'Previous lesson', nextL: 'Next lesson', translation: '', origText: 'Arabic original', fullQ: 'Full question', shLbl: 'Explanation', explain: 'Read more in an article', related: 'Related questions', article: 'Article',
      artNote: 'The explanation is in plain language; the quoted texts in the cards are reproduced letter for letter from their sources.'
    }
  }
};

// لغات إضافية لصفحات الكتب فقط (الأردية والفرنسية والسواحيلية)
const XL = {
  ur: { code: 'ur', dir: 'rtl', name: 'اردو', locale: 'ur_PK', sfx: 'Ur', title: 'اباضی مذہب', subtitle: 'سوالات و جوابات', fullTitle: 'اباضی مذہب: سوالات و جوابات',
    sourcesNote: 'عربی متن اباضی انسائیکلوپیڈیا (الموسوعة الإباضية) سے حرف بہ حرف نقل کیا گیا ہے',
    ui: { articles: 'مضامین', articlesSub: 'اہم موضوعات کی آسان وضاحت، مستند عبارتوں کی بنیاد پر', article: 'مضمون', readArt: 'مضمون پڑھیں', original: 'اصل عربی عبارت', fullQ: 'مکمل سوال (انگریزی میں)', artNote: 'وضاحت آسان زبان میں ہے؛ کارڈز میں درج عبارتیں اپنے مآخذ سے حرف بہ حرف نقل کی گئی ہیں، اور ان کے نیچے ان کا ترجمہ ہے۔', skip: 'مواد پر جائیں', home: 'سرورق', books: 'کتابیں', booksSub: 'اباضی علمی ورثے کی مختصر کتابیں، اسباق میں تقسیم، ترجمے کے ساتھ', lesson: 'سبق', author: 'مصنف', startBook: 'پہلا سبق شروع کریں',
      prevL: 'پچھلا سبق', nextL: 'اگلا سبق', read: 'کتاب پڑھیں', related: 'متعلقہ سوالات (انگریزی میں)', copy: 'لنک کاپی کریں', suggest: 'تجویز یا تصحیح بھیجیں', sections: 'حصے', fullSite: 'مکمل ویب سائٹ (English)',
      dmGeneral: 'ویب سائٹ کے بارے میں ایک تجویز: ', suggestTitle: 'کوئی سوال یا تجویز؟', suggestText: 'اگر آپ کا کوئی سوال ہے یا ترجمے میں کوئی تصحیح ہو تو ہمیں انسٹاگرام پر پیغام بھیجیں۔', dm: 'انسٹاگرام پر پیغام بھیجیں', follow: 'انسٹاگرام پر فالو کریں', book: 'کتاب', langs: 'زبان' } },
  fr: { code: 'fr', dir: 'ltr', name: 'Français', locale: 'fr_FR', sfx: 'Fr', title: "L'école ibadite", subtitle: 'Questions et réponses', fullTitle: "Questions et réponses sur l'école ibadite",
    sourcesNote: "Le texte arabe est reproduit lettre pour lettre de l'Encyclopédie ibadite",
    ui: { articles: 'Articles', articlesSub: 'Explications simples des grands thèmes, fondées sur des textes documentés', article: 'Article', readArt: "Lire l'article", original: 'Texte arabe original', fullQ: 'Question complète (en anglais)', artNote: "L'explication est en langage simple ; les textes cités dans les cartes sont reproduits lettre pour lettre de leurs sources, avec leur traduction.", skip: 'Aller au contenu', home: 'Accueil', books: 'Livres', booksSub: "Courts ouvrages classiques de la tradition ibadite, découpés en leçons et traduits", lesson: 'Leçon', author: 'Auteur', startBook: 'Commencer la première leçon',
      prevL: 'Leçon précédente', nextL: 'Leçon suivante', read: 'Lire le livre', related: 'Questions liées (en anglais)', copy: 'Copier le lien', suggest: 'Proposer un ajout ou une correction', sections: 'Rubriques', fullSite: 'Site complet (English)',
      dmGeneral: 'Une suggestion pour le site : ', suggestTitle: 'Une question ou une suggestion ?', suggestText: "Si vous avez une question ou une correction à proposer pour la traduction, écrivez-nous sur Instagram.", dm: 'Nous écrire sur Instagram', follow: 'Nous suivre sur Instagram', book: 'Livre', langs: 'Langue' } },
  sw: { code: 'sw', dir: 'ltr', name: 'Kiswahili', locale: 'sw_KE', sfx: 'Sw', title: 'Madhehebu ya Ibadhi', subtitle: 'Maswali na majibu', fullTitle: 'Maswali na Majibu kuhusu Madhehebu ya Ibadhi',
    sourcesNote: 'Maandishi ya Kiarabu yamenakiliwa herufi kwa herufi kutoka Ensaiklopidia ya Ibadhi',
    ui: { articles: 'Makala', articlesSub: 'Maelezo mepesi ya mada kuu, yaliyojengwa juu ya maandishi yaliyothibitishwa', article: 'Makala', readArt: 'Soma makala', original: 'Maandishi asilia ya Kiarabu', fullQ: 'Swali kamili (kwa Kiingereza)', artNote: 'Maelezo yako kwa lugha nyepesi; maandishi yaliyonukuliwa kwenye kadi yamenakiliwa herufi kwa herufi kutoka vyanzo vyake, pamoja na tafsiri yake.', skip: 'Nenda kwenye maudhui', home: 'Mwanzo', books: 'Vitabu', booksSub: 'Vitabu vifupi vya urithi wa Ibadhi, vimegawanywa katika masomo, pamoja na tafsiri', lesson: 'Somo', author: 'Mwandishi', startBook: 'Anza somo la kwanza',
      prevL: 'Somo lililotangulia', nextL: 'Somo linalofuata', read: 'Soma kitabu', related: 'Maswali yanayohusiana (kwa Kiingereza)', copy: 'Nakili kiungo', suggest: 'Pendekeza nyongeza au marekebisho', sections: 'Sehemu', fullSite: 'Tovuti kamili (English)',
      dmGeneral: 'Pendekezo kwa tovuti: ', suggestTitle: 'Una swali au pendekezo?', suggestText: 'Ikiwa una swali, au marekebisho ya tafsiri, tuandikie kupitia Instagram.', dm: 'Tuandikie Instagram', follow: 'Tufuate Instagram', book: 'Kitabu', langs: 'Lugha' } }
};
for (const [c, x] of Object.entries(XL)) LANGS[c] = { ...LANGS.en, ...x, base: c + '/', other: 'ar', mini: true, tagline: x.ui.booksSub, ui: { ...LANGS.en.ui, ...x.ui } };
LANGS.en.sfx = 'En'; LANGS.en.name = 'English'; LANGS.ar.name = 'العربية';
const ALL = ['ar', 'en', ...Object.keys(XL)];

// ---------- أدوات ----------
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const plain = s => String(s ?? '').replace(/\[\[|\]\]/g, '');
const rich = s => esc(s).replace(/\[\[([\s\S]*?)\]\]/g, '<mark>$1</mark>'); // [[...]] تظليل، وبقية النص بحروفه
const isAr = s => /[\u0600-\u06FF]/.test(s || '');
const bidi = (s, L) => L.dir === 'ltr' && isAr(s) ? ` lang="ar" dir="rtl"` : '';
const idx = PREVIEW ? 'index.html' : '';
const link = (pre, p) => pre + p + (p.endsWith('/') || p === '' ? idx : '');
const abs = p => site.siteUrl.replace(/\/$/, '') + '/' + p;
const ogFor = n => fs.existsSync(path.join(ROOT, 'static/og', `${n}.png`)) ? `og/${n}.png` : 'og/default.png';
const mUrl = n => `masala/${n}/`;
const sUrl = s => `qism/${s.slug}/`;
const posInSec = it => bySec[it.sec].indexOf(it) + 1;
const write = (rel, html) => { const f = path.join(OUT, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, html); };
const IG_SVG = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="17.3" cy="6.7" r="1.2" fill="currentColor"/></svg>';
const X_SVG = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M17.8 3h3.1l-6.8 7.8 8 10.2h-6.3l-4.9-6.4L5.3 21H2.2l7.3-8.3L1.8 3h6.4l4.4 5.9L17.8 3zm-1.1 16.2h1.7L7.4 4.7H5.6l11.1 14.5z"/></svg>';
const SITE = site.siteUrl.replace(/\/$/, '');
const ORG = { '@id': SITE + '/#org' };
const ldTag = ld => ld ? `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': [].concat(ld) }).replace(/</g, '\\u003c')}</script>\n` : '';
const crumbs = (L, items) => ({ '@type': 'BreadcrumbList', itemListElement: items.map(([name, u], k) => ({ '@type': 'ListItem', position: k + 1, name, item: abs(u) })) });
const ldArticle = (L, url, headline, description, extra = {}) => ({ '@type': 'Article', headline, description, inLanguage: L.code, url: abs(url), mainEntityOfPage: abs(url), image: abs('og/default.png'), author: ORG, publisher: ORG, ...extra });
const HOME_TITLE = { ar: 'المذهب الإباضي: مسائل وأجوبة موثّقة بالمصادر', en: 'Ibadi Islam (Ibadism): Questions and Answers with Sources', ur: 'اباضی مذہب (Ibadi): سوالات و جوابات مستند حوالوں کے ساتھ', fr: "L'ibadisme (école ibadite) : questions et réponses sourcées", sw: 'Madhehebu ya Ibadhi (Ibadi): maswali na majibu yenye vyanzo' };
const ldSite = L => [
  { '@type': 'Organization', '@id': ORG['@id'], name: site.brand, alternateName: [site.brandAr, 'Ahl al-Istiqama', 'ibadi_en'], url: SITE + '/', logo: abs('logo-192.png'), sameAs: [site.instagram, site.x, site.youtube], description: site.taglineEn },
  { '@type': 'WebSite', '@id': SITE + '/#site', name: site.fullTitle, alternateName: [site.fullTitleEn, 'Ibadi Islam Q&A', 'المذهب الإباضي'], url: SITE + '/', inLanguage: ALL, publisher: ORG, about: { '@type': 'Thing', name: 'Ibadi Islam', sameAs: 'https://en.wikipedia.org/wiki/Ibadi_Islam' } }];

function layout(L, { pre, rel, title, desc, og, body, active, type = 'website', alts = ['ar', 'en'], ld = null, wide = false }) {
  const ui = L.ui, O = LANGS[L.other];
  const nav = L.mini ? `<a href="${link(pre, L.base + 'maqalat/')}"${active === 'maqalat' ? ' aria-current="page"' : ''}>${ui.articles}</a><a href="${link(pre, L.base + 'kutub/')}"${active === 'kutub' ? ' aria-current="page"' : ''}>${ui.books}</a><a href="${link(pre, 'en/')}" lang="en">${ui.fullSite}</a>` : `<a href="${link(pre, L.base + 'maqalat/')}"${active === 'maqalat' ? ' aria-current="page"' : ''}>${ui.articles}</a>` + (videos.length ? `<a href="${link(pre, L.base + 'maqati/')}"${active === 'maqati' ? ' aria-current="page"' : ''}>${vU(L).videos}</a>` : '') + (books.length ? `<a href="${link(pre, L.base + 'kutub/')}"${active === 'kutub' ? ' aria-current="page"' : ''}>${ui.books}</a>` : '') + site.sections.map(s =>
    `<a href="${link(pre, L.base + sUrl(s))}"${active === s.id ? ' aria-current="page"' : ''}>${esc(L.secName(s))}</a>`).join('');
  const url = L.base + rel, otherUrl = O.base + rel;
  return `<!DOCTYPE html>
<html lang="${L.code}" dir="${L.dir}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${esc(abs(url))}">
${alts.map(c => `<link rel="alternate" hreflang="${c}" href="${esc(abs(LANGS[c].base + rel))}">`).join('\n')}
<link rel="alternate" hreflang="x-default" href="${esc(abs(LANGS.ar.base + rel))}">
<meta property="og:type" content="${type}">
<meta property="og:locale" content="${L.locale}">
<meta property="og:site_name" content="${esc(L.title)} · ${esc(site.brand)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(abs(url))}">
<meta property="og:image" content="${esc(abs(og))}">
<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:site" content="@ahl_Alistiqama">
<meta name="theme-color" content="#1B3B36">
<link rel="icon" href="${pre}logo-96.webp" type="image/webp">
<link rel="apple-touch-icon" href="${pre}logo-192.png">
${L.dir === 'rtl' ? `<link rel="preload" href="${pre}fonts/amiri-arabic-400-normal.woff2" as="font" type="font/woff2" crossorigin>` : `<link rel="preload" href="${pre}fonts/inter-latin-400-normal.woff2" as="font" type="font/woff2" crossorigin>`}
<link rel="stylesheet" href="${pre}style.css">
<link rel="me" href="${esc(site.instagram)}"><link rel="me" href="${esc(site.x)}"><link rel="me" href="${esc(site.youtube)}">
${ldTag(ld)}</head>
<body class="${L.dir === 'ltr' && L.code !== 'en' ? 'l-en ' : ''}l-${L.code}">
<a class="skip" href="#main">${ui.skip}</a>
<header class="top">
  <a class="brand" href="${link(pre, L.base)}">
    <img src="${pre}logo-96.webp" alt="" width="48" height="39">
    <span><b lang="en" dir="ltr">${esc(site.brand)}</b><small>${esc(L.title)} · ${esc(L.subtitle)}</small></span>
  </a>
  <nav class="tools" aria-label="${ui.sections}">
    ${L.mini ? '' : `<a class="pillbtn" href="${link(pre, L.base)}#search">${ui.search}</a>`}
    ${alts.length > 2 ? `<details class="langmenu"><summary class="pillbtn">${esc(L.name)}</summary><div>${alts.map(c => `<a href="${link(pre, LANGS[c].base + rel)}" hreflang="${c}" lang="${c}"${c === L.code ? ' aria-current="page"' : ''}>${esc(LANGS[c].name)}</a>`).join('')}</div></details>`
      : `<a class="pillbtn" href="${link(pre, otherUrl)}" hreflang="${O.code}" lang="${O.code}">${O.otherName === 'English' ? 'العربية' : 'English'}</a>`}
    <a class="pillbtn ig" href="${esc(site.instagram)}" target="_blank" rel="noopener" aria-label="Instagram ${esc(site.handle)}">${IG_SVG}</a>
  </nav>
</header>
<nav class="secs scroll" aria-label="${ui.sections}">${nav}</nav>
<main id="main"${wide ? ' class="wide"' : ''}>
${L.code !== 'ar' ? `<p class="trnote">${esc(trU(L).banner)}</p>` : ''}
${body}
</main>
<footer class="foot">
  <p>${esc(L.sourcesNote)}</p>
  <p><a href="${esc(site.instagram)}" target="_blank" rel="noopener me" lang="en" dir="ltr">${IG_SVG} ${esc(site.handle)}</a> · <a href="${esc(site.x)}" target="_blank" rel="noopener me" lang="en" dir="ltr">${X_SVG} ${esc(site.xHandle)}</a> · <span lang="en" dir="ltr">${esc(site.brand)}</span></p>
</footer>
<script>window.SITE_ROOT=${JSON.stringify(pre)};window.LINK_IDX=${JSON.stringify(idx)};window.LANG=${JSON.stringify(L.code)};</script>
<script src="${pre}app.js" defer></script>
</body>
</html>
`;
}

const qRow = (L, pre, it) => `<li><a class="qrow" href="${link(pre, L.base + mUrl(it.n))}">
  <span class="num${secOf[it.sec].badge ? ' intro' : ''}" lang="en">${secOf[it.sec].badge ? L.num(posInSec(it)) : esc(it.n)}</span>
  <span class="qt"><b${bidi(L.q(it), L)}>${esc(L.q(it))}</b>${L.code === 'ar' ? `<small>${esc(it.t)}</small>` : ''}</span>
</a></li>`;

const suggestBand = (L, msg) => `
<section class="suggest card">
  <h2>${L.ui.suggestTitle}</h2>
  <p>${L.ui.suggestText}</p>
  <div class="actions">
    <a class="btn gold" href="${esc(site.instagramDm)}" target="_blank" rel="noopener" data-dm="${esc(msg)}">${IG_SVG} ${L.ui.dm}</a>
    <a class="btn" href="${esc(site.instagram)}" target="_blank" rel="noopener">${L.ui.follow} <span lang="en" dir="ltr">${esc(site.handle)}</span></a>
  </div>
</section>`;

// ---------- الصفحة الرئيسية ----------
function home(L) {
  const pre = L.base ? '../' : '';
  const qaAt = site.sections.findIndex(s => s.head === 'qa');
  const intro = site.sections.slice(0, qaAt), rest = site.sections.slice(qaAt);
  const secCard = s => `
<section class="sec card">
  <header>
    <a href="${link(pre, L.base + sUrl(s))}"><small>${esc(L.secLabel(s))}</small><h3>${esc(L.secName(s))}</h3></a>
  </header>
  <ol class="qlist">${bySec[s.id].map(it => qRow(L, pre, it)).join('')}</ol>
</section>`;
  const body = `
<section class="hero">
  <img src="${pre}logo.webp" alt="${L.code === 'ar' ? 'شعار أهل الاستقامة' : 'AHL AL-ISTIQAMA logo'}" width="132" height="108">
  <h1>${esc(L.title)}</h1>
  <p class="sub">${esc(L.subtitle)}</p>
  <p class="tag">${esc(L.tagline)}</p>
  <form class="search" id="search" role="search" onsubmit="return false">
    <label for="q">${L.ui.searchLabel}</label>
    <input id="q" type="search" autocomplete="off" placeholder="${esc(L.ui.searchPh)}">
  </form>
  <div id="results" aria-live="polite"></div>
</section>
${intro.length ? `<div class="block start"><h2>${L.ui.start}</h2><p>${L.ui.startSub}</p></div>
<div class="secgrid">${intro.map(secCard).join('')}</div>` : ''}
${articles.length ? `<div class="block"><h2>${L.ui.articles}</h2><p>${L.ui.articlesSub}</p></div>
<div class="artgrid">${articles.map(a => artCard(L, pre, a)).join('')}</div>` : ''}
${books.length ? `<div class="block"><h2>${L.ui.books}</h2><p>${L.ui.booksSub}</p></div>
<div class="artgrid">${books.map(b => bookCard(L, pre, b)).join('')}</div>` : ''}
<div class="block"><h2>${L.ui.qa}</h2><p>${L.ui.qaSub}</p></div>
<div class="secgrid" id="sections">${rest.map(secCard).join('')}</div>
${suggestBand(L, L.ui.dmGeneral)}`;
  write(`${L.base}index.html`, layout(L, { pre, rel: '', title: HOME_TITLE[L.code], desc: L.tagline, og: 'og/default.png', body, ld: ldSite(L) }));
}

// ---------- صفحة القسم ----------
function section(L, s) {
  const pre = L.base ? '../../../' : '../../';
  const body = `
<section class="pagehead">
  <p class="crumb"><a href="${link(pre, L.base)}">${L.ui.home}</a> · ${esc(L.secLabel(s))}</p>
  <h1>${esc(L.secName(s))}</h1>
</section>
${articles.filter(a => a.sec === s.id && hasArt(L, a)).length ? `<div class="artgrid">${articles.filter(a => a.sec === s.id && hasArt(L, a)).map(a => artCard(L, pre, a)).join('')}</div>` : ''}
<section class="card"><ol class="qlist">${bySec[s.id].map(it => qRow(L, pre, it)).join('')}</ol></section>
${suggestBand(L, L.ui.dmGeneral)}`;
  write(`${L.base}${sUrl(s)}index.html`, layout(L, { pre, rel: sUrl(s), title: `${L.secName(s)} · ${L.title}`, desc: `${L.secLabel(s)}: ${L.secName(s)} — ${L.fullTitle}`, og: 'og/default.png', body, active: s.id }));
}

// ---------- صفحة المسألة ----------
function srcCard(L, s) {
  const ui = L.ui;
  const lbl = s.label || (s.kind === 'th' ? ui.other : ui.ibadi);
  const en = s.label ? '' : (s.kind === 'th' ? ui.otherEn : ui.ibadiEn);
  const head = `<header>
    <span class="pill${s.label ? ' custom' : ''}"${bidi(lbl, L)}>${esc(lbl)}${en ? ` · <span lang="en">${esc(en)}</span>` : ''}</span>
    <div class="book"><h3${bidi(s.b, L)}>${esc(s.b)}</h3><p${bidi(s.a, L)}>${esc(s.a)} · ${esc(s.p)}</p></div>
  </header>`;
  const arabic = `<blockquote lang="ar" dir="rtl">${rich(s.x)}</blockquote>${s.x2 ? `<p class="x2" lang="ar" dir="rtl">${rich(s.x2)}</p>` : ''}`;
  if (L.code === 'ar') return `<article class="src ${s.kind}">${head}${arabic}${s.e ? `<p class="en" lang="en" dir="ltr">${esc(s.e)}</p>` : ''}</article>`;
  return `<article class="src ${s.kind}">${head}${s.e ? `<p class="summary">${esc(L.e(s))}</p>` : ''}
  <details${s.e ? '' : ' open'}><summary>${ui.original}</summary>${arabic}</details></article>`;
}

function masala(L, it, i) {
  const pre = L.base ? '../../../' : '../../';
  const ui = L.ui, s = secOf[it.sec];
  const prev = items[i - 1], next = items[i + 1];
  const q = L.q(it), k = L.k(it);
  const share = L.code === 'ar'
    ? { n: secOf[it.sec].badge ? L.badge(it, posInSec(it)) : it.n, t: it.t, q: it.q, qe: it.qe || '', k: it.k, url: abs(L.base + mUrl(it.n)), dir: 'rtl' }
    : { n: secOf[it.sec].badgeEn ? L.badge(it, posInSec(it)) : it.n, t: '', q, qe: '', k, url: abs(L.base + mUrl(it.n)), dir: 'ltr' };
  const see = (it.see || []).map(n => byN[n]).filter(Boolean);
  const body = `
<article class="masala">
  <p class="crumb"><a href="${link(pre, L.base)}">${ui.home}</a> · <a href="${link(pre, L.base + sUrl(s))}">${esc(L.secName(s))}</a></p>
  <div class="mhead"><span class="badge${s.badge ? ' intro' : ''}">${esc(L.badge(it, posInSec(it)))}</span>${L.code === 'ar' ? `<span class="mt">${esc(it.t)}</span>` : ''}</div>
  <section class="qbox">
    <p class="lbl">${ui.question}${L.code === 'ar' ? ' · <span lang="en">THE QUESTION</span>' : ''}</p>
    <h1${bidi(q, L)}>${esc(q)}</h1>
    ${L.code === 'ar' && it.qe ? `<p class="en" lang="en" dir="ltr">${esc(it.qe)}</p>` : ''}
  </section>
  ${sourcesOf(it).map(src => srcCard(L, src)).join('\n  ')}
  <section class="answer">
    <h2>${ui.answer}</h2>
    <p${bidi(k, L)}>${rich(k)}</p>
    ${L.code === 'ar' && it.ke ? `<p class="en" lang="en" dir="ltr">${esc(it.ke)}</p>` : ''}
  </section>
  ${L.sh(it) ? `<section class="sharh"><h2>${ui.shLbl}</h2><p${bidi(L.sh(it), L)}>${esc(L.sh(it))}</p></section>` : ''}
  ${L.nt(it) ? `<aside class="note"${bidi(L.nt(it), L)}>${L.code !== 'ar' && isAr(L.nt(it)) ? `<b class="ntl" lang="en" dir="ltr">${ui.noteLbl}</b>` : ''}${rich(L.nt(it))}</aside>` : ''}
  ${artsFor(it.n).length ? `<nav class="see arts"><h2>${ui.explain}</h2><ul>${artsFor(it.n).map(a => `<li><a href="${link(pre, L.base + 'maqala/' + a.slug + '/')}"><span class="num" lang="en">✦</span><span${bidi(aT(L, a), L)}>${esc(aT(L, a))}</span></a></li>`).join('')}</ul></nav>` : ''}
  ${see.length ? `<nav class="see"><h2>${ui.see}</h2><ul>${see.map(x => `<li><a href="${link(pre, L.base + mUrl(x.n))}"><span class="num" lang="en">${esc(x.n)}</span><span${bidi(L.q(x), L)}>${esc(L.q(x))}</span></a></li>`).join('')}</ul></nav>` : ''}
  <div class="actions">
    <a class="btn gold" href="${link(pre, L.base + pUrl(it.n))}">${L.code === 'ar' ? 'منشور جاهز للنشر' : 'Ready-made post'}</a>
    <button type="button" class="btn gold" data-share-image>${ui.share}</button>
    <button type="button" class="btn" data-copy-link="${esc(abs(L.base + mUrl(it.n)))}">${ui.copy}</button>
    <a class="btn" href="${esc(site.instagramDm)}" target="_blank" rel="noopener" data-dm="${esc(ui.dmMsg(it))}">${IG_SVG} ${ui.suggest}</a>
  </div>
  <nav class="pager" aria-label="${ui.prev} / ${ui.next}">
    ${prev ? `<a class="prev" href="${link(pre, L.base + mUrl(prev.n))}"><small>${ui.prev} · ${esc(L.badge(prev, posInSec(prev)))}</small><span${bidi(L.code === 'ar' ? prev.t : L.t(prev), L)}>${esc(L.code === 'ar' ? prev.t : L.t(prev))}</span></a>` : '<span></span>'}
    ${next ? `<a class="next" href="${link(pre, L.base + mUrl(next.n))}"><small>${ui.next} · ${esc(L.badge(next, posInSec(next)))}</small><span${bidi(L.code === 'ar' ? next.t : L.t(next), L)}>${esc(L.code === 'ar' ? next.t : L.t(next))}</span></a>` : '<span></span>'}
  </nav>
</article>
<script type="application/json" id="share-data">${JSON.stringify(share).replace(/</g, '\\u003c')}</script>`;
  write(`${L.base}${mUrl(it.n)}index.html`, layout(L, { pre, rel: mUrl(it.n), title: `${q} · ${L.title}`, desc: plain(k), og: ogFor(it.n), body, active: it.sec, type: 'article',
    ld: [{ '@type': 'WebPage', url: abs(L.base + mUrl(it.n)), name: q, inLanguage: L.code, isPartOf: { '@id': SITE + '/#site' }, publisher: ORG, image: abs(ogFor(it.n)),
      mainEntity: { '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: plain(k), author: ORG, url: abs(L.base + mUrl(it.n)) } } },
      crumbs(L, [[L.ui.home, L.base], [L.secName(secOf[it.sec]), L.base + sUrl(secOf[it.sec])], [q, L.base + mUrl(it.n)]])] }));
}

// ---------- المقالات ----------
const aT = (L, a) => L.code === 'ar' ? a.title : (a['title' + L.sfx] || a.titleEn || a.title);
const aS = (L, a) => L.code === 'ar' ? a.summary : (a['summary' + L.sfx] || a.summaryEn || a.summary);
const bTx = (L, b, k) => L.code === 'ar' ? b[k] : (b[k + L.sfx] || b[k + 'En'] || b[k]);
const cE = (L, b) => { if (L.code === 'ar' || L.code === 'en') return null; return b.quote ? b.quote['e' + L.sfx] : b['e' + L.sfx]; };
const hasArt = (L, a) => !L.mini || (!!a['title' + L.sfx] && !!a['summary' + L.sfx] && a.blocks.every(b => b.ext ? true : b.h ? b['h' + L.sfx] : b.p ? b['p' + L.sfx] : (b.cite || b.quote) ? cE(L, b) : true));
const artLangs = a => ALL.filter(c => hasArt(LANGS[c], a));
const artsOf = L => articles.filter(a => hasArt(L, a));
const artCard = (L, pre, a) => `<a class="artcard" href="${link(pre, L.base + 'maqala/' + a.slug + '/')}">
  <small>${L.ui.article}</small><b${bidi(aT(L, a), L)}>${esc(aT(L, a))}</b><span${bidi(aS(L, a), L)}>${esc(aS(L, a))}</span><em>${L.ui.readArt || L.ui.read} ${L.dir === 'rtl' ? '←' : '→'}</em></a>`;
function citeBlock(L, pre, b) {
  const it = b.cite ? byN[b.cite] : null, s = it ? citeSrc(it, b.src) : { ...b.quote, kind: b.quote.kind || 'ou' };
  const arabic = `<blockquote lang="ar" dir="rtl">${rich(s.x)}</blockquote>`;
  const QL = L.mini ? LANGS.en : L, tr = L.mini ? cE(L, b) : s.e;
  return `<figure class="cite ${s.kind}">
  <figcaption><b${bidi(s.b, L)}>${esc(s.b)}</b><span${bidi(s.a, L)}>${esc(s.a)} · ${esc(s.p)}</span></figcaption>
  ${L.code === 'ar' ? arabic + (s.e ? `<p class="en" lang="en" dir="ltr">${esc(s.e)}</p>` : '') : s.kind === 'quran' ? arabic + (tr ? `<p class="summary">${esc(tr)}</p>` : '') : (tr ? `<p class="summary">${esc(tr)}</p>` : '') + `<details><summary>${L.ui.original}</summary>${arabic}</details>`}
  ${it ? `<a class="fullq" href="${link(pre, QL.base + mUrl(it.n))}"${L.mini ? ' lang="en" dir="ltr"' : ''}>${L.ui.fullQ}: <span${bidi(QL.q(it), QL)}>${esc(QL.q(it))}</span></a>` : ''}
</figure>`;
}
function article(L, a) {
  const pre = L.base ? '../../../' : '../../';
  const body = a.blocks.filter(b => !(L.mini && b.ext)).map(b => {
    if (b.h) { const t = bTx(L, b, 'h'); return `<h2${bidi(t, L)}>${esc(t)}</h2>`; }
    if (b.p) { const t = bTx(L, b, 'p'); return `<p${bidi(t, L)}>${esc(t)}</p>`; }
    if (b.cite || b.quote) return citeBlock(L, pre, b);
    if (b.table) { const t = L.code === 'ar' ? b.table : (b['table' + L.sfx] || b.tableEn || b.table), d = L.code === 'ar' ? 'rtl' : 'ltr'; return `<div class="tblwrap"><table class="cmp" dir="${d}"><thead><tr>${t[0].map(c => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${t.slice(1).map(r => `<tr>${r.map((c, k) => k ? `<td>${esc(c)}</td>` : `<th scope="row">${esc(c)}</th>`).join('')}</tr>`).join('')}</tbody></table></div>`; }
    return '';
  }).join('\n');
  const see = (a.see || []).map(n => byN[n]);
  const extNote = L.mini && a.blocks.some(b => b.ext) ? `<p class="trnote"><a href="${link(pre, 'en/maqala/' + a.slug + '/')}" lang="en">${({ur:'اس مضمون کا مفصل نسخہ دلائل کے ساتھ انگریزی میں دستیاب ہے',fr:'La version complète de cet article, avec toutes les preuves, est disponible en anglais',sw:'Toleo kamili la makala hii, pamoja na dalili zote, linapatikana kwa Kiingereza'})[L.code] || 'Full version in English'}</a></p>` : '';
  const html = `
<article class="maqala">
  <p class="crumb"><a href="${link(pre, L.base)}">${L.ui.home}</a> · <a href="${link(pre, L.base + 'maqalat/')}">${L.ui.articles}</a></p>
  <header class="arthead"><small>${L.ui.article}</small><h1${bidi(aT(L, a), L)}>${esc(aT(L, a))}</h1><p${bidi(aS(L, a), L)}>${esc(aS(L, a))}</p></header>${extNote}
  <div class="artbody">${body}</div>
  <p class="artnote">${L.ui.artNote}</p>
  ${see.length ? `<section class="card"><h2 class="relh">${L.ui.related}</h2><ol class="qlist"${L.mini ? ' lang="en" dir="ltr"' : ''}>${see.map(it => qRow(L.mini ? LANGS.en : L, pre, it)).join('')}</ol></section>` : ''}
  <div class="actions">${a.post && (L.code === 'ar' || L.code === 'en') ? `<a class="btn gold" href="${link(pre, L.base + 'post/' + a.slug + '/')}">${L.code === 'ar' ? 'منشور جاهز للنشر' : 'Ready-made post'}</a>` : ''}<button type="button" class="btn" data-copy-link="${esc(abs(L.base + 'maqala/' + a.slug + '/'))}">${L.ui.copy}</button>
  <a class="btn" href="${esc(site.instagramDm)}" target="_blank" rel="noopener" data-dm="${esc(L.ui.dmGeneral + aT(L, a) + ': ')}">${IG_SVG} ${L.ui.suggest}</a></div>
</article>`;
  write(`${L.base}maqala/${a.slug}/index.html`, layout(L, { pre, rel: `maqala/${a.slug}/`, title: `${aT(L, a)} · ${L.title}`, desc: aS(L, a), og: 'og/default.png', body: html, active: 'maqalat', type: 'article', alts: artLangs(a),
    ld: [ldArticle(L, L.base + 'maqala/' + a.slug + '/', aT(L, a), aS(L, a), { about: { '@type': 'Thing', name: 'Ibadi Islam' } }), crumbs(L, [[L.ui.home, L.base], [L.ui.articles, L.base + 'maqalat/'], [aT(L, a), L.base + 'maqala/' + a.slug + '/']])] }));
}
function articlesIndex(L) {
  const pre = L.base ? '../../' : '../';
  const body = `<section class="pagehead"><p class="crumb"><a href="${link(pre, L.base)}">${L.ui.home}</a></p><h1>${L.ui.articles}</h1><p class="tag">${L.ui.articlesSub}</p></section>
<div class="artgrid">${artsOf(L).map(a => artCard(L, pre, a)).join('')}</div>${suggestBand(L, L.ui.dmGeneral)}`;
  write(`${L.base}maqalat/index.html`, layout(L, { pre, rel: 'maqalat/', title: `${L.ui.articles} · ${L.title}`, desc: L.ui.articlesSub, og: 'og/default.png', body, active: 'maqalat', alts: ALL.filter(c => articles.some(a => hasArt(LANGS[c], a))) }));
}

// ---------- مصادر المقاطع ----------
const vdir = path.join(ROOT, 'content/maqati');
const videos = (fs.existsSync(vdir) ? fs.readdirSync(vdir) : []).filter(f => f.endsWith('.json') && !f.startsWith('_'))
  .map(f => JSON.parse(fs.readFileSync(path.join(vdir, f), 'utf8'))).sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
const VUI = {
  ar: { videos: 'مصادر المقاطع', videosSub: 'النصوص التي وردت في مقاطعنا، منقولة بحروفها من كتبها مع الجزء والصفحة', video: 'مقطع', readV: 'اعرض المصادر', watch: 'شاهد المقطع على إنستغرام', vNote: 'النصوص في البطاقات منقولة من مصادرها حرفًا بحرف؛ والكلام بينها تمهيد لها.' },
  en: { videos: 'Video sources', videosSub: 'The texts quoted in our videos, copied word for word from their books, with volume and page', video: 'Video', readV: 'See the sources', watch: 'Watch the video on Instagram', vNote: 'The texts in the cards are copied letter for letter from their sources; the lines between them only introduce them.' } };
const vU = L => VUI[L.code] || VUI.en;
const vCard = (L, pre, v) => `<a class="artcard" href="${link(pre, L.base + 'maqta/' + v.slug + '/')}">
  <small>${vU(L).video}</small><b${bidi(aT(L, v), L)}>${esc(aT(L, v))}</b><span${bidi(aS(L, v), L)}>${esc(aS(L, v))}</span><em>${vU(L).readV} ${L.dir === 'rtl' ? '←' : '→'}</em></a>`;
function videoPage(L, v) {
  const pre = L.base ? '../../../' : '../../', U = vU(L);
  const body = v.blocks.map(b => b.h ? `<h2>${esc(bTx(L, b, 'h'))}</h2>` : b.p ? `<p${b.box ? ' class="vsum"' : ''}${bidi(bTx(L, b, 'p'), L)}>${esc(bTx(L, b, 'p'))}</p>` : b.quote ? citeBlock(L, pre, b) : '').join('\n');
  const url = L.base + 'maqta/' + v.slug + '/';
  const html = `
<article class="maqala">
  <p class="crumb"><a href="${link(pre, L.base)}">${L.ui.home}</a> · <a href="${link(pre, L.base + 'maqati/')}">${U.videos}</a></p>
  <header class="arthead"><small>${U.video}</small><h1${bidi(aT(L, v), L)}>${esc(aT(L, v))}</h1><p${bidi(aS(L, v), L)}>${esc(aS(L, v))}</p>
  <p><a class="btn" href="${esc(v.ig || site.instagram)}" target="_blank" rel="noopener">${IG_SVG} ${U.watch}</a></p></header>
  <div class="artbody">${body}</div>
  <p class="artnote">${U.vNote}</p>
  <div class="actions"><button type="button" class="btn" data-copy-link="${esc(abs(url))}">${L.ui.copy}</button>
  <a class="btn" href="${esc(site.instagramDm)}" target="_blank" rel="noopener" data-dm="${esc(L.ui.dmGeneral + aT(L, v) + ': ')}">${IG_SVG} ${L.ui.suggest}</a></div>
</article>`;
  write(`${url}index.html`, layout(L, { pre, rel: `maqta/${v.slug}/`, title: `${aT(L, v)} · ${U.videos}`, desc: aS(L, v), og: 'og/default.png', body: html, active: 'maqati', type: 'article',
    ld: [ldArticle(L, url, aT(L, v), aS(L, v), { about: { '@type': 'Thing', name: 'Ibadi Islam' } }), crumbs(L, [[L.ui.home, L.base], [U.videos, L.base + 'maqati/'], [aT(L, v), url]])] }));
}
function videosIndex(L) {
  const pre = L.base ? '../../' : '../', U = vU(L);
  const body = `<section class="pagehead"><p class="crumb"><a href="${link(pre, L.base)}">${L.ui.home}</a></p><h1>${U.videos}</h1><p class="tag">${U.videosSub}</p></section>
<div class="artgrid">${videos.map(v => vCard(L, pre, v)).join('')}</div>${suggestBand(L, L.ui.dmGeneral)}`;
  write(`${L.base}maqati/index.html`, layout(L, { pre, rel: 'maqati/', title: `${U.videos} · ${L.title}`, desc: U.videosSub, og: 'og/default.png', body, active: 'maqati' }));
}

// ---------- الكتب والدروس ----------
const T = (L, o, k) => L.code === 'ar' ? o[k] : (o[k + L.sfx] || o[k + 'En'] || o[k]);
const bT = (L, b) => T(L, b, 'title');
const lT = (L, l) => T(L, l, 't');
const lS = (L, l) => T(L, l, 'sum');
const hasLang = (L, l) => L.code === 'ar' || !!l['t' + L.sfx] && l.body.every(x => x.h ? x['h' + L.sfx] : x[L.code]);
const bookLangs = b => ALL.filter(c => b.lessons.some(l => hasLang(LANGS[c], l)));
const lessonLangs = l => ALL.filter(c => hasLang(LANGS[c], l));
const uW = (L, l, i, d) => (l && l.unit && (l.unit[L.code] || l.unit.en) || [])[i] || d;
const lNum = (L, l) => `${uW(L, l, 0, L.ui.lesson)} ${L.num(+l.n)}`;
const bUrl = b => `kitab/${b.slug}/`;
const lUrl = (b, l) => `kitab/${b.slug}/${l.n}/`;
const TRN = {
  en: { banner: 'Translated from Arabic. The Arabic original is the authoritative text.', tr: 'Translated', not: 'Not yet translated into this language', to: 'Available in' },
  ur: { banner: 'یہ عربی سے ترجمہ ہے۔ معتبر متن عربی اصل ہے۔', tr: 'ترجمہ شدہ', not: 'ابھی اس زبان میں ترجمہ نہیں ہوا', to: 'دستیاب زبانیں' },
  fr: { banner: "Traduit de l'arabe. Le texte arabe original fait foi.", tr: 'Traduit', not: "Pas encore traduit dans cette langue", to: 'Disponible en' },
  sw: { banner: 'Imetafsiriwa kutoka Kiarabu. Maandishi asilia ya Kiarabu ndiyo yenye mamlaka.', tr: 'Imetafsiriwa', not: 'Bado haijatafsiriwa kwa lugha hii', to: 'Inapatikana kwa' },
  ar: { tr: 'مترجم', not: 'غير مترجم بعد', to: 'مترجم إلى' } };
const trU = L => TRN[L.code] || TRN.en;
const bookBadge = (L, b) => { const ls = bookLangs(b).filter(c => c !== 'ar'); const has = bookLangs(b).includes(L.code);
  if (L.mini && !has) return `<span class="trbadge off">${esc(trU(L).not)}</span>`;
  return ls.length ? `<span class="trbadge">${esc(trU(L).to)}: ${ls.map(c => esc(LANGS[c].name)).join(' · ')}</span>` : `<span class="trbadge off">${esc(trU(LANGS.ar).not)}</span>`; };
const bookCard = (L, pre, b) => `<a class="artcard" href="${link(pre, (L.mini && !bookLangs(b).includes(L.code) ? 'en/' : L.base) + bUrl(b))}">
  <small>${L.mini ? L.ui.book : L.code === 'ar' ? 'كتاب' : 'Book'}</small><b${bidi(bT(L, b), L)}>${esc(bT(L, b))}</b><span>${esc(T(L, b, 'author'))}</span>${bookBadge(L, b)}<em>${L.mini ? L.ui.read : L.ui.read.replace(/المقالة|article/, L.code === 'ar' ? 'الكتاب' : 'book')} ${L.dir === 'rtl' ? '←' : '→'}</em></a>`;
const lRow = (L, pre, b, l) => `<li><a class="qrow" href="${link(pre, L.base + lUrl(b, l))}"><span class="num">${L.num(+l.n)}</span><span class="qt"><b>${esc(lT(L, l))}</b><small>${esc(lS(L, l))}</small></span></a></li>`;
function booksIndex(L) {
  const pre = L.base ? '../../' : '../';
  const body = `<section class="pagehead"><p class="crumb"><a href="${link(pre, L.base)}">${L.ui.home}</a></p><h1>${L.ui.books}</h1><p class="tag">${L.ui.booksSub}</p></section>
<div class="artgrid">${books.map(b => bookCard(L, pre, b)).join('')}</div>${suggestBand(L, L.ui.dmGeneral)}`;
  const alts = ALL.filter(c => books.some(b => bookLangs(b).includes(c)));
  write(`${L.base}kutub/index.html`, layout(L, { pre, rel: 'kutub/', title: `${L.ui.books} · ${L.title}`, desc: L.ui.booksSub, og: 'og/default.png', body, active: 'kutub', alts }));
  if (L.mini) {
    const hb = `<section class="pagehead"><h1>${esc(L.fullTitle)}</h1><p class="tag">${L.ui.articlesSub}</p></section>
<h2 class="homeh">${L.ui.articles}</h2><div class="artgrid">${artsOf(L).map(a => artCard(L, '../', a)).join('')}</div>
<h2 class="homeh">${L.ui.books}</h2><div class="artgrid">${books.map(b => bookCard(L, '../', b)).join('')}</div>${suggestBand(L, L.ui.dmGeneral)}`;
    write(`${L.base}index.html`, layout(L, { pre: '../', rel: '', title: HOME_TITLE[L.code], desc: L.ui.articlesSub, og: 'og/default.png', body: hb, active: '', alts: ['ar', 'en', L.code], ld: ldSite(L) }));
  }
}
function bookPage(L, b) {
  const pre = L.base ? '../../../' : '../../';
  const parts = b.parts.map(pt => {
    const ls = b.lessons.filter(l => l.part === pt.id && hasLang(L, l));
    return ls.length ? `<section class="card"><h2 class="relh">${esc(T(L, pt, 'h'))}</h2><ol class="qlist lessons">${ls.map(l => lRow(L, pre, b, l)).join('')}</ol></section>` : '';
  }).join('\n');
  const body = `<article class="maqala kitab">
  <p class="crumb"><a href="${link(pre, L.base)}">${L.ui.home}</a> · <a href="${link(pre, L.base + 'kutub/')}">${L.ui.books}</a></p>
  <header class="arthead"><small>${L.ui.author}: ${esc(T(L, b, 'author'))}</small><h1>${esc(bT(L, b))}</h1>${bookBadge(L, b)}${L.code !== 'ar' ? `<p class="ar" lang="ar" dir="rtl">${esc(b.title)}</p>` : `<p class="en" lang="en" dir="ltr">${esc(b.titleEn)}</p>`}</header>
  <div class="artbody"><p>${esc(T(L, b, 'about'))}</p><p class="artnote">${esc(T(L, b, 'note'))}</p>
  <p><a class="btn" href="${link(pre, L.base + lUrl(b, b.lessons.find(l => hasLang(L, l))))}">${uW(L, b.lessons[0], 3, L.ui.startBook)} ${L.dir === 'rtl' ? '←' : '→'}</a></p></div>
  ${parts}
</article>${suggestBand(L, L.ui.dmGeneral + bT(L, b) + ': ')}`;
  write(`${L.base}${bUrl(b)}index.html`, layout(L, { pre, rel: bUrl(b), title: `${bT(L, b)} · ${L.title}`, desc: T(L, b, 'about'), og: 'og/default.png', body, active: 'kutub', type: 'book', alts: bookLangs(b) }));
}
function lessonPage(L, b, l, i) {
  const pre = L.base ? '../../../../' : '../../../';
  const avail = b.lessons.filter(x => hasLang(L, x)), j = avail.indexOf(l);
  const prev = avail[j - 1], next = avail[j + 1];
  const tl = L.code === 'ar' ? 'en' : L.code, TL = LANGS[tl];
  const blocks = l.body.map(x => {
    if (x.h) return `<h2>${esc(T(L, x, 'h'))}</h2>`;
    const ar = `<p class="matn" lang="ar" dir="rtl">${esc(x.ar)}</p>`, tr = `<p class="tarjama" lang="${tl}" dir="${TL.dir}">${esc(x[tl])}</p>`;
    return `<div class="para">${L.code === 'ar' ? ar + tr : tr + ar}</div>`;
  }).join('\n');
  const see = (l.see || []).map(n => byN[n]);
  const QL = L.mini ? LANGS.en : L;
  const pt = b.parts.find(p => p.id === l.part);
  const tocT = { ar: 'دروس الكتاب', en: 'Lessons', ur: 'اسباق', fr: 'Leçons', sw: 'Masomo' }[L.code] || 'Lessons';
  const tocList = `<ol>${avail.map(x => `<li><a href="${link(pre, L.base + lUrl(b, x))}"${x === l ? ' aria-current="page"' : ''}><span class="tn">${L.num(+x.n)}</span>${esc(lT(L, x))}</a></li>`).join('')}</ol>`;
  const toc = `<aside class="dtoc" aria-label="${tocT}"><a class="dtoch" href="${link(pre, L.base + bUrl(b))}">${esc(bT(L, b))}</a>${tocList}</aside>`, tocM = `<details class="dtocm"><summary>${tocT} (${L.num(j + 1)}/${L.num(avail.length)})</summary>${tocList}</details>`;
  const body = `<div class="darsgrid">${toc}<div class="darsmain">${tocM}<article class="maqala dars">
  <p class="crumb"><a href="${link(pre, L.base)}">${L.ui.home}</a> · <a href="${link(pre, L.base + 'kutub/')}">${L.ui.books}</a> · <a href="${link(pre, L.base + bUrl(b))}">${esc(bT(L, b))}</a></p>
  <header class="arthead"><small>${lNum(L, l)} · ${esc(T(L, pt, 'h'))}</small><h1>${esc(lT(L, l))}</h1>${L.code !== 'ar' ? `<p class="ar" lang="ar" dir="rtl">${esc(l.t)}</p>` : `<p class="en" lang="en" dir="ltr">${esc(l.tEn)}</p>`}</header>
  <div class="artbody">${blocks}</div>
  <p class="artnote">${esc(T(L, b, 'note'))}</p>
  ${see.length ? `<section class="card"><h2 class="relh">${L.ui.related}</h2><ol class="qlist" lang="${QL.code}" dir="${QL.dir}">${see.map(it => qRow(QL, pre, it)).join('')}</ol></section>` : ''}
  <div class="actions"><button type="button" class="btn" data-copy-link="${esc(abs(L.base + lUrl(b, l)))}">${L.ui.copy}</button>
  <a class="btn" href="${esc(site.instagramDm)}" target="_blank" rel="noopener" data-dm="${esc(L.ui.dmGeneral + bT(L, b) + ' · ' + lNum(L, l) + ': ')}">${IG_SVG} ${L.ui.suggest}</a></div>
  <nav class="pager">${prev ? `<a href="${link(pre, L.base + lUrl(b, prev))}">${L.dir === 'rtl' ? '→' : '←'} ${uW(L, l, 1, L.ui.prevL)}<small>${esc(lT(L, prev))}</small></a>` : '<span></span>'}${next ? `<a class="next" href="${link(pre, L.base + lUrl(b, next))}">${uW(L, l, 2, L.ui.nextL)} ${L.dir === 'rtl' ? '←' : '→'}<small>${esc(lT(L, next))}</small></a>` : '<span></span>'}</nav>
</article></div></div>`;
  write(`${L.base}${lUrl(b, l)}index.html`, layout(L, { pre, wide: true, rel: lUrl(b, l), title: `${lT(L, l)} · ${bT(L, b)}`, desc: `${lNum(L, l)}: ${lS(L, l)}`, og: 'og/default.png', body, active: 'kutub', type: 'article', alts: lessonLangs(l),
    ld: [ldArticle(L, L.base + lUrl(b, l), lT(L, l), lS(L, l), { isPartOf: { '@type': 'Book', name: b.title, alternateName: b.titleEn, author: { '@type': 'Person', name: b.author || T(L, b, 'author') }, url: abs(L.base + bUrl(b)) } }),
      crumbs(L, [[L.ui.home, L.base], [L.ui.books, L.base + 'kutub/'], [bT(L, b), L.base + bUrl(b)], [lT(L, l), L.base + lUrl(b, l)]])] }));
}

// ---------- فهرس البحث، الخريطة، 404 ----------
function searchIndex(L) {
  const ui = L.code === 'ar'
    ? { q: 'السؤال', t: 'العنوان', k: 'الجواب', qe: 'السؤال بالإنجليزية', ke: 'الجواب بالإنجليزية', nt: 'التنبيه', sh: 'الشرح', src: 'المصدر', x: 'النص', e: 'الترجمة' }
    : { q: 'Question', t: 'Title', k: 'Answer', qe: 'Question', ke: 'Answer', nt: 'Note', sh: 'Explanation', src: 'Source', x: 'Text', e: 'Summary' };
  const index = items.map(it => ({
    n: it.n, b: L.badge(it, posInSec(it)), sec: L.secName(secOf[it.sec]), q: L.q(it), u: L.base + mUrl(it.n),
    f: (L.code === 'ar'
      ? [[ui.q, it.q], [ui.t, it.t], [ui.k, plain(it.k)], [ui.qe, it.qe], [ui.ke, it.ke], [ui.nt, plain(it.nt)], [ui.sh, it.sh]]
      : [[ui.q, L.q(it)], [ui.k, plain(L.k(it))], [ui.q, it.q], [ui.nt, plain(L.nt(it))], [ui.sh, L.sh(it)]])
      .concat(sourcesOf(it).flatMap(s => [[ui.e, s.e], [ui.src, `${s.b} · ${s.a}`], [ui.x, plain(s.x)], [ui.x, plain(s.x2)]]))
      .filter(([, v]) => v)
  }));
  for (const a of articles) index.push({ n: a.slug, b: L.ui.article, sec: L.ui.articles, q: aT(L, a), u: L.base + 'maqala/' + a.slug + '/',
    f: [[L.ui.article, aT(L, a)], [L.ui.article, aS(L, a)], ...a.blocks.filter(b => b.p || b.h).map(b => [L.ui.article, L.code === 'ar' ? (b.p || b.h) : (b.pEn || b.hEn || b.p || b.h)])] });
  for (const b of books) for (const l of b.lessons) index.push({ n: l.n, b: lNum(L, l), sec: bT(L, b), q: lT(L, l), u: L.base + lUrl(b, l),
    f: [[L.ui.lesson, lT(L, l)], [L.ui.lesson, lS(L, l)], ...l.body.filter(x => x.ar).flatMap(x => [[L.ui.lesson, x.ar], [L.ui.lesson, x.en]])] });
  write(`${L.base}search.json`, JSON.stringify(index));
}
function extras() {
  const urls = ['', 'maqalat/', ...articles.map(a => `maqala/${a.slug}/`), ...(videos.length ? ['maqati/'] : []), ...videos.map(v => `maqta/${v.slug}/`), ...(books.length ? ['kutub/'] : []), ...books.flatMap(b => [bUrl(b), ...b.lessons.map(l => lUrl(b, l))]), ...site.sections.map(sUrl), ...items.map(i => mUrl(i.n))];
  const alt = u => [LANGS.ar, LANGS.en].map(L => `<xhtml:link rel="alternate" hreflang="${L.code}" href="${esc(abs(L.base + u))}"/>`).join('');
  write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${
    [LANGS.ar, LANGS.en].flatMap(L => urls.map(u => `<url><loc>${esc(abs(L.base + u))}</loc>${alt(u)}</url>`)).join('\n')}\n</urlset>\n`);
  write('sitemap-kutub.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${
    Object.keys(XL).flatMap(c => [...(artsOf(LANGS[c]).length ? ['maqalat/'] : []), ...artsOf(LANGS[c]).map(a => `maqala/${a.slug}/`)].map(u => `<url><loc>${esc(abs(c + '/' + u))}</loc></url>`)).concat(Object.keys(XL).flatMap(c => books.flatMap(b => [bUrl(b), ...b.lessons.filter(l => hasLang(LANGS[c], l)).map(l => lUrl(b, l))].filter((u, k) => k === 0 ? bookLangs(b).includes(c) : true).map(u => `<url><loc>${esc(abs(c + '/' + u))}</loc></url>`)))).join('\n')}\n</urlset>\n`);
  write('_redirects', '/v/:slug /maqta/:slug/ 301\n/en/v/:slug /en/maqta/:slug/ 301\n/maqala/salat-adilla/ /maqala/salat/ 301\n/en/maqala/salat-adilla/ /en/maqala/salat/ 301\n');
  write('robots.txt', `User-agent: *\nAllow: /\nSitemap: ${abs('sitemap.xml')}\nSitemap: ${abs('sitemap-kutub.xml')}\n`);
  const L = LANGS.ar;
  write('404.html', layout(L, { pre: '/', rel: '', title: `${L.ui.notFound} · ${L.title}`, desc: L.fullTitle, og: 'og/default.png',
    body: `<section class="pagehead"><h1>${L.ui.notFound}</h1><p class="tag"><a href="/">${L.ui.backHome}</a> · <a href="/en/">${LANGS.en.ui.backHome}</a></p></section>` }));
}

// ---------- التنفيذ ----------
fs.rmSync(OUT, { recursive: true, force: true });
fs.cpSync(path.join(ROOT, 'static'), OUT, { recursive: true });
for (const L of [LANGS.ar, LANGS.en]) {
  home(L);
  site.sections.forEach(s => section(L, s));
  items.forEach((it, i) => masala(L, it, i));
  items.forEach(it => postPage(L, it));
  articles.forEach(a => article(L, a));
  articles.forEach(a => articlePost(L, a));
  articlesIndex(L);
  videos.forEach(v => videoPage(L, v)); if (videos.length) videosIndex(L);
  if (books.length) { booksIndex(L); books.forEach(b => { bookPage(L, b); b.lessons.forEach((l, i) => lessonPage(L, b, l, i)); }); }
  searchIndex(L);
}
for (const c of Object.keys(XL)) { const L = LANGS[c];
  if (!books.some(b => bookLangs(b).includes(c))) continue;
  artsOf(L).forEach(a => article(L, a)); articlesIndex(L);
  booksIndex(L); books.forEach(b => { if (bookLangs(b).includes(c)) bookPage(L, b); b.lessons.forEach((l, i) => { if (hasLang(L, l)) lessonPage(L, b, l, i); }); });
}
extras();
console.log(`تم البناء: ${articles.length} مقالات، ${items.length} مسألة في ${site.sections.length} أقسام، بلغتين → dist/${PREVIEW ? ' (معاينة)' : ''}`);
