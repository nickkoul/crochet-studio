import { readFile } from "node:fs/promises";
import { compile } from "./pattern.js";
import { preview,exportPdf } from "./revisions.js";
try {
  const [command,input]=process.argv.slice(2);
  if(command==="export") console.log(await exportPdf(input));
  else if(["validate","preview"].includes(command)){
    const request=JSON.parse(await readFile(input,"utf8"));
    if(command==="preview") console.log((await preview(request.pattern,request.gauge,request.parent_revision)).revision);
    else console.log(compile(request.pattern).lines.join("\n"));
  } else throw new Error("Use validate <request.json>, preview <request.json>, or export <revision-id>.");
}catch(e){console.error(e.message);process.exitCode=1;}
