import { App, PluginSettingTab, Setting } from "obsidian";
import type GalaxyGraphPlugin from "./main";

export class GalaxySettingTab extends PluginSettingTab {
  constructor(
    app: App,
    private plugin: GalaxyGraphPlugin
  ) {
    super(app, plugin);
  }

  private save(rebuild: boolean): void {
    void this.plugin.saveSettings();
    this.plugin.refreshViews(rebuild);
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();
    const s = this.plugin.settings;

    containerEl.createEl("h3", { text: "Appearance" });

    new Setting(containerEl)
      .setName("Living galaxy")
      .setDesc(
        "Off keeps idle CPU at ~zero. Focused runs a continuous ~30fps render while the galaxy tab is focused (twinkle + recency flare) — not idle-zero; affects battery on long sessions."
      )
      .addDropdown((d) =>
        d
          .addOptions({ off: "Off", focused: "Focused tab only" })
          .setValue(s.living)
          .onChange((v) => {
            s.living = v as "off" | "focused";
            this.save(false);
          })
      );

    new Setting(containerEl)
      .setName("Twinkle amount")
      .addSlider((sl) =>
        sl
          .setLimits(0, 0.2, 0.01)
          .setValue(s.twinkleAmplitude)
          .setDynamicTooltip()
          .onChange((v) => {
            s.twinkleAmplitude = v;
            this.save(true);
          })
      );

    new Setting(containerEl).setName("Recency flare").addToggle((t) =>
      t.setValue(s.recencyFlare).onChange((v) => {
        s.recencyFlare = v;
        this.save(false);
      })
    );

    new Setting(containerEl).setName("Flare half-life (hours)").addSlider((sl) =>
      sl
        .setLimits(1, 168, 1)
        .setValue(s.flareHalfLifeHours)
        .setDynamicTooltip()
        .onChange((v) => {
          s.flareHalfLifeHours = v;
          this.save(false);
        })
    );

    new Setting(containerEl).setName("Black hole core").addToggle((t) =>
      t.setValue(s.blackHole).onChange((v) => {
        s.blackHole = v;
        this.save(false);
      })
    );

    new Setting(containerEl).setName("Nebula haze").addToggle((t) =>
      t.setValue(s.nebula).onChange((v) => {
        s.nebula = v;
        this.save(false);
      })
    );

    new Setting(containerEl).setName("Nebula intensity").addSlider((sl) =>
      sl
        .setLimits(0, 1.5, 0.05)
        .setValue(s.nebulaIntensity)
        .setDynamicTooltip()
        .onChange((v) => {
          s.nebulaIntensity = v;
          this.save(false);
        })
    );

    new Setting(containerEl).setName("Far-star backdrop").addToggle((t) =>
      t.setValue(s.showBackdrop).onChange((v) => {
        s.showBackdrop = v;
        this.save(false);
      })
    );

    containerEl.createEl("h3", { text: "Camera" });
    new Setting(containerEl)
      .setName("Fly speed")
      .setDesc("W/A/S/D to fly, Q/E or Space to rise/descend, Shift to boost, arrow keys to look around. Speed scales with zoom.")
      .addSlider((sl) =>
        sl
          .setLimits(0.4, 4, 0.1)
          .setValue(s.flySpeed)
          .setDynamicTooltip()
          .onChange((v) => {
            s.flySpeed = v;
            this.save(false);
          })
      );
    new Setting(containerEl)
      .setName("Fly momentum")
      .setDesc("Lower = longer glide/coast after you let go; higher = snappier stop.")
      .addSlider((sl) =>
        sl
          .setLimits(2, 8, 0.1)
          .setValue(s.flyDamping)
          .setDynamicTooltip()
          .onChange((v) => {
            s.flyDamping = v;
            this.save(false);
          })
      );

    containerEl.createEl("h3", { text: "Bloom" });
    new Setting(containerEl).setName("Bloom strength").addSlider((sl) =>
      sl
        .setLimits(0, 3, 0.05)
        .setValue(s.bloomStrength)
        .setDynamicTooltip()
        .onChange((v) => {
          s.bloomStrength = v;
          this.save(false);
        })
    );
    new Setting(containerEl).setName("Bloom threshold").addSlider((sl) =>
      sl
        .setLimits(0, 2, 0.05)
        .setValue(s.bloomThreshold)
        .setDynamicTooltip()
        .onChange((v) => {
          s.bloomThreshold = v;
          this.save(false);
        })
    );

    containerEl.createEl("h3", { text: "Layout (rebuilds the galaxy)" });
    new Setting(containerEl).setName("Link distance").addSlider((sl) =>
      sl
        .setLimits(10, 120, 1)
        .setValue(s.linkDistance)
        .setDynamicTooltip()
        .onChange((v) => {
          s.linkDistance = v;
          this.save(true);
        })
    );
    new Setting(containerEl).setName("Folder clustering").addSlider((sl) =>
      sl
        .setLimits(0, 1, 0.02)
        .setValue(s.clusterStrength)
        .setDynamicTooltip()
        .onChange((v) => {
          s.clusterStrength = v;
          this.save(true);
        })
    );
    new Setting(containerEl).setName("Label hub threshold (degree)").addSlider((sl) =>
      sl
        .setLimits(1, 30, 1)
        .setValue(s.labelDegreeThreshold)
        .setDynamicTooltip()
        .onChange((v) => {
          s.labelDegreeThreshold = v;
          this.save(true);
        })
    );
  }
}
