import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { GTAOPass } from "three/examples/jsm/postprocessing/GTAOPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import {
  ActorClip,
  AnimClip,
  Actor,
  ASPECTS,
  DEG,
  ExprClip,
  EmojiClip,
  GradeId,
  Project,
  activeAt,
  actorPosAt,
  actorStateAt,
  atmoAt,
  shotAt,
} from "./project";
import { Character } from "./character";
import { animPose, blend, gaitPose, mk, Pose } from "./anims";
import { buildWorld, World } from "./world";
import { Atmosphere } from "./atmosphere";
import { clamp, hashStr, lerp, smooth } from "./util";
import { Anchor, drawBubble, drawEmoji, drawKaraoke, drawSubtitle, drawTitle, FONT } from "./overlay";

const GRADES: Record<GradeId, { sat: number; con: number; shadow: number[]; high: number[]; lift: number }> = {
  vivid: { sat: 1.16, con: 1.06, shadow: [0.98, 1.0, 1.03], high: [1.03, 1.0, 0.97], lift: 0.0 },
  cinematic: { sat: 1.1, con: 1.1, shadow: [0.95, 1.0, 1.05], high: [1.05, 1.0, 0.95], lift: 0.01 },
  warm: { sat: 1.1, con: 1.06, shadow: [1.0, 0.98, 0.94], high: [1.1, 1.02, 0.88], lift: 0.01 },
  cool: { sat: 1.04, con: 1.06, shadow: [0.92, 1.0, 1.12], high: [0.96, 1.01, 1.08], lift: 0.01 },
  dreamy: { sat: 1.0, con: 0.92, shadow: [1.04, 0.98, 1.08], high: [1.06, 1.02, 1.0], lift: 0.06 },
  noir: { sat: 0.0, con: 1.3, shadow: [1, 1, 1.02], high: [1.02, 1.0, 0.98], lift: 0.0 },
};

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uSat: { value: 1.1 },
    uCon: { value: 1.05 },
    uLift: { value: 0 },
    uShadow: { value: new THREE.Vector3(1, 1, 1) },
    uHigh: { value: new THREE.Vector3(1, 1, 1) },
    uVig: { value: 0.35 },
    uGrain: { value: 0.04 },
    uTime: { value: 0 },
    uRes: { value: new THREE.Vector2(1, 1) },
  },
  vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uSat; uniform float uCon; uniform float uLift;
    uniform vec3 uShadow; uniform vec3 uHigh; uniform float uVig; uniform float uGrain; uniform float uTime; uniform vec2 uRes;
    varying vec2 vUv;
    void main(){
      vec3 col = texture2D(tDiffuse, vUv).rgb;
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(col * uShadow, col * uHigh, smoothstep(0.1, 0.9, l));
      col = (col - 0.5) * uCon + 0.5;
      col += uLift * (1.0 - col);
      float l2 = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(l2), col, uSat);
      vec2 q = (vUv - 0.5);
      float v = smoothstep(0.95, 0.25, length(q * vec2(1.0, 1.15)));
      col *= mix(1.0, v, uVig);
      float n = fract(sin(dot(vUv * uRes + fract(uTime) * 37.0, vec2(12.9898, 78.233))) * 43758.5453);
      col += (n - 0.5) * uGrain;
      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }`,
};

export interface EditorState {
  selectedActor: string | null;
  selectedClip: string | null;
  showSafe: boolean;
  overlays: boolean;
}

interface CharEntry {
  c: Character;
  key: string;
  seed: number;
}

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export class Engine {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  gl: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(42, 9 / 16, 0.5, 6000);
  composer!: EffectComposer;
  gtao!: GTAOPass;
  bloom!: UnrealBloomPass;
  grade!: ShaderPass;
  world: World;
  atmos: Atmosphere;
  chars = new Map<string, CharEntry>();
  project!: Project;
  controls: OrbitControls;
  free = false;
  dirty = true;
  editor: EditorState = { selectedActor: null, selectedClip: null, showSafe: false, overlays: true };
  W = 540;
  H = 960;
  time = 0;
  private focus = V3(0, 3, 0);
  private camTmp = V3();
  private raycaster = new THREE.Raycaster();
  private quality: "draft" | "high" = "high";
  private lastShadow = 0;
  private sized = false;
  pickMode: null | ((x: number, z: number) => void) = null;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d")!;
    this.gl = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance", alpha: false, preserveDrawingBuffer: true });
    this.gl.setPixelRatio(1);
    this.gl.shadowMap.enabled = true;
    this.gl.shadowMap.type = THREE.PCFShadowMap;
    this.gl.toneMapping = THREE.ACESFilmicToneMapping;
    this.gl.toneMappingExposure = 1;
    this.gl.outputColorSpace = THREE.SRGBColorSpace;

    this.scene.fog = new THREE.FogExp2(0xcde6fa, 0.001);
    this.world = buildWorld();
    this.scene.add(this.world.group);
    this.atmos = new Atmosphere(this.scene, this.world, this.gl, 4096);
    this.lastShadow = 4096;

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enabled = false;
    this.controls.enableDamping = false;
    this.controls.maxPolarAngle = Math.PI * 0.499;
    this.controls.addEventListener("change", () => (this.dirty = true));

    this.buildComposer();
    this.setSize(540, 960);
  }

  private buildComposer() {
    const rt = new THREE.WebGLRenderTarget(this.W, this.H, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(this.gl, rt);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.gtao = new GTAOPass(this.scene, this.camera, this.W, this.H);
    this.gtao.output = GTAOPass.OUTPUT.Default;
    this.gtao.updateGtaoMaterial({ radius: 4.5, distanceExponent: 1.6, thickness: 6, scale: 1.25, samples: 12, distanceFallOff: 1, screenSpaceRadius: false });
    this.gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 });
    this.gtao.blendIntensity = 0.9;
    this.gtao.setSceneClipBox(new THREE.Box3(new THREE.Vector3(-700, -2, -700), new THREE.Vector3(700, 140, 700)));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(this.W, this.H), 0.5, 0.7, 1.0);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.grade = new ShaderPass(GradeShader);
    this.composer.addPass(this.grade);
  }

  setQuality(q: "draft" | "high") {
    this.quality = q;
    this.dirty = true;
  }

  setSize(w: number, h: number) {
    w = Math.max(64, Math.round(w));
    h = Math.max(64, Math.round(h));
    if (this.sized && w === this.W && h === this.H && this.canvas.width === w) return;
    this.sized = true;
    this.W = w;
    this.H = h;
    this.canvas.width = w;
    this.canvas.height = h;
    this.gl.setSize(w, h, false);
    this.composer.setSize(w, h);
    this.gtao.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.grade.uniforms.uRes.value.set(w, h);
    this.dirty = true;
  }

  setProject(p: Project) {
    this.project = p;
    this.syncActors();
    this.dirty = true;
  }

  setFree(on: boolean) {
    if (on === this.free) return;
    this.free = on;
    this.controls.enabled = on;
    if (on) {
      const dir = new THREE.Vector3();
      this.camera.getWorldDirection(dir);
      this.controls.target.copy(this.camera.position).addScaledVector(dir, 40);
      if (this.controls.target.y < 0) this.controls.target.y = 2;
      this.controls.update();
    }
    this.dirty = true;
  }

  /* ---------------------------------------------------------------- actors */
  private syncActors() {
    const ids = new Set(this.project.actors.map((a) => a.id));
    for (const [id, e] of this.chars) {
      if (!ids.has(id)) {
        this.scene.remove(e.c.root);
        e.c.dispose();
        this.chars.delete(id);
      }
    }
    for (const a of this.project.actors) {
      const key = JSON.stringify(a.look);
      const cur = this.chars.get(a.id);
      if (cur && cur.key === key) continue;
      if (cur) {
        this.scene.remove(cur.c.root);
        cur.c.dispose();
      }
      const seed = (hashStr(a.id) % 1000) / 1000;
      const c = new Character(a.look, Math.floor(seed * 1000) + 1);
      this.scene.add(c.root);
      this.chars.set(a.id, { c, key, seed });
    }
  }

  private poseFor(a: Actor, t: number, talking: boolean, seed: number) {
    const st = actorStateAt(a, t, this.project.actors);
    const FADE = 0.28;
    const anims = a.clips.filter((c): c is AnimClip => c.kind === "anim").sort((p, q) => p.t - q.t);
    const idle = animPose("idle", t + seed * 10);
    const clipPose = (c: AnimClip, tt: number) => animPose(c.anim, (tt - c.t) * c.speed + (c.anim === "idle" ? 0 : 0));
    const active = anims.find((c) => t >= c.t && t < c.t + c.dur);
    let pose: Pose = idle;
    let animId: string = "idle";
    if (active) {
      animId = active.anim;
      const prev = anims.find((c) => c !== active && Math.abs(c.t + c.dur - active.t) < 0.06);
      const next = anims.find((c) => c !== active && Math.abs(active.t + active.dur - c.t) < 0.06);
      const base = prev ? clipPose(prev, active.t - 0.001) : idle;
      const wIn = smooth((t - active.t) / FADE);
      let p = blend(base, clipPose(active, t), wIn);
      if (!next) {
        const wOut = smooth((active.t + active.dur - t) / FADE);
        p = blend(idle, p, wOut);
      }
      pose = p;
    } else if (talking && !st.move) {
      pose = blend(idle, animPose("talk", t + seed * 7), 0.75);
      animId = "talk";
    }
    if (st.move && st.moveW > 0) pose = blend(pose, gaitPose(st.move.gait, st.dist, st.speed), st.moveW);
    return { st, pose, animId };
  }

  private applyActors(t: number) {
    const actors = this.project.actors;
    const caps = this.project.captions.filter((c) => t >= c.t && t < c.t + c.dur);
    for (const a of actors) {
      const e = this.chars.get(a.id);
      if (!e) continue;
      const talking = caps.some((c) => c.speaker === a.id && c.style === "bubble");
      const { st, pose, animId } = this.poseFor(a, t, talking, e.seed);
      e.c.root.position.set(st.x, 0, st.z);
      e.c.root.rotation.y = st.heading;
      e.c.apply(pose);
      const exprClip = activeAt(a.clips.filter((c): c is ExprClip => c.kind === "expr"), t);
      let expr = exprClip?.expr ?? "neutral";
      if (!exprClip && animId === "sleep") expr = "sleep";
      let mouth = 0;
      if (talking) {
        const s = Math.sin(t * 13 + e.seed * 40) + Math.sin(t * 7.3 + e.seed * 11);
        mouth = s > 0.9 ? 2 : s > -0.2 ? 1 : 0;
      }
      const ph = (t * 0.9 + e.seed * 3) % 3.4;
      const blink = ph < 0.13;
      e.c.setFace(expr, mouth, blink);
    }
  }

  /* ---------------------------------------------------------------- camera */
  private subjectAt(subject: string, t: number, shotT: number, follow: "locked" | "live", px: number, py: number, pz: number) {
    const actors = this.project.actors;
    const a = actors.find((q) => q.id === subject);
    if (a) {
      const st = actorStateAt(a, t, actors);
      const heading = follow === "live" ? st.heading : actorStateAt(a, shotT, actors).heading;
      return { x: st.x, z: st.z, y: 0, heading };
    }
    if (subject === "center") {
      let sx = 0;
      let sz = 0;
      actors.forEach((q) => {
        const p = actorPosAt(q, t);
        sx += p.x;
        sz += p.z;
      });
      const n = Math.max(1, actors.length);
      return { x: sx / n, z: sz / n, y: 0, heading: 0 };
    }
    return { x: px, z: pz, y: py, heading: 0 };
  }

  directorCamera(t: number) {
    const sh = shotAt(this.project, t);
    if (!sh) {
      this.camera.position.set(0, 12, 40);
      this.camera.lookAt(0, 4, 0);
      this.camera.fov = 42;
      this.focus.set(0, 3, 0);
      return;
    }
    const { shot, u } = sh;
    const uu = shot.ease === "linear" ? u : smooth(u);
    const s = this.subjectAt(shot.subject, t, shot.t, shot.follow, shot.px, shot.py, shot.pz);
    const ang = lerp(shot.from.angle, shot.to.angle, uu) * DEG;
    const dist = lerp(shot.from.dist, shot.to.dist, uu);
    const height = lerp(shot.from.height, shot.to.height, uu);
    const yaw = s.heading + ang;
    const target = V3(s.x, (shot.subject === "point" ? s.y : 0) + shot.lookHeight, s.z);
    const pos = V3(s.x + Math.sin(yaw) * dist, Math.max(0.6, height), s.z + Math.cos(yaw) * dist);
    const sk = shot.shake;
    if (sk > 0) {
      const k = sk * 0.22;
      pos.x += (Math.sin(t * 1.9) + Math.sin(t * 3.7 + 1)) * k * 0.5;
      pos.y += (Math.sin(t * 2.3 + 2) + Math.sin(t * 4.1)) * k * 0.4;
      pos.z += (Math.sin(t * 1.7 + 4) + Math.sin(t * 3.1 + 3)) * k * 0.5;
      target.x += Math.sin(t * 2.7) * k * 0.6;
      target.y += Math.sin(t * 3.3 + 1) * k * 0.4;
    }
    this.camera.position.copy(pos);
    this.camera.lookAt(target);
    if (sk > 0) this.camera.rotateZ(Math.sin(t * 1.3) * 0.004 * sk * 4);
    this.camera.fov = lerp(shot.fovFrom, shot.fovTo, uu);
    // vertical-format compensation: keep subject framing similar by widening FOV for portrait
    this.camera.updateProjectionMatrix();
    this.focus.copy(target);
  }

  /* ---------------------------------------------------------------- projection helpers */
  private toScreen(v: THREE.Vector3): Anchor {
    const p = v.clone().project(this.camera);
    return { x: (p.x * 0.5 + 0.5) * this.W, y: (-p.y * 0.5 + 0.5) * this.H, visible: p.z > -1 && p.z < 1 };
  }
  private anchorFor(actorId: string | undefined, up = 1.35): Anchor | null {
    if (!actorId) return null;
    const e = this.chars.get(actorId);
    if (!e) return null;
    const v = V3();
    e.c.headWorld(v, up);
    return this.toScreen(v);
  }

  /* ---------------------------------------------------------------- render */
  renderFrame(tIn: number, opts: { editor?: boolean; exporting?: boolean } = {}) {
    const p = this.project;
    const t = Math.max(0, tIn);
    this.time = t;
    this.applyActors(t);
    this.world.update(t);
    if (!this.free) this.directorCamera(t);
    else this.focus.copy(this.controls.target);
    this.camera.updateMatrixWorld(true);

    const at = atmoAt(p, t);
    const exporting = !!opts.exporting;
    const wantShadow = exporting || this.quality === "high" ? 4096 : 2048;
    if (wantShadow !== this.lastShadow) {
      this.atmos.setShadowSize(wantShadow);
      this.lastShadow = wantShadow;
    }
    this.atmos.update(at, this.focus, this.camera, t);
    this.gl.toneMappingExposure = this.atmos.expo * p.style.exposure;

    // post
    const g = GRADES[p.style.grade];
    const gu = this.grade.uniforms;
    gu.uSat.value = g.sat;
    gu.uCon.value = g.con;
    gu.uLift.value = g.lift;
    gu.uShadow.value.set(g.shadow[0], g.shadow[1], g.shadow[2]);
    gu.uHigh.value.set(g.high[0], g.high[1], g.high[2]);
    gu.uVig.value = p.style.vignette;
    gu.uGrain.value = p.style.grain;
    gu.uTime.value = exporting ? t : t;
    this.bloom.strength = p.style.bloom * (0.7 + this.atmos.night * 0.8);
    this.bloom.threshold = 0.95;
    this.bloom.radius = 0.65;
    this.gtao.enabled = false;

    this.composer.render();

    // 2D composite
    const g2 = this.ctx;
    g2.setTransform(1, 0, 0, 1, 0, 0);
    g2.globalAlpha = 1;
    g2.drawImage(this.gl.domElement, 0, 0, this.W, this.H);
    this.drawOverlays(t, !opts.editor);
    if (opts.editor) this.drawEditor(t);
    this.dirty = false;
    return this.canvas;
  }

  private drawOverlays(t: number, fades: boolean) {
    const p = this.project;
    const g = this.ctx;
    const W = this.W;
    const H = this.H;
    const caps = p.captions.filter((c) => t >= c.t && t < c.t + c.dur);
    for (const c of caps) {
      if (c.style === "karaoke") drawKaraoke(g, W, H, c, t);
      else if (c.style === "subtitle") drawSubtitle(g, W, H, c, t);
      else if (c.style === "title") drawTitle(g, W, H, c, t);
    }
    for (const c of caps) if (c.style === "bubble") drawBubble(g, W, H, c, t, this.anchorFor(c.speaker));
    for (const a of p.actors) {
      for (const cl of a.clips as ActorClip[]) {
        if (cl.kind === "emoji" && t >= cl.t && t < cl.t + cl.dur) drawEmoji(g, W, H, cl as EmojiClip, t, this.anchorFor(a.id, 1.6));
      }
    }
    // fades
    const fi = p.style.fadeIn > 0 ? 1 - clamp(t / p.style.fadeIn) : 0;
    const fo = p.style.fadeOut > 0 ? 1 - clamp((p.duration - t) / p.style.fadeOut) : 0;
    const fa = Math.max(fi, fo);
    if (fades && fa > 0.001) {
      g.fillStyle = `rgba(0,0,0,${fa})`;
      g.fillRect(0, 0, W, H);
    }
  }

  private drawEditor(t: number) {
    const g = this.ctx;
    const W = this.W;
    const H = this.H;
    const u = Math.min(W, H) / 1080;
    const ed = this.editor;
    g.save();
    if (ed.showSafe) {
      g.fillStyle = "rgba(255,60,80,0.16)";
      const vertical = H > W * 1.1;
      if (vertical) {
        g.fillRect(0, 0, W, H * 0.12);
        g.fillRect(0, H * 0.78, W, H * 0.22);
        g.fillRect(W * 0.86, H * 0.45, W * 0.14, H * 0.33);
      } else {
        g.fillRect(0, 0, W, H * 0.06);
        g.fillRect(0, H * 0.92, W, H * 0.08);
      }
      g.strokeStyle = "rgba(255,255,255,0.35)";
      g.setLineDash([10 * u, 10 * u]);
      g.lineWidth = 2 * u;
      g.strokeRect(W * 0.05, H * 0.05, W * 0.9, H * 0.9);
      g.setLineDash([]);
    }
    if (ed.overlays) {
      for (const a of this.project.actors) {
        const e = this.chars.get(a.id);
        if (!e) continue;
        const sel = a.id === ed.selectedActor;
        const st = actorStateAt(a, t, this.project.actors);
        // ring
        const pts: Anchor[] = [];
        for (let i = 0; i <= 28; i++) {
          const ang = (i / 28) * Math.PI * 2;
          pts.push(this.toScreen(V3(st.x + Math.sin(ang) * 3.2 * a.look.scale, 0.2, st.z + Math.cos(ang) * 3.2 * a.look.scale)));
        }
        if (pts.every((q) => q.visible)) {
          g.beginPath();
          pts.forEach((q, i) => (i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y)));
          g.strokeStyle = sel ? "rgba(80,200,255,0.95)" : "rgba(255,255,255,0.35)";
          g.lineWidth = (sel ? 4 : 2) * u;
          g.stroke();
        }
        if (sel) {
          const hp = this.anchorFor(a.id, 2.1);
          if (hp && hp.visible) {
            g.font = `600 ${26 * u}px ${FONT}`;
            const w = g.measureText(a.name).width + 24 * u;
            g.fillStyle = "rgba(20,160,230,0.95)";
            g.beginPath();
            g.roundRect(hp.x - w / 2, hp.y - 40 * u, w, 36 * u, 10 * u);
            g.fill();
            g.fillStyle = "#fff";
            g.textAlign = "center";
            g.textBaseline = "middle";
            g.fillText(a.name, hp.x, hp.y - 21 * u);
          }
          // path
          let px = a.x;
          let pz = a.z;
          const moves = a.clips.filter((c) => c.kind === "move").sort((m, n) => m.t - n.t);
          g.setLineDash([12 * u, 8 * u]);
          g.strokeStyle = "rgba(255,220,80,0.95)";
          g.lineWidth = 3 * u;
          moves.forEach((m, i) => {
            if (m.kind !== "move") return;
            const s0 = this.toScreen(V3(px, 0.4, pz));
            const s1 = this.toScreen(V3(m.x, 0.4, m.z));
            if (s0.visible && s1.visible) {
              g.beginPath();
              g.moveTo(s0.x, s0.y);
              g.lineTo(s1.x, s1.y);
              g.stroke();
            }
            if (s1.visible) {
              g.setLineDash([]);
              g.fillStyle = m.id === ed.selectedClip ? "#fff" : "rgba(255,220,80,1)";
              g.beginPath();
              g.arc(s1.x, s1.y, 13 * u, 0, Math.PI * 2);
              g.fill();
              g.fillStyle = "#222";
              g.font = `700 ${16 * u}px ${FONT}`;
              g.textAlign = "center";
              g.textBaseline = "middle";
              g.fillText(String(i + 1), s1.x, s1.y + 1);
              g.setLineDash([12 * u, 8 * u]);
            }
            px = m.x;
            pz = m.z;
          });
          g.setLineDash([]);
        }
      }
      if (this.pickMode) {
        g.fillStyle = "rgba(20,160,230,0.92)";
        g.font = `600 ${28 * u}px ${FONT}`;
        const msg = "Click the ground to place";
        const w = g.measureText(msg).width + 40 * u;
        g.beginPath();
        g.roundRect(W / 2 - w / 2, 30 * u, w, 50 * u, 16 * u);
        g.fill();
        g.fillStyle = "#fff";
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.fillText(msg, W / 2, 55 * u);
      }
    }
    g.restore();
  }

  /* ---------------------------------------------------------------- picking */
  private ndc(clientX: number, clientY: number) {
    const r = this.canvas.getBoundingClientRect();
    return new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
  }
  pickGround(clientX: number, clientY: number) {
    this.raycaster.setFromCamera(this.ndc(clientX, clientY), this.camera);
    const hit = this.raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), this.camTmp);
    if (!hit) return null;
    return { x: Math.round(hit.x * 10) / 10, z: Math.round(hit.z * 10) / 10 };
  }
  pickActor(clientX: number, clientY: number): string | null {
    this.raycaster.setFromCamera(this.ndc(clientX, clientY), this.camera);
    const roots = [...this.chars.entries()].map(([id, e]) => ({ id, root: e.c.root }));
    const hits = this.raycaster.intersectObjects(
      roots.map((r) => r.root),
      true
    );
    if (!hits.length) return null;
    let o: THREE.Object3D | null = hits[0].object;
    while (o) {
      const f = roots.find((r) => r.root === o);
      if (f) return f.id;
      o = o.parent;
    }
    return null;
  }

  places() {
    return this.world.places;
  }

  dispose() {
    this.atmos.dispose();
    this.gl.dispose();
    this.controls.dispose();
  }
}

export const aspectSize = (p: Project) => ASPECTS[p.aspect];
export { mk };
