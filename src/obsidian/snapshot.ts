import { App, TFile, getAllTags } from "obsidian";
import { VaultSnapshot, VaultFileInfo } from "../types";

/** Read a mockable VaultSnapshot from the live Obsidian App. */
export function readVaultSnapshot(app: App): VaultSnapshot {
  const files: VaultFileInfo[] = app.vault.getMarkdownFiles().map((f: TFile) => {
    const cache = app.metadataCache.getFileCache(f);
    const tags = (cache ? getAllTags(cache) : null) ?? [];
    return {
      path: f.path,
      ctimeMs: f.stat.ctime,
      mtimeMs: f.stat.mtime,
      tags,
    };
  });
  const resolvedLinks = (app.metadataCache.resolvedLinks ?? {}) as Record<
    string,
    Record<string, number>
  >;
  return { files, resolvedLinks };
}
