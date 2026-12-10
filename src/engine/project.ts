import { angLerp, clamp, lerp, smooth, uid } from "./util";

/* ------------------------------------------------------------------ vocab */
export type Expr =
  | "neutral"
  | "happy"
  | "sad"
  | "angry"
  | "surprised"
  | "scared"
  | "smirk"
  | "cry"
  | "sleep"
  | "love";
export const EXPRS: { id: Expr; label: string; emoji: string }[] = [
  { id: "neutral", label: "Neutral", emoji: "🙂" },
  { id: "happy", label: "Happy", emoji: "😄" },
  { id: "sad", label: "Sad", emoji: "😢" },
  { id: "angry", label: "Angry", emoji: "😠" },
  { id: "surprised", label: "Surprised", emoji: "😮" },
  { id: "scared", label: "Scared", emoji: "😨" },
  { id: "smirk", label: "Smirk", emoji: "😏" },
  { id: "cry", label: "Crying", emoji: "😭" },
  { id: "sleep", label: "Asleep", emoji: "😴" },
  { id: "love", label: "Love", emoji: "😍" },
];

export type AnimId =
  | "idle"
  | "talk"
  | "wave"
  | "cheer"
  | "clap"
  | "dance"
  | "dance2"
  | "sit"
  | "point"
  | "think"
  | "sad"
  | "shock"
  | "jump"
  | "laugh"
  | "sleep"
  | "crouch"
  | "salute"
  | "facepalm"
  | "hold"
  | "angry"
  | "lookaround"
  | "tpose";
export const ANIMS: { id: AnimId; label: string; emoji: string }[] = [
  { id: "idle", label: "Idle", emoji: "🧍" },
  { id: "talk", label: "Talk", emoji: "🗣️" },
  { id: "wave", label: "Wave", emoji: "👋" },
  { id: "cheer", label: "Cheer", emoji: "🙌" },
  { id: "clap", label: "Clap", emoji: "👏" },
  { id: "dance", label: "Dance", emoji: "🕺" },
  { id: "dance2", label: "Dance 2", emoji: "💃" },
  { id: "sit", label: "Sit", emoji: "🪑" },
  { id: "point", label: "Point", emoji: "👉" },
  { id: "think", label: "Think", emoji: "🤔" },
  { id: "sad", label: "Sad", emoji: "😞" },
  { id: "shock", label: "Shock", emoji: "😱" },
  { id: "jump", label: "Jump", emoji: "🦘" },
  { id: "laugh", label: "Laugh", emoji: "🤣" },
  { id: "sleep", label: "Sleep", emoji: "💤" },
  { id: "crouch", label: "Crouch", emoji: "🧎" },
  { id: "salute", label: "Salute", emoji: "🫡" },
  { id: "facepalm", label: "Facepalm", emoji: "🤦" },
  { id: "hold", label: "Hold", emoji: "🫴" },
  { id: "angry", label: "Angry", emoji: "💢" },
  { id: "lookaround", label: "Look around", emoji: "👀" },
  { id: "tpose", label: "T-Pose", emoji: "✝️" },
];

export type Gait = "walk" | "run" | "sneak" | "skip";
export const GAITS: Record<Gait, { label: string; speed: number; stride: number; amp: number }> = {
  walk: { label: "Walk", speed: 10, stride: 6.2, amp: 0.62 },
  run: { label: "Run", speed: 22, stride: 10.5, amp: 1.05 },
  sneak: { label: "Sneak", speed: 5, stride: 4.2, amp: 0.42 },
  skip: { label: "Skip", speed: 12, stride: 6.5, amp: 0.7 },
};

export type HairId =
  | "bald"
  | "short"
  | "spiky"
  | "long"
  | "ponytail"
  | "bun"
  | "afro"
  | "mohawk"
  | "bob"
  | "swoop"
  | "pigtails"
  | "messy";
export const HAIRS: HairId[] = [
  "bald",
  "short",
  "spiky",
  "long",
  "ponytail",
  "bun",
  "afro",
  "mohawk",
  "bob",
  "swoop",
  "pigtails",
  "messy",
];
export type ShirtStyle =
  | "plain"
  | "stripes"
  | "hoodie"
  | "star"
  | "heart"
  | "suit"
  | "overalls"
  | "jersey"
  | "smile";
export const SHIRTS: ShirtStyle[] = [
  "plain",
  "stripes",
  "hoodie",
  "star",
  "heart",
  "suit",
  "overalls",
  "jersey",
  "smile",
];
export type FaceId = "classic" | "cute" | "lashes" | "cool";
export const FACES: FaceId[] = ["classic", "cute", "lashes", "cool"];
export const ACCESSORIES = [
  "cap",
  "beanie",
  "tophat",
  "crown",
  "headphones",
  "glasses",
  "sunglasses",
  "backpack",
  "scarf",
  "catears",
  "cape",
  "apron",
] as const;
export type Accessory = (typeof ACCESSORIES)[number];

export interface Look {
  skin: string;
  shirt: string;
  shirt2: string;
  shirtStyle: ShirtStyle;
  sleeves: "long" | "short" | "none";
  pants: string;
  pantsStyle: "long" | "shorts" | "skirt";
  shoes: string;
  hair: HairId;
  hairColor: string;
  face: FaceId;
  accessories: string[];
  accColor: string;
  scale: number;
}

export const SKINS = [
  "#f5cd30",
  "#ffdbac",
  "#f1c27d",
  "#e0ac69",
  "#c68642",
  "#8d5524",
  "#5c3a21",
  "#9bb7d4",
];

/* ------------------------------------------------------------------ clips */
interface Base {
  id: string;
  t: number;
  dur: number;
}
export interface MoveClip extends Base {
  kind: "move";
  x: number;
  z: number;
  gait: Gait;
}
export interface TurnClip extends Base {
  kind: "turn";
  mode: "angle" | "actor" | "point";
  angle: number;
  actor?: string;
  x?: number;
  z?: number;
}
export interface AnimClip extends Base {
  kind: "anim";
  anim: AnimId;
  speed: number;
}
export interface ExprClip extends Base {
  kind: "expr";
  expr: Expr;
}
export interface EmojiClip extends Base {
  kind: "emoji";
  emoji: string;
  size: number;
}
export type ActorClip = MoveClip | TurnClip | AnimClip | ExprClip | EmojiClip;

export interface Actor {
  id: string;
  name: string;
  look: Look;
  x: number;
  z: number;
  rot: number;
  clips: ActorClip[];
}

export interface CamRel {
  angle: number;
  dist: number;
  height: number;
}
export interface Shot extends Base {
  subject: string; // actor id | 'point' | 'center'
  px: number;
  py: number;
  pz: number;
  from: CamRel;
  to: CamRel;
  lookHeight: number;
  fovFrom: number;
  fovTo: number;
  shake: number;
  follow: "locked" | "live";
  ease: "smooth" | "linear";
}

export type CaptionStyle = "karaoke" | "subtitle" | "bubble" | "title";
export interface Caption extends Base {
  text: string;
  style: CaptionStyle;
  speaker?: string;
  color?: string;
}

export type Weather = "none" | "rain" | "snow" | "fireflies";
export interface AtmoKey {
  id: string;
  t: number;
  dur: number; // unused – keys are points
  hour: number;
  fog: number;
  weather: Weather;
}

export type GradeId = "vivid" | "cinematic" | "warm" | "cool" | "dreamy" | "noir";
export interface Project {
  version: 1;
  name: string;
  aspect: "9:16" | "16:9" | "1:1" | "4:5";
  duration: number;
  fps: 30 | 60;
  actors: Actor[];
  shots: Shot[];
  captions: Caption[];
  atmo: AtmoKey[];
  style: {
    grade: GradeId;
    bloom: number;
    exposure: number;
    vignette: number;
    grain: number;
    ao: boolean;
    fadeIn: number;
    fadeOut: number;
  };
  audio: { name: string; volume: number; offset: number };
}

export const ASPECTS: Record<Project["aspect"], { w: number; h: number; label: string }> = {
  "9:16": { w: 1080, h: 1920, label: "Shorts / TikTok" },
  "16:9": { w: 1920, h: 1080, label: "YouTube" },
  "1:1": { w: 1080, h: 1080, label: "Square" },
  "4:5": { w: 1080, h: 1350, label: "Portrait" },
};

export const DEG = Math.PI / 180;

/* ------------------------------------------------------------------ defaults */
export const defaultLook = (over: Partial<Look> = {}): Look => ({
  skin: "#f1c27d",
  shirt: "#3b82f6",
  shirt2: "#ffffff",
  shirtStyle: "plain",
  sleeves: "short",
  pants: "#2b3a55",
  pantsStyle: "long",
  shoes: "#e8e8e8",
  hair: "short",
  hairColor: "#3b2a1e",
  face: "classic",
  accessories: [],
  accColor: "#ef4444",
  scale: 1,
  ...over,
});

export const makeActor = (name: string, x: number, z: number, rot: number, look?: Partial<Look>): Actor => ({
  id: uid(),
  name,
  look: defaultLook(look),
  x,
  z,
  rot,
  clips: [],
});

export const defaultCam = (): Omit<Shot, "id" | "t" | "dur"> => ({
  subject: "center",
  px: 0,
  py: 3,
  pz: 0,
  from: { angle: 25, dist: 22, height: 6 },
  to: { angle: 25, dist: 22, height: 6 },
  lookHeight: 3,
  fovFrom: 42,
  fovTo: 42,
  shake: 0,
  follow: "locked",
  ease: "smooth",
});

/* ------------------------------------------------------------------ evaluation */
export interface ActorState {
  x: number;
  z: number;
  heading: number;
  dist: number;
  move: MoveClip | null;
  moveW: number;
  speed: number;
}

export const sortedClips = (a: Actor) =>
  a.clips.filter((c) => c.kind === "move" || c.kind === "turn").sort((p, q) => p.t - q.t);

/** position only (no recursion) */
export function actorPosAt(a: Actor, t: number) {
  let x = a.x;
  let z = a.z;
  for (const c of sortedClips(a)) {
    if (c.kind !== "move") continue;
    if (t < c.t) break;
    const prog = clamp((t - c.t) / Math.max(0.01, c.dur));
    x = lerp(x, c.x, prog);
    z = lerp(z, c.z, prog);
    if (prog < 1) break;
  }
  return { x, z };
}

export function actorStateAt(a: Actor, t: number, all: Actor[]): ActorState {
  let x = a.x;
  let z = a.z;
  let h = a.rot * DEG;
  let dist = 0;
  let move: MoveClip | null = null;
  let speed = 0;
  let moveW = 0;
  for (const c of sortedClips(a)) {
    if (t < c.t) break;
    const end = c.t + c.dur;
    if (c.kind === "move") {
      const dx = c.x - x;
      const dz = c.z - z;
      const len = Math.hypot(dx, dz);
      const th = len > 0.01 ? Math.atan2(dx, dz) : h;
      const turnDur = Math.min(0.35, c.dur * 0.4);
      const prog = clamp((t - c.t) / Math.max(0.01, c.dur));
      if (t >= end) {
        x = c.x;
        z = c.z;
        h = th;
        dist += len;
        continue;
      }
      h = angLerp(h, th, smooth((t - c.t) / Math.max(0.01, turnDur)));
      x = lerp(x, c.x, prog);
      z = lerp(z, c.z, prog);
      dist += len * prog;
      move = c;
      speed = len / Math.max(0.01, c.dur);
      moveW = len > 0.01 ? Math.min(smooth((t - c.t) / 0.2), smooth((end - t) / 0.2)) : 0;
      break;
    } else {
      let th = h;
      if (c.mode === "angle") th = c.angle * DEG;
      else if (c.mode === "actor") {
        const o = all.find((q) => q.id === c.actor);
        if (o) {
          const p = actorPosAt(o, end);
          th = Math.atan2(p.x - x, p.z - z);
        }
      } else th = Math.atan2((c.x ?? 0) - x, (c.z ?? 0) - z);
      if (t >= end) {
        h = th;
        continue;
      }
      h = angLerp(h, th, smooth((t - c.t) / Math.max(0.01, c.dur)));
      break;
    }
  }
  return { x, z, heading: h, dist, move, moveW, speed };
}

export function activeAt<T extends { t: number; dur: number }>(list: T[], t: number): T | undefined {
  return list.find((c) => t >= c.t && t < c.t + c.dur);
}

export function shotAt(p: Project, t: number): { shot: Shot; u: number } | null {
  if (!p.shots.length) return null;
  const sorted = [...p.shots].sort((a, b) => a.t - b.t);
  let cur = sorted.find((s) => t >= s.t && t < s.t + s.dur);
  if (!cur) {
    const past = sorted.filter((s) => s.t + s.dur <= t);
    cur = past.length ? past[past.length - 1] : sorted[0];
  }
  const u = clamp((t - cur.t) / Math.max(0.01, cur.dur));
  return { shot: cur, u };
}

export function atmoAt(p: Project, t: number): { hour: number; fog: number; weather: Weather } {
  const keys = [...p.atmo].sort((a, b) => a.t - b.t);
  if (!keys.length) return { hour: 17.3, fog: 0.5, weather: "none" };
  if (t <= keys[0].t) return { hour: keys[0].hour, fog: keys[0].fog, weather: keys[0].weather };
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i];
    const b = keys[i + 1];
    if (t >= a.t && t < b.t) {
      const u = smooth((t - a.t) / Math.max(0.01, b.t - a.t));
      return { hour: lerp(a.hour, b.hour, u), fog: lerp(a.fog, b.fog, u), weather: a.weather };
    }
  }
  const l = keys[keys.length - 1];
  return { hour: l.hour, fog: l.fog, weather: l.weather };
}

export function projectEnd(p: Project) {
  let e = 1;
  const f = (c: { t: number; dur: number }) => (e = Math.max(e, c.t + c.dur));
  p.actors.forEach((a) => a.clips.forEach(f));
  p.shots.forEach(f);
  p.captions.forEach(f);
  p.atmo.forEach((k) => (e = Math.max(e, k.t)));
  return e;
}

/* ------------------------------------------------------------------ project factories */
export const blankProject = (): Project => ({
  version: 1,
  name: "Untitled Short",
  aspect: "9:16",
  duration: 20,
  fps: 30,
  actors: [makeActor("Hero", 0, 14, 180)],
  shots: [
    {
      id: uid(),
      t: 0,
      dur: 20,
      ...defaultCam(),
      subject: "center",
      from: { angle: 20, dist: 26, height: 7 },
      to: { angle: 60, dist: 22, height: 6 },
    },
  ],
  captions: [],
  atmo: [{ id: uid(), t: 0, dur: 0, hour: 17.3, fog: 0.5, weather: "none" }],
  style: { grade: "vivid", bloom: 0.55, exposure: 1, vignette: 0.35, grain: 0.04, ao: true, fadeIn: 0.5, fadeOut: 0.8 },
  audio: { name: "", volume: 0.8, offset: 0 },
});

export function sampleProject(): Project {
  const mia = makeActor("Mia", 0, 78, 180, {
    skin: "#f1c27d",
    shirt: "#e0457b",
    shirt2: "#ffffff",
    shirtStyle: "heart",
    sleeves: "short",
    pants: "#27324d",
    shoes: "#ffffff",
    hair: "ponytail",
    hairColor: "#4a2c17",
    face: "lashes",
    accessories: ["backpack"],
  });
  const pip = makeActor("Pip", 15, -3, 215, {
    skin: "#ffdbac",
    shirt: "#ffd23f",
    shirtStyle: "stripes",
    shirt2: "#f08c00",
    sleeves: "short",
    pants: "#3a7d44",
    pantsStyle: "shorts",
    hair: "messy",
    hairColor: "#c9792a",
    face: "cute",
    accessories: ["cap"],
    accColor: "#ef4444",
    scale: 0.78,
  });
  const tom = makeActor("Baker Tom", -48, -19, 0, {
    skin: "#c68642",
    shirt: "#f4f1ea",
    shirtStyle: "overalls",
    shirt2: "#7c4a2d",
    sleeves: "long",
    pants: "#7c4a2d",
    hair: "bald",
    face: "classic",
    accessories: ["apron", "glasses"],
    accColor: "#ffffff",
    scale: 1.08,
  });
  const jo = makeActor("Mayor Jo", 34, 8, 250, {
    skin: "#8d5524",
    shirt: "#2d2f3a",
    shirtStyle: "suit",
    shirt2: "#c0222b",
    sleeves: "long",
    pants: "#2d2f3a",
    hair: "afro",
    hairColor: "#171717",
    face: "cool",
    accessories: ["tophat"],
    accColor: "#2d2f3a",
  });
  const c = <T extends ActorClip>(x: T) => x;
  mia.clips = [
    c<MoveClip>({ id: uid(), kind: "move", t: 0.4, dur: 6.2, x: -7, z: 16, gait: "walk" }),
    c<TurnClip>({ id: uid(), kind: "turn", t: 6.6, dur: 0.5, mode: "actor", angle: 0, actor: pip.id }),
    c<AnimClip>({ id: uid(), kind: "anim", t: 7.1, dur: 2.2, anim: "wave", speed: 1 }),
    c<AnimClip>({ id: uid(), kind: "anim", t: 10, dur: 3, anim: "talk", speed: 1 }),
    c<TurnClip>({ id: uid(), kind: "turn", t: 14, dur: 0.6, mode: "point", angle: 0, x: 0, z: 0 }),
    c<AnimClip>({ id: uid(), kind: "anim", t: 14.6, dur: 5, anim: "shock", speed: 1 }),
    c<AnimClip>({ id: uid(), kind: "anim", t: 24, dur: 5, anim: "hold", speed: 1 }),
    c<ExprClip>({ id: uid(), kind: "expr", t: 0.4, dur: 6, expr: "happy" }),
    c<ExprClip>({ id: uid(), kind: "expr", t: 6.6, dur: 6, expr: "happy" }),
    c<ExprClip>({ id: uid(), kind: "expr", t: 14.2, dur: 5.5, expr: "scared" }),
    c<ExprClip>({ id: uid(), kind: "expr", t: 24, dur: 6, expr: "sad" }),
    c<EmojiClip>({ id: uid(), kind: "emoji", t: 14.7, dur: 2, emoji: "❗", size: 1.2 }),
  ];
  pip.clips = [
    c<TurnClip>({ id: uid(), kind: "turn", t: 5, dur: 0.6, mode: "actor", angle: 0, actor: mia.id }),
    c<AnimClip>({ id: uid(), kind: "anim", t: 7.3, dur: 2.2, anim: "cheer", speed: 1 }),
    c<AnimClip>({ id: uid(), kind: "anim", t: 10, dur: 3.5, anim: "talk", speed: 1 }),
    c<TurnClip>({ id: uid(), kind: "turn", t: 14, dur: 0.5, mode: "point", angle: 0, x: 0, z: 0 }),
    c<AnimClip>({ id: uid(), kind: "anim", t: 14.5, dur: 5, anim: "point", speed: 1 }),
    c<ExprClip>({ id: uid(), kind: "expr", t: 5, dur: 8.5, expr: "happy" }),
    c<ExprClip>({ id: uid(), kind: "expr", t: 14, dur: 6, expr: "scared" }),
    c<MoveClip>({ id: uid(), kind: "move", t: 20.5, dur: 2.2, x: 3, z: 9, gait: "sneak" }),
  ];
  tom.clips = [
    c<AnimClip>({ id: uid(), kind: "anim", t: 1.5, dur: 3, anim: "wave", speed: 1 }),
    c<ExprClip>({ id: uid(), kind: "expr", t: 1.5, dur: 4, expr: "happy" }),
    c<TurnClip>({ id: uid(), kind: "turn", t: 12.5, dur: 1, mode: "point", angle: 0, x: 0, z: 0 }),
    c<ExprClip>({ id: uid(), kind: "expr", t: 14, dur: 8, expr: "scared" }),
  ];
  jo.clips = [
    c<AnimClip>({ id: uid(), kind: "anim", t: 2, dur: 4, anim: "clap", speed: 1 }),
    c<ExprClip>({ id: uid(), kind: "expr", t: 2, dur: 5, expr: "smirk" }),
    c<TurnClip>({ id: uid(), kind: "turn", t: 12, dur: 1, mode: "point", angle: 0, x: 0, z: 0 }),
    c<ExprClip>({ id: uid(), kind: "expr", t: 14, dur: 8, expr: "angry" }),
  ];

  const shot = (t: number, dur: number, over: Partial<Shot>): Shot => ({ id: uid(), t, dur, ...defaultCam(), ...over });
  const shots: Shot[] = [
    shot(0, 6.6, {
      subject: mia.id,
      from: { angle: 180, dist: 24, height: 5 },
      to: { angle: 165, dist: 13, height: 4 },
      lookHeight: 4,
      fovFrom: 50,
      fovTo: 42,
      shake: 0.15,
    }),
    shot(6.6, 3.6, {
      subject: mia.id,
      from: { angle: 24, dist: 12, height: 4.6 },
      to: { angle: 10, dist: 8.5, height: 4.4 },
      lookHeight: 4.4,
      fovFrom: 38,
      fovTo: 32,
    }),
    shot(10.2, 3.9, {
      subject: "point",
      px: 0,
      py: 3,
      pz: 6,
      from: { angle: 20, dist: 52, height: 12 },
      to: { angle: 80, dist: 44, height: 9 },
      lookHeight: 0,
      fovFrom: 42,
      fovTo: 40,
    }),
    shot(14.1, 4.6, {
      subject: pip.id,
      from: { angle: 15, dist: 9, height: 3.6 },
      to: { angle: 5, dist: 5.5, height: 3.8 },
      lookHeight: 3.7,
      fovFrom: 34,
      fovTo: 28,
      shake: 0.3,
    }),
    shot(18.7, 5.2, {
      subject: "point",
      px: 0,
      py: 4,
      pz: 0,
      from: { angle: -30, dist: 38, height: 6 },
      to: { angle: -50, dist: 85, height: 46 },
      lookHeight: 0,
      fovFrom: 45,
      fovTo: 48,
    }),
    shot(24, 6, {
      subject: mia.id,
      from: { angle: 20, dist: 11, height: 2.4 },
      to: { angle: 38, dist: 7.5, height: 3 },
      lookHeight: 4.6,
      fovFrom: 36,
      fovTo: 30,
    }),
  ];

  const cap = (t: number, dur: number, text: string, style: CaptionStyle = "karaoke", speaker?: string): Caption => ({
    id: uid(),
    t,
    dur,
    text,
    style,
    speaker,
  });
  const captions: Caption[] = [
    cap(0.5, 5.6, "In this town, everyone knows your name before you even arrive."),
    cap(6.8, 3.2, "Hi, I'm new here!", "bubble", mia.id),
    cap(10.2, 3.8, "Welcome! Just... don't look at the well after sunset.", "bubble", pip.id),
    cap(14.2, 4.4, "Because at sunset, the whole town goes silent."),
    cap(18.9, 5, "And everyone slowly turns to stare at the one person who isn't from here."),
    cap(24.2, 5.6, "That's why nobody leaves this town. Welcome to the story.", "karaoke"),
  ];

  const atmo: AtmoKey[] = [
    { id: uid(), t: 0, dur: 0, hour: 16.6, fog: 0.45, weather: "none" },
    { id: uid(), t: 12, dur: 0, hour: 18.2, fog: 0.6, weather: "none" },
    { id: uid(), t: 20, dur: 0, hour: 19.6, fog: 0.8, weather: "fireflies" },
    { id: uid(), t: 30, dur: 0, hour: 21.6, fog: 1, weather: "fireflies" },
  ];

  return {
    version: 1,
    name: "In This Town — Demo",
    aspect: "9:16",
    duration: 30,
    fps: 30,
    actors: [mia, pip, tom, jo],
    shots,
    captions,
    atmo,
    style: { grade: "cinematic", bloom: 0.65, exposure: 1, vignette: 0.4, grain: 0.05, ao: true, fadeIn: 0.6, fadeOut: 1.2 },
    audio: { name: "", volume: 0.8, offset: 0 },
  };
}
