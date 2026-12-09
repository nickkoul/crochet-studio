import { App } from "@modelcontextprotocol/ext-apps";
import { draw } from "./model.js";

const app = new App({ name: "Crochet Studio Ball Prototype", version: "1.0.0" });
const turn = document.querySelector("input");
let pattern;
function showAngle() {
  document.querySelector("figure").innerHTML = draw(pattern.points, Number(turn.value), pattern.button);
}
turn.oninput = showAngle;
app.ontoolresult = result => {
  pattern = { ...result.structuredContent, points: result._meta?.points };
  if (!pattern?.points) return;
  document.querySelector("main").hidden = false;
  turn.value = 0;
  showAngle();
  document.querySelector("#summary").textContent = pattern.summary;
  document.querySelector("#setup").textContent = pattern.setup;
  document.querySelector("#rounds").textContent = pattern.instructions.join("\n");
  document.querySelector("#finish").textContent = pattern.finish;
};
await app.connect();
