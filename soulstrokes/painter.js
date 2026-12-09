// Soul Strokes painting engine. Runs entirely in the browser.
// (c) Soul Strokes / Health & Wellness Maps

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
function mulberry32(a) { return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function hex(h) { const n = parseInt(h.slice(1), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; }
const lerp = (a, b, t) => a + (b - a) * t;
const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

function buildLUT(stops) {
  const s = stops.map(([t, h]) => [t, hex(h)]);
  const lut = new Float32Array(256 * 3);
  for (let i = 0; i < 256; i++) {
    const t = i / 255; let j = 0;
    while (j < s.length - 2 && t > s[j + 1][0]) j++;
    const [t0, c0] = s[j], [t1, c1] = s[j + 1];
    const u = clamp((t - t0) / (t1 - t0 || 1), 0, 1);
    for (let k = 0; k < 3; k++) lut[i * 3 + k] = lerp(c0[k], c1[k], u);
  }
  return (t) => { const i = (clamp(t, 0, 1) * 255) | 0; return [lut[i * 3], lut[i * 3 + 1], lut[i * 3 + 2]]; };
}

// Fauvist skin ramp: cool violet/teal shadows -> magenta/red mids -> orange -> warm yellow highlights
const SKIN = buildLUT([[0, '#17123a'], [0.1, '#2c1f63'], [0.2, '#1f5d78'], [0.3, '#6b2a72'], [0.4, '#b8304f'], [0.5, '#d9482c'], [0.61, '#ea7a2e'], [0.73, '#f2a23e'], [0.86, '#f7cb6a'], [1, '#fde9bd']]);
const COOL_ACCENTS = { shadow: ['#1d6f7a', '#2d4fa0', '#5b2f92', '#1f8a72'], mid: ['#c2367a', '#2f9a7c', '#7a3fa8', '#3b78c2', '#e0583a'], light: ['#f4d76a', '#9fcf6a', '#f08a6a', '#f2b44c'] };
export const BACKGROUNDS = {
  bluegreen: { ramp: [[0, '#081f2a'], [0.3, '#0e3d45'], [0.55, '#15605e'], [0.8, '#227d72'], [1, '#3e9a86']], extra: ['#123a5c', '#1b5b6b', '#2a6e8a', '#0d4a4a'], accent: '#3b2a6e' },
  violet: { ramp: [[0, '#140b2c'], [0.3, '#2a1650'], [0.55, '#43237a'], [0.8, '#5e3592'], [1, '#8a5bb4']], extra: ['#311c66', '#4c2a86', '#24204f', '#6a3a8c'], accent: '#1d5f6f' },
  teal: { ramp: [[0, '#06303a'], [0.3, '#0b5560'], [0.55, '#11797f'], [0.8, '#1f9b98'], [1, '#55c2b4']], extra: ['#0e6670', '#138a8a', '#0a4656', '#2aa79c'], accent: '#c2367a' },
};

function rgb2hsl(r, g, b) { const mx = Math.max(r, g, b), mn = Math.min(r, g, b); let h = 0, s = 0; const l = (mx + mn) / 2; if (mx !== mn) { const d = mx - mn; s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn); if (mx === r) h = (g - b) / d + (g < b ? 6 : 0); else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4; h /= 6; } return [h, s, l]; }
function hue2rgb(p, q, t) { if (t < 0) t += 1; if (t > 1) t -= 1; if (t < 1 / 6) return p + (q - p) * 6 * t; if (t < 1 / 2) return q; if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6; return p; }
function hsl2rgb(h, s, l) { if (s === 0) return [l, l, l]; const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q; return [hue2rgb(p, q, h + 1 / 3), hue2rgb(p, q, h), hue2rgb(p, q, h - 1 / 3)]; }
function rotHue(c, deg, satMul = 1) { const [h, s, l] = rgb2hsl(c[0], c[1], c[2]); return hsl2rgb((h + deg / 360 + 1) % 1, clamp(s * satMul, 0, 1), l); }
const css = (c, a = 1) => 'rgba(' + ((clamp(c[0], 0, 1) * 255) | 0) + ',' + ((clamp(c[1], 0, 1) * 255) | 0) + ',' + ((clamp(c[2], 0, 1) * 255) | 0) + ',' + a + ')';

function blur(src, W, H, r) {
  r = Math.max(1, Math.round(r));
  const tmp = new Float32Array(W * H), out = new Float32Array(W * H), d = 2 * r + 1;
  for (let y = 0; y < H; y++) {
    const o = y * W; let acc = 0;
    for (let x = -r; x <= r; x++) acc += src[o + clamp(x, 0, W - 1)];
    for (let x = 0; x < W; x++) { tmp[o + x] = acc / d; acc += src[o + Math.min(x + r + 1, W - 1)] - src[o + Math.max(x - r, 0)]; }
  }
  for (let x = 0; x < W; x++) {
    let acc = 0;
    for (let y = -r; y <= r; y++) acc += tmp[clamp(y, 0, H - 1) * W + x];
    for (let y = 0; y < H; y++) { out[y * W + x] = acc / d; acc += tmp[Math.min(y + r + 1, H - 1) * W + x] - tmp[Math.max(y - r, 0) * W + x]; }
  }
  return out;
}
const blur2 = (a, W, H, r) => blur(blur(a, W, H, r), W, H, r);

function makeNoise(W, H, cell, rand) {
  const gw = Math.ceil(W / cell) + 2, gh = Math.ceil(H / cell) + 2, g = new Float32Array(gw * gh);
  for (let i = 0; i < g.length; i++) g[i] = rand();
  return (x, y) => { const fx = x / cell, fy = y / cell, ix = fx | 0, iy = fy | 0; let u = fx - ix, v = fy - iy; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const a = g[iy * gw + ix], b = g[iy * gw + ix + 1], c = g[(iy + 1) * gw + ix], d = g[(iy + 1) * gw + ix + 1]; return lerp(lerp(a, b, u), lerp(c, d, u), v); };
}

function percentile(arr, mask, thr, qs) {
  const vals = []; const step = Math.max(1, Math.floor(arr.length / 60000));
  for (let i = 0; i < arr.length; i += step) if (!mask || mask[i] > thr) vals.push(arr[i]);
  if (vals.length < 50) return qs.map((q) => q);
  vals.sort((a, b) => a - b);
  return qs.map((q) => vals[Math.min(vals.length - 1, Math.floor(q * vals.length))]);
}

// MediaPipe face-mesh indices
const FACE_OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];
const EYE_R = [33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246];
const EYE_L = [263, 249, 390, 373, 374, 380, 381, 382, 362, 398, 384, 385, 386, 387, 388, 466];
const LID_R = [33, 246, 161, 160, 159, 158, 157, 173, 133], LID_L = [263, 466, 388, 387, 386, 385, 384, 398, 362];
const LOW_R = [33, 7, 163, 144, 145, 153, 154, 155, 133], LOW_L = [263, 249, 390, 373, 374, 380, 381, 382, 362];
const BROW_R = [[70, 46], [63, 53], [105, 52], [66, 65], [107, 55]], BROW_L = [[300, 276], [293, 283], [334, 282], [296, 295], [336, 285]];
const LIP_LINE = [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308];
const MOUTH = [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146];
const LIP_UP_IN = [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308], LIP_LO_IN = [78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308];
const NOSE = [168, 6, 197, 195, 5, 4, 1, 19, 94, 2, 98, 97, 326, 327, 64, 294, 48, 278];

function polyMask(W, H, polys, blurR) {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  x.fillStyle = '#fff';
  for (const p of polys) { if (!p || p.length < 3) continue; x.beginPath(); x.moveTo(p[0][0], p[0][1]); for (const q of p) x.lineTo(q[0], q[1]); x.closePath(); x.fill(); }
  const d = x.getImageData(0, 0, W, H).data, m = new Float32Array(W * H);
  for (let i = 0; i < m.length; i++) m[i] = d[i * 4] / 255;
  return blurR ? blur2(m, W, H, blurR) : m;
}
function scalePoly(p, k) { let cx = 0, cy = 0; for (const q of p) { cx += q[0]; cy += q[1]; } cx /= p.length; cy /= p.length; return p.map((q) => [cx + (q[0] - cx) * k, cy + (q[1] - cy) * k]); }

const tick = () => new Promise((r) => setTimeout(r, 0));

export function computeCrop(srcW, srcH, lm, tight) {
  if (!tight || !lm) return { x: 0, y: 0, w: srcW, h: srcH };
  let minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
  for (const i of FACE_OVAL) { const x = lm[i].x * srcW, y = lm[i].y * srcH; minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
  const fh = maxY - minY, fw = maxX - minX, cx = (minX + maxX) / 2;
  let H = fh * 1.9, W = H * 0.8;
  if (W < fw * 1.7) { W = fw * 1.7; H = W / 0.8; }
  const k = Math.min(1, srcW / W, srcH / H); W *= k; H *= k;
  const x = clamp(cx - W / 2, 0, srcW - W), y = clamp(minY - fh * 0.34 * Math.min(1, k * 1.1), 0, srcH - H);
  return { x, y, w: W, h: H };
}

/**
 * src: canvas/image with the uploaded photo. analysis: {lm, mask:{w,h,data}} (optional).
 * opts: {seed, strength 0..1, strokeScale 0.6..1.6, background 'auto'|'bluegreen'|'violet'|'teal', tight, signature}
 */
export async function paintPortrait(src, analysis, opts, onProgress = () => {}) {
  const rand = mulberry32(opts.seed >>> 0);
  const strength = clamp(opts.strength ?? 0.8, 0, 1);
  const sW = src.width, sH = src.height;
  const lmRaw = analysis && analysis.lm;
  const crop = computeCrop(sW, sH, lmRaw, opts.tight !== false);
  const WORK = 900, OUT = opts.outSize || 1500;
  const sc = WORK / Math.max(crop.w, crop.h);
  const W = Math.round(crop.w * sc), H = Math.round(crop.h * sc), N = W * H;
  const os = OUT / Math.max(W, H); const OW = Math.round(W * os), OH = Math.round(H * os);

  const before = document.createElement('canvas'); before.width = OW; before.height = OH;
  before.getContext('2d').drawImage(src, crop.x, crop.y, crop.w, crop.h, 0, 0, OW, OH);
  const wc = document.createElement('canvas'); wc.width = W; wc.height = H;
  const wx = wc.getContext('2d', { willReadFrequently: true });
  wx.drawImage(src, crop.x, crop.y, crop.w, crop.h, 0, 0, W, H);
  const pix = wx.getImageData(0, 0, W, H).data;
  const R = new Float32Array(N), G = new Float32Array(N), B = new Float32Array(N), L = new Float32Array(N);
  for (let i = 0; i < N; i++) { R[i] = pix[i * 4] / 255; G[i] = pix[i * 4 + 1] / 255; B[i] = pix[i * 4 + 2] / 255; L[i] = 0.299 * R[i] + 0.587 * G[i] + 0.114 * B[i]; }
  onProgress(0.03, 'Studying the light');
  await tick();

  // landmarks in work coordinates
  const lm = lmRaw ? lmRaw.map((p) => [(p.x * sW - crop.x) * sc, (p.y * sH - crop.y) * sc]) : null;
  const P = (ids) => ids.map((i) => lm[i]);

  // person mask
  let person = new Float32Array(N);
  if (analysis && analysis.mask) {
    const m = analysis.mask;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const mx = clamp((((x / sc) + crop.x) / sW * m.w) | 0, 0, m.w - 1), my = clamp((((y / sc) + crop.y) / sH * m.h) | 0, 0, m.h - 1);
      person[y * W + x] = m.data[my * m.w + mx];
    }
    person = blur(person, W, H, 3);
  } else {
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const dx = (x - W / 2) / (W * 0.42), dy = (y - H * 0.55) / (H * 0.55); person[y * W + x] = clamp((1.15 - Math.sqrt(dx * dx + dy * dy)) * 3, 0, 1); }
  }

  if (!lmRaw) { let pm = 0; for (let i = 0; i < N; i += 13) pm += person[i]; pm /= Math.ceil(N / 13); if (pm < 0.08) person.fill(1); }
  // face + skin masks
  let face, detail, eyes, mouthIn, mouthOpen = false, faceW = W * 0.4, faceBox = null;
  if (lm) {
    const oval = P(FACE_OVAL);
    let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const q of oval) { a = Math.min(a, q[0]); b = Math.max(b, q[0]); c = Math.min(c, q[1]); d = Math.max(d, q[1]); }
    faceW = b - a; faceBox = [a, c, b, d];
    face = polyMask(W, H, [scalePoly(oval, 1.03)], Math.max(2, faceW * 0.02));
    eyes = polyMask(W, H, [scalePoly(P(EYE_R), 1.55), scalePoly(P(EYE_L), 1.55)], Math.max(1, faceW * 0.012));
    mouthOpen = Math.hypot(lm[13][0] - lm[14][0], lm[13][1] - lm[14][1]) > faceW * 0.025;
    mouthIn = mouthOpen ? polyMask(W, H, [[...P(LIP_UP_IN), ...P(LIP_LO_IN).reverse()]], 1) : new Float32Array(N);
    const browPoly = (pairs) => [...pairs.map((p) => lm[p[0]]), ...pairs.slice().reverse().map((p) => lm[p[1]])];
    detail = polyMask(W, H, [scalePoly(P(EYE_R), 2.1), scalePoly(P(EYE_L), 2.1), scalePoly(browPoly(BROW_R), 1.35), scalePoly(browPoly(BROW_L), 1.35), scalePoly(P(MOUTH), 1.3), scalePoly(P([98, 64, 48, 115, 220, 45, 4, 275, 440, 344, 278, 294, 327, 2]), 1.15)], Math.max(2, faceW * 0.02));
  } else {
    face = new Float32Array(N); eyes = new Float32Array(N); detail = new Float32Array(N); mouthIn = new Float32Array(N);
  }
  // skin likeness from chroma (YCbCr), referenced to face color if known
  let mcb = 0, mcr = 0, cnt = 0;
  const CB = new Float32Array(N), CR = new Float32Array(N);
  for (let i = 0; i < N; i++) { CB[i] = -0.1687 * R[i] - 0.3313 * G[i] + 0.5 * B[i]; CR[i] = 0.5 * R[i] - 0.4187 * G[i] - 0.0813 * B[i]; if (face[i] > 0.8 && detail[i] < 0.2) { mcb += CB[i]; mcr += CR[i]; cnt++; } }
  if (cnt > 100) { mcb /= cnt; mcr /= cnt; } else { mcb = -0.06; mcr = 0.08; }
  let skin = new Float32Array(N);
  for (let i = 0; i < N; i++) { const db = CB[i] - mcb, dr = CR[i] - mcr; const s = Math.exp(-(db * db + dr * dr) / (2 * 0.035 * 0.035)); skin[i] = Math.max(face[i], s * person[i] * (L[i] > 0.12 ? 1 : 0)); }
  skin = blur(skin, W, H, 2);
  if (!lm) { let sm = 0; for (let i = 0; i < N; i += 13) sm += skin[i]; if (sm / Math.ceil(N / 13) < 0.05) skin.fill(0.6); face = skin; }

  // orientation field (structure tensor)
  const Lb = blur(L, W, H, 1);
  const gxA = new Float32Array(N), gyA = new Float32Array(N), mag = new Float32Array(N);
  let Jxx = new Float32Array(N), Jxy = new Float32Array(N), Jyy = new Float32Array(N);
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = y * W + x;
    const gx = (Lb[i - W + 1] + 2 * Lb[i + 1] + Lb[i + W + 1]) - (Lb[i - W - 1] + 2 * Lb[i - 1] + Lb[i + W - 1]);
    const gy = (Lb[i + W - 1] + 2 * Lb[i + W] + Lb[i + W + 1]) - (Lb[i - W - 1] + 2 * Lb[i - W] + Lb[i - W + 1]);
    gxA[i] = gx; gyA[i] = gy; mag[i] = Math.sqrt(gx * gx + gy * gy); Jxx[i] = gx * gx; Jxy[i] = gx * gy; Jyy[i] = gy * gy;
  }
  const tr = Math.max(4, Math.round(W / 110));
  Jxx = blur2(Jxx, W, H, tr); Jxy = blur2(Jxy, W, H, tr); Jyy = blur2(Jyy, W, H, tr);
  const TC = new Float32Array(N), TS = new Float32Array(N), COH = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const a = Jxx[i], b = Jxy[i], c = Jyy[i];
    const th = 0.5 * Math.atan2(2 * b, a - c) + Math.PI / 2; // tangent
    TC[i] = Math.cos(th); TS[i] = Math.sin(th);
    COH[i] = Math.sqrt((a - c) * (a - c) + 4 * b * b) / (a + c + 1e-6);
  }
  Jxx = Jxy = Jyy = null;
  const magB = blur(mag, W, H, Math.max(3, Math.round(W / 150)));
  const [m98] = percentile(magB, person, 0.5, [0.97]);
  const det = new Float32Array(N); for (let i = 0; i < N; i++) det[i] = clamp(magB[i] / (m98 || 1), 0, 1);
  const [magTop] = percentile(mag, person, 0.5, [0.975]);
  onProgress(0.1, 'Mixing the palette');
  await tick();

  // luminance normalisation
  const [sLo, sHi] = percentile(L, skin, 0.6, [0.03, 0.985]);
  const [aLo, aHi] = percentile(L, null, 0, [0.02, 0.98]);
  const tS = (l) => clamp((l - sLo) / (sHi - sLo || 1), 0, 1);
  const tA = (l) => clamp((l - aLo) / (aHi - aLo || 1), 0, 1);

  // background choice
  let bgKey = opts.background || 'auto';
  if (bgKey === 'auto') {
    let br = 0, bb = 0, bgc = 0, bn = 0;
    for (let i = 0; i < N; i += 7) if (person[i] < 0.3) { br += R[i]; bgc += G[i]; bb += B[i]; bn++; }
    if (bn > 20) { const [h, s] = rgb2hsl(br / bn, bgc / bn, bb / bn); const hd = h * 360; bgKey = s < 0.12 ? (['bluegreen', 'violet', 'teal'][(opts.seed >>> 3) % 3]) : (hd > 250 && hd < 340) ? 'violet' : (hd > 160 && hd <= 250) ? 'bluegreen' : (hd > 60 && hd <= 160) ? 'teal' : 'bluegreen'; }
    else bgKey = 'bluegreen';
  }
  const BG = BACKGROUNDS[bgKey];
  const BGL = buildLUT(BG.ramp);
  const BGX = BG.extra.map(hex), BGA = hex(BG.accent);
  const DARK = buildLUT([[0, '#0b0a1c'], [0.25, BG.ramp[1][1]], [0.5, '#3a2448'], [0.7, BG.ramp[3][1]], [0.88, '#c9763e'], [1, '#f0c27a']]);

  const noiseA = makeNoise(W, H, Math.max(20, faceW / 4.5), rand), noiseB = makeNoise(W, H, Math.max(26, faceW / 3), rand), noiseC = makeNoise(W, H, Math.max(60, W / 5), rand);

  // output canvas
  const out = document.createElement('canvas'); out.width = OW; out.height = OH;
  const ctx = out.getContext('2d');
  ctx.setTransform(os, 0, 0, os, 0, 0);
  // warm toned ground
  ctx.fillStyle = '#8a3b22'; ctx.fillRect(0, 0, W, H);

  const boost = (c, sat, con) => { const l = 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]; return [0, 1, 2].map((k) => clamp(((c[k] - l) * sat + l - 0.5) * con + 0.5, 0, 1)); };

  let blurred = null, blurredR = -1;
  const ensureBlur = (r) => { r = Math.max(1, Math.round(r)); if (r !== blurredR) { blurred = [blur(R, W, H, r), blur(G, W, H, r), blur(B, W, H, r), blur(L, W, H, r)]; blurredR = r; } };
  const at = (arr, x, y) => arr[clamp(y | 0, 0, H - 1) * W + clamp(x | 0, 0, W - 1)];

  function strokeColor(x, y, region, eyeMode) {
    const i = clamp(y | 0, 0, H - 1) * W + clamp(x | 0, 0, W - 1);
    const o = [blurred[0][i], blurred[1][i], blurred[2][i]], l = blurred[3][i];
    if (mouthIn[i] > 0.5 && region !== 'bg') { const c = boost(o, 1.1, 1.08); return mix3(c, [c[0] * 1.02, c[1] * 0.97, c[2] * 0.9], 0.5); }
    if (eyeMode) { const c = boost(o, 1.25, 1.12); const t = tS(l); return mix3(c, SKIN(t), 0.22 * strength); }
    if (region === 'bg') {
      let t = 0.18 + 0.64 * tA(l) + (noiseC(x, y) - 0.5) * 0.35 + (rand() - 0.5) * 0.18;
      let c = BGL(t);
      const rr = rand();
      if (rr < 0.22) c = mix3(c, BGX[(rand() * BGX.length) | 0], 0.7);
      else if (rr < 0.27) c = mix3(c, BGA, 0.55);
      return mix3(boost(o, 1.3, 1.1), c, 0.82 + 0.18 * strength);
    }
    if (region === 'skin') {
      let t = tS(l);
      t = Math.pow(t, 1.18) + (rand() - 0.5) * 0.07 + (noiseA(x, y) - 0.5) * 0.22;
      t = Math.round(clamp(t, 0, 1) * 11) / 11;
      let c = SKIN(t);
      c = rotHue(c, (noiseB(x, y) - 0.5) * 90 * strength + (rand() - 0.5) * 10, 1.05);
      if (rand() < 0.22 * strength * clamp((noiseC(x, y) - 0.35) * 2.2, 0, 1)) {
        const set = t < 0.38 ? COOL_ACCENTS.shadow : t < 0.72 ? COOL_ACCENTS.mid : COOL_ACCENTS.light;
        const a = hex(set[(rand() * set.length) | 0]);
        const al = 0.299 * a[0] + 0.587 * a[1] + 0.114 * a[2], cl = 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
        c = mix3(a, a.map((v) => v * (cl / (al || 1))), 0.5);
      }
      return mix3(boost(o, 1.5, 1.15), c, 0.25 + 0.75 * strength);
    }
    // hair / clothes / other
    let t = tA(l) + (rand() - 0.5) * 0.12 + (noiseA(x, y) - 0.5) * 0.12;
    let c = DARK(clamp(t, 0, 1));
    c = rotHue(c, (noiseB(x, y) - 0.5) * 40 * strength);
    return mix3(boost(o, 1.4, 1.15), c, 0.62 * strength);
  }

  function pickRegion(i) {
    const p = person[i], s = skin[i];
    if (rand() > p) return 'bg';
    return rand() < s ? 'skin' : 'other';
  }

  function tangentAt(x, y) { const i = clamp(y | 0, 0, H - 1) * W + clamp(x | 0, 0, W - 1); return [TC[i], TS[i], COH[i]]; }

  // stroke path that follows the orientation field and stops at colour changes
  function tracePath(x, y, len, step, l0, thresh, curve) {
    const pts = [[x, y]];
    let [c0x, c0y] = tangentAt(x, y);
    const jitA = (rand() - 0.5) * 0.5; // slight random rotation
    let dx = c0x * Math.cos(jitA) - c0y * Math.sin(jitA), dy = c0x * Math.sin(jitA) + c0y * Math.cos(jitA);
    for (const dir of [1, -1]) {
      let px = x, py = y, vx = dx * dir, vy = dy * dir, travelled = 0;
      const seg = [];
      while (travelled < len / 2) {
        let [tx, ty] = tangentAt(px, py);
        if (tx * vx + ty * vy < 0) { tx = -tx; ty = -ty; }
        vx = lerp(vx, tx, curve); vy = lerp(vy, ty, curve); const n = Math.hypot(vx, vy) || 1; vx /= n; vy /= n;
        const nx = px + vx * step, ny = py + vy * step;
        if (nx < -step || ny < -step || nx > W + step || ny > H + step) break;
        if (travelled > step && Math.abs(at(blurred[3], nx, ny) - l0) > thresh) break;
        px = nx; py = ny; travelled += step; seg.push([px, py]);
      }
      if (dir === 1) pts.push(...seg); else pts.unshift(...seg.reverse());
    }
    return pts;
  }

  function drawStroke(pts, w, c, alpha, bristles) {
    if (pts.length < 2) { const a = rand() * Math.PI; pts = [[pts[0][0] - Math.cos(a) * w * 0.5, pts[0][1] - Math.sin(a) * w * 0.5], [pts[0][0] + Math.cos(a) * w * 0.5, pts[0][1] + Math.sin(a) * w * 0.5]]; }
    const path = (off) => {
      ctx.beginPath();
      for (let k = 0; k < pts.length; k++) {
        const a = pts[Math.max(0, k - 1)], b = pts[Math.min(pts.length - 1, k + 1)];
        let nx = -(b[1] - a[1]), ny = b[0] - a[0]; const n = Math.hypot(nx, ny) || 1; nx /= n; ny /= n;
        const x = pts[k][0] + nx * off, y = pts[k][1] + ny * off;
        if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
    };
    ctx.lineCap = 'butt'; ctx.lineJoin = 'round';
    ctx.globalAlpha = alpha; ctx.strokeStyle = css(c); ctx.lineWidth = w; path(0); ctx.stroke();
    if (bristles) {
      const n = 2 + ((rand() * 3) | 0);
      for (let b = 0; b < n; b++) {
        const k = 1 + (rand() - 0.5) * 0.35;
        ctx.globalAlpha = 0.18 + rand() * 0.2; ctx.strokeStyle = css(c.map((v) => v * k)); ctx.lineWidth = w * (0.08 + rand() * 0.14);
        path((rand() - 0.5) * w * 0.85); ctx.stroke();
      }
      // paint ridge at one edge
      ctx.globalAlpha = 0.22; ctx.strokeStyle = css(c.map((v) => v * 0.72)); ctx.lineWidth = Math.max(0.6, w * 0.07); path(w * 0.47 * (rand() < 0.5 ? -1 : 1)); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  const k = clamp(opts.strokeScale ?? 1, 0.5, 1.8) * clamp(lm ? faceW / 450 : Math.max(W, H) / 1000, 0.35, 1.4);
  const layers = [
    { r: 46 * k, where: 'all', prob: () => 1, len: [2.4, 4.6], label: 'Blocking in the canvas' },
    { r: 28 * k, where: 'all', prob: (i) => (person[i] > 0.4 ? 1 : 0.5), len: [2.2, 4.2], label: 'Laying broad strokes' },
    { r: 17 * k, where: 'subject', prob: (i) => (person[i] > 0.3 ? 0.6 + det[i] * 0.5 : 0), len: [2, 3.6], label: 'Shaping the planes' },
    { r: 16 * k, where: 'bleed', prob: (i) => (person[i] > 0.12 && person[i] < 0.8 && face[i] < 0.25 ? 0.5 : 0), len: [2.5, 4.5], label: 'Letting the background bleed' },
    { r: 11 * k, where: 'face', prob: (i) => Math.max(face[i] * (0.5 + det[i] * 0.6), skin[i] * person[i] * det[i] * 0.5, person[i] * det[i] * det[i] * 0.35), len: [1.8, 3.2], label: 'Carving the face' },
    { r: 5.5 * k, where: 'detail', prob: (i) => Math.max(detail[i] * 0.9, face[i] * det[i] * det[i] * 0.15, mouthIn[i]), len: [1.6, 2.8], label: 'Eyes, nose and mouth' },
    { r: Math.max(1.4, 2.3 * k), where: 'eyes', prob: (i) => Math.max(eyes[i], mouthIn[i] * 0.7), len: [1.4, 2.4], eye: true, label: 'Bringing the eyes to life' },
  ];

  let done = 0; const totalLayers = layers.length;
  for (let li = 0; li < layers.length; li++) {
    const Ly = layers[li];
    const r = Ly.r; ensureBlur(Math.max(1, r * 0.45));
    const stepG = Math.max(1, r * 0.78);
    const cells = [];
    for (let y = stepG / 2; y < H; y += stepG) for (let x = stepG / 2; x < W; x += stepG) {
      const jx = x + (rand() - 0.5) * stepG, jy = y + (rand() - 0.5) * stepG;
      const i = clamp(jy | 0, 0, H - 1) * W + clamp(jx | 0, 0, W - 1);
      const p = Ly.prob(i); if (p <= 0 || rand() > p) continue;
      cells.push([jx, jy, i]);
    }
    for (let a = cells.length - 1; a > 0; a--) { const b = (rand() * (a + 1)) | 0; const t = cells[a]; cells[a] = cells[b]; cells[b] = t; }
    onProgress(0.12 + 0.78 * (done / totalLayers), Ly.label);
    let n = 0;
    for (const [x, y, i] of cells) {
      let region = Ly.where === 'bleed' ? 'bg' : (Ly.where === 'face' || Ly.where === 'detail' || Ly.eye) ? (skin[i] > 0.35 || face[i] > 0.5 ? 'skin' : pickRegion(i)) : pickRegion(i);
      if (Ly.where === 'subject' && region === 'bg') continue;
      const c = strokeColor(x, y, region, Ly.eye);
      const w = r * (region === 'bg' ? 1.0 + rand() * 0.7 : Ly.eye ? 0.9 + rand() * 0.4 : 1.05 + rand() * 0.6);
      const len = r * lerp(Ly.len[0], Ly.len[1], rand()) * (region === 'bg' ? 1.25 : 1);
      let pts;
      if (region === 'bg') {
        const base = (noiseC(x, y) - 0.5) * 2.2 + (rand() < 0.35 ? Math.PI / 2 : 0) + (rand() - 0.5) * 0.7 - 0.9;
        const hx = Math.cos(base) * len / 2, hy = Math.sin(base) * len / 2;
        pts = [[x - hx, y - hy], [x - hx * 0.33 + (rand() - 0.5) * r * 0.3, y - hy * 0.33], [x + hx * 0.33, y + hy * 0.33 + (rand() - 0.5) * r * 0.3], [x + hx, y + hy]];
      } else {
        pts = tracePath(x, y, len, Math.max(1, r * 0.5), blurred[3][i], Ly.eye ? 0.08 : 0.1 + 0.06 * (1 - li / totalLayers), 0.55);
      }
      const alpha = Ly.where === 'bleed' ? 0.62 + rand() * 0.2 : Ly.eye ? 0.9 : 0.88 + rand() * 0.12;
      drawStroke(pts, w, c, alpha, r * os > 7);
      if (++n % 700 === 0) { onProgress(0.12 + 0.78 * ((done + n / cells.length) / totalLayers), Ly.label); await tick(); }
    }
    done++;
  }

  // dark accents
  onProgress(0.9, 'Dark accents');
  await tick();
  const ACC = [hex('#3c0f1c'), hex('#2a1410'), hex('#151838'), hex('#4a1226')];
  const accentLine = (pts, w, alpha, col, breakP = 0.25) => {
    if (!pts || pts.length < 2) return;
    let seg = [pts[0]];
    for (let k2 = 1; k2 < pts.length; k2++) {
      seg.push(pts[k2]);
      if ((rand() < breakP && seg.length > 1) || k2 === pts.length - 1) {
        drawStroke(seg.map((q) => [q[0] + (rand() - 0.5) * w * 0.3, q[1] + (rand() - 0.5) * w * 0.3]), w * (0.8 + rand() * 0.4), col || ACC[(rand() * ACC.length) | 0], alpha, w * os > 7);
        seg = [pts[k2]];
      }
    }
  };
  if (lm) {
    const eyeH = (ids) => Math.abs(lm[ids[12]][1] - lm[ids[4]][1]);
    for (const [lid, low, eye] of [[LID_R, LOW_R, EYE_R], [LID_L, LOW_L, EYE_L]]) {
      accentLine(P(lid), faceW * 0.013, 0.85, hex('#1a0d1c'), 0.12);
      accentLine(P(low), faceW * 0.007, 0.45, hex('#5a1a2a'), 0.3);
      const eh = Math.max(eyeH(eye), faceW * 0.03);
      accentLine(P(lid).map((q) => [q[0], q[1] - eh * 0.9]), faceW * 0.022, 0.38, hex('#4b1f5a'), 0.3);
    }
    for (const br of [BROW_R, BROW_L]) {
      const mid = br.map(([u, d]) => [(lm[u][0] + lm[d][0]) / 2, (lm[u][1] + lm[d][1]) / 2]);
      const th = br.reduce((s, [u, d]) => s + Math.hypot(lm[u][0] - lm[d][0], lm[u][1] - lm[d][1]), 0) / br.length;
      // use original brow colour darkened
      ensureBlur(2);
      const o = mid.map((q) => { const i = clamp(q[1] | 0, 0, H - 1) * W + clamp(q[0] | 0, 0, W - 1); return [blurred[0][i], blurred[1][i], blurred[2][i]]; });
      const oc = o.reduce((s, c) => [s[0] + c[0] / o.length, s[1] + c[1] / o.length, s[2] + c[2] / o.length], [0, 0, 0]);
      accentLine(mid, th * 0.7, 0.62, mix3(oc.map((v) => v * 0.55), hex('#3a1216'), 0.5), 0.45);
      accentLine(mid.map((q) => [q[0], q[1] - th * 0.15]), th * 0.35, 0.45, hex('#2a1410'), 0.5);
    }
    if (mouthOpen) { accentLine(P(LIP_UP_IN), faceW * 0.008, 0.55, hex('#5a1424'), 0.3); accentLine(P(LIP_LO_IN), faceW * 0.007, 0.4, hex('#5a1424'), 0.35); }
    else accentLine(P(LIP_LINE), faceW * 0.014, 0.9, hex('#3d0b19'), 0.15);
    for (const [a, b] of [[98, 64], [327, 294]]) accentLine([lm[a], [(lm[a][0] + lm[b][0]) / 2, (lm[a][1] + lm[b][1]) / 2 + faceW * 0.004]], faceW * 0.02, 0.75, hex('#36101a'), 0);
    // catchlights
    if (lm.length > 473) {
      ensureBlur(1);
      for (const ci of [468, 473]) {
        const [cx, cy] = lm[ci]; const ir = Math.max(2, faceW * 0.025);
        let bx = cx - ir * 0.35, by = cy - ir * 0.35, bl = 0;
        for (let yy = -ir; yy <= ir; yy++) for (let xx = -ir; xx <= ir; xx++) { if (xx * xx + yy * yy > ir * ir) continue; const v = at(L, cx + xx, cy + yy); if (v > bl) { bl = v; bx = cx + xx; by = cy + yy; } }
        ctx.globalAlpha = 0.9; ctx.fillStyle = '#fff4dc'; ctx.beginPath(); ctx.ellipse(bx, by, Math.max(1, faceW * 0.0065), Math.max(1, faceW * 0.0055), 0.4, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
      }
    }
  }
  // edge accents on strongest dark edges
  ensureBlur(1.5);
  let acc = 0; const maxAcc = 260 * Math.max(0.6, k);
  const accR = 5 * k;
  for (let t2 = 0; t2 < 9000 && acc < maxAcc; t2++) {
    const x = rand() * W, y = rand() * H, i = (y | 0) * W + (x | 0);
    if (person[i] < 0.6 || mag[i] < magTop || L[i] > 0.42) continue;
    if (lm && (eyes[i] > 0.3 || mouthIn[i] > 0.2)) continue;
    const pts = tracePath(x, y, accR * 2.4, accR * 0.5, blurred[3][i], 0.2, 0.6);
    drawStroke(pts, accR * (0.35 + rand() * 0.3), ACC[(rand() * ACC.length) | 0], 0.55 + rand() * 0.25, false);
    acc++;
  }

  // signature
  if (opts.signature !== false) {
    ctx.save();
    const fs = Math.round(W * 0.046);
    ctx.font = fs + "px 'Caveat Brush', 'Brush Script MT', cursive";
    ctx.textAlign = 'right'; ctx.textBaseline = 'alphabetic';
    ctx.translate(W - W * 0.04, H - H * 0.035); ctx.rotate(-0.06);
    ctx.globalAlpha = 0.92; ctx.fillStyle = bgKey === 'violet' ? '#f2b44c' : '#e8582e';
    ctx.fillText('Soul Strokes', 0, 0);
    ctx.restore();
  }

  // impasto relief + canvas weave
  onProgress(0.95, 'Varnishing');
  await tick();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const img = ctx.getImageData(0, 0, OW, OH), d = img.data;
  const lum = new Float32Array(OW * OH);
  for (let i = 0; i < lum.length; i++) lum[i] = (0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]);
  const wv = 1.9 * (OW / 1500 > 1 ? 1 : 1);
  const relief = 0.55;
  for (let y = 0; y < OH; y++) for (let x = 0; x < OW; x++) {
    const i = y * OW + x;
    const j = Math.max(0, y - 1) * OW + Math.max(0, x - 1), j2 = Math.max(0, y - 2) * OW + Math.max(0, x - 2);
    const rel = (lum[i] - lum[j]) * relief * 0.6 + (lum[i] - lum[j2]) * relief * 0.25;
    const weave = (Math.sin(x * wv) * Math.sin(y * wv * 0.97)) * 4.5 + ((Math.sin(x * 0.7 + y * 1.3) * 43758.5453) % 1) * 3;
    const v = rel + weave;
    d[i * 4] = clamp(d[i * 4] + v, 0, 255); d[i * 4 + 1] = clamp(d[i * 4 + 1] + v, 0, 255); d[i * 4 + 2] = clamp(d[i * 4 + 2] + v, 0, 255);
  }
  ctx.putImageData(img, 0, 0);
  onProgress(1, 'Done');
  return { canvas: out, before, background: bgKey, faceFound: !!lm };
}
