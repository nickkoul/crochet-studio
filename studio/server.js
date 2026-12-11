import { build } from "esbuild";
import { fileURLToPath } from "node:url";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { patternSchema, gaugeSchema, compile } from "./pattern.js";
import { assemble,designSchema } from "./assembly.js";
import { preview, exportPdf,load } from "./revisions.js";

const server=new McpServer({name:"crochet-studio",version:"0.1.0"}, {instructions:"As soon as a rough subject, proportions and pose can be inferred, call preview_assembly in that same turn, before asking refinement questions. Choose provisional defaults and supply every major part using source.rough or existing stitch patterns. After every requested visual change, call preview_assembly again with the updated whole design and parent_revision. Never wait for a separate request to see it. Respect explicit requests to brainstorm without rendering. Use preview_pattern only when the user wants to inspect one piece. Both tools validate before saving. Use get_assembly to reopen a revision and export_pattern to print it. Use validate_pattern for a check-only request. If a call expires or is declined, wait for the user before retrying. Disclose unmodeled details."});
const uri="ui://crochet-studio/stitch-preview-v1.html", mimeType="text/html;profile=mcp-app";
const bundle=await build({entryPoints:[fileURLToPath(new URL("./widget.js",import.meta.url))],bundle:true,format:"esm",minify:true,write:false});
const html=`<!doctype html><meta charset="utf-8"><style>:root{color-scheme:light dark}body{font:15px/1.45 system-ui;margin:12px}figure{text-align:center;margin:0}label{display:block;text-align:center}pre{white-space:pre-wrap;font:inherit}</style><main hidden><strong></strong><figure></figure><label>Rotate <input type="range" min="-180" max="180" value="0"></label><p></p><details><summary>Written rounds</summary><pre></pre></details><small></small></main><script type="module">${bundle.outputFiles[0].text.replaceAll(/<\/script/gi,"<\\/script")}</script>`;
server.registerResource("stitch-preview",uri,{mimeType},async()=>({contents:[{uri,mimeType,text:html}]}));
const output=text=>({content:[{type:"text",text}]});
function handle(action){return async args=>{try{return await action(args);}catch(e){return {...output(e.message),isError:true};}};}
server.registerTool("validate_pattern",{description:"Check ordered rounds and expected counts without saving.",annotations:{readOnlyHint:true,destructiveHint:false,openWorldHint:false},inputSchema:{pattern:patternSchema}},handle(({pattern})=>{
  const {lines,warnings}=compile(pattern);
  return output(["Validated.",...lines,...warnings].join("\n"));
}));
server.registerTool("preview_pattern",{description:"Save and show the actual stitch layout for a top-down piece. Supply gauge for approximate dimensions in inches.",annotations:{readOnlyHint:false,destructiveHint:false,openWorldHint:false},inputSchema:{pattern:patternSchema,gauge:gaugeSchema.optional(),parent_revision:z.uuid().optional()},_meta:{ui:{resourceUri:uri},"openai/outputTemplate":uri}},handle(async({pattern,gauge,parent_revision})=>{
  const {points,revision,lines,warnings,estimates}=await preview(pattern,gauge,parent_revision);
  return {...output(`Saved ${pattern.title}. Revision ${revision}.\n${warnings.join("\n")}`),structuredContent:{revision,title:pattern.title,lines,warnings,estimates},_meta:{points}};
}));
server.registerTool("preview_assembly",{description:"Show the first rough assembled design immediately and refresh it on every visual edit. For rough parts use source.rough with shape, yarn, hex and widest stitch count. Supply stitch-level pieces inline or reuse saved piece revision IDs, place every copy, and describe visible sewn or embroidered details. Save one assembled revision for later edits or PDF export.",annotations:{readOnlyHint:false,destructiveHint:false,openWorldHint:false},inputSchema:{design:designSchema,gauge:gaugeSchema.optional(),parent_revision:z.uuid().optional()},_meta:{ui:{resourceUri:uri},"openai/outputTemplate":uri}},handle(async({design,gauge,parent_revision})=>{
  const {points,revision,lines,warnings,estimates,pattern}=await assemble(design,gauge,parent_revision);
  return {...output(`Assembled ${design.title}. Revision ${revision}.`),structuredContent:{revision,title:pattern.title,lines:[...lines,pattern.finish],warnings,estimates},_meta:{points}};
}));
server.registerTool("get_assembly",{description:"Show a saved whole-plush preview and read its design to edit its pieces, placement or markings, then preview the revised whole plush.",annotations:{readOnlyHint:true,openWorldHint:false},inputSchema:{revision_id:z.uuid()},_meta:{ui:{resourceUri:uri},"openai/outputTemplate":uri}},handle(async({revision_id})=>{
  const r=await load(revision_id);
  if(!r.design)throw new Error("This is a single-piece revision.");
  return {...output(JSON.stringify({design:r.design,gauge:r.gauge,parent_revision:r.revision})),structuredContent:{revision:r.revision,title:r.pattern.title,lines:[...r.lines,r.pattern.finish],warnings:r.warnings,estimates:r.estimates},_meta:{points:r.points}};
}));
server.registerTool("export_pattern",{description:"Write a printable PDF locally from exactly the chosen saved revision. Return a clickable local file link to the user.",annotations:{readOnlyHint:false,destructiveHint:false,openWorldHint:false},inputSchema:{revision_id:z.uuid()}},handle(async({revision_id})=>output(await exportPdf(revision_id))));
await server.connect(new StdioServerTransport());
