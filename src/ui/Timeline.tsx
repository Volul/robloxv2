import { useEffect, useMemo, useRef } from "react";
import { ANIMS, EXPRS, Project } from "../engine/project";
import { fmtHour, fmtTime } from "../engine/util";
import { findClip } from "./Inspector";
import { cx } from "./ui";

export type LaneKey = "camera" | "captions" | "atmo" | "move" | "act" | "face" | "fx";

interface Lane {
  key: LaneKey;
  label: string;
  actorId?: string;
  head?: string;
}

const LANE_H = 28;
const LABEL_W = 138;

const KIND_COLOR: Record<string, string> = {
  shot: "from-violet-400 to-violet-600",
  caption: "from-pink-400 to-pink-600",
  atmo: "from-amber-300 to-amber-500",
  move: "from-sky-400 to-sky-600",
  turn: "from-cyan-400 to-cyan-600",
  anim: "from-emerald-400 to-emerald-600",
  expr: "from-orange-400 to-orange-600",
  emoji: "from-yellow-300 to-yellow-500",
};

export function Timeline({
  project,
  time,
  playing,
  selId,
  onSelect,
  onSeek,
  update,
  beginEdit,
  pps,
  setPps,
  selectedActor,
  setSelectedActor,
  onAdd,
}: {
  project: Project;
  time: number;
  playing: boolean;
  selId: string | null;
  onSelect: (id: string | null) => void;
  onSeek: (t: number) => void;
  update: (fn: (p: Project) => void, silent?: boolean) => void;
  beginEdit: () => void;
  pps: number;
  setPps: (n: number) => void;
  selectedActor: string | null;
  setSelectedActor: (id: string | null) => void;
  onAdd: (lane: LaneKey, actorId?: string) => void;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const total = Math.max(project.duration + 4, 10);
  const width = total * pps;

  const lanes = useMemo(() => {
    const l: Lane[] = [
      { key: "camera", label: "🎥 Camera" },
      { key: "captions", label: "💬 Captions" },
      { key: "atmo", label: "🌤 Sky & Weather" },
    ];
    for (const a of project.actors) {
      l.push({ key: "move", label: "Move / Turn", actorId: a.id, head: a.name });
      l.push({ key: "act", label: "Action", actorId: a.id });
      l.push({ key: "face", label: "Expression", actorId: a.id });
      l.push({ key: "fx", label: "Emoji", actorId: a.id });
    }
    return l;
  }, [project.actors]);

  useEffect(() => {
    const s = scroller.current;
    if (!s || !playing) return;
    const x = time * pps;
    if (x < s.scrollLeft || x > s.scrollLeft + s.clientWidth - LABEL_W - 40) s.scrollLeft = Math.max(0, x - 80);
  }, [time, playing, pps]);

  const clipsFor = (lane: Lane): { id: string; t: number; dur: number; kind: string; label: string }[] => {
    if (lane.key === "camera")
      return project.shots.map((s) => ({
        id: s.id,
        t: s.t,
        dur: s.dur,
        kind: "shot",
        label: `${s.subject === "center" ? "Group" : s.subject === "point" ? "Point" : project.actors.find((a) => a.id === s.subject)?.name ?? "?"} · ${Math.round(s.fovFrom)}°`,
      }));
    if (lane.key === "captions")
      return project.captions.map((c) => ({ id: c.id, t: c.t, dur: c.dur, kind: "caption", label: `${c.style === "bubble" ? "💬 " : c.style === "title" ? "🔠 " : ""}${c.text}` }));
    if (lane.key === "atmo") return project.atmo.map((k) => ({ id: k.id, t: k.t, dur: 0, kind: "atmo", label: fmtHour(k.hour) + (k.weather !== "none" ? ` · ${k.weather}` : "") }));
    const a = project.actors.find((q) => q.id === lane.actorId);
    if (!a) return [];
    const kinds = lane.key === "move" ? ["move", "turn"] : lane.key === "act" ? ["anim"] : lane.key === "face" ? ["expr"] : ["emoji"];
    return a.clips
      .filter((c) => kinds.includes(c.kind))
      .map((c) => ({
        id: c.id,
        t: c.t,
        dur: c.dur,
        kind: c.kind,
        label:
          c.kind === "move"
            ? `➜ ${c.gait}`
            : c.kind === "turn"
              ? "↻ turn"
              : c.kind === "anim"
                ? `${ANIMS.find((x) => x.id === c.anim)?.emoji ?? ""} ${c.anim}`
                : c.kind === "expr"
                  ? `${EXPRS.find((x) => x.id === c.expr)?.emoji ?? ""} ${c.expr}`
                  : c.emoji,
      }));
  };

  const drag = (e: React.PointerEvent, id: string, mode: "move" | "resize") => {
    e.stopPropagation();
    onSelect(id);
    const f = findClip(project, id);
    if (!f) return;
    if (f.type === "actor") setSelectedActor(f.actor.id);
    beginEdit();
    const x0 = e.clientX;
    const t0 = f.clip.t;
    const d0 = f.type === "atmo" ? 0 : (f.clip as { dur: number }).dur;
    let moved = false;
    const mv = (ev: PointerEvent) => {
      const dx = (ev.clientX - x0) / pps;
      if (Math.abs(ev.clientX - x0) > 2) moved = true;
      if (!moved) return;
      const snap = (v: number) => Math.round(v * 20) / 20;
      update((p) => {
        const ff = findClip(p, id);
        if (!ff) return;
        if (mode === "move") ff.clip.t = Math.max(0, snap(t0 + dx));
        else if (ff.type !== "atmo") (ff.clip as { dur: number }).dur = Math.max(0.1, snap(d0 + dx));
      }, true);
    };
    const up = () => {
      window.removeEventListener("pointermove", mv);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", mv);
    window.addEventListener("pointerup", up);
  };

  const scrub = (e: React.PointerEvent) => {
    const el = e.currentTarget as HTMLElement;
    const calc = (cx: number) => Math.max(0, (cx - el.getBoundingClientRect().left) / pps);
    onSeek(calc(e.clientX));
    const mv = (ev: PointerEvent) => onSeek(calc(ev.clientX));
    const up = () => {
      window.removeEventListener("pointermove", mv);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", mv);
    window.addEventListener("pointerup", up);
  };

  const ticks: number[] = [];
  const stepS = pps >= 90 ? 1 : pps >= 45 ? 2 : 5;
  for (let t = 0; t <= total; t += stepS) ticks.push(t);

  return (
    <div className="flex flex-col h-full bg-[#0c1020] border-t border-white/10">
      <div className="flex items-center gap-3 px-3 py-1 border-b border-white/10 text-[11px] text-slate-400">
        <span className="font-semibold text-slate-200">Timeline</span>
        <span className="font-mono text-sky-300">{fmtTime(time)}</span>
        <span>/ {fmtTime(project.duration)}</span>
        <div className="flex-1" />
        <span>Zoom</span>
        <input type="range" min={20} max={220} value={pps} onChange={(e) => setPps(parseInt(e.target.value))} className="w-32 accent-sky-400" />
      </div>
      <div ref={scroller} className="flex-1 overflow-auto relative" onWheel={(e) => e.shiftKey && setPps(Math.max(20, Math.min(220, pps - e.deltaY * 0.1)))}>
        <div style={{ width: width + LABEL_W, minHeight: "100%" }} className="relative">
          {/* ruler */}
          <div className="flex sticky top-0 z-30 bg-[#0c1020]" style={{ height: 24 }}>
            <div style={{ width: LABEL_W }} className="sticky left-0 z-40 bg-[#0c1020] border-r border-white/10" />
            <div className="relative cursor-pointer border-b border-white/10" style={{ width }} onPointerDown={scrub}>
              {ticks.map((t) => (
                <div key={t} className="absolute top-0 h-full border-l border-white/15 text-[10px] text-slate-500 pl-1 pt-1 pointer-events-none" style={{ left: t * pps }}>
                  {t}s
                </div>
              ))}
              <div className="absolute top-0 bottom-0 bg-sky-500/10 pointer-events-none" style={{ left: project.duration * pps, width: 3000 }} />
            </div>
          </div>
          {lanes.map((lane, i) => {
            const clips = clipsFor(lane);
            const isActorStart = lane.head !== undefined;
            return (
              <div key={i}>
                {isActorStart && (
                  <div className="flex" style={{ height: 20 }}>
                    <div
                      style={{ width: LABEL_W }}
                      onClick={() => setSelectedActor(lane.actorId!)}
                      className={cx(
                        "sticky left-0 z-20 px-2 text-[11px] font-bold flex items-center gap-1 cursor-pointer border-r border-white/10",
                        selectedActor === lane.actorId ? "bg-sky-900/80 text-sky-200" : "bg-[#151b30] text-slate-300"
                      )}
                    >
                      🧍 {lane.head}
                    </div>
                    <div className="bg-[#151b30]/80" style={{ width }} />
                  </div>
                )}
                <div className="flex border-b border-white/5" style={{ height: LANE_H }}>
                  <div style={{ width: LABEL_W }} className="sticky left-0 z-20 bg-[#10162a] border-r border-white/10 flex items-center justify-between px-2 text-[11px] text-slate-300">
                    <span className="truncate">{lane.label}</span>
                    <button
                      className="w-5 h-5 rounded bg-white/10 hover:bg-sky-500 text-white text-xs leading-none"
                      title="Add at playhead"
                      onClick={() => onAdd(lane.key, lane.actorId)}
                    >
                      +
                    </button>
                  </div>
                  <div
                    className={cx("relative", i % 2 ? "bg-white/[0.015]" : "")}
                    style={{ width }}
                    onPointerDown={(e) => {
                      onSelect(null);
                      if (lane.actorId) setSelectedActor(lane.actorId);
                      scrub(e);
                    }}
                  >
                    {clips.map((c) => {
                      const sel = c.id === selId;
                      if (c.kind === "atmo")
                        return (
                          <div
                            key={c.id}
                            onPointerDown={(e) => drag(e, c.id, "move")}
                            className={cx("absolute top-1 h-5 px-2 rounded-full text-[10px] font-semibold text-amber-950 bg-gradient-to-b flex items-center whitespace-nowrap cursor-grab", KIND_COLOR.atmo, sel && "ring-2 ring-white")}
                            style={{ left: c.t * pps - 6 }}
                          >
                            ◆ {c.label}
                          </div>
                        );
                      return (
                        <div
                          key={c.id}
                          onPointerDown={(e) => drag(e, c.id, "move")}
                          className={cx(
                            "absolute top-1 h-5 rounded-md bg-gradient-to-b text-[10px] font-semibold text-white/95 flex items-center px-1.5 overflow-hidden whitespace-nowrap cursor-grab shadow",
                            KIND_COLOR[c.kind],
                            sel && "ring-2 ring-white z-10"
                          )}
                          style={{ left: c.t * pps, width: Math.max(10, c.dur * pps - 1) }}
                        >
                          <span className="truncate pointer-events-none">{c.label}</span>
                          <div className="absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize bg-black/25 hover:bg-white/40" onPointerDown={(e) => drag(e, c.id, "resize")} />
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })}
          {/* playhead */}
          <div className="absolute top-0 bottom-0 w-px bg-rose-500 z-30 pointer-events-none" style={{ left: LABEL_W + time * pps }}>
            <div className="absolute -top-0 -left-[6px] w-3 h-3 bg-rose-500 rounded-b-sm" />
          </div>
        </div>
      </div>
    </div>
  );
}
