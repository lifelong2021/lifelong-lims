/**
 * Converts an uploaded handwritten signature photo into a tightly-cropped,
 * transparent-background PNG containing only crisp ink strokes.
 */
export async function processSignatureImageToTransparentPng(file) {
  const dataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise((resolve, reject) => {
    const im = new Image();
    im.onload = () => resolve(im);
    im.onerror = () => reject(new Error('Unsupported image format'));
    im.src = dataUrl;
  });

  // Scale down very huge camera photos cleanly while keeping razor-sharp stroke detail
  const maxDim = 900;
  const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0, w, h);

  const imgData = ctx.getImageData(0, 0, w, h);
  const buf = imgData.data;

  // Estimate smooth local paper brightness across 28x28px blocks (handles shadows/vignettes)
  const cell = 28;
  const gw = Math.ceil(w / cell);
  const gh = Math.ceil(h / cell);
  const bg = new Float32Array(gw * gh);

  for (let gy = 0; gy < gh; gy++) {
    const y0 = gy * cell;
    const y1 = Math.min(h, y0 + cell);
    for (let gx = 0; gx < gw; gx++) {
      const x0 = gx * cell;
      const x1 = Math.min(w, x0 + cell);
      const vals = [];
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const i = (y * w + x) * 4;
          vals.push(0.299 * buf[i] + 0.587 * buf[i + 1] + 0.114 * buf[i + 2]);
        }
      }
      vals.sort((a, b) => a - b);
      bg[gy * gw + gx] = vals.length > 0 ? vals[Math.floor(vals.length * 0.72)] : 220;
    }
  }

  for (let y = 0; y < h; y++) {
    const gy = Math.min(gh - 1, Math.floor(y / cell));
    for (let x = 0; x < w; x++) {
      const gx = Math.min(gw - 1, Math.floor(x / cell));
      const i = (y * w + x) * 4;
      const r = buf[i];
      const g = buf[i + 1];
      const b = buf[i + 2];
      const aIn = buf[i + 3];
      if (aIn < 20) {
        buf[i + 3] = 0;
        continue;
      }
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const localBg = bg[gy * gw + gx];
      const diff = localBg - lum;
      const blueBias = b - (r + g) * 0.5;
      const score = diff + Math.max(0, blueBias * 0.55);

      let alpha = 0;
      if (score > 26) {
        alpha = Math.min(255, Math.round(((score - 26) / 34) * 255));
      }
      buf[i] = Math.min(255, Math.max(0, Math.round(r * 0.55)));
      buf[i + 1] = Math.min(255, Math.max(0, Math.round(g * 0.55)));
      buf[i + 2] = Math.min(255, Math.max(0, Math.round(b * 0.75)));
      buf[i + 3] = alpha;
    }
  }

  // Remove isolated 1-2px noise and compute tight bounding box around ink strokes
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;

  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = (y * w + x) * 4;
      if (buf[i + 3] === 0) continue;
      let strong = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          if (buf[((y + dy) * w + (x + dx)) * 4 + 3] > 50) strong++;
        }
      }
      if (strong < 2 && buf[i + 3] < 180) {
        buf[i + 3] = 0;
      } else if (buf[i + 3] > 60 && strong >= 3) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);

  if (maxX < minX || maxY < minY) {
    return canvas.toDataURL('image/png');
  }

  const pad = 8;
  minX = Math.max(0, minX - pad);
  minY = Math.max(0, minY - pad);
  maxX = Math.min(w - 1, maxX + pad);
  maxY = Math.min(h - 1, maxY + pad);
  const cw = maxX - minX + 1;
  const ch = maxY - minY + 1;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = cw;
  outCanvas.height = ch;
  outCanvas.getContext('2d').drawImage(canvas, minX, minY, cw, ch, 0, 0, cw, ch);
  return outCanvas.toDataURL('image/png');
}
