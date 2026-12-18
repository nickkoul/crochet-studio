import { randomUUID } from "node:crypto";
import { mkdir, mkdtemp, readFile, rename, writeFile, rm } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { compile, gaugeSchema } from "./pattern.js";
import { layout } from "./layout.js";
import { printBooklet } from "./booklet.js";
import { orient } from "./model.js";
import { yarnSettings } from "./yarn.js";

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
  const settings=yarnSettings(gauge);
  return {pattern:compiled.pattern,lines:compiled.lines,warnings:compiled.warnings,points,...settings,estimates:measure(points,settings.gauge)};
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
export async function exportPdf(id) {
  const r=await load(id);
  const browser=await chromium.launch({channel:"chrome"});
  const path=join(store,id,"pattern.pdf");
  try{
    const page=await browser.newPage();
    await printBooklet(page,r,load);
    const bytes=await page.pdf({preferCSSPageSize:true,printBackground:true});
    const tmp=join(store,id,randomUUID()+".tmp");
    await writeFile(tmp,bytes); await rename(tmp,path);
    return path;
  }finally{await browser.close();}
}
