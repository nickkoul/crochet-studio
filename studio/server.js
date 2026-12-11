import { build } from "esbuild";
import { fileURLToPath } from "node:url";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { patternSchema, gaugeSchema, compile } from "./pattern.js";
import { preview, exportPdf } from "./revisions.js";

const server=new McpServer({name:"crochet-studio",version:"0.1.0"}, {instructions:"Interpret requests and references in conversation. Author ordered crochet operations, including color changes. Use validate_pattern before previewing. Keep each preview's revision ID. To print an earlier preview, export that exact ID. This version previews one continuous magic-ring piece at a time. Disclose unmodeled details."});
const uri="ui://crochet-studio/stitch-preview-v1.html", mimeType="text/html;profile=mcp-app";
const bundle=await build({entryPoints:[fileURLToPath(new URL("./widget.js",import.meta.url))],bundle:true,format:"esm",minify:true,write:false});
const html=`<!doctype html><meta charset="utf-8"><style>:root{color-scheme:light dark}body{font:15px/1.45 system-ui;margin:12px}figure{text-align:center;margin:0}label{display:block;text-align:center}pre{white-space:pre-wrap;font:inherit}</style><main hidden><strong></strong><figure></figure><label>Rotate <input type="range" min="-180" max="180" value="0"></label><p></p><details><summary>Written rounds</summary><pre></pre></details><small></small></main><script type="module">${bundle.outputFiles[0].text.replaceAll(/<\/script/gi,"<\\/script")}</script>`;
server.registerResource("stitch-preview",uri,{mimeType},async()=>({contents:[{uri,mimeType,text:html}]}));
const output=text=>({content:[{type:"text",text}]});
function handle(action){return async args=>{try{return await action(args);}catch(e){return {...output(e.message),isError:true};}};}
server.registerTool("validate_pattern",{description:"Check ordered rounds and expected counts without saving.",inputSchema:{pattern:patternSchema}},handle(({pattern})=>{
  const {lines,warnings}=compile(pattern);
  return output(["Validated.",...lines,...warnings].join("\n"));
}));
server.registerTool("preview_pattern",{description:"Save and show the actual stitch layout for a top-down piece. Supply gauge for approximate dimensions in inches.",inputSchema:{pattern:patternSchema,gauge:gaugeSchema.optional(),parent_revision:z.uuid().optional()},_meta:{ui:{resourceUri:uri},"openai/outputTemplate":uri}},handle(async({pattern,gauge,parent_revision})=>{
  const {points,revision,lines,warnings,estimates}=await preview(pattern,gauge,parent_revision);
  return {...output(`Saved ${pattern.title}. Revision ${revision}.\n${warnings.join("\n")}`),structuredContent:{revision,title:pattern.title,lines,warnings,estimates},_meta:{points}};
}));
server.registerTool("export_pattern",{description:"Write a printable PDF locally from exactly the chosen saved revision. Return a clickable local file link to the user.",inputSchema:{revision_id:z.uuid()}},handle(async({revision_id})=>output(await exportPdf(revision_id))));
await server.connect(new StdioServerTransport());
