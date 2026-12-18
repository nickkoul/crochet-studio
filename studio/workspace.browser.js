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
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => {
    window.chatRequests = [];
    window.webkit = {
      messageHandlers: { chat: { postMessage: (value) => window.chatRequests.push(value) } },
    };
  });
  page.on("console", (m) => {
    if (m.type() === "error") console.error(m.text());
  });
  page.setDefaultTimeout(9000);
  await page.goto(url);
  await page.getByText("Start with a design").waitFor();
  const kit = JSON.parse((await call("get_yarn")).content[0].text);
  const reference = { measured: true, stitchesPer4in: 13, roundsPer4in: 12 };
  const custom = { measured: true, stitchesPer4in: 12, roundsPer4in: 14 };
  assert.deepEqual(kit.yarn.defaultGauge, reference);
  assert.equal(kit.yarn.hookMm, 5.5);
  assert.equal(kit.palette.length, 35);
  await page.locator(".kit").click();
  await page.getByText(/Default gauge · 13 sc × 12 rows/).waitFor();
  assert.equal(await page.locator(".palette>div").count(), 35);
  await page.getByLabel("Close yarn details").click();
  const { pattern } = JSON.parse(await readFile(new URL("./fixtures/psyduck-body.json", import.meta.url)));
  const validation = await call("validate_pattern", { pattern });
  assert.deepEqual(validation.structuredContent, { validated: true, saved: false });
  assert.match(validation.content[0].text, /No preview created or saved/);
  assert.deepEqual((await (await fetch(url + "library")).json()).items, []);
  const design = {
    title: "Berry",
    pieces: [
      {
        key: "Body",
        source: { rough: { shape: "rounded", widest: 24, yarn: "Grapefruit", hex: "#d34c72" } },
      },
    ],
    placements: [
      { piece: "Body", name: "Body", center: [0, 0, 0] },
      { piece: "Body", name: "Top", center: [0.5, 1, 0] },
    ],
  };
  const preview = async (parent_revision) => {
    const result = await call("preview_assembly", {
      design,
      parent_revision,
      ...(parent_revision ? { gauge: custom } : {}),
    });
    const { structuredContent } = result;
    assert.equal(structuredContent.saved, true);
    assert.equal(structuredContent.yarn.gaugeSource, "swatch");
    assert.deepEqual(structuredContent.gauge, parent_revision ? custom : reference);
    return result;
  };
  const saving = preview();
  await page.getByRole("status").filter({ hasText: "Berry" }).waitFor();
  const initial = await saving;
  const first = initial.structuredContent.revision;
  assert.match(initial.content[0].text, /13 sc × 12 rows/);
  const reopened = await call("get_assembly", { revision_id: first });
  assert.deepEqual(reopened.structuredContent.gauge, reference);
  await page.getByText("Version 1 · Selected").waitFor();
  await page.getByRole("status").waitFor({ state: "hidden" });
  design.placements[1].center = [-0.5, 1.2, 0];
  await preview(first);
  await page.getByText("Version 2 · Selected").waitFor();
  const click = (name) => page.getByRole("button", { name, exact: true }).click();
  await click("Hide projects");
  await page.locator("aside").waitFor({ state: "hidden" });
  await click("Show projects");
  await page.locator("aside").waitFor({ state: "visible" });
  assert.equal(await page.locator(".project").count(), 1);
  const stage = page.locator(".stage canvas").first();
  const base = await stage.screenshot();
  await click("Zoom in");
  await page.getByText("120%", { exact: true }).waitFor();
  assert.notDeepEqual(await stage.screenshot(), base);
  await click("Zoom out");
  await page.getByText("100%", { exact: true }).waitFor();
  assert.deepEqual(await stage.screenshot(), base);
  await click("Zoom out");
  await click("80%");
  assert.deepEqual(await stage.screenshot(), base);
  await click("Compare");
  const selected = page.locator(".stage canvas").nth(1);
  await selected.waitFor();
  const canvas = page.locator(".stage canvas").first();
  const tilt = page.getByRole("slider", { name: "Tilt" });
  const yaw = page.getByRole("slider", { name: "Rotate" });
  const before = await canvas.screenshot();
  const otherBefore = await selected.screenshot();
  await drag(page, canvas, 0, 138);
  assert.equal(await yaw.inputValue(), "0");
  assert.equal(await tilt.inputValue(), "90");
  assert.notDeepEqual(before, await canvas.screenshot());
  assert.notDeepEqual(otherBefore, await selected.screenshot());
  await drag(page, selected, 100, 150);
  assert.equal(await yaw.inputValue(), "65");
  assert.equal(await tilt.inputValue(), "-172");
  await canvas.dblclick();
  await page.waitForFunction(() => [...document.querySelectorAll(".orbit input")].every(el => el.value === "0"));
  assert.equal(await tilt.inputValue(), "0");
  assert.equal(await yaw.inputValue(), "0");
  assert.deepEqual(await canvas.screenshot(), before);
  await click("Done comparing");
  await page.locator(".strip button").last().click();
  await page.getByText("Version 1 · Selected").waitFor();
  const whole = await stage.screenshot();
  await click("Pieces");
  await page.getByLabel("Focus on a piece").selectOption("Top");
  assert.notDeepEqual(await stage.screenshot(), whole);
  const piece = await stage.screenshot();
  await tilt.fill("-90");
  assert.notDeepEqual(await stage.screenshot(), piece);
  await click("100%");
  assert.deepEqual(await stage.screenshot(), piece);
  await click("Continue in ChatGPT ↗");
  await click("New chat with this version ↗");
  await click("Continue in ChatGPT ↗");
  const thread = "12345678-1234-4123-8123-123456789012";
  await page.getByText("Link an existing chat to this plush").click();
  await page.getByLabel("Chat deep link").fill("codex://threads/" + thread);
  await click("Link chat");
  await click("Copy prompt & open linked chat ↗");
  const [fresh, linked] = await page.evaluate(() => window.chatRequests);
  assert.equal(linked.url, "codex://threads/" + thread);
  assert.equal(new URL(fresh.url).searchParams.get("prompt"), linked.copy);
  assert.ok(linked.copy.includes(first) && linked.copy.includes("Top"));
  await click("Pattern");
  assert.match(await page.locator("article").innerText(), /R1\./);
  const selection = JSON.parse((await call("get_selection")).content[0].text);
  assert.equal(selection.parent_revision, first);
  assert.deepEqual(selection.gauge, reference);
  assert.match(await page.locator("article").innerText(), /13 sc × 12 rows/);
  assert.equal(selection.design.pieces[0].source.rough.hex, "#f16c76");
  assert.equal(selection.focused_placement, "Top");
  assert.equal(selection.design.placements[1].center[0], 0.5);
  const download = page.waitForEvent("download");
  await click("Full PDF");
  const bytes = await readFile(await (await download).path());
  assert.equal(bytes.subarray(0, 5).toString(), "%PDF-");
  await page.reload();
  await page.getByText("Version 1 · Selected").waitFor();
  await page.waitForFunction(() => document.querySelector(".tools select")?.value === "Top");
  await page.getByLabel("Search plushes").fill("missing");
  await page.getByText("No matches").waitFor();
  await page.getByLabel("Search plushes").fill("");
  await preview(first);
  await page.getByText("Version 3 · Selected").waitFor();
  await click("Continue in ChatGPT ↗");
  await page.getByText("Copy prompt & open linked chat ↗").waitFor();
  await click("Close chat options");
  const pinned = JSON.parse(
    (await call("get_selection", { revision_id: first, placement: "Top" })).content[0].text,
  );
  assert.equal(pinned.parent_revision, first);
  assert.equal(pinned.focused_placement, "Top");
  assert.deepEqual(errors, []);
  await checkWidget(browser, initial);
  const pieceResult = await call("preview_pattern", { pattern });
  assert.deepEqual(pieceResult.structuredContent.gauge, reference);
  console.log(
    "Passed activity, sidebar, zoom, 360° rotation in comparison, pieces and MCP widget, chat links, pinned version, PDF, reload, search and branch.",
  );
} finally {
  await browser?.close();
  await client.close();
  server.stdin.end();
  await exited;
  await rm(store, { recursive: true, force: true });
}

async function drag(page, canvas, dx, dy) {
  const { x, y, width, height } = await canvas.boundingBox();
  const cx = Math.round(x + width / 2), cy = Math.round(y + height / 2);
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx + dx, cy + dy, { steps: 6 });
  await page.mouse.up();
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => resolve())));
}

async function checkWidget(browser, result) {
  const { resources } = await client.listResources();
  const { contents } = await client.readResource({ uri: resources[0].uri });
  const host = await browser.newPage();
  await host.evaluate(({ html, result }) => {
    const frame = document.createElement("iframe");
    frame.width = "420";
    frame.height = "600";
    window.onmessage = ({ data, source }) => {
      if (source !== frame.contentWindow) return;
      if (data.method === "ui/initialize") {
        source.postMessage({ jsonrpc: "2.0", id: data.id, result: {
          protocolVersion: data.params.protocolVersion, hostCapabilities: {}, hostContext: {},
          hostInfo: { name: "test", version: "1" },
        } }, "*");
      } else if (data.method === "ui/notifications/initialized") {
        source.postMessage({ jsonrpc: "2.0", method: "ui/notifications/tool-result", params: result }, "*");
      }
    };
    frame.srcdoc = html;
    document.body.append(frame);
  }, { html: contents[0].text, result });
  const widget = host.frameLocator("iframe");
  const canvas = widget.locator("canvas");
  await canvas.waitFor({ timeout: 5000 });
  assert.match(await widget.locator("p").innerText(), /13 sc × 12 rows/);
  const original = await canvas.screenshot();
  await drag(host, canvas, -80, 100);
  assert.notDeepEqual(await canvas.screenshot(), original);
  assert.equal(await widget.getByLabel("Tilt").inputValue(), "65");
  await widget.getByText("Reset view").click();
  assert.deepEqual(await canvas.screenshot(), original);
  await host.close();
}
