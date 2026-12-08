// يتحقق أن كل نص في ملفات المسائل ظهر في صفحة المسألة بحروفه دون أي تغيير.
// الاستعمال: node build.mjs && node verify.mjs
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.dirname(new URL(import.meta.url).pathname);
const dir = path.join(ROOT, 'content/masail');
const unesc = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
let bad = 0, checked = 0;

for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.json') && !f.startsWith('_'))) {
  const it = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
  const html = fs.readFileSync(path.join(ROOT, 'dist/masala', it.n, 'index.html'), 'utf8');
  // نعيد الصفحة إلى نص: التظليل <mark> يرجع إلى [[ ]] كما في الملف
  const text = unesc(html.replace(/<mark>/g, '[[').replace(/<\/mark>/g, ']]').replace(/<[^>]+>/g, ''));
  const fields = [['t', it.t], ['q', it.q], ['qe', it.qe], ['l1', it.l1], ['l2', it.l2], ['k', it.k], ['ke', it.ke], ['nt', it.nt], ['sh', it.sh]];
  for (const s of ['th', 'ou']) for (const k of ['b', 'a', 'p', 'x', 'x2', 'e']) fields.push([`${s}.${k}`, it[s]?.[k]]);
  (it.src || []).forEach((s, i) => { for (const k of ['b', 'a', 'p', 'x', 'x2', 'e', 'l']) fields.push([`src${i + 1}.${k}`, s[k]]); });
  for (const [name, val] of fields) {
    if (!val) continue;
    checked++;
    if (!text.includes(val)) { bad++; console.error(`✗ ${it.n} · ${name}`); }
  }
  // الصفحة الإنجليزية: كل النصوص العربية المنقولة والملخصات الإنجليزية
  const htmlEn = fs.readFileSync(path.join(ROOT, 'dist/en/masala', it.n, 'index.html'), 'utf8');
  const textEn = unesc(htmlEn.replace(/<mark>/g, '[[').replace(/<\/mark>/g, ']]').replace(/<[^>]+>/g, ''));
  if (it.she) { checked++; if (!textEn.includes(it.she)) { bad++; console.error(`✗ en ${it.n} · she`); } }
  for (const [name, val] of fields) {
    if (!val || name === 'sh' || name === 't' || name === 'k' || name === 'q' && it.qe) continue;
    if (name === 'ke' || name === 'qe' || /\.(b|a|p|x|x2|e|l)$/.test(name)) {
      checked++;
      if (!textEn.includes(val)) { bad++; console.error(`✗ en ${it.n} · ${name}`); }
    }
  }
}
// المقالات: كل نص مقتبس يظهر بحروفه
const adir = path.join(ROOT, 'content/maqalat');
for (const f of (fs.existsSync(adir) ? fs.readdirSync(adir) : []).filter(f => f.endsWith('.json') && !f.startsWith('_'))) {
  const a = JSON.parse(fs.readFileSync(path.join(adir, f), 'utf8'));
  for (const lang of ['', 'en/', 'ur/', 'fr/', 'sw/']) {
    const fp = path.join(ROOT, 'dist', lang, 'maqala', a.slug, 'index.html');
    if (!fs.existsSync(fp)) { if (lang === '' || lang === 'en/') { bad++; console.error(`✗ مقالة ${lang}${a.slug} غير موجودة`); } continue; }
    const html = fs.readFileSync(fp, 'utf8');
    const text = unesc(html.replace(/<mark>/g, '[[').replace(/<\/mark>/g, ']]').replace(/<[^>]+>/g, ''));
    for (const b of a.blocks.filter(b => b.quote && !(b.ext && lang !== '' && lang !== 'en/'))) { checked++; if (!text.includes(b.quote.x)) { bad++; console.error(`✗ مقالة ${lang}${a.slug} · نص مقتبس`); } }
    for (const b of a.blocks.filter(b => b.cite)) {
      const it = JSON.parse(fs.readFileSync(path.join(dir, b.cite + '.json'), 'utf8'));
      const s = typeof b.src === 'number' ? (it.src || [it.th, it.ou])[b.src] : it[b.src];
      checked++;
      if (!text.includes(s.x)) { bad++; console.error(`✗ مقالة ${lang}${a.slug} · ${b.cite}`); }
    }
  }
}
// مصادر المقاطع: كل نص مقتبس يظهر بحروفه في الصفحتين
{
  const vdir = path.join(ROOT, 'content/maqati');
  for (const f of (fs.existsSync(vdir) ? fs.readdirSync(vdir) : []).filter(f => f.endsWith('.json') && !f.startsWith('_'))) {
    const v = JSON.parse(fs.readFileSync(path.join(vdir, f), 'utf8'));
    for (const lang of ['', 'en/']) {
      const fp = path.join(ROOT, 'dist', lang, 'maqta', v.slug, 'index.html');
      if (!fs.existsSync(fp)) { bad++; console.error(`✗ مقطع ${lang}${v.slug} غير موجود`); continue; }
      const text = unesc(fs.readFileSync(fp, 'utf8').replace(/<[^>]+>/g, ''));
      for (const b of v.blocks.filter(b => b.quote)) { checked++; if (!text.includes(b.quote.x)) { bad++; console.error(`✗ مقطع ${lang}${v.slug} · نص مقتبس`); } }
    }
  }
}
// العبارات بين «» في الأجوبة المعلَّمة kq وفي فقرات المقالات يجب أن تكون منقولة بحروفها من نصوص المصادر
{
  const strip = t => String(t || '').replace(/\[\[|\]\]/g, '');
  const all = fs.readdirSync(dir).filter(f => f.endsWith('.json') && !f.startsWith('_')).map(f => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')));
  const srcs = it => (it.src || [it.th, it.ou]).filter(Boolean);
  const artsAll = (fs.existsSync(adir) ? fs.readdirSync(adir) : []).filter(f => f.endsWith('.json') && !f.startsWith('_')).map(f => JSON.parse(fs.readFileSync(path.join(adir, f), 'utf8')));
  const aq = artsAll.flatMap(a => a.blocks.filter(b => b.quote).map(b => b.quote));
  const pool = all.flatMap(it => srcs(it).map(s => strip(s.x) + ' ' + strip(s.x2))).concat(aq.map(q => q.x)).join(' ');
  const titles = new Set(all.flatMap(it => srcs(it).map(s => s.b)).concat(aq.map(q => q.b)).concat(['مسند الربيع', 'الطبقات', 'الضياء', 'الموسوعة الميسرة', 'شرح صحيح مسلم']));
  const frags = t => [...String(t).matchAll(/«([^«»]+)»/g)].map(m => m[1].trim()).filter(f => !titles.has(f) && ![...titles].some(b => b.includes(f)));
  for (const it of all.filter(i => i.kq)) {
    const own = srcs(it).map(s => strip(s.x) + ' ' + strip(s.x2)).join(' ');
    for (const f of frags(it.k)) { checked++; if (!own.includes(f)) { bad++; console.error(`✗ جواب ${it.n}: «${f}» ليس في نص المصدر`); } }
  }
  for (const f of (fs.existsSync(adir) ? fs.readdirSync(adir) : []).filter(f => f.endsWith('.json') && !f.startsWith('_'))) {
    const a = JSON.parse(fs.readFileSync(path.join(adir, f), 'utf8'));
    for (const b of a.blocks.filter(b => b.p)) for (const fr of frags(b.p)) { checked++; if (!pool.includes(fr)) { bad++; console.error(`✗ مقالة ${a.slug}: «${fr}» ليس في نصوص المصادر`); } }
  }
}
// الكتب: كل فقرة عربية وترجمتها تظهر في صفحتي الدرس
{
  const kdir = path.join(ROOT, 'content/kutub');
  for (const bf of (fs.existsSync(kdir) ? fs.readdirSync(kdir) : []).filter(f => f.endsWith('.json'))) {
    const b = JSON.parse(fs.readFileSync(path.join(kdir, bf), 'utf8'));
    for (const lf of fs.readdirSync(path.join(kdir, b.slug)).filter(f => f.endsWith('.json'))) {
      const l = JSON.parse(fs.readFileSync(path.join(kdir, b.slug, lf), 'utf8'));
      for (const [lang, tk, hk] of [['', 'en', 'h'], ['en/', 'en', 'hEn'], ['ur/', 'ur', 'hUr'], ['fr/', 'fr', 'hFr'], ['sw/', 'sw', 'hSw']]) {
        const f = path.join(ROOT, 'dist', lang, 'kitab', b.slug, l.n, 'index.html');
        if (!fs.existsSync(f)) { if (lang.length < 4 && lang !== 'ur/' && lang !== 'fr/' && lang !== 'sw/') { bad++; console.error(`✗ صفحة ناقصة ${lang}${l.n}`); } continue; }
        const text = unesc(fs.readFileSync(f, 'utf8').replace(/<[^>]+>/g, ''));
        for (const x of l.body) for (const v of [x.ar, x[tk], x[hk]].filter(Boolean)) { checked++; if (!text.includes(v)) { bad++; console.error(`✗ درس ${lang}${b.slug}/${l.n}`); } }
      }
    }
  }
}
console.log(bad ? `فشل: ${bad} نص لم يطابق` : `✓ ${checked} نصًّا مطابقًا للملفات حرفًا بحرف`);
process.exit(bad ? 1 : 0);
