import { GalaxyScene } from "../render/scene";
import { Adjacency } from "../graph/adjacency";

interface PointerStart {
  x: number;
  y: number;
  time: number;
}

/**
 * Glue between DOM input and the scene: hover lights neighbours, click-vs-drag
 * discrimination, single-click selects + flies, double/cmd-click opens the note,
 * search highlights + flies. Holds no obsidian refs (opening is a callback).
 */
export class InteractionController {
  private hovered: string | null = null;
  private selected: string | null = null;
  private down: PointerStart | null = null;
  private lastHoverPick = 0;

  constructor(
    private scene: GalaxyScene,
    private adjacency: Adjacency,
    private openNote: (id: string, newTab: boolean) => void,
    private requestRender: () => void
  ) {}

  private rectXY(e: PointerEvent | MouseEvent): { x: number; y: number } {
    const rect = this.scene.domElement.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  onPointerDown(e: PointerEvent): void {
    const { x, y } = this.rectXY(e);
    this.down = { x, y, time: performance.now() };
  }

  onPointerMove(e: PointerEvent): void {
    // throttle hover picks; skip while dragging (orbit) or flying (the per-move
    // GPU ReadPixels would hitch motion).
    if (this.down || this.scene.isCameraMoving()) return;
    const now = performance.now();
    if (now - this.lastHoverPick < 40) return;
    this.lastHoverPick = now;
    const { x, y } = this.rectXY(e);
    const id = this.scene.pickAt(x, y);
    if (id !== this.hovered) {
      this.hovered = id;
      this.applyHighlight(id ?? this.selected);
      this.requestRender();
    }
  }

  onPointerUp(e: PointerEvent): void {
    const start = this.down;
    this.down = null;
    if (!start) return;
    const { x, y } = this.rectXY(e);
    const moved = Math.hypot(x - start.x, y - start.y);
    const dt = performance.now() - start.time;
    if (moved >= 4 || dt >= 350) return; // it was a drag/orbit, not a click

    const id = this.scene.pickAt(x, y);
    if (!id) return;
    const openIntent = e.detail >= 2 || e.metaKey || e.ctrlKey;
    if (openIntent) {
      this.openNote(id, e.metaKey || e.ctrlKey);
      return;
    }
    this.selected = id;
    this.scene.flyTo(id);
    this.applyHighlight(id);
    this.requestRender();
  }

  onPointerLeave(): void {
    this.down = null;
    this.hovered = null;
    this.applyHighlight(this.selected);
    this.requestRender();
  }

  /** Search: highlight + fly to the first matching note. Returns the matched id. */
  focusByQuery(query: string, candidates: string[]): string | null {
    const q = query.trim().toLowerCase();
    if (!q) return null;
    const base = (p: string) => {
      const s = p.lastIndexOf("/");
      const n = s === -1 ? p : p.slice(s + 1);
      return (n.endsWith(".md") ? n.slice(0, -3) : n).toLowerCase();
    };
    let match = candidates.find((id) => base(id) === q);
    if (!match) match = candidates.find((id) => base(id).includes(q));
    if (!match) return null;
    this.selected = match;
    this.scene.flyTo(match);
    this.applyHighlight(match);
    this.requestRender();
    return match;
  }

  private applyHighlight(id: string | null): void {
    if (!id) {
      this.scene.highlight(null, []);
      return;
    }
    const neighbors = this.adjacency.neighbors.get(id) ?? [];
    this.scene.highlight(id, neighbors);
  }
}
