import { Plugin } from "obsidian";
import { GalaxyView, VIEW_TYPE } from "./view";
import { GalaxySettings, DEFAULT_SETTINGS } from "./types";
import { GalaxySettingTab } from "./settings";

export default class GalaxyGraphPlugin extends Plugin {
  settings: GalaxySettings = { ...DEFAULT_SETTINGS };

  async onload(): Promise<void> {
    await this.loadSettings();

    this.registerView(VIEW_TYPE, (leaf) => new GalaxyView(leaf, this));

    this.addRibbonIcon("orbit", "Open Galaxy Graph", () => {
      void this.activateView();
    });

    this.addCommand({
      id: "open-galaxy-graph",
      name: "Open Galaxy Graph",
      callback: () => {
        void this.activateView();
      },
    });

    this.addSettingTab(new GalaxySettingTab(this.app, this));
  }

  async activateView(): Promise<void> {
    const { workspace } = this.app;
    const existing = workspace.getLeavesOfType(VIEW_TYPE);
    let leaf = existing[0];
    if (!leaf) {
      leaf = workspace.getLeaf(true);
      await leaf.setViewState({ type: VIEW_TYPE, active: true });
    }
    void workspace.revealLeaf(leaf);
  }

  refreshViews(rebuild = false): void {
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE)) {
      const view = leaf.view;
      if (view instanceof GalaxyView) view.refresh(rebuild);
    }
  }

  async loadSettings(): Promise<void> {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
  }
}
