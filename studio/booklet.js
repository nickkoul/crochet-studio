import { readFile } from "node:fs/promises";
import { colorFor } from "./yarn.js";
import { draftPattern } from "./draft.js";

const esc = (s) =>
  String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const dot = (hex) => (/^#[a-f\d]{6}$/i.test(hex) ? `<i class="dot" style="background:${hex}"></i>` : "");
const num = (n) => String(n).padStart(2, "0");
const paragraphs = (text) =>
  String(text || "")
    .split("\n")
    .filter(Boolean)
    .map((t) => `<p>${esc(t)}</p>`)
    .join("");

// Print the saved instructions, including notes between rounds. Never infer
// operations from stitch totals. Merge only identical adjacent rounds.
export function roundRows(lines) {
  const rows = [];
  for (const line of lines) {
    const round = /^R(\d+)\. (.*) \((\d+) sts\)$/.exec(line);
    const last = rows.at(-1);
    if (!round) {
      rows.push({ note: line });
      continue;
    }
    const [, index, work, count] = round;
    if (last?.work === work && last.count === count && last.end + 1 === Number(index)) last.end++;
    else rows.push({ start: Number(index), end: Number(index), work, count });
  }
  return rows;
}

async function partsFor(r, load) {
  if (!r.design)
    return [
      {
        name: r.pattern.piece,
        count: 1,
        lines: r.lines,
        finish: r.pattern.finish,
        start: r.pattern.yarns[0].name,
      },
    ];
  let offset = 0;
  const parts = [];
  for (const { key, source } of r.design.pieces) {
    const pattern =
      typeof source === "string"
        ? (await load(source).catch(() => null))?.pattern
        : source.rough
          ? draftPattern(key, source.rough)
          : source;
    if (!pattern?.rounds) return null;
    const end = offset + 1 + pattern.rounds.reduce((n, x) => n + 1 + Number(!!x.after), 0);
    const count = r.design.placements.filter((p) => p.piece === key).length;
    parts.push({
      key,
      stitches: pattern.rounds.reduce((n, round) => n + round.stitches, 0),
      name: pattern.piece,
      count,
      lines: r.lines.slice(offset + 1, end),
      finish: r.lines[end],
      start: pattern.yarns[0].name,
    });
    offset = end + 1;
  }
  return offset === r.lines.length ? parts : null;
}

function pieceCard(part, colors) {
  let band = 0;
  const rows = roundRows(part.lines).map((row) => {
    if (row.note !== undefined) return `<p class="note">${esc(row.note)}</p>`;
    const label = row.start === row.end ? row.start : row.start + "-" + row.end;
    const instruction =
      row.start === 1 && !row.work.includes("with ") ? "with " + part.start + ", " + row.work : row.work;
    const work = esc(instruction).replace(/with ([^,]+), /g, (s, name) =>
      colors.has(name) ? dot(colors.get(name)) + name + " · " : s,
    );
    return `<div class="row ${band++ % 2 ? "" : "alt"}"><b>${label}</b><span>${work}</span><b>${row.count}</b></div>`;
  });
  return {
    title: esc(part.name) + ` <em>/ make ${part.count}</em>`,
    rows: [...rows, `<p class="finish">${esc(part.finish)}</p>`],
  };
}

function stepsFor(r, parts) {
  const groups = new Map();
  let offset = 0;
  for (const p of r.design?.placements || []) {
    const text = [
      p.join || "Provisional attachment. Pin and check placement.",
      ...(p.marks || []).map((m) => m.instruction),
    ];
    const counts = new Map();
    for (const note of text.slice(1)) counts.set(note, (counts.get(note) || 0) + 1);
    const notes = [text[0], ...[...counts].map(([s, n]) => (n > 1 ? s + " (×" + n + " per piece)" : s))];
    const key = JSON.stringify([p.piece, notes]);
    if (!groups.has(key)) groups.set(key, { names: [], notes, ranges: [] });
    groups.get(key).names.push(p.name);
    if (parts) {
      const start = offset;
      offset += parts.find((part) => part.key === p.piece).stitches;
      while (r.points[offset]?.detail) offset++;
      groups.get(key).ranges.push([start, offset]);
    }
  }
  return [...groups.values()].map(({ names, notes, ranges }, i) => ({
    ranges,
    title: `<strong>${num(i + 1)}</strong>${esc(names.join(" + "))}`,
    rows: notes.map((note) => `<p>${esc(note)}</p>`),
  }));
}

function templateTiles(r) {
  const tiles = [];
  const measured = ["swatch", "target"].includes(r.yarn?.gaugeSource);
  for (const t of r.design?.guide?.templates || []) {
    const w = (t.stitches * 384) / r.gauge.stitchesPer4in,
      h = (t.rounds * 384) / r.gauge.roundsPer4in;
    const scale = Math.min(1, (measured ? 660 : 194) / w, (measured ? 570 : 185) / h);
    const shapes = {
      oval: '<ellipse cx="50" cy="50" rx="49" ry="49"/>',
      leaf: '<path d="M1 86 Q30 0 99 14 Q72 100 1 86 Z"/>',
      shield: '<path d="M1 1 H99 L92 68 L50 99 L8 68 Z"/>',
      rectangle: '<rect x="1" y="1" width="98" height="98"/>',
      triangle: '<path d="M1 99 L50 1 L99 99 Z"/>',
    };
    let guides = "";
    for (let i = 0; i < (t.chevrons || 0); i++) {
      const y = 12 + (54 * (i + 0.5)) / t.chevrons;
      guides += `<path d="M19 ${y + 7} L50 ${y} L81 ${y + 7}" stroke="#b53345" stroke-dasharray="4 2" fill="none"/>`;
    }
    tiles.push(`<figure class="tile"><svg width="${w * scale}" height="${h * scale}" viewBox="0.6 0.6 98.8 98.8" preserveAspectRatio="none"><g fill="${esc(t.color)}" stroke="#223646" stroke-width="0.8">${shapes[t.shape]}${guides}</g></svg>
    <figcaption>${esc(t.name)} × ${t.count}${t.mirror ? " · mirror pairs" : ""}</figcaption>
    <p>${t.stitches} sts × ${t.rounds} rounds<br>${measured && scale === 1 ? "Actual size" : measured ? "Reduced diagram · " + (w / 96).toFixed(2) + " × " + (h / 96).toFixed(2) + " in" : "Fit to your piece"}</p></figure>`);
  }
  return tiles;
}

export async function printBooklet(page, r, load) {
  const css = await readFile(new URL("print.css", import.meta.url), "utf8");
  const { design, pattern: p, yarn, gauge, estimates } = r;
  const guide = design?.guide;
  const title = esc(design?.title || p.title);
  const kit = yarn ? yarn.name + " · " + yarn.hookMm + " mm" : "Original materials";
  const label = yarn?.gaugeSource === "label",
    target = yarn?.gaugeSource === "target";
  const gaugeText = gauge
    ? `${gauge.stitchesPer4in} sc × ${gauge.roundsPer4in} rows per 4 × 4 in`
    : "Gauge was not recorded.";
  const size = estimates
    ? [estimates.width, estimates.height, estimates.depth].join(" × ") + " in"
    : "Check with a swatch";
  const colors = new Map(p.yarns.map((y) => [esc(y.name), y.hex]));
  const countByColor = new Map();
  for (const point of r.points)
    if (!point.detail) countByColor.set(point.color, (countByColor.get(point.color) || 0) + 1);
  const swatches = p.yarns
    .map((y) => {
      const sku = yarn ? colorFor(y.name)?.sku : null;
      const count = countByColor.get(y.hex);
      return `<span>${dot(y.hex)}<div>${esc(y.name)}<b>${sku || ""}${count ? " · " + count.toLocaleString("en-US") + " sts" : ""}</b></div></span>`;
    })
    .join("");
  const total = design?.placements.length ?? 1;
  const pieces = await partsFor(r, load);
  const checklist = pieces?.map((p) => `<div><span></span>${esc(p.name.split(",")[0])} × ${p.count}</div>`);
  const half = Math.ceil((checklist?.length ?? 0) / 2);
  const cover = `<div class="hero"><canvas data-angle="0"></canvas>
    ${checklist?.length >= 3 ? `<div class="checks">${checklist.slice(0, half).join("")}</div><div class="checks">${checklist.slice(half).join("")}</div>` : ""}</div>
    <figcaption>Front view · saved stitch layout · ${r.revision.slice(0, 8)}</figcaption>
    <div class="meta"><div><b>Skill</b>${esc(guide?.skill || "See techniques")}</div><div><b>${label ? "9 mm label reference" : target ? "At target gauge" : "Estimated size"} · W × H × D</b>${size}</div><div><b>Construction</b>${total} ${total === 1 ? "piece" : "pieces"} · ${[...countByColor.values()].reduce((a, b) => a + b, 0).toLocaleString("en-US")} sts</div></div>
    <div class="columns"><div><h2>Yarn & tools</h2>${yarn ? `<p><b>${kit} hook</b><br>${yarn.weight} · ${yarn.fiber}<br>${yarn.skein} per skein</p>` : ""}
    <div class="swatches">${swatches}</div>
    ${yarn ? '<p class="info">Shop by shade number. Swatches are approximate. Stitch totals exclude sewing and embroidery.</p>' : ""}
    </div><div><h2>Gauge & fit</h2>
    <p>${target ? `<b>Target only · ${gaugeText}.</b> The size above assumes you meet this target.` : label ? `Use the <b>${yarn.hookMm} mm hook</b> for this plush. Premier’s label uses ${yarn.labelHookMm} mm (${gaugeText}). The reference above does not predict the finished size with your smaller hook.` : yarn?.gaugeSource === "swatch" ? `<b>Swatch · ${esc(gaugeText)}.</b> Your tension and stuffing can change the finished size.` : esc(gaugeText)}</p>
    <p>Make a firm swatch in single crochet. Count stitches and rows across the middle 4 inches. Check that stuffing stays hidden when the fabric stretches.</p>
    ${label ? '<p class="info">For a better estimate, multiply the reference width and depth by 7 ÷ your stitch count, and height by 8.5 ÷ your row count.</p>' : ""}
    </div></div>`;
  const basics = `<div class="columns intro"><div><h2>Before round 1</h2>
  <p>Work continuous spirals through both loops unless directed otherwise. Mark the first stitch. Repeat a range on every round shown. Check the total at the end of each round.</p>
  <p>Switch colors on the last pull-through of the previous stitch. Leave a long tail for sewing each open edge.</p></div>
  <div class="key">${[
    ["MR", "Magic ring. Pull the center tight."],
    ["sc", "Single crochet in the next stitch."],
    ["inc", "Make 2 sc in the same stitch."],
    ["dec", "Join the next 2 stitches with one sc. For an invisible decrease, use the front loops."],
    ["FLO", "Work in front loops only."],
    ["× n", "Repeat the group n times."],
    ["sts", "Stitches after the round."],
  ]
    .map(([a, b]) => `<p><b>${a}</b>${b}</p>`)
    .join("")}</div></div>`;
  const cards = pieces
    ? pieces.map((p) => pieceCard(p, colors))
    : [{ title: "Saved rounds", rows: r.lines.map((l) => `<p>${esc(l)}</p>`) }];
  const steps = stepsFor(r, pieces);
  const mainRounds = design?.pieces[0]?.source?.rounds;
  const widest = mainRounds?.reduce((a, b) => (a.stitches > b.stitches ? a : b));
  const check =
    widest && gauge && !label
      ? `<p class="info">Before stuffing, check ${esc(design.pieces[0].source.piece.split(",")[0])} at R${mainRounds.indexOf(widest) + 1}. At ${target ? "target" : "swatch"} gauge, ${widest.stitches} sts should measure about ${((widest.stitches * 4) / gauge.stitchesPer4in).toFixed(1)} in around.</p>`
      : "";
  const supplies = paragraphs(p.materials) + paragraphs(p.attribution);
  const views = `<div class="views">${[0, 90, 180].map((angle, i) => `<figure><canvas data-angle="${angle}"></canvas><figcaption>${["Front", "Side", "Back"][i]}</figcaption></figure>`).join("")}</div>`;
  await page.setContent(
    `<!doctype html><meta charset=utf-8><title>${title} | Crochet Studio</title><style>${css}</style>`,
  );
  await page.evaluate(paginate, {
    title,
    kit,
    cover,
    basics,
    cards,
    steps,
    supplies,
    views,
    check,
    tiles: templateTiles(r),
    description: esc(
      guide?.summary ||
        (design
          ? "Work each piece separately, then pin and sew the assembly."
          : "Work from the magic ring in continuous rounds."),
    ),
    draft: !!design?.draft,
    label,
    target,
    revision: r.revision,
    points: r.points,
    plush: !!yarn,
  });
}

// Layout in the same browser and fonts that print the pages. Measure before
// breaking a table and repeat the header when a piece needs another column.
function paginate(data) {
  const { title, kit, description, cover, basics, cards, steps, supplies, views, tiles, points } = data;
  const element = (tag, cls, html = "") => {
    const el = document.createElement(tag);
    el.className = cls;
    el.innerHTML = html;
    return el;
  };
  const pages = [];
  function page(section, heading, sub, cls = "") {
    const sheet = element(
      "section",
      "sheet " + cls,
      `<header><span>Crochet Studio &nbsp; / &nbsp; ${section}</span><span>${kit}</span></header>
      <h1>${heading}</h1><div class="subtitle">${sub}</div>
      <footer><span>US terms · ${data.revision.slice(0, 8)}</span><span>${data.draft ? "Draft · check joins" : "Counts checked"} · not test-crocheted</span><b></b></footer>`,
    );
    document.body.append(sheet);
    pages.push(sheet);
    return sheet;
  }
  const add = (sheet, el) => sheet.lastElementChild.before(el);
  const fits = (sheet) =>
    sheet.scrollHeight <= sheet.clientHeight &&
    sheet.lastElementChild.getBoundingClientRect().bottom <= sheet.getBoundingClientRect().bottom - 30;
  const front = page("Amigurumi", title, description, "cover");
  front.lastElementChild.insertAdjacentHTML("beforebegin", cover);
  if (data.check) front.querySelector(".columns>div:last-child").insertAdjacentHTML("beforeend", data.check);
  const materials = element("div", "supplies", supplies);
  front.querySelector(".columns>div").append(materials);
  const extras = [];
  if (!fits(front)) {
    materials.remove();
    extras.push({ title: "Additional materials", rows: [...materials.children].map((p) => p.outerHTML) });
  }
  const hero = front.querySelector(".hero");
  if (hero.querySelector(".checks")) {
    if ([...hero.querySelectorAll(".checks")].some((c) => c.offsetHeight > hero.clientHeight - 8)) {
      hero.querySelectorAll(".checks").forEach((c) => c.remove());
    } else hero.classList.add("checked");
  }
  if (!fits(front)) {
    const palette = front.querySelector(".swatches");
    palette.remove();
    extras.unshift({
      title: "Shade list",
      rows: [...palette.children].map((p) => `<div class="swatches">${p.outerHTML}</div>`),
    });
  }
  function flow(items, assembly) {
    const pieces = !assembly;
    let sheet,
      columns,
      column,
      first = true;
    function next() {
      if (columns && column === columns.firstElementChild) {
        column = columns.lastElementChild;
        return;
      }
      const name = assembly ? "Assembly & finishing" : first ? "Working the rounds" : "Piece instructions";
      sheet = page(
        assembly ? "Finishing" : "Stitch guide",
        name,
        assembly
          ? "Pin first. Check the pose from the front and side before sewing."
          : "Read the notes at each round before continuing.",
      );
      if (first) sheet.lastElementChild.insertAdjacentHTML("beforebegin", assembly ? views : basics);
      columns = element("div", "columns", "<div></div><div></div>");
      add(sheet, columns);
      column = columns.firstElementChild;
      first = false;
    }
    next();
    for (const item of items) {
      const table = pieces && !extras.includes(item);
      const header = table ? '<div class="cap"><b>Rnd</b><b>Work</b><b>Sts</b></div>' : "";
      function block(cont) {
        const tag = assembly ? "h3" : "h2";
        return element(
          "div",
          assembly ? "step" : "part",
          `<${tag}>${item.title}${cont ? " (cont.)" : ""}</${tag}>${header}`,
        );
      }
      let card = block(false);
      column.append(card);
      card.insertAdjacentHTML("beforeend", item.rows.join(""));
      if (fits(sheet)) continue;
      card.remove();
      if (column.children.length || columns.previousElementSibling.matches(".intro,.views")) next();
      column.append(card);
      if (fits(sheet)) continue;
      card.remove();
      card = block(false);
      column.append(card);
      const queue = item.rows.slice();
      while (queue.length) {
        const row = queue.shift();
        card.insertAdjacentHTML("beforeend", row);
        if (fits(sheet)) continue;
        const el = card.lastElementChild;
        el.remove();
        if (card.children.length > (table ? 2 : 1)) {
          next();
          card = block(true);
          column.append(card);
          queue.unshift(row);
        } else {
          const text = el.querySelector("span") || el;
          const value = text.textContent;
          if (value.length < 4) throw Error("Could not fit a pattern row.");
          const half = Math.ceil(value.length / 2);
          text.textContent = value.slice(half);
          queue.unshift(el.outerHTML);
          text.textContent = value.slice(0, half);
          queue.unshift(el.outerHTML);
        }
      }
    }
  }
  flow([...extras, ...cards], false);
  if (data.plush) {
    const current = pages.at(-1);
    const right = current.querySelector(".columns:last-of-type>div:last-child");
    const box = element(
      "div",
      "callout",
      `<h3>Plan your yarn</h3>
      <p>Make a sample with your 5.5 mm hook. Weigh 100 single crochets without the starting chain or tails.</p>
      <p>For each color, multiply its stitch total on the cover by the sample weight and divide by 100. Allow extra for shaping, joins, embroidery and tails. Each skein weighs 200 g.</p>
      <p class="info">100 sc &nbsp; ______ g &nbsp; &nbsp; &nbsp; Hook &nbsp; 5.5 mm</p>
      <p class="info">4 in &nbsp; ______ sc &nbsp; × &nbsp; ______ rows</p>`,
    );
    right.append(box);
    if (!fits(current)) box.remove();
  }
  if (steps.length) flow(steps, true);
  const trailing = pages.at(-1).querySelector(".columns:last-of-type>div:last-child");
  let combined = false;
  if (tiles.length && data.label && trailing && !trailing.children.length) {
    const guide = element(
      "div",
      "compact",
      '<h2>Felt cutting guide</h2><p>Size diagrams only. Count the width in stitches and height in rounds on the stuffed piece. Fit paper shapes first. Dashed lines mark embroidery.</p><div class="tiles">' +
        tiles.join("") +
        "</div>",
    );
    trailing.append(guide);
    combined = fits(pages.at(-1));
    if (!combined) guide.remove();
  }
  if (tiles.length && !combined) {
    let sheet, grid;
    for (const tile of tiles) {
      if (!grid) {
        sheet = page(
          "Finishing",
          "Felt cutting guide",
          data.label
            ? "Sizing diagrams only. Measure the stuffed piece before cutting."
            : data.target
              ? "At target gauge only. Print at 100% and check the one-inch square."
              : "Print at 100%. Check the one-inch square before cutting.",
        );
        add(
          sheet,
          element(
            "div",
            "intro",
            "<p>Count the marked width in stitches and height in rounds on the actual fabric. Trace each shape on paper first, pin it in place and adjust the edges. Sew the felt with matching thread. Dashed lines mark embroidery.</p>",
          ),
        );
        grid = element("div", "tiles");
        add(sheet, grid);
      }
      grid.insertAdjacentHTML("beforeend", tile);
      if (!fits(sheet)) {
        const last = grid.lastElementChild;
        last.remove();
        sheet = page(
          "Finishing",
          "Felt cutting guide",
          "Check the size against your crochet before cutting.",
        );
        grid = element("div", "tiles");
        add(sheet, grid);
        grid.append(last);
      }
    }
    if (!data.label) {
      grid.insertAdjacentHTML(
        "beforeend",
        '<figure class="tile"><div class="calibration">1 inch</div><figcaption>Test square</figcaption></figure>',
      );
      if (!fits(sheet)) {
        const square = grid.lastElementChild;
        square.remove();
        add(
          page("Finishing", "Print check", "Print the templates at 100% on the same printer settings."),
          square,
        );
      }
    }
  }
  const highlights = [];
  if (steps.length && trailing && !trailing.children.length && !combined) {
    const sheet = trailing.closest(".sheet");
    const numbers = [...sheet.querySelectorAll(".step strong")].map((n) => Number(n.textContent));
    for (const n of numbers) highlights.push(...steps[n - 1].ranges);
    if (highlights.length) {
      const inset = element(
        "div",
        "inset",
        `<h2>Placement check</h2>
        <p>The pieces in steps ${numbers.join(", ")} are shown in color. Pin them first and check both sides.</p>
        <figure><canvas data-angle="30" data-highlight></canvas><figcaption>Front three-quarter view</figcaption></figure>
        <figure><canvas data-angle="155" data-highlight></canvas><figcaption>Back three-quarter view</figcaption></figure>`,
      );
      trailing.append(inset);
      if (!fits(sheet)) inset.remove();
    }
  }
  for (const [i, sheet] of pages.entries()) {
    sheet.querySelector("footer b").textContent =
      String(i + 1).padStart(2, "0") + " / " + String(pages.length).padStart(2, "0");
    if (!fits(sheet) || sheet.scrollWidth > sheet.clientWidth)
      throw Error("Pattern overflow on page " + (i + 1));
  }
  // Project the saved coordinates for print. Correct for off-center assemblies.
  for (const canvas of document.querySelectorAll("canvas")) {
    const angle = (Number(canvas.dataset.angle) * Math.PI) / 180;
    const c = Math.cos(angle),
      s = Math.sin(angle);
    const show = canvas.hasAttribute("data-highlight");
    const pts = points
      .map((p, i) => ({
        ...p,
        x: p.x * c - p.z * s,
        y: -p.y,
        z: p.z * c + p.x * s,
        muted: show && !highlights.some(([start, end]) => i >= start && i < end),
      }))
      .sort((a, b) => a.z - b.z);
    const [x, y] = ["x", "y"].map((k) => {
      let min = Infinity,
        max = -Infinity;
      for (const p of pts) {
        min = Math.min(min, p[k] - 0.85);
        max = Math.max(max, p[k] + 0.85);
      }
      return { mid: (min + max) / 2, size: max - min };
    });
    const w = (canvas.width = canvas.clientWidth * 3),
      h = (canvas.height = canvas.clientHeight * 3);
    const scale = Math.min(w / x.size, h / y.size) * 0.95;
    const ctx = canvas.getContext("2d");
    ctx.setTransform(scale, 0, 0, scale, w / 2 - scale * x.mid, h / 2 - scale * y.mid);
    for (const p of pts) {
      const r = p.size ?? 0.72;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, r, p.detail ? r : r * 0.92, 0, 0, Math.PI * 2);
      ctx.fillStyle = p.muted ? "#e5ebec" : p.color;
      ctx.fill();
      if (p.muted) continue;
      if (p.detail) continue;
      ctx.fillStyle = "rgba(19,12,27," + Math.max(0.02, Math.min(0.4, 0.19 - (0.36 * p.z) / x.size)) + ")";
      ctx.fill();
      ctx.lineWidth = 0.05;
      ctx.strokeStyle = "#28182c33";
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(p.x - r * 0.65, p.y - r * 0.3);
      ctx.quadraticCurveTo(p.x, p.y + r * 0.78, p.x + r * 0.58, p.y - r * 0.35);
      ctx.lineWidth = 0.12;
      ctx.strokeStyle = "#ffffff66";
      ctx.stroke();
    }
  }
}
