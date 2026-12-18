import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const directory = await mkdtemp(join(tmpdir(), "crochet-test-"));
process.env.CROCHET_STUDIO_LIBRARY = directory;
const { save } = await import("./revisions.js");
const { createLibrary, selectRevision, selectedRevision, placementRanges } = await import("./library.js");
const piece = { pattern: { title: "Berry", piece: "Body" }, points: [{}, {}] };
test.after(() => rm(directory, { force: true, recursive: true }));

test("render progress ends on save and a failed render does not keep spinning", async () => {
  const { activeJobs, withActivity } = await import("./activity.js");
  await withActivity("Berry", async (publish) => {
    await publish("Rendering leaves");
    assert.deepEqual(await activeJobs(), [{ title: "Berry", step: "Rendering leaves", failed: false }]);
  });
  assert.deepEqual(await activeJobs(), []);
  await assert.rejects(
    withActivity("Leaf", async () => {
      throw Error("bad counts");
    }),
    /bad counts/,
  );
  const [failed] = await activeJobs();
  assert.equal(failed.failed, true);
  assert.equal(failed.title, "Leaf");
});

test("project chat links stay separate and can be removed without editing saved designs", async () => {
  const { linkChat, projectChat } = await import("./library.js");
  const thread = "12345678-1234-4123-8123-123456789012";
  await linkChat("Berry", thread);
  assert.equal(await projectChat("Berry"), thread);
  assert.equal(await projectChat("Fruit"), null);
  await assert.rejects(linkChat("Berry", "codex://threads/new"), /Invalid local chat/);
  await linkChat("Berry", "");
  assert.equal(await projectChat("Berry"), null);
});

test("desktop MCP receives fixed-length coordinate arrays with a single item schema", async () => {
  const client = new Client({ name: "schema-check", version: "1" });
  try {
    await client.connect(
      new StdioClientTransport({
        command: process.execPath,
        args: ["server.js"],
        env: { ...process.env },
      }),
    );
    const { tools } = await client.listTools();
    const assembly = tools.find((t) => t.name === "preview_assembly");
    const placement = assembly.inputSchema.properties.design.properties.placements.items.properties;
    const mark = placement.marks.items.properties;
    for (const [schema, length] of [
      [placement.center, 3],
      [placement.rotation, 3],
      [mark.center, 2],
      [mark.size, 2],
    ]) {
      assert.equal(schema.items.type, "number");
      assert.equal(schema.minItems, length);
      assert.equal(schema.maxItems, length);
    }
  } finally {
    await client.close();
  }
});

test("layered embroidery stays on the fabric when viewed from the side", async (t) => {
  const { assemble } = await import("./assembly.js");
  const base = await save({
    yarn: {}, lines: [], warnings: [],
    pattern: {piece: "Body", materials: "Felt", yarns: []},
    points: [-1, 0, 1].map(x => ({ x, y: x, z: 0, color: "#ffffff" })),
  });
  const marks = Array.from({ length: 8 }, (_, i) => ({
    shape: "oval", color: "#00000" + i, center: [0, 0], size: [.18, .18], instruction: "Embroider",
  }));
  t.after(() => rm(join(directory, base.revision), {recursive: true}));
  const { points, revision } = await assemble({
    title: "Layers", draft: true,
    pieces: [{ key: "Body", source: base.revision }],
    placements: [{ name: "Body", piece: "Body", center: [0, 0, 0], marks }],
  });
  t.after(() => rm(join(directory, revision), {recursive: true}));
  let depth = 0;
  for (const mark of marks) {
    const center = points.find(p => p.color === mark.color && p.x === 0 && p.y === 0);
    assert.ok(center.z > depth);
    assert.ok(center.z - center.size <= .72, "detail must overlap the stitch radius");
    depth = center.z;
  }
});

test("independent namesakes, renamed branches and persistent selections", async () => {
  const list = createLibrary();
  const first = await save(piece);
  const second = await save(piece);
  const branch = await save({
    ...piece,
    parent: first.revision,
    pattern: { ...piece.pattern, title: "Fruit" },
  });
  assert.notEqual(first.project, second.project);
  assert.equal(branch.project, first.project);
  assert.equal((await list()).filter((r) => r.project === first.project).length, 2);
  await selectRevision(first.revision);
  assert.equal((await selectedRevision()).revision, first.revision);
  await assert.rejects(selectRevision("../../outside"), /Invalid revision/);
  await rm(join(directory, first.revision), { recursive: true });
  assert.equal(await selectedRevision(), null);
  assert.equal((await list()).length, 2);
});

test("older records group by title and piece without being rewritten", async () => {
  const ids = [];
  for (let i = 0; i < 2; i++) {
    const { revision } = await save(piece);
    ids.push(revision);
    await writeFile(join(directory, revision, "revision.json"), JSON.stringify({ ...piece, revision }));
  }
  const entries = (await createLibrary()()).filter((r) => ids.includes(r.id));
  assert.equal(entries.length, 2);
  assert.equal(entries[0].project, entries[1].project);
});

test("component boundaries include marks on their own copy", async () => {
  const { revision } = await save(piece);
  const record = await save({
    ...piece,
    design: {
      title: "Paired",
      pieces: [{ key: "a", source: revision }],
      placements: [
        { name: "Left", piece: "a" },
        { name: "Right", piece: "a" },
      ],
    },
    points: [{}, {}, { detail: true }, {}, {}],
  });
  assert.deepEqual(await placementRanges(record), [
    { name: "Left", start: 0, end: 3 },
    { name: "Right", start: 3, end: 5 },
  ]);
  await selectRevision(record.revision, "Right");
  assert.equal((await selectedRevision()).focus, "Right");
  await assert.rejects(selectRevision(record.revision, "Missing"), /Unknown placement/);
});

test("loopback server rejects other origins and exits with launcher", async () => {
  const child = spawn(process.execPath, ["workspace.js", "--desktop"], {
    stdio: ["pipe", "pipe", "inherit"],
  });
  const exit = once(child, "exit");
  try {
    const url = String((await once(child.stdout, "data"))[0]).trim();
    assert.equal((await fetch(new URL("/library", url))).status, 403);
    assert.equal((await fetch(url + "library", { headers: { Origin: "https://example.org" } })).status, 403);
    const result = await (await fetch(url + "library")).json();
    assert.equal((await fetch(url + "select/" + result.selected, { method: "POST" })).status, 405);
  } finally {
    child.stdin.end();
    assert.equal((await exit)[0], 0);
  }
});
