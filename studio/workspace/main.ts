import "@angular/compiler";
import { Component, inject, ElementRef, Input, OnChanges, signal } from "@angular/core";
import { bootstrapApplication } from "@angular/platform-browser";

type Entry = {
  id: string;
  date: string;
  title: string;
  kind: string;
  count?: number;
  project: string;
  piece: string;
  draft: boolean;
  parent?: string;
};
type Stitch = { x: number; y: number; z: number; color: string; size?: number; detail?: boolean };
type Revision = {
  yarn?: { gaugeSource: string };
  gauge?: { stitchesPer4in: number; roundsPer4in: number };
  ranges: { name: string; start: number; end: number; lines: string[] }[];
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
  design?: { placements: { name: string; join?: string; marks: { instruction: string }[] }[] };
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
  record?: Revision;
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
      this.record = undefined;
      this.points = [];
      this.paint();
      const id = this.id;
      try {
        const record = await read(id);
        if (id !== this.id) return;
        this.record = record;
      } catch {
        return;
      }
    }
    if (this.record && (changes.id || changes.focus)) this.points = viewPoints(this.record, this.focus);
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
    const ctx = this.canvas.getContext("2d")!;
    if (!this.points.length) {
      if (this.record && this.focus) {
        ctx.scale(ratio, ratio);
        ctx.textAlign = "center";
        ctx.font = "14px system-ui";
        ctx.fillStyle = "#756a71";
        ctx.fillText("Piece absent in this version", width / 2, height / 2, width - 10);
      }
      return;
    }
    const theta = (this.angle * Math.PI) / 180,
      cos = Math.cos(theta),
      sin = Math.sin(theta);
    const sorted = this.points
      .map((p) => ({
        ...p,
        x: p.x * cos - p.z * sin,
        z: p.z * cos + p.x * sin,
      }))
      .sort((a, b) => a.z - b.z);
    const radius = this.extent || modelRadius(this.points);
    const scale = (Math.min(width, height) * (this.mini ? 0.475 : 0.437) * this.zoom) / radius;
    ctx.setTransform(scale * ratio, 0, 0, -scale * ratio, (width * ratio) / 2, (height * ratio) / 2);
    for (const p of sorted) {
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
function viewPoints(record: Revision, focus: string) {
  if (!focus) return record.points;
  const range = record.ranges.find((p) => p.name === focus);
  if (!range) return [];
  const points = record.points.slice(range.start, range.end);
  const [x, y, z] = (["x", "y", "z"] as const).map((axis) => {
    let min = Infinity,
      max = -Infinity;
    for (const p of points) {
      min = Math.min(min, p[axis]);
      max = Math.max(max, p[axis]);
    }
    return (min + max) / 2;
  });
  return points.map((p) => ({ ...p, x: p.x - x, y: p.y - y, z: p.z - z }));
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
    <aside [hidden]="sidebarHidden() && !!current()" id="projects">
      <div class="brand"><img src="simply-unwound.png" width="36" height="36" alt="" />Crochet Studio</div>
      <input
        class="search"
        type="search"
        placeholder="Search plushes"
        aria-label="Search plushes"
        (input)="query.set($any($event.target).value)"
      />
      <h2 class="libraryLabel">Plushes</h2>
      <div class="projects">
        @for (item of projects(); track item.project) {
          <button class="project" [class.chosen]="current()?.project === item.project" (click)="choose(item)">
            <stitch-view [id]="item.id" [mini]="true" />
            <span
              ><b>{{ item.title }}</b
              ><small>{{ stamp(item) }} · {{ item.count }} pieces</small></span
            >
          </button>
        } @empty {
          <p class="muted">{{ query() ? "No matches" : "Your plushes will appear here." }}</p>
        }
      </div>
      @if (standalone().length) {
        <select
          class="standalone"
          aria-label="Standalone patterns"
          (change)="openStandalone($any($event.target))"
        >
          <option value="">Standalone patterns</option>
          @for (item of standalone(); track item.id) {
            <option [value]="item.id">{{ item.title }} · {{ item.piece }}</option>
          }
        </select>
      }
      <footer>
        <i [class.offline]="!online()"></i>{{ online() ? "Connected on this Mac" : "Reconnecting…" }}
      </footer>
    </aside>
    <main>
      @if (yarn(); as kit) {
        <dialog #yarnDialog class="yarnDialog" aria-label="Yarn and colors">
          <div class="historyTitle">
            <h2>{{ kit.name }}</h2>
            <button aria-label="Close yarn details" (click)="yarnDialog.close()">×</button>
          </div>
          <p>
            <strong>{{ kit.hookMm }} mm hook</strong> · {{ kit.weight }} · {{ kit.fiber }}<br />{{
              kit.skein
            }}
            per skein
          </p>
          <p>
            The label gauge uses a {{ kit.labelHookMm }} mm hook. For a closer size estimate, give ChatGPT the
            stitches and rows in 4 inches of your own 5.5 mm swatch.
          </p>
          <h3>{{ palette().length }} solid shades</h3>
          <p class="muted">
            Screen colors are approximate. Match the shade number when buying. Store stock varies.
          </p>
          <div class="palette">
            @for (y of palette(); track y.sku) {
              <div>
                <i [style.background]="y.hex"></i
                ><span
                  ><b>{{ y.name }}</b
                  ><small>{{ y.sku }}</small></span
                >
              </div>
            }
          </div>
        </dialog>
        <button class="kit" (click)="yarnDialog.showModal()">
          <strong>{{ kit.name }} · {{ kit.hookMm }} mm hook</strong>
          @if (detail() && !detail()?.yarn) {
            <span>New designs only · viewing an earlier yarn setup</span>
          }
          <span>View {{ palette().length }} colors ›</span>
        </button>
      }
      @if (online() && jobs().length) {
        <div class="progress" role="status" [class.failure]="jobs()[0].failed">
          @if (!jobs()[0].failed) {
            <span class="spinner"></span>
          }
          <strong>{{ jobs()[0].title }}</strong> · {{ jobs()[0].step }}
          @if (jobs().length > 1) {
            <small>+ {{ jobs().length - 1 }} more</small>
          }
        </div>
      } @else if (ready() && !online()) {
        <div class="progress" role="status">Reconnecting to Crochet Studio…</div>
      }
      @if (current(); as entry) {
        <header>
          <button
            class="sidebarToggle"
            aria-controls="projects"
            [attr.aria-expanded]="!sidebarHidden()"
            [title]="sidebarHidden() ? 'Show projects' : 'Hide projects'"
            [attr.aria-label]="sidebarHidden() ? 'Show projects' : 'Hide projects'"
            (click)="toggleSidebar()"
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              stroke-width="1.5"
              aria-hidden="true"
            >
              <rect x="1.5" y="3" width="17" height="14" rx="3" />
              <path d="M8 3v14" />
            </svg>
          </button>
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
            <button (click)="togglePattern()" [class.active]="patternOpen()">Pattern</button>
            <button class="primary" (click)="print()" [disabled]="printing()">
              {{ printing() ? "Preparing…" : focus() ? "Full PDF" : "Export PDF" }}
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
            <nav aria-label="Preview mode">
              <button [class.active]="!focus()" (click)="focusOn('')">Whole plush</button>
              <button [class.active]="focus()" (click)="showPieces()">Pieces</button>
            </nav>
            @if (focus()) {
              <select aria-label="Focus on a piece" (change)="focusOn($any($event.target).value)">
                @for (part of detail()?.ranges; track part.name) {
                  <option [value]="part.name" [selected]="focus() === part.name">{{ part.name }}</option>
                }
              </select>
            }
          }
          @if (!focus() && (detail()?.estimates || !detail()?.ranges?.length)) {
            <span class="dimension">{{ dimensions() }}</span>
          }
          <div class="controls">
            <button aria-label="Zoom out" [disabled]="percent() <= 40" (click)="adjustZoom(-20)">−</button>
            <button (click)="reset()" title="Reset view">{{ percent() }}%</button>
            <button aria-label="Zoom in" [disabled]="percent() >= 300" (click)="adjustZoom(20)">+</button>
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
            @if (other()) {
              <small>Choose a version to compare</small>
            }
            <button class="chatButton" (click)="openChatOptions(dialog)">Continue in ChatGPT ↗</button>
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
        <dialog #dialog aria-labelledby="chatTitle" (close)="chatOpen.set(false)">
          <div class="historyTitle">
            <h2 id="chatTitle">Continue in ChatGPT</h2>
            <button aria-label="Close chat options" (click)="dialog.close()">×</button>
          </div>
          <p>
            <strong>{{ entry.title }} · Version {{ version(entry) }}</strong
            >{{ focus() ? " · " + focus() : "" }}
          </p>
          <p>Start with this exact version. Add your changes in ChatGPT before sending.</p>
          <button class="primary" (click)="launchChat(false, dialog)">New chat with this version ↗</button>
          @if (thread()) {
            <hr />
            <p>
              Return to this plush’s linked conversation. Paste the copied prompt there to use this version.
            </p>
            <button (click)="launchChat(true, dialog)">Copy prompt &amp; open linked chat ↗</button>
            <button class="unlink" (click)="setThread('')">Unlink</button>
          } @else {
            <details>
              <summary>Link an existing chat to this plush</summary>
              <p>In the ChatGPT desktop app, open the conversation and press ⌘⌥L to copy its deep link.</p>
              <input class="search" #link placeholder="codex://threads/…" aria-label="Chat deep link" />
              <button (click)="setThread(link.value.trim())" [disabled]="loadingChat()">Link chat</button>
            </details>
          }
          <details>
            <summary>View or copy prompt</summary>
            <textarea readonly [value]="prompt()" (click)="$any($event.target).select()"></textarea>
          </details>
          @if (chatError()) {
            <p role="alert">{{ chatError() }}</p>
          }
        </dialog>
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
        @if (r.yarn) {
          <p>
            <strong>{{ yarn()?.name }} · {{ yarn()?.hookMm }} mm hook</strong>
          </p>
          <p class="muted">
            {{
              r.yarn.gaugeSource === "label"
                ? "Size uses Premier’s 9 mm label gauge as a reference. Measure a 5.5 mm swatch for a closer estimate."
                : (r.yarn.gaugeSource === "target" ? "Unmeasured target per 4 in · " : "Swatch per 4 in · ") +
                  r.gauge?.stitchesPer4in +
                  " sc × " +
                  r.gauge?.roundsPer4in +
                  " rows"
            }}
          </p>
        } @else {
          <p class="muted">This version keeps its original yarn and gauge.</p>
        }
        <p>{{ r.pattern.attribution }}</p>
        <p>{{ r.pattern.materials }}</p>
        @for (y of r.pattern.yarns; track y.name) {
          <span class="swatch"
            ><i [style.background]="y.hex"></i>{{ y.name }} {{ r.yarn ? sku(y.name) : "" }}</span
          >
        }
        <h3>{{ focus() || r.pattern.piece }}</h3>
        @for (line of pieceLines(r); track $index) {
          <p>{{ line }}</p>
        }
        <h3>Finishing</h3>
        <p>{{ finishing(r) }}</p>
        @for (note of r.warnings; track note) {
          <p class="muted">{{ note }}</p>
        }
      </article>
    }
  </div>`,
})
class Studio {
  yarn = signal<{
    name: string;
    hookMm: number;
    labelHookMm: number;
    fiber: string;
    weight: string;
    skein: string;
  } | null>(null);
  palette = signal<{ name: string; hex: string; sku: string }[]>([]);
  sku(name: string) {
    return this.palette().find((y) => y.name === name)?.sku;
  }
  connect = (window as any).webkit?.messageHandlers?.connect;
  focus = signal("");
  items = signal<Entry[]>([]);
  current = signal<Entry | null>(null);
  other = signal<Entry | null>(null);
  detail = signal<Revision | null>(null);
  sharedRadius = signal(0);
  error = signal("");
  query = signal("");
  collapsed = signal(false);
  narrow = signal(innerWidth <= 1180);
  jobs = signal<{ title: string; step: string; failed: boolean }[]>([]);
  chatOpen = signal(false);
  thread = signal("");
  chatError = signal("");
  loadingChat = signal(false);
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
    window.addEventListener("resize", () => this.narrow.set(innerWidth <= 1180));
    try {
      const response = await fetch("library");
      const { items, selected, focus, yarn, palette } = await response.json();
      this.yarn.set(yarn);
      this.palette.set(palette);
      this.items.set(items);
      const initial =
        items.find((v: Entry) => v.id === selected) ??
        items.find((v: Entry) => v.kind === "Assembly") ??
        items[0];
      if (initial) {
        this.choose(initial, focus);
        this.fresh.set(initial.id !== items[0].id && items[0].parent === initial.id);
      }
      const stream = new EventSource("events");
      stream.addEventListener("activity", (event) => this.jobs.set(JSON.parse(event.data)));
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
          !this.chatOpen() &&
          !this.patternOpen() &&
          (next[0].kind === "Assembly" || this.current()?.kind !== "Assembly") &&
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
  projects(kind = "Assembly") {
    const seen = new Set<string>();
    return this.items().filter((v) => {
      if (v.kind !== kind || seen.has(v.project)) return false;
      seen.add(v.project);
      return kind === "Piece" || v.title.toLowerCase().includes(this.query().toLowerCase());
    });
  }
  standalone() {
    return this.projects("Piece");
  }
  openStandalone(select: HTMLSelectElement) {
    const entry = this.items().find((v) => v.id === select.value);
    if (entry) this.choose(entry);
    select.value = "";
  }
  sidebarHidden() {
    return this.collapsed() || (this.patternOpen() && this.narrow());
  }
  toggleSidebar() {
    this.collapsed.set(!this.sidebarHidden());
    if (this.narrow()) this.patternOpen.set(false);
  }
  togglePattern() {
    this.patternOpen.set(!this.patternOpen());
  }
  adjustZoom(by: number) {
    this.zoom.set(Math.max(40, Math.min(300, this.percent() + by)) / 100);
  }
  showPieces() {
    const first = this.detail()?.ranges[0];
    if (first && !this.focus()) this.focusOn(first.name);
  }
  pieceLines(r: Revision) {
    return r.ranges.find((p) => p.name === this.focus())?.lines ?? r.lines;
  }
  finishing(r: Revision) {
    const p = r.design?.placements.find((p) => p.name === this.focus());
    return p
      ? [p.join ?? "Attachment provisional.", ...(p.marks ?? []).map((m) => m.instruction)].join("\n")
      : r.pattern.finish;
  }
  async openChatOptions(dialog: HTMLDialogElement) {
    const id = this.current()!.id;
    this.chatOpen.set(true);
    this.chatError.set("");
    this.thread.set("");
    this.loadingChat.set(true);
    dialog.showModal();
    try {
      const res = await fetch("chat/" + id);
      if (!res.ok) throw Error();
      const thread = await res.json();
      if (this.current()?.id === id) this.thread.set(thread ?? "");
    } catch {
      this.chatError.set("Couldn’t check for a linked conversation.");
    } finally {
      this.loadingChat.set(false);
    }
  }
  async setThread(link: string) {
    const match = /^codex:\/\/threads\/([a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12})\/?$/i.exec(link);
    if (!match && !this.thread()) {
      this.chatError.set("Use the local chat deep link copied with ⌘⌥L.");
      return;
    }
    this.chatError.set("");
    const thread = match?.[1] ?? "";
    try {
      const res = await fetch("chat/" + this.current()!.id + "?thread=" + thread, post);
      if (!res.ok) throw Error();
      this.thread.set(thread);
    } catch {
      this.chatError.set("Couldn’t update the linked chat.");
    }
  }
  prompt() {
    const v = this.current()!;
    return (
      "Continue " +
      JSON.stringify(v.title) +
      " from version " +
      this.version(v) +
      " in Crochet Studio. Call get_selection with revision_id " +
      v.id +
      (this.focus() ? " and placement " + JSON.stringify(this.focus()) : "") +
      ". Use only Premier Parfait Plush (2186) in its actual solid shades with a 5.5 mm hook. Adapt any older yarn or hook choices and omit gauge unless measured with this setup. Use export_pattern for the official booklet. Use this exact revision as parent_revision when saving changes with " +
      (v.kind === "Assembly" ? "preview_assembly" : "preview_pattern") +
      ". My changes: "
    );
  }
  async launchChat(existing: boolean, dialog: HTMLDialogElement) {
    const prompt = this.prompt();
    const url = "codex://threads/" + (existing ? this.thread() : "new?prompt=" + encodeURIComponent(prompt));
    const native = (window as any).webkit?.messageHandlers?.chat;
    if (native) {
      native.postMessage(existing ? { url, copy: prompt } : { url });
      dialog.close();
      return;
    }
    try {
      if (existing) await navigator.clipboard.writeText(prompt);
      location.href = url;
      dialog.close();
    } catch {
      this.chatError.set("Copy the prompt below and paste it in ChatGPT.");
    }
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
    const source = this.detail()?.yarn?.gaugeSource;
    const prefix =
      source === "label" ? "9 mm reference · " : source === "target" ? "At target gauge · " : "Approx. ";
    return e ? prefix + [e.width, e.height, e.depth].join(" × ") + " in" : "Drag to rotate";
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
    if (this.focus() !== name) this.reset();
    this.focus.set(name);
    const other = this.other();
    if (other) this.pair(other);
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
      this.sharedRadius.set(
        Math.max(modelRadius(viewPoints(a, this.focus())), modelRadius(viewPoints(b, this.focus()))),
      );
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
