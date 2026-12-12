// يصغّر الخط حتى يتسع النص في الشريحة
function fitAll() {
  document.querySelectorAll('.slide .fit').forEach(el => {
    el.style.fontSize = '';
    const kids = [el, ...el.querySelectorAll('p,div,h1')];
    let k = 1;
    while ((el.scrollHeight - el.clientHeight > 4) && k > 0.45) {
      k -= 0.04;
      kids.forEach(n => { n.style.fontSize = ''; const f = parseFloat(getComputedStyle(n).fontSize); n.style.fontSize = (f * k) + 'px'; });
    }
  });
}
(document.fonts ? document.fonts.ready : Promise.resolve()).then(fitAll);
window.addEventListener('resize', () => { clearTimeout(window.__ft); window.__ft = setTimeout(fitAll, 150); });

const btn = document.getElementById('pdl');
btn && btn.addEventListener('click', async () => {
  if (!window.htmlToImage) return;
  const label = btn.textContent; btn.disabled = true; btn.textContent = btn.dataset.making;
  try {
    const slides = [...document.querySelectorAll('.slide')], name = document.querySelector('.pdeck').dataset.name, files = [];
    for (let i = 0; i < slides.length; i++) {
      const s = slides[i], ratio = 1080 / s.offsetWidth;
      const blob = await htmlToImage.toBlob(s, { pixelRatio: ratio, cacheBust: true });
      files.push(new File([blob], `${name}-${i + 1}.png`, { type: 'image/png' }));
    }
    if (navigator.canShare && navigator.canShare({ files })) { await navigator.share({ files }); }
    else for (const f of files) { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; document.body.appendChild(a); a.click(); a.remove(); await new Promise(r => setTimeout(r, 300)); }
  } catch (e) { console.error(e); }
  btn.disabled = false; btn.textContent = label;
});
