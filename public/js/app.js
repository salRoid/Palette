const dropzone = document.getElementById('dropzone');
const fileInput = document.getElementById('fileInput');
const previewImg = document.getElementById('previewImg');
const chooseAnother = document.getElementById('chooseAnother');
const results = document.getElementById('results');
const dominantBox = document.getElementById('dominantBox');
const dominantMeta = document.getElementById('dominantMeta');
const paletteGrid = document.getElementById('paletteGrid');
const errorBox = document.getElementById('error');
const textColorsBox = document.getElementById('textColors');
const modeToggle = document.getElementById('modeToggle');
let serverDominant = null;
let serverPalette = null;
let lastFile = null;
let appMode = 'server';
if (modeToggle) {
  // checkbox: unchecked=server, checked=browser
  appMode = modeToggle.checked ? 'browser' : 'server';
  modeToggle.addEventListener('change', () => {
    appMode = modeToggle.checked ? 'browser' : 'server';
    // If an image is already present, re-run analysis in the new mode
    if (lastFile && previewImg && !previewImg.classList.contains('hidden')) {
      analyze(lastFile);
    }
  });
}

function showError(msg) {
  errorBox.textContent = msg || 'Something went wrong.';
  errorBox.classList.remove('hidden');
}
function clearError() {
  errorBox.classList.add('hidden');
  errorBox.textContent = '';
}

function setLoading(loading) {
  if (loading) dropzone.classList.add('loading');
  else dropzone.classList.remove('loading');
}

function toHex(rgb) {
  if (!Array.isArray(rgb)) return '#000000';
  const [r,g,b] = rgb.map(v => Math.max(0, Math.min(255, Math.round(v))));
  return '#' + [r,g,b].map(v => v.toString(16).padStart(2,'0')).join('').toUpperCase();
}

function renderDominant(d) {
  if (!d) return;
  dominantBox.style.background = d.hex;
  dominantBox.style.color = d.titleTextColor || '#000';
  dominantMeta.innerHTML = '';
  dominantMeta.classList.add('hidden');
  const existingBtn = dominantBox.querySelector('.copy-btn');
  if (existingBtn) existingBtn.remove();
  const copyBtn = document.createElement('button');
  copyBtn.className = 'copy-btn';
  copyBtn.type = 'button';
  copyBtn.setAttribute('aria-label', 'Copy HEX');
  copyBtn.textContent = '⧉';
  copyBtn.dataset.hex = d.hex;
  dominantBox.appendChild(copyBtn);
}

function renderPalette(palette) {
  paletteGrid.innerHTML = '';
  const order = ['Vibrant','Muted','DarkVibrant','DarkMuted','LightVibrant','LightMuted'];
  const addCircle = (name, hex, rgb, titleHex, bodyHex) => {
    const c = document.createElement('div');
    c.className = 'circle';
    c.style.background = hex || '#e2e8f0';
    c.dataset.name = name || '-';
    if (hex) c.dataset.hex = hex;
    if (Array.isArray(rgb)) c.dataset.rgb = rgb.join(',');
    if (titleHex) c.dataset.titleHex = titleHex;
    if (bodyHex) c.dataset.bodyHex = bodyHex;
    paletteGrid.appendChild(c);
    return c;
  };
  if (serverDominant && serverDominant.hex) {
    const domName = (serverDominant.name && String(serverDominant.name).trim()) ? serverDominant.name : '-';
    const domCircle = addCircle(domName, serverDominant.hex, serverDominant.rgb, serverDominant.titleTextColor, serverDominant.bodyTextColor);
    domCircle.classList.add('selected');
    const divider = document.createElement('div');
    divider.className = 'divider';
    paletteGrid.appendChild(divider);
  }
  if (Array.isArray(palette)) {
    palette.forEach((p, i) => {
      const hex = p.hex || toHex(p.rgb);
      addCircle(`Color ${i+1}`, hex, p.rgb, p.titleTextColor, p.bodyTextColor);
    });
  } else {
    order.forEach(key => {
      const s = palette[key];
      if (!s) return;
      const hex = s.hex || toHex(s.rgb);
      addCircle(key, hex, s.rgb, s.titleTextColor, s.bodyTextColor);
    });
  }
}


// Drag & drop handlers
['dragenter','dragover'].forEach(evt => {
  dropzone.addEventListener(evt, e => {
    e.preventDefault(); e.stopPropagation();
    dropzone.classList.add('dragover');
  });
});
['dragleave','dragend','drop'].forEach(evt => {
  dropzone.addEventListener(evt, e => {
    e.preventDefault(); e.stopPropagation();
    dropzone.classList.remove('dragover');
  });
});
dropzone.addEventListener('drop', e => {
  const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
  if (file) analyze(file);
});

// Click to trigger file input (guard against internal controls)
dropzone.addEventListener('click', (e) => {
  if (e.target && (e.target.id === 'chooseAnother' || (e.target.closest && e.target.closest('#chooseAnother')))) return;
  fileInput.click();
});
dropzone.addEventListener('keypress', (e) => {
  if (e.target && (e.target.id === 'chooseAnother' || (e.target.closest && e.target.closest('#chooseAnother')))) return;
  if (e.key === 'Enter' || e.key === ' ') fileInput.click();
});
fileInput.addEventListener('change', e => {
  const file = e.target.files && e.target.files[0];
  if (file) analyze(file);
});

// ---- Enhancements: show selected image in the dropzone and allow choosing another ----
function applyDropzoneState(hasImage) {
  if (hasImage) {
    dropzone.classList.add('has-image');
    previewImg.classList.remove('hidden');
    chooseAnother.classList.remove('hidden');
    // hide prompt text
    dropzone.querySelector('.drop-content').classList.add('hidden');
  } else {
    dropzone.classList.remove('has-image');
    previewImg.classList.add('hidden');
    previewImg.removeAttribute('src');
    chooseAnother.classList.add('hidden');
    dropzone.querySelector('.drop-content').classList.remove('hidden');
    results.classList.add('hidden');
    clearError();
  }
}

chooseAnother.addEventListener('click', (e) => {
  e.preventDefault();
  e.stopPropagation();
  fileInput.value = '';
  applyDropzoneState(false);
  fileInput.click();
});
chooseAnother.addEventListener('keypress', (e) => {
  // prevent bubbling to dropzone key handler
  e.stopPropagation();
});

// Override analyze() preview handling to use in-zone image
async function analyze(file) {
  clearError();
  if (!file) return;
  lastFile = file;
  const imgURL = URL.createObjectURL(file);
  previewImg.src = imgURL;
  applyDropzoneState(true);

  setLoading(true);
  results.classList.add('hidden');

  try {
    if (appMode === 'browser' && typeof Pallatte !== 'undefined' && Pallatte.analyzeImage) {
      await new Promise((resolve) => {
        if (previewImg.complete) return resolve();
        previewImg.onload = () => resolve();
        previewImg.onerror = () => resolve();
      });
      const out = await Pallatte.analyzeImage(previewImg, { paletteSize: 6 });
      const data = {
        dominant: {
          name: out.dominantName || 'Dominant',
          hex: out.dominant.hex,
          rgb: out.dominant.rgb,
          titleTextColor: out.dominant.titleTextColor,
          bodyTextColor: out.dominant.bodyTextColor,
        },
        palette: out.paletteNamed || out.palette,
      };
      serverDominant = data.dominant;
      serverPalette = data.palette;
      renderDominant(data.dominant);
      renderPalette(data.palette);
      renderTextColors(
        data.dominant.hex,
        data.dominant.titleTextColor,
        data.dominant.bodyTextColor
      );
      renderSwatchBadges(data.dominant);
      results.classList.remove('hidden');
    } else {
      const form = new FormData();
      form.append('image', file, file.name || 'image');
      const res = await fetch('/analyze', { method: 'POST', body: form });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `Request failed (${res.status})`);
      }
      const data = await res.json();
      if (!data || !data.dominant) throw new Error('No palette returned');
      serverDominant = data.dominant;
      serverPalette = data.palette || {};
      renderDominant(data.dominant);
      renderPalette(data.palette || {});
      renderTextColors(
        data.dominant.hex,
        data.dominant.titleTextColor,
        data.dominant.bodyTextColor
      );
      renderSwatchBadges(data.dominant);
      results.classList.remove('hidden');
    }
  } catch (e) {
    showError(e.message);
  } finally {
    setLoading(false);
  }
}

// ---- WCAG text color computation ----
function hexToRgb(hex) {
  let s = hex.replace('#','');
  if (s.length === 3) s = s.split('').map(c => c + c).join('');
  const n = parseInt(s, 16);
  return [ (n>>16)&255, (n>>8)&255, n&255 ];
}
function srgbToLinear(c) {
  c /= 255;
  return c <= 0.04045 ? c/12.92 : Math.pow((c + 0.055)/1.055, 2.4);
}
function relLuminance(rgb) {
  const [r,g,b] = rgb.map(srgbToLinear);
  return 0.2126*r + 0.7152*g + 0.0722*b;
}
function contrastRatio(hex1, hex2) {
  const L1 = relLuminance(hexToRgb(hex1));
  const L2 = relLuminance(hexToRgb(hex2));
  const [lighter, darker] = L1 > L2 ? [L1, L2] : [L2, L1];
  return (lighter + 0.05) / (darker + 0.05);
}
function pickPrimaryText(bgHex) {
  const black = '#000000', white = '#FFFFFF';
  const rBlack = contrastRatio(bgHex, black);
  const rWhite = contrastRatio(bgHex, white);
  // Prefer AAA (>=7), then AA (>=4.5), else higher contrast
  const pref = (c, r) => ({ color: c, ratio: r });
  const options = [pref(black, rBlack), pref(white, rWhite)];
  const aaa = options.filter(o => o.ratio >= 7).sort((a,b)=>b.ratio-a.ratio);
  if (aaa.length) return aaa[0];
  const aa = options.filter(o => o.ratio >= 4.5).sort((a,b)=>b.ratio-a.ratio);
  if (aa.length) return aa[0];
  return rBlack >= rWhite ? pref(black, rBlack) : pref(white, rWhite);
}
function pickSecondaryText(bgHex, primaryColor) {
  const darkCandidates = ['#111827','#1f2937','#374151','#334155','#475569','#4b5563','#64748b'];
  const lightCandidates = ['#f8fafc','#f1f5f9','#e2e8f0','#cbd5e1','#94a3b8'];
  const list = primaryColor === '#FFFFFF' ? lightCandidates : darkCandidates;
  for (const c of list) {
    const r = contrastRatio(bgHex, c);
    if (r >= 4.5) return { color: c, ratio: r };
  }
  // fallback to primary
  return { color: primaryColor, ratio: contrastRatio(bgHex, primaryColor) };
}
function renderTextColors(bgHex, titleHex, bodyHex) {
  // Prefer server-provided colors from node-vibrant swatch utils
  let title = titleHex;
  // Fallbacks using WCAG if not provided
  if (!title) {
    const p = pickPrimaryText(bgHex);
    title = p.color;
  }
  // Prefer server-provided body text; fallback to computed secondary
  let secondary = bodyHex;
  if (!secondary) {
    const s = pickSecondaryText(bgHex, title);
    secondary = s.color;
  }
  let crTitle = contrastRatio(bgHex, title);
  let crSecondary = contrastRatio(bgHex, secondary);
  // Enforce AAA: if either below 7, switch both to best of black/white
  if (crTitle < 7 || crSecondary < 7) {
    const black = '#000000';
    const white = '#FFFFFF';
    const rBlack = contrastRatio(bgHex, black);
    const rWhite = contrastRatio(bgHex, white);
    const best = rBlack >= rWhite ? black : white;
    title = best;
    secondary = best;
    crTitle = contrastRatio(bgHex, title);
    crSecondary = contrastRatio(bgHex, secondary);
  }
  const passTitle = crTitle >= 3.0; // AA Large for 22px bold Title
  const passSecondary = crSecondary >= 4.5; // AA Normal for Secondary
  textColorsBox.innerHTML = '';
  textColorsBox.classList.add('hidden');
  // Apply to in-swatch previews
  const titleEl = document.getElementById('titlePreview');
  const secondaryEl = document.getElementById('secondaryPreview');
  if (typeof dominantBox !== 'undefined' && dominantBox && dominantBox.style) {
    dominantBox.style.color = title;
  }
  if (titleEl) {
    titleEl.style.color = title;
    titleEl.innerHTML = `Title Text <span class="tick-chip ${passTitle ? 'pass' : 'fail'}" data-wcag="CR ${crTitle.toFixed(2)} · ${title}">${passTitle ? '✓' : '✗'}</span>`;
  }
  if (secondaryEl) {
    secondaryEl.style.color = secondary;
    secondaryEl.innerHTML = `Secondary Text <span class="tick-chip ${passSecondary ? 'pass' : 'fail'}" data-wcag="CR ${crSecondary.toFixed(2)} · ${secondary}">${passSecondary ? '✓' : '✗'}</span>`;
  }
}

function applyDominant(hex, name, rgbStr, titleHex, bodyHex) {
  if (!hex) return;
  dominantBox.style.background = hex;
  if (titleHex) dominantBox.style.color = titleHex; else dominantBox.style.color = '';
  const btn = dominantBox.querySelector('.copy-btn');
  if (btn) btn.dataset.hex = hex;
  renderTextColors(hex, titleHex, bodyHex);
  renderSwatchBadges({ name: name || '-', hex, rgb: rgbStr ? rgbStr.split(',').map(v=>Number(v.trim())) : [] });
}

paletteGrid.addEventListener('click', (e) => {
  const circle = e.target && (e.target.classList && e.target.classList.contains('circle') ? e.target : (e.target.closest && e.target.closest('.circle')));
  if (!circle) return;
  const hex = circle.dataset.hex;
  const name = circle.dataset.name;
  const rgb = circle.dataset.rgb;
  const titleHex = circle.dataset.titleHex;
  const bodyHex = circle.dataset.bodyHex;
  applyDominant(hex, name, rgb, titleHex, bodyHex);
  const prev = paletteGrid.querySelector('.circle.selected');
  if (prev && prev !== circle) prev.classList.remove('selected');
  circle.classList.add('selected');
});

function doCopy(text){
  if (navigator.clipboard && window.isSecureContext) {
    return navigator.clipboard.writeText(text);
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.position = 'absolute';
  ta.style.left = '-9999px';
  document.body.appendChild(ta);
  ta.select();
  try { document.execCommand('copy'); } catch(e) {}
  document.body.removeChild(ta);
  return Promise.resolve();
}

document.addEventListener('click', (e) => {
  const btn = e.target && (e.target.classList && e.target.classList.contains('copy-btn') ? e.target : (e.target.closest && e.target.closest('.copy-btn')));
  if (!btn) return;
  const hex = btn.dataset && btn.dataset.hex;
  if (!hex) return;
  doCopy(hex).then(() => {
    const prev = btn.textContent;
    btn.classList.add('copied');
    btn.textContent = '✓';
    setTimeout(() => { btn.classList.remove('copied'); btn.textContent = prev; }, 900);
  });
});

function renderSwatchBadges(d) {
  const row = document.getElementById('swatchBadges');
  if (!row || !d) return;
  const rgb = Array.isArray(d.rgb) ? d.rgb.join(', ') : '';
  row.innerHTML = `
    <span class="pill"><span class="pill-label">Name:</span> <span class="pill-value">${d.name || '-'}</span></span>
    <span class="pill"><span class="pill-label">HEX:</span> <span class="pill-value">${d.hex || '-'}</span></span>
    <span class="pill"><span class="pill-label">RGB:</span> <span class="pill-value">${rgb}</span></span>
  `;
}
