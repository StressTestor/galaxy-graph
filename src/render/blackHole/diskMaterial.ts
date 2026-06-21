import * as THREE from "three";
import { UniformBus } from "../uniformBus";

const VERT = /* glsl */ `
varying vec2 vPos;
void main() {
  vPos = position.xy;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const FRAG = /* glsl */ `
uniform float uTime;
uniform float uInner;
uniform float uOuter;
uniform float uIntensity;
uniform vec3 uColor;
varying vec2 vPos;

void main() {
  float r = length(vPos);
  float ang = atan(vPos.y, vPos.x);
  float t = clamp((r - uInner) / max(0.001, uOuter - uInner), 0.0, 1.0);

  // bright hot inner rim (HDR -> blooms) fading outward
  float inner = smoothstep(0.18, 0.0, t);
  float body = smoothstep(0.0, 0.06, t) * (1.0 - smoothstep(0.45, 1.0, t));

  // swirling bands + turbulence
  float swirl = 0.5 + 0.5 * sin(ang * 3.0 - uTime * 1.4 + r * 0.06);
  float fine = 0.5 + 0.5 * sin(ang * 9.0 + uTime * 0.7 - r * 0.12);

  // doppler asymmetry: the approaching side is brighter
  float doppler = 0.55 + 0.45 * cos(ang - 0.6);

  float bright = (body * 1.3 + inner * 2.6) * (0.55 + 0.7 * swirl) * (0.7 + 0.3 * fine) * doppler;
  vec3 col = uColor * bright * uIntensity;
  float a = (body + inner * 0.8) * uIntensity;
  if (a < 0.002) discard;
  gl_FragColor = vec4(col * a, a);
}
`;

export function makeDiskMaterial(bus: UniformBus, inner: number, outer: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: bus.uBHTime,
      uInner: { value: inner },
      uOuter: { value: outer },
      uIntensity: { value: 1 },
      uColor: { value: new THREE.Color(1.0, 0.7, 0.35) },
    },
    vertexShader: VERT,
    fragmentShader: FRAG,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: THREE.DoubleSide,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
  });
}
