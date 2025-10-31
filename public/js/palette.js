(function (root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.Pallatte = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function clamp(v, lo, hi){ return Math.max(lo, Math.min(hi, v)); }
  function rgbToHex(rgb){
    if (!Array.isArray(rgb) || rgb.length < 3) return '#000000';
    const [r,g,b] = rgb.map(v => clamp(Math.round(v), 0, 255));
    return '#' + [r,g,b].map(v => v.toString(16).padStart(2,'0')).join('').toUpperCase();
  }
  function hexToRgb(hex){
    if (!hex) return [0,0,0];
    let s = hex.replace('#','').trim();
    if (s.length === 3) s = s.split('').map(c => c + c).join('');
    const n = parseInt(s, 16);
    return [(n>>16)&255, (n>>8)&255, n&255];
  }
  function srgbToLinear(c){ c/=255; return c<=0.04045? c/12.92 : Math.pow((c+0.055)/1.055, 2.4); }
  function relLuminance(rgb){
    const [r,g,b] = rgb.map(srgbToLinear);
    return 0.2126*r + 0.7152*g + 0.0722*b;
  }
  function contrastRatio(hex1, hex2){
    const L1 = relLuminance(hexToRgb(hex1));
    const L2 = relLuminance(hexToRgb(hex2));
    const lighter = Math.max(L1, L2);
    const darker = Math.min(L1, L2);
    return (lighter + 0.05) / (darker + 0.05);
  }
  function rgbToHsv(r,g,b){
    r/=255; g/=255; b/=255;
    const max = Math.max(r,g,b), min = Math.min(r,g,b);
    const d = max - min;
    let h = 0;
    if (d !== 0){
      switch(max){
        case r: h = ((g-b)/d) % 6; break;
        case g: h = (b-r)/d + 2; break;
        case b: h = (r-g)/d + 4; break;
      }
      h = Math.round((h*60 + 360) % 360);
    }
    const s = max === 0 ? 0 : d/max;
    const v = max;
    return { h, s, v };
  }
  function classifySwatchName(rgb){
    const { s, v } = rgbToHsv(rgb[0], rgb[1], rgb[2]);
    const isLight = v >= 0.8;
    const isDark = v <= 0.35;
    const isVibrant = s >= 0.55;
    if (isLight) return isVibrant ? 'LightVibrant' : 'LightMuted';
    if (isDark)  return isVibrant ? 'DarkVibrant' : 'DarkMuted';
    return isVibrant ? 'Vibrant' : 'Muted';
  }
  function pickPrimaryText(bgHex){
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
  function pickSecondaryText(bgHex, primaryColor){
    const darkCandidates = ['#111827','#1f2937','#374151','#334155','#475569','#4b5563','#64748b'];
    const lightCandidates = ['#f8fafc','#f1f5f9','#e2e8f0','#cbd5e1','#94a3b8'];
    const list = primaryColor === '#FFFFFF' ? lightCandidates : darkCandidates;
    for (const c of list){
      const r = contrastRatio(bgHex, c);
      if (r >= 4.5) return { color: c, ratio: r };
    }
    return { color: primaryColor, ratio: contrastRatio(bgHex, primaryColor) };
  }

  function fallbackPalette(img, opts){
    const maxDim = (opts && opts.maxDimension) || 200;
    const quality = Math.max(1, (opts && opts.quality) || 10);
    const k = Math.max(2, Math.min(((opts && opts.paletteSize) || 6), 20));
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const ratio = Math.max(img.naturalWidth || img.width || 1, img.naturalHeight || img.height || 1) / maxDim;
    const w = Math.max(1, Math.round((img.naturalWidth || img.width) / (ratio || 1)));
    const h = Math.max(1, Math.round((img.naturalHeight || img.height) / (ratio || 1)));
    canvas.width = w; canvas.height = h;
    ctx.drawImage(img, 0, 0, w, h);
    const data = ctx.getImageData(0, 0, w, h).data;
    const pixels = [];
    for (let i=0, idx=0; i < w*h; i += quality){
      idx = i*4;
      const r = data[idx], g = data[idx+1], b = data[idx+2], a = data[idx+3];
      if ((typeof a === 'undefined' || a >= 125) && !(r > 250 && g > 250 && b > 250)) pixels.push([r,g,b]);
    }
    if (pixels.length === 0) return { dominant: [0,0,0], palette: [] };
    const centers = [];
    const used = new Set();
    for (let i=0;i<k;i++){
      let pick;
      do { pick = Math.floor(Math.random()*pixels.length); } while(used.has(pick) && used.size < pixels.length);
      used.add(pick);
      centers.push(pixels[pick].slice(0));
    }
    const maxIter = 12;
    for (let iter=0; iter<maxIter; iter++){
      const sums = new Array(k).fill(0).map(()=>({r:0,g:0,b:0,c:0}));
      for (let p=0;p<pixels.length;p++){
        const [r,g,b]=pixels[p];
        let best=0, bd=Infinity;
        for (let c=0;c<k;c++){
          const cr=centers[c][0]-r, cg=centers[c][1]-g, cb=centers[c][2]-b;
          const d = cr*cr+cg*cg+cb*cb;
          if (d<bd){bd=d;best=c;}
        }
        const acc=sums[best]; acc.r+=r; acc.g+=g; acc.b+=b; acc.c++;
      }
      let moved=false;
      for (let c=0;c<k;c++){
        if (sums[c].c>0){
          const nr=Math.round(sums[c].r/sums[c].c), ng=Math.round(sums[c].g/sums[c].c), nb=Math.round(sums[c].b/sums[c].c);
          if (nr!==centers[c][0]||ng!==centers[c][1]||nb!==centers[c][2]){ centers[c]=[nr,ng,nb]; moved=true; }
        }
      }
      if (!moved) break;
    }
    const counts = new Array(k).fill(0);
    for (let p=0;p<pixels.length;p++){
      const [r,g,b]=pixels[p];
      let best=0, bd=Infinity;
      for (let c=0;c<k;c++){
        const cr=centers[c][0]-r, cg=centers[c][1]-g, cb=centers[c][2]-b;
        const d = cr*cr+cg*cg+cb*cb;
        if (d<bd){bd=d;best=c;}
      }
      counts[best]++;
    }
    const pairs = centers.map((rgb,i)=>({rgb, count:counts[i]})).filter(p=>p.count>0);
    pairs.sort((a,b)=>b.count-a.count);
    const palette = pairs.slice(0,k).map(p=>p.rgb);
    const dominant = (palette[0] || centers[0] || [0,0,0]).slice(0);
    return { dominant, palette, pairs };
  }

  async function extract(img, opts){
    return fallbackPalette(img, opts);
  }

  function analyzeImage(img, options){
    const opts = options || {};
    const paletteSize = clamp(opts.paletteSize || 6, 1, 12);
    const minContrast = opts.minContrast || 0; // set 7 to enforce AAA
    return Promise.resolve().then(() => extract(img, { paletteSize, quality: opts.quality }))
      .then(({ dominant, palette, pairs }) => {
        const domHex = rgbToHex(dominant);
        const dominantName = classifySwatchName(dominant);
        let title = (opts.titleTextColor) || pickPrimaryText(domHex).color;
        let body = (opts.bodyTextColor) || pickSecondaryText(domHex, title).color;
        let crTitle = contrastRatio(domHex, title);
        let crBody = contrastRatio(domHex, body);
        if (minContrast && (crTitle < minContrast || crBody < minContrast)){
          const black = '#000000', white = '#FFFFFF';
          const rBlack = contrastRatio(domHex, black);
          const rWhite = contrastRatio(domHex, white);
          const best = rBlack >= rWhite ? black : white;
          title = best; body = best;
          crTitle = contrastRatio(domHex, title);
          crBody = contrastRatio(domHex, body);
        }
        const names = ['Vibrant','Muted','DarkVibrant','DarkMuted','LightVibrant','LightMuted'];
        const paletteNamed = {};
        const cand = (pairs && pairs.length ? pairs : (palette||[]).map(rgb=>({rgb, count:1})));
        let maxPop = 1; for (const p of cand) if (p.count>maxPop) maxPop = p.count;
        function sv(rgb){ const o=rgbToHsv(rgb[0],rgb[1],rgb[2]); return o; }
        function scoreFor(target, rgb, pop){
          const {s,v} = sv(rgb);
          const wPop = 0.5, wS = 0.25, wV = 0.25;
          let sTarget = target.s, vTarget = target.v;
          let sScore = 1 - Math.abs(s - sTarget);
          let vScore = 1 - Math.abs(v - vTarget);
          if (target.sRange && (s < target.sRange[0] || s > target.sRange[1])) sScore -= 0.5;
          if (target.vRange && (v < target.vRange[0] || v > target.vRange[1])) vScore -= 0.5;
          const popScore = clamp(pop/maxPop, 0, 1);
          return wPop*popScore + wS*sScore + wV*vScore;
        }
        const targets = {
          Vibrant:      { s: 0.65, v: 0.55, sRange: [0.45, 1.0], vRange: [0.35, 0.75] },
          Muted:        { s: 0.30, v: 0.55, sRange: [0.0,  0.45], vRange: [0.35, 0.75] },
          DarkVibrant:  { s: 0.65, v: 0.28, sRange: [0.45, 1.0], vRange: [0.0,  0.40] },
          DarkMuted:    { s: 0.30, v: 0.28, sRange: [0.0,  0.45], vRange: [0.0,  0.40] },
          LightVibrant: { s: 0.60, v: 0.85, sRange: [0.45, 1.0], vRange: [0.75, 1.0] },
          LightMuted:   { s: 0.25, v: 0.85, sRange: [0.0,  0.45], vRange: [0.75, 1.0] },
        };
        const used = new Set();
        for (const name of names){
          let best=null, bestScore=-1, bestIdx=-1;
          for (let i=0;i<cand.length;i++){
            if (used.has(i)) continue;
            const sc = scoreFor(targets[name], cand[i].rgb, cand[i].count||1);
            if (sc>bestScore){ bestScore=sc; best=cand[i]; bestIdx=i; }
          }
          if (best){
            const hex = rgbToHex(best.rgb);
            let t = pickPrimaryText(hex).color;
            let b = pickSecondaryText(hex, t).color;
            let crt = contrastRatio(hex, t);
            let crb = contrastRatio(hex, b);
            if (minContrast && (crt < minContrast || crb < minContrast)){
              const black = '#000000', white = '#FFFFFF';
              const rBlack = contrastRatio(hex, black);
              const rWhite = contrastRatio(hex, white);
              const res = rBlack >= rWhite ? black : white;
              t = res; b = res; crt = contrastRatio(hex, t); crb = contrastRatio(hex, b);
            }
            paletteNamed[name] = { hex, rgb: best.rgb, titleTextColor: t, bodyTextColor: b, crTitle: crt, crBody: crb };
            used.add(bestIdx);
          }
        }
        for (const n of names){
          if (!paletteNamed[n]){
            const hex = domHex;
            let t = pickPrimaryText(hex).color;
            let b = pickSecondaryText(hex, t).color;
            let crt = contrastRatio(hex, t);
            let crb = contrastRatio(hex, b);
            if (minContrast && (crt < minContrast || crb < minContrast)){
              const black = '#000000', white = '#FFFFFF';
              const rBlack = contrastRatio(hex, black);
              const rWhite = contrastRatio(hex, white);
              const res = rBlack >= rWhite ? black : white;
              t = res; b = res; crt = contrastRatio(hex, t); crb = contrastRatio(hex, b);
            }
            paletteNamed[n] = { hex, rgb: dominant, titleTextColor: t, bodyTextColor: b, crTitle: crt, crBody: crb };
          }
        }
        return {
          dominant: {
            hex: domHex,
            rgb: dominant,
            titleTextColor: title,
            bodyTextColor: body,
            crTitle,
            crBody,
          },
          dominantName,
          palette: (palette || []).map(rgb => ({ hex: rgbToHex(rgb), rgb })),
          paletteNamed,
          utils: {
            rgbToHex, hexToRgb, contrastRatio,
          }
        };
      });
  }

  return { analyzeImage, utils: { rgbToHex, hexToRgb, contrastRatio } };
});
