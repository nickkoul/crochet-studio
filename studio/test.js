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

import { draftPattern } from "./draft.js";
test("rough parts expand into count-checked, ordered stitch patterns",()=>{
  const spec={shape:"rounded",widest:18,plainRounds:2,yarn:"Cream",hex:"#eaceb6"};
  const counts=shape=>compile(draftPattern("Part",{...spec,shape,plainRounds:shape==="disc"?0:2})).pattern.rounds.map(r=>r.stitches);
  assert.deepEqual(counts("rounded"),[6,12,18,18,18,12,6]);
  assert.deepEqual(counts("open"),[6,12,18,18,18]);
  assert.deepEqual(counts("disc"),[6,12,18]);
});
