import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const store = await mkdtemp(join(tmpdir(), "crochet-browser-"));
process.env.CROCHET_STUDIO_LIBRARY = store;
const client = new Client({ name: "workspace-test", version: "1" });
const studio = process.env.TEST_STUDIO || process.cwd();
const server = spawn(process.execPath, [join(studio, "workspace.js"), "--desktop"], {
  stdio: ["pipe", "pipe", "inherit"],
});
const exited = once(server, "exit");
let browser;
try {
  const [data] = await once(server.stdout, "data");
  const url = data.toString().trim();
  const command = process.env.TEST_STUDIO
    ? { command: join(studio, "../crochet-mcp") }
    : { command: process.execPath, args: [join(studio, "server.js")] };
  await client.connect(new StdioClientTransport({ ...command, env: { ...process.env } }));
  const call = async (name, args = {}) => {
    const result = await client.callTool({ name, arguments: args });
    assert.ok(!result.isError, result.content[0].text);
    return result;
  };
  browser = await chromium.launch({ channel: "chrome" });
  const page = await browser.newPage({ viewport: { width: 1160, height: 780 } });
  page.on("pageerror", (e) => console.error(e));
  page.on("console", (m) => {
    if (m.type() === "error") console.error(m.text());
  });
  page.setDefaultTimeout(9000);
  await page.goto(url);
  await page.getByText("Start with a design").waitFor();
  const { pattern } = JSON.parse(await readFile(new URL("./fixtures/psyduck-body.json", import.meta.url)));
  const validation = await call("validate_pattern", { pattern });
  assert.deepEqual(validation.structuredContent, { validated: true, saved: false });
  assert.match(validation.content[0].text, /No preview created or saved/);
  assert.deepEqual((await (await fetch(url + "library")).json()).items, []);
  const design = {
    title: "Berry",
    pieces: [
      { key: "Body", source: { rough: { shape: "rounded", widest: 24, yarn: "Rose", hex: "#d34c72" } } },
    ],
    placements: [
      { piece: "Body", name: "Body", center: [0, 0, 0] },
      { piece: "Body", name: "Top", center: [0.5, 1, 0] },
    ],
  };
  const preview = async (parent_revision) => {
    const { structuredContent } = await call("preview_assembly", {
      design,
      parent_revision,
      gauge: { stitchesPer4in: 12, roundsPer4in: 14 },
    });
    assert.equal(structuredContent.saved, true);
    return structuredContent.revision;
  };
  const first = await preview();
  await page.getByText("Version 1 · Selected").waitFor();
  design.placements[1].center = [-0.5, 1.2, 0];
  await preview(first);
  await page.getByText("Version 2 · Selected").waitFor();
  const click = (name) => page.getByRole("button", { name, exact: true }).click();
  await click("Compare");
  await page.locator(".stage canvas").nth(1).waitFor();
  const canvas = page.locator(".stage canvas").first();
  const before = await canvas.screenshot();
  await canvas.hover();
  await page.mouse.down();
  await page.mouse.move(610, 310, { steps: 6 });
  await page.mouse.up();
  assert.notDeepEqual(before, await canvas.screenshot());
  await click("Done comparing");
  await page.locator(".strip button").last().click();
  await page.getByText("Version 1 · Selected").waitFor();
  await page.getByLabel("Focus on a piece").selectOption("Top");
  await click("Pattern");
  assert.match(await page.locator("article").innerText(), /R1\./);
  const selection = JSON.parse((await call("get_selection")).content[0].text);
  assert.equal(selection.parent_revision, first);
  assert.equal(selection.focused_placement, "Top");
  assert.equal(selection.design.placements[1].center[0], 0.5);
  const download = page.waitForEvent("download");
  await click("Export PDF");
  const bytes = await readFile(await (await download).path());
  assert.equal(bytes.subarray(0, 5).toString(), "%PDF-");
  await page.reload();
  await page.getByText("Version 1 · Selected").waitFor();
  await page.waitForFunction(() => document.querySelector("select")?.value === "Top");
  await page.locator("input.search").fill("missing");
  await page.getByText("No matches").waitFor();
  await page.locator("input.search").fill("");
  await preview(first);
  await page.getByText("Version 3 · Selected").waitFor();
  console.log("Passed live assembly, compare, rotate, selection via MCP, PDF, reload, search and branch.");
} finally {
  await browser?.close();
  await client.close();
  server.stdin.end();
  await exited;
  await rm(store, { recursive: true, force: true });
}
