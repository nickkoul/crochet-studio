import { randomUUID } from "node:crypto";
import { readFile, readdir, rename, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { load, store } from "./revisions.js";
import { draftPattern } from "./draft.js";

const selection = join(store, ".selection.json");

export async function selectedRevision() {
  try {
    const { revision, focus } = JSON.parse(await readFile(selection, "utf8"));
    const record = await load(revision);
    return { ...record, focus };
  } catch (error) {
    if (error.code === "ENOENT" || error instanceof SyntaxError) return null;
    throw error;
  }
}

export async function selectRevision(revision, focus) {
  const record = await load(revision);
  if (focus && !record.design?.placements.some((p) => p.name === focus)) throw Error("Unknown placement");
  const temp = join(store, ".selection-" + randomUUID());
  try {
    await writeFile(temp, JSON.stringify({ revision, focus }));
    await rename(temp, selection);
  } finally {
    await rm(temp, { force: true });
  }
}

// Assembly saves append each placement's stitches, then its surface marks.
// Recover boundaries from the stitch counts, including for pre-workspace saves.
export async function placementRanges(record) {
  if (!record.design) return [];
  const counts = new Map();
  for (const { key, source } of record.design.pieces) {
    if (typeof source === "string") {
      const piece = await load(source).catch(() => null);
      if (!piece) return [];
      counts.set(key, piece.points.length);
    } else {
      const pattern = source.rough ? draftPattern(key, source.rough) : source;
      counts.set(
        key,
        pattern.rounds.reduce((n, r) => n + r.stitches, 0),
      );
    }
  }
  let offset = 0;
  const ranges = record.design.placements.map(({ piece, name }) => {
    const start = offset;
    offset += counts.get(piece);
    while (record.points[offset]?.detail) offset++;
    return { name, start, end: offset };
  });
  return offset === record.points.length ? ranges : [];
}

// Index immutable revisions once. Previous versions have no project ID, so
// group their independent roots by title and piece, then follow parent links.
export function createLibrary() {
  const cache = new Map();
  return async function list() {
    const ids = new Set((await readdir(store)).filter((id) => /^[a-f0-9-]{36}$/.test(id)));
    for (const key of cache.keys()) if (!ids.has(key)) cache.delete(key);
    for (const id of ids) {
      if (cache.has(id)) continue;
      try {
        const file = await stat(join(store, id, "revision.json"));
        const r = await load(id);
        const title = r.design?.title || r.pattern.title;
        const kind = r.design ? "Assembly" : "Piece";
        cache.set(id, {
          id,
          title,
          kind,
          parent: r.parent,
          draft: !!r.design?.draft,
          date: r.createdAt || file.mtime.toISOString(),
          key: r.project || JSON.stringify([kind, title, r.design ? "" : r.pattern.piece]),
          piece: r.design ? "" : r.pattern.piece,
        });
      } catch (error) {
        console.error("Unable to index revision", id, error.message);
      }
    }
    return [...cache.values()]
      .map((entry) => {
        let root = entry;
        const seen = new Set();
        while (cache.has(root.parent) && !seen.has(root.id)) {
          seen.add(root.id);
          root = cache.get(root.parent);
        }
        return { ...entry, project: root.key };
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  };
}
