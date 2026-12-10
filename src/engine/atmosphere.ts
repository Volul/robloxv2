import * as THREE from "three";
import { Weather } from "./project";
import { World } from "./world";
import { clamp, lerp, rng } from "./util";

interface Key {
  h: number;
  top: string;
  mid: string;
  hor: string;
  ground: string;
  fog: string;
  sunCol: string;
  sunI: number;
  hemiSky: string;
  hemiGnd: string;
  hemiI: number;
  moonI: number;
  stars: number;
  env: number;
  expo: number;
  night: number;
}

const KEYS: Key[] = [
  { h: 0, top: "#050a1e", mid: "#0b1636", hor: "#1a2b5c", ground: "#080c1c", fog: "#12204a", sunCol: "#000000", sunI: 0, hemiSky: "#4a62b8", hemiGnd: "#10162e", hemiI: 0.75, moonI: 1.0, stars: 1, env: 0.4, expo: 1.15, night: 1 },
  { h: 4.6, top: "#0a1238", mid: "#202c64", hor: "#3d4286", ground: "#161a30", fog: "#2b3470", sunCol: "#000000", sunI: 0, hemiSky: "#5a6cc0", hemiGnd: "#1c2038", hemiI: 0.75, moonI: 0.7, stars: 0.7, env: 0.45, expo: 1.12, night: 0.85 },
  { h: 5.6, top: "#2c3d82", mid: "#8a6296", hor: "#f59a80", ground: "#3a3040", fog: "#d89a9a", sunCol: "#ff9a5a", sunI: 0.4, hemiSky: "#9a96d4", hemiGnd: "#4a3a40", hemiI: 0.7, moonI: 0.2, stars: 0.15, env: 0.55, expo: 1.08, night: 0.5 },
  { h: 6.5, top: "#4a7ac8", mid: "#f2ae92", hor: "#ffb470", ground: "#5a5048", fog: "#ffcaa0", sunCol: "#ffa659", sunI: 1.9, hemiSky: "#b0c4ff", hemiGnd: "#7a6450", hemiI: 0.78, moonI: 0, stars: 0, env: 0.75, expo: 1.0, night: 0.05 },
  { h: 8.5, top: "#2a78e6", mid: "#72b6f5", hor: "#d0e8ff", ground: "#6f8a60", fog: "#d0e6f8", sunCol: "#ffe4b8", sunI: 3.2, hemiSky: "#bcd8ff", hemiGnd: "#7f9a68", hemiI: 1.25, moonI: 0, stars: 0, env: 1.0, expo: 1.3, night: 0 },
  { h: 12, top: "#1a68e0", mid: "#52a4f5", hor: "#bfe0ff", ground: "#789a68", fog: "#cde6fa", sunCol: "#fff4e2", sunI: 3.7, hemiSky: "#c4ddff", hemiGnd: "#86a470", hemiI: 1.3, moonI: 0, stars: 0, env: 1.1, expo: 1.3, night: 0 },
  { h: 15.5, top: "#2576e0", mid: "#6aaef0", hor: "#dcecff", ground: "#789a68", fog: "#d9e9f6", sunCol: "#ffe9c6", sunI: 3.4, hemiSky: "#bcd8ff", hemiGnd: "#86a470", hemiI: 1.25, moonI: 0, stars: 0, env: 1.0, expo: 1.3, night: 0 },
  { h: 17.2, top: "#3a6fcb", mid: "#a2b9e2", hor: "#ffd9a2", ground: "#7a7a58", fog: "#ffdcb4", sunCol: "#ffbd6e", sunI: 2.9, hemiSky: "#b4c9f0", hemiGnd: "#8a7a50", hemiI: 1.15, moonI: 0, stars: 0, env: 0.95, expo: 1.35, night: 0 },
  { h: 18.3, top: "#2d50a8", mid: "#e28a8e", hor: "#ffa254", ground: "#6a5a48", fog: "#f7a97c", sunCol: "#ff8838", sunI: 1.9, hemiSky: "#b49ad2", hemiGnd: "#6a5040", hemiI: 0.78, moonI: 0.05, stars: 0, env: 0.78, expo: 1.05, night: 0.12 },
  { h: 19.2, top: "#1e2570", mid: "#8c4f96", hor: "#ff786c", ground: "#40343c", fog: "#b0607c", sunCol: "#ff6a3a", sunI: 0.45, hemiSky: "#7a6cbc", hemiGnd: "#3a2f3c", hemiI: 0.7, moonI: 0.2, stars: 0.2, env: 0.55, expo: 1.1, night: 0.5 },
  { h: 20.2, top: "#0d1446", mid: "#2e2c6c", hor: "#7c4c88", ground: "#241f3a", fog: "#44406f", sunCol: "#000000", sunI: 0, hemiSky: "#5a66b4", hemiGnd: "#241f3a", hemiI: 0.72, moonI: 0.55, stars: 0.6, env: 0.42, expo: 1.14, night: 0.88 },
  { h: 22, top: "#060b28", mid: "#101e4c", hor: "#243868", ground: "#0a0e22", fog: "#172550", sunCol: "#000000", sunI: 0, hemiSky: "#4a62b8", hemiGnd: "#10162e", hemiI: 0.75, moonI: 0.95, stars: 0.95, env: 0.4, expo: 1.15, night: 1 },
  { h: 24, top: "#050a1e", mid: "#0b1636", hor: "#1a2b5c", ground: "#080c1c", fog: "#12204a", sunCol: "#000000", sunI: 0, hemiSky: "#4a62b8", hemiGnd: "#10162e", hemiI: 0.75, moonI: 1.0, stars: 1, env: 0.4, expo: 1.15, night: 1 },
];
const COLOR_KEYS = ["top", "mid", "hor", "ground", "fog", "sunCol", "hemiSky", "hemiGnd"] as const;
const NUM_KEYS = ["sunI", "hemiI", "moonI", "stars", "env", "expo", "night"] as const;
type Sample = Record<(typeof COLOR_KEYS)[number], THREE.Color> & Record<(typeof NUM_KEYS)[number], number>;
const parsed = KEYS.map((k) => {
  const o: any = { h: k.h };
  for (const c of COLOR_KEYS) o[c] = new THREE.Color(k[c]);
  for (const n of NUM_KEYS) o[n] = k[n];
  return o as Sample & { h: number };
});

function sampleKeys(hour: number, out: Sample) {
  const h = ((hour % 24) + 24) % 24;
  let i = 0;
  while (i < parsed.length - 2 && h >= parsed[i + 1].h) i++;
  const a = parsed[i];
  const b = parsed[i + 1];
  const u0 = clamp((h - a.h) / (b.h - a.h));
  const u = u0 * u0 * (3 - 2 * u0);
  for (const c of COLOR_KEYS) out[c].copy(a[c]).lerp(b[c], u);
  for (const n of NUM_KEYS) out[n] = lerp(a[n], b[n], u);
}

const DOME_VERT = /* glsl */ `
varying vec3 vDir;
void main(){
  vDir = normalize(position);
  vec4 p = modelViewMatrix * vec4(position,1.0);
  gl_Position = projectionMatrix * p;
  gl_Position.z = gl_Position.w * 0.99999;
}`;
const DOME_FRAG = /* glsl */ `
uniform vec3 uTop; uniform vec3 uMid; uniform vec3 uHor; uniform vec3 uGround;
uniform vec3 uSunDir; uniform vec3 uSunColor; uniform vec3 uMoonDir;
uniform float uStars; uniform float uSunGlow; uniform float uMoon; uniform float uTime;
varying vec3 vDir;
float hash13(vec3 p){ p = fract(p*0.1031); p += dot(p, p.zyx+31.32); return fract((p.x+p.y)*p.z); }
void main(){
  vec3 d = normalize(vDir);
  float h = d.y;
  vec3 col;
  if (h >= 0.0) {
    vec3 c1 = mix(uHor, uMid, smoothstep(0.0, 0.30, h));
    col = mix(c1, uTop, smoothstep(0.18, 0.95, h));
  } else {
    col = mix(uHor, uGround, smoothstep(0.0, 0.18, -h));
  }
  float sd = max(dot(d, uSunDir), 0.0);
  float disc = smoothstep(0.99935, 0.99965, sd);
  float halo = pow(sd, 9.0) * 0.45 + pow(sd, 70.0) * 0.75 + pow(sd, 1200.0) * 3.0;
  col += uSunColor * (disc * 9.0 + halo) * uSunGlow;
  // horizon band glow toward the sun
  col += uSunColor * pow(sd, 3.0) * smoothstep(0.35, 0.0, abs(h)) * 0.35 * uSunGlow;
  float md = dot(d, uMoonDir);
  float moon = smoothstep(0.99905, 0.99925, md);
  col += vec3(0.95, 0.97, 1.0) * moon * 3.2 * uMoon;
  col += vec3(0.5, 0.6, 0.95) * (pow(max(md, 0.0), 60.0) * 0.35 + pow(max(md,0.0), 8.0)*0.06) * uMoon;
  if (uStars > 0.01 && h > 0.0) {
    vec3 p = d * 260.0;
    vec3 cell = floor(p);
    float r = hash13(cell);
    float s = step(0.9935, r);
    vec3 f = fract(p) - 0.5;
    float tw = 0.65 + 0.35 * sin(uTime * 2.5 + r * 90.0);
    col += vec3(0.85, 0.9, 1.0) * s * smoothstep(0.42, 0.0, length(f)) * tw * 2.4 * uStars * smoothstep(0.0, 0.22, h);
  }
  gl_FragColor = vec4(col, 1.0);
}`;

const PART_VERT = /* glsl */ `
uniform float uTime; uniform vec3 uCam; uniform vec3 uBox; uniform float uFall; uniform float uSize; uniform float uDrift; uniform float uMode;
attribute float aSeed; attribute float aEnd;
varying float vA;
void main(){
  vec3 p = position;
  p.y -= uTime * uFall * (0.8 + aSeed * 0.4);
  p.x += sin(uTime * 0.7 + aSeed * 40.0) * uDrift;
  p.z += cos(uTime * 0.6 + aSeed * 30.0) * uDrift;
  if (uMode > 1.5) { p.y += sin(uTime * 0.9 + aSeed * 20.0) * 2.0; }
  p = mod(p - uCam + uBox * 0.5, uBox) - uBox * 0.5 + uCam;
  p.y = max(p.y, 0.05);
  if (uMode < 0.5) { p += vec3(-1.2, 7.0, -0.5) * aEnd * 0.5; }
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = uSize * (300.0 / max(1.0, -mv.z)) * (0.6 + aSeed * 0.8);
  vA = uMode > 1.5 ? 0.5 + 0.5 * sin(uTime * 2.0 + aSeed * 50.0) : 1.0;
}`;
const PART_FRAG = /* glsl */ `
uniform vec3 uColor; uniform float uOpacity; uniform float uMode;
varying float vA;
void main(){
  if (uMode < 0.5) { gl_FragColor = vec4(uColor, uOpacity); return; }
  vec2 c = gl_PointCoord - 0.5;
  float d = length(c);
  float a = uMode > 1.5 ? pow(smoothstep(0.5, 0.0, d), 2.0) : smoothstep(0.5, 0.2, d);
  gl_FragColor = vec4(uColor, a * uOpacity * vA);
}`;

function makeParticles(count: number, box: THREE.Vector3, mode: number, color: string, size: number, fall: number, drift: number, opacity: number, additive: boolean) {
  const R = rng(mode * 101 + 7);
  const lines = mode === 0;
  const n = lines ? count * 2 : count;
  const pos = new Float32Array(n * 3);
  const seed = new Float32Array(n);
  const end = new Float32Array(n);
  for (let i = 0; i < count; i++) {
    const x = (R() - 0.5) * box.x;
    const y = R() * box.y;
    const z = (R() - 0.5) * box.z;
    const s = R();
    if (lines) {
      for (let k = 0; k < 2; k++) {
        pos.set([x, y, z], (i * 2 + k) * 3);
        seed[i * 2 + k] = s;
        end[i * 2 + k] = k;
      }
    } else {
      pos.set([x, y, z], i * 3);
      seed[i] = s;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
  geo.setAttribute("aEnd", new THREE.BufferAttribute(end, 1));
  const mat = new THREE.ShaderMaterial({
    vertexShader: PART_VERT,
    fragmentShader: PART_FRAG,
    transparent: true,
    depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: {
      uTime: { value: 0 },
      uCam: { value: new THREE.Vector3() },
      uBox: { value: box },
      uFall: { value: fall },
      uSize: { value: size },
      uDrift: { value: drift },
      uMode: { value: mode },
      uColor: { value: new THREE.Color(color) },
      uOpacity: { value: opacity },
    },
  });
  const obj = lines ? new THREE.LineSegments(geo, mat) : new THREE.Points(geo, mat);
  obj.frustumCulled = false;
  obj.visible = false;
  obj.renderOrder = 10;
  return obj as THREE.LineSegments | THREE.Points;
}

export class Atmosphere {
  dome: THREE.Mesh;
  domeMat: THREE.ShaderMaterial;
  sun = new THREE.DirectionalLight(0xffffff, 3);
  moon = new THREE.DirectionalLight(0x8aa4ff, 0);
  hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1);
  lampLights: THREE.PointLight[] = [];
  rain: THREE.LineSegments | THREE.Points;
  snow: THREE.LineSegments | THREE.Points;
  flies: THREE.LineSegments | THREE.Points;
  night = 0;
  expo = 1;
  hour = -1;
  private pmrem: THREE.PMREMGenerator;
  private envScene = new THREE.Scene();
  private envRT: THREE.WebGLRenderTarget | null = null;
  private lastEnvKey = "";
  private sample: Sample = {
    top: new THREE.Color(),
    mid: new THREE.Color(),
    hor: new THREE.Color(),
    ground: new THREE.Color(),
    fog: new THREE.Color(),
    sunCol: new THREE.Color(),
    hemiSky: new THREE.Color(),
    hemiGnd: new THREE.Color(),
    sunI: 0,
    hemiI: 0,
    moonI: 0,
    stars: 0,
    env: 1,
    expo: 1,
    night: 0,
  };
  private sunDir = new THREE.Vector3();
  private moonDir = new THREE.Vector3();
  private tmp = new THREE.Vector3();

  constructor(private scene: THREE.Scene, private world: World, renderer: THREE.WebGLRenderer, shadowSize = 4096) {
    this.domeMat = new THREE.ShaderMaterial({
      vertexShader: DOME_VERT,
      fragmentShader: DOME_FRAG,
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: false,
      fog: false,
      uniforms: {
        uTop: { value: new THREE.Color() },
        uMid: { value: new THREE.Color() },
        uHor: { value: new THREE.Color() },
        uGround: { value: new THREE.Color() },
        uSunDir: { value: new THREE.Vector3(0, 1, 0) },
        uSunColor: { value: new THREE.Color() },
        uMoonDir: { value: new THREE.Vector3(0, 1, 0) },
        uStars: { value: 0 },
        uSunGlow: { value: 1 },
        uMoon: { value: 0 },
        uTime: { value: 0 },
      },
    });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(3000, 48, 32), this.domeMat);
    this.dome.renderOrder = -1000;
    this.dome.frustumCulled = false;
    scene.add(this.dome);

    // lights
    this.sun.castShadow = true;
    this.moon.castShadow = true;
    scene.add(this.sun, this.sun.target, this.moon, this.moon.target, this.hemi);
    this.setShadowSize(shadowSize);
    for (let i = 0; i < 8; i++) {
      const l = new THREE.PointLight(0xffc477, 0, 70, 2);
      this.lampLights.push(l);
      scene.add(l);
    }

    // weather
    const box = new THREE.Vector3(160, 70, 160);
    this.rain = makeParticles(2600, box, 0, "#cfe3ff", 1, 90, 0, 0.32, false);
    this.snow = makeParticles(2400, box, 1, "#ffffff", 3.2, 6, 2.5, 0.95, false);
    this.flies = makeParticles(260, new THREE.Vector3(130, 26, 130), 2, "#d8ff7a", 9, 0.0, 6, 1.0, true);
    scene.add(this.rain, this.snow, this.flies);

    // environment
    this.pmrem = new THREE.PMREMGenerator(renderer);
    const envDome = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), this.domeMat);
    this.envScene.add(envDome);
  }

  setShadowSize(size: number) {
    for (const [l, ext] of [
      [this.sun, 70],
      [this.moon, 70],
    ] as const) {
      const sz = l === this.moon ? Math.max(1024, size / 2) : size;
      l.shadow.mapSize.set(sz, sz);
      const c = l.shadow.camera;
      c.left = -ext;
      c.right = ext;
      c.top = ext;
      c.bottom = -ext;
      c.near = 10;
      c.far = 500;
      l.shadow.bias = -0.0003;
      l.shadow.normalBias = 0.12;
      l.shadow.radius = 3;
      l.shadow.map?.dispose();
      (l.shadow as any).map = null;
    }
  }

  update(a: { hour: number; fog: number; weather: Weather }, focus: THREE.Vector3, camera: THREE.Camera, t: number) {
    const s = this.sample;
    sampleKeys(a.hour, s);
    this.night = s.night;
    this.expo = s.expo;
    this.hour = a.hour;

    // sun path
    const ang = ((a.hour - 6.1) / 12.8) * Math.PI;
    this.sunDir.set(Math.cos(ang) * 0.85, Math.sin(ang) * 0.8, 0.5).normalize();
    this.moonDir.set(-this.sunDir.x * 0.7 - 0.25, Math.max(0.28, -this.sunDir.y * 0.95), -0.62).normalize();

    const u = this.domeMat.uniforms;
    u.uTop.value.copy(s.top);
    u.uMid.value.copy(s.mid);
    u.uHor.value.copy(s.hor);
    u.uGround.value.copy(s.ground);
    u.uSunDir.value.copy(this.sunDir);
    u.uSunColor.value.copy(s.sunCol);
    u.uMoonDir.value.copy(this.moonDir);
    u.uStars.value = s.stars;
    u.uSunGlow.value = clamp(s.sunI / 1.5, 0, 1) * (this.sunDir.y > -0.12 ? 1 : 0);
    u.uMoon.value = clamp(s.moonI, 0, 1);
    u.uTime.value = t;
    this.dome.position.copy(camera.position);

    // lights
    this.sun.color.copy(s.sunCol);
    this.sun.intensity = s.sunI * (this.sunDir.y > -0.05 ? 1 : 0);
    this.sun.position.copy(focus).addScaledVector(this.sunDir, 200);
    this.sun.target.position.copy(focus);
    this.moon.intensity = s.moonI * 1.15;
    this.moon.position.copy(focus).addScaledVector(this.moonDir, 200);
    this.moon.target.position.copy(focus);
    this.hemi.color.copy(s.hemiSky);
    this.hemi.groundColor.copy(s.hemiGnd);
    this.hemi.intensity = s.hemiI;
    this.scene.environmentIntensity = s.env;
    this.scene.environmentRotation.set(0, 0, 0);

    // fog
    const fog = this.scene.fog as THREE.FogExp2;
    fog.color.copy(s.fog);
    fog.density = 0.00025 + 0.0008 * a.fog + 0.0018 * a.fog * a.fog;

    // clouds
    const cm = this.world.cloudMat;
    cm.color.setRGB(1, 1, 1).lerp(s.hor, 0.35);
    cm.emissive.copy(s.hor).multiplyScalar(0.55);
    cm.emissiveIntensity = 0.55 * (1 - s.night * 0.85);

    // night props
    const n = s.night;
    this.world.windowMats[0].emissiveIntensity = n * 2.2;
    this.world.windowMats[1].emissiveIntensity = n * 1.4;
    this.world.windowMats[2].emissiveIntensity = n * 0.25;
    this.world.bulbMat.emissiveIntensity = 0.15 + n * 4;
    for (const g of this.world.glowSprites) (g.material as THREE.SpriteMaterial).opacity = n * 0.85;

    // lamp light pool
    const lamps = this.world.lamps;
    const sorted = lamps
      .map((p, i) => ({ i, d: p.distanceToSquared(focus) }))
      .sort((x, y) => x.d - y.d)
      .slice(0, this.lampLights.length);
    this.lampLights.forEach((l, k) => {
      const e = sorted[k];
      if (!e) return;
      l.position.copy(lamps[e.i]).add(this.tmp.set(0, -1, 0));
      l.intensity = n * 900;
    });

    // weather
    const cam = camera.position;
    for (const [obj, active] of [
      [this.rain, a.weather === "rain"],
      [this.snow, a.weather === "snow"],
      [this.flies, a.weather === "fireflies"],
    ] as const) {
      obj.visible = active;
      if (!active) continue;
      const m = obj.material as THREE.ShaderMaterial;
      m.uniforms.uTime.value = t;
      m.uniforms.uCam.value.copy(cam);
    }
    (this.flies.material as THREE.ShaderMaterial).uniforms.uOpacity.value = clamp(0.25 + n * 1.1, 0, 1.2);
    (this.rain.material as THREE.ShaderMaterial).uniforms.uColor.value.copy(s.fog).lerp(new THREE.Color("#ffffff"), 0.6);

    // environment map (throttled by sun/time change)
    const key = `${Math.round(a.hour * 12)}`;
    if (key !== this.lastEnvKey) {
      this.lastEnvKey = key;
      const rt = this.pmrem.fromScene(this.envScene, 0, 1, 500);
      this.envRT?.dispose();
      this.envRT = rt;
      this.scene.environment = rt.texture;
    }
  }

  dispose() {
    this.envRT?.dispose();
    this.pmrem.dispose();
  }
}
