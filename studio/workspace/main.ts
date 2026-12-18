import "@angular/compiler";
import { Component, inject, ElementRef, Input, OnChanges, signal } from "@angular/core";
import { bootstrapApplication } from "@angular/platform-browser";

type Entry = {
  id: string;
  date: string;
  title: string;
  kind: string;
  project: string;
  piece: string;
  draft: boolean;
  parent?: string;
};
type Stitch = { x: number; y: number; z: number; color: string; size?: number; detail?: boolean };
type Revision = {
  ranges: { name: string; start: number; end: number }[];
  revision: string;
  points: Stitch[];
  lines: string[];
  warnings: string[];
  pattern: {
    title: string;
    piece: string;
    materials: string;
    finish: string;
    attribution?: string;
    yarns: { name: string; hex: string }[];
  };
  design?: { placements: { name: string }[] };
  estimates?: { width: number; height: number; depth: number };
};
const records = new Map<string, Promise<Revision>>();
function read(id: string) {
  if (!records.has(id))
    records.set(
      id,
      fetch("revision/" + id)
        .then((r) => {
          if (!r.ok) throw Error("Couldn’t open that revision.");
          return r.json();
        })
        .catch((error) => {
          records.delete(id);
          throw error;
        }),
    );
  return records.get(id)!;
}

@Component({
  selector: "stitch-view",
  template: '<canvas role="img" aria-label="Crochet stitch preview"></canvas>',
})
class StitchView implements OnChanges {
  @Input() id = "";
  @Input() angle = 0;
  @Input() zoom = 1;
  @Input() mini = false;
  @Input() extent = 0;
  @Input() focus = "";
  ranges: Revision["ranges"] = [];
  canvas!: HTMLCanvasElement;
  observer: ResizeObserver;
  points: Stitch[] = [];
  constructor() {
    this.observer = new ResizeObserver(() => this.paint());
    this.host = inject(ElementRef).nativeElement;
  }
  host: HTMLElement;
  ngAfterViewInit() {
    this.canvas = this.host.querySelector("canvas")!;
    this.observer.observe(this.host);
    this.paint();
  }
  ngOnDestroy() {
    this.observer.disconnect();
  }
  async ngOnChanges(changes: any) {
    if (changes.id) {
      this.points = [];
      this.paint();
      const id = this.id;
      try {
        const record = await read(id);
        if (id !== this.id) return;
        this.points = record.points;
        this.ranges = record.ranges;
      } catch {
        return;
      }
    }
    this.paint();
  }
  paint() {
    if (!this.canvas) return;
    const width = this.host.clientWidth,
      height = this.host.clientHeight;
    if (!width || !height) return;
    const ratio = Math.min(devicePixelRatio, 2);
    this.canvas.width = width * ratio;
    this.canvas.height = height * ratio;
    if (!this.points.length) return;
    const ctx = this.canvas.getContext("2d")!;
    const theta = (this.angle * Math.PI) / 180,
      cos = Math.cos(theta),
      sin = Math.sin(theta);
    const range = this.ranges.find((r) => r.name === this.focus);
    const sorted = this.points
      .map((p, i) => ({
        ...p,
        x: p.x * cos - p.z * sin,
        z: p.z * cos + p.x * sin,
        dim: range && (i < range.start || i >= range.end),
      }))
      .sort((a, b) => Number(b.dim) - Number(a.dim) || a.z - b.z);
    const radius = this.extent || modelRadius(this.points);
    const scale = (Math.min(width, height) * (this.mini ? 0.475 : 0.437) * this.zoom) / radius;
    ctx.setTransform(scale * ratio, 0, 0, -scale * ratio, (width * ratio) / 2, (height * ratio) / 2);
    for (const p of sorted) {
      ctx.globalAlpha = p.dim ? 0.035 : 1;
      const r = p.size ?? 0.72;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, r, p.detail ? r : r * 0.93, 0, 0, Math.PI * 2);
      ctx.fillStyle = p.color;
      ctx.fill();
      if (p.detail) continue;
      const darkness = Math.min(
        0.42,
        Math.max(0.025, 0.24 - (0.18 * p.z) / radius - (0.09 * p.y) / radius + (0.08 * p.x) / radius),
      );
      ctx.fillStyle = "rgba(19,12,27," + darkness + ")";
      ctx.fill();
      if (this.mini) continue;
      ctx.lineWidth = 0.047;
      ctx.strokeStyle = "rgba(40,24,44,.19)";
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(p.x - r * 0.63, p.y + r * 0.33);
      ctx.quadraticCurveTo(p.x, p.y - r * 0.84, p.x + r * 0.58, p.y + r * 0.39);
      ctx.strokeStyle = "rgba(255,255,255,.33)";
      ctx.lineWidth = 0.13;
      ctx.lineCap = "round";
      ctx.stroke();
    }
  }
}
function modelRadius(points: Stitch[]) {
  return points.reduce((radius, p) => Math.max(radius, Math.hypot(p.x, p.z) + 0.75, Math.abs(p.y) + 0.75), 1);
}
const dateFormat = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" });
const timeFormat = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit" });
const post = { method: "POST", headers: { "X-Studio": "1" } };

@Component({
  selector: "studio-app",
  imports: [StitchView],
  template: ` <div class="shell" [class.hasPattern]="patternOpen()">
    <aside>
      <div class="brand"><img src="simply-unwound.png" width="36" height="36" alt="" />Crochet Studio</div>
      <input
        class="search"
        type="search"
        placeholder="Search designs"
        aria-label="Search designs"
        (input)="query.set($any($event.target).value)"
      />
      <nav aria-label="Library filter">
        @for (f of ["All", "Plushes", "Pieces"]; track f) {
          <button [class.active]="filter() === f" (click)="filter.set(f)">{{ f }}</button>
        }
      </nav>
      <div class="projects">
        @for (item of projects(); track item.project) {
          <button class="project" [class.chosen]="current()?.project === item.project" (click)="choose(item)">
            <stitch-view [id]="item.id" [mini]="true" />
            <span
              ><b>{{ item.title }}</b
              ><small>{{ stamp(item) }} · {{ item.kind }}</small></span
            >
          </button>
        } @empty {
          <p class="muted">{{ items().length ? "No matches" : "Your designs will appear here." }}</p>
        }
      </div>
      <footer>
        <i [class.offline]="!online()"></i>{{ online() ? "Connected on this Mac" : "Reconnecting…" }}
      </footer>
    </aside>
    <main>
      @if (current(); as entry) {
        <header>
          <div class="titles">
            <h1>{{ entry.title }}</h1>
            <small
              >{{ entry.draft ? "Rough design · " : ""
              }}{{
                detail()?.design?.placements?.length
                  ? detail()?.design?.placements?.length + " pieces"
                  : entry.piece
              }}
              · {{ when(entry) }}</small
            >
          </div>
          <div class="actions">
            @if (history().length > 1) {
              <button (click)="compare()" [class.active]="other()">
                {{ other() ? "Done comparing" : "Compare" }}
              </button>
            }
            <button (click)="patternOpen.set(!patternOpen())" [class.active]="patternOpen()">Pattern</button>
            <button class="primary" (click)="print()" [disabled]="printing()">
              {{ printing() ? "Preparing…" : "Export PDF" }}
            </button>
          </div>
        </header>
        @if (error()) {
          <div role="alert">{{ error() }}</div>
        }
        @if (fresh()) {
          <button class="fresh" (click)="choose(items()[0])">
            Open new preview · {{ items()[0].title }}
          </button>
        }
        <div
          class="stage"
          (pointerdown)="begin($event)"
          (pointermove)="drag($event)"
          (pointerup)="held = false"
          (pointercancel)="held = false"
        >
          @if (other(); as side) {
            <div class="panel">
              <b>Version {{ version(side) }}</b
              ><stitch-view
                [id]="side.id"
                [focus]="focus()"
                [angle]="angle()"
                [zoom]="zoom()"
                [extent]="sharedRadius()"
              />
            </div>
          }
          <div class="panel">
            <b>Version {{ version(entry) }} · Selected</b>
            <stitch-view
              [id]="entry.id"
              [focus]="focus()"
              [angle]="angle()"
              [zoom]="zoom()"
              [extent]="sharedRadius()"
            />
          </div>
        </div>
        <div class="tools">
          @if (detail()?.ranges?.length) {
            <select aria-label="Focus on a piece" (change)="focusOn($any($event.target).value)">
              <option value="">Whole plush</option>
              @for (part of detail()?.ranges; track part.name) {
                <option [value]="part.name" [selected]="focus() === part.name">{{ part.name }}</option>
              }
            </select>
          }
          @if (detail()?.estimates || !detail()?.ranges?.length) {
            <span class="dimension">{{ dimensions() }}</span>
          }
          <div class="controls">
            <button aria-label="Zoom out" (click)="zoom.set(Math.max(0.45, zoom() - 0.2))">−</button>
            <button (click)="reset()" title="Reset view">{{ percent() }}%</button>
            <button aria-label="Zoom in" (click)="zoom.set(Math.min(3, zoom() + 0.2))">+</button>
          </div>
          <label
            >Rotate
            <input
              type="range"
              min="-180"
              max="180"
              [value]="angle()"
              (input)="angle.set(+$any($event.target).value)"
          /></label>
        </div>
        <section class="history">
          <div class="historyTitle">
            <h2>Versions</h2>
            <small>{{
              other()
                ? "Choose another version to compare with the selected one"
                : "Select a version to continue in ChatGPT"
            }}</small>
          </div>
          <div class="strip">
            @for (v of history(); track v.id) {
              <button
                [class.chosen]="v.id === entry.id"
                [class.paired]="other()?.id === v.id"
                (click)="pick(v)"
              >
                <stitch-view [id]="v.id" [mini]="true" />
                <span
                  ><b>Version {{ version(v) }}</b
                  ><small>{{ stamp(v) }}</small></span
                >
              </button>
            }
          </div>
        </section>
      } @else {
        <div class="empty">
          <img src="simply-unwound.png" width="96" height="96" alt="" />
          <h1>{{ ready() ? "Start with a design" : "Opening your library…" }}</h1>
          @if (ready()) {
            <p>Ask ChatGPT to preview a plush with Crochet Studio. Each saved version will appear here.</p>
            @if (connect) {
              <button class="primary" (click)="connect.postMessage('setup')">Connect ChatGPT…</button>
            }
          }
          @if (error()) {
            <p role="alert">{{ error() }}</p>
          }
        </div>
      }
    </main>
    @if (patternOpen() && detail(); as r) {
      <article>
        <div class="historyTitle">
          <h2>Written pattern</h2>
          <button (click)="patternOpen.set(false)" aria-label="Close pattern">×</button>
        </div>
        <h3>{{ r.pattern.title }}</h3>
        <p>{{ r.pattern.attribution }}</p>
        <p>{{ r.pattern.materials }}</p>
        @for (y of r.pattern.yarns; track y.name) {
          <span class="swatch"><i [style.background]="y.hex"></i>{{ y.name }}</span>
        }
        <h3>{{ r.pattern.piece }}</h3>
        @for (line of r.lines; track $index) {
          <p>{{ line }}</p>
        }
        <h3>Finishing</h3>
        <p>{{ r.pattern.finish }}</p>
        @for (note of r.warnings; track note) {
          <p class="muted">{{ note }}</p>
        }
      </article>
    }
  </div>`,
})
class Studio {
  connect = (window as any).webkit?.messageHandlers?.connect;
  focus = signal("");
  items = signal<Entry[]>([]);
  current = signal<Entry | null>(null);
  other = signal<Entry | null>(null);
  detail = signal<Revision | null>(null);
  sharedRadius = signal(0);
  error = signal("");
  query = signal("");
  filter = signal("All");
  online = signal(false);
  printing = signal(false);
  patternOpen = signal(false);
  ready = signal(false);
  fresh = signal(false);
  angle = signal(0);
  zoom = signal(1);
  held = false;
  lastX = 0;
  selection = Promise.resolve();

  async ngOnInit() {
    try {
      const response = await fetch("library");
      const { items, selected, focus } = await response.json();
      this.items.set(items);
      const initial = items.find((v: Entry) => v.id === selected) ?? items[0];
      if (initial) {
        this.choose(initial, focus);
        this.fresh.set(initial.id !== items[0].id && items[0].parent === initial.id);
      }
      const stream = new EventSource("events");
      stream.onopen = () => this.online.set(true);
      stream.onerror = () => this.online.set(false);
      stream.onmessage = (event) => {
        const next: Entry[] = JSON.parse(event.data);
        const previous = this.items();
        this.items.set(next);
        if (!next.length) {
          this.current.set(null);
          this.detail.set(null);
          return;
        }
        if (!next.some((v) => v.id === this.current()?.id)) {
          this.choose(next[0]);
          return;
        }
        if (next[0].id === previous[0]?.id) return;
        if (
          !this.other() &&
          !this.patternOpen() &&
          (this.current()?.id === previous[0]?.id || this.current()?.id === next[0].parent)
        ) {
          this.choose(next[0]);
        } else this.fresh.set(true);
      };
    } catch {
      this.error.set("Couldn’t open your library. Quit and reopen Crochet Studio.");
    }
    this.ready.set(true);
  }
  projects() {
    const seen = new Set<string>();
    return this.items().filter((v) => {
      if (seen.has(v.project)) return false;
      seen.add(v.project);
      return (
        (this.filter() === "All" || v.kind === (this.filter() === "Pieces" ? "Piece" : "Assembly")) &&
        (v.title + " " + v.piece).toLowerCase().includes(this.query().toLowerCase())
      );
    });
  }
  history() {
    return this.items().filter((v) => v.project === this.current()?.project);
  }
  version(v: Entry) {
    const list = this.history();
    return list.length - list.findIndex((x) => x.id === v.id);
  }
  stamp(v: Entry) {
    return dateFormat.format(new Date(v.date));
  }
  when(v: Entry) {
    return this.stamp(v) + " at " + timeFormat.format(new Date(v.date));
  }
  percent() {
    return Math.round(100 * this.zoom());
  }
  dimensions() {
    const e = this.detail()?.estimates;
    return e ? "Approx. " + [e.width, e.height, e.depth].join(" × ") + " in" : "Drag to rotate";
  }
  reset() {
    this.angle.set(0);
    this.zoom.set(1);
  }
  choose(v: Entry, focus = "") {
    this.other.set(null);
    this.sharedRadius.set(0);
    this.error.set("");
    this.detail.set(null);
    if (v.project !== this.current()?.project) this.reset();
    this.current.set(v);
    this.fresh.set(false);
    this.focusOn(focus);
    read(v.id)
      .then((r) => {
        if (this.current()?.id === v.id) this.detail.set(r);
      })
      .catch((e) => this.error.set(e.message));
  }
  focusOn(name: string) {
    const v = this.current()!;
    this.focus.set(name);
    this.selection = this.selection
      .then(async () => {
        if (this.current()?.id !== v.id) return;
        const result = await fetch("select/" + v.id + "?focus=" + encodeURIComponent(name), post);
        if (!result.ok) throw Error();
      })
      .catch(() => this.error.set("Couldn’t share this selection with ChatGPT."));
  }
  pick(v: Entry) {
    if (!this.other()) this.choose(v);
    else if (v.id !== this.current()?.id) this.pair(v);
  }
  compare() {
    if (this.other()) {
      this.other.set(null);
      this.sharedRadius.set(0);
      return;
    }
    const alternative = this.history().find((v) => v.id !== this.current()?.id);
    if (alternative) this.pair(alternative);
  }
  async pair(v: Entry) {
    this.other.set(v);
    const selected = this.current()!;
    const [a, b] = await Promise.all([read(v.id), read(selected.id)]);
    if (this.other()?.id === v.id)
      this.sharedRadius.set(Math.max(modelRadius(a.points), modelRadius(b.points)));
  }
  begin(e: PointerEvent) {
    this.held = true;
    this.lastX = e.clientX;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }
  drag(e: PointerEvent) {
    if (!this.held) return;
    this.angle.set(((this.angle() + (e.clientX - this.lastX) * 0.65 + 540) % 360) - 180);
    this.lastX = e.clientX;
  }
  async print() {
    const id = this.current()!.id;
    this.printing.set(true);
    try {
      const res = await fetch("pdf/" + id, post);
      if (!res.ok) throw Error();
      if ((window as any).webkit?.messageHandlers?.pdf) {
        (window as any).webkit.messageHandlers.pdf.postMessage(id);
      } else {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(await res.blob());
        a.download = "Crochet Studio " + id.slice(0, 8) + ".pdf";
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 30000);
      }
    } catch {
      this.error.set("Couldn’t export the PDF. Check that Google Chrome is installed.");
    } finally {
      this.printing.set(false);
    }
  }
}
bootstrapApplication(Studio).catch((error) => {
  document.body.textContent = "Couldn’t open Crochet Studio.";
  console.error(error);
});
