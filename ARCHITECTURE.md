# architecture

obsidian plugin that renders the vault link-graph as a fly-through 3D galaxy. no backend, no network, read-only on the vault.

## stack

| layer | tech |
|-------|------|
| language | TypeScript (strict) |
| host | Obsidian plugin API (ItemView, registerView, metadataCache) |
| render | three.js 0.184 (WebGL2), EffectComposer + UnrealBloom + AgX tonemap |
| layout | d3-force-3d (main-thread settle-then-freeze) |
| bundler | esbuild (`esbuild.config.mjs`) |

## directory tree

```
src/
  main.ts            plugin entry: registers the view, command, settings
  view.ts            ItemView: builds the graph, owns the render loop + input
  settings.ts        settings tab
  types.ts           GalaxySettings + defaults
  graph/             vault snapshot -> nodes/edges -> colors/sizes/recency/adjacency
  layout/            d3-force-3d 3D layout
  render/
    scene.ts         GalaxyScene: camera, composer, stars, links, nebula, black hole
    model.ts         assembles the GPU buffers (positions/colors/sizes/...)
    starMaterial.ts  additive star ShaderMaterial (size = links, twinkle, recency flare)
    blackHole/       stylized event-horizon core
    nebula.ts        per-cluster haze
    links.ts         on-demand constellation lines
    labels.ts        CSS2D hub labels
    camera.ts        free-flight rig (WASD + arrow-look, momentum)
    picking.ts       GPU color-id star picking
    renderLoop.ts    static vs living (idle-zero) render modes
    uniformBus.ts    shared shader uniforms
  interaction/       pointer + fly-to controller
  obsidian/          vault snapshot adapter
```

## key patterns

- **first build gates on `resolved`** - waits for `metadataCache.resolvedLinks` to populate, not just `onLayoutReady`.
- **settle-then-freeze layout** - d3-force runs to a stable state on the main thread, then positions are frozen into a static buffer (no per-frame simulation).
- **idle-zero render loop** - `static` mode renders only on change (input, hover); avoids a constant GPU draw when nothing moves.
- **GPU picking** - stars are re-rendered to an offscreen target with id-encoded colors for click hit-testing.
- **WebGL context cap** - at most a few live contexts; extra views show a paused message.

## build

```bash
npm install
npm run build      # typecheck + esbuild -> main.js
npm run dev        # watch
```

output: `main.js` (bundled). ship `manifest.json` + `main.js` + `styles.css`.

## settings

`GalaxySettings` in `src/types.ts` (folder colors, nebula, black hole, bloom, fly speed, recency flare, layout seed, label threshold, ...). persisted via `loadData`/`saveData` (`data.json`).

last updated: 2026-06-20
