import { App } from "@modelcontextprotocol/ext-apps";
import { drawStitches, startOrbit } from "./view.js";
const app=new App({name:"Crochet Studio",version:"0.4.1"});
const el=s=>document.querySelector(s);
let points=[];
const canvas = el("canvas"), yaw = el("#yaw"), tilt = el("#tilt");
const ctx = canvas.getContext("2d");
function paint() {
  ctx.resetTransform();
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawStitches(ctx, points, yaw.valueAsNumber, tilt.valueAsNumber);
}
function rotate(x, y) {
  yaw.valueAsNumber = x;
  tilt.valueAsNumber = y;
  paint();
}
canvas.onpointerdown = e => startOrbit(e, yaw.valueAsNumber, tilt.valueAsNumber, rotate);
canvas.ondblclick = el("button").onclick = () => rotate(0, 0);
yaw.oninput = tilt.oninput = paint;
app.ontoolresult=result=>{
  if(!result._meta?.points) return;
  points=result._meta.points;
  const r=result.structuredContent;
  el("main").hidden=false;
  el("strong").textContent=r.title;
  rotate(0, 0);
  el("pre").textContent=r.lines.join("\n");
  const profile=r.yarn?r.yarn.name+" · "+r.yarn.hookMm+" mm hook. ":"";
  const size=r.yarn?.gaugeSource==="label"?"9 mm label reference only · ":r.yarn?.gaugeSource==="target"?"At target gauge only · ":"Approx. W × H × D · ";
  el("p").textContent=profile+(r.estimates?size+Object.values(r.estimates).join(" × ")+" in":"Supply gauge to estimate finished dimensions.");
  el("small").textContent=r.warnings.join(" ");
};
await app.connect();
