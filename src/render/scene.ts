import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { GalaxySettings } from "../types";
import { UniformBus } from "./uniformBus";
import { makeStarMaterial } from "./starMaterial";
import { BlackHole } from "./blackHole/blackHole";
import { Nebula } from "./nebula";
import { Links } from "./links";
import { Labels } from "./labels";
import { Picker } from "./picking";
import { CameraRig } from "./camera";
import { RenderModel } from "./model";

function makeBackdrop(): THREE.Points {
  const N = 2500;
  const pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const u = Math.random() * 2 - 1;
    const t = Math.random() * Math.PI * 2;
    const r = Math.sqrt(1 - u * u);
    const R = 9000 + Math.random() * 6000;
    pos[i * 3] = Math.cos(t) * r * R;
    pos[i * 3 + 1] = u * R;
    pos[i * 3 + 2] = Math.sin(t) * r * R;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const m = new THREE.PointsMaterial({
    color: 0x6a6f90,
    size: 1.5,
    sizeAttenuation: false,
    transparent: true,
    opacity: 0.8,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
  });
  const p = new THREE.Points(g, m);
  p.frustumCulled = false;
  p.renderOrder = -10;
  return p;
}

/** Owns the scene graph + composers + GL objects. Not the render loop. */
export class GalaxyScene {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly rig: CameraRig;
  readonly bus = new UniformBus();

  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private labels: Labels;

  private starGeom?: THREE.BufferGeometry;
  private starPoints?: THREE.Points;
  private starMat?: THREE.ShaderMaterial;
  private backdrop?: THREE.Points;
  private blackHole?: BlackHole;
  private nebula?: Nebula;
  private links?: Links;
  private picker?: Picker;
  private model?: RenderModel;

  constructor(container: HTMLElement, settings: GalaxySettings) {
    const w = Math.max(1, container.clientWidth || 800);
    const h = Math.max(1, container.clientHeight || 600);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h);
    this.renderer.setClearColor(0x04050a, 1);
    // AgX filmic tone-mapping: turns flat-white HDR hubs into graded gold/amber/
    // blue-violet cores with spectrally-colored bloom wings. Applied in OutputPass.
    this.renderer.toneMapping = THREE.AgXToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.domElement.classList.add("galaxy-graph-canvas");
    this.renderer.domElement.tabIndex = 0;
    container.appendChild(this.renderer.domElement);

    this.camera = new THREE.PerspectiveCamera(60, w / h, 1, 28000);
    this.camera.position.set(0, 120, 600);
    this.rig = new CameraRig(this.camera, this.renderer.domElement);

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(
      new THREE.Vector2(w, h),
      settings.bloomStrength,
      settings.bloomRadius,
      settings.bloomThreshold
    );
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.composer.setSize(w, h);

    this.labels = new Labels(container);
    this.labels.attach(this.scene);
    this.labels.resize(w, h);

    this.applySettings(settings);
  }

  applySettings(s: GalaxySettings): void {
    this.rig.setFlyParams(s.flySpeed, s.flyDamping);
    this.bus.uTwinkleAmp.value = s.twinkleAmplitude;
    this.bus.uFlareHalfLife.value = s.flareHalfLifeHours * 3600 * 1000;
    this.bus.uFlareStrength.value = s.recencyFlare ? 0.9 : 0;
    this.bloom.strength = s.bloomStrength;
    this.bloom.radius = s.bloomRadius;
    this.bloom.threshold = s.bloomThreshold;
    this.blackHole?.setVisible(s.blackHole);
    this.nebula?.setVisible(s.nebula);
    this.nebula?.setIntensity(s.nebulaIntensity);
    if (this.backdrop) this.backdrop.visible = s.showBackdrop;
  }

  build(model: RenderModel, settings: GalaxySettings, reframe = true): void {
    this.disposeModel();
    this.model = model;

    const geom = new THREE.BufferGeometry();
    geom.setAttribute("position", new THREE.BufferAttribute(model.positions, 3));
    geom.setAttribute("aColor", new THREE.BufferAttribute(model.colors, 3));
    geom.setAttribute("aSize", new THREE.BufferAttribute(model.sizes, 1));
    geom.setAttribute("aBrightness", new THREE.BufferAttribute(model.brightness, 1));
    geom.setAttribute("aPhase", new THREE.BufferAttribute(model.phase, 1));
    geom.setAttribute("aFreq", new THREE.BufferAttribute(model.freq, 1));
    geom.setAttribute("aLastEdit", new THREE.BufferAttribute(model.lastEdit, 1));
    geom.setAttribute("aId", new THREE.BufferAttribute(model.ids, 1));
    geom.computeBoundingSphere();

    const mat = makeStarMaterial(this.bus);
    const points = new THREE.Points(geom, mat);
    points.frustumCulled = false;
    this.scene.add(points);
    this.starGeom = geom;
    this.starMat = mat;
    this.starPoints = points;

    this.backdrop = makeBackdrop();
    this.backdrop.visible = settings.showBackdrop;
    this.scene.add(this.backdrop);

    const bhRadius = Math.max(12, settings.innerCloudRadius * 0.06);
    this.blackHole = new BlackHole(this.bus, bhRadius);
    this.blackHole.setVisible(settings.blackHole);
    this.scene.add(this.blackHole.group);

    this.nebula = new Nebula(model.nebula, settings.nebulaIntensity);
    this.nebula.setVisible(settings.nebula);
    this.scene.add(this.nebula.group);

    this.links = new Links(model.maxIncident);
    this.scene.add(this.links.object);

    this.picker = new Picker(geom, this.bus);

    const hubLabels = model.hubs
      .map((id) => {
        const p = this.worldPos(id);
        return p ? { id, position: p } : null;
      })
      .filter((x): x is { id: string; position: THREE.Vector3 } => x !== null);
    this.labels.buildHubs(hubLabels);

    if (reframe) this.frameToFit(geom.boundingSphere);
  }

  private frameToFit(sphere: THREE.Sphere | null): void {
    if (!sphere) return;
    const r = sphere.radius || 300;
    this.rig.controls.target.copy(sphere.center);
    this.camera.position.set(sphere.center.x, sphere.center.y + r * 0.35, sphere.center.z + r * 2.2);
    this.rig.controls.update();
  }

  worldPos(id: string): THREE.Vector3 | null {
    const i = this.model?.index.get(id);
    if (i === undefined || !this.model) return null;
    return new THREE.Vector3(
      this.model.positions[i * 3],
      this.model.positions[i * 3 + 1],
      this.model.positions[i * 3 + 2]
    );
  }

  pickAt(px: number, py: number): string | null {
    if (!this.picker || !this.model) return null;
    const idx = this.picker.pick(this.renderer, this.camera, px, py);
    if (idx < 0 || idx >= this.model.nodeOrder.length) return null;
    return this.model.nodeOrder[idx];
  }

  highlight(id: string | null, neighborIds: string[]): void {
    if (!this.links || !this.model) return;
    if (!id) {
      this.links.clear();
      this.labels.setHover(null, null);
      return;
    }
    const p0 = this.worldPos(id);
    if (!p0) {
      this.links.clear();
      return;
    }
    const segs: number[][] = [];
    for (const nb of neighborIds) {
      const p = this.worldPos(nb);
      if (p) segs.push([p0.x, p0.y, p0.z, p.x, p.y, p.z]);
    }
    this.links.setEdges(segs);
    this.labels.setHover(id, p0);
  }

  flyTo(id: string): void {
    const p = this.worldPos(id);
    if (p) {
      const r = this.starGeom?.boundingSphere?.radius ?? 300;
      this.rig.flyTo(p, Math.max(60, r * 0.22));
    }
  }

  update(dt: number): boolean {
    const changed = this.rig.update(dt);
    this.blackHole?.update(this.camera);
    this.nebula?.update(this.camera);
    return changed;
  }

  setTime(twinkleSeconds: number, nowMs: number): void {
    this.bus.uTwinkleTime.value = twinkleSeconds;
    this.bus.uNow.value = nowMs;
    this.bus.uBHTime.value = twinkleSeconds;
  }

  render(): void {
    this.composer.render();
    this.labels.render(this.scene, this.camera);
  }

  resize(w: number, h: number): void {
    if (w <= 0 || h <= 0) return;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.composer.setSize(w, h);
    this.bloom.setSize(w, h);
    this.labels.resize(w, h);
  }

  get domElement(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  hasModel(): boolean {
    return !!this.model;
  }

  isCameraMoving(): boolean {
    return this.rig.isMoving();
  }

  private disposeModel(): void {
    if (this.starPoints) {
      this.scene.remove(this.starPoints);
      this.starGeom?.dispose();
      this.starMat?.dispose();
    }
    if (this.backdrop) {
      this.scene.remove(this.backdrop);
      this.backdrop.geometry.dispose();
      (this.backdrop.material as THREE.Material).dispose();
    }
    if (this.blackHole) {
      this.scene.remove(this.blackHole.group);
      this.blackHole.dispose();
    }
    if (this.nebula) {
      this.scene.remove(this.nebula.group);
      this.nebula.dispose();
    }
    if (this.links) {
      this.scene.remove(this.links.object);
      this.links.dispose();
    }
    this.picker?.dispose();
    this.starGeom = undefined;
    this.starPoints = undefined;
    this.starMat = undefined;
    this.backdrop = undefined;
    this.blackHole = undefined;
    this.nebula = undefined;
    this.links = undefined;
    this.picker = undefined;
    this.model = undefined;
  }

  dispose(): void {
    this.disposeModel();
    this.labels.dispose();
    this.rig.dispose();
    this.composer.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}
