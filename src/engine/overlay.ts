import { Caption, EmojiClip } from "./project";
import { clamp, easeOutBack, smooth } from "./util";

export const FONT = `Fredoka, "Baloo 2", "Arial Rounded MT Bold", "Segoe UI", system-ui, sans-serif`;
export const EMOJI_FONT = `"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;

export interface Anchor {
  x: number;
  y: number;
  visible: boolean;
}

function wrap(g: CanvasRenderingContext2D, words: string[], maxW: number) {
  const lines: string[][] = [];
  let cur: string[] = [];
  for (const w of words) {
    const test = [...cur, w].join(" ");
    if (cur.length && g.measureText(test).width > maxW) {
      lines.push(cur);
      cur = [w];
    } else cur.push(w);
  }
  if (cur.length) lines.push(cur);
  return lines;
}

function chunkWords(text: string) {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const chunks: string[][] = [];
  let cur: string[] = [];
  for (const w of words) {
    cur.push(w);
    const end = /[.!?…:;]$/.test(w) || (/,$/.test(w) && cur.length >= 4);
    if (cur.length >= 6 || (end && cur.length >= 3)) {
      chunks.push(cur);
      cur = [];
    }
  }
  if (cur.length) {
    if (chunks.length && cur.length < 3) chunks[chunks.length - 1].push(...cur);
    else chunks.push(cur);
  }
  return chunks.length ? chunks : [[""]];
}

export function drawKaraoke(g: CanvasRenderingContext2D, W: number, H: number, cap: Caption, t: number) {
  const u = Math.min(W, H) / 1080;
  const vertical = H > W * 1.1;
  const fs = (vertical ? 92 : 72) * u;
  const chunks = chunkWords(cap.text);
  const weights = chunks.map((c) => c.join(" ").length + 3);
  const total = weights.reduce((a, b) => a + b, 0);
  const local = clamp((t - cap.t) / Math.max(0.1, cap.dur));
  // find chunk
  let acc = 0;
  let ci = 0;
  let cu = 0;
  for (let i = 0; i < chunks.length; i++) {
    const w = weights[i] / total;
    if (local <= acc + w || i === chunks.length - 1) {
      ci = i;
      cu = clamp((local - acc) / w);
      break;
    }
    acc += w;
  }
  const words = chunks[ci];
  const cw = words.map((w) => w.length + 1);
  const ctotal = cw.reduce((a, b) => a + b, 0);
  let aw = 0;
  let accw = 0;
  const lead = 0.05;
  for (let i = 0; i < words.length; i++) {
    const w = cw[i] / ctotal;
    if (cu - lead <= accw + w) {
      aw = i;
      break;
    }
    accw += w;
    aw = i;
  }
  const wordStart = cap.t + (acc + (weights[ci] / total) * (accw)) * cap.dur;
  const pop = clamp((t - wordStart) / 0.14);

  g.save();
  g.font = `700 ${fs}px ${FONT}`;
  g.textBaseline = "middle";
  const maxW = W * 0.86;
  const lines = wrap(g, words, maxW);
  const lh = fs * 1.2;
  const cy = vertical ? H * 0.66 : H * 0.8;
  const top = cy - ((lines.length - 1) * lh) / 2;
  const space = g.measureText(" ").width;
  // chunk transition pop
  const chunkIn = clamp((t - (cap.t + acc * cap.dur)) / 0.12);
  const baseScale = 0.94 + 0.06 * easeOutBack(clamp(chunkIn));
  g.globalAlpha = clamp((cap.t + cap.dur - t) / 0.12) * clamp((t - cap.t) / 0.06);
  let wi = 0;
  lines.forEach((ln, li) => {
    const widths = ln.map((w) => g.measureText(w).width);
    const lw = widths.reduce((a, b) => a + b, 0) + space * (ln.length - 1);
    let x = W / 2 - lw / 2;
    const y = top + li * lh;
    ln.forEach((w, k) => {
      const active = wi === aw;
      const sc = baseScale * (active ? 1 + 0.16 * Math.sin(pop * Math.PI * 0.9 + 0.3) : 1);
      const cx = x + widths[k] / 2;
      g.save();
      g.translate(cx, y);
      g.scale(sc, sc);
      g.lineJoin = "round";
      g.textAlign = "center";
      g.lineWidth = fs * 0.24;
      g.strokeStyle = "rgba(0,0,0,0.9)";
      g.shadowColor = "rgba(0,0,0,0.55)";
      g.shadowBlur = fs * 0.15;
      g.shadowOffsetY = fs * 0.07;
      g.strokeText(w, 0, 0);
      g.shadowColor = "transparent";
      g.fillStyle = active ? cap.color || "#ffe14d" : "#ffffff";
      g.fillText(w, 0, 0);
      g.restore();
      x += widths[k] + space;
      wi++;
    });
  });
  g.restore();
}

export function drawSubtitle(g: CanvasRenderingContext2D, W: number, H: number, cap: Caption, t: number) {
  const u = Math.min(W, H) / 1080;
  const vertical = H > W * 1.1;
  const fs = (vertical ? 50 : 44) * u;
  g.save();
  g.font = `600 ${fs}px ${FONT}`;
  g.textBaseline = "middle";
  g.textAlign = "center";
  const lines = wrap(g, cap.text.split(/\s+/), W * 0.82).map((l) => l.join(" "));
  const lh = fs * 1.3;
  const bw = Math.max(...lines.map((l) => g.measureText(l).width)) + fs * 1.2;
  const bh = lines.length * lh + fs * 0.5;
  const by = vertical ? H * 0.78 : H * 0.88;
  g.globalAlpha = clamp((t - cap.t) / 0.15) * clamp((cap.t + cap.dur - t) / 0.15);
  g.fillStyle = "rgba(10,12,20,0.72)";
  g.beginPath();
  g.roundRect(W / 2 - bw / 2, by - bh / 2, bw, bh, fs * 0.45);
  g.fill();
  g.fillStyle = cap.color || "#fff";
  lines.forEach((l, i) => g.fillText(l, W / 2, by - bh / 2 + fs * 0.25 + lh * (i + 0.5)));
  g.restore();
}

export function drawBubble(g: CanvasRenderingContext2D, W: number, H: number, cap: Caption, t: number, a: Anchor | null) {
  const u = Math.min(W, H) / 1080;
  const vertical = H > W * 1.1;
  const fs = (vertical ? 50 : 40) * u;
  g.save();
  g.font = `600 ${fs}px ${FONT}`;
  g.textBaseline = "middle";
  const maxTextW = Math.min(W * 0.62, 640 * u);
  const lines = wrap(g, cap.text.split(/\s+/), maxTextW).map((l) => l.join(" "));
  const lh = fs * 1.25;
  const tw = Math.max(...lines.map((l) => g.measureText(l).width));
  const pad = fs * 0.7;
  const bw = tw + pad * 2;
  const bh = lines.length * lh + pad * 1.2;
  let ax = a && a.visible ? a.x : W / 2;
  let ay = a && a.visible ? a.y : H * 0.4;
  const margin = 24 * u;
  const bx = clamp(ax - bw / 2, margin, W - bw - margin);
  const tail = fs * 0.8;
  const by = Math.max(margin, ay - tail - bh);
  ax = clamp(ax, bx + bw * 0.12, bx + bw * 0.88);
  const aIn = clamp((t - cap.t) / 0.2);
  const aOut = clamp((cap.t + cap.dur - t) / 0.2);
  const sc = easeOutBack(aIn) * smooth(aOut + 0.001);
  g.translate(ax, by + bh + tail);
  g.scale(Math.max(0.001, sc), Math.max(0.001, sc));
  g.translate(-ax, -(by + bh + tail));
  g.globalAlpha = clamp(aOut * 2);
  g.shadowColor = "rgba(0,0,0,0.35)";
  g.shadowBlur = 16 * u;
  g.shadowOffsetY = 6 * u;
  g.fillStyle = "#ffffff";
  g.beginPath();
  g.roundRect(bx, by, bw, bh, fs * 0.6);
  g.fill();
  g.beginPath();
  g.moveTo(ax - fs * 0.35, by + bh - 2);
  g.lineTo(ax, by + bh + tail);
  g.lineTo(ax + fs * 0.35, by + bh - 2);
  g.closePath();
  g.fill();
  g.shadowColor = "transparent";
  g.fillStyle = "#1c1d24";
  g.textAlign = "left";
  let remaining = Math.ceil(cap.text.length * clamp((t - cap.t) / Math.max(0.2, cap.dur * 0.55)));
  lines.forEach((l, i) => {
    const part = l.slice(0, Math.max(0, remaining));
    remaining -= l.length + 1;
    g.fillText(part, bx + pad, by + pad * 0.6 + lh * (i + 0.5));
  });
  g.restore();
}

export function drawTitle(g: CanvasRenderingContext2D, W: number, H: number, cap: Caption, t: number) {
  const u = Math.min(W, H) / 1080;
  const vertical = H > W * 1.1;
  const fs = (vertical ? 150 : 124) * u;
  g.save();
  g.font = `700 ${fs}px "Luckiest Guy", ${FONT}`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  const lines = wrap(g, cap.text.split(/\s+/), W * 0.86).map((l) => l.join(" "));
  const lh = fs * 1.05;
  const cy = vertical ? H * 0.3 : H * 0.45;
  const aIn = clamp((t - cap.t) / 0.45);
  const aOut = clamp((cap.t + cap.dur - t) / 0.35);
  const sc = easeOutBack(aIn) * (0.9 + 0.1 * aOut);
  g.globalAlpha = clamp(aOut) * clamp(aIn * 3);
  g.translate(W / 2, cy);
  g.rotate(-0.04);
  g.scale(sc, sc);
  lines.forEach((l, i) => {
    const y = (i - (lines.length - 1) / 2) * lh;
    g.lineJoin = "round";
    g.lineWidth = fs * 0.2;
    g.strokeStyle = "#3a1a08";
    g.shadowColor = "rgba(0,0,0,0.5)";
    g.shadowBlur = fs * 0.2;
    g.shadowOffsetY = fs * 0.08;
    g.strokeText(l, 0, y);
    g.shadowColor = "transparent";
    const gr = g.createLinearGradient(0, y - fs * 0.5, 0, y + fs * 0.5);
    gr.addColorStop(0, "#fff3a6");
    gr.addColorStop(0.55, cap.color || "#ffd23f");
    gr.addColorStop(1, "#ff8a1f");
    g.fillStyle = gr;
    g.fillText(l, 0, y);
  });
  g.restore();
}

export function drawEmoji(g: CanvasRenderingContext2D, W: number, H: number, e: EmojiClip, t: number, a: Anchor | null) {
  if (!a || !a.visible) return;
  const u = Math.min(W, H) / 1080;
  const aIn = clamp((t - e.t) / 0.25);
  const aOut = clamp((e.t + e.dur - t) / 0.25);
  const fs = 120 * u * e.size;
  g.save();
  g.font = `${fs}px ${EMOJI_FONT}`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  const bob = Math.sin((t - e.t) * 5) * 8 * u;
  g.translate(a.x, a.y - fs * 0.6 + bob - (1 - aIn) * 20 * u);
  const sc = easeOutBack(aIn) * smooth(aOut + 0.001);
  g.scale(sc, sc);
  g.rotate(Math.sin((t - e.t) * 4) * 0.08);
  g.globalAlpha = clamp(aOut * 2);
  g.shadowColor = "rgba(0,0,0,0.35)";
  g.shadowBlur = 12 * u;
  g.shadowOffsetY = 5 * u;
  g.fillText(e.emoji, 0, 0);
  g.restore();
}
