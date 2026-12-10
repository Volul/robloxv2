import { Actor, ACCESSORIES, FACES, HAIRS, Look, Project, SHIRTS, SKINS, defaultLook, makeActor } from "../engine/project";
import { Place } from "../engine/world";
import { Btn, ColorIn, Num, Row, Sel, Section, Slider, cx } from "./ui";

const PALETTE = ["#e0457b", "#3b82f6", "#22c55e", "#f59e0b", "#a855f7", "#ef4444", "#14b8a6", "#f8fafc", "#1f2937", "#fde047"];
const HAIRC = ["#1c1209", "#3b2a1e", "#6b3e1d", "#c9792a", "#e8c36a", "#d9d9d9", "#ef4444", "#3b82f6", "#ec4899", "#22c55e"];
const rnd = <T,>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)];

export function randomLook(): Look {
  return defaultLook({
    skin: rnd(SKINS),
    shirt: rnd(PALETTE),
    shirt2: rnd(PALETTE),
    shirtStyle: rnd(SHIRTS),
    sleeves: rnd(["long", "short", "short", "none"] as const),
    pants: rnd(PALETTE),
    pantsStyle: rnd(["long", "long", "shorts", "skirt"] as const),
    shoes: rnd(["#ffffff", "#1f2937", "#ef4444", "#3b82f6"]),
    hair: rnd(HAIRS),
    hairColor: rnd(HAIRC),
    face: rnd(FACES),
    accessories: Math.random() > 0.5 ? [rnd(ACCESSORIES)] : [],
    accColor: rnd(PALETTE),
    scale: 0.9 + Math.random() * 0.2,
  });
}

const PRESETS: { name: string; look: Partial<Look> }[] = [
  { name: "Classic Noob", look: { skin: "#f5cd30", shirt: "#0d69ac", pants: "#a2c429", shirtStyle: "plain", hair: "bald", sleeves: "short", shoes: "#a2c429", face: "classic", accessories: [] } },
  { name: "Hoodie Kid", look: { skin: "#e0ac69", shirt: "#7c3aed", shirtStyle: "hoodie", shirt2: "#ffffff", sleeves: "long", pants: "#1f2937", hair: "messy", hairColor: "#1c1209", accessories: ["headphones"], accColor: "#ef4444" } },
  { name: "Sunny Girl", look: { skin: "#ffdbac", shirt: "#fde047", shirtStyle: "heart", shirt2: "#ef4444", pants: "#3b82f6", pantsStyle: "skirt", hair: "pigtails", hairColor: "#c9792a", face: "lashes" } },
  { name: "Business", look: { skin: "#c68642", shirt: "#1f2937", shirtStyle: "suit", shirt2: "#ef4444", sleeves: "long", pants: "#1f2937", hair: "short", hairColor: "#1c1209", face: "cool", accessories: ["glasses"] } },
];

export function CastPanel({
  project,
  selected,
  setSelected,
  update,
  places,
  pick,
  addActorAt,
}: {
  project: Project;
  selected: string | null;
  setSelected: (id: string | null) => void;
  update: (fn: (p: Project) => void, silent?: boolean) => void;
  places: Place[];
  pick: (cb: (x: number, z: number) => void) => void;
  addActorAt: () => { x: number; z: number };
}) {
  const actor = project.actors.find((a) => a.id === selected) ?? null;
  const setLook = (patch: Partial<Look>) => update((p) => Object.assign(p.actors.find((a) => a.id === selected)!.look, patch));
  const setActor = (patch: Partial<Actor>) => update((p) => Object.assign(p.actors.find((a) => a.id === selected)!, patch));
  const L = actor?.look;

  return (
    <div className="h-full overflow-y-auto">
      <Section
        title="Cast"
        right={
          <Btn
            tone="primary"
            onClick={() => {
              const pos = addActorAt();
              const a = makeActor(`Character ${project.actors.length + 1}`, pos.x, pos.z, 180);
              a.look = randomLook();
              update((p) => p.actors.push(a));
              setSelected(a.id);
            }}
          >
            + Add
          </Btn>
        }
      >
        <div className="flex flex-col gap-1">
          {project.actors.map((a) => (
            <div
              key={a.id}
              onClick={() => setSelected(a.id)}
              className={cx(
                "flex items-center gap-2 px-2 py-1.5 rounded-lg cursor-pointer border",
                a.id === selected ? "bg-sky-500/20 border-sky-400/50" : "bg-white/5 border-transparent hover:bg-white/10"
              )}
            >
              <span className="w-4 h-4 rounded-full border border-white/30" style={{ background: a.look.shirt }} />
              <span className="text-sm text-slate-100 flex-1 truncate">{a.name}</span>
              <button
                className="text-slate-500 hover:text-rose-400 text-xs"
                onClick={(e) => {
                  e.stopPropagation();
                  update((p) => {
                    p.actors = p.actors.filter((q) => q.id !== a.id);
                    p.captions.forEach((c) => c.speaker === a.id && (c.speaker = undefined));
                    p.shots.forEach((s) => s.subject === a.id && (s.subject = "center"));
                  });
                  if (selected === a.id) setSelected(null);
                }}
              >
                ✕
              </button>
            </div>
          ))}
          {!project.actors.length && <p className="text-xs text-slate-500">No characters yet — add one!</p>}
        </div>
      </Section>

      {actor && L && (
        <>
          <Section title="Character">
            <Row label="Name">
              <input
                value={actor.name}
                onChange={(e) => setActor({ name: e.target.value })}
                className="w-full bg-black/30 border border-white/10 rounded-md px-2 py-1 text-xs text-slate-100 focus:outline-none focus:border-sky-400"
              />
            </Row>
            <div className="flex flex-wrap gap-1 my-1.5">
              {PRESETS.map((p) => (
                <Btn key={p.name} onClick={() => setLook({ ...defaultLook(), ...p.look })}>
                  {p.name}
                </Btn>
              ))}
              <Btn tone="primary" onClick={() => setLook(randomLook())}>
                🎲 Randomize
              </Btn>
            </div>
            <Row label="Start X/Z">
              <Num value={actor.x} onChange={(v) => setActor({ x: v })} />
              <Num value={actor.z} onChange={(v) => setActor({ z: v })} />
            </Row>
            <Row label="Facing°">
              <Num value={actor.rot} step={5} onChange={(v) => setActor({ rot: v })} />
              <Btn onClick={() => pick((x, z) => setActor({ x, z }))} title="Click on the ground in the viewport">
                📍 Pick
              </Btn>
            </Row>
            <Row label="Place at">
              <Sel
                value=""
                options={[{ value: "", label: "Teleport to a place…" }, ...places.map((p) => ({ value: p.name, label: p.name }))]}
                onChange={(v) => {
                  const pl = places.find((p) => p.name === v);
                  if (pl) setActor({ x: pl.x, z: pl.z, rot: pl.rot });
                }}
              />
            </Row>
          </Section>

          <Section title="Body & Colors">
            <Row label="Skin">
              <div className="flex flex-wrap gap-1">
                {SKINS.map((c) => (
                  <button
                    key={c}
                    onClick={() => setLook({ skin: c })}
                    className={cx("w-5 h-5 rounded-md border", L.skin === c ? "border-white ring-2 ring-sky-400" : "border-white/20")}
                    style={{ background: c }}
                  />
                ))}
                <input type="color" value={L.skin} onChange={(e) => setLook({ skin: e.target.value })} className="w-6 h-6 p-0 border-0 bg-transparent" />
              </div>
            </Row>
            <Row label="Size">
              <Slider value={L.scale} min={0.6} max={1.4} step={0.02} onChange={(v) => setLook({ scale: v })} />
            </Row>
            <Row label="Face">
              <Sel value={L.face} options={FACES.map((f) => ({ value: f, label: f }))} onChange={(v) => setLook({ face: v })} />
            </Row>
            <Row label="Hair">
              <Sel value={L.hair} options={HAIRS.map((f) => ({ value: f, label: f }))} onChange={(v) => setLook({ hair: v })} />
              <ColorIn value={L.hairColor} onChange={(v) => setLook({ hairColor: v })} />
            </Row>
          </Section>

          <Section title="Clothes">
            <Row label="Shirt">
              <Sel value={L.shirtStyle} options={SHIRTS.map((f) => ({ value: f, label: f }))} onChange={(v) => setLook({ shirtStyle: v })} />
            </Row>
            <Row label="Colors">
              <ColorIn value={L.shirt} onChange={(v) => setLook({ shirt: v })} />
              <ColorIn value={L.shirt2} onChange={(v) => setLook({ shirt2: v })} />
            </Row>
            <Row label="Sleeves">
              <Sel
                value={L.sleeves}
                options={[
                  { value: "long", label: "Long" },
                  { value: "short", label: "Short" },
                  { value: "none", label: "None" },
                ]}
                onChange={(v) => setLook({ sleeves: v })}
              />
            </Row>
            <Row label="Pants">
              <Sel
                value={L.pantsStyle}
                options={[
                  { value: "long", label: "Long" },
                  { value: "shorts", label: "Shorts" },
                  { value: "skirt", label: "Skirt" },
                ]}
                onChange={(v) => setLook({ pantsStyle: v })}
              />
              <ColorIn value={L.pants} onChange={(v) => setLook({ pants: v })} />
            </Row>
            <Row label="Shoes">
              <ColorIn value={L.shoes} onChange={(v) => setLook({ shoes: v })} />
            </Row>
          </Section>

          <Section title="Accessories">
            <div className="flex flex-wrap gap-1 mb-1.5">
              {ACCESSORIES.map((a) => (
                <Btn
                  key={a}
                  active={L.accessories.includes(a)}
                  onClick={() => setLook({ accessories: L.accessories.includes(a) ? L.accessories.filter((x) => x !== a) : [...L.accessories, a] })}
                >
                  {a}
                </Btn>
              ))}
            </div>
            <Row label="Acc. color">
              <ColorIn value={L.accColor} onChange={(v) => setLook({ accColor: v })} />
            </Row>
          </Section>
        </>
      )}
    </div>
  );
}
