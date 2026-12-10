import { useCallback, useEffect, useRef, useState } from "react";
import { Engine } from "./engine/engine";
import {
  ASPECTS,
  AnimClip,
  AtmoKey,
  Caption,
  EmojiClip,
  ExprClip,
  GAITS,
  MoveClip,
  Project,
  Shot,
  actorStateAt,
  atmoAt,
  blankProject,
  defaultCam,
  projectEnd,
  sampleProject,
} from "./engine/project";
import { canEncode, download, exportMP4, exportWebM } from "./engine/exporter";
import { uid } from "./engine/util";
import { CastPanel } from "./ui/CastPanel";
import { Inspector, findClip } from "./ui/Inspector";
import { LaneKey, Timeline } from "./ui/Timeline";
import { Btn, cx } from "./ui/ui";

const LS_KEY = "blocktown-studio-project-v1";

function loadInitial(): Project {
  try {
    const s = localStorage.getItem(LS_KEY);
    if (s) {
      const p = JSON.parse(s) as Project;
      if (p && p.version === 1 && p.actors) return p;
    }
  } catch {
    /* ignore */
  }
  return sampleProject();
}

const r1 = (v: number) => Math.round(v * 10) / 10;

export default function App() {
  const [project, setProject] = useState<Project>(loadInitial);
  const projRef = useRef(project);
  const past = useRef<Project[]>([]);
  const future = useRef<Project[]>([]);
  const lastPush = useRef(0);
  const [, bump] = useState(0);

  const [time, setTime] = useState(0);
  const timeRef = useRef(0);
  const [playing, setPlaying] = useState(false);
  const playingRef = useRef(false);
  const [loop, setLoop] = useState(true);
  const loopRef = useRef(true);
  const [selId, setSelId] = useState<string | null>(null);
  const [selActor, setSelActor] = useState<string | null>(project.actors[0]?.id ?? null);
  const [pps, setPps] = useState(70);
  const [free, setFree] = useState(false);
  const [safe, setSafe] = useState(false);
  const [quality, setQuality] = useState<"draft" | "high">("high");
  const [pickActive, setPickActive] = useState(false);
  const [places, setPlaces] = useState<{ name: string; x: number; z: number; rot: number }[]>([]);
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const audioEl = useRef<HTMLAudioElement | null>(null);
  const [menu, setMenu] = useState(false);
  const [exp, setExp] = useState<null | { progress: number; label: string; error?: string; done?: boolean; scale: number; running: boolean }>(null);
  const cancelRef = useRef({ cancelled: false });
  const exportingRef = useRef(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<Engine | null>(null);
  const fitRef = useRef<() => void>(() => {});

  /* ---------------------------------------------------------------- project mutation */
  const pushHistory = useCallback((snap: Project, force = false) => {
    const now = performance.now();
    if (!force && now - lastPush.current < 500) return;
    lastPush.current = now;
    past.current.push(structuredClone(snap));
    if (past.current.length > 100) past.current.shift();
    future.current = [];
  }, []);

  const update = useCallback(
    (fn: (p: Project) => void, silent = false) => {
      const prev = projRef.current;
      const next = structuredClone(prev);
      fn(next);
      if (!silent) pushHistory(prev);
      projRef.current = next;
      setProject(next);
    },
    [pushHistory]
  );
  const beginEdit = useCallback(() => pushHistory(projRef.current, true), [pushHistory]);

  const replaceProject = useCallback((p: Project) => {
    past.current = [];
    future.current = [];
    projRef.current = p;
    setProject(p);
    setSelId(null);
    setSelActor(p.actors[0]?.id ?? null);
    timeRef.current = 0;
    setTime(0);
  }, []);

  const undo = useCallback(() => {
    const s = past.current.pop();
    if (!s) return;
    future.current.push(structuredClone(projRef.current));
    projRef.current = s;
    setProject(s);
    bump((n) => n + 1);
  }, []);
  const redo = useCallback(() => {
    const s = future.current.pop();
    if (!s) return;
    past.current.push(structuredClone(projRef.current));
    projRef.current = s;
    setProject(s);
    bump((n) => n + 1);
  }, []);

  /* ---------------------------------------------------------------- engine lifecycle */
  useEffect(() => {
    const canvas = canvasRef.current!;
    const eng = new Engine(canvas);
    engineRef.current = eng;
    (window as unknown as { __engine: Engine }).__engine = eng;
    eng.setProject(projRef.current);
    setPlaces(eng.places());
    const fonts = (document as Document & { fonts?: FontFaceSet }).fonts;
    fonts?.load("700 60px Fredoka").then(() => (eng.dirty = true)).catch(() => {});
    fonts?.load("700 60px 'Luckiest Guy'").then(() => (eng.dirty = true)).catch(() => {});

    let raf = 0;
    let last = performance.now();
    let lastUi = 0;
    const loopFn = (now: number) => {
      raf = requestAnimationFrame(loopFn);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (exportingRef.current) return;
      const dur = projRef.current.duration;
      if (playingRef.current) {
        let t = timeRef.current + dt;
        if (t >= dur) {
          if (loopRef.current) t = 0;
          else {
            t = dur - 0.001;
            playingRef.current = false;
            setPlaying(false);
          }
          const a = audioEl.current;
          if (a) a.currentTime = Math.max(0, t - projRef.current.audio.offset);
        }
        timeRef.current = t;
        eng.dirty = true;
        const a = audioEl.current;
        if (a && playingRef.current) {
          const want = t - projRef.current.audio.offset;
          if (want >= 0 && a.paused) {
            a.currentTime = want;
            a.volume = Math.min(1, projRef.current.audio.volume);
            void a.play().catch(() => {});
          } else if (!a.paused && Math.abs(a.currentTime - want) > 0.35) a.currentTime = Math.max(0, want);
        }
      } else if (audioEl.current && !audioEl.current.paused) audioEl.current.pause();
      if (eng.dirty || eng.free) eng.renderFrame(timeRef.current, { editor: !playingRef.current });
      if (now - lastUi > 45) {
        lastUi = now;
        setTime((prev) => (prev !== timeRef.current ? timeRef.current : prev));
      }
    };
    raf = requestAnimationFrame(loopFn);
    return () => {
      cancelAnimationFrame(raf);
      eng.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    const e = engineRef.current;
    if (!e) return;
    e.setProject(project);
    localStorage.setItem(LS_KEY, JSON.stringify(project));
  }, [project]);

  useEffect(() => {
    const e = engineRef.current;
    if (!e) return;
    e.editor.selectedActor = selActor;
    e.editor.selectedClip = selId;
    e.editor.showSafe = safe;
    e.dirty = true;
  }, [selActor, selId, safe, project]);

  useEffect(() => {
    engineRef.current?.setFree(free);
  }, [free]);
  useEffect(() => {
    engineRef.current?.setQuality(quality);
    fitRef.current();
  }, [quality]);
  useEffect(() => {
    playingRef.current = playing;
    const e = engineRef.current;
    if (e) e.dirty = true;
  }, [playing]);
  useEffect(() => {
    loopRef.current = loop;
  }, [loop]);

  // keep canvas fitted to the viewport
  useEffect(() => {
    const fit = () => {
      const wrap = wrapRef.current;
      const e = engineRef.current;
      const c = canvasRef.current;
      if (!wrap || !e || !c) return;
      const a = ASPECTS[projRef.current.aspect];
      const ar = a.w / a.h;
      const bw = wrap.clientWidth - 24;
      const bh = wrap.clientHeight - 24;
      let w = bw;
      let h = w / ar;
      if (h > bh) {
        h = bh;
        w = h * ar;
      }
      w = Math.max(80, Math.floor(w));
      h = Math.max(80, Math.floor(h));
      c.style.width = `${w}px`;
      c.style.height = `${h}px`;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const cap = quality === "draft" ? 800 : 1280;
      let iw = w * dpr;
      let ih = h * dpr;
      const m = Math.max(iw, ih);
      if (m > cap) {
        iw = (iw * cap) / m;
        ih = (ih * cap) / m;
      }
      e.setSize(iw, ih);
    };
    fitRef.current = fit;
    fit();
    const ro = new ResizeObserver(fit);
    if (wrapRef.current) ro.observe(wrapRef.current);
    return () => ro.disconnect();
  }, [project.aspect, quality]);

  /* ---------------------------------------------------------------- audio */
  const loadAudio = (f: File | null) => {
    audioEl.current?.pause();
    audioEl.current = null;
    setAudioFile(f);
    if (f) {
      const a = new Audio(URL.createObjectURL(f));
      a.preload = "auto";
      audioEl.current = a;
      update((p) => (p.audio.name = f.name), true);
    } else update((p) => (p.audio.name = ""), true);
  };

  /* ---------------------------------------------------------------- transport */
  const seek = useCallback((t: number) => {
    const d = projRef.current.duration;
    timeRef.current = Math.max(0, Math.min(t, d));
    setTime(timeRef.current);
    const e = engineRef.current;
    if (e) e.dirty = true;
    const a = audioEl.current;
    if (a) {
      a.pause();
    }
  }, []);
  const togglePlay = useCallback(() => {
    if (!playingRef.current && timeRef.current >= projRef.current.duration - 0.05) seek(0);
    const next = !playingRef.current;
    playingRef.current = next;
    setPlaying(next);
    if (!next) audioEl.current?.pause();
  }, [seek]);

  /* ---------------------------------------------------------------- clip operations */
  const onAdd = (lane: LaneKey, actorId?: string) => {
    const t = r1(timeRef.current);
    const p = projRef.current;
    let id = uid();
    update((q) => {
      if (lane === "camera") {
        const s: Shot = { id, t, dur: 3, ...defaultCam(), subject: selActor ?? "center", from: { angle: 25, dist: 15, height: 5 }, to: { angle: 25, dist: 15, height: 5 }, lookHeight: 4, fovFrom: 40, fovTo: 40 };
        q.shots.push(s);
      } else if (lane === "captions") {
        const c: Caption = { id, t, dur: 3, text: "Type your line here…", style: "karaoke" };
        q.captions.push(c);
      } else if (lane === "atmo") {
        const at = atmoAt(p, t);
        const k: AtmoKey = { id, t, dur: 0, hour: at.hour, fog: at.fog, weather: at.weather };
        q.atmo.push(k);
      } else {
        const a = q.actors.find((x) => x.id === actorId);
        if (!a) return;
        if (lane === "move") {
          const st = actorStateAt(a, t, q.actors);
          const m: MoveClip = { id, kind: "move", t, dur: 1.6, x: r1(st.x + Math.sin(st.heading) * 16), z: r1(st.z + Math.cos(st.heading) * 16), gait: "walk" };
          m.dur = r1(Math.max(0.5, 16 / GAITS.walk.speed));
          a.clips.push(m);
        } else if (lane === "act") a.clips.push({ id, kind: "anim", t, dur: 2.5, anim: "talk", speed: 1 } as AnimClip);
        else if (lane === "face") a.clips.push({ id, kind: "expr", t, dur: 3, expr: "happy" } as ExprClip);
        else a.clips.push({ id, kind: "emoji", t, dur: 1.6, emoji: "❗", size: 1 } as EmojiClip);
      }
    });
    setSelId(id);
    if (actorId) setSelActor(actorId);
    id = "";
  };

  const onDelete = (id: string) => {
    update((p) => {
      p.shots = p.shots.filter((x) => x.id !== id);
      p.captions = p.captions.filter((x) => x.id !== id);
      p.atmo = p.atmo.filter((x) => x.id !== id);
      p.actors.forEach((a) => (a.clips = a.clips.filter((x) => x.id !== id)));
    });
    setSelId(null);
  };
  const onDuplicate = (id: string) => {
    const nid = uid();
    update((p) => {
      const f = findClip(p, id);
      if (!f) return;
      const copy = { ...structuredClone(f.clip), id: nid };
      const d = f.type === "atmo" ? 2 : (f.clip as { dur: number }).dur;
      copy.t = r1(f.clip.t + d);
      if (f.type === "actor") f.actor.clips.push(copy as never);
      else if (f.type === "shot") p.shots.push(copy as Shot);
      else if (f.type === "caption") p.captions.push(copy as Caption);
      else p.atmo.push(copy as AtmoKey);
    });
    setSelId(nid);
  };
  const onSplit = (id: string) => {
    const t = timeRef.current;
    const nid = uid();
    update((p) => {
      const f = findClip(p, id);
      if (!f || f.type === "atmo") return;
      const c = f.clip as { t: number; dur: number };
      if (t <= c.t + 0.1 || t >= c.t + c.dur - 0.1) return;
      const copy = { ...structuredClone(f.clip), id: nid } as typeof f.clip & { t: number; dur: number };
      copy.t = t;
      copy.dur = c.t + c.dur - t;
      c.dur = t - c.t;
      if (f.type === "actor") f.actor.clips.push(copy as never);
      else if (f.type === "shot") p.shots.push(copy as Shot);
      else p.captions.push(copy as Caption);
    });
  };

  /* ---------------------------------------------------------------- picking */
  const pick = (cb: (x: number, z: number) => void) => {
    const e = engineRef.current;
    if (!e) return;
    e.pickMode = (x, z) => {
      cb(x, z);
      e.pickMode = null;
      setPickActive(false);
      e.dirty = true;
    };
    setPickActive(true);
    e.dirty = true;
  };
  const down = useRef<{ x: number; y: number } | null>(null);
  const onCanvasClick = (ev: React.MouseEvent) => {
    const e = engineRef.current;
    if (!e) return;
    if (down.current && Math.hypot(ev.clientX - down.current.x, ev.clientY - down.current.y) > 5) return;
    if (e.pickMode) {
      const g = e.pickGround(ev.clientX, ev.clientY);
      if (g) e.pickMode(g.x, g.z);
      return;
    }
    const id = e.pickActor(ev.clientX, ev.clientY);
    if (id) setSelActor(id);
  };

  /* ---------------------------------------------------------------- keyboard */
  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.code === "Space") {
        e.preventDefault();
        togglePlay();
      } else if ((e.key === "Delete" || e.key === "Backspace") && selId) {
        onDelete(selId);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        e.shiftKey ? redo() : undo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        redo();
      } else if (e.key === "Escape") {
        const en = engineRef.current;
        if (en) en.pickMode = null;
        setPickActive(false);
        setSelId(null);
      } else if (e.key === "ArrowLeft") seek(timeRef.current - (e.shiftKey ? 1 : 1 / 30));
      else if (e.key === "ArrowRight") seek(timeRef.current + (e.shiftKey ? 1 : 1 / 30));
    };
    window.addEventListener("keydown", kd);
    return () => window.removeEventListener("keydown", kd);
  });

  /* ---------------------------------------------------------------- file ops */
  const saveJson = () => download(new Blob([JSON.stringify(project, null, 2)], { type: "application/json" }), `${project.name.replace(/\W+/g, "_")}.blocktown.json`);
  const openJson = () => {
    const i = document.createElement("input");
    i.type = "file";
    i.accept = ".json,application/json";
    i.onchange = async () => {
      const f = i.files?.[0];
      if (!f) return;
      try {
        const p = JSON.parse(await f.text()) as Project;
        if (p.version === 1 && p.actors) replaceProject(p);
        else alert("That doesn't look like a Blocktown project file.");
      } catch {
        alert("Could not read that file.");
      }
    };
    i.click();
  };
  const pickAudio = () => {
    const i = document.createElement("input");
    i.type = "file";
    i.accept = "audio/*";
    i.onchange = () => loadAudio(i.files?.[0] ?? null);
    i.click();
  };

  const runExport = async (scale: number) => {
    const e = engineRef.current;
    if (!e) return;
    playingRef.current = false;
    setPlaying(false);
    cancelRef.current = { cancelled: false };
    exportingRef.current = true;
    e.editor.overlays = false;
    setExp({ progress: 0, label: "Starting…", scale, running: true });
    const opts = {
      engine: e,
      project: projRef.current,
      audio: audioFile,
      scale,
      signal: cancelRef.current,
      onProgress: (p: number, label: string) => setExp((s) => (s ? { ...s, progress: p, label } : s)),
    };
    try {
      const mp4 = canEncode();
      const blob = mp4 ? await exportMP4(opts) : await exportWebM(opts);
      download(blob, `${projRef.current.name.replace(/\W+/g, "_")}.${mp4 ? "mp4" : "webm"}`);
      setExp({ progress: 1, label: mp4 ? "Saved! Check your downloads." : "Saved as WebM (this browser has no MP4 encoder).", done: true, scale, running: false });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setExp(msg === "cancelled" ? null : { progress: 0, label: "", error: msg, scale, running: false });
    } finally {
      exportingRef.current = false;
      e.editor.overlays = true;
      fitRef.current();
      e.dirty = true;
    }
  };

  const snapshot = () => {
    const e = engineRef.current;
    if (!e) return;
    const a = ASPECTS[project.aspect];
    e.setSize(a.w, a.h);
    e.renderFrame(timeRef.current, { exporting: true });
    e.canvas.toBlob((b) => {
      if (b) download(b, `${project.name.replace(/\W+/g, "_")}_${timeRef.current.toFixed(1)}s.png`);
      fitRef.current();
      e.dirty = true;
    }, "image/png");
  };

  const selClip = findClip(project, selId);
  void selClip;

  return (
    <div className="h-screen w-screen flex flex-col bg-[#080b17] text-slate-100 overflow-hidden" style={{ fontFamily: "Inter, system-ui, sans-serif" }}>
      {/* header */}
      <header className="h-12 shrink-0 flex items-center gap-2 px-3 border-b border-white/10 bg-gradient-to-b from-[#121830] to-[#0c1122]">
        <div className="flex items-center gap-2 mr-2">
          <div className="w-7 h-7 rounded-md bg-gradient-to-br from-sky-400 to-fuchsia-500 grid place-items-center text-sm shadow-lg">🧱</div>
          <div className="leading-tight">
            <div className="text-sm font-extrabold tracking-tight">BLOCKTOWN <span className="text-sky-300">STUDIO</span></div>
            <div className="text-[9px] uppercase tracking-[0.2em] text-slate-500">Roblox-style animation engine</div>
          </div>
        </div>
        <div className="relative">
          <Btn onClick={() => setMenu((m) => !m)}>📁 Project ▾</Btn>
          {menu && (
            <div className="absolute z-50 top-9 left-0 w-56 rounded-xl border border-white/15 bg-[#12182b] shadow-2xl p-1.5 flex flex-col gap-0.5" onMouseLeave={() => setMenu(false)}>
              {[
                ["✨ New blank short", () => replaceProject(blankProject())],
                ["🏘 Load “In This Town” demo", () => replaceProject(sampleProject())],
                ["📂 Open project file…", openJson],
                ["💾 Save project file", saveJson],
              ].map(([l, f]) => (
                <button
                  key={l as string}
                  className="text-left text-xs px-3 py-2 rounded-lg hover:bg-white/10"
                  onClick={() => {
                    setMenu(false);
                    (f as () => void)();
                  }}
                >
                  {l as string}
                </button>
              ))}
            </div>
          )}
        </div>
        <Btn onClick={undo} title="Undo (Ctrl+Z)">↶</Btn>
        <Btn onClick={redo} title="Redo (Ctrl+Y)">↷</Btn>
        <div className="flex items-center gap-1 ml-2 rounded-lg bg-white/5 p-0.5">
          {(Object.keys(ASPECTS) as (keyof typeof ASPECTS)[]).map((k) => (
            <button
              key={k}
              title={ASPECTS[k].label}
              onClick={() => update((p) => (p.aspect = k))}
              className={cx("px-2 py-1 rounded-md text-[11px] font-bold", project.aspect === k ? "bg-sky-500 text-white" : "text-slate-400 hover:text-white")}
            >
              {k}
            </button>
          ))}
        </div>
        <div className="flex-1" />
        <Btn onClick={pickAudio} title="Add voice-over / music">🎵 {audioFile ? audioFile.name.slice(0, 16) : project.audio.name ? "Re-attach audio" : "Add audio"}</Btn>
        {audioFile && <Btn tone="ghost" onClick={() => loadAudio(null)}>✕</Btn>}
        <Btn onClick={snapshot} title="Save the current frame as PNG (thumbnail)">📸 Thumbnail</Btn>
        <Btn tone="primary" className="!px-4 !py-2 !text-sm" onClick={() => setExp({ progress: 0, label: "", scale: 1, running: false })}>
          🎬 Export video
        </Btn>
      </header>

      <div className="flex-1 min-h-0 flex">
        {/* left */}
        <aside className="w-[290px] shrink-0 border-r border-white/10 bg-[#0d1224]">
          <CastPanel
            project={project}
            selected={selActor}
            setSelected={setSelActor}
            update={update}
            places={places}
            pick={pick}
            addActorAt={() => ({ x: (project.actors.length % 5) * 8 - 16, z: 14 })}
          />
        </aside>

        {/* center */}
        <main className="flex-1 min-w-0 flex flex-col bg-[radial-gradient(ellipse_at_center,#161d38,#080b17)]">
          <div className="flex items-center gap-2 px-3 py-1.5 text-xs">
            <Btn active={free} onClick={() => setFree((f) => !f)} title="Look around the world freely (drag = orbit, wheel = zoom, right-drag = pan)">
              🧭 Free cam
            </Btn>
            <Btn active={safe} onClick={() => setSafe((s) => !s)} title="Show Shorts UI safe zones">▭ Safe zones</Btn>
            <Btn active={quality === "draft"} onClick={() => setQuality(quality === "draft" ? "high" : "draft")} title="Lower preview quality for slower computers">⚡ Fast preview</Btn>
            <span className="text-slate-500 ml-2 hidden xl:inline">
              {free ? "Free cam — export always uses your camera shots" : "Director view — click a character to select"}
            </span>
          </div>
          <div ref={wrapRef} className="flex-1 min-h-0 grid place-items-center relative">
            <canvas
              ref={canvasRef}
              onPointerDown={(e) => (down.current = { x: e.clientX, y: e.clientY })}
              onClick={onCanvasClick}
              className={cx("rounded-xl shadow-[0_20px_80px_rgba(0,0,0,0.7)] ring-1 ring-white/10 bg-black", pickActive ? "cursor-crosshair" : free ? "cursor-grab" : "cursor-pointer")}
            />
          </div>
          {/* transport */}
          <div className="flex items-center justify-center gap-2 py-2 border-t border-white/10 bg-[#0b0f1f]">
            <Btn onClick={() => seek(0)} title="Start">⏮</Btn>
            <Btn onClick={() => seek(timeRef.current - 1)}>−1s</Btn>
            <Btn tone="primary" className="!px-6 !text-sm" onClick={togglePlay}>
              {playing ? "⏸ Pause" : "▶ Play"}
            </Btn>
            <Btn onClick={() => seek(timeRef.current + 1)}>+1s</Btn>
            <Btn onClick={() => seek(projectEnd(project))} title="End of content">⏭</Btn>
            <Btn active={loop} onClick={() => setLoop((l) => !l)}>🔁 Loop</Btn>
            <span className="ml-3 text-[11px] text-slate-500">Space = play · ←/→ = frame · Del = delete block</span>
          </div>
        </main>

        {/* right */}
        <aside className="w-[330px] shrink-0 border-l border-white/10 bg-[#0d1224]">
          <Inspector project={project} selId={selId} update={update} places={places} pick={pick} onDelete={onDelete} onDuplicate={onDuplicate} onSplit={onSplit} time={time} />
        </aside>
      </div>

      <div className="h-[262px] shrink-0">
        <Timeline
          project={project}
          time={time}
          playing={playing}
          selId={selId}
          onSelect={setSelId}
          onSeek={seek}
          update={update}
          beginEdit={beginEdit}
          pps={pps}
          setPps={setPps}
          selectedActor={selActor}
          setSelectedActor={setSelActor}
          onAdd={onAdd}
        />
      </div>

      {exp && (
        <div className="fixed inset-0 z-[100] bg-black/70 backdrop-blur-sm grid place-items-center">
          <div className="w-[460px] rounded-2xl border border-white/15 bg-[#12182b] p-6 shadow-2xl">
            <h3 className="text-lg font-extrabold mb-1">🎬 Export video</h3>
            <p className="text-xs text-slate-400 mb-4">
              {ASPECTS[project.aspect].label} · {project.aspect} · {project.duration}s · {project.fps}fps ·{" "}
              {canEncode() ? "H.264 MP4 (frame-perfect, offline render)" : "WebM real-time fallback"}
            </p>
            {!exp.running && !exp.done && !exp.error && (
              <>
                <div className="flex gap-2 mb-4">
                  {[
                    [1, `Full (${ASPECTS[project.aspect].w}×${ASPECTS[project.aspect].h})`],
                    [0.667, "Fast (720p class)"],
                  ].map(([s, l]) => (
                    <Btn key={String(s)} active={exp.scale === s} className="flex-1 !py-2" onClick={() => setExp({ ...exp, scale: s as number })}>
                      {l as string}
                    </Btn>
                  ))}
                </div>
                {audioFile && <p className="text-[11px] text-emerald-300 mb-3">🎵 Audio “{audioFile.name}” will be mixed in.</p>}
                <div className="flex gap-2 justify-end">
                  <Btn onClick={() => setExp(null)}>Close</Btn>
                  <Btn tone="primary" onClick={() => runExport(exp.scale)}>Start export</Btn>
                </div>
              </>
            )}
            {exp.running && (
              <>
                <div className="h-3 rounded-full bg-white/10 overflow-hidden mb-2">
                  <div className="h-full bg-gradient-to-r from-sky-400 to-fuchsia-500 transition-all" style={{ width: `${Math.round(exp.progress * 100)}%` }} />
                </div>
                <p className="text-xs text-slate-300 mb-4">{exp.label}</p>
                <div className="flex justify-end">
                  <Btn tone="danger" onClick={() => (cancelRef.current.cancelled = true)}>Cancel</Btn>
                </div>
              </>
            )}
            {exp.done && (
              <>
                <p className="text-sm text-emerald-300 mb-4">{exp.label}</p>
                <div className="flex justify-end"><Btn tone="primary" onClick={() => setExp(null)}>Done</Btn></div>
              </>
            )}
            {exp.error && (
              <>
                <p className="text-sm text-rose-300 mb-4">Export failed: {exp.error}</p>
                <div className="flex justify-end"><Btn onClick={() => setExp(null)}>Close</Btn></div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
