import { randomUUID } from "node:crypto";
import { mkdir, mkdtemp, readFile, rename, writeFile, rm } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { compile, gaugeSchema } from "./pattern.js";
import { layout } from "./layout.js";
import { draw, orient } from "./model.js";

export const store=process.env.CROCHET_STUDIO_LIBRARY || join(homedir(),"Library","Application Support","Crochet Studio","revisions");
export async function load(id) {
  if(!/^[a-f0-9-]{36}$/.test(id)) throw new Error("Invalid revision ID.");
  return JSON.parse(await readFile(join(store,id,"revision.json"),"utf8"));
}
export async function renderPiece(pattern,gauge) {
  if(gauge) gaugeSchema.parse(gauge);
  const compiled=compile(pattern);
  const points=orient(await layout(compiled.program),compiled.pattern.rounds,compiled.stitchColors);
  if(points.some(p=>![p.x,p.y,p.z].every(Number.isFinite)||!/^#[a-f0-9]{6}$/i.test(p.color))) throw new Error("Renderer returned invalid stitch positions or colors.");
  return {pattern:compiled.pattern,lines:compiled.lines,warnings:compiled.warnings,points,gauge,estimates:measure(points,gauge)};
}
export async function preview(pattern,gauge,parent) {
  if(parent) await load(parent);
  return save({...await renderPiece(pattern,gauge),parent});
}
export function measure(points,gauge){
  return gauge?Object.fromEntries(["x","y","z"].map((axis,i)=>{
    const coords=points.map(p=>p[axis]);
    return [["width","height","depth"][i],Math.round((Math.max(...coords)-Math.min(...coords)+1)*4/(i===1?gauge.roundsPer4in:gauge.stitchesPer4in)*10)/10];
  })):null;
}
export async function save(data){
  const revision=randomUUID();
  const record={...data,revision,createdAt:new Date().toISOString(),project:revision};
  if(data.parent){
    const parent=await load(data.parent);
    record.project=parent.project || parent.revision;
  }
  await mkdir(store,{recursive:true});
  const tmp=await mkdtemp(join(store,".saving-"));
  try{
    await writeFile(join(tmp,"revision.json"),JSON.stringify(record));
    await rename(tmp,join(store,revision));
  }finally{await rm(tmp,{recursive:true,force:true});}
  return record;
}
const escape=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
export async function exportPdf(id) {
  const r=await load(id), p=r.pattern;
  const para=s=>`<p>${escape(s)}</p>`;
  const browser=await chromium.launch({channel:"chrome"});
  const path=join(store,id,"pattern.pdf");
  try{
    const page=await browser.newPage();
    await page.setContent(`<meta charset="utf-8"><style>@page{size:letter;margin:0.65in}body{font:10.5pt/1.35 Georgia,serif;color:#242b31}h1,h2{font-family:system-ui;break-after:avoid}h1{font-size:20pt}h2{font-size:14pt}p{margin:3pt 0;break-inside:avoid;white-space:pre-line}svg{float:right;width:1.8in;height:1.55in}small{color:#53585d}section{clear:both}</style>
      <h1>${escape(p.title)}</h1>${draw(r.points,0)}<small>Revision ${id}</small>${p.attribution?para(p.attribution):""}
      <h2>Materials</h2>${para(p.materials)}${para("Yarn colors: "+p.yarns.map(y=>y.name).join(", "))}
      ${r.estimates?para(`Estimated piece size (W × H × D): ${Object.values(r.estimates).join(" × ")} in. Gauge: ${r.gauge.stitchesPer4in} sc and ${r.gauge.roundsPer4in} rounds per 4 in.`):""}
      <section><h2>${escape(p.piece)}</h2>${para("Work in continuous rounds using US terms. Mark the first stitch. sc = single crochet; inc = 2 sc in one stitch; dec = sc2tog; FLO = front loops only.")}${r.lines.map(para).join("")}<h2>Finishing</h2>${para(p.finish)}</section>`);
    const bytes=await page.pdf({preferCSSPageSize:true,printBackground:true});
    const tmp=join(store,id,randomUUID()+".tmp");
    await writeFile(tmp,bytes); await rename(tmp,path);
    return path;
  }finally{await browser.close();}
}
