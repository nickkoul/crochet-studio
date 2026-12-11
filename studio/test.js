import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {compile} from "./pattern.js";
const {pattern}=JSON.parse(await readFile(new URL("./fixtures/psyduck-body.json",import.meta.url)));
test("clustered shaping retains order, and stuffing stays between rounds",()=>{
  const r=compile(pattern);
  assert.equal(r.program.split("\n")[9],"6sc,3sc2inc,6sc,3sc2inc,6sc");
  assert.ok(r.lines.includes("R13. FLO: 12 inc (24 sts)"));
  assert.ok(r.lines.indexOf("Stuff the head firmly.")<r.lines.findIndex(l=>l.startsWith("R13.")));
});
test("round totals alone cannot validate a pattern",()=>{
  const p=structuredClone(pattern);
  p.rounds[2].groups[0].times=2;
  assert.throws(()=>compile(p),/R3: consumes 4 of 12/);
});
test("a color change inside a round starts at its exact stitch",()=>{
  const p=structuredClone(pattern);
  p.yarns.push({name:"Blue",hex:"#0000ff"});
  p.rounds[8].groups[0].ops[1].yarn="Blue";
  const r=compile(p);
  assert.deepEqual(r.stitchColors[8].slice(5,8),["#ebbb48","#0000ff","#0000ff"]);
});
