import { describe, expect, it } from "vitest";
import { groups, links, nodes, typeStyles } from "../src/data/graph.ts";
import { buildLayout, relayout } from "../src/graph/layout.ts";
import { fitTransform, hitRadius } from "../src/graph/render.ts";
import type { GroupId, NodeType } from "../src/graph/types.ts";

function phoneHiddenGroups(): Set<GroupId> {
  const hidden = new Set<GroupId>();
  for (const [id, def] of Object.entries(groups)) {
    if (def.hiddenByDefaultOnPhones) hidden.add(id as GroupId);
  }
  return hidden;
}

function spineArcs(layout: ReturnType<typeof buildLayout>) {
  return layout.nodes
    .filter((node) => node.type === "arc")
    .sort((a, b) => (a.idx ?? 0) - (b.idx ?? 0));
}

describe("graph layout invariants", () => {
  it("orders the four chapter arcs left to right in landscape", () => {
    for (const [width, height] of [
      [1100, 798],
      [684, 666],
    ] as const) {
      const layout = buildLayout(nodes, links, width, height, width + 340);
      expect(layout.metrics.portrait).toBe(false);
      const arcs = spineArcs(layout);
      expect(arcs.map((a) => a.id)).toEqual(["engineer", "leader", "architect", "founder"]);
      for (let i = 1; i < arcs.length; i += 1) {
        const prev = arcs[i - 1];
        const curr = arcs[i];
        if (!prev || !curr) throw new Error("Missing arc node");
        expect(curr.x, `${prev.id} -> ${curr.id}`).toBeGreaterThan(prev.x);
      }
    }
  });

  it("orders the four chapter arcs top to bottom in portrait, below Cal", () => {
    for (const [width, height] of [
      [390, 742],
      [360, 540],
    ] as const) {
      const layout = buildLayout(nodes, links, width, height, width);
      expect(layout.metrics.portrait).toBe(true);
      const arcs = spineArcs(layout);
      const cal = layout.nodes.find((n) => n.id === "cal");
      const firstArc = arcs[0];
      if (!cal || !firstArc) throw new Error("Missing cal or first arc");
      expect(firstArc.y).toBeGreaterThan(cal.y);
      for (let i = 1; i < arcs.length; i += 1) {
        const prev = arcs[i - 1];
        const curr = arcs[i];
        if (!prev || !curr) throw new Error("Missing arc node");
        expect(curr.y, `${prev.id} -> ${curr.id}`).toBeGreaterThan(prev.y);
      }
    }
  });

  it("is deterministic across runs and stays finite after relayout", () => {
    const first = buildLayout(nodes, links, 1100, 798, 1440);
    const second = buildLayout(nodes, links, 1100, 798, 1440);
    expect(first.nodes.map((n) => [n.id, n.x, n.y])).toEqual(
      second.nodes.map((n) => [n.id, n.x, n.y]),
    );
    for (const node of first.nodes) {
      expect(Number.isFinite(node.x), `${node.id}.x`).toBe(true);
      expect(Number.isFinite(node.y), `${node.id}.y`).toBe(true);
    }

    const rotated = relayout(first, 390, 742, 390);
    expect(rotated.metrics.portrait).toBe(true);
    const arcs = spineArcs(rotated);
    for (let i = 1; i < arcs.length; i += 1) {
      const prev = arcs[i - 1];
      const curr = arcs[i];
      if (!prev || !curr) throw new Error("Missing arc node");
      expect(curr.y).toBeGreaterThan(prev.y);
    }
  });

  it("fits visible nodes inside the available canvas area on desktop and phone", () => {
    const desktop = buildLayout(nodes, links, 1100, 798, 1440);
    const desktopT = fitTransform(desktop, new Set(), { width: 1100, height: 798 }, 30);
    expect(desktopT.k).toBeGreaterThanOrEqual(0.3);
    expect(desktopT.k).toBeLessThanOrEqual(1.5);
    for (const node of desktop.nodes) {
      const r = typeStyles[node.type].r;
      const sx = desktopT.x + desktopT.k * node.x;
      const sy = desktopT.y + desktopT.k * (node.y + r + 22);
      expect(sx, `${node.id} x`).toBeGreaterThanOrEqual(0);
      expect(sx, `${node.id} x`).toBeLessThanOrEqual(1100);
      expect(sy, `${node.id} y`).toBeLessThanOrEqual(798 - 30);
    }

    const hidden = phoneHiddenGroups();
    const phone = buildLayout(nodes, links, 390, 742, 390);
    const bottomInset = 220 + 96;
    const phoneT = fitTransform(phone, hidden, { width: 390, height: 742 }, bottomInset);
    expect(phoneT.k).toBeGreaterThanOrEqual(0.3);
    expect(phoneT.k).toBeLessThanOrEqual(1.5);
    for (const node of phone.nodes) {
      if (hidden.has(typeStyles[node.type].group)) continue;
      const r = typeStyles[node.type].r;
      const sy = phoneT.y + phoneT.k * (node.y + r + 22);
      expect(sy, `${node.id} above sheet`).toBeLessThanOrEqual(742 - bottomInset);
    }
  });

  it("gives every node type at least a 34px touch target", () => {
    for (const type of Object.keys(typeStyles) as NodeType[]) {
      expect(hitRadius(type) * 2, type).toBeGreaterThanOrEqual(34);
    }
  });
});
