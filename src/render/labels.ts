import * as THREE from "three";
import { CSS2DRenderer, CSS2DObject } from "three/addons/renderers/CSS2DRenderer.js";

function basename(path: string): string {
  const slash = path.lastIndexOf("/");
  const name = slash === -1 ? path : path.slice(slash + 1);
  return name.endsWith(".md") ? name.slice(0, -3) : name;
}

/** Gated CSS2D labels: hub stars (degree >= threshold) plus a hovered label. */
export class Labels {
  readonly renderer: CSS2DRenderer;
  private group = new THREE.Group();
  private hover: CSS2DObject;
  private hoverEl: HTMLDivElement;

  constructor(container: HTMLElement) {
    this.renderer = new CSS2DRenderer();
    this.renderer.domElement.classList.add("galaxy-graph-css2d-layer");
    container.appendChild(this.renderer.domElement);

    this.hoverEl = document.createElement("div");
    this.hoverEl.className = "galaxy-graph-label";
    this.hover = new CSS2DObject(this.hoverEl);
    this.hover.visible = false;
    this.group.add(this.hover);
  }

  /** Add the label group to the scene and create hub labels. */
  attach(scene: THREE.Scene): void {
    scene.add(this.group);
  }

  buildHubs(
    hubs: { id: string; position: THREE.Vector3 }[]
  ): void {
    // remove previous hub labels (keep the hover object)
    for (const child of [...this.group.children]) {
      if (child !== this.hover) {
        this.group.remove(child);
        const el = (child as CSS2DObject).element;
        el.remove();
      }
    }
    for (const hub of hubs) {
      const el = document.createElement("div");
      el.className = "galaxy-graph-label";
      el.textContent = basename(hub.id);
      const obj = new CSS2DObject(el);
      obj.position.copy(hub.position);
      this.group.add(obj);
    }
  }

  setHover(id: string | null, position: THREE.Vector3 | null): void {
    if (!id || !position) {
      this.hover.visible = false;
      return;
    }
    this.hoverEl.textContent = basename(id);
    this.hover.position.copy(position);
    this.hover.visible = true;
  }

  render(scene: THREE.Scene, camera: THREE.Camera): void {
    this.renderer.render(scene, camera);
  }

  resize(w: number, h: number): void {
    this.renderer.setSize(w, h);
  }

  dispose(): void {
    for (const child of [...this.group.children]) {
      const el = (child as CSS2DObject).element;
      if (el) el.remove();
    }
    this.group.clear();
    this.renderer.domElement.remove();
  }
}
