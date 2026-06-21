import * as THREE from "three";

/**
 * On-demand constellation lines. One LineSegments with a dynamic position
 * buffer: empty at rest, filled with a node's incident edges on hover/select.
 * HDR additive so the threads glow (bloom).
 */
export class Links {
  readonly object: THREE.LineSegments;
  private geometry: THREE.BufferGeometry;
  private material: THREE.ShaderMaterial;
  private positions: Float32Array;
  private capacity: number;

  constructor(maxIncidentEdges: number) {
    this.capacity = Math.max(8, maxIncidentEdges);
    this.positions = new Float32Array(this.capacity * 2 * 3);
    this.geometry = new THREE.BufferGeometry();
    const attr = new THREE.BufferAttribute(this.positions, 3);
    attr.setUsage(THREE.DynamicDrawUsage);
    this.geometry.setAttribute("position", attr);
    this.geometry.setDrawRange(0, 0);

    this.material = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(1.6, 1.9, 2.4) } },
      vertexShader: /* glsl */ `
        void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        void main() { gl_FragColor = vec4(uColor, 1.0); }
      `,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: THREE.CustomBlending,
      blendEquation: THREE.AddEquation,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
    });

    this.object = new THREE.LineSegments(this.geometry, this.material);
    this.object.frustumCulled = false;
    this.object.renderOrder = 1;
  }

  /** Light a set of edges, each given as [x1,y1,z1, x2,y2,z2]. */
  setEdges(segments: number[][]): void {
    const count = Math.min(segments.length, this.capacity);
    for (let i = 0; i < count; i++) {
      this.positions.set(segments[i], i * 6);
    }
    (this.geometry.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;
    this.geometry.setDrawRange(0, count * 2);
  }

  clear(): void {
    this.geometry.setDrawRange(0, 0);
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}
