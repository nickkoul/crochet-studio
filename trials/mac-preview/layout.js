import { chromium } from "playwright-core";
import { readFile } from "node:fs/promises";

const origin = "http://crochet-renderer.local";
const mime = { js: "text/javascript", html: "text/html", wasm: "application/wasm", css: "text/css" };

// Run the pinned upstream parser and WebAssembly layout locally in an isolated browser.
export async function layout(program) {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const page = await browser.newPage();
    await page.route("**/*", async route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin || !/^\/[\w.-]+$/.test(url.pathname)) return route.abort();
      try {
        const body = await readFile(new URL("./CrochetPARADE" + url.pathname, import.meta.url));
        await route.fulfill({ body, contentType: mime[url.pathname.split(".").pop()] || "application/octet-stream" });
      } catch { await route.abort(); }
    });
    await page.goto(origin + "/index.html");
    await page.waitForFunction(() => typeof Module === "object" && Module.calledRun && typeof processTextSafe === "function");
    return await page.evaluate(async code => {
      const [graph, constraints] = processTextSafe(code, "");
      if (!graph || !constraints) throw new Error("Could not compile the round instructions.");
      return transformJsonWithPos(graph, await performLayoutAsync(constraints));
    }, program);
  } finally { await browser.close(); }
}
