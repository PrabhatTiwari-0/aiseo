import { forceCenter, forceLink, forceManyBody, forceSimulation } from "d3-force-3d";

import type { GraphLink, GraphNode, GraphPayload } from "@/types/aiseo";

export interface PositionedNode extends GraphNode {
  x: number;
  y: number;
  z: number;
}

export interface PositionedGraph {
  nodes: PositionedNode[];
  links: Array<{
    source: PositionedNode;
    target: PositionedNode;
    kind: GraphLink["kind"];
    weight: number;
  }>;
  nodeMap: Map<string, PositionedNode>;
}

const KIND_ANCHORS: Record<GraphNode["kind"], [number, number, number]> = {
  brand: [0, 0, 0],
  competitor: [18, 4, -6],
  prompt: [-18, 6, 8],
  domain: [0, -14, 10],
};

export function computeForceLayout3D(payload: GraphPayload): PositionedGraph {
  const simNodes: PositionedNode[] = payload.nodes.map((node, index) => {
    const anchor = KIND_ANCHORS[node.kind];
    const angle = index * 2.39996; // Golden angle spread to prevent zero-overlap singularity
    const spread = node.kind === "brand" ? 0 : 8 + (index % 5) * 2.5;
    return {
      ...node,
      x: anchor[0] + Math.cos(angle) * spread,
      y: anchor[1] + Math.sin(angle * 0.7) * (spread * 0.5),
      z: anchor[2] + Math.sin(angle) * spread,
      ...(node.kind === "brand" ? { fx: 0, fy: 0, fz: 0 } : {}),
    };
  });

  const nodeMap = new Map(simNodes.map((n) => [n.id, n]));
  const simLinks = payload.links
    .filter((l) => nodeMap.has(l.source) && nodeMap.has(l.target))
    .map((l) => ({
      source: l.source,
      target: l.target,
      kind: l.kind,
      weight: l.weight,
    }));

  const sim = forceSimulation(simNodes, 3)
    .force("charge", forceManyBody().strength(-110))
    .force(
      "link",
      forceLink(simLinks)
        .id((d) => d.id ?? "")
        .distance((link) => {
          const l = link as unknown as { kind: GraphLink["kind"] };
          return l.kind === "recommends" ? 18 : 14;
        })
        .strength(0.55),
    )
    .force("center", forceCenter(0, 0, 0));

  sim.stop();
  sim.tick(180);

  const resolvedLinks = simLinks
    .map((l) => {
      const s = typeof l.source === "string" ? nodeMap.get(l.source) : (l.source as unknown as PositionedNode);
      const t = typeof l.target === "string" ? nodeMap.get(l.target) : (l.target as unknown as PositionedNode);
      if (!s || !t) return null;
      return { source: s, target: t, kind: l.kind, weight: l.weight };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  return { nodes: simNodes, links: resolvedLinks, nodeMap };
}
