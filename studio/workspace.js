import { createServer } from "node:http";
import { watch } from "node:fs";
import { mkdir, readFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import {
  createLibrary,
  selectRevision,
  selectedRevision,
  placementRanges,
  projectChat,
  linkChat,
} from "./library.js";
import { jobs, activeJobs } from "./activity.js";
import { exportPdf, load, store } from "./revisions.js";
import { palette, yarn } from "./yarn.js";

await mkdir(jobs, { recursive: true });
const list = createLibrary();
const clients = new Set();
const key = randomBytes(24).toString("hex");
let origin;
let snapshot = "[]";
let activity = "[]";
let indexing = false;

async function refresh() {
  if (indexing) return;
  indexing = true;
  try {
    const busy = JSON.stringify(await activeJobs());
    const data = JSON.stringify(await list());
    if (data !== snapshot) {
      snapshot = data;
      for (const client of clients) client.write("data: " + snapshot + "\n\n");
    }
    if (busy !== activity) {
      activity = busy;
      for (const client of clients) client.write("event: activity\ndata: " + activity + "\n\n");
    }
  } catch (error) {
    console.error(error);
  } finally {
    indexing = false;
  }
}

const assets = new Map([
  ["", "text/html; charset=utf-8"],
  ["app.js", "text/javascript; charset=utf-8"],
  ["style.css", "text/css; charset=utf-8"],
  ["simply-unwound.png", "image/png"],
]);
const server = createServer(async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "no-referrer");
  const send = (code, value, type = "application/json") => {
    res.writeHead(code, { "Content-Type": type });
    res.end(Buffer.isBuffer(value) ? value : JSON.stringify(value));
  };
  if (
    req.headers.host !== new URL(origin).host ||
    !req.url.startsWith("/" + key + "/") ||
    (req.headers.origin && req.headers.origin !== origin)
  )
    return send(403, "Access denied");
  const url = new URL(req.url, origin);
  const path = url.pathname.slice(key.length + 2);
  try {
    if (req.method === "GET" && assets.has(path)) {
      const file = path || "index.html";
      return send(200, await readFile(new URL("./workspace/" + file, import.meta.url)), assets.get(path));
    }
    if (req.method === "GET" && path === "library") {
      await refresh();
      const selected = await selectedRevision();
      return send(200, { items: JSON.parse(snapshot), selected: selected?.revision, focus: selected?.focus,yarn,palette });
    }
    if (req.method === "GET" && path === "events") {
      res.writeHead(200, { "Content-Type": "text/event-stream", Connection: "keep-alive" });
      clients.add(res);
      res.on("close", () => clients.delete(res));
      res.write("data: " + snapshot + "\n\n");
      res.write("event: activity\ndata: " + activity + "\n\n");
      return;
    }
    const match = /^(revision|select|pdf|chat)\/([a-f0-9-]{36})$/.exec(path);
    if (!match) return send(404, "Unknown route");
    const [, action, id] = match;
    if (action === "chat") {
      const entry = JSON.parse(snapshot).find((item) => item.id === id);
      if (!entry) return send(404, "Unknown project");
      if (req.method === "GET") return send(200, await projectChat(entry.project));
      if (req.method !== "POST" || req.headers["x-studio"] !== "1" || !url.searchParams.has("thread"))
        return send(405, "Invalid request");
      await linkChat(entry.project, url.searchParams.get("thread"));
      return send(200, true);
    }
    if (req.method === "GET" && action === "revision") {
      const record = await load(id);
      return send(200, { ...record, ranges: await placementRanges(record) });
    }
    if (req.method !== "POST" || req.headers["x-studio"] !== "1") return send(405, "Invalid request");
    if (action === "select") {
      await selectRevision(id, url.searchParams.get("focus") || undefined);
      return send(200, true);
    }
    if (action === "pdf") {
      const file = await exportPdf(id);
      res.setHeader(
        "Content-Disposition",
        'attachment; filename="Crochet Studio ' + id.slice(0, 8) + '.pdf"',
      );
      return send(200, await readFile(file), "application/pdf");
    }
    send(404, "Unknown route");
  } catch (error) {
    console.error(error);
    if (!res.headersSent) send(error.code === "ENOENT" ? 404 : 500, "Unable to load this revision.");
  }
});
await refresh();
watch(jobs, { persistent: false }, () => {
  if (clients.size) void refresh();
});
setInterval(() => {
  if (clients.size) void refresh();
}, 750).unref();
server.listen(0, "127.0.0.1", () => {
  origin = "http://127.0.0.1:" + server.address().port;
  console.log(origin + "/" + key + "/");
});
// The launcher owns the input pipe. Also exit if macOS kills the launcher.
if (process.argv.includes("--desktop")) {
  process.stdin.on("end", () => process.exit(0));
  process.stdin.resume();
}
