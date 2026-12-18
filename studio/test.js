import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { compile } from "./pattern.js";
import { modelRadius, project } from "./view.js";

test("turning and tilting expose the sides, top and underside without changing the pattern", () => {
  const stitches = Object.freeze([
    Object.freeze({ x: 0, y: 4, z: 1, name: "top" }),
    Object.freeze({ x: 0, y: -4, z: 1, name: "base" }),
    Object.freeze({ x: -3, y: 0, z: 5, name: "face" }),
  ]);
  const nearest = (yaw, tilt) => project(stitches, yaw, tilt).at(-1).name;
  assert.equal(nearest(0, 0), "face");
  assert.equal(nearest(120, 90), "top");
  assert.equal(nearest(120, -90), "base");
  assert.equal(nearest(0, 360), "face");
  for (const angle of [0, 45, 90, 180, 270, 360]) {
    const turned = project(stitches, angle, angle / 2);
    assert.ok(Math.abs(modelRadius(turned) - modelRadius(stitches)) < 1e-9);
  }
});

const { pattern } = JSON.parse(await readFile(new URL("./fixtures/psyduck-body.json", import.meta.url)));
test("clustered shaping retains order, and stuffing stays between rounds", () => {
  const r = compile(pattern);
  assert.equal(r.program.split("\n")[9], "6sc,3sc2inc,6sc,3sc2inc,6sc");
  assert.ok(r.lines.includes("R13. FLO: 12 inc (24 sts)"));
  assert.ok(r.lines.indexOf("Stuff the head firmly.") < r.lines.findIndex((l) => l.startsWith("R13.")));
});
test("round totals alone cannot validate a pattern", () => {
  const p = structuredClone(pattern);
  p.rounds[2].groups[0].times = 2;
  assert.throws(() => compile(p), /R3: consumes 4 of 12/);
});
test("a color change inside a round starts at its exact stitch", () => {
  const p = structuredClone(pattern);
  p.yarns.push({ name: "Blue", hex: "#2981d3" });
  p.rounds[8].groups[0].ops[1].yarn = "Blue";
  const r = compile(p);
  assert.deepEqual(r.stitchColors[8].slice(5, 8), ["#ffde56", "#2981d3", "#2981d3"]);
});

import { draftPattern } from "./draft.js";
test("rough parts expand into count-checked, ordered stitch patterns", () => {
  const spec = { shape: "rounded", widest: 18, plainRounds: 2, yarn: "Cream", hex: "#eaceb6" };
  const counts = (shape) =>
    compile(
      draftPattern("Part", { ...spec, shape, plainRounds: shape === "disc" ? 0 : 2 }),
    ).pattern.rounds.map((r) => r.stitches);
  assert.deepEqual(counts("rounded"), [6, 12, 18, 18, 18, 12, 6]);
  assert.deepEqual(counts("open"), [6, 12, 18, 18, 18]);
  assert.deepEqual(counts("disc"), [6, 12, 18]);
});

import { palette, yarnSettings } from "./yarn.js";
import { roundRows } from "./booklet.js";
import { gaugeSchema } from "./pattern.js";
import { measure } from "./revisions.js";

test("standard Parfait Plush shades and swatches govern yarn and color changes", () => {
  assert.equal(palette.length, 35);
  assert.equal(new Set(palette.map((c) => c.name)).size, 35);
  assert.equal(palette.find((c) => c.name === "Spearmint").sku, "2186-24");
  const p = structuredClone(pattern);
  p.yarns[0].hex = "#000000";
  assert.equal(compile(p).stitchColors[0][0], "#ffde56");
  p.yarns[0].name = "Lagoon";
  assert.throws(() => compile(p));
  assert.equal(roughPiece.safeParse({ shape: "open", yarn: "Lagoon", widest: 12 }).success, false);
  for (const materials of ["Parfait Chunky", "Parfait XL", "DK yarn", "cotton yarn", "9 mm hook"]) {
    assert.throws(() => compile({ ...pattern, materials }));
  }
});
import { roughPiece } from "./draft.js";
test("the working swatch measures 13 stitches across and 12 rows high in four inches", () => {
  const { yarn, gauge } = yarnSettings();
  assert.equal(yarn.hookMm, 5.5);
  assert.equal(yarn.labelHookMm, 9);
  assert.equal(yarn.gaugeSource, "swatch");
  assert.equal(gaugeSchema.safeParse(yarn.labelGauge).success, false);
  assert.deepEqual(gaugeSchema.parse(gauge), { measured: true, stitchesPer4in: 13, roundsPer4in: 12 });
  const points = [{x: 0, y: 0, z: 0}, {x: 12, y: 11, z: 25}];
  assert.deepEqual(measure(points, gauge), { width: 4, height: 4, depth: 8 });
});
test("an explicit measurement takes priority over a design target and the Studio default", () => {
  const target = { stitchesPer4in: 10, roundsPer4in: 12 };
  const measured = { measured: true, stitchesPer4in: 11, roundsPer4in: 15 };
  assert.equal(yarnSettings(undefined, target).yarn.gaugeSource, "target");
  assert.deepEqual(yarnSettings(undefined, target).gauge, target);
  assert.equal(yarnSettings(measured, target).yarn.gaugeSource, "swatch");
  assert.deepEqual(yarnSettings(measured, target).gauge, measured);
  assert.equal(yarnSettings().gauge.stitchesPer4in, 13);
});
test("booklet ranges stop at notes and color changes, even at the same stitch count", () => {
  assert.deepEqual(
    roundRows([
      "R1. 6 sc (6 sts)",
      "R2. 6 sc (6 sts)",
      "Stuff here.",
      "R3. 6 sc (6 sts)",
      "R4. with Navy, 6 sc (6 sts)",
    ]),
    [
      { start: 1, end: 2, work: "6 sc", count: "6" },
      { note: "Stuff here." },
      { start: 3, end: 3, work: "6 sc", count: "6" },
      { start: 4, end: 4, work: "with Navy, 6 sc", count: "6" },
    ],
  );
});
