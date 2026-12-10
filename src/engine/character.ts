import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { Expr, FaceId, Look, ShirtStyle } from "./project";
import { J, Pose } from "./anims";
import { hashStr, rng } from "./util";

/* ------------------------------------------------------------------ geometry cache */
const gcache = new Map<string, THREE.BufferGeometry>();
const cached = (key: string, make: () => THREE.BufferGeometry) => {
  let g = gcache.get(key);
  if (!g) {
    g = make();
    gcache.set(key, g);
  }
  return g;
};
const rbox = (w: number, h: number, d: number, r = 0.1, seg = 3) =>
  cached(`rb${w}|${h}|${d}|${r}|${seg}`, () => new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001)));

/** lathe profile for a rounded cylinder-ish shape (bottom→top) */
function profile(r: number, y0: number, y1: number, rc: number, steps = 6) {
  const pts: THREE.Vector2[] = [];
  pts.push(new THREE.Vector2(0.0001, y0));
  pts.push(new THREE.Vector2(r - rc, y0));
  for (let i = 1; i <= steps; i++) {
    const a = -Math.PI / 2 + (i / steps) * (Math.PI / 2);
    pts.push(new THREE.Vector2(r - rc + Math.cos(a) * rc, y0 + rc + Math.sin(a) * rc));
  }
  for (let i = 1; i <= steps; i++) {
    const a = (i / steps) * (Math.PI / 2);
    pts.push(new THREE.Vector2(r - rc + Math.cos(a) * rc, y1 - rc + Math.sin(a) * rc));
  }
  pts.push(new THREE.Vector2(0.0001, y1));
  return pts;
}
/** open-bottomed dome shell (side from cutY up to the top) */
function domeProfile(r: number, top: number, cutY: number, rc: number, steps = 6) {
  const pts: THREE.Vector2[] = [new THREE.Vector2(r, cutY)];
  pts.push(new THREE.Vector2(r, top - rc));
  for (let i = 1; i <= steps; i++) {
    const a = (i / steps) * (Math.PI / 2);
    pts.push(new THREE.Vector2(r - rc + Math.cos(a) * rc, top - rc + Math.sin(a) * rc));
  }
  pts.push(new THREE.Vector2(0.0001, top));
  return pts;
}
const lathe = (key: string, pts: THREE.Vector2[], seg = 32, phiS = 0, phiL = Math.PI * 2) =>
  cached(key, () => new THREE.LatheGeometry(pts, seg, phiS, phiL));

/* ------------------------------------------------------------------ face textures */
const INK = "#1b1b1f";
const faceCache = new Map<string, THREE.CanvasTexture>();

function faceTexture(expr: Expr, mouth: number, blink: boolean, style: FaceId) {
  const key = `${style}|${expr}|${mouth}|${blink ? 1 : 0}`;
  const hit = faceCache.get(key);
  if (hit) return hit;
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  g.lineCap = "round";
  g.lineJoin = "round";
  g.strokeStyle = INK;
  g.fillStyle = INK;
  const EX = 54;
  const EY = 106;
  const cute = style === "cute";
  const lashes = style === "lashes";
  const cool = style === "cool";

  const eye = (cx: number, mode: string, side: number) => {
    g.save();
    g.fillStyle = INK;
    g.strokeStyle = INK;
    if (mode === "open" || mode === "wide") {
      const rx = mode === "wide" ? 15 : cute ? 15 : 10;
      const ry = mode === "wide" ? 23 : cute ? 22 : 16;
      g.beginPath();
      if (cool) {
        g.ellipse(cx, EY + 4, 13, 10, 0, 0, Math.PI * 2);
        g.fill();
        g.lineWidth = 6;
        g.beginPath();
        g.moveTo(cx - 17, EY - 5);
        g.lineTo(cx + 17, EY - 5);
        g.stroke();
      } else {
        g.ellipse(cx, EY, rx, ry, 0, 0, Math.PI * 2);
        g.fill();
        if (cute || mode === "wide") {
          g.fillStyle = "#fff";
          g.beginPath();
          g.arc(cx + 4, EY - ry * 0.35, cute ? 6 : 4, 0, Math.PI * 2);
          g.fill();
          g.beginPath();
          g.arc(cx - 4, EY + ry * 0.35, 2.6, 0, Math.PI * 2);
          g.fill();
        }
      }
      if (lashes) {
        g.lineWidth = 4.5;
        for (let i = 0; i < 3; i++) {
          g.beginPath();
          g.moveTo(cx + side * 9, EY - 12 + i * 5);
          g.lineTo(cx + side * (20 + i * 2), EY - 20 + i * 6);
          g.stroke();
        }
      }
    } else if (mode === "arc") {
      g.lineWidth = 8;
      g.beginPath();
      g.arc(cx, EY + 10, 16, Math.PI * 1.12, Math.PI * 1.88);
      g.stroke();
    } else if (mode === "closed") {
      g.lineWidth = 7;
      g.beginPath();
      g.arc(cx, EY - 8, 15, Math.PI * 0.12, Math.PI * 0.88);
      g.stroke();
      if (lashes) {
        g.lineWidth = 4;
        for (let i = 0; i < 3; i++) {
          g.beginPath();
          g.moveTo(cx + side * 12, EY + 4 + i * 2);
          g.lineTo(cx + side * (22 + i * 2), EY + 8 + i * 6);
          g.stroke();
        }
      }
    } else if (mode === "heart") {
      g.fillStyle = "#ff3d71";
      g.beginPath();
      const s = 1.15;
      g.moveTo(cx, EY + 22 * s);
      g.bezierCurveTo(cx - 34 * s, EY - 2 * s, cx - 16 * s, EY - 26 * s, cx, EY - 8 * s);
      g.bezierCurveTo(cx + 16 * s, EY - 26 * s, cx + 34 * s, EY - 2 * s, cx, EY + 22 * s);
      g.fill();
    }
    g.restore();
  };
  const brow = (side: number, outer: number, inner: number, lw = 7) => {
    const cx = 128 + side * EX;
    g.lineWidth = lw;
    g.beginPath();
    g.moveTo(cx + side * 17, EY - 32 + outer);
    g.lineTo(cx - side * 17, EY - 32 + inner);
    g.stroke();
  };

  let eyeMode = "open";
  if (expr === "happy") eyeMode = "arc";
  else if (expr === "surprised" || expr === "scared") eyeMode = "wide";
  else if (expr === "sleep" || expr === "cry") eyeMode = "closed";
  else if (expr === "love") eyeMode = "heart";
  else if (blink) eyeMode = "closed";
  eye(128 - EX, eyeMode, -1);
  eye(128 + EX, eyeMode, 1);

  if (expr === "sad") {
    brow(-1, 4, -8);
    brow(1, 4, -8);
  } else if (expr === "angry") {
    brow(-1, -9, 7, 9);
    brow(1, -9, 7, 9);
  } else if (expr === "surprised") {
    brow(-1, -8, -8);
    brow(1, -8, -8);
  } else if (expr === "scared") {
    brow(-1, 0, -12);
    brow(1, 0, -12);
  } else if (expr === "smirk") {
    brow(-1, -10, -6);
    brow(1, 2, 2);
  } else if (expr === "cry") {
    brow(-1, 4, -8);
    brow(1, 4, -8);
  } else if (cool) {
    brow(-1, 0, 4, 8);
    brow(1, 0, 4, 8);
  }

  // blush
  if (cute || expr === "love" || expr === "happy") {
    g.fillStyle = "rgba(255,92,120,0.38)";
    g.beginPath();
    g.ellipse(128 - EX - 12, 152, 17, 10, 0, 0, Math.PI * 2);
    g.ellipse(128 + EX + 12, 152, 17, 10, 0, 0, Math.PI * 2);
    g.fill();
  }

  // mouth
  g.fillStyle = INK;
  g.strokeStyle = INK;
  g.lineWidth = 7;
  const openMouth = (w: number, h: number) => {
    g.beginPath();
    g.ellipse(128, 166, w, h, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#e0566b";
    g.beginPath();
    g.ellipse(128, 166 + h * 0.5, w * 0.6, h * 0.42, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = INK;
  };
  if (expr === "happy" || expr === "love") {
    g.beginPath();
    g.moveTo(88, 148);
    g.quadraticCurveTo(128, 148, 168, 148);
    g.quadraticCurveTo(160, 206, 128, 206);
    g.quadraticCurveTo(96, 206, 88, 148);
    g.fill();
    g.fillStyle = "#e0566b";
    g.beginPath();
    g.ellipse(128, 196, 18, 9, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#fff";
    g.fillRect(104, 148, 48, 9);
  } else if (expr === "surprised") {
    g.beginPath();
    g.ellipse(128, 174, 15 + mouth * 3, 21 + mouth * 3, 0, 0, Math.PI * 2);
    g.fill();
  } else if (expr === "cry") {
    g.beginPath();
    g.moveTo(94, 190);
    g.quadraticCurveTo(128, 140, 162, 190);
    g.quadraticCurveTo(128, 176, 94, 190);
    g.fill();
    g.fillStyle = "rgba(90,170,255,0.9)";
    for (const sx of [-1, 1]) {
      g.beginPath();
      g.moveTo(128 + sx * (EX - 6), EY + 18);
      g.quadraticCurveTo(128 + sx * (EX + 10), EY + 60, 128 + sx * (EX + 2), EY + 96);
      g.quadraticCurveTo(128 + sx * (EX - 14), EY + 58, 128 + sx * (EX - 6), EY + 18);
      g.fill();
    }
    g.fillStyle = INK;
  } else if (expr === "sleep") {
    g.beginPath();
    g.ellipse(128, 168, 8 + mouth * 3, 6 + mouth * 3, 0, 0, Math.PI * 2);
    g.fill();
  } else if (mouth > 0) {
    openMouth(mouth === 1 ? 17 : 21, mouth === 1 ? 9 : 17);
  } else if (expr === "scared") {
    g.beginPath();
    g.ellipse(128, 170, 19, 13, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#fff";
    g.fillRect(114, 158, 28, 6);
  } else if (expr === "sad") {
    g.beginPath();
    g.moveTo(100, 176);
    g.quadraticCurveTo(128, 154, 156, 176);
    g.stroke();
  } else if (expr === "angry") {
    g.beginPath();
    g.moveTo(98, 174);
    g.quadraticCurveTo(128, 160, 158, 174);
    g.stroke();
  } else if (expr === "smirk") {
    g.beginPath();
    g.moveTo(100, 168);
    g.quadraticCurveTo(138, 182, 164, 150);
    g.stroke();
  } else {
    // neutral – the classic Roblox smile
    g.beginPath();
    g.moveTo(94, 158);
    g.quadraticCurveTo(128, 192, 162, 158);
    g.stroke();
    if (lashes) {
      g.strokeStyle = "#d6336c";
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(94, 158);
      g.quadraticCurveTo(128, 192, 162, 158);
      g.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.generateMipmaps = true;
  faceCache.set(key, tex);
  return tex;
}

/* ------------------------------------------------------------------ shirt textures */
function shirtTexture(style: ShirtStyle, _c1: string, c2: string) {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 210;
  const g = c.getContext("2d")!;
  const W = 256;
  const H = 210;
  g.lineJoin = "round";
  g.lineCap = "round";
  if (style === "stripes") {
    g.fillStyle = c2;
    for (let y = 8; y < H; y += 42) g.fillRect(0, y, W, 20);
  } else if (style === "star") {
    g.fillStyle = c2;
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 30 : 74;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      g.lineTo(W / 2 + Math.cos(a) * r, 98 + Math.sin(a) * r);
    }
    g.closePath();
    g.fill();
  } else if (style === "heart") {
    g.fillStyle = c2;
    g.beginPath();
    g.moveTo(W / 2, 168);
    g.bezierCurveTo(W / 2 - 100, 96, W / 2 - 52, 22, W / 2, 68);
    g.bezierCurveTo(W / 2 + 52, 22, W / 2 + 100, 96, W / 2, 168);
    g.fill();
  } else if (style === "smile") {
    g.fillStyle = c2;
    g.beginPath();
    g.arc(W / 2, 100, 64, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#1b1b1f";
    g.beginPath();
    g.ellipse(W / 2 - 22, 84, 8, 14, 0, 0, Math.PI * 2);
    g.ellipse(W / 2 + 22, 84, 8, 14, 0, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = "#1b1b1f";
    g.lineWidth = 8;
    g.beginPath();
    g.arc(W / 2, 108, 34, 0.2 * Math.PI, 0.8 * Math.PI);
    g.stroke();
  } else if (style === "hoodie") {
    g.fillStyle = "rgba(0,0,0,0.12)";
    g.beginPath();
    g.moveTo(52, 118);
    g.lineTo(204, 118);
    g.lineTo(226, H);
    g.lineTo(30, H);
    g.closePath();
    g.fill();
    g.strokeStyle = "rgba(0,0,0,0.25)";
    g.lineWidth = 5;
    g.stroke();
    g.strokeStyle = c2;
    g.lineWidth = 7;
    for (const sx of [-1, 1]) {
      g.beginPath();
      g.moveTo(W / 2 + sx * 22, 8);
      g.lineTo(W / 2 + sx * 26, 72);
      g.stroke();
    }
  } else if (style === "suit") {
    g.fillStyle = "#f6f6f6";
    g.beginPath();
    g.moveTo(W / 2 - 46, 0);
    g.lineTo(W / 2 + 46, 0);
    g.lineTo(W / 2, 150);
    g.closePath();
    g.fill();
    g.fillStyle = c2;
    g.beginPath();
    g.moveTo(W / 2 - 12, 6);
    g.lineTo(W / 2 + 12, 6);
    g.lineTo(W / 2 + 16, 120);
    g.lineTo(W / 2, 140);
    g.lineTo(W / 2 - 16, 120);
    g.closePath();
    g.fill();
    g.strokeStyle = "rgba(0,0,0,0.28)";
    g.lineWidth = 6;
    g.beginPath();
    g.moveTo(W / 2 - 46, 0);
    g.lineTo(W / 2, 150);
    g.lineTo(W / 2 + 46, 0);
    g.stroke();
  } else if (style === "overalls") {
    g.fillStyle = c2;
    g.fillRect(34, 82, W - 68, H - 82);
    g.fillRect(34, 0, 30, 90);
    g.fillRect(W - 64, 0, 30, 90);
    g.fillStyle = "rgba(0,0,0,0.18)";
    g.fillRect(90, 118, 76, 50);
    g.fillStyle = "#f2c94c";
    g.beginPath();
    g.arc(49, 84, 9, 0, Math.PI * 2);
    g.arc(W - 49, 84, 9, 0, Math.PI * 2);
    g.fill();
  } else if (style === "jersey") {
    g.fillStyle = c2;
    g.fillRect(0, 0, W, 18);
    g.fillRect(0, H - 18, W, 18);
    g.font = "900 130px Fredoka, Arial Black, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("7", W / 2, 112);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/* ------------------------------------------------------------------ materials */
const mat = (color: string, rough = 0.48, clear = 0.32) =>
  new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(color),
    roughness: rough,
    metalness: 0,
    clearcoat: clear,
    clearcoatRoughness: 0.4,
  });

export interface CharacterOptions {
  seed: number;
}

/* ------------------------------------------------------------------ character */
export class Character {
  root = new THREE.Group();
  hips = new THREE.Group();
  waist = new THREE.Group();
  neck = new THREE.Group();
  head = new THREE.Group();
  lSh = new THREE.Group();
  rSh = new THREE.Group();
  lEl = new THREE.Group();
  rEl = new THREE.Group();
  lHip = new THREE.Group();
  rHip = new THREE.Group();
  lKn = new THREE.Group();
  rKn = new THREE.Group();
  lAn = new THREE.Group();
  rAn = new THREE.Group();
  faceMat!: THREE.MeshStandardMaterial;
  look: Look;
  seed: number;
  private mats: THREE.Material[] = [];
  private curFace = "";
  private shirtTex?: THREE.Texture;

  constructor(look: Look, seed = 1) {
    this.look = look;
    this.seed = seed;
    this.build();
  }

  private m(color: string, rough?: number, clear?: number) {
    const x = mat(color, rough, clear);
    this.mats.push(x);
    return x;
  }

  private mesh(geo: THREE.BufferGeometry, material: THREE.Material, parent: THREE.Object3D, x = 0, y = 0, z = 0) {
    const m = new THREE.Mesh(geo, material);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  private build() {
    const L = this.look;
    const skin = this.m(L.skin, 0.55, 0.25);
    const shirt = this.m(L.shirt);
    const pants = this.m(L.pants, 0.55, 0.2);
    const shoes = this.m(L.shoes, 0.4, 0.5);
    const sole = this.m(L.shoes.toLowerCase() === "#ffffff" ? "#d9dde3" : "#f2f2f2", 0.6, 0.1);
    const hair = this.m(L.hairColor, 0.5, 0.35);
    const acc = this.m(L.accColor, 0.5, 0.3);
    const longSleeve = L.sleeves === "long";
    const hasSleeve = L.sleeves !== "none";
    const longPants = L.pantsStyle === "long";
    const armSkinLow = longSleeve ? shirt : skin;
    const armTop = hasSleeve ? shirt : skin;

    this.root.add(this.hips);
    this.hips.position.y = 2.5;

    // lower torso
    this.mesh(rbox(2, 0.46, 1, 0.12), L.pantsStyle === "skirt" ? shirt : pants, this.hips, 0, 0.19, 0);
    this.hips.add(this.waist);
    this.waist.position.y = 0.4;
    // upper torso
    this.mesh(rbox(2, 1.62, 1, 0.16), shirt, this.waist, 0, 0.8, 0);
    if (L.shirtStyle !== "plain") {
      this.shirtTex = shirtTexture(L.shirtStyle, L.shirt, L.shirt2);
      const dm = new THREE.MeshStandardMaterial({
        map: this.shirtTex,
        transparent: true,
        roughness: 0.6,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      this.mats.push(dm);
      const d = new THREE.Mesh(new THREE.PlaneGeometry(1.94, 1.59), dm);
      d.position.set(0, 0.8, 0.508);
      d.receiveShadow = true;
      this.waist.add(d);
    }
    if (L.shirtStyle === "hoodie") {
      const hood = this.m(L.shirt, 0.8, 0.05);
      const t = this.mesh(cached("hood", () => new THREE.TorusGeometry(0.62, 0.2, 10, 20, Math.PI * 1.6)), hood, this.waist, 0, 1.62, -0.18);
      t.rotation.set(Math.PI / 2 - 0.3, 0, Math.PI * 0.7);
    }

    // neck + head
    this.waist.add(this.neck);
    this.neck.position.y = 1.6;
    this.neck.add(this.head);
    this.head.position.y = 0.62;
    this.mesh(lathe("head", profile(0.6, -0.6, 0.6, 0.2, 7), 40), skin, this.head);
    this.faceMat = new THREE.MeshStandardMaterial({
      transparent: true,
      roughness: 0.55,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
      depthWrite: false,
    });
    this.mats.push(this.faceMat);
    const faceGeo = cached(
      "facepatch",
      () => new THREE.CylinderGeometry(0.603, 0.603, 0.9, 28, 1, true, -0.75, 1.5)
    );
    const face = new THREE.Mesh(faceGeo, this.faceMat);
    face.position.y = -0.04;
    face.renderOrder = 2;
    this.head.add(face);
    this.setFace("neutral", 0, false);

    // arms
    const arm = (sh: THREE.Group, el: THREE.Group, side: number) => {
      this.waist.add(sh);
      sh.position.set(side * 1.5, 1.52, 0);
      this.mesh(rbox(0.96, 1.2, 0.96, 0.15), armTop, sh, 0, -0.55, 0);
      sh.add(el);
      el.position.y = -1.05;
      this.mesh(rbox(0.94, 0.92, 0.94, 0.14), armSkinLow, el, 0, -0.4, 0);
      const hand = new THREE.Group();
      el.add(hand);
      hand.position.y = -0.78;
      this.mesh(rbox(0.9, 0.38, 0.9, 0.14), skin, hand, 0, -0.1, 0);
    };
    arm(this.lSh, this.lEl, 1);
    arm(this.rSh, this.rEl, -1);

    // legs
    const leg = (hip: THREE.Group, kn: THREE.Group, an: THREE.Group, side: number) => {
      this.hips.add(hip);
      hip.position.set(side * 0.5, 0.0, 0);
      const upperMat = longPants || L.pantsStyle === "shorts" ? pants : L.pantsStyle === "skirt" ? skin : pants;
      this.mesh(rbox(0.98, 1.3, 0.98, 0.15), upperMat, hip, 0, -0.55, 0);
      hip.add(kn);
      kn.position.y = -1.2;
      this.mesh(rbox(0.96, 1.1, 0.96, 0.14), longPants ? pants : skin, kn, 0, -0.5, 0);
      kn.add(an);
      an.position.y = -1.0;
      this.mesh(rbox(0.98, 0.38, 1.12, 0.14), shoes, an, 0, -0.12, 0.06);
      this.mesh(rbox(1.0, 0.1, 1.14, 0.04, 2), sole, an, 0, -0.27, 0.06);
    };
    leg(this.lHip, this.lKn, this.lAn, 1);
    leg(this.rHip, this.rKn, this.rAn, -1);

    if (L.pantsStyle === "skirt") {
      const sk = this.m(L.pants, 0.6, 0.15);
      const geo = cached("skirt", () => new THREE.CylinderGeometry(1.2, 1.85, 1.15, 12, 1, true));
      const s = this.mesh(geo, sk, this.hips, 0, -0.22, 0);
      s.scale.z = 0.72;
      (s.material as THREE.Material).side = THREE.DoubleSide;
    }

    this.buildHair(hair);
    for (const a of L.accessories) this.buildAccessory(a, acc, hair);

    this.root.scale.setScalar(L.scale);
    if (L.scale < 0.9) this.head.scale.setScalar(1.14);
    this.root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        o.matrixAutoUpdate = true;
      }
    });
  }

  private band(
    hair: THREE.Material,
    r: number,
    top: number,
    cutY: number,
    phiDeg: number,
    lenDeg: number,
    rc = 0.22
  ) {
    const key = `band${r}|${top}|${cutY}|${phiDeg}|${lenDeg}`;
    const g = lathe(key, domeProfile(r, top, cutY, rc), Math.max(6, Math.round(lenDeg / 7)), (phiDeg * Math.PI) / 180, (lenDeg * Math.PI) / 180);
    const m = new THREE.Mesh(g, hair);
    m.castShadow = true;
    m.receiveShadow = true;
    (m.material as THREE.Material).side = THREE.DoubleSide;
    this.head.add(m);
    return m;
  }

  private cap(hair: THREE.Material, front = 0.3, side = 0.1, back = -0.1) {
    const r = 0.655;
    const top = 0.665;
    this.band(hair, r, top, front, -58, 116);
    this.band(hair, r, top, side, 58, 52);
    this.band(hair, r, top, side, -110, 52);
    this.band(hair, r, top, back, 110, 140);
  }

  private buildHair(hair: THREE.Material) {
    const id = this.look.hair;
    const H = this.head;
    const R = rng(this.seed * 977 + 13);
    switch (id) {
      case "bald":
        break;
      case "short":
        this.cap(hair);
        break;
      case "spiky": {
        this.cap(hair, 0.32);
        const cone = cached("cone", () => new THREE.ConeGeometry(0.17, 0.55, 8));
        for (let i = 0; i < 11; i++) {
          const a = (i / 11) * Math.PI * 2;
          const rad = i === 0 ? 0 : 0.34;
          const m = this.mesh(cone, hair, H, Math.sin(a) * rad, 0.82, Math.cos(a) * rad - 0.05);
          m.rotation.set(Math.cos(a) * 0.5, 0, -Math.sin(a) * 0.5);
        }
        break;
      }
      case "long": {
        this.cap(hair, 0.3, -0.5, -1.55);
        this.mesh(rbox(1.42, 2.3, 0.36, 0.15), hair, H, 0, -0.55, -0.55);
        this.mesh(rbox(0.3, 1.5, 0.7, 0.12), hair, H, 0.66, -0.2, -0.12);
        this.mesh(rbox(0.3, 1.5, 0.7, 0.12), hair, H, -0.66, -0.2, -0.12);
        break;
      }
      case "ponytail": {
        this.cap(hair, 0.3, 0.1, -0.2);
        this.mesh(cached("pt-ball", () => new THREE.SphereGeometry(0.2, 14, 10)), hair, H, 0, 0.3, -0.72);
        const t = this.mesh(cached("pt-tail", () => new THREE.CapsuleGeometry(0.24, 1.1, 6, 12)), hair, H, 0, -0.3, -0.95);
        t.rotation.x = -0.28;
        break;
      }
      case "bun": {
        this.cap(hair);
        this.mesh(cached("bun", () => new THREE.SphereGeometry(0.34, 16, 12)), hair, H, 0, 0.88, -0.2);
        break;
      }
      case "afro": {
        const a = cached("afro-a", () => new THREE.SphereGeometry(0.84, 24, 16, 0, Math.PI * 2, 0, 1.47));
        const b = cached("afro-b", () => new THREE.SphereGeometry(0.84, 24, 16, Math.PI * 0.55, Math.PI * 1.9, 1.47, 0.85));
        const ma = this.mesh(a, hair, H, 0, 0.28, -0.08);
        const mb = this.mesh(b, hair, H, 0, 0.28, -0.08);
        (ma.material as THREE.Material).side = THREE.DoubleSide;
        void mb;
        break;
      }
      case "mohawk": {
        for (let i = 0; i < 6; i++) {
          const h = 0.55 + Math.sin((i / 5) * Math.PI) * 0.35;
          this.mesh(rbox(0.22, h, 0.26, 0.08), hair, H, 0, 0.6 + h / 2 - 0.05, 0.4 - i * 0.2);
        }
        break;
      }
      case "bob": {
        this.band(hair, 0.665, 0.675, 0.3, -58, 116);
        this.band(hair, 0.665, 0.675, -0.38, 58, 52);
        this.band(hair, 0.665, 0.675, -0.38, -110, 52);
        this.band(hair, 0.665, 0.675, -0.6, 110, 140);
        break;
      }
      case "swoop": {
        this.cap(hair, 0.34);
        const m = this.mesh(rbox(1.0, 0.3, 0.5, 0.14), hair, H, 0.18, 0.58, 0.38);
        m.rotation.set(0.35, 0, -0.3);
        break;
      }
      case "pigtails": {
        this.cap(hair);
        for (const s of [-1, 1]) {
          this.mesh(cached("pg-ball", () => new THREE.SphereGeometry(0.16, 12, 8)), hair, H, s * 0.72, 0.2, -0.12);
          const t = this.mesh(cached("pg-tail", () => new THREE.CapsuleGeometry(0.2, 0.95, 6, 10)), hair, H, s * 0.84, -0.35, -0.12);
          t.rotation.z = -s * 0.12;
        }
        break;
      }
      case "messy": {
        this.cap(hair, 0.33);
        for (let i = 0; i < 9; i++) {
          const m = this.mesh(rbox(0.32, 0.3, 0.32, 0.1), hair, H, (R() - 0.5) * 0.9, 0.7 + R() * 0.12, (R() - 0.5) * 0.9);
          m.rotation.set(R() * 0.8, R() * 3, R() * 0.8);
        }
        break;
      }
    }
  }

  private buildAccessory(id: string, acc: THREE.Material, hair: THREE.Material) {
    const H = this.head;
    const dark = this.m("#16161a", 0.35, 0.5);
    const gold = this.m("#f6c343", 0.25, 0.6);
    (gold as THREE.MeshPhysicalMaterial).metalness = 0.8;
    switch (id) {
      case "cap": {
        const g = lathe("capdome", domeProfile(0.7, 0.73, 0.26, 0.24), 32);
        const d = this.mesh(g, acc, H);
        (d.material as THREE.Material).side = THREE.DoubleSide;
        const brim = this.mesh(rbox(0.9, 0.07, 0.62, 0.03), acc, H, 0, 0.27, 0.78);
        brim.rotation.x = 0.1;
        this.mesh(cached("sph-s", () => new THREE.SphereGeometry(0.06, 8, 6)), acc, H, 0, 0.74, 0);
        break;
      }
      case "beanie": {
        const g = lathe("beaniedome", domeProfile(0.71, 0.78, 0.2, 0.3), 32);
        const d = this.mesh(g, acc, H);
        (d.material as THREE.Material).side = THREE.DoubleSide;
        const cuff = this.mesh(cached("cuff", () => new THREE.TorusGeometry(0.69, 0.08, 8, 32)), acc, H, 0, 0.22, 0);
        cuff.rotation.x = Math.PI / 2;
        this.mesh(cached("pom", () => new THREE.SphereGeometry(0.2, 12, 10)), acc, H, 0, 0.9, 0);
        break;
      }
      case "tophat": {
        this.mesh(cached("th-body", () => new THREE.CylinderGeometry(0.5, 0.52, 0.95, 24)), acc, H, 0, 1.1, 0);
        this.mesh(cached("th-brim", () => new THREE.CylinderGeometry(0.88, 0.88, 0.07, 28)), acc, H, 0, 0.64, 0);
        this.mesh(cached("th-band", () => new THREE.CylinderGeometry(0.535, 0.545, 0.2, 24)), gold, H, 0, 0.8, 0);
        break;
      }
      case "crown": {
        this.mesh(cached("cr-ring", () => new THREE.CylinderGeometry(0.5, 0.55, 0.3, 20, 1, true)), gold, H, 0, 0.74, 0).material.side = THREE.DoubleSide;
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          this.mesh(cached("cr-cone", () => new THREE.ConeGeometry(0.11, 0.3, 6)), gold, H, Math.sin(a) * 0.52, 1.0, Math.cos(a) * 0.52);
        }
        break;
      }
      case "headphones": {
        const band = this.mesh(cached("hp-band", () => new THREE.TorusGeometry(0.72, 0.065, 8, 24, Math.PI)), dark, H, 0, 0.02, 0);
        band.rotation.set(0, 0, 0);
        for (const s of [-1, 1]) {
          const cup = this.mesh(cached("hp-cup", () => new THREE.CylinderGeometry(0.24, 0.24, 0.2, 20)), acc, H, s * 0.7, 0.02, 0);
          cup.rotation.z = Math.PI / 2;
        }
        break;
      }
      case "glasses": {
        for (const s of [-1, 1]) {
          const r = this.mesh(cached("gl-ring", () => new THREE.TorusGeometry(0.19, 0.025, 8, 20)), dark, H, s * 0.22, 0.04, 0.6);
          r.scale.y = 0.85;
        }
        this.mesh(rbox(0.1, 0.03, 0.03, 0.01, 1), dark, H, 0, 0.07, 0.605);
        break;
      }
      case "sunglasses": {
        for (const s of [-1, 1]) this.mesh(rbox(0.38, 0.22, 0.06, 0.05), dark, H, s * 0.22, 0.06, 0.6);
        this.mesh(rbox(0.12, 0.04, 0.04, 0.01, 1), dark, H, 0, 0.1, 0.605);
        break;
      }
      case "backpack": {
        const bp = this.mesh(rbox(1.5, 1.7, 0.6, 0.2), acc, this.waist, 0, 0.8, -0.8);
        bp.receiveShadow = true;
        this.mesh(rbox(1.1, 0.7, 0.2, 0.1), dark, this.waist, 0, 0.45, -1.18);
        for (const s of [-1, 1]) this.mesh(rbox(0.2, 1.5, 0.08, 0.03), dark, this.waist, s * 0.62, 0.85, 0.52);
        break;
      }
      case "scarf": {
        const t = this.mesh(cached("scarf", () => new THREE.TorusGeometry(0.66, 0.24, 10, 24)), acc, this.waist, 0, 1.62, 0);
        t.rotation.x = Math.PI / 2;
        t.scale.set(1, 0.8, 1);
        this.mesh(rbox(0.45, 1.2, 0.14, 0.06), acc, this.waist, 0.4, 1.0, 0.7);
        break;
      }
      case "catears": {
        for (const s of [-1, 1]) {
          const e = this.mesh(cached("ear", () => new THREE.ConeGeometry(0.22, 0.5, 4)), hair === acc ? acc : acc, H, s * 0.4, 0.88, -0.05);
          e.rotation.z = -s * 0.25;
          e.rotation.y = Math.PI / 4;
        }
        break;
      }
      case "cape": {
        const g = cached("cape", () => {
          const b = new THREE.BoxGeometry(1.95, 2.5, 0.08, 4, 6, 1);
          b.translate(0, -1.25, 0);
          return b;
        });
        const m = this.mesh(g, acc, this.waist, 0, 1.55, -0.6);
        m.rotation.x = 0.12;
        (m.material as THREE.Material).side = THREE.DoubleSide;
        break;
      }
      case "apron": {
        this.mesh(rbox(1.7, 1.9, 0.06, 0.04), acc, this.waist, 0, 0.55, 0.54);
        this.mesh(rbox(0.14, 0.9, 0.05, 0.02), acc, this.waist, 0.55, 1.4, 0.52);
        this.mesh(rbox(0.14, 0.9, 0.05, 0.02), acc, this.waist, -0.55, 1.4, 0.52);
        break;
      }
    }
  }

  setFace(expr: Expr, mouth: number, blink: boolean) {
    const key = `${expr}|${mouth}|${blink ? 1 : 0}`;
    if (key === this.curFace) return;
    this.curFace = key;
    this.faceMat.map = faceTexture(expr, mouth, blink, this.look.face);
    this.faceMat.needsUpdate = true;
  }

  apply(p: Pose) {
    this.hips.position.set(p[J.rootX], 2.5 + p[J.rootY], p[J.rootZ]);
    this.hips.rotation.set(p[J.pitch], p[J.yaw], p[J.roll], "YXZ");
    this.waist.rotation.set(p[J.wX], p[J.wY], p[J.wZ]);
    this.neck.rotation.set(p[J.hX], p[J.hY], p[J.hZ]);
    this.lSh.rotation.set(p[J.lsX], p[J.lsY], p[J.lsZ]);
    this.rSh.rotation.set(p[J.rsX], -p[J.rsY], -p[J.rsZ]);
    this.lEl.rotation.x = -p[J.lEl];
    this.rEl.rotation.x = -p[J.rEl];
    this.lHip.rotation.set(p[J.lhX], 0, p[J.lhZ]);
    this.rHip.rotation.set(p[J.rhX], 0, -p[J.rhZ]);
    this.lKn.rotation.x = p[J.lKn];
    this.rKn.rotation.x = p[J.rKn];
    this.lAn.rotation.x = p[J.lAn];
    this.rAn.rotation.x = p[J.rAn];
  }

  headWorld(out: THREE.Vector3, up = 1.0) {
    this.root.updateWorldMatrix(true, true);
    return this.head.localToWorld(out.set(0, up, 0));
  }

  lookKey() {
    return JSON.stringify(this.look);
  }

  dispose() {
    this.mats.forEach((m) => m.dispose());
    this.shirtTex?.dispose();
  }
}

export const lookHash = (l: Look) => hashStr(JSON.stringify(l));
