// Loads the on-device face + person guides (MediaPipe, self-hosted). Nothing is uploaded.
let ready = null;
const base = new URL('./', import.meta.url).href;
export function loadAI() {
  if (!ready) {
    ready = (async () => {
      const { FilesetResolver, FaceLandmarker, ImageSegmenter } = await import('./vendor/mediapipe/vision_bundle.mjs');
      const fs = await FilesetResolver.forVisionTasks(base + 'vendor/mediapipe/wasm');
      const [face, seg] = await Promise.all([
        FaceLandmarker.createFromOptions(fs, { baseOptions: { modelAssetPath: base + 'models/face_landmarker.task', delegate: 'CPU' }, runningMode: 'IMAGE', numFaces: 1 }),
        ImageSegmenter.createFromOptions(fs, { baseOptions: { modelAssetPath: base + 'models/selfie_segmenter.tflite', delegate: 'CPU' }, runningMode: 'IMAGE', outputConfidenceMasks: true, outputCategoryMask: false }),
      ]);
      return { face, seg };
    })();
    ready.catch(() => { ready = null; });
  }
  return ready;
}
export async function analyze(canvas) {
  const { face, seg } = await loadAI();
  let lm = null, mask = null;
  try { const fr = face.detect(canvas); if (fr.faceLandmarks && fr.faceLandmarks[0]) lm = fr.faceLandmarks[0].map((p) => ({ x: p.x, y: p.y })); } catch (e) { console.warn('face', e); }
  try {
    const sr = seg.segment(canvas);
    const m = sr.confidenceMasks && sr.confidenceMasks[sr.confidenceMasks.length - 1];
    if (m) {
      const data = m.getAsFloat32Array().slice();
      mask = { w: m.width, h: m.height, data };
      // make sure 1 = person: centre should be more "person" than the top corners
      const at = (x, y) => data[(Math.floor(y * (m.height - 1))) * m.width + Math.floor(x * (m.width - 1))];
      const centre = (at(0.5, 0.5) + at(0.5, 0.7)) / 2, corner = (at(0.02, 0.02) + at(0.98, 0.02)) / 2;
      if (corner > centre + 0.2) for (let i = 0; i < data.length; i++) data[i] = 1 - data[i];
    }
    if (sr.close) sr.close();
  } catch (e) { console.warn('seg', e); }
  return { lm, mask };
}
