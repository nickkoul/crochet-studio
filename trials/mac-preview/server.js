import { build } from "esbuild";
import { fileURLToPath } from "node:url";
import { createServer } from "node:http";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { Resvg } from "@resvg/resvg-js";
import { z } from "zod";

const mimeType = "text/html;profile=mcp-app";

const bundle = await build({
  entryPoints: [fileURLToPath(new URL("./widget.js", import.meta.url))],
  bundle: true,
  format: "esm",
  minify: true,
  write: false
});
const widgetScript = bundle.outputFiles[0].text.replaceAll(/<\/script/gi, "<\\/script");

function createTrial() {
  const server = new McpServer({ name: "crochet-preview-trial", version: "1.0.0" });
  for (const [index, variant] of ["original", "wider"].entries()) {
    const rounds = index + 1;
    const uri = `ui://crochet-trial/v2/${variant}.html`;
    const label = `Revision ${rounds} · ${rounds} black ${rounds === 1 ? "round" : "rounds"}`;
    const height = 9 * rounds;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160" role="img" aria-label="${label}">
      <defs><clipPath id="ball"><circle cx="80" cy="80" r="70"/></clipPath></defs>
      <g clip-path="url(#ball)"><rect width="160" height="160" fill="#faf8f3"/>
      <rect width="160" height="80" fill="#cd3235"/>
      <rect y="${80-height/2}" width="160" height="${height}" fill="#202020"/></g>
      <circle cx="80" cy="80" r="70" stroke="#222" fill="none"/>
      <circle cx="80" cy="80" r="11" fill="white" stroke="#222" stroke-width="4"/></svg>`;
    const image = new Resvg(svg, { fitTo: { mode: "width", value: 480 } }).render().asPng();
    const text = `<!doctype html><meta charset="utf-8"><style>body{font:16px system-ui;text-align:center}svg{width:min(200px,85vw);height:auto;display:block;margin:auto}</style>
      ${svg}<p>${label}</p><script type="module">${widgetScript}</script>`;
    server.registerResource(variant, uri, { mimeType }, async () => ({
      contents: [{ uri, mimeType, text }]
    }));
    server.registerTool(`preview_${variant}_ball`, {
      description: index ? "Show the second sample when asked to widen the black band." : "Show the starting small Poké Ball sample.",
      inputSchema: z.object({}).shape,
      annotations: { readOnlyHint: true, openWorldHint: false, destructiveHint: false },
      _meta: { ui: { resourceUri: uri }, "openai/outputTemplate": uri }
    }, async () => ({
      content: [
        { type: "image", mimeType: "image/png", data: image.toString("base64") },
        { type: "text", text: label }
      ],
      structuredContent: { revision: rounds, blackRounds: rounds }
    }));
  }
  return server;
}

if (process.argv.includes("--stdio")) {
  await createTrial().connect(new StdioServerTransport());
} else {
  createServer(async (req, res) => {
    if (req.url !== "/mcp" || req.method !== "POST") {
      res.writeHead(req.url === "/mcp" ? 405 : 404).end();
      return;
    }
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    const server = createTrial();
    res.on("close", () => { void server.close(); });
    await server.connect(transport);
    await transport.handleRequest(req, res);
  }).listen(8787, "127.0.0.1", () => console.error("Preview trial listening on http://127.0.0.1:8787/mcp"));
}
