// 江上薄雾与海雾：贴着水面的一层层雾带，对着月亮的一侧被照亮。
import * as THREE from 'three';
import { mulberry } from './noise.js';
import { NOISE_GLSL, skyUniforms } from './sky.js';

export const fogUniforms = {
  uMist: { value: 0.35 },
  uSea: { value: 0 },
};

export function makeFogBanks(quality) {
  const group = new THREE.Group();
  group.name = 'fogBanks';
  const rnd = mulberry(55);
  const mk = (kind, x, y, z, w, h) => {
    const mat = new THREE.ShaderMaterial({
      uniforms: { ...skyUniforms, ...fogUniforms, uSeed: { value: rnd() * 100 }, uKind: { value: kind } },
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vWorld;
        void main(){
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorld = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uMoonDir; uniform vec3 uMoonCol; uniform float uMoonBright; uniform vec3 uFogCol; uniform float uTime;
        uniform float uMist; uniform float uSea; uniform float uSeed; uniform float uKind;
        varying vec2 vUv;
        varying vec3 vWorld;
        ${NOISE_GLSL}
        void main(){
          vec2 p = vUv*vec2(5.0, 1.2) + vec2(uTime*0.012 + uSeed, uSeed*0.3);
          float n = fbm(p + vec2(fbm(p*1.7 + uTime*0.01), 0.0)*0.6);
          float edgeX = smoothstep(0.0, 0.25, vUv.x) * smoothstep(1.0, 0.75, vUv.x);
          float edgeY = smoothstep(0.0, 0.18, vUv.y) * pow(smoothstep(1.0, 0.25, vUv.y), 1.4);
          float a = smoothstep(0.30, 0.78, n) * edgeX * edgeY;
          float amt = uKind < 0.5 ? uMist : uSea;
          vec3 V = normalize(vWorld - cameraPosition);
          float camD = length(vWorld - cameraPosition);
          a *= amt * smoothstep(20.0, 140.0, camD) * (uKind < 0.5 ? smoothstep(110.0, 35.0, cameraPosition.y) : 1.0);
          float fwd = pow(max(dot(V, uMoonDir), 0.0), 6.0);
          vec3 c = uFogCol*1.25 + uMoonCol*uMoonBright*(0.05 + 0.55*fwd + 0.08*max(uMoonDir.y,0.0));
          gl_FragColor = vec4(c, a*0.85);
        }`,
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    m.position.set(x, y + h * 0.42, z);
    m.userData.billboard = true;
    m.renderOrder = 2;
    group.add(m);
  };
  const nr = quality === 'low' ? 10 : 18;
  for (let i = 0; i < nr; i++) mk(0, -2300 + rnd() * 2900, -3, -180 + rnd() * 380, 380 + rnd() * 380, 26 + rnd() * 24);
  const ns = quality === 'low' ? 8 : 14;
  for (let i = 0; i < ns; i++) mk(1, -2350 - rnd() * 1600, -4, -900 + rnd() * 1800, 900 + rnd() * 900, 70 + rnd() * 90);
  return group;
}

const _v = new THREE.Vector3();
export function updateFogBanks(group, camera) {
  for (const m of group.children) {
    _v.set(camera.position.x, m.position.y, camera.position.z);
    m.lookAt(_v);
  }
}
