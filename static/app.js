{
const ROOT = window.SITE_ROOT || '';
const IDX = window.LINK_IDX || '';
const LANG = window.LANG || 'ar';
const EN = LANG === 'en';
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function toast(msg) {
  const t = document.createElement('div');
  t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = msg;
  document.body.appendChild(t); setTimeout(() => t.remove(), 2200);
}

/* ---------------- البحث ---------------- */
// تطبيع عربي: حذف التشكيل والتطويل وتوحيد الألف والياء والتاء المربوطة، مع خريطة للمواضع الأصلية
const DIAC = /[ؐ-ًؚ-ٰٟۖ-ۭـ]/;
const MAP = { 'أ': 'ا', 'إ': 'ا', 'آ': 'ا', 'ٱ': 'ا', 'ى': 'ي', 'ئ': 'ي', 'ؤ': 'و', 'ة': 'ه' };
function norm(s) {
  let out = '', pos = [];
  s = String(s || '');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (DIAC.test(c)) continue;
    out += (MAP[c] || c).toLowerCase(); pos.push(i);
  }
  return { out, pos };
}
const searchBox = $('#q'), results = $('#results');
if (searchBox && results) {
  let data = null, timer;
  const load = () => data || (data = fetch(ROOT + (EN ? 'en/' : '') + 'search.json').then(r => r.json()).then(list =>
    list.map(it => ({ ...it, nf: it.f.map(([l, v]) => ({ l, v, ...norm(v) })) }))));
  searchBox.addEventListener('focus', load, { once: true });
  const run = async () => {
    const raw = searchBox.value.trim();
    if (raw.length < 2) { results.innerHTML = ''; return; }
    const terms = norm(raw).out.split(/\s+/).filter(Boolean);
    const list = await load();
    const hits = [];
    for (const it of list) {
      const all = it.nf.map(f => f.out).join(' ');
      if (!terms.every(t => all.includes(t))) continue;
      // أول حقل فيه أول كلمة، ومقتطف حرفي من النص الأصلي حولها
      const f = it.nf.find(f => f.out.includes(terms[0]));
      const at = f.out.indexOf(terms[0]);
      const a = f.pos[at], b = f.pos[at + terms[0].length - 1] + 1;
      const s0 = Math.max(0, a - 50), s1 = Math.min(f.v.length, b + 60);
      const snip = (s0 > 0 ? '… ' : '') + esc(f.v.slice(s0, a)) + '<mark>' + esc(f.v.slice(a, b)) + '</mark>' + esc(f.v.slice(b, s1)) + (s1 < f.v.length ? ' …' : '');
      const score = it.q.includes(raw) ? 0 : f === it.nf[0] ? 1 : 2;
      hits.push({ it, f, snip, score });
    }
    hits.sort((x, y) => x.score - y.score);
    results.innerHTML = `<div class="res">${hits.length ? `<ol class="qlist">${hits.map(({ it, f, snip }) => `<li><a class="qrow" href="${ROOT + it.u + IDX}">
      <span class="num" lang="en">${esc(it.b)}</span>
      <span class="qt"><b>${esc(it.q)}</b><small>${esc(it.sec)}</small><span class="hit">${esc(f.l)}: ${snip}</span></span></a></li>`).join('')}</ol>`
      : `<p>${EN ? 'No results. Try another word.' : 'لا توجد نتائج. جرّب كلمة أخرى.'}</p>`}</div>`;
  };
  searchBox.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(run, 150); });
  if (location.hash === '#search') setTimeout(() => searchBox.focus(), 50);
}

/* ---------------- نسخ الرابط ---------------- */
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-copy-link]');
  if (!b) return;
  const url = b.getAttribute('data-copy-link');
  try { await navigator.clipboard.writeText(url); toast(EN ? 'Link copied' : 'نُسخ رابط المسألة'); }
  catch { toast(url); }
});
/* زر المراسلة: ينسخ رقم المسألة ثم يفتح رسائل إنستغرام */
document.addEventListener('click', e => {
  const a = e.target.closest('[data-dm]');
  if (!a) return;
  const msg = a.getAttribute('data-dm');
  try { navigator.clipboard.writeText(msg).then(() => toast(EN ? 'Message copied — paste it in the chat' : 'نسخنا لك بداية الرسالة، الصقها في المحادثة')); } catch {}
});

/* ---------------- صورة المشاركة ---------------- */
const shareBtn = $('[data-share-image]');
const shareData = $('#share-data');
if (shareBtn && shareData) {
  const d = JSON.parse(shareData.textContent);
  const C = { green: '#1B3B36', gold: '#C5A059', cream: '#F4EFEA', ink: '#2B2B2B', ans: '#eef3f0', goldInk: '#8a6a2c' };
  const SANS = 'system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif';

  const loadImg = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
  function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h); }
  function wrap(ctx, text, maxW) {
    const words = text.split(/\s+/), lines = [];
    let line = '';
    for (const w of words) {
      const t = line ? line + ' ' + w : w;
      if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t;
    }
    if (line) lines.push(line);
    return lines;
  }
  // يختار أكبر حجم خط يجعل النص يتسع في المساحة
  function fit(ctx, text, font, maxW, maxH, big, small, lh) {
    for (let s = big; s >= small; s -= 2) {
      ctx.font = font(s);
      const lines = wrap(ctx, text, maxW);
      if (lines.length * s * lh <= maxH) return { s, lines };
    }
    ctx.font = font(small);
    return { s: small, lines: wrap(ctx, text, maxW) };
  }
  function pattern(ctx, W, H, color, alpha) {
    ctx.save(); ctx.strokeStyle = color; ctx.globalAlpha = alpha; ctx.lineWidth = 2;
    const T = 220;
    for (let y = -T / 2; y < H + T; y += T) for (let x = -T / 2; x < W + T; x += T) {
      ctx.save(); ctx.translate(x + T / 2, y + T / 2);
      ctx.strokeRect(-55, -55, 110, 110); ctx.rotate(Math.PI / 4); ctx.strokeRect(-55, -55, 110, 110); ctx.rotate(-Math.PI / 4);
      ctx.beginPath(); ctx.arc(0, 0, 38, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
    }
    ctx.restore();
  }

  async function render() {
    await Promise.all([
      document.fonts.load('700 50px Amiri', 'مسألة'), document.fonts.load('400 50px Amiri', 'مسألة'),
      document.fonts.load('700 30px Cinzel', 'A'), document.fonts.load('700 50px "Cormorant Garamond"', 'A'),
      document.fonts.load('400 40px Inter', 'A'), document.fonts.load('600 40px Inter', 'A')
    ]).catch(() => {});
    const RTL = d.dir !== 'ltr';
    const FQ = RTL ? 'Amiri' : '"Cormorant Garamond",Georgia,serif', FK = RTL ? 'Amiri' : 'Inter,Arial,sans-serif';
    const T = RTL ? { sub: 'مسائل وأجوبة · في المذهب الإباضي', q: 'المسألة', k: 'الجواب', foot: 'النصوص كاملة بمصادرها في الموقع' }
                  : { sub: 'Questions & Answers · on the Ibadi School', q: 'THE QUESTION', k: 'THE ANSWER', foot: 'Full texts with their sources on the site' };
    const isArN = /[\u0600-\u06FF]/.test(d.n);
    const W = 1080, H = 1350, P = 64;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = C.cream; ctx.fillRect(0, 0, W, H);
    pattern(ctx, W, H, C.gold, 0.28);

    // الرأس: الشعار والاسم يسارًا، الرقم والعنوان يمينًا
    try { const logo = await loadImg(ROOT + 'logo.webp'); ctx.drawImage(logo, P, 52, 92, 83); } catch {}
    ctx.direction = 'ltr'; ctx.textAlign = 'left'; ctx.fillStyle = C.green;
    ctx.font = '700 30px Cinzel,serif'; ctx.fillText('AHL AL-ISTIQAMA', P + 108, 90);
    ctx.direction = RTL ? 'rtl' : 'ltr'; ctx.textAlign = 'left'; ctx.fillStyle = C.goldInk;
    ctx.font = RTL ? '400 28px Amiri' : '600 30px "Cormorant Garamond",serif'; ctx.fillText(T.sub, P + 108, 128);

    ctx.font = isArN ? '700 44px Amiri' : '800 54px ' + SANS; ctx.direction = isArN ? 'rtl' : 'ltr';
    const bw = ctx.measureText(d.n).width + 40;
    ctx.fillStyle = C.green; rr(ctx, W - P - bw, 56, bw, 76, 14); ctx.fill();
    ctx.fillStyle = C.cream; ctx.textAlign = 'center'; ctx.fillText(d.n, W - P - bw / 2, 114);
    ctx.direction = 'rtl'; ctx.textAlign = 'right'; ctx.fillStyle = C.green;
    if (d.t) { const tf = fit(ctx, d.t, s => `700 ${s}px Amiri`, 400, 60, 44, 26, 1.2);
      ctx.font = `700 ${tf.s}px Amiri`; ctx.fillText(tf.lines[0] + (tf.lines.length > 1 ? ' …' : ''), W - P - bw - 20, 108); }
    ctx.direction = RTL ? 'rtl' : 'ltr';

    // صندوق السؤال
    const boxX = P, boxW = W - 2 * P, inner = boxW - 80;
    let y = 176;
    const q = fit(ctx, d.q, s => `700 ${s}px ${FQ}`, inner, 330, RTL ? 62 : 66, 38, RTL ? 1.55 : 1.25);
    ctx.font = '500 26px ' + SANS;
    const qeLines = d.qe ? wrap(ctx, d.qe, inner) : [];
    const QL = RTL ? 1.55 : 1.25, KL = RTL ? 1.7 : 1.5;
    const qH = 80 + q.lines.length * q.s * QL + qeLines.length * 36 + 34;
    // قياس الجواب مسبقًا لتوسيط الصندوقين عموديًا
    const footTop = H - 150;
    const k = fit(ctx, d.k, s => `400 ${s}px ${FK}`, inner, footTop - (y + qH + 34) - 40 - 108, RTL ? 50 : 40, 26, KL);
    const kH = 108 + k.lines.length * k.s * KL;
    y += Math.max(0, Math.floor((footTop - 30 - (y + qH + 34 + kH)) / 2));
    ctx.fillStyle = C.green; rr(ctx, boxX, y, boxW, qH, 22); ctx.fill();
    ctx.strokeStyle = C.gold; ctx.lineWidth = 4; rr(ctx, boxX, y, boxW, qH, 22); ctx.stroke();
    ctx.fillStyle = C.gold; ctx.textAlign = 'center'; ctx.font = RTL ? '700 30px Amiri' : '600 24px Inter,sans-serif';
    ctx.fillText(T.q, W / 2, y + 52);
    ctx.fillStyle = C.cream; ctx.font = `700 ${q.s}px ${FQ}`;
    let ly = y + 70 + q.s * 1.1;
    for (const l of q.lines) { ctx.fillText(l, W / 2, ly); ly += q.s * QL; }
    if (qeLines.length) {
      ctx.direction = 'ltr'; ctx.font = '500 26px ' + SANS; ctx.fillStyle = '#dfe7e3';
      ly -= q.s * 0.45;
      for (const l of qeLines) { ctx.fillText(l, W / 2, ly); ly += 36; }
      ctx.direction = RTL ? 'rtl' : 'ltr';
    }
    y += qH + 34;

    // صندوق الجواب
    ctx.fillStyle = C.ans; rr(ctx, boxX, y, boxW, kH, 22); ctx.fill();
    ctx.strokeStyle = C.green; ctx.lineWidth = 4; rr(ctx, boxX, y, boxW, kH, 22); ctx.stroke();
    const AX = RTL ? W - P - 40 : P + 40;
    ctx.textAlign = RTL ? 'right' : 'left'; ctx.fillStyle = C.green; ctx.font = RTL ? '700 32px Amiri' : '600 24px Inter,sans-serif';
    ctx.fillText(T.k, AX, y + 54);
    ctx.fillStyle = C.ink; ctx.font = `400 ${k.s}px ${FK}`;
    ly = y + 90 + k.s * 1.1;
    for (const l of k.lines) { ctx.fillText(l, AX, ly); ly += k.s * KL; }

    // التذييل
    ctx.textAlign = 'center'; ctx.fillStyle = C.green; ctx.font = RTL ? '700 32px Amiri' : '700 34px "Cormorant Garamond",serif';
    ctx.fillText(T.foot, W / 2, H - 100);
    ctx.direction = 'ltr'; ctx.font = '600 28px ' + SANS; ctx.fillStyle = C.goldInk;
    ctx.fillText(d.url.replace(/^https?:\/\//, '').replace(/\/$/, '') + '   ·   @ibadi_en', W / 2, H - 52);
    return cv;
  }

  shareBtn.addEventListener('click', async () => {
    shareBtn.disabled = true; const old = shareBtn.textContent; shareBtn.textContent = EN ? 'Preparing…' : 'جارٍ التجهيز…';
    try {
      const cv = await render();
      const blob = await new Promise(r => cv.toBlob(r, 'image/png'));
      const url = URL.createObjectURL(blob);
      const name = `masala-${String(d.n).replace(/[^0-9A-Za-z]+/g,'') || 'intro'}.png`;
      let dlg = $('dialog.sharebox');
      if (!dlg) { dlg = document.createElement('dialog'); dlg.className = 'sharebox'; document.body.appendChild(dlg); }
      const S = EN ? { alt: 'Share image', tip: 'On your phone: press and hold the image to save it.', dl: 'Download image', sh: 'Share', cl: 'Close' }
                   : { alt: 'صورة المشاركة', tip: 'على الجوال: اضغط مطوّلًا على الصورة لحفظها.', dl: 'تنزيل الصورة', sh: 'مشاركة', cl: 'إغلاق' };
      dlg.innerHTML = `<img alt="${S.alt} ${esc(d.n)}" src="${url}">
        <p>${S.tip}</p>
        <div class="actions"><a class="btn gold" href="${url}" download="${name}">${S.dl}</a>
        <button type="button" class="btn" data-native-share>${S.sh}</button>
        <button type="button" class="btn" data-close>${S.cl}</button></div>`;
      const file = new File([blob], name, { type: 'image/png' });
      const ns = $('[data-native-share]', dlg);
      if (!(navigator.canShare && navigator.canShare({ files: [file] }))) ns.remove();
      else ns.onclick = () => navigator.share({ files: [file], title: d.q, text: d.q + '\n' + d.url }).catch(() => {});
      $('[data-close]', dlg).onclick = () => dlg.close();
      dlg.showModal ? dlg.showModal() : dlg.setAttribute('open', '');
    } catch (err) { toast('تعذّر إنشاء الصورة'); console.error(err); }
    shareBtn.disabled = false; shareBtn.textContent = old;
  });
}
}
