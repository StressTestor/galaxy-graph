import { ItemView, WorkspaceLeaf, TFile, debounce } from "obsidian";
import type GalaxyGraphPlugin from "./main";
import { readVaultSnapshot } from "./obsidian/snapshot";
import { buildGraph } from "./graph/adapter";
import { buildColors } from "./graph/color";
import { buildSizes } from "./graph/size";
import { buildAdjacency } from "./graph/adjacency";
import { buildRecency } from "./graph/recency";
import { computeLayout } from "./layout/compute";
import { assembleRenderModel } from "./render/model";
import { GalaxyScene } from "./render/scene";
import { RenderLoop } from "./render/renderLoop";
import { InteractionController } from "./interaction/controller";

export const VIEW_TYPE = "galaxy-graph-view";

let liveContexts = 0;
const MAX_CONTEXTS = 3;

export class GalaxyView extends ItemView {
  private plugin: GalaxyGraphPlugin;
  private scene?: GalaxyScene;
  private loop?: RenderLoop;
  private controller?: InteractionController;
  private resizeObs?: ResizeObserver;
  private overlayEl?: HTMLElement;
  private statusEl?: HTMLElement;
  private hasBuilt = false;
  private hasContext = false;
  private nodeIds: string[] = [];
  private rebuildDebounced: () => void = () => {};

  constructor(leaf: WorkspaceLeaf, plugin: GalaxyGraphPlugin) {
    super(leaf);
    this.plugin = plugin;
  }

  getViewType(): string {
    return VIEW_TYPE;
  }
  getDisplayText(): string {
    return "Galaxy Graph";
  }
  getIcon(): string {
    return "orbit";
  }

  async onOpen(): Promise<void> {
    const root = this.contentEl;
    root.empty();
    root.addClass("galaxy-graph-view-container");

    this.buildOverlay(root);
    this.showLoading(root, "Mapping your galaxy…");

    this.rebuildDebounced = debounce(
      () => this.rebuild(),
      this.plugin.settings.rebuildDebounceMs,
      false
    );

    // first build gates on resolvedLinks being populated (not onLayoutReady alone)
    this.registerEvent(
      this.app.metadataCache.on("resolved", () => {
        if (!this.hasBuilt) this.build();
        else this.rebuildDebounced();
      })
    );
    this.registerEvent(this.app.vault.on("create", () => this.hasBuilt && this.rebuildDebounced()));
    this.registerEvent(this.app.vault.on("delete", () => this.hasBuilt && this.rebuildDebounced()));
    this.registerEvent(this.app.vault.on("rename", () => this.hasBuilt && this.rebuildDebounced()));

    if (Object.keys(this.app.metadataCache.resolvedLinks ?? {}).length > 0) {
      this.build();
    } else {
      // fallback so an unlinked / tiny vault still renders
      this.app.workspace.onLayoutReady(() => {
        window.setTimeout(() => {
          if (!this.hasBuilt) this.build();
        }, 600);
      });
    }
  }

  private build(): void {
    if (this.hasBuilt) return;
    if (liveContexts >= MAX_CONTEXTS) {
      this.showPaused(this.contentEl);
      return;
    }
    this.hasBuilt = true;
    try {
      const s = this.plugin.settings;
      const snapshot = readVaultSnapshot(this.app);
      const graph = buildGraph(snapshot);
      if (graph.nodes.length === 0) {
        this.showMessage(this.contentEl, "This vault has no notes yet.");
        return;
      }
      const colors = buildColors(graph);
      const sizes = buildSizes(graph, s);
      const recency = buildRecency(graph, s.layoutSeed);
      const layout = computeLayout(graph, s);
      const adjacency = buildAdjacency(graph);
      const model = assembleRenderModel(graph, layout, colors, sizes, recency, s.labelDegreeThreshold);
      this.nodeIds = model.nodeOrder.slice();

      this.scene = new GalaxyScene(this.contentEl, s);
      this.hasContext = true;
      liveContexts++;
      this.scene.build(model, s);

      this.controller = new InteractionController(
        this.scene,
        adjacency,
        (id, newTab) => this.openNote(id, newTab),
        () => this.loop?.requestRender()
      );

      this.loop = new RenderLoop(
        (dt, elapsed) => {
          const changed = this.scene!.update(dt);
          this.scene!.setTime(elapsed, Date.now());
          return changed;
        },
        () => this.scene!.render()
      );
      this.loop.setMode(s.living === "focused" ? "living" : "static");

      this.wireInput();
      this.clearLoading();
      this.setStatus(`${graph.nodes.length} notes · ${graph.edges.length} links`);
      this.applyResize();
      this.loop.start();
    } catch (err) {
      console.error("[galaxy-graph] build failed", err);
      this.showMessage(this.contentEl, "Galaxy Graph failed to start (see console).");
    }
  }

  private rebuild(): void {
    if (!this.hasBuilt || !this.scene) return;
    try {
      const s = this.plugin.settings;
      const snapshot = readVaultSnapshot(this.app);
      const graph = buildGraph(snapshot);
      if (graph.nodes.length === 0) return;
      const colors = buildColors(graph);
      const sizes = buildSizes(graph, s);
      const recency = buildRecency(graph, s.layoutSeed);
      const layout = computeLayout(graph, s);
      const adjacency = buildAdjacency(graph);
      const model = assembleRenderModel(graph, layout, colors, sizes, recency, s.labelDegreeThreshold);
      this.nodeIds = model.nodeOrder.slice();

      this.scene.applySettings(s);
      this.scene.build(model, s, false); // keep camera
      this.controller = new InteractionController(
        this.scene,
        adjacency,
        (id, newTab) => this.openNote(id, newTab),
        () => this.loop?.requestRender()
      );
      this.loop?.setMode(s.living === "focused" ? "living" : "static");
      this.setStatus(`${graph.nodes.length} notes · ${graph.edges.length} links`);
      this.loop?.requestRender();
    } catch (err) {
      console.error("[galaxy-graph] rebuild failed", err);
    }
  }

  /** Called by the plugin when settings change. */
  refresh(rebuild: boolean): void {
    if (!this.scene) return;
    this.scene.applySettings(this.plugin.settings);
    const s = this.plugin.settings;
    this.loop?.setMode(s.living === "focused" ? "living" : "static");
    if (rebuild) this.rebuild();
    else this.loop?.requestRender();
  }

  private wireInput(): void {
    if (!this.scene) return;
    const canvas = this.scene.domElement;
    this.registerDomEvent(canvas, "pointerdown", (e) => {
      canvas.focus(); // so WASD fly keys land on the canvas, not the editor
      this.controller?.onPointerDown(e);
    });
    this.registerDomEvent(canvas, "pointermove", (e) => this.controller?.onPointerMove(e));
    this.registerDomEvent(canvas, "pointerup", (e) => this.controller?.onPointerUp(e));
    this.registerDomEvent(canvas, "pointerleave", () => this.controller?.onPointerLeave());

    // WASD/QE/arrows + Shift-boost free flight; Space = up
    this.registerDomEvent(canvas, "keydown", (e: KeyboardEvent) => {
      if (this.scene && this.scene.rig.setKey(e.code, true)) {
        e.preventDefault();
        this.loop?.requestRender();
      }
    });
    this.registerDomEvent(canvas, "keyup", (e: KeyboardEvent) => {
      if (this.scene && this.scene.rig.setKey(e.code, false)) {
        e.preventDefault();
        this.loop?.requestRender();
      }
    });

    // a drag interrupts any in-flight fly-to so orbiting takes over cleanly
    this.scene.rig.controls.addEventListener("start", () => {
      this.scene?.rig.onDragStart();
      this.loop?.requestRender();
    });
    this.scene.rig.controls.addEventListener("change", () => this.loop?.requestRender());

    this.resizeObs = new ResizeObserver(() => this.applyResize());
    this.resizeObs.observe(this.contentEl);

    this.registerDomEvent(window, "blur", () => this.loop?.setFocused(false));
    this.registerDomEvent(window, "focus", () => this.loop?.setFocused(true));
    this.registerDomEvent(document, "visibilitychange", () =>
      this.loop?.setVisible(!document.hidden)
    );
  }

  private applyResize(): void {
    if (!this.scene) return;
    const w = this.contentEl.clientWidth;
    const h = this.contentEl.clientHeight;
    if (w > 0 && h > 0) {
      this.scene.resize(w, h);
      this.loop?.requestRender();
    }
  }

  private openNote(id: string, newTab: boolean): void {
    const file = this.app.vault.getAbstractFileByPath(id);
    if (file instanceof TFile) {
      void this.app.workspace.getLeaf(newTab ? "tab" : false).openFile(file);
    }
  }

  // ---- overlay / status / messages ----

  private buildOverlay(root: HTMLElement): void {
    const overlay = root.createDiv({ cls: "galaxy-graph-overlay" });
    const search = overlay.createEl("input", {
      cls: "galaxy-graph-search",
      attr: { type: "text", placeholder: "Search a note…" },
    }) as HTMLInputElement;
    this.registerDomEvent(search, "keydown", (e: KeyboardEvent) => {
      if (e.key === "Enter" && this.controller) {
        const matched = this.controller.focusByQuery(search.value, this.nodeIds);
        if (!matched) this.setStatus("No match");
      }
    });
    this.overlayEl = overlay;
    this.statusEl = root.createDiv({ cls: "galaxy-graph-status" });
  }

  private setStatus(text: string): void {
    if (this.statusEl) this.statusEl.setText(text);
  }

  private showLoading(root: HTMLElement, text: string): void {
    this.clearLoading();
    root.createDiv({ cls: "galaxy-graph-loading", text });
  }
  private clearLoading(): void {
    this.contentEl.querySelectorAll(".galaxy-graph-loading").forEach((el) => el.remove());
  }
  private showPaused(root: HTMLElement): void {
    this.clearLoading();
    root.createDiv({
      cls: "galaxy-graph-paused",
      text: "Too many 3D views open. Close another Galaxy Graph tab and reopen this one.",
    });
  }
  private showMessage(root: HTMLElement, text: string): void {
    this.clearLoading();
    root.createDiv({ cls: "galaxy-graph-paused", text });
  }

  async onClose(): Promise<void> {
    this.loop?.stop();
    this.resizeObs?.disconnect();
    if (this.scene) {
      this.scene.dispose();
      this.scene = undefined;
      if (this.hasContext) {
        liveContexts = Math.max(0, liveContexts - 1);
        this.hasContext = false;
      }
    }
  }
}
