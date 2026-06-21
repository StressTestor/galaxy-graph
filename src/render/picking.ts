import * as THREE from "three";
import { UniformBus } from "./uniformBus";

/**
 * GPU color-id picking. Renders a dedicated Points cloud (sharing the star
 * geometry, which carries an `aId` attribute) into a 1x1 scissored region under
 * the cursor and reads back the encoded node index. Size-independent and exact,
 * unlike the THREE.Points raycaster which assumes uniform point size.
 */
export class Picker {
  private scene = new THREE.Scene();
  private points: THREE.Points;
  private material: THREE.ShaderMaterial;
  private target: THREE.WebGLRenderTarget;
  private buffer = new Uint8Array(4);

  constructor(geometry: THREE.BufferGeometry, bus: UniformBus) {
    this.material = new THREE.ShaderMaterial({
      uniforms: { uSizeScale: bus.uSizeScale },
      vertexShader: /* glsl */ `
        uniform float uSizeScale;
        attribute float aId;
        attribute float aSize;
        varying float vId;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          float dist = max(1.0, -mv.z);
          gl_Position = projectionMatrix * mv;
          vId = aId;
          gl_PointSize = clamp(aSize * uSizeScale * (320.0 / dist), 3.0, 64.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vId;
        void main() {
          vec2 uv = gl_PointCoord - 0.5;
          if (length(uv) * 2.0 > 1.0) discard;
          float id = vId + 1.0; // 0 reserved for background
          float r = mod(id, 256.0);
          float g = mod(floor(id / 256.0), 256.0);
          float b = floor(id / 65536.0);
          gl_FragColor = vec4(r / 255.0, g / 255.0, b / 255.0, 1.0);
        }
      `,
      transparent: false,
      depthTest: true,
      depthWrite: true,
      blending: THREE.NoBlending,
    });
    this.points = new THREE.Points(geometry, this.material);
    this.points.frustumCulled = false;
    this.scene.add(this.points);
    this.target = new THREE.WebGLRenderTarget(1, 1, {
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
    });
  }

  /** Returns the node index under (px,py) in canvas pixels, or -1 for none. */
  pick(renderer: THREE.WebGLRenderer, camera: THREE.Camera, px: number, py: number): number {
    const size = new THREE.Vector2();
    renderer.getSize(size);
    const dpr = renderer.getPixelRatio();
    const w = Math.max(1, Math.floor(size.x * dpr));
    const h = Math.max(1, Math.floor(size.y * dpr));

    // Render full pick scene but only into a 1x1 scissor under the cursor.
    this.target.setSize(w, h);
    const x = Math.floor(px * dpr);
    const y = Math.floor(h - py * dpr); // flip Y

    const prevTarget = renderer.getRenderTarget();
    const prevScissorTest = renderer.getScissorTest();
    renderer.setRenderTarget(this.target);
    renderer.setScissorTest(true);
    renderer.setScissor(x, y, 1, 1);
    renderer.setViewport(0, 0, w, h);
    renderer.setClearColor(0x000000, 1);
    renderer.clear(true, true, false);
    renderer.render(this.scene, camera);
    renderer.readRenderTargetPixels(this.target, x, y, 1, 1, this.buffer);

    renderer.setScissorTest(prevScissorTest);
    renderer.setRenderTarget(prevTarget);
    renderer.setViewport(0, 0, size.x, size.y);

    const id = this.buffer[0] + this.buffer[1] * 256 + this.buffer[2] * 65536 - 1;
    return id;
  }

  dispose(): void {
    this.material.dispose();
    this.target.dispose();
  }
}
