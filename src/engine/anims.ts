import { AnimId, Gait, GAITS } from "./project";
import { clamp, lerp } from "./util";

/** Joint indices for a pose (all radians, except rootY/rootX/rootZ which are studs) */
export const J = {
  rootY: 0,
  pitch: 1,
  yaw: 2,
  roll: 3,
  wX: 4,
  wY: 5,
  wZ: 6,
  hX: 7,
  hY: 8,
  hZ: 9,
  lsX: 10,
  lsY: 11,
  lsZ: 12,
  lEl: 13,
  rsX: 14,
  rsY: 15,
  rsZ: 16,
  rEl: 17,
  lhX: 18,
  lhZ: 19,
  lKn: 20,
  rhX: 21,
  rhZ: 22,
  rKn: 23,
  lAn: 24,
  rAn: 25,
  rootX: 26,
  rootZ: 27,
} as const;
export const N_JOINTS = 28;
export type Pose = number[];
type PoseSpec = Partial<Record<keyof typeof J, number>>;

export const mk = (o: PoseSpec = {}): Pose => {
  const p = new Array(N_JOINTS).fill(0);
  for (const k in o) p[J[k as keyof typeof J]] = o[k as keyof PoseSpec] as number;
  return p;
};

export const blend = (a: Pose, b: Pose, w: number): Pose => {
  if (w <= 0) return a;
  if (w >= 1) return b;
  const out = new Array(N_JOINTS);
  for (let i = 0; i < N_JOINTS; i++) out[i] = a[i] + (b[i] - a[i]) * w;
  return out;
};

const S = Math.sin;
const C = Math.cos;
const PI = Math.PI;

/** Pose for a named animation at local time t (seconds, already speed scaled). */
export function animPose(id: AnimId, t: number): Pose {
  const breath = S(t * 1.9);
  const base: PoseSpec = {
    lsZ: 0.07,
    rsZ: 0.07,
    lEl: 0.1,
    rEl: 0.1,
    rootY: breath * 0.018,
    wX: breath * 0.012,
    hX: S(t * 1.9 + 1) * 0.01,
  };
  switch (id) {
    case "idle":
      return mk({ ...base, hY: S(t * 0.45) * 0.07, wY: S(t * 0.45) * 0.02, lsX: S(t * 1.1) * 0.03, rsX: -S(t * 1.1) * 0.03 });
    case "talk": {
      const g = S(t * 3.1);
      const g2 = S(t * 2.3 + 1.3);
      const up = 0.5 + 0.5 * S(t * 0.9);
      return mk({
        ...base,
        rsX: -0.9 - up * 0.5 + g * 0.2,
        rsZ: 0.15 + 0.2 * g2,
        rEl: 1.1 + g2 * 0.35,
        lsX: -0.35 - (1 - up) * 0.4 + g2 * 0.12,
        lEl: 0.7 + g * 0.2,
        hX: S(t * 2.4) * 0.06,
        hY: S(t * 0.8) * 0.12,
        wY: S(t * 0.8) * 0.06,
        wX: 0.03,
      });
    }
    case "wave":
      return mk({
        ...base,
        rsZ: 2.55,
        rsX: -0.1,
        rEl: 0.45 + S(t * 10) * 0.45,
        hZ: -0.1,
        hY: 0.12,
        wZ: 0.03,
        lsX: S(t * 1.1) * 0.04,
      });
    case "cheer": {
      const b = Math.abs(S(t * 5.2));
      return mk({
        ...base,
        rootY: b * 0.9,
        lsZ: 2.7 + S(t * 10) * 0.08,
        rsZ: 2.7 - S(t * 10) * 0.08,
        lEl: 0.25,
        rEl: 0.25,
        hX: -0.2,
        lKn: (1 - b) * 0.45,
        rKn: (1 - b) * 0.45,
        lhX: -(1 - b) * 0.25,
        rhX: -(1 - b) * 0.25,
        lAn: (1 - b) * 0.2,
        rAn: (1 - b) * 0.2,
      });
    }
    case "clap": {
      const c = 0.5 + 0.5 * S(t * 11);
      return mk({
        ...base,
        lsX: -0.95,
        rsX: -0.95,
        lsZ: -0.05 + c * 0.32,
        rsZ: -0.05 + c * 0.32,
        lEl: 1.25,
        rEl: 1.25,
        rootY: S(t * 11) * 0.02,
        hX: 0.05,
      });
    }
    case "dance": {
      const s = S(t * 6.2);
      const b = Math.abs(S(t * 6.2));
      return mk({
        rootY: b * 0.35 - 0.25,
        roll: s * 0.07,
        wZ: -s * 0.09,
        wY: s * 0.25,
        lsZ: 1.7 + s * 0.8,
        rsZ: 1.7 - s * 0.8,
        lsX: -0.2,
        rsX: -0.2,
        lEl: 0.6 + s * 0.3,
        rEl: 0.6 - s * 0.3,
        hZ: s * 0.12,
        hX: 0.05,
        lhX: -0.3 - s * 0.15,
        rhX: -0.3 + s * 0.15,
        lKn: 0.55 + (s > 0 ? s * 0.4 : 0),
        rKn: 0.55 + (s < 0 ? -s * 0.4 : 0),
        lhZ: 0.12,
        rhZ: 0.12,
      });
    }
    case "dance2": {
      const s = S(t * 4.4);
      const q = S(t * 8.8);
      return mk({
        rootY: -0.1 + Math.abs(q) * 0.15,
        wY: s * 0.5,
        yaw: s * 0.2,
        lsX: -0.9 + s * 0.9,
        rsX: -0.9 - s * 0.9,
        lsZ: 0.4,
        rsZ: 0.4,
        lEl: 1.1,
        rEl: 1.1,
        hY: -s * 0.25,
        hX: 0.08 + q * 0.04,
        lhX: s * 0.35,
        rhX: -s * 0.35,
        lKn: 0.35 + Math.max(0, -s) * 0.4,
        rKn: 0.35 + Math.max(0, s) * 0.4,
      });
    }
    case "sit":
      return mk({
        ...base,
        rootY: -0.78,
        lhX: -1.2,
        rhX: -1.2,
        lKn: 1.2,
        rKn: 1.2,
        lAn: 0.0,
        rAn: 0.0,
        lhZ: 0.04,
        rhZ: 0.04,
        wX: -0.04 + breath * 0.01,
        lsX: -0.35,
        rsX: -0.35,
        lEl: 0.5,
        rEl: 0.5,
        hY: S(t * 0.45) * 0.06,
      });
    case "point":
      return mk({
        ...base,
        rsX: -1.52,
        rsZ: 0.05,
        rEl: 0.05,
        wY: 0.1,
        hY: -0.15,
        lsX: 0.1,
        hX: -0.03,
      });
    case "think":
      return mk({
        ...base,
        rsX: -1.05,
        rsZ: -0.1,
        rEl: 2.35 + S(t * 1.2) * 0.04,
        lsX: -0.8,
        lsZ: -0.1,
        lEl: 1.9,
        hX: 0.14,
        hZ: 0.12,
        hY: -0.15 + S(t * 0.6) * 0.08,
        wX: 0.06,
        lhX: 0.05,
        lKn: 0.06,
      });
    case "sad":
      return mk({
        ...base,
        rootY: -0.06 + breath * 0.012,
        wX: 0.22,
        hX: 0.5,
        hY: S(t * 0.4) * 0.12,
        lsX: 0.15,
        rsX: 0.15,
        lsZ: 0.02,
        rsZ: 0.02,
        lEl: 0.2,
        rEl: 0.2,
      });
    case "shock": {
      const sh = S(t * 45) * 0.012;
      return mk({
        ...base,
        wX: -0.22 + sh,
        hX: -0.12,
        rootZ: -0.15,
        lsX: -1.05,
        rsX: -1.05,
        lsZ: 0.6,
        rsZ: 0.6,
        lEl: 1.7,
        rEl: 1.7,
        lKn: 0.1,
        rKn: 0.1,
        lhX: -0.05,
        rhX: -0.05,
      });
    }
    case "jump": {
      const ph = (t % 1.2) / 1.2;
      const air = ph < 0.2 ? 0 : ph < 0.8 ? S(((ph - 0.2) / 0.6) * PI) : 0;
      const crouch = ph < 0.2 ? S((ph / 0.2) * PI) : ph > 0.8 ? S(((ph - 0.8) / 0.2) * PI) * 0.7 : 0;
      return mk({
        rootY: air * 3.2 - crouch * 0.7,
        wX: crouch * 0.3,
        lsZ: 0.3 + air * 2.3,
        rsZ: 0.3 + air * 2.3,
        lEl: 0.2,
        rEl: 0.2,
        lhX: -crouch * 0.8 - air * 0.3,
        rhX: -crouch * 0.8 - air * 0.5,
        lKn: crouch * 1.2 + air * 0.5,
        rKn: crouch * 1.2 + air * 0.7,
        hX: -air * 0.15,
      });
    }
    case "laugh": {
      const l = S(t * 15);
      return mk({
        ...base,
        rootY: l * 0.05,
        wX: -0.18 + l * 0.05,
        hX: -0.42 + l * 0.04,
        lsX: -0.7,
        rsX: -0.5,
        lsZ: -0.05,
        rsZ: 0.1,
        lEl: 1.5,
        rEl: 1.2,
        lKn: 0.05,
      });
    }
    case "sleep":
      return mk({
        rootY: -2.0 + breath * 0.012,
        pitch: -PI / 2,
        hX: 0.1,
        hZ: 0.15,
        lsZ: 0.18,
        rsZ: 0.18,
        lEl: 0.15,
        rEl: 0.15,
        lhZ: 0.1,
        rhZ: 0.1,
        wX: breath * 0.015,
      });
    case "crouch":
      return mk({
        ...base,
        rootY: -1.05 + breath * 0.012,
        wX: 0.4,
        lhX: -1.2,
        rhX: -1.2,
        lKn: 2.0,
        rKn: 2.0,
        lAn: -0.3,
        rAn: -0.3,
        lsX: -0.6,
        rsX: -0.6,
        lEl: 0.5,
        rEl: 0.5,
        hX: -0.25,
      });
    case "salute":
      return mk({ ...base, rsX: -0.35, rsZ: 1.25, rEl: 2.45, hX: -0.04, wX: -0.02, lsX: 0.03 });
    case "facepalm":
      return mk({
        ...base,
        rsX: -1.7,
        rsZ: -0.05,
        rEl: 2.55,
        hX: 0.38,
        wX: 0.12,
        lsX: 0.05,
        rootY: -0.03,
      });
    case "hold":
      return mk({
        ...base,
        lsX: -1.1,
        rsX: -1.1,
        lsZ: -0.1,
        rsZ: -0.1,
        lEl: 0.95,
        rEl: 0.95,
        hX: 0.12,
        hY: S(t * 0.5) * 0.06,
      });
    case "angry": {
      const sh = S(t * 28) * 0.012;
      return mk({
        ...base,
        wX: 0.1,
        hX: 0.12 + sh,
        lsX: -0.1,
        rsX: -0.1,
        lsZ: 0.3,
        rsZ: 0.3,
        lEl: 1.75,
        rEl: 1.75,
        rootY: sh,
        lhZ: 0.1,
        rhZ: 0.1,
      });
    }
    case "lookaround":
      return mk({ ...base, hY: S(t * 1.3) * 0.95, wY: S(t * 1.3) * 0.22, hX: S(t * 2.6) * 0.04 });
    case "tpose":
      return mk({ lsZ: PI / 2, rsZ: PI / 2 });
  }
  return mk(base);
}

/** locomotion pose. dist = distance travelled so far, speed in studs/s */
export function gaitPose(gait: Gait, dist: number, speed: number): Pose {
  const g = GAITS[gait];
  const phi = (dist / g.stride) * PI * 2;
  const k = clamp(Math.sqrt(speed / g.speed), 0.35, 1.3);
  const amp = g.amp * k;
  const s = S(phi);
  const c = C(phi);
  const kneeL = Math.max(0, -c) * amp * 1.25;
  const kneeR = Math.max(0, c) * amp * 1.25;
  if (gait === "run") {
    return mk({
      rootY: C(phi * 2) * 0.3 * k + 0.1,
      pitch: 0.2,
      roll: s * 0.03,
      wX: 0.1,
      wY: s * 0.16,
      lhX: s * amp,
      rhX: -s * amp,
      lKn: 0.25 + kneeL * 1.4 + Math.max(0, s) * 0.2,
      rKn: 0.25 + kneeR * 1.4 + Math.max(0, -s) * 0.2,
      lsX: -s * amp * 1.05,
      rsX: s * amp * 1.05,
      lsZ: 0.12,
      rsZ: 0.12,
      lEl: 1.15 + Math.max(0, s) * 0.25,
      rEl: 1.15 + Math.max(0, -s) * 0.25,
      hX: -0.12,
      lAn: -s * 0.3,
      rAn: s * 0.3,
    });
  }
  if (gait === "sneak") {
    return mk({
      rootY: -0.55 + C(phi * 2) * 0.05,
      wX: 0.28,
      wY: s * 0.08,
      lhX: -0.45 + s * amp,
      rhX: -0.45 - s * amp,
      lKn: 0.9 + kneeL * 0.6,
      rKn: 0.9 + kneeR * 0.6,
      lsX: -0.3 - s * amp * 0.5,
      rsX: -0.3 + s * amp * 0.5,
      lEl: 1.0,
      rEl: 1.0,
      hX: -0.2,
      hY: S(phi * 0.5) * 0.25,
      lAn: 0.1,
      rAn: 0.1,
    });
  }
  if (gait === "skip") {
    const b = Math.abs(S(phi));
    return mk({
      rootY: b * 0.55,
      wY: s * 0.12,
      roll: s * 0.04,
      lhX: s * amp * 1.1,
      rhX: -s * amp * 1.1,
      lKn: 0.2 + kneeL,
      rKn: 0.2 + kneeR,
      lsX: -s * amp * 1.2,
      rsX: s * amp * 1.2,
      lsZ: 0.25 + b * 0.5,
      rsZ: 0.25 + b * 0.5,
      lEl: 0.5,
      rEl: 0.5,
      hZ: s * 0.07,
      lAn: -s * 0.2,
      rAn: s * 0.2,
    });
  }
  return mk({
    rootY: C(phi * 2) * 0.12 * k,
    pitch: 0.04,
    roll: s * 0.02,
    wX: 0.03,
    wY: s * 0.1,
    lhX: s * amp,
    rhX: -s * amp,
    lKn: 0.06 + kneeL,
    rKn: 0.06 + kneeR,
    lsX: -s * amp * 0.85,
    rsX: s * amp * 0.85,
    lsZ: 0.07,
    rsZ: 0.07,
    lEl: 0.2 + Math.max(0, s) * 0.2,
    rEl: 0.2 + Math.max(0, -s) * 0.2,
    hX: 0,
    hY: -s * 0.04,
    lAn: -s * 0.2,
    rAn: s * 0.2,
  });
}

export const poseLerp = lerp;
