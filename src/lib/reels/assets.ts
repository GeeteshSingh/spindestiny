import { createHash } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import { ASSET_MANIFEST, type AssetEntry } from "@/config/asset-manifest";

/**
 * Checks the reel's media assets against the production checklist (Phase 15):
 * - every file under `remotion/public/` is listed, approved and unchanged (SHA-256);
 * - every Google Font the composition imports is listed and approved;
 * - every listed file exists and has a licence.
 */

export type AssetCheck = { ok: boolean; problems: string[]; checked: number };

async function files(dir: string): Promise<string[]> {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return [];
  }
  const out: string[] = [];
  for (const e of entries) {
    const full = join(dir, e.name);
    if (e.isDirectory()) out.push(...(await files(full)));
    else out.push(full);
  }
  return out;
}

export async function checkAssets(
  root: string,
  manifest: AssetEntry[] = ASSET_MANIFEST
): Promise<AssetCheck> {
  const problems: string[] = [];
  const byId = new Map(manifest.map((e) => [e.id, e]));
  const toId = (full: string) => relative(root, full).split(sep).join("/");

  const onDisk = await files(join(root, "remotion", "public"));
  for (const full of onDisk) {
    const id = toId(full);
    const entry = byId.get(id);
    if (!entry) {
      problems.push(`${id}: not in the asset checklist`);
      continue;
    }
    if (!entry.approved) problems.push(`${id}: not approved`);
    if (!entry.licence.trim()) problems.push(`${id}: no licence recorded`);
    const hash = createHash("sha256")
      .update(await readFile(full))
      .digest("hex");
    if (!entry.sha256) problems.push(`${id}: no hash recorded`);
    else if (entry.sha256 !== hash) problems.push(`${id}: changed since it was approved`);
  }
  const present = new Set(onDisk.map(toId));
  for (const entry of manifest)
    if (!entry.id.startsWith("font:") && !present.has(entry.id))
      problems.push(`${entry.id}: listed but missing`);

  // Fonts the composition loads.
  const sources = (await files(join(root, "remotion"))).filter((f) => /\.(t|j)sx?$/.test(f));
  const fonts = new Set<string>();
  for (const file of sources)
    for (const m of (await readFile(file, "utf8")).matchAll(/@remotion\/google-fonts\/(\w+)/g))
      fonts.add(m[1]!);
  for (const font of fonts) {
    const entry = byId.get(`font:${font}`);
    if (!entry) problems.push(`font ${font}: not in the asset checklist`);
    else if (!entry.approved) problems.push(`font ${font}: not approved`);
  }

  return { ok: problems.length === 0, problems, checked: onDisk.length + fonts.size };
}
