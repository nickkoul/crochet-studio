import { build } from "esbuild";
import { fileURLToPath } from "node:url";
import { createServer } from "node:http";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { Resvg } from "@resvg/resvg-js";
import { z } from "zod";

import { colors, compile } from "./pattern.js";
import { orient, draw } from "./model.js";
import { layout } from "./layout.js";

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
  const server = new McpServer({ name: "crochet-studio-ball", version: "1.0.0" });
  const uri = "ui://crochet-studio/ball-pattern-v1.html";
  const text = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>
    :root{color-scheme:light dark}body{font:15px/1.5 system-ui;margin:12px}figure{margin:0;text-align:center}svg{max-width:100%;height:auto}label{display:block;text-align:center}#summary{font-weight:600}pre{font:inherit;white-space:pre-wrap}
    </style><main hidden><figure></figure><label>Rotate <input type="range" min="-180" max="180" value="0"></label><p id="summary"></p><details><summary>Written pattern · US terms</summary><p id="setup"></p><pre id="rounds"></pre><p id="finish"></p></details></main><script type="module">${widgetScript}</script>`;
  server.registerResource("ball-pattern", uri, { mimeType }, async () => ({ contents: [{ uri, mimeType, text }] }));
  server.registerTool("render_ball_pattern", {
    description: "Generate a crochet ball from the user's description. Supply the complete ordered rounds you designed. Start at 6, increase by 6 per round to 18 or 24, work several plain rounds, then decrease by 6 until 6 remain. For a Poké Ball use red on top, one black middle round, white below and a front button. For revisions reuse the previous rounds, changing only what was requested. Widen a band by recoloring adjacent rounds to preserve the shape. Retry any count error.",
    inputSchema: { rounds: z.array(z.object({ color: z.enum(Object.keys(colors)), stitches: z.number().int().min(6).max(36) })).min(5).max(24), button: z.boolean().describe("Sew on the white and black front disk") },
    annotations: { readOnlyHint: true, openWorldHint: false, destructiveHint: false },
    _meta: { ui: { resourceUri: uri }, "openai/outputTemplate": uri }
  }, async ({ rounds, button }) => {
    try {
      const { instructions, program, setup, finish } = compile(rounds, button);
      const points = orient(await layout(program), rounds);
      const black = rounds.filter(r => r.color === "black").length;
      const summary = `${rounds.length} rounds · ${rounds.reduce((n,r) => n+r.stitches,0)} body stitches · ${black} black ${black===1?"round":"rounds"}`;
      const image = new Resvg(draw(points, 0, button), { fitTo: { mode: "width", value: 480 } }).render().asPng();
      return {
        structuredContent: { rounds, button, summary, instructions, setup, finish },
        _meta: { points },
        content: [{ type: "image", mimeType: "image/png", data: image.toString("base64") },
          { type: "text", text: [summary, setup, ...instructions, finish].join("\n") }]
      };
    } catch (error) {
      return { isError: true, content: [{ type: "text", text: error.message }] };
    }
  });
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
