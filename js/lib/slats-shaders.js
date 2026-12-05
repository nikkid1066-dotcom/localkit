// GLSL for the MicroSlats background (js/slats.js).
// Adapted from the MicroSlats component by React Bits (https://reactbits.dev), MIT + Commons Clause license.
// Shaders kept as published; only the React/ogl wrapper was rewritten for plain WebGL2.

export const passVertex = `#version 300 es
in vec2 position;
void main() { gl_Position = vec4(position, 0.0, 1.0); }
`;

export const fluidVertex = `#version 300 es
in vec2 position;
uniform vec2 uTexel;
out vec2 vUv; out vec2 vL; out vec2 vR; out vec2 vT; out vec2 vB;
void main() {
  vUv = position * 0.5 + 0.5;
  vL = vUv - vec2(uTexel.x, 0.0);
  vR = vUv + vec2(uTexel.x, 0.0);
  vT = vUv + vec2(0.0, uTexel.y);
  vB = vUv - vec2(0.0, uTexel.y);
  gl_Position = vec4(position, 0.0, 1.0);
}
`;

const head = `#version 300 es
precision highp float;
in vec2 vUv; in vec2 vL; in vec2 vR; in vec2 vT; in vec2 vB;
out vec4 fragColor;
`;

export const splatFragment = `${head}
uniform sampler2D uTarget; uniform float uAspect; uniform vec2 uPoint; uniform vec3 uValue; uniform float uRadius;
void main() {
  vec2 offset = vUv - uPoint;
  offset.x *= uAspect;
  float falloff = exp(-dot(offset, offset) / uRadius);
  fragColor = vec4(texture(uTarget, vUv).xyz + uValue * falloff, 1.0);
}
`;

export const curlFragment = `${head}
uniform sampler2D uVelocity;
void main() {
  float l = texture(uVelocity, vL).y, r = texture(uVelocity, vR).y;
  float t = texture(uVelocity, vT).x, b = texture(uVelocity, vB).x;
  fragColor = vec4(0.5 * (r - l - t + b), 0.0, 0.0, 1.0);
}
`;

export const vorticityFragment = `${head}
uniform sampler2D uVelocity; uniform sampler2D uCurl; uniform float uSwirl; uniform float uDt;
void main() {
  float l = texture(uCurl, vL).x, r = texture(uCurl, vR).x, t = texture(uCurl, vT).x, b = texture(uCurl, vB).x;
  float m = texture(uCurl, vUv).x;
  vec2 force = 0.5 * vec2(abs(t) - abs(b), abs(r) - abs(l));
  force = force / (length(force) + 0.0001) * uSwirl * m;
  force.y = -force.y;
  vec2 velocity = texture(uVelocity, vUv).xy + force * uDt;
  fragColor = vec4(clamp(velocity, -1000.0, 1000.0), 0.0, 1.0);
}
`;

export const divergenceFragment = `${head}
uniform sampler2D uVelocity;
void main() {
  vec2 m = texture(uVelocity, vUv).xy;
  float l = vL.x < 0.0 ? -m.x : texture(uVelocity, vL).x;
  float r = vR.x > 1.0 ? -m.x : texture(uVelocity, vR).x;
  float t = vT.y > 1.0 ? -m.y : texture(uVelocity, vT).y;
  float b = vB.y < 0.0 ? -m.y : texture(uVelocity, vB).y;
  fragColor = vec4(0.5 * (r - l + t - b), 0.0, 0.0, 1.0);
}
`;

export const pressureFragment = `${head}
uniform sampler2D uPressure; uniform sampler2D uDivergence;
void main() {
  float l = texture(uPressure, vL).x, r = texture(uPressure, vR).x, t = texture(uPressure, vT).x, b = texture(uPressure, vB).x;
  fragColor = vec4((l + r + t + b - texture(uDivergence, vUv).x) * 0.25, 0.0, 0.0, 1.0);
}
`;

export const projectFragment = `${head}
uniform sampler2D uPressure; uniform sampler2D uVelocity;
void main() {
  float l = texture(uPressure, vL).x, r = texture(uPressure, vR).x, t = texture(uPressure, vT).x, b = texture(uPressure, vB).x;
  fragColor = vec4(texture(uVelocity, vUv).xy - vec2(r - l, t - b), 0.0, 1.0);
}
`;

export const advectFragment = `${head}
uniform sampler2D uVelocity; uniform sampler2D uSource; uniform vec2 uTexel; uniform float uDt; uniform float uFade;
void main() {
  vec2 from = vUv - uDt * texture(uVelocity, vUv).xy * uTexel;
  fragColor = texture(uSource, from) / (1.0 + uFade * uDt);
}
`;

export const scaleFragment = `${head}
uniform sampler2D uSource; uniform float uValue;
void main() { fragColor = texture(uSource, vUv) * uValue; }
`;

// Wave field: one texel per slat. r = light, g = length, b = tint, a = lean.
export const fieldFragment = `#version 300 es
precision highp float;
uniform vec2 uSize; uniform vec4 uGrid; uniform vec2 uOrigin; uniform vec2 uSlat;
uniform float uTime; uniform float uScale; uniform float uDirection; uniform float uChop; uniform float uStretch;
uniform float uGlint; uniform float uContrast; uniform float uPerspective; uniform float uFog; uniform float uIntro;
uniform sampler2D tVelocity; uniform sampler2D tInk; uniform vec2 uFluidTexel; uniform float uFluid; uniform float uInk; uniform float uLean;
out vec4 fragColor;
const float TURN[4] = float[4](0.0, -0.95, 0.78, 1.62);
const float LENGTH[4] = float[4](2.6, 1.7, 1.12, 0.76);
const float HEIGHT[4] = float[4](1.0, 0.75, 0.5, 0.3);
const float SHIFT[4] = float[4](0.0, 2.3, 4.1, 1.1);
void main() {
  vec2 cell = floor(gl_FragCoord.xy);
  float row = uGrid.y - 1.0 - cell.y;
  vec2 center = uOrigin + vec2(cell.x, row) * uGrid.zw + uSlat * 0.5;
  float v = clamp(center.y / uSize.y, 0.0, 1.0);
  vec2 flow = vec2(0.0);
  float ink = 0.0;
  if (uFluid > 0.5) {
    vec2 fuv = clamp(vec2(center.x / uSize.x, 1.0 - center.y / uSize.y), 0.0, 1.0);
    flow = texture(tVelocity, fuv).xy * uFluidTexel * uSize;
    ink = texture(tInk, fuv).x;
  }
  float horizon = mix(8.0, 0.5, uPerspective);
  float depth = (1.0 + horizon) / (v + horizon);
  vec2 world = vec2((center.x - uSize.x * 0.5) / uSize.y * depth, (depth - 1.0) * horizon * 2.2);
  world -= flow * 0.00018 * depth;
  world /= max(uScale, 0.05);
  float meander = 0.55 * sin(dot(world, vec2(0.23, 0.41)) * 0.9 + uTime * 0.13) + 0.3 * sin(dot(world, vec2(-0.37, 0.19)) * 1.4 - uTime * 0.09);
  float steep = uChop * 0.45;
  float height = 0.0, total = 0.0;
  for (int i = 0; i < 4; i++) {
    float angle = uDirection + TURN[i];
    vec2 heading = vec2(cos(angle), sin(angle));
    float k = 6.2831853 / LENGTH[i];
    float omega = sqrt(9.81 * k) * 0.35;
    float theta = k * dot(world, heading) - omega * uTime + SHIFT[i] + meander * (0.6 + 0.3 * float(i));
    height += HEIGHT[i] * (cos(theta) + steep * cos(2.0 * theta));
    total += HEIGHT[i] * (1.0 + steep);
  }
  float level = clamp(0.5 + 0.5 * height / (total * 0.85), 0.0, 1.0);
  float crest = smoothstep(0.6, 1.0, level);
  float glint = crest * crest * uGlint;
  float haze = mix(1.0, 1.0 - uFog, pow(1.0 - v, 1.4));
  float light = (pow(level, uContrast) + glint * 0.8) * haze;
  float glow = 1.0 - exp(-max(ink, 0.0) * uInk * 1.6);
  light = 1.0 - (1.0 - clamp(light, 0.0, 1.0)) * (1.0 - glow);
  float front = uIntro * 1.35;
  float reveal = 1.0 - smoothstep(front - 0.35, front, v);
  float sweep = exp(-pow((v - front + 0.22) / 0.07, 2.0)) * (1.0 - uIntro);
  light = (light + sweep * 0.8) * reveal;
  light = max(light, 0.045 * reveal);
  float span = mix(1.0 - uStretch, 1.0, level) + glow * 0.3;
  span = clamp(span, 0.08, 1.0) * mix(0.1, 1.0, reveal);
  float tint = clamp(max(glint * 1.4, glow * 0.9) + sweep, 0.0, 1.0);
  float lean = clamp(flow.x / 1400.0, -1.0, 1.0) * uLean * reveal;
  fragColor = vec4(clamp(light, 0.0, 1.0), span, tint, 0.5 + 0.5 * lean);
}
`;

// Draws each slat as a rounded pill from the field texture.
export const slatFragment = `#version 300 es
precision highp float;
uniform sampler2D tField; uniform vec2 uSize; uniform float uDpr; uniform vec4 uGrid; uniform vec2 uOrigin; uniform vec2 uSlat;
uniform float uRound; uniform float uTilt; uniform vec3 uColor; uniform vec3 uGlintColor; uniform vec4 uBackground;
out vec4 fragColor;
float pill(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
void main() {
  vec2 p = vec2(gl_FragCoord.x, uSize.y * uDpr - gl_FragCoord.y) / uDpr;
  vec2 local = p - uOrigin;
  vec2 cell = floor(local / uGrid.zw);
  vec4 bg = vec4(uBackground.rgb * uBackground.a, uBackground.a);
  vec4 slat = vec4(0.0);
  int reach = uTilt > 0.0 ? 1 : 0;
  for (int dx = -1; dx <= 1; dx++) {
    if (abs(dx) > reach) continue;
    vec2 n = cell + vec2(float(dx), 0.0);
    if (n.x < 0.0 || n.y < 0.0 || n.x >= uGrid.x || n.y >= uGrid.y) continue;
    vec4 f = texelFetch(tField, ivec2(int(n.x), int(uGrid.y - 1.0 - n.y)), 0);
    vec2 o = local - n * uGrid.zw - uSlat * 0.5;
    float a = (f.a - 0.5) * 2.0 * uTilt;
    float c = cos(a), s = sin(a);
    vec2 t = vec2(c * o.x + s * o.y, c * o.y - s * o.x);
    vec2 hs = vec2(uSlat.x * 0.5, uSlat.y * 0.5 * f.g);
    float alpha = clamp(0.5 - pill(t, hs, uRound * min(hs.x, hs.y)) * uDpr, 0.0, 1.0) * f.r;
    if (alpha > slat.a) slat = vec4(mix(uColor, uGlintColor, f.b) * alpha, alpha);
  }
  fragColor = slat + bg * (1.0 - slat.a);
}
`;
