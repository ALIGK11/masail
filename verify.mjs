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
  const fields = [['t', it.t], ['q', it.q], ['qe', it.qe], ['l1', it.l1], ['l2', it.l2], ['k', it.k], ['ke', it.ke], ['nt', it.nt]];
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
  for (const [name, val] of fields) {
    if (!val || name === 't' || name === 'k' || name === 'q' && it.qe) continue;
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
  for (const lang of ['', 'en/']) {
    const html = fs.readFileSync(path.join(ROOT, 'dist', lang, 'maqala', a.slug, 'index.html'), 'utf8');
    const text = unesc(html.replace(/<mark>/g, '[[').replace(/<\/mark>/g, ']]').replace(/<[^>]+>/g, ''));
    for (const b of a.blocks.filter(b => b.cite)) {
      const it = JSON.parse(fs.readFileSync(path.join(dir, b.cite + '.json'), 'utf8'));
      const s = typeof b.src === 'number' ? (it.src || [it.th, it.ou])[b.src] : it[b.src];
      checked++;
      if (!text.includes(s.x)) { bad++; console.error(`✗ مقالة ${lang}${a.slug} · ${b.cite}`); }
    }
  }
}
console.log(bad ? `فشل: ${bad} نص لم يطابق` : `✓ ${checked} نصًّا مطابقًا للملفات حرفًا بحرف`);
process.exit(bad ? 1 : 0);
