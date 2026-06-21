import * as THREE from "three";
import { UniformBus } from "../uniformBus";
import { makeHorizonMaterial } from "./horizonMaterial";
import { makeDiskMaterial } from "./diskMaterial";

function makeCoronaMaterial(bus: UniformBus): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uIntensity: { value: 1 }, uColor: { value: new THREE.Color(1.0, 0.75, 0.45) } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: /* glsl */ `
      uniform float uIntensity; uniform vec3 uColor; varying vec2 vUv;
      void main() {
        float d = length(vUv - 0.5) * 2.0;
        float g = smoothstep(1.0, 0.0, d);
        g = pow(g, 2.4);
        vec3 col = uColor * g * 1.8 * uIntensity;
        if (g < 0.002) discard;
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

/** Stylized black hole: dark horizon (occluder) + accretion disk + corona halo. */
export class BlackHole {
  readonly group = new THREE.Group();
  private disk: THREE.Mesh;
  private corona: THREE.Mesh;
  private mats: THREE.ShaderMaterial[] = [];
  private geos: THREE.BufferGeometry[] = [];

  constructor(bus: UniformBus, radius: number) {
    const hGeo = new THREE.SphereGeometry(radius, 48, 48);
    const hMat = makeHorizonMaterial();
    const horizon = new THREE.Mesh(hGeo, hMat);
    horizon.renderOrder = 0;
    this.group.add(horizon);

    const inner = radius * 1.25;
    const outer = radius * 4.2;
    const dGeo = new THREE.RingGeometry(inner, outer, 160, 6);
    const dMat = makeDiskMaterial(bus, inner, outer);
    this.disk = new THREE.Mesh(dGeo, dMat);
    this.disk.rotation.x = -1.15; // tilt so we see the disk at an angle
    this.disk.renderOrder = -1; // below the star Points
    this.group.add(this.disk);

    const cGeo = new THREE.PlaneGeometry(radius * 7, radius * 7);
    const cMat = makeCoronaMaterial(bus);
    this.corona = new THREE.Mesh(cGeo, cMat);
    this.corona.renderOrder = -2;
    this.group.add(this.corona);

    this.mats.push(hMat, dMat, cMat);
    this.geos.push(hGeo, dGeo, cGeo);
  }

  setCenter(x: number, y: number, z: number): void {
    this.group.position.set(x, y, z);
  }

  setIntensity(i: number): void {
    (this.disk.material as THREE.ShaderMaterial).uniforms.uIntensity.value = i;
    (this.corona.material as THREE.ShaderMaterial).uniforms.uIntensity.value = i;
  }

  setVisible(v: boolean): void {
    this.group.visible = v;
  }

  /** Billboard the corona toward the camera. */
  update(camera: THREE.Camera): void {
    this.corona.quaternion.copy(camera.quaternion);
  }

  dispose(): void {
    for (const g of this.geos) g.dispose();
    for (const m of this.mats) m.dispose();
  }
}
