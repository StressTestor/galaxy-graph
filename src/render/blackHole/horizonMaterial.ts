import * as THREE from "three";

const VERT = /* glsl */ `
varying vec3 vN;
varying vec3 vView;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal);
  vView = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}
`;

const FRAG = /* glsl */ `
uniform vec3 uRim;
varying vec3 vN;
varying vec3 vView;
void main() {
  // event horizon: near-black core, faint fresnel rim. Kept luma < 1 so it
  // never blooms; opaque + depthWrite so stars depth-fail behind it.
  float fres = pow(1.0 - max(0.0, dot(vN, vView)), 3.0);
  vec3 col = mix(vec3(0.0), uRim, fres * 0.7);
  gl_FragColor = vec4(col, 1.0);
}
`;

/** Dark event-horizon sphere material: opaque, depth-writing, never bloomed. */
export function makeHorizonMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uRim: { value: new THREE.Color(0.18, 0.26, 0.5) } },
    vertexShader: VERT,
    fragmentShader: FRAG,
    transparent: false,
    depthWrite: true,
    depthTest: true,
    blending: THREE.NormalBlending,
  });
}
