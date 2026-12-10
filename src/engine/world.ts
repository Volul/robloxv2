import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { rng } from "./util";

export interface Place {
  name: string;
  x: number;
  z: number;
  rot: number; // degrees (heading that faces the thing)
}

export interface World {
  group: THREE.Group;
  places: Place[];
  lamps: THREE.Vector3[];
  windowMats: THREE.MeshStandardMaterial[];
  bulbMat: THREE.MeshStandardMaterial;
  glowSprites: THREE.Sprite[];
  cloudMat: THREE.MeshStandardMaterial;
  clouds: THREE.Group;
  water: THREE.Mesh[];
  update(t: number): void;
}

/* ------------------------------------------------------------------ texture helpers */
function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, repeat?: [number, number], srgb = true) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
  }
  return t;
}

function grassTexture(repeat: number) {
  const r = rng(5);
  return canvasTex(
    512,
    512,
    (g) => {
      g.fillStyle = "#6fbe4a";
      g.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 900; i++) {
        const x = r() * 512;
        const y = r() * 512;
        const s = 8 + r() * 46;
        g.fillStyle = r() > 0.5 ? "rgba(120,205,70,0.20)" : "rgba(52,140,52,0.16)";
        for (const ox of [-512, 0, 512])
          for (const oy of [-512, 0, 512]) {
            g.beginPath();
            g.arc(x + ox, y + oy, s, 0, Math.PI * 2);
            g.fill();
          }
      }
      // faint stud grid
      g.fillStyle = "rgba(255,255,255,0.045)";
      for (let x = 16; x < 512; x += 64) for (let y = 16; y < 512; y += 64) g.fillRect(x, y, 3, 3);
    },
    [repeat, repeat]
  );
}

function roadTexture(len: number) {
  return canvasTex(
    256,
    256,
    (g) => {
      g.fillStyle = "#77757a";
      g.fillRect(0, 0, 256, 256);
      const r = rng(9);
      for (let i = 0; i < 1500; i++) {
        g.fillStyle = `rgba(${r() > 0.5 ? 255 : 0},${r() > 0.5 ? 255 : 0},${r() > 0.5 ? 255 : 0},0.035)`;
        g.fillRect(r() * 256, r() * 256, 2, 2);
      }
      g.fillStyle = "#f2c230";
      g.fillRect(0, 122, 150, 5);
      g.fillRect(0, 130, 150, 5);
      g.fillStyle = "#e8e8ea";
      g.fillRect(0, 6, 256, 4);
      g.fillRect(0, 246, 256, 4);
    },
    [len / 48, 1]
  );
}

function cobbleTexture() {
  const r = rng(12);
  return canvasTex(
    512,
    512,
    (g) => {
      g.fillStyle = "#8d877e";
      g.fillRect(0, 0, 512, 512);
      const rows = 16;
      const h = 512 / rows;
      for (let j = 0; j < rows; j++) {
        const cols = 8;
        const w = 512 / cols;
        const off = j % 2 ? w / 2 : 0;
        for (let i = -1; i < cols; i++) {
          const l = 150 + r() * 40;
          g.fillStyle = `rgb(${l + 16},${l + 8},${l - 6})`;
          g.fillRect(i * w + off + 2, j * h + 2, w - 4, h - 4);
        }
      }
    },
    [9, 9]
  );
}

export function woodTexture() {
  const r = rng(3);
  return canvasTex(256, 256, (g) => {
    g.fillStyle = "#9a6a3a";
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 40; i++) {
      g.fillStyle = `rgba(60,30,10,${0.05 + r() * 0.1})`;
      g.fillRect(0, r() * 256, 256, 1 + r() * 3);
    }
  });
}

function signTex(text: string, bg: string, fg: string, w = 512, h = 128) {
  return canvasTex(w, h, (g) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = fg;
    g.lineWidth = 8;
    g.strokeRect(8, 8, w - 16, h - 16);
    g.fillStyle = fg;
    let fs = h * 0.55;
    g.font = `700 ${fs}px Fredoka, "Arial Rounded MT Bold", Arial, sans-serif`;
    while (g.measureText(text).width > w - 50 && fs > 20) {
      fs -= 4;
      g.font = `700 ${fs}px Fredoka, "Arial Rounded MT Bold", Arial, sans-serif`;
    }
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(text, w / 2, h / 2 + 4);
  });
}

function clockTex() {
  return canvasTex(256, 256, (g) => {
    g.fillStyle = "#f8f4e8";
    g.beginPath();
    g.arc(128, 128, 120, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = "#2c2f36";
    g.lineWidth = 10;
    g.stroke();
    g.fillStyle = "#2c2f36";
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      g.fillRect(128 + Math.sin(a) * 96 - 3, 128 - Math.cos(a) * 96 - 3, 7, 7);
    }
    g.lineCap = "round";
    g.lineWidth = 9;
    g.beginPath();
    g.moveTo(128, 128);
    g.lineTo(128 + 40, 128 - 20);
    g.stroke();
    g.lineWidth = 6;
    g.beginPath();
    g.moveTo(128, 128);
    g.lineTo(128 - 8, 128 - 82);
    g.stroke();
  });
}

function glowTexture() {
  return canvasTex(128, 128, (g) => {
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, "rgba(255,226,160,1)");
    gr.addColorStop(0.25, "rgba(255,200,110,0.55)");
    gr.addColorStop(1, "rgba(255,170,80,0)");
    g.fillStyle = gr;
    g.fillRect(0, 0, 128, 128);
  });
}

/* ------------------------------------------------------------------ batching */
class Batcher {
  private map = new Map<THREE.Material, THREE.BufferGeometry[]>();
  private stack: THREE.Matrix4[] = [new THREE.Matrix4()];
  constructor(private cast: boolean) {}
  push(x: number, y: number, z: number, ry = 0) {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)),
      new THREE.Vector3(1, 1, 1)
    );
    this.stack.push(this.stack[this.stack.length - 1].clone().multiply(m));
  }
  pop() {
    this.stack.pop();
  }
  add(
    geo: THREE.BufferGeometry,
    material: THREE.Material,
    x = 0,
    y = 0,
    z = 0,
    rx = 0,
    ry = 0,
    rz = 0,
    sx = 1,
    sy = 1,
    sz = 1
  ) {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
      new THREE.Vector3(sx, sy, sz)
    );
    const full = this.stack[this.stack.length - 1].clone().multiply(m);
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const k of Object.keys(g.attributes)) if (k !== "position" && k !== "normal" && k !== "uv") g.deleteAttribute(k);
    if (!g.attributes.uv) g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array((g.attributes.position.count || 0) * 2), 2));
    g.applyMatrix4(full);
    const l = this.map.get(material) ?? [];
    l.push(g);
    this.map.set(material, l);
  }
  build(parent: THREE.Object3D) {
    for (const [material, list] of this.map) {
      const merged = mergeGeometries(list, false);
      if (!merged) continue;
      const mesh = new THREE.Mesh(merged, material);
      mesh.castShadow = this.cast;
      mesh.receiveShadow = true;
      parent.add(mesh);
      list.forEach((g) => g.dispose());
    }
    this.map.clear();
  }
}

/* ------------------------------------------------------------------ world */
const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL = new THREE.CylinderGeometry(1, 1, 1, 20);
const SPH = new THREE.SphereGeometry(1, 16, 12);
const rb = (() => {
  const c = new Map<string, THREE.BufferGeometry>();
  return (w: number, h: number, d: number, r = 0.25) => {
    const k = `${w}|${h}|${d}|${r}`;
    let g = c.get(k);
    if (!g) {
      g = new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2 - 0.01, h / 2 - 0.01, d / 2 - 0.01));
      c.set(k, g);
    }
    return g;
  };
})();

interface HouseOpts {
  w: number;
  d: number;
  floors: number;
  wall: string;
  roof: string;
  trim: string;
  door: string;
  style: "gable" | "hip" | "flat";
  chimney?: boolean;
  awning?: [string, string];
  sign?: { text: string; bg: string; fg: string };
}

export function buildWorld(): World {
  const group = new THREE.Group();
  const solid = new Batcher(true);
  const far = new Batcher(false);
  const places: Place[] = [];
  const lamps: THREE.Vector3[] = [];
  const glowSprites: THREE.Sprite[] = [];
  const water: THREE.Mesh[] = [];
  const R = rng(2024);

  const mats = new Map<string, THREE.MeshStandardMaterial>();
  const M = (color: string, rough = 0.62, metal = 0) => {
    const k = `${color}|${rough}|${metal}`;
    let m = mats.get(k);
    if (!m) {
      m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
      mats.set(k, m);
    }
    return m;
  };
  const windowMats = [0, 1, 2].map(
    (i) =>
      new THREE.MeshStandardMaterial({
        color: "#9ccaf0",
        roughness: 0.08,
        metalness: 0.35,
        emissive: new THREE.Color("#ffb55c"),
        emissiveIntensity: 0,
        envMapIntensity: 1.4 + i * 0,
      })
  );
  const bulbMat = new THREE.MeshStandardMaterial({
    color: "#fff2c8",
    emissive: new THREE.Color("#ffd27a"),
    emissiveIntensity: 0.1,
    roughness: 0.3,
  });

  /* ---- ground */
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(4000, 4000),
    new THREE.MeshStandardMaterial({ map: grassTexture(160), roughness: 0.95 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  group.add(ground);

  /* ---- roads */
  const roadLen = 520;
  const roadMat = (len: number) => new THREE.MeshStandardMaterial({ map: roadTexture(len), roughness: 0.85 });
  const roadX = new THREE.Mesh(new THREE.PlaneGeometry(roadLen, 24), roadMat(roadLen));
  roadX.rotation.x = -Math.PI / 2;
  roadX.position.y = 0.06;
  roadX.receiveShadow = true;
  group.add(roadX);
  const zLen = 390;
  const roadZ = new THREE.Mesh(new THREE.PlaneGeometry(zLen, 24), roadMat(zLen));
  roadZ.rotation.x = -Math.PI / 2;
  roadZ.rotation.z = Math.PI / 2;
  roadZ.position.set(0, 0.06, 66);
  roadZ.receiveShadow = true;
  group.add(roadZ);

  /* ---- plaza */
  const plazaMat = new THREE.MeshStandardMaterial({ map: cobbleTexture(), roughness: 0.9 });
  const plaza = new THREE.Mesh(new THREE.CylinderGeometry(30, 30.6, 0.3, 72), plazaMat);
  plaza.position.y = 0.1;
  plaza.receiveShadow = true;
  group.add(plaza);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(30.4, 0.5, 8, 96), M("#cfc9bd", 0.8));
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.28;
  rim.receiveShadow = true;
  group.add(rim);
  // inner ring
  const ring = new THREE.Mesh(new THREE.TorusGeometry(12, 0.3, 6, 72), M("#b9b2a4", 0.8));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.27;
  group.add(ring);

  /* ---- sidewalks, crosswalks, curbs */
  const sw = M("#d4d6da", 0.85);
  const curb = M("#bfc2c8", 0.8);
  for (const dir of [0, 1, 2, 3]) {
    const a = (dir * Math.PI) / 2;
    const len = dir % 2 === 0 ? 235 : dir === 1 ? 235 : 100;
    const start = 27;
    for (const side of [-1, 1]) {
      solid.push(0, 0, 0, a);
      const cx = start + len / 2;
      solid.add(BOX, sw, cx, 0.12, side * 15, 0, 0, 0, len, 0.24, 6);
      solid.add(BOX, curb, cx, 0.13, side * 12.2, 0, 0, 0, len, 0.28, 0.5);
      solid.pop();
    }
    // crosswalk
    solid.push(0, 0, 0, a);
    for (let i = -5; i <= 5; i++) solid.add(BOX, M("#f4f4f6", 0.8), 36.5, 0.09, i * 2.1, 0, 0, 0, 3.6, 0.06, 1.0);
    solid.pop();
  }

  /* ---- generic prop builders */
  const lamp = (x: number, z: number, rot = 0) => {
    solid.push(x, 0, z, rot);
    const dark = M("#2a2d35", 0.5, 0.6);
    solid.add(CYL, dark, 0, 0.3, 0, 0, 0, 0, 0.9, 0.6, 0.9);
    solid.add(CYL, dark, 0, 7.5, 0, 0, 0, 0, 0.3, 15, 0.3);
    solid.add(BOX, dark, 0.8, 14.9, 0, 0, 0, 0, 2.0, 0.25, 0.3);
    solid.add(rb(1.5, 0.35, 1.5, 0.12), dark, 1.6, 15.3, 0, 0);
    solid.add(SPH, bulbMat, 1.6, 14.6, 0, 0, 0, 0, 0.55, 0.7, 0.55);
    solid.pop();
    const wp = new THREE.Vector3(x + Math.cos(rot) * 1.6, 14.4, z - Math.sin(rot) * 1.6);
    lamps.push(wp);
  };
  const bench = (x: number, z: number, rot: number) => {
    solid.push(x, 0, z, rot);
    const wood = M("#a2693a", 0.7);
    const dark = M("#2a2d35", 0.5, 0.6);
    solid.add(rb(5.4, 0.35, 1.7, 0.1), wood, 0, 1.15, 0);
    solid.add(rb(5.4, 1.5, 0.3, 0.1), wood, 0, 2.2, -0.75, -0.15);
    for (const s of [-1, 1]) {
      solid.add(BOX, dark, s * 2.4, 0.6, 0, 0, 0, 0, 0.3, 1.2, 1.5);
      solid.add(BOX, dark, s * 2.65, 1.5, -0.2, 0, 0, 0, 0.18, 0.18, 1.5);
    }
    solid.pop();
  };
  const planter = (x: number, z: number, flower: string) => {
    solid.push(x, 0, z);
    solid.add(rb(5, 1.4, 5, 0.3), M("#b7aa97", 0.9), 0, 0.7, 0);
    solid.add(rb(4.4, 0.3, 4.4, 0.1), M("#5a3b24", 1), 0, 1.4, 0);
    for (let i = 0; i < 9; i++) {
      solid.add(SPH, M(flower, 0.6), (R() - 0.5) * 3.6, 1.8 + R() * 0.3, (R() - 0.5) * 3.6, 0, 0, 0, 0.5, 0.5, 0.5);
    }
    solid.add(SPH, M("#3f9a45", 0.8), 0, 1.8, 0, 0, 0, 0, 1.6, 0.7, 1.6);
    solid.pop();
  };
  const car = (x: number, z: number, rot: number, color: string) => {
    solid.push(x, 0, z, rot);
    const body = M(color, 0.3, 0.1);
    solid.add(rb(7, 2.2, 14.5, 0.8), body, 0, 2.1, 0);
    solid.add(rb(6.2, 2.2, 7.6, 0.9), M("#a4cfee", 0.1, 0.3), 0, 4.1, -0.6);
    solid.add(rb(6.4, 0.5, 7.9, 0.2), body, 0, 5.25, -0.6);
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) solid.add(CYL, M("#1d1e22", 0.7), sx * 3.5, 1.15, sz * 4.4, 0, 0, Math.PI / 2, 1.2, 0.9, 1.2);
    for (const sx of [-1, 1]) {
      solid.add(rb(1.2, 0.7, 0.3, 0.1), bulbMat, sx * 2.3, 2.5, 7.25);
      solid.add(rb(1.2, 0.6, 0.3, 0.1), M("#c0222b", 0.4), sx * 2.3, 2.5, -7.25);
    }
    solid.pop();
  };

  /* ---- houses */
  const placeBuilding = (name: string, x: number, z: number, rot: number, depth: number) => {
    const fx = Math.sin(rot);
    const fz = Math.cos(rot);
    const door = { x: x + fx * (depth / 2 + 6), z: z + fz * (depth / 2 + 6) };
    places.push({ name: `${name} Door`, x: door.x, z: door.z, rot: (Math.atan2(-fx, -fz) * 180) / Math.PI });
    // stone path to the sidewalk
    solid.push(x, 0, z, rot);
    solid.add(BOX, M("#d6c9ad", 0.9), 0, 0.07, depth / 2 + 7, 0, 0, 0, 5, 0.14, 14);
    solid.pop();
  };

  const house = (x: number, z: number, rot: number, o: HouseOpts, name: string) => {
    solid.push(x, 0, z, rot);
    const wallM = M(o.wall, 0.75);
    const trimM = M(o.trim, 0.6);
    const roofM = M(o.roof, 0.7);
    const doorM = M(o.door, 0.5);
    const FH = 11.5;
    const H = o.floors * FH;
    solid.add(BOX, M("#8d9097", 0.9), 0, 0.5, 0, 0, 0, 0, o.w + 1, 1, o.d + 1);
    solid.add(rb(o.w, H, o.d, 0.5), wallM, 0, 1 + H / 2, 0);
    for (let f = 1; f < o.floors; f++) solid.add(rb(o.w + 0.8, 0.8, o.d + 0.8, 0.2), trimM, 0, 1 + f * FH, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) solid.add(rb(1.1, H, 1.1, 0.25), trimM, sx * (o.w / 2), 1 + H / 2, sz * (o.d / 2));
    const topY = 1 + H;
    if (o.style === "gable") {
      const rh = Math.min(9, o.w * 0.3);
      const shape = new THREE.Shape();
      shape.moveTo(-o.w / 2, 0);
      shape.lineTo(o.w / 2, 0);
      shape.lineTo(0, rh);
      shape.closePath();
      const tri = new THREE.ExtrudeGeometry(shape, { depth: o.d, bevelEnabled: false });
      tri.translate(0, 0, -o.d / 2);
      solid.add(tri, wallM, 0, topY, 0);
      const ang = Math.atan2(rh, o.w / 2);
      const slope = Math.hypot(o.w / 2, rh);
      const ov = 1.6;
      for (const s of [-1, 1]) {
        const ex = s * (o.w / 2 + ov * Math.cos(ang));
        const ey = topY - ov * Math.sin(ang);
        const cx = (ex + 0) / 2;
        const cy = (ey + topY + rh) / 2;
        const len = slope + ov + 0.4;
        const nx = -s * Math.sin(ang) * 0.4;
        const ny = Math.cos(ang) * 0.4;
        solid.add(BOX, roofM, cx + nx, cy + ny, 0, 0, 0, -s * ang, len, 0.8, o.d + 3);
      }
      solid.add(BOX, trimM, 0, topY + rh + 0.55, 0, 0, 0, 0, 1.0, 0.7, o.d + 3.2);
      if (o.chimney) {
        solid.add(rb(2.6, 7, 2.6, 0.2), M("#a65a4a", 0.9), o.w * 0.25, topY + rh * 0.6 + 2, -o.d * 0.18);
        solid.add(rb(3.2, 0.7, 3.2, 0.15), M("#7a7f87", 0.9), o.w * 0.25, topY + rh * 0.6 + 5.8, -o.d * 0.18);
      }
    } else if (o.style === "hip") {
      const cone = new THREE.ConeGeometry(0.7071, 1, 4, 1);
      cone.rotateY(Math.PI / 4);
      const rw = o.w + 3.5;
      const rd = o.d + 3.5;
      solid.add(cone, roofM, 0, topY + 4.3, 0, 0, 0, 0, rw, 8.6, rd);
      solid.add(rb(rw - 1, 0.8, rd - 1, 0.3), trimM, 0, topY + 0.3, 0);
      if (o.chimney) solid.add(rb(2.6, 7, 2.6, 0.2), M("#a65a4a", 0.9), o.w * 0.2, topY + 6, 0);
    } else {
      solid.add(rb(o.w + 1.5, 1.2, o.d + 1.5, 0.3), trimM, 0, topY + 0.5, 0);
      solid.add(rb(o.w - 0.5, 0.5, o.d - 0.5, 0.2), roofM, 0, topY + 1.2, 0);
    }
    // door
    solid.add(rb(5.6, 8.8, 0.7, 0.2), trimM, 0, 1 + 4.4, o.d / 2 + 0.2);
    solid.add(rb(4.4, 8.0, 0.6, 0.2), doorM, 0, 1 + 4.0, o.d / 2 + 0.5);
    solid.add(SPH, M("#e6b84a", 0.3, 0.8), 1.5, 1 + 4.0, o.d / 2 + 0.95, 0, 0, 0, 0.25, 0.25, 0.25);
    solid.add(rb(7.5, 0.5, 3.6, 0.15), M("#b5b8bf", 0.9), 0, 0.9, o.d / 2 + 1.8);
    solid.add(rb(6.4, 0.5, 2.4, 0.15), M("#a9acb3", 0.9), 0, 0.55, o.d / 2 + 3.0);
    for (const s of [-1, 1]) {
      solid.add(SPH, bulbMat, s * 4.2, 8.2, o.d / 2 + 0.7, 0, 0, 0, 0.4, 0.5, 0.4);
    }
    // windows
    let wi = 0;
    const win = (wx: number, wy: number, wz: number, ry: number) => {
      solid.push(wx, wy, wz, ry);
      solid.add(rb(4.8, 6.0, 0.5, 0.15), trimM, 0, 0, 0);
      solid.add(rb(3.9, 5.1, 0.55, 0.1), windowMats[wi++ % 3], 0, 0, 0.12);
      solid.add(BOX, trimM, 0, 0, 0.42, 0, 0, 0, 0.3, 5.0, 0.15);
      solid.add(BOX, trimM, 0, 0.2, 0.42, 0, 0, 0, 3.9, 0.28, 0.15);
      solid.add(rb(5.4, 0.45, 1.1, 0.1), trimM, 0, -3.3, 0.4);
      solid.pop();
    };
    for (let f = 0; f < o.floors; f++) {
      const y = 1 + f * FH + 6.4;
      const xs = f === 0 ? [-(o.w / 2 - 5.6), o.w / 2 - 5.6] : [-(o.w / 2 - 5.6), 0, o.w / 2 - 5.6];
      if (f === 0 && o.w >= 30) xs.push(-(o.w / 2 - 13), o.w / 2 - 13);
      for (const wx of xs) win(wx, y + (f === 0 ? 0.6 : 0), o.d / 2 + 0.2, 0);
      for (const s of [-1, 1]) {
        win(s * (o.w / 2 + 0.2), y, 0, s * Math.PI / 2);
        if (o.d > 24) win(s * (o.w / 2 + 0.2), y, o.d / 4 + 1, s * Math.PI / 2);
      }
    }
    // awning + sign
    if (o.awning) {
      const n = 8;
      const aw = o.w * 0.7;
      for (let i = 0; i < n; i++) {
        const c = i % 2 ? o.awning[0] : o.awning[1];
        solid.add(BOX, M(c, 0.7), -aw / 2 + (i + 0.5) * (aw / n), 11.2, o.d / 2 + 2.4, 0.5, 0, 0, aw / n, 0.3, 5.6);
      }
    }
    // flower boxes
    for (const wx of [-(o.w / 2 - 5.6), o.w / 2 - 5.6]) {
      solid.add(rb(4.8, 1.1, 1.2, 0.2), M("#7a4a2a", 0.9), wx, 1 + 2.5, o.d / 2 + 1.2);
      for (let i = 0; i < 6; i++)
        solid.add(SPH, M(["#ff6b9a", "#ffd23f", "#ffffff", "#ff8c42"][i % 4], 0.6), wx - 2 + i * 0.8, 1 + 3.4, o.d / 2 + 1.2, 0, 0, 0, 0.45, 0.45, 0.45);
    }
    // bushes
    for (const s of [-1, 1]) {
      solid.add(SPH, M("#3e9c4a", 0.85), s * (o.w / 2 + 1.6), 1.8, o.d / 2 + 2.2, 0, 0, 0, 2.4, 2.1, 2.4);
      solid.add(SPH, M("#4cb356", 0.85), s * (o.w / 2 - 1.8), 1.3, o.d / 2 + 2.4, 0, 0, 0, 1.8, 1.6, 1.8);
    }
    solid.pop();
    placeBuilding(name, x, z, rot, o.d);
    if (o.sign) {
      const sg = new THREE.Mesh(
        new THREE.PlaneGeometry(14, 3.5),
        new THREE.MeshStandardMaterial({ map: signTex(o.sign.text, o.sign.bg, o.sign.fg), roughness: 0.6 })
      );
      sg.position.set(0, 12.8, o.d / 2 + 0.75);
      const holder = new THREE.Group();
      holder.position.set(x, 0, z);
      holder.rotation.y = rot;
      holder.add(sg);
      const back = new THREE.Mesh(rb(14.8, 4.2, 0.6, 0.2), M("#5b3a22", 0.7));
      back.position.set(0, 12.8, o.d / 2 + 0.4);
      back.castShadow = true;
      holder.add(back);
      group.add(holder);
    }
  };

  const palette = {
    walls: ["#f6e7c8", "#f0a08e", "#9cc5e6", "#f6dc7a", "#b5e0c4", "#d9c1ec", "#f3c9a0", "#e8e8ea"],
    roofs: ["#b5523b", "#4a6fa5", "#6b4e71", "#3f6b4f", "#8d5b3b", "#c9553d", "#46566e"],
    doors: ["#a63d3d", "#2f6fb3", "#2f8f5b", "#e0a030", "#6b3fa0"],
  };
  const pick = <T,>(a: T[], i: number) => a[i % a.length];
  const mkHouse = (i: number, over: Partial<HouseOpts> = {}): HouseOpts => ({
    w: 26 + (i % 3) * 3,
    d: 22,
    floors: 1 + (i % 2),
    wall: pick(palette.walls, i * 3 + 1),
    roof: pick(palette.roofs, i * 2 + 1),
    trim: "#fbf7ee",
    door: pick(palette.doors, i),
    style: i % 3 === 1 ? "hip" : "gable",
    chimney: i % 2 === 0,
    ...over,
  });

  // Town hall clock (added after the buildings)
  {
    const ck = new THREE.Mesh(new THREE.CircleGeometry(3.9, 32), new THREE.MeshStandardMaterial({ map: clockTex(), roughness: 0.5 }));
    ck.position.set(52, 18.9, -24.1);
    group.add(ck);
  }
  // North row (faces +z towards the road)
  house(
    -50,
    -37,
    0,
    mkHouse(0, { w: 32, floors: 1, wall: "#f8e7c4", roof: "#c9553d", trim: "#fff", door: "#2f6fb3", awning: ["#d6362f", "#fbf7ee"], chimney: true, sign: { text: "SWEET BAKERY", bg: "#fff0d2", fg: "#a8321e" } }),
    "Bakery"
  );
  house(-92, -37, 0, mkHouse(1), "Blue House");
  house(
    52,
    -37,
    0,
    mkHouse(2, { w: 38, d: 24, floors: 2, wall: "#e9e4d8", roof: "#46566e", style: "flat", door: "#6b3fa0" }),
    "Town Hall"
  );
  house(98, -37, 0, mkHouse(3), "Yellow House");
  // South row (faces -z)
  house(-50, 37, Math.PI, mkHouse(4, { floors: 2 }), "Green House");
  house(
    -92,
    37,
    Math.PI,
    mkHouse(5, { w: 30, floors: 1, style: "flat", wall: "#9cc5e6", sign: { text: "CORNER SHOP", bg: "#1f3b66", fg: "#ffe9a8" }, awning: ["#2f6fb3", "#fbf7ee"] }),
    "Corner Shop"
  );
  house(50, 37, Math.PI, mkHouse(6), "Red House");
  house(94, 37, Math.PI, mkHouse(7, { floors: 2 }), "Peach House");
  // West side of the north-south road (faces +x)
  house(-36, 80, Math.PI / 2, mkHouse(8, { floors: 1 }), "Mia's House");
  house(-36, -78, Math.PI / 2, mkHouse(9, { floors: 2 }), "Lavender House");
  house(-36, 118, Math.PI / 2, mkHouse(10), "Mint House");
  // East side (faces -x)
  house(36, 80, -Math.PI / 2, mkHouse(11, { wall: "#f6dc7a", roof: "#8d5b3b", door: "#2f8f5b" }), "Pip's House");
  house(36, -80, -Math.PI / 2, mkHouse(12, { floors: 2 }), "Coral House");
  house(36, 118, -Math.PI / 2, mkHouse(13), "Cream House");

  /* ---- church */
  {
    const cx = 0;
    const cz = -150;
    solid.push(cx, 0, cz);
    const stone = M("#ece4d4", 0.85);
    const roofM = M("#4a5568", 0.7);
    const trim = M("#fffaf0", 0.6);
    solid.add(BOX, M("#8d9097", 0.9), 0, 0.5, 0, 0, 0, 0, 40, 1, 46);
    solid.add(rb(30, 24, 40, 0.6), stone, 0, 13, 4);
    const shape = new THREE.Shape();
    shape.moveTo(-15, 0);
    shape.lineTo(15, 0);
    shape.lineTo(0, 12);
    shape.closePath();
    const tri = new THREE.ExtrudeGeometry(shape, { depth: 40, bevelEnabled: false });
    tri.translate(0, 0, -16);
    solid.add(tri, stone, 0, 25, 0);
    const ang = Math.atan2(12, 15);
    for (const s of [-1, 1]) solid.add(BOX, roofM, s * 8.4, 31, 4, 0, 0, -s * ang, 20, 1, 44);
    // tower
    solid.add(rb(13, 40, 13, 0.6), stone, 0, 21, 21);
    solid.add(rb(14.4, 1.2, 14.4, 0.3), trim, 0, 41.4, 21);
    const spire = new THREE.ConeGeometry(0.7071, 1, 4, 1);
    spire.rotateY(Math.PI / 4);
    solid.add(spire, roofM, 0, 52, 21, 0, 0, 0, 15, 20, 15);
    solid.add(BOX, M("#f6c343", 0.3, 0.8), 0, 64.5, 21, 0, 0, 0, 0.7, 5, 0.7);
    solid.add(BOX, M("#f6c343", 0.3, 0.8), 0, 65.5, 21, 0, 0, 0, 3, 0.7, 0.7);
    // belfry openings
    for (const s of [-1, 1]) solid.add(rb(3.6, 8, 0.6, 0.3), M("#1d2230", 0.9), s * 3, 36, 27.6);
    // door
    solid.add(rb(10, 14, 1, 0.3), trim, 0, 8, 27.8);
    solid.add(rb(8, 12, 1, 0.3), M("#6b3a22", 0.6), 0, 7, 28.1);
    for (let i = 0; i < 5; i++) solid.add(rb(18 - i * 0.2, 0.6, 5 + i * 1.3, 0.15), M("#b9b4a8", 0.9), 0, 0.3 + i * 0.5 - 0.0, 29 + (4 - i) * 0.8 + 1.6);
    // stained windows
    const stained = [M("#d6362f", 0.3), M("#2f6fb3", 0.3), M("#f2b632", 0.3), M("#2f8f5b", 0.3)];
    for (const s of [-1, 1])
      for (let i = 0; i < 3; i++) {
        solid.push(s * 15.1, 13, -8 + i * 10, s * Math.PI / 2);
        solid.add(rb(3.8, 9, 0.5, 0.15), trim, 0, 0, 0);
        solid.add(rb(2.8, 7.8, 0.6, 0.1), windowMats[i % 3], 0, 0, 0.1);
        solid.add(rb(0.5, 7, 0.65, 0.1), stained[i % 4], 0, 0, 0.14);
        solid.pop();
      }
    solid.add(rb(7, 7, 0.6, 3), windowMats[0], 0, 20, 21 + 7.1);
    solid.pop();
    places.push({ name: "Church Steps", x: 0, z: cz + 40, rot: 180 });
    places.push({ name: "Church Door", x: 0, z: cz + 33, rot: 180 });
    // church forecourt
    solid.add(BOX, M("#cdc7b9", 0.9), 0, 0.1, -118, 0, 0, 0, 60, 0.2, 18);
    for (const s of [-1, 1]) lamp(s * 20, -122, s > 0 ? Math.PI : 0);
  }

  /* ---- well */
  {
    const stone = new THREE.MeshStandardMaterial({ map: cobbleTexture(), roughness: 0.9 });
    stone.map!.repeat.set(3, 1);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 5, 4.4, 28), stone);
    base.position.y = 2.3;
    base.castShadow = true;
    base.receiveShadow = true;
    group.add(base);
    const lip = new THREE.Mesh(new THREE.TorusGeometry(4.6, 0.55, 8, 32), M("#cfc9bd", 0.8));
    lip.rotation.x = Math.PI / 2;
    lip.position.y = 4.5;
    lip.castShadow = true;
    group.add(lip);
    const wat = new THREE.Mesh(
      new THREE.CircleGeometry(4.2, 28),
      new THREE.MeshPhysicalMaterial({ color: "#2b6e9a", roughness: 0.05, metalness: 0.1, clearcoat: 1 })
    );
    wat.rotation.x = -Math.PI / 2;
    wat.position.y = 3.6;
    group.add(wat);
    water.push(wat);
    const wood = M("#8a5a33", 0.75);
    solid.push(0, 0, 0);
    for (const s of [-1, 1]) solid.add(rb(0.9, 9.5, 0.9, 0.2), wood, s * 4.3, 8.5, 0);
    solid.add(CYL, wood, 0, 12, 0, 0, 0, Math.PI / 2, 0.45, 9.4, 0.45);
    const rm = M("#b5523b", 0.7);
    for (const s of [-1, 1]) solid.add(BOX, rm, 0, 14.0, s * 2.6, s * 0.55, 0, 0, 11.5, 0.6, 6.4);
    solid.add(BOX, M("#7a3a2a", 0.7), 0, 16.2, 0, 0, 0, 0, 11.6, 0.6, 0.8);
    solid.add(BOX, M("#d8d2c4", 0.8), 0, 11.6, 0, 0, 0, 0, 0.12, 4.4, 0.12);
    solid.add(CYL, M("#6b4a2a", 0.6), 0, 9.2, 0, 0, 0, 0, 0.9, 1.2, 0.9);
    solid.pop();
    places.push({ name: "Town Well", x: 0, z: 0, rot: 0 });
    places.push({ name: "Well (south side)", x: 0, z: 8, rot: 180 });
    places.push({ name: "Well (north side)", x: 0, z: -8, rot: 0 });
    places.push({ name: "Well (east side)", x: 8, z: 0, rot: -90 });
    places.push({ name: "Well (west side)", x: -8, z: 0, rot: 90 });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      planter(Math.sin(a) * 17, Math.cos(a) * 17, ["#ff6b9a", "#ffd23f", "#ffffff", "#c58aff"][i % 4]);
    }
    for (const [bx, bz] of [
      [-22, 14],
      [22, 14],
      [-22, -14],
      [22, -14],
    ] as const) {
      bench(bx, bz, Math.atan2(-bx, -bz) + Math.PI);
    }
    places.push({ name: "Plaza Bench", x: -22, z: 14, rot: 0 });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      lamp(Math.sin(a) * 27, Math.cos(a) * 27, a + Math.PI / 2);
    }
    places.push({ name: "Plaza North", x: 0, z: -24, rot: 180 });
    places.push({ name: "Plaza South", x: 0, z: 24, rot: 0 });
    places.push({ name: "Plaza East", x: 24, z: 0, rot: 90 });
    places.push({ name: "Plaza West", x: -24, z: 0, rot: -90 });
  }

  /* ---- road lamps / cars / benches / mailboxes */
  for (const s of [-1, 1]) {
    for (let d = 52; d < 240; d += 44) {
      lamp(d * s, 16.5, s > 0 ? 0 : Math.PI);
      lamp(d * s, -16.5, s > 0 ? 0 : Math.PI);
    }
  }
  for (let d = 52; d < 200; d += 44) {
    lamp(16.5, d, Math.PI / 2);
    lamp(-16.5, d, Math.PI / 2);
  }
  for (let d = 52; d < 120; d += 44) {
    lamp(16.5, -d, -Math.PI / 2);
    lamp(-16.5, -d, -Math.PI / 2);
  }
  car(-70, 5.2, Math.PI / 2, "#e04b4b");
  car(78, -5.2, -Math.PI / 2, "#3b82f6");
  car(5.5, 80, 0, "#f6c343");
  car(-5.5, -62, Math.PI, "#2fbf71");
  car(120, 5.2, Math.PI / 2, "#9b59b6");
  bench(-70, -17.5, 0);
  bench(70, 17.5, Math.PI);

  /* ---- park + pond */
  {
    const px = 130;
    const pz = 95;
    const pond = new THREE.Mesh(
      new THREE.CircleGeometry(22, 48),
      new THREE.MeshPhysicalMaterial({ color: "#2f9bd8", roughness: 0.04, metalness: 0.0, clearcoat: 1, clearcoatRoughness: 0.05, transparent: true, opacity: 0.92 })
    );
    pond.rotation.x = -Math.PI / 2;
    pond.position.set(px + 22, 0.15, pz + 18);
    group.add(pond);
    water.push(pond);
    const shore = new THREE.Mesh(new THREE.RingGeometry(21.5, 25, 48), M("#d9c9a0", 1));
    shore.rotation.x = -Math.PI / 2;
    shore.position.set(px + 22, 0.1, pz + 18);
    shore.receiveShadow = true;
    group.add(shore);
    // park path
    const path = M("#dccdaa", 0.95);
    solid.add(BOX, path, 70, 0.08, 60, 0, 0.0, 0, 10, 0.16, 10);
    for (let i = 0; i < 10; i++) solid.add(BOX, path, 74 + i * 6.2, 0.08, 62 + i * 3.4, 0, -0.5, 0, 8, 0.16, 7);
    bench(px - 8, pz - 4, Math.PI / 2 + 0.4);
    bench(px + 20, pz - 12, Math.PI + 0.3);
    bench(px - 4, pz + 22, 0.9);
    places.push({ name: "Park Bench", x: px - 8, z: pz - 4, rot: 0 });
    places.push({ name: "Pond Edge", x: px + 5, z: pz + 12, rot: 45 });
    // picnic table
    solid.push(px + 40, 0, pz - 20, 0.5);
    solid.add(rb(7, 0.5, 3.6, 0.1), M("#a2693a", 0.7), 0, 3, 0);
    for (const s of [-1, 1]) solid.add(rb(7, 0.4, 1.2, 0.1), M("#a2693a", 0.7), 0, 1.6, s * 2.5);
    for (const s of [-1, 1]) solid.add(BOX, M("#7b4f2a", 0.8), s * 2.5, 1.5, 0, 0, 0, 0, 0.5, 3, 5);
    solid.pop();
    // gazebo
    solid.push(px - 30, 0, pz + 6, 0);
    solid.add(CYL, M("#f4f0e6", 0.7), 0, 0.5, 0, 0, 0, 0, 8, 1, 8);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      solid.add(CYL, M("#fbf7ee", 0.6), Math.sin(a) * 7, 6.5, Math.cos(a) * 7, 0, 0, 0, 0.45, 12, 0.45);
    }
    solid.add(new THREE.ConeGeometry(1, 1, 6), M("#4a6fa5", 0.7), 0, 14.5, 0, 0, 0, 0, 10, 5.5, 10);
    solid.pop();
    places.push({ name: "Gazebo", x: px - 30, z: pz + 6, rot: 0 });
  }

  /* ---- trees, bushes, flowers (instanced) */
  const crownGeo = (() => {
    const parts = [
      new THREE.IcosahedronGeometry(4.6, 1).translate(0, 9, 0),
      new THREE.IcosahedronGeometry(3.4, 1).translate(2.6, 7.4, 1.2),
      new THREE.IcosahedronGeometry(3.2, 1).translate(-2.4, 7.6, -1.2),
    ].map((g) => (g.index ? g.toNonIndexed() : g));
    parts.forEach((g) => {
      g.deleteAttribute("uv");
    });
    return mergeGeometries(parts, false)!;
  })();
  const trunkGeo = new THREE.CylinderGeometry(0.7, 1.0, 8, 8).translate(0, 4, 0);
  const pineGeo = (() => {
    const parts = [
      new THREE.ConeGeometry(4.6, 7, 8).translate(0, 7, 0),
      new THREE.ConeGeometry(3.7, 6, 8).translate(0, 11, 0),
      new THREE.ConeGeometry(2.6, 5, 8).translate(0, 15, 0),
    ].map((g) => g.toNonIndexed());
    parts.forEach((g) => g.deleteAttribute("uv"));
    return mergeGeometries(parts, false)!;
  })();

  const treeSpots: { x: number; z: number; s: number; pine: boolean }[] = [];
  const clear = (x: number, z: number) => {
    // keep roads, plaza and lots free
    if (Math.abs(x) < 24 && Math.abs(z) < 140) return false;
    if (Math.abs(z) < 24 && Math.abs(x) < 260) return false;
    if (Math.hypot(x, z) < 34) return false;
    if (Math.abs(z) < 62 && Math.abs(x) < 118 && Math.abs(z) > 20) return false;
    if (Math.abs(x) < 52 && Math.abs(z) < 140) return false;
    return true;
  };
  // park & street trees
  for (let i = 0; i < 40; i++) {
    const x = 70 + R() * 100;
    const z = 55 + R() * 90;
    if (Math.hypot(x - 152, z - 113) < 28) continue;
    if (clear(x, z)) treeSpots.push({ x, z, s: 0.9 + R() * 0.7, pine: false });
  }
  // forest ring
  for (let i = 0; i < 420; i++) {
    const a = R() * Math.PI * 2;
    const r = 170 + Math.pow(R(), 0.8) * 620;
    const x = Math.sin(a) * r;
    const z = Math.cos(a) * r;
    if (!clear(x, z)) continue;
    treeSpots.push({ x, z, s: 1 + R() * 1.3, pine: R() > 0.55 });
  }
  // little tree rows in front of lots
  for (const x of [-72, -28, 28, 72, 118]) {
    treeSpots.push({ x, z: -22, s: 0.75, pine: false });
    treeSpots.push({ x, z: 22, s: 0.75, pine: false });
  }
  const round = treeSpots.filter((t) => !t.pine);
  const pines = treeSpots.filter((t) => t.pine);
  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  const greens = ["#4fb34e", "#5cc454", "#3f9e4a", "#6bcf5a", "#46a858"];
  const mkInst = (geo: THREE.BufferGeometry, material: THREE.Material, count: number, cast: boolean) => {
    const im = new THREE.InstancedMesh(geo, material, Math.max(1, count));
    im.castShadow = cast;
    im.receiveShadow = true;
    im.frustumCulled = false;
    group.add(im);
    return im;
  };
  {
    const crowns = mkInst(crownGeo, new THREE.MeshStandardMaterial({ roughness: 0.75, flatShading: true }), round.length, true);
    const trunks = mkInst(trunkGeo, M("#7b4f2a", 0.9), round.length, true);
    round.forEach((t, i) => {
      dummy.position.set(t.x, 0, t.z);
      dummy.rotation.set(0, R() * 6.28, 0);
      dummy.scale.setScalar(t.s);
      dummy.updateMatrix();
      crowns.setMatrixAt(i, dummy.matrix);
      trunks.setMatrixAt(i, dummy.matrix);
      const roll = R();
      col.set(roll < 0.12 ? "#ff9ec4" : roll < 0.2 ? "#f2994a" : greens[Math.floor(R() * greens.length)]);
      crowns.setColorAt(i, col);
    });
    crowns.count = round.length;
    trunks.count = round.length;
    const pm = mkInst(pineGeo, new THREE.MeshStandardMaterial({ roughness: 0.8, flatShading: true }), pines.length, true);
    const pt = mkInst(trunkGeo, M("#6b4a2a", 0.9), pines.length, true);
    pines.forEach((t, i) => {
      dummy.position.set(t.x, 0, t.z);
      dummy.rotation.set(0, R() * 6.28, 0);
      dummy.scale.setScalar(t.s * 1.1);
      dummy.updateMatrix();
      pm.setMatrixAt(i, dummy.matrix);
      pt.setMatrixAt(i, dummy.matrix);
      col.set(["#2e7d4f", "#2f8a54", "#27704a", "#3a9460"][Math.floor(R() * 4)]);
      pm.setColorAt(i, col);
    });
    pm.count = pines.length;
    pt.count = pines.length;
  }
  // flowers + bushes
  {
    const N = 520;
    const fl = mkInst(new THREE.SphereGeometry(0.55, 8, 6), new THREE.MeshStandardMaterial({ roughness: 0.6 }), N, false);
    const fc = ["#ff6b9a", "#ffd23f", "#ffffff", "#c58aff", "#ff8c42", "#6bd1ff"];
    let n = 0;
    while (n < N) {
      const x = (R() - 0.5) * 400;
      const z = (R() - 0.5) * 400;
      if (!clear(x, z) && Math.hypot(x, z) > 40) continue;
      if (Math.abs(x) < 26 && Math.abs(z) < 26) continue;
      if (Math.abs(z) < 25 || Math.abs(x) < 25) continue;
      if (Math.abs(z) > 20 && Math.abs(z) < 62 && Math.abs(x) < 130) continue;
      dummy.position.set(x, 0.45, z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(0.7 + R() * 0.7);
      dummy.updateMatrix();
      fl.setMatrixAt(n, dummy.matrix);
      fl.setColorAt(n, col.set(fc[Math.floor(R() * fc.length)]));
      n++;
    }
    const BN = 90;
    const bu = mkInst(new THREE.IcosahedronGeometry(2.2, 1), new THREE.MeshStandardMaterial({ roughness: 0.85, flatShading: true }), BN, true);
    let b = 0;
    while (b < BN) {
      const x = (R() - 0.5) * 420;
      const z = (R() - 0.5) * 420;
      if (!clear(x, z)) continue;
      if (Math.abs(z) > 20 && Math.abs(z) < 62 && Math.abs(x) < 130) continue;
      dummy.position.set(x, 1.2, z);
      dummy.scale.set(1 + R(), 0.8 + R() * 0.5, 1 + R());
      dummy.rotation.set(0, R() * 6, 0);
      dummy.updateMatrix();
      bu.setMatrixAt(b, dummy.matrix);
      bu.setColorAt(b, col.set(greens[Math.floor(R() * greens.length)]).offsetHSL(0, 0, -0.06));
      b++;
    }
  }

  /* ---- distant hills & mountains (no shadows) */
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2 + R() * 0.2;
    const r = 1150 + R() * 450;
    const h = 220 + R() * 330;
    far.add(
      new THREE.ConeGeometry(1, 1, 6, 1),
      M(R() > 0.4 ? "#7e93b8" : "#8aa0c4", 1),
      Math.sin(a) * r,
      h / 2 - 8,
      Math.cos(a) * r,
      0,
      R() * 3,
      0,
      260 + R() * 260,
      h,
      260 + R() * 260
    );
    far.add(new THREE.ConeGeometry(1, 1, 6, 1), M("#f4f7fb", 1), Math.sin(a) * r, h * 0.82 - 8, Math.cos(a) * r, 0, 0, 0, 40 + h * 0.12, h * 0.36, 40 + h * 0.12);
  }
  for (let i = 0; i < 40; i++) {
    const a = R() * Math.PI * 2;
    const r = 700 + R() * 300;
    far.add(SPH, M(R() > 0.5 ? "#6fb561" : "#5da855", 1), Math.sin(a) * r, 0, Math.cos(a) * r, 0, 0, 0, 120 + R() * 140, 36 + R() * 50, 120 + R() * 140);
  }

  solid.build(group);
  far.build(group);

  /* ---- glow sprites on lamps */
  const glowTex = glowTexture();
  for (const p of lamps) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0, fog: false }));
    s.position.copy(p).add(new THREE.Vector3(0, -0.2, 0));
    s.scale.setScalar(11);
    group.add(s);
    glowSprites.push(s);
  }

  /* ---- clouds */
  const clouds = new THREE.Group();
  const cloudMat = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 1, emissive: new THREE.Color("#ffffff"), emissiveIntensity: 0.35 });
  const cloudGeo = (() => {
    const parts: THREE.BufferGeometry[] = [];
    const sizes = [
      [0, 0, 0, 30],
      [26, -4, 6, 24],
      [-26, -5, -3, 22],
      [12, 8, -4, 22],
      [-10, 6, 5, 20],
      [44, -8, 0, 15],
    ];
    for (const [x, y, z, r] of sizes) {
      const g = new THREE.IcosahedronGeometry(r, 2).toNonIndexed();
      g.deleteAttribute("uv");
      g.scale(1, 0.55, 1);
      g.translate(x, y, z);
      parts.push(g);
    }
    return mergeGeometries(parts, false)!;
  })();
  for (let i = 0; i < 16; i++) {
    const c = new THREE.Mesh(cloudGeo, cloudMat);
    const a = R() * Math.PI * 2;
    const r = 200 + R() * 900;
    c.position.set(Math.sin(a) * r, 190 + R() * 160, Math.cos(a) * r);
    const s = 0.7 + R() * 1.4;
    c.scale.set(s * 1.2, s, s);
    c.userData.base = c.position.clone();
    c.userData.speed = 1.5 + R() * 2;
    clouds.add(c);
  }
  group.add(clouds);

  group.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).matrixAutoUpdate = true;
  });

  return {
    group,
    places,
    lamps,
    windowMats,
    bulbMat,
    glowSprites,
    cloudMat,
    clouds,
    water,
    update(t: number) {
      clouds.children.forEach((c) => {
        const b = c.userData.base as THREE.Vector3;
        c.position.x = b.x + t * (c.userData.speed as number);
        if (c.position.x > 1300) c.position.x -= 2600;
      });
    },
  };
}
