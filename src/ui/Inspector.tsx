import {
  ANIMS,
  Actor,
  ActorClip,
  AtmoKey,
  Caption,
  CamRel,
  EXPRS,
  GAITS,
  GradeId,
  Project,
  Shot,
  Weather,
  actorPosAt,
  projectEnd,
} from "../engine/project";
import { Place } from "../engine/world";
import { fmtHour } from "../engine/util";
import { Btn, Num, Row, Sel, Section, Slider, cx } from "./ui";

export type Found =
  | { type: "actor"; actor: Actor; clip: ActorClip }
  | { type: "shot"; clip: Shot }
  | { type: "caption"; clip: Caption }
  | { type: "atmo"; clip: AtmoKey };

export function findClip(p: Project, id: string | null): Found | null {
  if (!id) return null;
  for (const a of p.actors) {
    const c = a.clips.find((x) => x.id === id);
    if (c) return { type: "actor", actor: a, clip: c };
  }
  const s = p.shots.find((x) => x.id === id);
  if (s) return { type: "shot", clip: s };
  const c = p.captions.find((x) => x.id === id);
  if (c) return { type: "caption", clip: c };
  const k = p.atmo.find((x) => x.id === id);
  if (k) return { type: "atmo", clip: k };
  return null;
}

const EMOJIS = ["❗", "❓", "❤️", "💤", "💢", "✨", "😂", "💀", "🎵", "💡", "💬", "😱", "🔥", "⭐", "👀", "💔"];

const SHOT_PRESETS: { name: string; from: CamRel; to: CamRel; look: number; f0: number; f1: number }[] = [
  { name: "Close-up", from: { angle: 15, dist: 9, height: 4.6 }, to: { angle: 15, dist: 9, height: 4.6 }, look: 4.6, f0: 32, f1: 32 },
  { name: "Medium", from: { angle: 25, dist: 15, height: 5 }, to: { angle: 25, dist: 15, height: 5 }, look: 3.8, f0: 40, f1: 40 },
  { name: "Wide", from: { angle: 30, dist: 40, height: 11 }, to: { angle: 30, dist: 40, height: 11 }, look: 3, f0: 45, f1: 45 },
  { name: "Push in", from: { angle: 20, dist: 18, height: 5.5 }, to: { angle: 12, dist: 8, height: 4.6 }, look: 4.4, f0: 38, f1: 30 },
  { name: "Pull out", from: { angle: 12, dist: 8, height: 4.6 }, to: { angle: 25, dist: 26, height: 8 }, look: 4, f0: 30, f1: 42 },
  { name: "Orbit", from: { angle: 0, dist: 17, height: 5.5 }, to: { angle: 140, dist: 17, height: 5.5 }, look: 4, f0: 40, f1: 40 },
  { name: "Crane up", from: { angle: 20, dist: 30, height: 5 }, to: { angle: 30, dist: 62, height: 44 }, look: 2, f0: 44, f1: 48 },
  { name: "Low hero", from: { angle: 18, dist: 12, height: 1.4 }, to: { angle: 30, dist: 9, height: 2.2 }, look: 5, f0: 38, f1: 34 },
  { name: "Follow behind", from: { angle: 180, dist: 15, height: 5 }, to: { angle: 180, dist: 15, height: 5 }, look: 4, f0: 44, f1: 44 },
  { name: "Top-down", from: { angle: 0, dist: 6, height: 70 }, to: { angle: 40, dist: 6, height: 70 }, look: 0, f0: 50, f1: 50 },
];

const ATMO_PRESETS = [
  ["🌅 Sunrise", 6.5],
  ["☀️ Morning", 9],
  ["🌞 Noon", 12],
  ["🌇 Golden", 17.2],
  ["🌆 Sunset", 18.4],
  ["🌃 Dusk", 19.8],
  ["🌙 Night", 22],
] as const;

export function Inspector({
  project,
  selId,
  update,
  places,
  pick,
  onDelete,
  onDuplicate,
  onSplit,
  time,
}: {
  project: Project;
  selId: string | null;
  update: (fn: (p: Project) => void, silent?: boolean) => void;
  places: Place[];
  pick: (cb: (x: number, z: number) => void) => void;
  onDelete: (id: string) => void;
  onDuplicate: (id: string) => void;
  onSplit: (id: string) => void;
  time: number;
}) {
  const f = findClip(project, selId);
  if (!f) return <ProjectSettings project={project} update={update} />;
  const id = f.clip.id;
  const patch = (o: Record<string, unknown>) =>
    update((p) => {
      const ff = findClip(p, id);
      if (ff) Object.assign(ff.clip, o);
    });
  const title = f.type === "actor" ? `${f.actor.name} · ${f.clip.kind}` : f.type === "shot" ? "Camera shot" : f.type === "caption" ? "Caption" : "Atmosphere key";
  const timing = (
    <>
      <Row label="Start (s)">
        <Num value={f.clip.t} min={0} onChange={(v) => patch({ t: Math.max(0, v) })} />
        <Btn onClick={() => patch({ t: Math.round(time * 100) / 100 })} title="Set to playhead">
          ⇤ now
        </Btn>
      </Row>
      {f.type !== "atmo" && (
        <Row label="Length (s)">
          <Num value={f.clip.dur} min={0.1} onChange={(v) => patch({ dur: Math.max(0.1, v) })} />
        </Row>
      )}
    </>
  );
  return (
    <div className="h-full overflow-y-auto">
      <Section
        title={title}
        right={
          <div className="flex gap-1">
            <Btn onClick={() => onDuplicate(id)}>⧉</Btn>
            {f.type !== "atmo" && <Btn onClick={() => onSplit(id)} title="Split at playhead">✂</Btn>}
            <Btn tone="danger" onClick={() => onDelete(id)}>🗑</Btn>
          </div>
        }
      >
        {timing}
      </Section>

      {f.type === "actor" && f.clip.kind === "move" && (() => {
        const c = f.clip;
        const start = actorPosAt({ ...f.actor, clips: f.actor.clips.filter((q) => q.t < c.t && q.id !== c.id) }, c.t);
        const dist = Math.hypot(c.x - start.x, c.z - start.z);
        return (
          <Section title="Walk to">
            <Row label="Target X/Z">
              <Num value={c.x} onChange={(v) => patch({ x: v })} />
              <Num value={c.z} onChange={(v) => patch({ z: v })} />
            </Row>
            <Row label="">
              <Btn tone="primary" onClick={() => pick((x, z) => patch({ x, z }))}>📍 Pick on map</Btn>
            </Row>
            <Row label="Place">
              <Sel
                value=""
                options={[{ value: "", label: "Go to a place…" }, ...places.map((p) => ({ value: p.name, label: p.name }))]}
                onChange={(v) => {
                  const pl = places.find((p) => p.name === v);
                  if (pl) patch({ x: pl.x, z: pl.z });
                }}
              />
            </Row>
            <Row label="Gait">
              <Sel value={c.gait} options={Object.entries(GAITS).map(([k, g]) => ({ value: k as keyof typeof GAITS, label: g.label }))} onChange={(v) => patch({ gait: v })} />
            </Row>
            <p className="text-[11px] text-slate-400 mt-1">
              Distance {dist.toFixed(1)} · speed {(dist / Math.max(0.1, c.dur)).toFixed(1)} studs/s
            </p>
            <div className="flex gap-1 mt-1.5">
              <Btn onClick={() => patch({ dur: Math.max(0.3, dist / GAITS[c.gait].speed) })}>Auto length ({GAITS[c.gait].label})</Btn>
            </div>
          </Section>
        );
      })()}

      {f.type === "actor" && f.clip.kind === "turn" && (() => {
        const c = f.clip;
        return (
          <Section title="Turn to face">
            <Row label="Mode">
              <Sel
                value={c.mode}
                options={[
                  { value: "actor", label: "A character" },
                  { value: "point", label: "A point" },
                  { value: "angle", label: "An angle" },
                ]}
                onChange={(v) => patch({ mode: v })}
              />
            </Row>
            {c.mode === "actor" && (
              <Row label="Who">
                <Sel
                  value={c.actor ?? ""}
                  options={[{ value: "", label: "— choose —" }, ...project.actors.filter((a) => a.id !== (f as { actor: Actor }).actor.id).map((a) => ({ value: a.id, label: a.name }))]}
                  onChange={(v) => patch({ actor: v })}
                />
              </Row>
            )}
            {c.mode === "point" && (
              <>
                <Row label="X/Z">
                  <Num value={c.x ?? 0} onChange={(v) => patch({ x: v })} />
                  <Num value={c.z ?? 0} onChange={(v) => patch({ z: v })} />
                </Row>
                <Row label="">
                  <Btn onClick={() => pick((x, z) => patch({ x, z }))}>📍 Pick on map</Btn>
                </Row>
              </>
            )}
            {c.mode === "angle" && (
              <Row label="Angle°">
                <Num value={c.angle} step={5} onChange={(v) => patch({ angle: v })} />
              </Row>
            )}
          </Section>
        );
      })()}

      {f.type === "actor" && f.clip.kind === "anim" && (() => {
        const c = f.clip;
        return (
          <Section title="Animation">
            <div className="grid grid-cols-3 gap-1">
              {ANIMS.map((a) => (
                <Btn key={a.id} active={c.anim === a.id} onClick={() => patch({ anim: a.id })}>
                  {a.emoji} {a.label}
                </Btn>
              ))}
            </div>
            <Row label="Speed">
              <Slider value={c.speed} min={0.3} max={2.5} step={0.05} onChange={(v) => patch({ speed: v })} fmt={(v) => `${v.toFixed(2)}×`} />
            </Row>
          </Section>
        );
      })()}

      {f.type === "actor" && f.clip.kind === "expr" && (() => {
        const c = f.clip;
        return (
          <Section title="Facial expression">
            <div className="grid grid-cols-2 gap-1">
              {EXPRS.map((e) => (
                <Btn key={e.id} active={c.expr === e.id} onClick={() => patch({ expr: e.id })}>
                  {e.emoji} {e.label}
                </Btn>
              ))}
            </div>
          </Section>
        );
      })()}

      {f.type === "actor" && f.clip.kind === "emoji" && (() => {
        const c = f.clip;
        return (
          <Section title="Floating emoji">
            <div className="grid grid-cols-8 gap-1">
              {EMOJIS.map((e) => (
                <button key={e} onClick={() => patch({ emoji: e })} className={cx("text-lg rounded-md py-0.5", c.emoji === e ? "bg-sky-500/40" : "bg-white/5 hover:bg-white/15")}>
                  {e}
                </button>
              ))}
            </div>
            <Row label="Size">
              <Slider value={c.size} min={0.5} max={2.5} step={0.05} onChange={(v) => patch({ size: v })} />
            </Row>
          </Section>
        );
      })()}

      {f.type === "caption" && (() => {
        const c = f.clip;
        return (
          <Section title="Text">
            <textarea
              value={c.text}
              onChange={(e) => patch({ text: e.target.value })}
              rows={4}
              className="w-full bg-black/30 border border-white/10 rounded-md px-2 py-1.5 text-sm text-slate-100 focus:outline-none focus:border-sky-400"
            />
            <Row label="Style">
              <Sel
                value={c.style}
                options={[
                  { value: "karaoke", label: "Shorts captions (word highlight)" },
                  { value: "bubble", label: "Roblox chat bubble" },
                  { value: "subtitle", label: "Subtitle bar" },
                  { value: "title", label: "Big title" },
                ]}
                onChange={(v) => patch({ style: v })}
              />
            </Row>
            {c.style === "bubble" && (
              <Row label="Speaker">
                <Sel
                  value={c.speaker ?? ""}
                  options={[{ value: "", label: "— none —" }, ...project.actors.map((a) => ({ value: a.id, label: a.name }))]}
                  onChange={(v) => patch({ speaker: v || undefined })}
                />
              </Row>
            )}
            {(c.style === "karaoke" || c.style === "title") && (
              <Row label="Highlight">
                <input type="color" value={c.color ?? "#ffe14d"} onChange={(e) => patch({ color: e.target.value })} className="w-8 h-7 bg-transparent border border-white/15 rounded-md p-0" />
              </Row>
            )}
            <Btn onClick={() => patch({ dur: Math.max(1.2, Math.round((c.text.split(/\s+/).length / 2.6) * 10) / 10) })} className="mt-1">
              Auto length from words
            </Btn>
          </Section>
        );
      })()}

      {f.type === "shot" && (() => {
        const c = f.clip;
        const rel = (key: "from" | "to", label: string) => (
          <Row label={label}>
            <Num value={c[key].angle} step={5} onChange={(v) => patch({ [key]: { ...c[key], angle: v } })} />
            <Num value={c[key].dist} step={1} onChange={(v) => patch({ [key]: { ...c[key], dist: v } })} />
            <Num value={c[key].height} step={0.5} onChange={(v) => patch({ [key]: { ...c[key], height: v } })} />
          </Row>
        );
        return (
          <>
            <Section title="Subject">
              <Row label="Look at">
                <Sel
                  value={c.subject}
                  options={[
                    { value: "center", label: "Group center" },
                    { value: "point", label: "A point in the world" },
                    ...project.actors.map((a) => ({ value: a.id, label: a.name })),
                  ]}
                  onChange={(v) => patch({ subject: v })}
                />
              </Row>
              {c.subject === "point" && (
                <>
                  <Row label="X / Y / Z">
                    <Num value={c.px} onChange={(v) => patch({ px: v })} />
                    <Num value={c.py} onChange={(v) => patch({ py: v })} />
                    <Num value={c.pz} onChange={(v) => patch({ pz: v })} />
                  </Row>
                  <Row label="">
                    <Btn onClick={() => pick((x, z) => patch({ px: x, pz: z }))}>📍 Pick on map</Btn>
                  </Row>
                </>
              )}
              <Row label="Look height">
                <Num value={c.lookHeight} step={0.5} onChange={(v) => patch({ lookHeight: v })} />
              </Row>
            </Section>
            <Section title="Shot presets">
              <div className="grid grid-cols-3 gap-1">
                {SHOT_PRESETS.map((s) => (
                  <Btn key={s.name} onClick={() => patch({ from: { ...s.from }, to: { ...s.to }, lookHeight: s.look, fovFrom: s.f0, fovTo: s.f1 })}>
                    {s.name}
                  </Btn>
                ))}
              </div>
            </Section>
            <Section title="Camera move">
              <p className="text-[10px] text-slate-500 mb-1">Angle° (0 = front of subject) · Distance · Height</p>
              {rel("from", "Start")}
              {rel("to", "End")}
              <Row label="FOV">
                <Num value={c.fovFrom} step={1} onChange={(v) => patch({ fovFrom: v })} />
                <Num value={c.fovTo} step={1} onChange={(v) => patch({ fovTo: v })} />
              </Row>
              <Row label="Handheld">
                <Slider value={c.shake} min={0} max={1} step={0.05} onChange={(v) => patch({ shake: v })} />
              </Row>
              <Row label="Easing">
                <Sel value={c.ease} options={[{ value: "smooth", label: "Smooth" }, { value: "linear", label: "Linear" }]} onChange={(v) => patch({ ease: v })} />
              </Row>
              <Row label="Follow">
                <Sel
                  value={c.follow}
                  options={[
                    { value: "locked", label: "Locked angle (steady)" },
                    { value: "live", label: "Rotate with subject" },
                  ]}
                  onChange={(v) => patch({ follow: v })}
                />
              </Row>
            </Section>
          </>
        );
      })()}

      {f.type === "atmo" && (() => {
        const c = f.clip;
        return (
          <Section title="Time of day & weather">
            <div className="grid grid-cols-2 gap-1 mb-2">
              {ATMO_PRESETS.map(([n, h]) => (
                <Btn key={n} active={Math.abs(c.hour - h) < 0.05} onClick={() => patch({ hour: h })}>
                  {n}
                </Btn>
              ))}
            </div>
            <Row label="Time">
              <Slider value={c.hour} min={0} max={24} step={0.05} onChange={(v) => patch({ hour: v })} fmt={fmtHour} />
            </Row>
            <Row label="Fog / haze">
              <Slider value={c.fog} min={0} max={1} step={0.02} onChange={(v) => patch({ fog: v })} />
            </Row>
            <Row label="Weather">
              <Sel
                value={c.weather}
                options={[
                  { value: "none", label: "Clear" },
                  { value: "rain", label: "Rain" },
                  { value: "snow", label: "Snow" },
                  { value: "fireflies", label: "Fireflies" },
                ] as { value: Weather; label: string }[]}
                onChange={(v) => patch({ weather: v })}
              />
            </Row>
            <p className="text-[11px] text-slate-500 mt-1">The sky blends smoothly from one key to the next along the timeline.</p>
          </Section>
        );
      })()}
    </div>
  );
}

export function ProjectSettings({ project, update }: { project: Project; update: (fn: (p: Project) => void, silent?: boolean) => void }) {
  const s = project.style;
  const set = (o: Partial<Project["style"]>) => update((p) => Object.assign(p.style, o));
  return (
    <div className="h-full overflow-y-auto">
      <Section title="Project">
        <Row label="Title">
          <input
            value={project.name}
            onChange={(e) => update((p) => (p.name = e.target.value))}
            className="w-full bg-black/30 border border-white/10 rounded-md px-2 py-1 text-xs text-slate-100 focus:outline-none focus:border-sky-400"
          />
        </Row>
        <Row label="Duration">
          <Num value={project.duration} step={1} min={1} onChange={(v) => update((p) => (p.duration = Math.max(1, v)))} />
          <Btn onClick={() => update((p) => (p.duration = Math.ceil(projectEnd(p) + 0.5)))}>Fit</Btn>
        </Row>
        <Row label="Frame rate">
          <Sel value={String(project.fps) as "30" | "60"} options={[{ value: "30", label: "30 fps" }, { value: "60", label: "60 fps" }]} onChange={(v) => update((p) => (p.fps = v === "60" ? 60 : 30))} />
        </Row>
      </Section>
      <Section title="Look & lighting">
        <Row label="Color grade">
          <Sel
            value={s.grade}
            options={(["vivid", "cinematic", "warm", "cool", "dreamy", "noir"] as GradeId[]).map((g) => ({ value: g, label: g[0].toUpperCase() + g.slice(1) }))}
            onChange={(v) => set({ grade: v })}
          />
        </Row>
        <Row label="Bloom glow">
          <Slider value={s.bloom} min={0} max={1.5} step={0.05} onChange={(v) => set({ bloom: v })} />
        </Row>
        <Row label="Exposure">
          <Slider value={s.exposure} min={0.5} max={1.8} step={0.02} onChange={(v) => set({ exposure: v })} />
        </Row>
        <Row label="Vignette">
          <Slider value={s.vignette} min={0} max={1} step={0.02} onChange={(v) => set({ vignette: v })} />
        </Row>
        <Row label="Film grain">
          <Slider value={s.grain} min={0} max={0.2} step={0.005} onChange={(v) => set({ grain: v })} />
        </Row>
        <Row label="Fade in">
          <Num value={s.fadeIn} min={0} onChange={(v) => set({ fadeIn: v })} />
          <span className="text-[11px] text-slate-500">out</span>
          <Num value={s.fadeOut} min={0} onChange={(v) => set({ fadeOut: v })} />
        </Row>
      </Section>
      <Section title="Audio track">
        <Row label="Volume">
          <Slider value={project.audio.volume} min={0} max={1.5} step={0.05} onChange={(v) => update((p) => (p.audio.volume = v))} />
        </Row>
        <Row label="Offset (s)">
          <Num value={project.audio.offset} step={0.1} onChange={(v) => update((p) => (p.audio.offset = v))} />
        </Row>
        <p className="text-[11px] text-slate-500">Load a voice-over or music file from the top bar. It is mixed into the exported MP4.</p>
      </Section>
      <Section title="Tips">
        <ul className="text-[11px] text-slate-400 space-y-1 list-disc pl-4">
          <li>Click a block in the timeline to edit it here.</li>
          <li>Use <b>+</b> on a lane to add a block at the playhead.</li>
          <li>Drag blocks to move, drag their right edge to resize.</li>
          <li>Switch to <b>Free cam</b> to look around and pick positions.</li>
        </ul>
      </Section>
    </div>
  );
}
