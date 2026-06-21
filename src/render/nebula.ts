import * as THREE from "three";
import { RGB } from "../types";

export interface NebulaCluster {
  center: [number, number, number];
  radius: number;
  color: RGB;
}

function makeNebulaMaterial(color: RGB, intensity: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(color[0], color[1], color[2]) },
      uIntensity: { value: intensity },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor; uniform float uIntensity; varying vec2 vUv;
      void main() {
        float d = length(vUv - 0.5) * 2.0;
        float g = smoothstep(1.0, 0.0, d);
        g = pow(g, 1.8);
        // kept well below the bloom threshold so haze glows softly, never milks
        vec3 col = uColor * g * 0.55 * uIntensity;
        if (g < 0.003) discard;
        gl_FragColor = vec4(col * g, g);
      }
    `,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
  });
}

/** Per-folder-cluster additive haze billboards: dense regions read as nebulae. */
export class Nebula {
  readonly group = new THREE.Group();
  private quads: THREE.Mesh[] = [];
  private mats: THREE.ShaderMaterial[] = [];
  private geos: THREE.BufferGeometry[] = [];

  constructor(clusters: NebulaCluster[], intensity: number) {
    for (const c of clusters) {
      const size = Math.max(40, c.radius * 2.6);
      const geo = new THREE.PlaneGeometry(size, size);
      const mat = makeNebulaMaterial(c.color, intensity);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(c.center[0], c.center[1], c.center[2]);
      mesh.renderOrder = -3; // behind stars, disk, corona
      this.group.add(mesh);
      this.quads.push(mesh);
      this.mats.push(mat);
      this.geos.push(geo);
    }
  }

  setIntensity(i: number): void {
    for (const m of this.mats) m.uniforms.uIntensity.value = i;
  }

  setVisible(v: boolean): void {
    this.group.visible = v;
  }

  /** Billboard each haze quad toward the camera. */
  update(camera: THREE.Camera): void {
    for (const q of this.quads) q.quaternion.copy(camera.quaternion);
  }

  dispose(): void {
    for (const g of this.geos) g.dispose();
    for (const m of this.mats) m.dispose();
  }
}
