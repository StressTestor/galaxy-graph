import * as THREE from "three";
import { UniformBus } from "./uniformBus";

const VERT = /* glsl */ `
uniform float uTwinkleTime;
uniform float uNow;
uniform float uTwinkleAmp;
uniform float uFlareHalfLife;
uniform float uFlareStrength;
uniform float uFlareWhiten;
uniform float uSizeScale;

attribute vec3 aColor;
attribute float aSize;
attribute float aBrightness;
attribute float aPhase;
attribute float aFreq;
attribute float aLastEdit;

varying vec3 vColor;
varying float vAlpha;

void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  float dist = max(1.0, -mv.z);
  gl_Position = projectionMatrix * mv;

  // subtle twinkle (kept small so dim stars never cross the bloom threshold)
  float tw = 1.0 + uTwinkleAmp * sin(uTwinkleTime * aFreq * 6.2831853 + aPhase);

  // recency flare: hot + bright at edit time, decays each half-life
  float ageMs = max(0.0, uNow - aLastEdit);
  float flare = exp2(-ageMs / max(1.0, uFlareHalfLife));
  float bright = aBrightness * tw * (1.0 + uFlareStrength * flare);
  vec3 col = mix(aColor, vec3(1.0), clamp(uFlareWhiten * flare, 0.0, 1.0));
  vColor = col * bright;

  // additive depth recede: far stars contribute less light
  vAlpha = clamp(1.0 - dist / 2200.0, 0.04, 1.0);

  float px = aSize * uSizeScale * (320.0 / dist);
  gl_PointSize = clamp(px, 1.0, 64.0);
}
`;

const FRAG = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;

void main() {
  vec2 uv = gl_PointCoord - 0.5;
  float r = length(uv) * 2.0;
  float halo = smoothstep(1.0, 0.0, r);
  float core = smoothstep(0.55, 0.0, r);
  float a = (halo * 0.45 + core * 0.95) * vAlpha;
  if (a < 0.003) discard;
  // pure additive (CustomBlending One/One): only rgb matters
  gl_FragColor = vec4(vColor * a, a);
}
`;

export function makeStarMaterial(bus: UniformBus): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTwinkleTime: bus.uTwinkleTime,
      uNow: bus.uNow,
      uTwinkleAmp: bus.uTwinkleAmp,
      uFlareHalfLife: bus.uFlareHalfLife,
      uFlareStrength: bus.uFlareStrength,
      uFlareWhiten: bus.uFlareWhiten,
      uSizeScale: bus.uSizeScale,
    },
    vertexShader: VERT,
    fragmentShader: FRAG,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
  });
}
