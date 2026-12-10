import { ArrayBufferTarget, Muxer } from "mp4-muxer";
import { Engine } from "./engine";
import { ASPECTS, Project } from "./project";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export interface ExportOpts {
  engine: Engine;
  project: Project;
  audio: File | null;
  onProgress: (p: number, label: string) => void;
  signal: { cancelled: boolean };
  scale?: number; // 1 = full (1080p class), 0.667 = 720p class
}

export const canEncode = () => typeof VideoEncoder !== "undefined" && typeof VideoFrame !== "undefined";

async function pickVideoCodec(w: number, h: number, fps: number, bitrate: number) {
  for (const codec of ["avc1.640034", "avc1.640033", "avc1.640028", "avc1.4d0028", "avc1.42001f"]) {
    try {
      const cfg = { codec, width: w, height: h, bitrate, framerate: fps };
      const r = await VideoEncoder.isConfigSupported(cfg);
      if (r.supported) return cfg;
    } catch {
      /* next */
    }
  }
  return null;
}

async function decodeAudio(file: File, duration: number, offset: number, volume: number) {
  const ctx = new AudioContext({ sampleRate: 48000 });
  const buf = await ctx.decodeAudioData(await file.arrayBuffer());
  await ctx.close();
  const sr = 48000;
  const total = Math.ceil(duration * sr);
  const L = new Float32Array(total);
  const R = new Float32Array(total);
  const c0 = buf.getChannelData(0);
  const c1 = buf.numberOfChannels > 1 ? buf.getChannelData(1) : c0;
  const startIdx = Math.round(offset * sr);
  const fade = sr * 1.0;
  for (let i = 0; i < total; i++) {
    const src = i - startIdx;
    if (src < 0 || src >= c0.length) continue;
    const g = volume * Math.min(1, (total - i) / fade);
    L[i] = c0[src] * g;
    R[i] = c1[src] * g;
  }
  return { L, R, sr };
}

export async function exportMP4(o: ExportOpts): Promise<Blob> {
  const { engine, project, onProgress, signal } = o;
  const a = ASPECTS[project.aspect];
  const sc = o.scale ?? 1;
  const w = Math.round((a.w * sc) / 2) * 2;
  const h = Math.round((a.h * sc) / 2) * 2;
  const fps = project.fps;
  const bitrate = Math.round(18_000_000 * sc * sc * (fps / 30) ** 0.6);
  const cfg = await pickVideoCodec(w, h, fps, bitrate);
  if (!cfg) throw new Error("This browser can't encode H.264 video. Try Chrome or Edge, or use the WebM fallback.");

  let audio: Awaited<ReturnType<typeof decodeAudio>> | null = null;
  if (o.audio) {
    onProgress(0, "Decoding audio…");
    try {
      audio = await decodeAudio(o.audio, project.duration, project.audio.offset, project.audio.volume);
    } catch {
      audio = null;
    }
  }
  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: { codec: "avc", width: w, height: h },
    audio: audio ? { codec: "aac", numberOfChannels: 2, sampleRate: 48000 } : undefined,
    fastStart: "in-memory",
  });
  let err: unknown = null;
  const venc = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (e) => (err = e),
  });
  venc.configure(cfg);

  engine.setSize(w, h);
  const frames = Math.ceil(project.duration * fps);
  for (let i = 0; i < frames; i++) {
    if (signal.cancelled) {
      venc.close();
      throw new Error("cancelled");
    }
    if (err) throw err;
    engine.renderFrame(i / fps, { exporting: true });
    const frame = new VideoFrame(engine.canvas, { timestamp: Math.round((i * 1e6) / fps), duration: Math.round(1e6 / fps) });
    venc.encode(frame, { keyFrame: i % (fps * 2) === 0 });
    frame.close();
    while (venc.encodeQueueSize > 6) await sleep(2);
    if (i % 3 === 0) {
      onProgress((i / frames) * (audio ? 0.92 : 0.97), `Rendering frame ${i + 1} / ${frames}`);
      await sleep(0);
    }
  }
  await venc.flush();
  venc.close();

  if (audio) {
    onProgress(0.93, "Encoding audio…");
    const aenc = new AudioEncoder({
      output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
      error: (e) => (err = e),
    });
    aenc.configure({ codec: "mp4a.40.2", sampleRate: 48000, numberOfChannels: 2, bitrate: 192000 });
    const step = 48000;
    for (let s = 0; s < audio.L.length; s += step) {
      const n = Math.min(step, audio.L.length - s);
      const data = new Float32Array(n * 2);
      data.set(audio.L.subarray(s, s + n), 0);
      data.set(audio.R.subarray(s, s + n), n);
      const ad = new AudioData({ format: "f32-planar", sampleRate: 48000, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round((s / 48000) * 1e6), data });
      aenc.encode(ad);
      ad.close();
    }
    await aenc.flush();
    aenc.close();
  }
  if (err) throw err;
  muxer.finalize();
  onProgress(1, "Done");
  return new Blob([target.buffer], { type: "video/mp4" });
}

/** Real-time WebM fallback (no audio) for browsers without WebCodecs */
export async function exportWebM(o: ExportOpts): Promise<Blob> {
  const { engine, project, onProgress, signal } = o;
  const a = ASPECTS[project.aspect];
  const sc = (o.scale ?? 1) * 0.667;
  const w = Math.round((a.w * sc) / 2) * 2;
  const h = Math.round((a.h * sc) / 2) * 2;
  engine.setSize(w, h);
  const stream = engine.canvas.captureStream(project.fps);
  const mime = MediaRecorder.isTypeSupported("video/webm;codecs=vp9") ? "video/webm;codecs=vp9" : "video/webm";
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 10_000_000 });
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const done = new Promise<void>((r) => (rec.onstop = () => r()));
  rec.start(250);
  const t0 = performance.now();
  while (!signal.cancelled) {
    const t = (performance.now() - t0) / 1000;
    if (t >= project.duration) break;
    engine.renderFrame(t, { exporting: true });
    onProgress(t / project.duration, `Recording ${t.toFixed(1)}s / ${project.duration}s (real-time)`);
    await new Promise((r) => requestAnimationFrame(r));
  }
  rec.stop();
  await done;
  if (signal.cancelled) throw new Error("cancelled");
  return new Blob(chunks, { type: "video/webm" });
}

export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
