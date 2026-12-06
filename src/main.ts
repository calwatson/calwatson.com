import "d3-transition";
import "@fontsource-variable/bricolage-grotesque/wght.css";
import "@fontsource/figtree/400.css";
import "@fontsource/figtree/500.css";
import "@fontsource/figtree/600.css";
import "@fontsource/caveat/600.css";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/bar.css";
import "./styles/graph.css";
import "./styles/panel.css";
import "./styles/modal.css";
import "./styles/mobile.css";

import { initAnalytics } from "./analytics.ts";
import { copy, groupOf, groups, links, nodeById, nodes } from "./data/graph.ts";
import { buildLayout, relayout, type LayoutResult } from "./graph/layout.ts";
import { createSvg, drawGraph } from "./graph/render.ts";
import { firstSearchMatch, wireInteraction } from "./graph/interaction.ts";
import { mountChips } from "./ui/chips.ts";
import { mountContactModal } from "./ui/contact-modal.ts";
import { mountPanel } from "./ui/panel.ts";
import { mountSearch } from "./ui/search.ts";
import { debounce, isPhoneViewport } from "./util.ts";
import type { GroupId } from "./graph/types.ts";

initAnalytics();

function requireElement<T extends HTMLElement>(id: string, ctor: abstract new () => T): T {
  const el = document.getElementById(id);
  if (!(el instanceof ctor)) {
    throw new Error(`Missing shell element: #${id}`);
  }
  return el;
}

const canvas = requireElement("graph", HTMLElement);
const panelEl = requireElement("panel", HTMLElement);
const chipsEl = requireElement("chips", HTMLElement);
const searchEl = document.getElementById("search");
const sayHi = requireElement("say-hi", HTMLElement);
const dialog = requireElement("contact", HTMLDialogElement);
const zoomIn = document.getElementById("zoom-in");
const zoomOut = document.getElementById("zoom-out");
const zoomReset = document.getElementById("zoom-reset");

function syncFrameHeight(): void {
  const viewport = window.visualViewport;
  const height = Math.round(viewport?.height ?? window.innerHeight);
  document.documentElement.style.setProperty("--frame-h", `${height}px`);
}

syncFrameHeight();

const initialHidden = new Set<GroupId>();
if (isPhoneViewport()) {
  for (const [id, def] of Object.entries(groups)) {
    if (def.hiddenByDefaultOnPhones) initialHidden.add(id as GroupId);
  }
}

const modal = mountContactModal(dialog);
let layout: LayoutResult = buildLayout(nodes, links, canvas.clientWidth, canvas.clientHeight);
const handles = createSvg(canvas);
drawGraph(handles, layout);

const graph = wireInteraction(handles, layout, initialHidden, {
  onSelect: (id) => {
    if (!id) {
      panel.renderIntro();
      return;
    }
    const node = nodeById(id);
    graph.revealGroup(groupOf(node));
    chips.sync(graph.hiddenGroups());
    panel.renderNode(node, false);
    graph.reveal(id);
  },
  onHover: (id) => {
    if (!window.matchMedia("(hover: hover)").matches) return;
    if (id) {
      panel.renderNode(nodeById(id), graph.selectedId() !== id);
      return;
    }
    const selected = graph.selectedId();
    if (selected) panel.renderNode(nodeById(selected), false);
    else panel.renderIntro();
  },
  panelHeight: () => panel.height(),
});

const chips = mountChips(chipsEl, graph.hiddenGroups(), (group, pressed) => {
  graph.setGroupHidden(group, !pressed);
  chips.sync(graph.hiddenGroups());
});

const panel = mountPanel(
  panelEl,
  () => graph.selectNode(null),
  (id) => {
    graph.revealGroup(groupOf(nodeById(id)));
    chips.sync(graph.hiddenGroups());
    graph.selectNode(id);
    graph.reveal(id);
  },
  () => modal.open(sayHi),
);

if (searchEl instanceof HTMLInputElement) {
  mountSearch(
    searchEl,
    (value) => graph.setSearch(value),
    () => {
      const match = firstSearchMatch(searchEl.value, layout.nodes);
      if (match) graph.selectNode(match.id);
    },
  );
}

sayHi.addEventListener("click", () => modal.open(sayHi));
zoomIn?.addEventListener("click", () => graph.zoomBy(1.2));
zoomOut?.addEventListener("click", () => graph.zoomBy(1 / 1.2));
zoomReset?.addEventListener("click", () => graph.fit());

let lastW = canvas.clientWidth;
let lastH = canvas.clientHeight;
let fitFrame = 0;

function canvasSize(): { w: number; h: number } {
  return { w: canvas.clientWidth, h: canvas.clientHeight };
}

function fitToCanvas(): void {
  if (fitFrame) return;
  fitFrame = requestAnimationFrame(() => {
    fitFrame = 0;
    const { w, h } = canvasSize();
    if (w < 10 || h < 10) return;
    graph.fit(0);
  });
}

const relayoutToCanvas = debounce(() => {
  const { w, h } = canvasSize();
  if (w < 10 || h < 10) return;
  if (Math.abs(w - lastW) <= 24 && Math.abs(h - lastH) <= 60) return;
  lastW = w;
  lastH = h;
  layout = relayout(layout, w, h);
  drawGraph(handles, layout);
  graph.fit(0);
}, 200);

function onCanvasSize(): void {
  syncFrameHeight();
  fitToCanvas();
  relayoutToCanvas();
}

const canvasObserver = new ResizeObserver(onCanvasSize);
canvasObserver.observe(canvas);
window.addEventListener("resize", onCanvasSize);
window.visualViewport?.addEventListener("resize", onCanvasSize);

void document.fonts.ready.then(() => {
  onCanvasSize();
  requestAnimationFrame(onCanvasSize);
});

document.querySelector(".tagline-highlight")?.replaceChildren(copy.taglineHighlight);
document.querySelectorAll("[data-copy='say-hi']").forEach((el) => {
  el.textContent = copy.sayHi;
});
