import { paintPortrait } from './painter.js';
import { loadAI, analyze } from './ai.js';

const $ = (s) => document.querySelector(s);
const state = { src: null, analysis: null, seed: (Math.random() * 1e9) | 0, token: 0, result: null, blobUrl: null, view: 'compare' };
window.__soulstrokes = { status: 'idle' };

const els = {
  drop: $('#drop'), file: $('#file'), cam: $('#camera'), studio: $('#studio'), stage: $('#stage'),
  after: $('#afterImg'), before: $('#beforeImg'), beforeWrap: $('#beforeWrap'), slider: $('#split'), handle: $('#handle'),
  progress: $('#progress'), bar: $('#bar'), plabel: $('#plabel'),
  strength: $('#strength'), size: $('#size'), detail: $('#detail'), bg: $('#bg'), tight: $('#tight'),
  reroll: $('#reroll'), download: $('#download'), share: $('#share'), newPhoto: $('#newPhoto'), note: $('#note'),
};

// warm up the on-device guides in the background
setTimeout(() => loadAI().catch(() => {}), 1200);

function setProgress(p, label) { els.progress.hidden = false; els.bar.style.width = Math.round(p * 100) + '%'; if (label) els.plabel.textContent = label; }

async function loadFile(file) {
  if (!file || !/^image\//.test(file.type || 'image/')) return;
  window.__soulstrokes.status = 'loading';
  els.studio.hidden = false; els.studio.scrollIntoView({ behavior: 'smooth', block: 'start' });
  setProgress(0.01, 'Opening your photo');
  let bmp;
  try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch (e) { bmp = await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = URL.createObjectURL(file); }); }
  const MAX = 1800, w = bmp.width, h = bmp.height, k = Math.min(1, MAX / Math.max(w, h));
  const c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  state.src = c; state.analysis = null;
  setProgress(0.02, 'Finding the face (on your device)');
  try {
    state.analysis = await Promise.race([analyze(c), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 45000))]);
  } catch (e) { console.warn('Face guide unavailable, painting freehand', e); state.analysis = {}; }
  els.note.textContent = state.analysis && state.analysis.lm ? '' : 'No face found, so this one is painted freehand. Close-up portraits work best.';
  await repaint();
}

async function repaint() {
  if (!state.src) return;
  const token = ++state.token;
  window.__soulstrokes.status = 'painting';
  els.stage.classList.add('busy');
  try {
    await document.fonts.load("40px 'Caveat Brush'").catch(() => {});
    const res = await paintPortrait(state.src, state.analysis, {
      seed: state.seed, strength: els.strength.value / 100, strokeScale: els.size.value / 100, detail: els.detail.value / 100,
      background: els.bg.value, tight: els.tight.checked,
    }, (p, label) => { if (token !== state.token) throw new Error('cancelled'); setProgress(p, label); });
    if (token !== state.token) return;
    state.result = res;
    const blob = await new Promise((r) => res.canvas.toBlob(r, 'image/png'));
    if (state.blobUrl) URL.revokeObjectURL(state.blobUrl);
    state.blobUrl = URL.createObjectURL(blob); state.blob = blob;
    els.after.src = state.blobUrl;
    els.before.src = res.before.toDataURL('image/jpeg', 0.9);
    els.stage.style.aspectRatio = res.canvas.width + ' / ' + res.canvas.height;
    els.download.disabled = false; els.reroll.disabled = false;
    els.share.hidden = !(navigator.canShare && navigator.canShare({ files: [new File([blob], 'soul-strokes.png', { type: 'image/png' })] }));
    els.progress.hidden = true;
    window.__soulstrokes = { status: 'done', canvas: res.canvas, before: res.before, background: res.background, faceFound: res.faceFound };
  } catch (e) {
    if (e && e.message === 'cancelled') return;
    console.error(e); els.plabel.textContent = 'Something went wrong. Try another photo.'; window.__soulstrokes.status = 'error';
  } finally { if (token === state.token) els.stage.classList.remove('busy'); }
}

// upload
els.file.addEventListener('change', (e) => loadFile(e.target.files[0]));
els.cam.addEventListener('change', (e) => loadFile(e.target.files[0]));
els.newPhoto.addEventListener('click', () => els.file.click());
['dragenter', 'dragover'].forEach((t) => document.addEventListener(t, (e) => { e.preventDefault(); els.drop.classList.add('over'); }));
['dragleave', 'drop'].forEach((t) => document.addEventListener(t, (e) => { e.preventDefault(); if (t === 'drop' || e.target === document.documentElement) els.drop.classList.remove('over'); }));
document.addEventListener('drop', (e) => { const f = e.dataTransfer && e.dataTransfer.files[0]; if (f) loadFile(f); });
document.addEventListener('paste', (e) => { const it = [...(e.clipboardData?.items || [])].find((i) => i.type.startsWith('image/')); if (it) loadFile(it.getAsFile()); });

// controls
let deb; const later = () => { clearTimeout(deb); deb = setTimeout(repaint, 220); };
[els.strength, els.size, els.detail].forEach((el) => { el.addEventListener('change', later); el.addEventListener('input', () => { el.nextElementSibling && (el.nextElementSibling.textContent = el.value + '%'); }); });
els.bg.addEventListener('change', later); els.tight.addEventListener('change', later);
els.reroll.addEventListener('click', () => { state.seed = (Math.random() * 1e9) | 0; repaint(); });

// before / after
function setSplit(v) { els.beforeWrap.style.clipPath = 'inset(0 ' + (100 - v) + '% 0 0)'; els.handle.style.left = v + '%'; }
els.slider.addEventListener('input', () => setSplit(els.slider.value));
document.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () => {
  document.querySelectorAll('[data-view]').forEach((x) => x.setAttribute('aria-pressed', x === b));
  const v = b.dataset.view; els.stage.dataset.view = v;
  if (v === 'painting') setSplit(0); else if (v === 'photo') setSplit(100); else setSplit(els.slider.value = 50);
}));
setSplit(50);

// save
els.download.addEventListener('click', () => { if (!state.blobUrl) return; const a = document.createElement('a'); a.href = state.blobUrl; a.download = 'soul-strokes-portrait.png'; document.body.appendChild(a); a.click(); a.remove(); });
els.share.addEventListener('click', async () => { try { await navigator.share({ files: [new File([state.blob], 'soul-strokes.png', { type: 'image/png' })], title: 'My Soul Strokes portrait', text: 'Painted with Soul Strokes: healthandwellnessmaps.com/soulstrokes' }); } catch (e) {} });
