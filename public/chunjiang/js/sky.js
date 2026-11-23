// 夜空：月轮（有月海、有边缘暗化）、月晕、星、云、海雾带。
// 同一段 GLSL 也给水面用，水里倒映的天和头顶的天永远一致。
import * as THREE from 'three';

export const skyUniforms = {
  uMoonDir: { value: new THREE.Vector3(1, 0.05, 0).normalize() },
  uMoonCol: { value: new THREE.Color(1, 0.8, 0.6) },
  uMoonBright: { value: 1 },
  uMoonSize: { value: 0.044 },
  uZenith: { value: new THREE.Color(0.004, 0.009, 0.022) },
  uHorizon: { value: new THREE.Color(0.05, 0.085, 0.12) },
  uFogCol: { value: new THREE.Color(0.05, 0.08, 0.11) },
  uTime: { value: 0 },
  uStars: { value: 1 },
  uCloud: { value: 0.15 },
  uCloudC: { value: new THREE.Vector3(9, 9, 0) }, // 一片白云：xy 在云平面上的位置，z 半径
  uSeaFog: { value: 0 },
};

export const NOISE_GLSL = /* glsl */ `
float h21(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
float h31(vec3 p){ p = fract(p*0.3183099 + 0.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float vnoise(vec2 p){
  vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.0-2.0*f);
  return mix(mix(h21(i), h21(i+vec2(1,0)), u.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), u.x), u.y);
}
float fbm(vec2 p){
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++){ s += a*vnoise(p); p = p*2.03 + vec2(1.7,9.2); a *= 0.5; }
  return s;
}
float fbm3o(vec2 p){
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 3; i++){ s += a*vnoise(p); p = p*2.07 + vec2(5.1,1.3); a *= 0.5; }
  return s;
}
`;

export const SKY_GLSL = /* glsl */ `
uniform vec3 uMoonDir;
uniform vec3 uMoonCol;
uniform float uMoonBright;
uniform float uMoonSize;
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uFogCol;
uniform float uTime;
uniform float uStars;
uniform float uCloud;
uniform vec3 uCloudC;
uniform float uSeaFog;

${NOISE_GLSL}

vec2 cloudPlane(vec3 d){ return d.xz / (max(d.y, 0.0) + 0.09); }

// 月轮本身（不含晕），返回 rgb；a = 覆盖率
vec4 moonDisk(vec3 d){
  float R = uMoonSize;
  vec3 T = normalize(cross(uMoonDir, vec3(0.0,1.0,0.0)));
  vec3 B = cross(T, uMoonDir);
  vec2 uv = vec2(dot(d,T), dot(d,B)) / R;
  float r = length(uv);
  float front = step(0.0, dot(d, uMoonDir));
  if (r > 1.08 || front < 0.5) return vec4(0.0);
  float limb = sqrt(max(0.0, 1.0 - r*r));
  // 月海：几块大的暗斑 + 细碎的坑
  vec2 q = uv*1.15 + vec2(0.35, -0.2);
  float maria = smoothstep(0.50, 0.70, fbm(q*1.6 + 2.0));
  float fine = fbm(uv*7.0 + 11.0);
  float alb = 1.0 - 0.34*maria - 0.10*(fine - 0.5);
  float crater = smoothstep(0.82, 0.9, vnoise(uv*13.0 + 3.0)) * 0.08;
  alb -= crater;
  float edge = smoothstep(1.0, 0.965, r);
  vec3 c = uMoonCol * (0.62 + 0.38*limb) * alb;
  return vec4(c * edge, edge);
}

vec3 skyColor(vec3 d, float withMoon){
  float e = d.y;
  float up = clamp(e, 0.0, 1.0);
  vec3 col = mix(uHorizon, uZenith, pow(up, 0.55));
  float mc = dot(d, uMoonDir);
  float mcp = max(mc, 0.0);
  float low = 1.0 - clamp(uMoonDir.y*2.5, 0.0, 1.0);    // 月越低，地平线越被它染暖
  // 月晕：紧的一圈 + 宽的散射 + 整片天的提亮
  vec3 scat = mix(uMoonCol, vec3(0.45, 0.62, 1.0), 0.55);   // 天空散射偏蓝，哪怕月是暖的
  vec3 halo = uMoonCol * uMoonBright * (0.55*exp((mc - 1.0)*2600.0) + 0.10*exp((mc - 1.0)*260.0))
            + scat * uMoonBright * (0.022*exp((mc - 1.0)*22.0) + 0.006*mcp*mcp);
  // 地平线方向上，月亮那一侧的一片亮带
  float az = max(dot(normalize(vec3(d.x, 0.0, d.z) + 1e-5), normalize(vec3(uMoonDir.x, 0.0, uMoonDir.z) + 1e-5)), 0.0);
  halo += uMoonCol * uMoonBright * low * 0.035 * pow(az, 8.0) * exp(-max(e,0.0)*18.0);
  col += halo;

  // 星：越近月越少，越近地平越少
  if (uStars > 0.0 && e > 0.0){
    vec3 p = d*360.0;
    vec3 cell = floor(p);
    float h = h31(cell);
    if (h > 0.9935){
      vec3 sp = cell + vec3(h31(cell+7.1), h31(cell+3.3), h31(cell+5.9));
      float dd = length(p - sp);
      float tw = 0.65 + 0.35*sin(uTime*(1.5 + h*9.0) + h*90.0);
      float s = smoothstep(0.42, 0.0, dd) * (h - 0.9935) / 0.0065;
      float fade = smoothstep(0.02, 0.22, e) * (1.0 - smoothstep(0.75, 0.97, mcp)) * (1.0 - 0.75*low*0.0);
      col += vec3(0.75,0.82,1.0) * s * s * tw * fade * uStars * 1.6;
    }
  }

  float moonA = 0.0;
  vec3 moonC = vec3(0.0);
  if (withMoon > 0.5){
    vec4 md = moonDisk(d);
    moonC = md.rgb * (0.72 + 0.38*uMoonBright);
    moonA = md.a;
  }

  // 云：一层极淡的游丝 + 一片会经过月亮的“白云”
  if (e > -0.01){
    vec2 cp = cloudPlane(d);
    vec2 w = vec2(uTime*0.004, uTime*0.0015);
    float n = fbm(cp*0.55 + w);
    float wisps = smoothstep(0.62 - uCloud*0.25, 0.92, n) * 0.55;
    float one = 0.0;
    if (uCloudC.z > 0.0){
      vec2 dc = (cp - uCloudC.xy) / vec2(uCloudC.z*1.9, uCloudC.z);
      float m = exp(-dot(dc,dc)*1.3);
      float n2 = fbm(cp*2.6 + vec2(3.0,1.0) + w*3.0);
      float n3 = fbm(cp*6.0 - w*2.0);
      one = smoothstep(0.36, 0.78, m*(0.38 + 1.0*n2) + 0.18*(n3-0.5));
    }
    float a = clamp(max(wisps, one), 0.0, 1.0) * smoothstep(-0.01, 0.06, e);
    // 银边：云对着月亮那一侧发亮
    float fwd = 0.28*exp((mc - 1.0)*60.0) + 0.08*exp((mc-1.0)*4.0);
    vec3 cc = mix(uHorizon*1.3 + vec3(0.008,0.011,0.016), uMoonCol*0.32, clamp(fwd*uMoonBright*1.6, 0.0, 1.0));
    cc += uMoonCol * uMoonBright * fwd * (1.0 - a) * 0.5;
    col = mix(col, cc, a*0.92);
    moonA *= (1.0 - a*0.88);
  }

  col = mix(col, moonC, moonA);

  // 地平线的薄霭，以及第九章的海雾带
  float haze = smoothstep(0.05 + 0.30*uSeaFog, -0.02, e);
  vec3 fogC = uFogCol + uMoonCol*uMoonBright*(0.012 + 0.12*uSeaFog)*pow(az, 4.0)*low;
  col = mix(col, fogC, haze*(0.55 + 0.45*uSeaFog));
  return col;
}
`;

export function makeSky() {
  const geo = new THREE.SphereGeometry(16000, 48, 24);
  const mat = new THREE.ShaderMaterial({
    uniforms: skyUniforms,
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      void main(){
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorld = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
        gl_Position.z = gl_Position.w; // 永远在最远处
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vWorld;
      ${SKY_GLSL}
      void main(){
        vec3 d = normalize(vWorld - cameraPosition);
        gl_FragColor = vec4(skyColor(d, 1.0), 1.0);
      }`,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  mesh.name = 'sky';
  return mesh;
}
