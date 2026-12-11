import { App } from "@modelcontextprotocol/ext-apps";
import { draw } from "./model.js";
const app=new App({name:"Crochet Studio",version:"0.1.0"});
const el=s=>document.querySelector(s);
let points=[];
const rotate=()=>{el("figure").innerHTML=draw(points,Number(el("input").value));};
el("input").oninput=rotate;
app.ontoolresult=result=>{
  if(!result._meta?.points) return;
  points=result._meta.points;
  const r=result.structuredContent;
  el("main").hidden=false;
  el("strong").textContent=r.title;
  el("input").value=0;rotate();
  el("pre").textContent=r.lines.join("\n");
  el("p").textContent=r.estimates?"Approx. W × H × D: "+Object.values(r.estimates).join(" × ")+" in":"Supply gauge to estimate finished dimensions.";
  el("small").textContent=r.warnings.join(" ");
};
await app.connect();
