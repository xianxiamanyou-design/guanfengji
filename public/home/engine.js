// 首页渲染器：每个诗境各自渲染到一张 HDR 画布，再在最后一步合成。
// 换境时两张画布同时在跑，用“墨晕”遮罩从点击处洇开——像墨滴在宣纸上化开。
import * as THREE from 'three';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { NOISE } from './kit.js';

export class Engine {
  constructor(canvas, quality, dprOverride) {
    this.quality = quality;
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, preserveDrawingBuffer: !!dprOverride }));
    this.dpr = dprOverride || Math.min(window.devicePixelRatio || 1, quality === 'high' ? 2 : quality === 'med' ? 1.5 : 1);
    r.setPixelRatio(this.dpr);
    r.toneMapping = THREE.NoToneMapping;
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.autoClear = true;
    const opt = { type: THREE.HalfFloatType, depthBuffer: true };
    this.rtA = new THREE.WebGLRenderTarget(1, 1, opt);
    this.rtB = new THREE.WebGLRenderTarget(1, 1, opt);
    const bs = quality === 'low' ? 0.5 : 1;
    this.bloomA = new UnrealBloomPass(new THREE.Vector2(256 * bs, 256 * bs), 0.4, 0.5, 0.9);
    this.bloomB = new UnrealBloomPass(new THREE.Vector2(256 * bs, 256 * bs), 0.4, 0.5, 0.9);
    this.bloomScale = bs;
    this.quadScene = new THREE.Scene();
    this.quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        tA: { value: this.rtA.texture }, tB: { value: this.rtB.texture },
        uMix: { value: 0 }, uOrigin: { value: new THREE.Vector2(0.5, 0.5) }, uAspect: { value: 1 }, uTime: { value: 0 },
        uExpA: { value: 1 }, uExpB: { value: 1 }, uVigA: { value: 0.7 }, uVigB: { value: 0.7 },
        uTintA: { value: new THREE.Vector3(1, 1, 1) }, uTintB: { value: new THREE.Vector3(1, 1, 1) }, uSeed: { value: 0 },
      },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform sampler2D tA; uniform sampler2D tB; uniform float uMix; uniform vec2 uOrigin; uniform float uAspect; uniform float uTime;
        uniform float uExpA; uniform float uExpB; uniform float uVigA; uniform float uVigB; uniform vec3 uTintA; uniform vec3 uTintB; uniform float uSeed;
        varying vec2 vUv;
        ${NOISE}
        vec3 aces(vec3 x){ x *= 0.6; return clamp((x*(2.51*x + 0.03)) / (x*(2.43*x + 0.59) + 0.14), 0.0, 1.0); }
        vec3 toSRGB(vec3 c){ return mix(c*12.92, 1.055*pow(c, vec3(1.0/2.4)) - 0.055, step(0.0031308, c)); }
        vec3 look(sampler2D t, float ex, float vg, vec3 tint){
          vec2 d = (vUv - 0.5) * vec2(uAspect, 1.0);
          float r2 = dot(d, d);
          vec2 off = d * 0.0014 * r2;
          vec3 c = vec3(texture2D(t, vUv + off).r, texture2D(t, vUv).g, texture2D(t, vUv - off).b);
          c *= ex * tint;
          c *= mix(1.0, mix(0.45, 1.0, smoothstep(1.15, 0.25, length(d))), vg);
          return aces(c);
        }
        void main(){
          vec3 a = look(tA, uExpA, uVigA, uTintA);
          vec3 col = a;
          if (uMix > 0.0){
            vec3 b = look(tB, uExpB, uVigB, uTintB);
            vec2 q = (vUv - uOrigin) * vec2(uAspect, 1.0);
            float f = length(q);
            float n = fbm(vUv * vec2(uAspect, 1.0) * 2.6 + uSeed) - 0.5;
            float n2 = fbm(vUv * vec2(uAspect, 1.0) * 9.0 - uSeed) - 0.5;
            float R = uMix * 2.1 - 0.15;
            float x = f + n * 0.55 + n2 * 0.12 - R;
            float m = 1.0 - smoothstep(-0.03, 0.01, x);
            float ink = exp(-pow(x / 0.022, 2.0)) * smoothstep(0.0, 0.06, uMix) * smoothstep(1.0, 0.85, uMix);
            float wash = exp(-pow((x + 0.07) / 0.06, 2.0)) * smoothstep(1.0, 0.85, uMix);
            col = mix(a, b, m);
            col = mix(col, vec3(0.035, 0.035, 0.04), ink * 0.75);     // 墨边
            col = mix(col, col * 0.82 + vec3(0.01), wash * 0.35);      // 墨洇过的地方略暗
          }
          float g = h21(vUv * 1000.0 + fract(uTime) * 97.0) - 0.5;
          col += g * 0.012;
          gl_FragColor = vec4(toSRGB(clamp(col, 0.0, 1.0)), 1.0);
        }`,
      depthTest: false, depthWrite: false,
    });
    this.quadScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat));
    this.resize();
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.w = w; this.h = h;
    this.renderer.setSize(w, h, false);
    const pw = Math.round(w * this.dpr), ph = Math.round(h * this.dpr);
    this.rtA.setSize(pw, ph); this.rtB.setSize(pw, ph);
    const bs = this.bloomScale;
    this.bloomA.setSize(pw * bs, ph * bs); this.bloomB.setSize(pw * bs, ph * bs);
    this.mat.uniforms.uAspect.value = w / h;
  }

  setDpr(d) { this.dpr = d; this.renderer.setPixelRatio(d); this.resize(); }

  renderOne(view, rt, bloom) {
    const r = this.renderer;
    view.camera.aspect = this.w / this.h;
    view.camera.updateProjectionMatrix();
    r.setRenderTarget(rt);
    r.render(view.scene, view.camera);
    if (view.bloom && view.bloom.strength > 0) {
      bloom.strength = view.bloom.strength; bloom.radius = view.bloom.radius; bloom.threshold = view.bloom.threshold;
      bloom.render(r, null, rt, 0.016, false);
    }
  }

  frame(a, b, mix, t) {
    const u = this.mat.uniforms;
    this.renderOne(a, this.rtA, this.bloomA);
    u.uExpA.value = a.exposure; u.uVigA.value = a.grade?.vig ?? 0.7; u.uTintA.value.set(...(a.grade?.tint || [1, 1, 1]));
    if (b && mix > 0) {
      this.renderOne(b, this.rtB, this.bloomB);
      u.uExpB.value = b.exposure; u.uVigB.value = b.grade?.vig ?? 0.7; u.uTintB.value.set(...(b.grade?.tint || [1, 1, 1]));
      u.uMix.value = mix;
    } else u.uMix.value = 0;
    u.uTime.value = t;
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.quadScene, this.quadCam);
  }
}
