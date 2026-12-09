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


// ---- Round 2 palettes: chalky, mixed colours like oil paint mixed with white ----
const SK = {
  // each family is ordered warm -> cool so smooth noise walks through related hues
  hl: ['#f3e2b0', '#ead38f', '#f2dcc2', '#f0c9a8', '#eab8a6', '#dcc8dc', '#d8d8c0', '#cfe0d0'],
  ml: ['#e2a052', '#dea170', '#d9b07a', '#cba255', '#d6937f', '#c98a9c', '#b9a0c0', '#bba87a'],
  mid: ['#c2574a', '#b8664a', '#b58a5a', '#a97a4a', '#8f8a56', '#6f8a6b', '#9a6b8b', '#8a6aa0'],
  sh: ['#8a3a36', '#7a4a30', '#6a3460', '#5e3f86', '#34478a', '#3f56a0', '#2f6f86', '#3f7560'],
};
const CONTOUR = ['#25336e', '#3f2a5e', '#5e2626', '#1f2a48', '#2f3f7a'];
export const BACKGROUNDS = {
  bluegreen: ['#2f5f6a', '#3d7a78', '#24485e', '#5b8f86', '#6d8fb0'],
  violet: ['#5a4a8a', '#6e5a9e', '#3f3a70', '#8a6aa8', '#4c5a96'],
  teal: ['#2e8a8a', '#3aa39a', '#25707a', '#5fb5a8', '#2d6f8f'],
  red: ['#b8443a', '#c95a40', '#9a3434', '#d0704a', '#a84a5a'],
  green: ['#5f8a4a', '#7a9a52', '#4a7a5a', '#93a860', '#3f6a4a'],
};
const GROUND = '#ece3d3';
const HEX = {}; const hx = (h) => HEX[h] || (HEX[h] = hex(h));
const setLight = (c, L) => { const [h, s] = rgb2hsl(c[0], c[1], c[2]); return hsl2rgb(h, s, clamp(L, 0, 1)); };
const lumOf = (c) => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];

export function computeCrop(srcW, srcH, lm, tight) {
  if (!tight || !lm) return { x: 0, y: 0, w: srcW, h: srcH };
  let minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
  for (const i of FACE_OVAL) { const x = lm[i].x * srcW, y = lm[i].y * srcH; minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
  const fh = maxY - minY, fw = maxX - minX, cx = (minX + maxX) / 2;
  // like the reference paintings: tall frame (~0.7), face ~65-70% of the width, top of head may be cropped
  let H = fh * 1.78, W = H * 0.72;
  if (W < fw * 1.42) { W = fw * 1.42; H = W / 0.72; }
  const k = Math.min(1, srcW / W, srcH / H); W *= k; H *= k;
  const x = clamp(cx - W / 2, 0, srcW - W), y = clamp(minY - fh * 0.2, 0, srcH - H);
  return { x, y, w: W, h: H };
}

/**
 * src: canvas with the uploaded photo. analysis: {lm, mask:{w,h,data}} (optional).
 * opts: {seed, strength 0..1, strokeScale 0.6..1.6, detail 0..1, background, tight, signature}
 */
export async function paintPortrait(src, analysis, opts, onProgress = () => {}) {
  const rand = mulberry32(opts.seed >>> 0);
  const strength = clamp(opts.strength ?? 0.85, 0, 1);
  const detailK = clamp(opts.detail ?? 0.5, 0, 1);
  const sizeK = clamp(opts.strokeScale ?? 1, 0.5, 1.8);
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

  const lm = lmRaw ? lmRaw.map((p) => [(p.x * sW - crop.x) * sc, (p.y * sH - crop.y) * sc]) : null;
  const P = (ids) => ids.map((i) => lm[i]);

  // ---------- masks ----------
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

  let face, detail, eyes, mouthIn, mouthOpen = false, F = W * 0.45, faceCY = H * 0.45, faceBox = [W * 0.25, H * 0.2, W * 0.75, H * 0.7];
  if (lm) {
    const oval = P(FACE_OVAL);
    let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const q of oval) { a = Math.min(a, q[0]); b = Math.max(b, q[0]); c = Math.min(c, q[1]); d = Math.max(d, q[1]); }
    F = b - a; faceBox = [a, c, b, d]; faceCY = (c + d) / 2;
    face = polyMask(W, H, [scalePoly(oval, 1.02)], Math.max(2, F * 0.02));
    eyes = polyMask(W, H, [scalePoly(P(EYE_R), 1.25), scalePoly(P(EYE_L), 1.25)], 1);
    mouthOpen = Math.hypot(lm[13][0] - lm[14][0], lm[13][1] - lm[14][1]) > F * 0.025;
    mouthIn = mouthOpen ? polyMask(W, H, [[...P(LIP_UP_IN), ...P(LIP_LO_IN).reverse()]], 1) : new Float32Array(N);
    const browPoly = (pairs) => [...pairs.map((p) => lm[p[0]]), ...pairs.slice().reverse().map((p) => lm[p[1]])];
    detail = polyMask(W, H, [scalePoly(P(EYE_R), 1.9), scalePoly(P(EYE_L), 1.9), scalePoly(browPoly(BROW_R), 1.3), scalePoly(browPoly(BROW_L), 1.3), scalePoly(P(MOUTH), 1.25), scalePoly(P([98, 64, 48, 115, 220, 45, 4, 275, 440, 344, 278, 294, 327, 2]), 1.1)], Math.max(2, F * 0.02));
  } else {
    face = new Float32Array(N); eyes = new Float32Array(N); detail = new Float32Array(N); mouthIn = new Float32Array(N);
  }
  let mcb = 0, mcr = 0, cnt = 0;
  const CB = new Float32Array(N), CR = new Float32Array(N);
  for (let i = 0; i < N; i++) { CB[i] = -0.1687 * R[i] - 0.3313 * G[i] + 0.5 * B[i]; CR[i] = 0.5 * R[i] - 0.4187 * G[i] - 0.0813 * B[i]; if (face[i] > 0.8 && detail[i] < 0.2) { mcb += CB[i]; mcr += CR[i]; cnt++; } }
  if (cnt > 100) { mcb /= cnt; mcr /= cnt; } else { mcb = -0.06; mcr = 0.08; }
  let skin = new Float32Array(N);
  for (let i = 0; i < N; i++) { const db = CB[i] - mcb, dr = CR[i] - mcr; const s = Math.exp(-(db * db + dr * dr) / (2 * 0.035 * 0.035)); skin[i] = Math.max(face[i], s * person[i] * (L[i] > 0.1 ? 1 : 0)); }
  skin = blur(skin, W, H, 2);
  if (!lm) { let sm = 0; for (let i = 0; i < N; i += 13) sm += skin[i]; if (sm / Math.ceil(N / 13) < 0.05) skin.fill(0.6); face = skin; }

  // ---------- planes: heavy simplification (the painter squints) ----------
  const planeR = Math.max(3, Math.round(F * 0.035));
  const PR = blur2(R, W, H, planeR), PG = blur2(G, W, H, planeR), PB = blur2(B, W, H, planeR), PL = blur2(L, W, H, planeR);
  const fineR = Math.max(1, Math.round(F * 0.01));
  const FR = blur(R, W, H, fineR), FG = blur(G, W, H, fineR), FB = blur(B, W, H, fineR), FL = blur(L, W, H, fineR);

  // orientation of planes from a heavily smoothed structure tensor
  const gxA = new Float32Array(N), gyA = new Float32Array(N), mag = new Float32Array(N);
  let Jxx = new Float32Array(N), Jxy = new Float32Array(N), Jyy = new Float32Array(N);
  const Lb = blur(L, W, H, Math.max(1, Math.round(F * 0.006)));
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = y * W + x;
    const gx = (Lb[i - W + 1] + 2 * Lb[i + 1] + Lb[i + W + 1]) - (Lb[i - W - 1] + 2 * Lb[i - 1] + Lb[i + W - 1]);
    const gy = (Lb[i + W - 1] + 2 * Lb[i + W] + Lb[i + W + 1]) - (Lb[i - W - 1] + 2 * Lb[i - W] + Lb[i - W + 1]);
    gxA[i] = gx; gyA[i] = gy; mag[i] = Math.sqrt(gx * gx + gy * gy); Jxx[i] = gx * gx; Jxy[i] = gx * gy; Jyy[i] = gy * gy;
  }
  const tr = Math.max(5, Math.round(F * 0.05));
  Jxx = blur2(Jxx, W, H, tr); Jxy = blur2(Jxy, W, H, tr); Jyy = blur2(Jyy, W, H, tr);
  const TC = new Float32Array(N), TS = new Float32Array(N), COH = new Float32Array(N);
  const wrapA = lm ? F * 0.55 : 0, wrapB = lm ? (faceBox[3] - faceBox[1]) * 0.55 : 0, wrapCX = (faceBox[0] + faceBox[2]) / 2, wrapCY = faceCY;
  for (let i = 0; i < N; i++) {
    const a = Jxx[i], b = Jxy[i], c = Jyy[i];
    let th = 0.5 * Math.atan2(2 * b, a - c) + Math.PI / 2;
    const coh = Math.sqrt((a - c) * (a - c) + 4 * b * b) / (a + c + 1e-6);
    // weak structure -> fall back to near-vertical strokes, as the painter does on cheeks and forehead
    let vx = Math.cos(th), vy = Math.sin(th);
    // weak structure -> strokes wrap around the head like a painter modelling the form
    const x = i % W, y = (i / W) | 0;
    let wx2 = 0, wy2 = 1;
    if (wrapA) { const u = (x - wrapCX) / wrapA, v = (y - wrapCY) / wrapB; const rr = Math.hypot(u, v); if (rr < 1.6) { wx2 = -v / wrapB; wy2 = u / wrapA; const nn = Math.hypot(wx2, wy2) || 1; wx2 /= nn; wy2 /= nn; } }
    if (vx * wx2 + vy * wy2 < 0) { vx = -vx; vy = -vy; }
    const cw = clamp(coh * 1.4, 0, 1);
    const fx = vx * cw + wx2 * (1 - cw), fy = vy * cw + wy2 * (1 - cw);
    const n = Math.hypot(fx, fy) || 1;
    TC[i] = Number.isFinite(fx) ? fx / n : 0; TS[i] = Number.isFinite(fy) ? fy / n : 1; COH[i] = coh || 0;
  }
  Jxx = Jxy = Jyy = null;
  const magB = blur(mag, W, H, Math.max(3, Math.round(F * 0.012)));
  const [m97] = percentile(magB, person, 0.5, [0.97]);
  const det = new Float32Array(N); for (let i = 0; i < N; i++) det[i] = clamp(magB[i] / (m97 || 1), 0, 1);
  onProgress(0.1, 'Mixing the palette');
  await tick();

  const [sLo, sMid, sHi] = percentile(PL, skin, 0.6, [0.03, 0.5, 0.985]);
  const [aLo, aHi] = percentile(PL, null, 0, [0.02, 0.98]);
  const tS = (l) => clamp((l - sLo) / (sHi - sLo || 1), 0, 1);
  const tA = (l) => clamp((l - aLo) / (aHi - aLo || 1), 0, 1);

  // background palette
  let bgKey = opts.background || 'auto';
  if (bgKey === 'auto' || !BACKGROUNDS[bgKey]) {
    let br = 0, bb = 0, bgc = 0, bn = 0;
    for (let i = 0; i < N; i += 7) if (person[i] < 0.3) { br += R[i]; bgc += G[i]; bb += B[i]; bn++; }
    const keys = ['bluegreen', 'violet', 'teal', 'red', 'green'];
    if (bn > 20) {
      const [h, s] = rgb2hsl(br / bn, bgc / bn, bb / bn); const hd = h * 360;
      bgKey = s < 0.1 ? keys[(opts.seed >>> 3) % keys.length] : hd < 25 || hd >= 330 ? 'red' : hd < 70 ? 'green' : hd < 160 ? 'green' : hd < 200 ? 'teal' : hd < 250 ? (((opts.seed >>> 2) & 1) ? 'bluegreen' : 'teal') : 'violet';
    } else bgKey = keys[(opts.seed >>> 3) % keys.length];
  }
  const BGP = BACKGROUNDS[bgKey].map(hx);
  const bgPrim = BGP[(rand() * BGP.length) | 0];
  const bgSecond = hx(BACKGROUNDS[['bluegreen', 'violet', 'teal', 'red', 'green'].filter((k) => k !== bgKey)[(rand() * 4) | 0]][1]);

  const nA = makeNoise(W, H, Math.max(14, F / 6), rand), nB = makeNoise(W, H, Math.max(18, F / 4.5), rand), nC = makeNoise(W, H, Math.max(50, W / 4), rand);
  const idx = (x, y) => clamp(y | 0, 0, H - 1) * W + clamp(x | 0, 0, W - 1);
  const boost = (c, sat, con) => { const l = lumOf(c); return [0, 1, 2].map((k) => clamp(((c[k] - l) * sat + l - 0.5) * con + 0.5, 0, 1)); };

  // ---------- colour mixing ----------
  function skinColor(x, y, fine) {
    const i = idx(x, y);
    const o = fine ? [FR[i], FG[i], FB[i]] : [PR[i], PG[i], PB[i]], l = fine ? FL[i] : PL[i];
    const t0 = tS(l);
    const t = clamp(t0 + (nA(x, y) - 0.5) * 0.16 + (rand() - 0.5) * (fine ? 0.1 : 0.05), 0, 1);
    const fam = t > 0.76 ? SK.hl : t > 0.54 ? SK.ml : t > 0.34 ? SK.mid : SK.sh;
    const coolBias = t < 0.5 ? (0.5 - t) * 1.6 : 0; // darker -> cooler end of each family
    // coherent but lively choice of hue: neighbours differ, patches repeat
    const fi = clamp(Math.round((clamp(nB(x, y) * 1.25 - 0.12, 0, 1) * (1 - coolBias) + coolBias) * (fam.length - 1) + (rand() - 0.5) * (fine ? 2.2 : 1.4)), 0, fam.length - 1);
    let c = hx(fam[fi]);
    const ol = lumOf(o);
    // keep the sitter's own skin value (dark skin stays dark), widen the value range around it
    const Lt = clamp(lerp(ol * 1.04, sMid * 1.06 + (Math.pow(t, 1.1) - 0.5) * 0.74, 0.65), 0.07, 0.95);
    c = setLight(c, Lt);
    const oc = boost(o, 1.25, 1.12);
    return mix3(oc, c, (0.3 + 0.62 * strength) * (fine ? 0.72 : 1));
  }
  function otherColor(x, y) {
    const i = idx(x, y);
    const o = [PR[i], PG[i], PB[i]], l = PL[i];
    const isHair = lm ? y < faceCY + F * 0.1 && !(y > faceBox[3]) : y < H * 0.4;
    const t = tA(l);
    let c;
    if (isHair) {
      const fam = l < 0.35 ? ['#2f2a44', '#3d2f2a', '#28344f', '#4a2f3a', '#2f3f4a'] : ['#8a6a4a', '#a88a5a', '#c9b08a', '#7a6a8a', '#9a7a5a'];
      c = setLight(hx(fam[(rand() * fam.length) | 0]), clamp(l * 1.05 + (rand() - 0.5) * 0.08, 0.06, 0.92));
      return mix3(boost(o, 1.1, 1.1), c, 0.35 + 0.5 * strength);
    }
    // clothing: simplified, a little of the background colour mixed in, chalky
    const bc = BGP[(rand() * BGP.length) | 0];
    c = mix3(boost(o, 1.15, 1.05), setLight(bc, clamp(l, 0.1, 0.9)), 0.25 * strength + rand() * 0.15);
    c = setLight(c, clamp(lumOf(c) + (rand() - 0.5) * 0.08 + (t > 0.7 ? 0.05 : 0), 0.05, 0.95));
    return c;
  }
  function bgColor(x, y) {
    const i = idx(x, y);
    let c = rand() < 0.72 ? bgPrim : BGP[(rand() * BGP.length) | 0];
    if (rand() < 0.08) c = bgSecond;
    if (rand() < 0.06) c = hx(GROUND);
    const l = lumOf(c) + (tA(PL[i]) - 0.5) * 0.18 + (nC(x, y) - 0.5) * 0.18 + (rand() - 0.5) * 0.08;
    c = setLight(c, clamp(l, 0.12, 0.9));
    const lc = lumOf(c); c = mix3(c, [lc, lc, lc], 0.18);
    return mix3(boost([PR[i], PG[i], PB[i]], 1.1, 1), c, 0.82 + 0.18 * strength);
  }
  const isSkin = (i) => (face[i] > 0.5 || skin[i] > 0.55) && person[i] > 0.3;

  // ---------- canvas ----------
  const out = document.createElement('canvas'); out.width = OW; out.height = OH;
  const ctx = out.getContext('2d');
  ctx.setTransform(os, 0, 0, os, 0, 0);
  ctx.fillStyle = GROUND; ctx.fillRect(0, 0, W, H);

  function resample(pts, K) {
    const cum = [0]; for (let k = 1; k < pts.length; k++) cum.push(cum[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]));
    const T = cum[cum.length - 1]; if (T < 0.5) return null;
    const outp = []; let j = 0;
    for (let k = 0; k < K; k++) {
      const d = (k / (K - 1)) * T; while (j < cum.length - 2 && cum[j + 1] < d) j++;
      const u = (d - cum[j]) / ((cum[j + 1] - cum[j]) || 1);
      outp.push([lerp(pts[j][0], pts[j + 1][0], u), lerp(pts[j][1], pts[j + 1][1], u)]);
    }
    for (let k = 0; k < K; k++) { const a = outp[Math.max(0, k - 1)], b = outp[Math.min(K - 1, k + 1)]; let nx = -(b[1] - a[1]), ny = b[0] - a[0]; const n = Math.hypot(nx, ny) || 1; outp[k].push(nx / n, ny / n); }
    outp.len = T; return outp;
  }

  // A loaded flat brush: gradient body (wet-into-wet), bristle streaks, dragged dry ends.
  function brush(pts, w, cA, cB, alpha = 0.96, o = {}) {
    const K = Math.max(4, Math.min(14, pts.length * 2));
    const S = resample(pts, K); if (!S || !Number.isFinite(S[0][0] + S[0][1] + S[K - 1][0] + S[K - 1][1])) return;
    const taper = o.pointy ? 0.45 : 0.2;
    const prof = (u) => { const m = Math.min(1, u / taper, (1 - u) / taper); return o.pointy ? Math.sin(Math.max(0.08, m) * Math.PI / 2) : 0.78 + 0.22 * m; };
    const g = ctx.createLinearGradient(S[0][0], S[0][1], S[K - 1][0], S[K - 1][1]);
    const cm = mix3(cA, cB, 0.5);
    g.addColorStop(0, css(cA)); g.addColorStop(0.45 + (rand() - 0.5) * 0.3, css(cm)); g.addColorStop(1, css(cB));
    const bodyEnd = o.dry ? 0.82 + rand() * 0.1 : 1;
    ctx.globalAlpha = alpha; ctx.fillStyle = g; ctx.beginPath();
    const jag = w * (o.pointy ? 0.04 : 0.09);
    for (let k = 0; k < K; k++) { const u = k / (K - 1); if (u > bodyEnd + 1e-6) break; const hw = w * 0.5 * prof(u); const p = S[k]; const x = p[0] + p[2] * hw + (rand() - 0.5) * jag, y = p[1] + p[3] * hw + (rand() - 0.5) * jag; k ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
    for (let k = K - 1; k >= 0; k--) { const u = k / (K - 1); if (u > bodyEnd + 1e-6) continue; const hw = w * 0.5 * prof(u); const p = S[k]; ctx.lineTo(p[0] - p[2] * hw + (rand() - 0.5) * jag, p[1] - p[3] * hw + (rand() - 0.5) * jag); }
    ctx.closePath(); ctx.fill();
    const px = w * os;
    if (px > 3.5 && !o.noBristle) {
      const nb = clamp(Math.round(px / 2.4), 4, 22);
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      for (let b = 0; b < nb; b++) {
        const off = ((b + 0.5) / nb - 0.5) * 0.95 + (rand() - 0.5) * 0.06;
        const u0 = rand() * 0.12, u1 = o.dry ? 1 : 1 - rand() * 0.18;
        const m = rand(); const k2 = 1 + (rand() - 0.5) * (o.soft ? 0.2 : 0.36);
        const sc2 = mix3(cA, cB, m).map((v) => clamp(v * k2 + (!o.soft && rand() < 0.12 ? 0.05 : 0), 0, 1));
        ctx.globalAlpha = (0.3 + rand() * 0.35) * alpha; ctx.strokeStyle = css(sc2); ctx.lineWidth = Math.max(0.35, (w / nb) * (0.45 + rand() * 0.5));
        ctx.beginPath(); let first = true;
        for (let k = 0; k < K; k++) { const u = k / (K - 1); if (u < u0 || u > u1) continue; const hw = w * prof(u) * off; const p = S[k]; first ? ctx.moveTo(p[0] + p[2] * hw, p[1] + p[3] * hw) : ctx.lineTo(p[0] + p[2] * hw, p[1] + p[3] * hw); first = false; }
        ctx.stroke();
      }
      if (!o.pointy && px > 6) {
        const mid = S[(K / 2) | 0]; const lit = (mid[2] * -0.6 + mid[3] * -0.8) > 0 ? 1 : -1;
        for (const [side, col, a2] of [[lit, [1, 0.97, 0.9], 0.11], [-lit, [0.08, 0.06, 0.1], 0.14]]) {
          ctx.globalAlpha = a2 * alpha; ctx.strokeStyle = css(col); ctx.lineWidth = Math.max(0.5, w * 0.06);
          ctx.beginPath(); let f2 = true;
          for (let k = 0; k < K; k++) { const u = k / (K - 1); if (u > bodyEnd) break; const hw = w * 0.46 * prof(u) * side; const p = S[k]; f2 ? ctx.moveTo(p[0] + p[2] * hw, p[1] + p[3] * hw) : ctx.lineTo(p[0] + p[2] * hw, p[1] + p[3] * hw); f2 = false; }
          ctx.stroke();
        }
      }
    }
    ctx.globalAlpha = 1;
  }

  // follow the plane; stop when the simplified value band changes (keeps planes crisp)
  const band = (l) => Math.floor(clamp(tS(l), 0, 0.999) * 5);
  function trace(x, y, len, curve, fine) {
    const Larr = fine ? FL : PL;
    const b0 = band(Larr[idx(x, y)]); const reg0 = isSkin(idx(x, y));
    const step = Math.max(1.5, len / 8);
    const ang = (rand() - 0.5) * 0.45;
    let [dx, dy] = [TC[idx(x, y)], TS[idx(x, y)]]; [dx, dy] = [dx * Math.cos(ang) - dy * Math.sin(ang), dx * Math.sin(ang) + dy * Math.cos(ang)];
    const pts = [[x, y]];
    for (const dir of [1, -1]) {
      let px = x, py = y, vx = dx * dir, vy = dy * dir, tr2 = 0; const seg = [];
      while (tr2 < len / 2) {
        let tx = TC[idx(px, py)], ty = TS[idx(px, py)]; if (tx * vx + ty * vy < 0) { tx = -tx; ty = -ty; }
        vx = lerp(vx, tx, curve); vy = lerp(vy, ty, curve); const n = Math.hypot(vx, vy) || 1; vx /= n; vy /= n;
        const nx = px + vx * step, ny = py + vy * step;
        if (nx < -step || ny < -step || nx > W + step || ny > H + step) break;
        const j = idx(nx, ny);
        if (tr2 > len * 0.3 && (Math.abs(band(Larr[j]) - b0) > 1 || isSkin(j) !== reg0)) break;
        px = nx; py = ny; tr2 += step; seg.push([px, py]);
      }
      if (dir === 1) pts.push(...seg); else pts.unshift(...seg.reverse());
    }
    if (pts.length < 2) { pts.push([x + dx * step, y + dy * step]); pts.unshift([x - dx * step, y - dy * step]); }
    return pts;
  }

  let progressN = 0;
  const yieldMaybe = async (label, p) => { if (++progressN % 250 === 0) { onProgress(p, label); await tick(); } };

  // ---------- 1. background: long loose sweeps ----------
  onProgress(0.12, 'Sweeping in the background');
  {
    const base = Math.PI / 2 + (rand() - 0.5) * 0.5 + (rand() < 0.4 ? (rand() < 0.5 ? -0.55 : 0.55) : 0);
    const bw = F * 0.17 * sizeK, step = bw * 0.62;
    const strokes = [];
    for (let y = -bw; y < H + bw; y += H * 0.22) for (let x = -bw; x < W + bw; x += step) strokes.push([x + (rand() - 0.5) * step, y + (rand() - 0.5) * H * 0.2]);
    for (let a = strokes.length - 1; a > 0; a--) { const b = (rand() * (a + 1)) | 0; [strokes[a], strokes[b]] = [strokes[b], strokes[a]]; }
    for (const [x, y] of strokes) {
      if (rand() < 0.06) continue; // let the canvas breathe
      const an = base + (nC(x, y) - 0.5) * 0.9 + (rand() - 0.5) * 0.35;
      const len = H * (0.22 + rand() * 0.32);
      const hx2 = Math.cos(an) * len / 2, hy = Math.sin(an) * len / 2, bend = (rand() - 0.5) * bw * 0.8;
      const pts = [[x - hx2, y - hy], [x + Math.sin(an) * bend * 0.5, y - Math.cos(an) * bend * 0.5], [x + hx2, y + hy]];
      const cA = bgColor(x - hx2, y - hy), cB = mix3(cA, bgColor(x + hx2, y + hy), 0.6);
      brush(pts, bw * (0.75 + rand() * 0.5), cA, cB, 0.82 + rand() * 0.15, { dry: rand() < 0.5, soft: true });
      await yieldMaybe('Sweeping in the background', 0.15);
    }
  }

  // ---------- 2-6. subject, coarse to fine ----------
  const layers = [
    { w: 0.2, len: [0.35, 0.6], step: 0.13, prob: (i) => (person[i] > 0.45 ? 1 : 0), fine: false, label: 'Blocking in the head', curve: 0.25, alpha: [0.95, 1] },
    { w: 0.15, len: [0.24, 0.42], step: 0.085, prob: (i) => (isSkin(i) ? 0.95 : person[i] > 0.5 ? 0.3 + det[i] * 0.4 : 0), fine: false, label: 'Laying the big planes', curve: 0.3, alpha: [0.9, 1] },
    { w: 0.08, len: [0.13, 0.26], step: 0.058, prob: (i) => (isSkin(i) ? (0.1 + 0.35 * detailK) * (0.2 + det[i]) : person[i] > 0.5 ? det[i] * det[i] * 0.3 * detailK : 0), fine: true, label: 'Turning the form', curve: 0.35, alpha: [0.88, 1] },
    { w: 0.042, len: [0.07, 0.14], step: 0.03, prob: (i) => Math.max(detail[i] * (0.35 + 0.5 * detailK), mouthIn[i] * 0.9), fine: true, label: 'Eyes, nose and mouth', curve: 0.4, alpha: [0.9, 1] },
  ];
  for (let li = 0; li < layers.length; li++) {
    const Ly = layers[li];
    const w0 = F * Ly.w * sizeK, st = Math.max(2, F * Ly.step * sizeK);
    const cells = [];
    for (let y = st / 2; y < H; y += st) for (let x = st / 2; x < W; x += st) {
      const jx = x + (rand() - 0.5) * st, jy = y + (rand() - 0.5) * st; const i = idx(jx, jy);
      const p = Ly.prob(i); if (p > 0 && rand() < p) cells.push([jx, jy, i]);
    }
    for (let a = cells.length - 1; a > 0; a--) { const b = (rand() * (a + 1)) | 0; [cells[a], cells[b]] = [cells[b], cells[a]]; }
    const p0 = 0.22 + 0.55 * (li / layers.length);
    onProgress(p0, Ly.label);
    for (const [x, y, i] of cells) {
      const sk = isSkin(i);
      const len = F * lerp(Ly.len[0], Ly.len[1], rand()) * sizeK;
      const pts = trace(x, y, len, Ly.curve, Ly.fine);
      let cA, cB;
      if (mouthIn[i] > 0.5) { const j = idx(x, y); cA = boost([FR[j], FG[j], FB[j]], 1.05, 1.05); cA = mix3(cA, [0.96, 0.9, 0.82], 0.25); cB = cA; }
      else if (sk) { cA = skinColor(pts[0][0], pts[0][1], Ly.fine); const e = pts[pts.length - 1]; cB = mix3(cA, skinColor(e[0], e[1], Ly.fine), 0.55); }
      else { cA = otherColor(x, y); const e = pts[pts.length - 1]; cB = mix3(cA, otherColor(e[0], e[1]), 0.5); }
      brush(pts, w0 * (0.8 + rand() * 0.45), cA, cB, lerp(Ly.alpha[0], Ly.alpha[1], rand()), { dry: rand() < 0.35 });
      await yieldMaybe(Ly.label, p0);
    }
  }

  // background sweeps that cut back into hair and clothes (broken silhouette)
  {
    const bw = F * 0.11 * sizeK; let n = 0;
    for (let t = 0; t < 2500 && n < 70; t++) {
      const x = rand() * W, y = rand() * H, i = idx(x, y);
      if (!(person[i] > 0.15 && person[i] < 0.7) || face[i] > 0.05 || skin[i] > 0.25) continue;
      if (lm && y > faceBox[1] && y < faceBox[3] + F * 0.15 && x > faceBox[0] - F * 0.25 && x < faceBox[2] + F * 0.25) continue;
      const an = Math.PI / 2 + (rand() - 0.5) * 0.9, len = F * (0.2 + rand() * 0.25);
      const pts = [[x - Math.cos(an) * len / 2, y - Math.sin(an) * len / 2], [x + Math.cos(an) * len / 2, y + Math.sin(an) * len / 2]];
      const c = bgColor(x, y); brush(pts, bw * (0.6 + rand() * 0.5), c, mix3(c, bgColor(x, y), 0.5), 0.8, { dry: true }); n++;
    }
  }

  // ---------- eyes ----------
  onProgress(0.8, 'Drawing the eyes');
  await tick();
  if (lm) {
    const eyeSt = Math.max(1.2, F * 0.012);
    for (let y = faceBox[1]; y < faceBox[3]; y += eyeSt) for (let x = faceBox[0]; x < faceBox[2]; x += eyeSt) {
      const i = idx(x, y); if ((eyes[i] < 0.5 && mouthIn[i] < 0.5) || rand() < 0.15) continue;
      const c = boost([FR[i], FG[i], FB[i]], 1.15, 1.1);
      const lc = lumOf(c);
      const cc = lc > 0.55 ? mix3(c, rand() < 0.5 ? [0.86, 0.85, 0.95] : [0.95, 0.92, 0.86], 0.45) : c; // whites: lavender / cream
      const an = rand() * Math.PI; const ln = F * 0.025;
      brush([[x - Math.cos(an) * ln / 2, y - Math.sin(an) * ln / 2], [x + Math.cos(an) * ln / 2, y + Math.sin(an) * ln / 2]], F * 0.014, cc, cc, 0.85, { noBristle: true });
    }
    if (lm.length > 473) {
      for (const [ci, ring] of [[468, [469, 470, 471, 472]], [473, [474, 475, 476, 477]]]) {
        const [cx, cy] = lm[ci];
        const rr = ring.reduce((s, k) => s + Math.hypot(lm[k][0] - cx, lm[k][1] - cy), 0) / 4;
        const i = idx(cx, cy + rr * 0.3); const ic = boost([FR[i], FG[i], FB[i]], 1.35, 1.1);
        ctx.save(); ctx.beginPath(); const eyeP = ci === 468 ? P(EYE_R) : P(EYE_L); ctx.moveTo(eyeP[0][0], eyeP[0][1]); for (const q of eyeP) ctx.lineTo(q[0], q[1]); ctx.closePath(); ctx.clip();
        ctx.globalAlpha = 0.75; ctx.fillStyle = css(setLight(ic, clamp(lumOf(ic), 0.18, 0.5))); ctx.beginPath(); ctx.arc(cx, cy, rr * 0.95, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 0.85; ctx.fillStyle = css(hx('#1c1a30')); ctx.beginPath(); ctx.arc(cx, cy, rr * 0.42, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 0.55; ctx.strokeStyle = css(hx('#202848')); ctx.lineWidth = Math.max(0.8, rr * 0.18); ctx.beginPath(); ctx.arc(cx, cy, rr * 0.95, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
        ctx.globalAlpha = 0.95; ctx.fillStyle = '#fbf3e4'; ctx.beginPath(); ctx.arc(cx - rr * 0.32, cy - rr * 0.32, Math.max(0.9, rr * 0.2), 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
      }
    }
  }

  // ---------- drawn contour lines ----------
  onProgress(0.86, 'Drawing the contours');
  await tick();
  const cc = () => hx(CONTOUR[(rand() * CONTOUR.length) | 0]);
  const line = (pts, w, alpha, col, opt = {}) => {
    if (!pts || pts.length < 2) return;
    const parts = []; let cur = [pts[0]];
    for (let k = 1; k < pts.length; k++) { cur.push(pts[k]); if (k < pts.length - 1 && rand() < (opt.breakP ?? 0.12) && cur.length > 2) { parts.push(cur); cur = [pts[k]]; } }
    parts.push(cur);
    for (const pp of parts) {
      const j = pp.map((q) => [q[0] + (rand() - 0.5) * w * 0.4, q[1] + (rand() - 0.5) * w * 0.4]);
      const c = col || cc(); brush(j, w * (0.8 + rand() * 0.4), c, mix3(c, cc(), 0.4), alpha, { pointy: true, soft: true });
    }
  };
  const shift = (pts, dx, dy) => pts.map((q) => [q[0] + dx, q[1] + dy]);
  const sub = (pts, a, b) => pts.slice(Math.floor(pts.length * a), Math.ceil(pts.length * b));
  if (lm) {
    const at = (p) => PL[idx(p[0], p[1])];
    // eyes
    for (const [lid, low, eye] of [[LID_R, LOW_R, EYE_R], [LID_L, LOW_L, EYE_L]]) {
      const eh = Math.max(F * 0.03, Math.abs(lm[eye[12]][1] - lm[eye[4]][1]));
      line(P(lid), F * 0.024, 0.92, hx('#1e2346'), { breakP: 0.05 });
      line(sub(P(low), 0.2, 1), F * 0.012, 0.6, hx('#8a3a4a'), { breakP: 0.3 });
      line(shift(sub(P(lid), 0.15, 0.9), 0, -eh * 0.85), F * 0.018, 0.65, cc(), { breakP: 0.2 });
      line(shift(sub(P(low), 0.25, 0.85), 0, eh * 0.9), F * 0.02, 0.32, hx('#4b3a6e'), { breakP: 0.3 });
    }
    // brows: a few loaded strokes in the brow's own (darkened) colour
    for (const br of [BROW_R, BROW_L]) {
      const mid = br.map(([u, d]) => [(lm[u][0] + lm[d][0]) / 2, (lm[u][1] + lm[d][1]) / 2]);
      const th = br.reduce((s, [u, d]) => s + Math.hypot(lm[u][0] - lm[d][0], lm[u][1] - lm[d][1]), 0) / br.length;
      const o = mid.map((q) => { const i = idx(q[0], q[1]); return [FR[i], FG[i], FB[i]]; }).reduce((s, c) => [s[0] + c[0] / 5, s[1] + c[1] / 5, s[2] + c[2] / 5], [0, 0, 0]);
      const bc = mix3(o.map((v) => v * 0.6), hx('#3a2430'), 0.45);
      line(mid, th * 0.85, 0.8, bc, { breakP: 0.35 });
      line(shift(mid, 0, -th * 0.6), th * 0.3, 0.45, cc(), { breakP: 0.4 });
    }
    // nose: shadow side of the bridge, the wings, the nostrils
    const leftDark = at(lm[50]) > at(lm[280]);
    line(leftDark ? [lm[417], lm[351], lm[419], lm[248], lm[281], lm[363], lm[278]].slice(2) : [lm[193], lm[122], lm[196], lm[3], lm[51], lm[134], lm[48]].slice(2), F * 0.02, 0.6, null, { breakP: 0.35 });
    line([lm[48], lm[64], lm[98], lm[97]], F * 0.02, 0.85, hx('#4a1f2a'), { breakP: 0 });
    line([lm[278], lm[294], lm[327], lm[326]], F * 0.02, 0.85, hx('#4a1f2a'), { breakP: 0 });
    line([lm[97], lm[2], lm[326]], F * 0.01, 0.55, hx('#5e2626'), { breakP: 0.5 });
    // mouth
    if (mouthOpen) { line(P(LIP_UP_IN), F * 0.01, 0.6, hx('#5a1f2a'), { breakP: 0.25 }); line(P(LIP_LO_IN), F * 0.008, 0.45, hx('#5a1f2a'), { breakP: 0.3 }); }
    else line(P(LIP_LINE), F * 0.022, 0.9, hx('#3f1620'), { breakP: 0.12 });
    line(sub(P(MOUTH), 0.02, 0.55), F * 0.008, 0.4, hx('#7a2f35'), { breakP: 0.4 });
    line(shift([lm[84], lm[17], lm[314]], 0, F * 0.025), F * 0.03, 0.45, hx('#4b3a6e'), { breakP: 0 });
    // jaw and cheek contour, broken, mostly on the shadow side
    const ovalPts = P(FACE_OVAL);
    const lower = [...ovalPts.slice(8, 28)]; // right cheek -> chin -> left cheek
    { // contiguous runs only (no chords across the face)
      let run = [];
      for (const q of lower) {
        const keep = leftDark ? q[0] > lm[152][0] - F * 0.05 : q[0] < lm[152][0] + F * 0.05;
        if (keep) run.push(q); else { if (run.length > 1) line(run, F * 0.028, 0.62, null, { breakP: 0.4 }); run = []; }
      }
      if (run.length > 1) line(run, F * 0.028, 0.62, null, { breakP: 0.4 });
    }
  }
  // generic contours: strongest edges outside the features (hair line, ears, collar)
  {
    const [mTop] = percentile(magB, person, 0.4, [0.985]);
    let n = 0;
    for (let t = 0; t < 12000 && n < 45 * (0.5 + detailK); t++) {
      const x = rand() * W, y = rand() * H, i = idx(x, y);
      if (person[i] < 0.5 || magB[i] < mTop || detail[i] > 0.2 || eyes[i] > 0.1 || mouthIn[i] > 0.1 || (lm && face[i] > 0.05)) continue;
      if (FL[i] > 0.55) continue;
      const pts = trace(x, y, F * (0.08 + rand() * 0.1), 0.7, true);
      line(pts, F * (0.014 + rand() * 0.012), 0.6, null, { breakP: 0 }); n++;
    }
  }

  // ---------- chalky highlights ----------
  if (lm) {
    const cand = [];
    for (let k = 0; k < 900; k++) { const x = lerp(faceBox[0], faceBox[2], rand()), y = lerp(faceBox[1], faceBox[3], rand()), i = idx(x, y); if (face[i] > 0.8 && detail[i] < 0.3) cand.push([FL[i], x, y]); }
    cand.sort((a, b) => b[0] - a[0]);
    const picked = [];
    for (const c of cand) { if (picked.length >= 7) break; if (picked.every((p) => Math.hypot(p[1] - c[1], p[2] - c[2]) > F * 0.12)) picked.push(c); }
    for (const [, x, y] of picked) {
      const pts = trace(x, y, F * (0.08 + rand() * 0.08), 0.3, true);
      const hc = hx(['#f6e6cc', '#f4d8c8', '#f2e8b8', '#e8e0f0'][(rand() * 4) | 0]);
      brush(pts, F * 0.035 * sizeK, hc, mix3(hc, skinColor(x, y, true), 0.35), 0.85, { dry: true });
    }
  }

  // ---------- signature ----------
  if (opts.signature !== false) {
    ctx.save();
    const fs = Math.round(W * 0.042);
    ctx.font = fs + "px 'Caveat Brush', 'Brush Script MT', cursive";
    const left = rand() < 0.5; ctx.textAlign = left ? 'left' : 'right';
    ctx.translate(left ? W * 0.05 : W * 0.95, H - H * 0.03); ctx.rotate(-0.05);
    ctx.globalAlpha = 0.85; ctx.fillStyle = rand() < 0.5 ? '#6a2a2a' : '#2a3060';
    ctx.fillText('Soul Strokes', 0, 0);
    ctx.restore();
  }

  // ---------- canvas texture + gentle paint relief ----------
  onProgress(0.95, 'Varnishing');
  await tick();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const img = ctx.getImageData(0, 0, OW, OH), d = img.data;
  const lum = new Float32Array(OW * OH);
  for (let i = 0; i < lum.length; i++) lum[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
  const wv = 1.7;
  for (let y = 0; y < OH; y++) for (let x = 0; x < OW; x++) {
    const i = y * OW + x, j = Math.max(0, y - 1) * OW + Math.max(0, x - 1);
    const rel = clamp((lum[i] - lum[j]) * 0.28, -9, 9);
    const weave = Math.sin(x * wv) * Math.sin(y * wv * 0.97) * 3.5 + (((Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1) - 0.5) * 5;
    const v = rel + weave;
    d[i * 4] = clamp(d[i * 4] + v, 0, 255); d[i * 4 + 1] = clamp(d[i * 4 + 1] + v, 0, 255); d[i * 4 + 2] = clamp(d[i * 4 + 2] + v, 0, 255);
  }
  ctx.putImageData(img, 0, 0);
  onProgress(1, 'Done');
  return { canvas: out, before, background: bgKey, faceFound: !!lm };
}
