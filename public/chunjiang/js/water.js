// 江与海：一张镜面（倒映真正的场景）+ 程序波浪法线 + 月光碎波（滟滟随波千万里）
// + 船灯、楼窗在水里拖长的倒影 + 鱼跃荡开的圈纹（水成文）。
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { SKY_GLSL, skyUniforms } from './sky.js';

export const waterUniforms = {
  uWave: { value: 1 },
  uRip: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, -99, 0)) },
  uLights: { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, -999, 0, 0)) },
  uLightCol: { value: Array.from({ length: 4 }, () => new THREE.Color(1, 0.6, 0.3)) },
  uFogDensity: { value: 0.00035 },
  uGlitter: { value: 1 },
};

const vertex = /* glsl */ `
  uniform mat4 textureMatrix;
  varying vec4 vUv;
  varying vec3 vWorld;
  void main(){
    vUv = textureMatrix * vec4(position, 1.0);
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorld = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }`;

const fragment = (mirror) => /* glsl */ `
  ${mirror ? '#define USE_MIRROR' : ''}
  uniform sampler2D tDiffuse;
  uniform vec3 color;
  uniform float uWave;
  uniform vec4 uRip[6];
  uniform vec4 uLights[4];
  uniform vec3 uLightCol[4];
  uniform float uFogDensity;
  uniform float uGlitter;
  varying vec4 vUv;
  varying vec3 vWorld;
  ${SKY_GLSL}

  // 方向波：长涌 + 风浪 + 碎纹。近处细，远处自动抹平，防止闪烁
  vec2 waveGrad(vec2 p, float t, float foot){
    vec2 g = vec2(0.0);
    float amp = 0.30, lam = 26.0;
    float ang = 0.35;
    for (int i = 0; i < 11; i++){
      float fi = float(i);
      ang += 2.39996;            // 黄金角，方向尽量不重复
      vec2 dir = vec2(cos(ang), sin(ang));
      dir = normalize(mix(dir, vec2(-0.85, 0.52), 0.35)); // 大致顺着江风
      float k = 6.2831853 / lam;
      float w = sqrt(9.8 * k);
      float keep = smoothstep(foot*1.2, foot*3.5, lam);
      float ph = dot(dir, p) * k + t * w + fi*1.7;
      g += dir * (amp * k * cos(ph)) * keep;
      amp *= 0.72; lam *= 0.70;
    }
    // 碎纹：噪声
    float n0 = vnoise(p*0.9 + vec2(t*0.35, t*0.21));
    float nx = vnoise(p*0.9 + vec2(0.07,0.0) + vec2(t*0.35, t*0.21));
    float nz = vnoise(p*0.9 + vec2(0.0,0.07) + vec2(t*0.35, t*0.21));
    float keepN = smoothstep(foot*1.0, foot*4.0, 1.2);
    g += vec2(nx - n0, nz - n0) / 0.07 * 0.10 * keepN;
    return g * uWave;
  }

  void main(){
    vec3 V = cameraPosition - vWorld;
    float dist = length(V);
    V /= dist;
    vec2 p = vWorld.xz;
    float t = uTime;
    float foot = dist * 0.0016 + 0.02;       // 粗略的像素足迹（米）

    vec2 g = waveGrad(p, t, foot);

    // 鱼跃与落花的圈纹
    float splash = 0.0;
    for (int i = 0; i < 6; i++){
      vec4 R = uRip[i];
      float age = t - R.z;
      if (age > 0.0 && age < 7.0){
        vec2 dv = p - R.xy;
        float r = length(dv) + 1e-4;
        float front = age * 1.35;
        float x = r - front;
        float env = exp(-x*x*1.1) * exp(-age*0.55) * smoothstep(0.0, 0.25, age) * R.w;
        float trail = exp(-max(-x,0.0)*0.6) * step(x, 0.0) * exp(-age*0.8) * R.w * 0.5;
        g += (dv / r) * (cos(x*7.5) * (env + trail*0.5)) * 1.1;
        splash += exp(-r*r*3.0) * exp(-age*6.0) * R.w;
      }
    }

    vec3 N = normalize(vec3(-g.x, 1.0, -g.y));
    float NdV = max(dot(N, V), 0.0);
    float F = 0.02 + 0.98 * pow(1.0 - NdV, 5.0);
    vec3 Rv = reflect(-V, N);
    if (Rv.y < 0.0) Rv.y = -Rv.y * 0.3;

    vec3 refl;
    #ifdef USE_MIRROR
      vec4 uv = vUv;
      uv.xy += N.xz * 0.045 * uv.w;
      refl = texture2DProj(tDiffuse, uv).rgb;
    #else
      refl = skyColor(normalize(Rv), 1.0);
    #endif

    // 水体：极深的青
    vec3 body = vec3(0.0025, 0.009, 0.012) + uMoonCol * uMoonBright * 0.006 * max(uMoonDir.y, 0.0);
    body += uMoonCol * uMoonBright * 0.015 * pow(max(dot(-V, uMoonDir), 0.0), 3.0) * (1.0 - NdV);
    vec3 col = mix(body, refl, F);

    // 月光碎波：一条从天边铺到脚下的光路
    float rm = max(dot(Rv, uMoonDir), 0.0);
    float shin = mix(5200.0, 900.0, clamp(dist / 2600.0, 0.0, 1.0));
    float spec = pow(rm, shin) * 30.0 + pow(rm, shin*0.08) * 0.25;
    // 闪点：按世界坐标分格，每格一颗随时间生灭的碎光
    vec2 cell = floor(p * 1.6);
    float hs = h21(cell + floor(t*3.0 + h21(cell)*7.0));
    float sparkle = step(0.82, hs) * pow(rm, shin*0.22) * 14.0 * smoothstep(1400.0, 40.0, dist);
    vec3 moonL = uMoonCol * uMoonBright * smoothstep(-0.02, 0.06, uMoonDir.y);
    col += moonL * (spec + sparkle) * uGlitter * (0.35 + 0.65*F*8.0);

    // 船灯、楼窗的倒影：拖长的暖光
    for (int i = 0; i < 4; i++){
      vec4 L = uLights[i];
      if (L.w > 0.0){
        vec3 Ld = L.xyz - vWorld;
        float ld = length(Ld);
        float s = max(dot(Rv, Ld/ld), 0.0);
        float att = 1.0 / (1.0 + ld*ld/22000.0);
        float att2 = 1.0 / (1.0 + ld*ld/4000.0);
        float reach = smoothstep(1150.0, 350.0, length(L.xz - cameraPosition.xz));
        att *= reach; att2 *= reach;
        col += uLightCol[i] * L.w * (pow(s, 1400.0)*5.0*att + pow(s, 260.0)*0.18*att2) * (0.4 + F*5.0);
        col += uLightCol[i] * L.w * 0.08 * exp(-ld*0.06); // 灯照着的一小片水
      }
    }
    col += moonL * splash * 0.6;

    // 雾：和天边的霭是同一个颜色
    float fogF = 1.0 - exp(-uFogDensity*uFogDensity*dist*dist);
    vec3 hd = normalize(vec3(-V.x, 0.0, -V.z));
    float az = max(dot(hd, normalize(vec3(uMoonDir.x, 0.0, uMoonDir.z) + 1e-5)), 0.0);
    float low = 1.0 - clamp(uMoonDir.y*2.5, 0.0, 1.0);
    vec3 fogC = uFogCol + uMoonCol*uMoonBright*(0.012 + 0.12*uSeaFog)*pow(az, 4.0)*low;
    col = mix(col, fogC, fogF);
    gl_FragColor = vec4(col, 1.0);
  }`;

export function makeWater(quality, width, height) {
  const geo = new THREE.PlaneGeometry(40000, 40000);
  const mirror = quality !== 'low';
  let mesh;
  const own = { ...waterUniforms };
  if (mirror) {
    const scale = quality === 'high' ? 0.6 : 0.42;
    mesh = new Reflector(geo, {
      textureWidth: Math.round(width * scale),
      textureHeight: Math.round(height * scale),
      clipBias: 0.002,
      multisample: 0,
      shader: {
        name: 'Water',
        uniforms: {
          color: { value: null },
          tDiffuse: { value: null },
          textureMatrix: { value: null },
        },
        vertexShader: vertex,
        fragmentShader: fragment(true),
      },
    });
    Object.assign(mesh.material.uniforms, own, skyUniforms);
  } else {
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        color: { value: new THREE.Color() },
        tDiffuse: { value: null },
        textureMatrix: { value: new THREE.Matrix4() },
        ...own,
        ...skyUniforms,
      },
      vertexShader: vertex,
      fragmentShader: fragment(false),
    });
    mesh = new THREE.Mesh(geo, mat);
  }
  mesh.rotation.x = -Math.PI / 2;
  mesh.name = 'water';
  mesh.userData.mirror = mirror;
  return mesh;
}

// 圈纹调度：外部调用 ripple(x, z, strength)
let ripIdx = 0;
export function ripple(x, z, strength, time) {
  const r = waterUniforms.uRip.value[ripIdx];
  r.set(x, z, time, strength);
  ripIdx = (ripIdx + 1) % 6;
}
