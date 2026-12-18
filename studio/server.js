import { selectedRevision } from "./library.js";
import { yarn, palette, yarnInstructions } from "./yarn.js";
import { withActivity } from "./activity.js";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { patternSchema, gaugeSchema, compile } from "./pattern.js";
import { assemble,designSchema } from "./assembly.js";
import { preview, exportPdf,load } from "./revisions.js";

const server=new McpServer({name:"crochet-studio",version:"0.4.1"}, {instructions:yarnInstructions+" For a finished assembly include guide, exact round placement and sewing instructions, all timed stuffing notes, and measured felt templates when suitable. Use export_pattern for the official booklet from the saved version. Only report a new Crochet Studio preview after preview_assembly or preview_pattern returns a saved revision ID. Label independent illustrations as concept art. If preview_assembly is missing, say that the assembled preview could not be saved and suggest reloading crochet-studio. When editing a selection in the workspace, call get_selection first and use its revision as parent_revision. As soon as a rough subject, proportions and pose can be inferred, call preview_assembly in that same turn, before asking refinement questions. Choose provisional defaults and supply every major part using source.rough or existing stitch patterns. After every requested visual change, call preview_assembly again with the updated whole design and parent_revision. Never wait for a separate request to see it. Respect explicit requests to brainstorm without rendering. Use preview_pattern only when the user wants to inspect one piece. Both tools validate before saving. Use get_assembly to reopen a revision and export_pattern to print it. Use validate_pattern for a check-only request. If a call expires or is declined, wait for the user before retrying. Disclose unmodeled details."});
const uri="ui://crochet-studio/stitch-preview-v2.html", mimeType="text/html;profile=mcp-app";
const packaged=new URL("./widget.bundle.js",import.meta.url);
const script=existsSync(packaged)?readFileSync(packaged,"utf8"):
  (await (await import("esbuild")).build({entryPoints:[fileURLToPath(new URL("./widget.js",import.meta.url))],bundle:true,format:"esm",minify:true,write:false})).outputFiles[0].text;
const html=`<!doctype html><meta charset="utf-8"><style>:root{color-scheme:light dark}body{font:15px/1.45 system-ui;margin:12px}
canvas{display:block;margin:auto;max-width:100%;width:280px;touch-action:none;cursor:grab}
canvas:active{cursor:grabbing}
nav,label{display:flex;align-items:center;justify-content:center;gap:8px}
nav{flex-wrap:wrap}input{width:96px}pre{white-space:pre-wrap;font:inherit}
</style><main hidden><strong></strong>
<canvas width="560" height="480" role="img" aria-label="Crochet stitch preview" title="Drag in any direction to rotate. Double-click to reset."></canvas>
<nav aria-label="Preview controls">
<label>Rotate <input id="yaw" type="range" min="-180" max="180" value="0"></label>
<label>Tilt <input id="tilt" type="range" min="-180" max="180" value="0"></label>
<button type="button">Reset view</button>
</nav><p></p><details><summary>Written rounds</summary><pre></pre></details><small></small></main><script type="module">${script.replaceAll(/<\/script/gi,"<\\/script")}</script>`;
server.registerResource("stitch-preview",uri,{mimeType},async()=>({contents:[{uri,mimeType,text:html}]}));
const output=text=>({content:[{type:"text",text}]});
function handle(action){return async args=>{try{return await action(args);}catch(e){return {...output(e.message),isError:true};}};}
server.registerTool("get_yarn",{
  description:"Read the fixed Premier Parfait Plush profile, working hook and all 35 solid shades with manufacturer codes and approximate screen colors. Stock is not tracked.",
  annotations:{readOnlyHint:true,openWorldHint:false},inputSchema:{}
},handle(()=>output(JSON.stringify({yarn,palette,advice:yarnInstructions}))));
server.registerTool("validate_pattern",{description:"Check ordered rounds and expected counts without saving.",annotations:{readOnlyHint:true,destructiveHint:false,openWorldHint:false},inputSchema:{pattern:patternSchema}},handle(({pattern})=>{
  const {lines,warnings}=compile(pattern);
  return {...output(["Stitch counts validated. No preview created or saved. For a whole plush call preview_assembly with all the pieces. For a single piece use preview_pattern.",...lines,...warnings].join("\n")),structuredContent:{validated:true,saved:false}};
}));
server.registerTool("preview_pattern",{description:"Save and show the actual stitch layout for a top-down piece. Only supply a measured gauge for the 5.5 mm hook.",annotations:{readOnlyHint:false,destructiveHint:false,openWorldHint:false},inputSchema:{pattern:patternSchema,gauge:gaugeSchema.optional(),parent_revision:z.uuid().optional()},_meta:{ui:{resourceUri:uri},"openai/outputTemplate":uri}},handle(async({pattern,gauge,parent_revision})=>{
  const {points,revision,lines,warnings,estimates,yarn:profile}=await withActivity(pattern.title,()=>preview(pattern,gauge,parent_revision));
  return {...output(`Premier Parfait Plush · 5.5 mm hook. ${profile.gaugeSource==="label"?"Reference size uses the 9 mm label gauge. Actual 5.5 mm size is unknown. ":profile.gaugeSource==="target"?"Only a target gauge is available. Actual size is unknown. ":""}Saved ${pattern.title} to the Crochet Studio library. Revision ${revision}.\n${warnings.join("\n")}`),structuredContent:{saved:true,revision,title:pattern.title,lines,warnings,estimates,yarn:profile},_meta:{points}};
}));
server.registerTool("preview_assembly",{description:"Show the first rough assembled design immediately and refresh it on every visual edit. For rough parts use source.rough with shape, Parfait Plush shade as yarn and widest stitch count. Supply stitch-level pieces inline or reuse saved piece revision IDs, place every copy, and describe visible sewn or embroidered details. Save one assembled revision for later edits or PDF export.",annotations:{readOnlyHint:false,destructiveHint:false,openWorldHint:false},inputSchema:{design:designSchema,gauge:gaugeSchema.optional(),parent_revision:z.uuid().optional()},_meta:{ui:{resourceUri:uri},"openai/outputTemplate":uri}},handle(async({design,gauge,parent_revision})=>{
  const {points,revision,lines,warnings,estimates,pattern,yarn:profile}=await withActivity(design.title,progress=>assemble(design,gauge,parent_revision,progress));
  return {...output(`Premier Parfait Plush · 5.5 mm hook. ${profile.gaugeSource==="label"?"Reference size uses the 9 mm label gauge. Actual 5.5 mm size is unknown. ":profile.gaugeSource==="target"?"Only a target gauge is available. Actual size is unknown. ":""}Saved ${design.title} as an assembly in the Crochet Studio library. Revision ${revision}.`),structuredContent:{saved:true,revision,title:pattern.title,lines:[...lines,pattern.finish],warnings,estimates,yarn:profile},_meta:{points}};
}));
server.registerTool("get_selection", {
  description:"Read the selected Crochet Studio version, or the exact revision_id from a chat link. Supply placement for edits to a named part. Use the returned parent_revision on the next preview.",
  annotations:{readOnlyHint:true,openWorldHint:false},
  inputSchema:{revision_id:z.uuid().optional(),placement:z.string().min(1).max(180).optional()}
},handle(async({revision_id,placement:requested})=>{
  const current=revision_id?await load(revision_id):await selectedRevision();
  if(!current) return output("Select a saved design in the Crochet Studio workspace first.");
  const focus=requested??current.focus;
  const placement=current.design?.placements.find(p=>p.name===focus);
  if(focus&&!placement)throw Error("That piece is not in this version.");
  const source=current.design?.pieces.find(p=>p.key===placement?.piece)?.source;
  return output(JSON.stringify({
    parent_revision:current.revision, gauge:current.yarn?.gaugeSource==="swatch"?current.gauge:undefined, yarn,legacy:!current.yarn,
    focused_placement:focus,
    focused_pattern:typeof source==="string"?(await load(source)).pattern:undefined,
    ...(current.design ? {design:current.design} : {pattern:current.pattern})
  }));
}));
server.registerTool("get_assembly",{description:"Show a saved whole-plush preview and read its design to edit its pieces, placement or markings, then preview the revised whole plush.",annotations:{readOnlyHint:true,openWorldHint:false},inputSchema:{revision_id:z.uuid()},_meta:{ui:{resourceUri:uri},"openai/outputTemplate":uri}},handle(async({revision_id})=>{
  const r=await load(revision_id);
  if(!r.design)throw new Error("This is a single-piece revision.");
  return {...output(JSON.stringify({design:r.design,yarn,legacy:!r.yarn,gauge:r.yarn?.gaugeSource==="swatch"?r.gauge:undefined,parent_revision:r.revision})),structuredContent:{revision:r.revision,title:r.pattern.title,lines:[...r.lines,r.pattern.finish],warnings:r.warnings,estimates:r.estimates,yarn:r.yarn},_meta:{points:r.points}};
}));
server.registerTool("export_pattern",{description:"Write the official printable pattern booklet locally from exactly the chosen saved revision. Return a clickable local file link to the user.",annotations:{readOnlyHint:false,destructiveHint:false,openWorldHint:false},inputSchema:{revision_id:z.uuid()}},handle(async({revision_id})=>output(await exportPdf(revision_id))));
await server.connect(new StdioServerTransport());
