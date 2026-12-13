/**
 * The HUD contrast measure (US-DSN-029): text drawn over a canvas is judged against the pixels under it, not
 * against a token pair. Pure functions over decoded screenshots — no file or browser access — so the sampling
 * rule (glyph neighbourhood, 5th percentile, lowest of three frames) is unit-testable without a browser.
 *
 * The driver takes three frames with the text made transparent, then two stills with the canvas hidden — one
 * with the text, one without; where they differ is where the glyphs are. The sample is every pixel within
 * `HUD_REACH_PX` of a glyph pixel (the whole box when nothing differs, so such text is measured more strictly,
 * never skipped), and a frame scores the `HUD_PERCENTILE` ratio of the text colour composited over each sample
 * pixel against the pixel itself.
 */
import zlib from "node:zlib";

export const HUD_FLOOR = 4.5;
export const HUD_PERCENTILE = 0.05;
export const HUD_FRAMES = 3;
export const HUD_FRAME_GAP_MS = 250;
export const HUD_REACH_PX = 3;
export const HUD_MASK_DELTA = 8;
export const HUD_MAX_SAMPLES = 20000;
export const HUD_VIEWPORT = [1280, 900];

/** Decode a PNG Chrome writes (8-bit, non-interlaced, truecolour with or without alpha) to `{width, height, rgba}`. */
export function decodePng(buffer) {
  const fail = (reason) => {
    throw new Error(`unsupported PNG — ${reason}`);
  };
  const bytes = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
  if (bytes.length < 8 || bytes.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a") fail("not a PNG signature");
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colourType = 0;
  let interlace = 0;
  const idat = [];
  let offset = 8;
  while (offset + 12 <= bytes.length) {
    const length = bytes.readUInt32BE(offset);
    if (offset + 12 + length > bytes.length) fail("truncated chunk");
    const type = bytes.subarray(offset + 4, offset + 8).toString("ascii");
    const data = bytes.subarray(offset + 8, offset + 8 + length);
    if (type === "IHDR") {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colourType = data[9];
      interlace = data[12];
    } else if (type === "IDAT") {
      idat.push(data);
    } else if (type === "IEND") {
      break;
    }
    offset += 12 + length;
  }
  if (!width || !height) fail("missing IHDR");
  if (bitDepth !== 8) fail(`bit depth ${bitDepth}`);
  if (colourType !== 2 && colourType !== 6) fail(`colour type ${colourType}`);
  if (interlace !== 0) fail("interlaced");
  const channels = colourType === 6 ? 4 : 3;
  let raw;
  try {
    raw = zlib.inflateSync(Buffer.concat(idat));
  } catch (error) {
    fail(`truncated image data (${error.message})`);
  }
  const stride = width * channels;
  if (raw.length < height * (stride + 1)) fail("truncated image data");
  const rgba = new Uint8Array(width * height * 4);
  const previous = new Uint8Array(stride);
  const row = new Uint8Array(stride);
  let position = 0;
  for (let y = 0; y < height; y += 1) {
    const filter = raw[position];
    position += 1;
    for (let x = 0; x < stride; x += 1) {
      const left = x >= channels ? row[x - channels] : 0;
      const up = previous[x];
      const upLeft = x >= channels ? previous[x - channels] : 0;
      let value = raw[position + x];
      if (filter === 1) value = (value + left) & 0xff;
      else if (filter === 2) value = (value + up) & 0xff;
      else if (filter === 3) value = (value + Math.floor((left + up) / 2)) & 0xff;
      else if (filter === 4) {
        const sum = left + up - upLeft;
        const pa = Math.abs(sum - left);
        const pb = Math.abs(sum - up);
        const pc = Math.abs(sum - upLeft);
        value = (value + (pa <= pb && pa <= pc ? left : pb <= pc ? up : upLeft)) & 0xff;
      } else if (filter !== 0) {
        fail(`filter type ${filter}`);
      }
      row[x] = value;
    }
    position += stride;
    for (let x = 0; x < width; x += 1) {
      const at = (y * width + x) * 4;
      const from = x * channels;
      rgba[at] = row[from];
      rgba[at + 1] = row[from + 1];
      rgba[at + 2] = row[from + 2];
      rgba[at + 3] = channels === 4 ? row[from + 3] : 255;
    }
    previous.set(row);
  }
  return { width, height, rgba };
}

/** Pixels inside `box` where the text-visible still `c` and the text-transparent still `d` differ by more than the delta. */
export function glyphMask(c, d, box) {
  const mask = new Set();
  const x0 = Math.max(0, box.x);
  const y0 = Math.max(0, box.y);
  const x1 = Math.min(c.width, box.x + box.width);
  const y1 = Math.min(c.height, box.y + box.height);
  for (let y = y0; y < y1; y += 1) {
    for (let x = x0; x < x1; x += 1) {
      const at = (y * c.width + x) * 4;
      if (
        Math.abs(c.rgba[at] - d.rgba[at]) > HUD_MASK_DELTA ||
        Math.abs(c.rgba[at + 1] - d.rgba[at + 1]) > HUD_MASK_DELTA ||
        Math.abs(c.rgba[at + 2] - d.rgba[at + 2]) > HUD_MASK_DELTA
      ) {
        mask.add(y * c.width + x);
      }
    }
  }
  return mask;
}

/**
 * Raster indices of the sample set: every pixel inside `box` ∩ `viewport` within `HUD_REACH_PX` (Chebyshev) of a
 * mask pixel — or the whole box ∩ viewport when the mask is empty (text the same colour as its ground).
 */
export function sampleSet(mask, box, viewport) {
  const x0 = Math.max(0, box.x);
  const y0 = Math.max(0, box.y);
  const x1 = Math.min(viewport.width, box.x + box.width);
  const y1 = Math.min(viewport.height, box.y + box.height);
  const samples = new Set();
  if (!mask.size) {
    for (let y = y0; y < y1; y += 1) for (let x = x0; x < x1; x += 1) samples.add(y * viewport.width + x);
    return [...samples].sort((a, b) => a - b);
  }
  for (const index of mask) {
    const mx = index % viewport.width;
    const my = Math.floor(index / viewport.width);
    for (let dy = -HUD_REACH_PX; dy <= HUD_REACH_PX; dy += 1) {
      for (let dx = -HUD_REACH_PX; dx <= HUD_REACH_PX; dx += 1) {
        const x = mx + dx;
        const y = my + dy;
        if (x >= x0 && x < x1 && y >= y0 && y < y1) samples.add(y * viewport.width + x);
      }
    }
  }
  return [...samples].sort((a, b) => a - b);
}

// WCAG 2.x relative luminance over 8-bit channels — the same arithmetic check-contrast.mjs exports as `luminance`.
const linearChannel = (value) => {
  const channel = value / 255;
  return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
};
const luminanceOf = (r, g, b) => 0.2126 * linearChannel(r) + 0.7152 * linearChannel(g) + 0.0722 * linearChannel(b);

/**
 * One frame's score: the `HUD_PERCENTILE` (nearest rank) of the ratios between the text colour `text`
 * (`{r, g, b, a}`, channels 0–255, alpha 0–1) composited over each sampled pixel and the pixel itself.
 */
export function frameScore(text, pixels, indices) {
  if (!indices.length) return Infinity;
  const ratios = indices.map((index) => {
    const at = index * 4;
    const pr = pixels.rgba[at];
    const pg = pixels.rgba[at + 1];
    const pb = pixels.rgba[at + 2];
    const foreground = luminanceOf(
      text.a * text.r + (1 - text.a) * pr,
      text.a * text.g + (1 - text.a) * pg,
      text.a * text.b + (1 - text.a) * pb,
    );
    const background = luminanceOf(pr, pg, pb);
    const [lighter, darker] = foreground >= background ? [foreground, background] : [background, foreground];
    return (lighter + 0.05) / (darker + 0.05);
  });
  ratios.sort((a, b) => a - b);
  return ratios[Math.ceil(HUD_PERCENTILE * ratios.length) - 1];
}

const parseTextColour = (colour) => {
  const match = /^rgba?\(([^)]*)\)$/.exec(String(colour).trim());
  if (!match) return null;
  const parts = match[1].split(",").map((part) => Number.parseFloat(part));
  if (parts.slice(0, 3).some((part) => !Number.isFinite(part))) return null;
  return { r: parts[0], g: parts[1], b: parts[2], a: parts.length > 3 && Number.isFinite(parts[3]) ? parts[3] : 1 };
};

/**
 * Score every recorded element: each box over its glyph neighbourhood (strided past `HUD_MAX_SAMPLES`), each
 * frame, lowest wins; an element takes its lowest box. Returns the under-floor `findings` in ascending ratio
 * order, the `lowest` element score (the clean line's number) and how many elements were measured.
 */
export function hudFindings(records, frames, c, d) {
  const viewport = { width: frames[0].width, height: frames[0].height };
  const results = [];
  let lowest = null;
  for (const record of records) {
    const text = parseTextColour(record.color);
    if (!text) continue;
    let best = null;
    for (const box of record.boxes) {
      let samples = sampleSet(glyphMask(c, d, box), box, viewport);
      if (!samples.length) continue;
      if (samples.length > HUD_MAX_SAMPLES) {
        const step = Math.ceil(samples.length / HUD_MAX_SAMPLES);
        samples = samples.filter((_, index) => index % step === 0);
      }
      let score = Infinity;
      for (const frame of frames) score = Math.min(score, frameScore(text, frame, samples));
      if (best === null || score < best.ratio) best = { ratio: score, pixels: samples.length };
    }
    if (best === null) continue;
    results.push({ selector: record.selector, text: record.text, ratio: best.ratio, pixels: best.pixels });
    if (lowest === null || best.ratio < lowest) lowest = best.ratio;
  }
  const findings = results.filter((result) => result.ratio < HUD_FLOOR).sort((a, b) => a.ratio - b.ratio);
  return { findings, lowest, count: results.length };
}
