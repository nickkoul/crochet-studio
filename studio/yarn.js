import { z } from "zod";

// Premier's solid Parfait Plush line, in shade-number order.
// https://www.premieryarns.com/products/parfplush
// Screen approximations only. Shade numbers identify the yarn for purchase.
const colors = [
  ["White", "fffdf9"],
  ["Cream", "f7e8ce"],
  ["Pale Gray", "cac9ca"],
  ["Seal", "66646a"],
  ["Black", "232126"],
  ["Toffee", "b7825c"],
  ["Chocolate", "674135"],
  ["Poppy", "e52f36"],
  ["Ruby", "a41e38"],
  ["Hot Pink", "eb3982"],
  ["Cotton Candy", "f492c0"],
  ["Grapefruit", "f16c76"],
  ["Light Pink", "facad6"],
  ["Shell", "f3b9a3"],
  ["Carrot", "ed702c"],
  ["Rust", "b35131"],
  ["Mustard", "d99a26"],
  ["Summer Squash", "ffbe45"],
  ["Yellow", "ffde56"],
  ["Mint", "afe4d0"],
  ["Sage", "92ac92"],
  ["Evergreen", "245e49"],
  ["Teal", "127b81"],
  ["Spearmint", "57c9c1"],
  ["Navy", "293659"],
  ["French Blue", "4c79a9"],
  ["Blue", "2981d3"],
  ["Forget Me Not", "a4cdeb"],
  ["Lilac", "bca5d8"],
  ["Iris", "784497"],
  ["Bubblegum", "fa71a5"],
  ["Chartreuse", "bada4c"],
  ["Tangerine", "ff9234"],
  ["Teddy Bear", "d1ab82"],
  ["Seaweed Salad", "768542"],
];
export const palette = colors.map(([name, value], i) => ({
  name,
  hex: "#" + value,
  sku: "2186-" + String(i + 1).padStart(2, "0"),
}));
export const shade = z.enum(palette.map((c) => c.name));
export const colorFor = (name) => palette.find((c) => c.name === name);
export const labelGauge = { stitchesPer4in: 7, roundsPer4in: 8.5 };
// Measured on a 4 × 4 inch single crochet swatch with the Studio hook.
export const defaultGauge = { measured: true, stitchesPer4in: 13, roundsPer4in: 12 };
export const yarn = {
  name: "Premier Parfait Plush",
  line: "2186",
  weight: "#6 Super Bulky",
  fiber: "100% polyester",
  skein: "200 g / 174 yd / 160 m",
  hookMm: 5.5,
  defaultGauge,
  labelHookMm: 9,
  labelGauge,
  source: "https://www.premieryarns.com/products/parfplush",
};
export const yarnInstructions =
  "Use a 5.5 mm hook with only Premier Parfait Plush 2186, #6 super bulky chenille, 200 g / 174 yd. Choose only these yarn colors: " +
  palette.map((c) => c.name).join(", ") +
  ". Omit hex for yarn. Use felt or floss for very small details. " +
  `Plan stitch counts and spacing with Studio's measured 5.5 mm reference swatch: ${defaultGauge.stitchesPer4in} sc across and ${defaultGauge.roundsPer4in} rows high per 4 × 4 inches. ` +
  "Use stitches for circumference and rows for height. Omit gauge and targetGauge to use this default. Preserve a project's custom measured gauge unless asked to change it. Only override gauge with an actual swatch in this yarn and hook. Never size from the 9 mm label gauge. Finished dimensions are estimates. Use get_yarn for shade numbers.";
export function yarnSettings(input, target) {
  const gauge = input ?? target ?? defaultGauge;
  return { yarn: { ...yarn, gaugeSource: gauge.measured ? "swatch" : "target" }, gauge };
}
export const supplies = z
  .string()
  .trim()
  .min(1)
  .max(2000)
  .describe(
    "Additional supplies such as stuffing, felt and embroidery floss. Omit yarn and hook specifications. Studio supplies the fixed Premier Parfait Plush profile.",
  )
  .refine(
    (s) =>
      !/(?:\b(?:dk|worsted|aran|fingering|sport weight|cotton yarn|acrylic yarn|parfait\s*(?:chunky|xl))\b|\d+(?:\.\d+)?\s*mm\s*(?:crochet\s+)?hook)/i.test(
        s.replace(/\b5\.5\s*mm\s*(?:crochet\s+)?hook/gi, ""),
      ),
    "Use Premier Parfait Plush only. List additional tools and notions without another yarn or hook size. Studio uses a 5.5 mm hook.",
  );
