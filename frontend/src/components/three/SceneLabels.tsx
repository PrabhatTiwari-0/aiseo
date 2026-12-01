"use client";

/**
 * DOM labels pinned to 3D points, shared by the workspace scenes.
 *
 * One plain DOM layer plus one projector inside the canvas, instead of a drei <Html>
 * per label: each <Html> mounts its own React root, which is costly and can race on
 * mount (leaving a label empty). Labels here sit under any overlay panel rendered
 * after the layer, and follow the camera whenever a frame renders (works with
 * frameloop="demand").
 */
import { useFrame, useThree } from "@react-three/fiber";
import { type MutableRefObject, type ReactNode, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";

export type LabelPoint = [number, number, number];

export interface ProjectedLabel {
  id: string;
  at: LabelPoint;
  content: ReactNode;
  className: string;
  /** "center" centres the label on the point; "left" puts its left edge on the point. */
  anchor?: "center" | "left";
  /** Hide when looking straight down (e.g. labels for stacked levels that coincide). */
  hideWhenTopDown?: boolean;
}

export type LabelRefs = MutableRefObject<Map<string, HTMLDivElement>>;

export function useLabelRefs(): LabelRefs {
  return useRef(new Map<string, HTMLDivElement>());
}

/** Lives inside the <Canvas>: positions every label each time a frame renders. */
export function LabelProjector({ labels, refs }: { labels: ProjectedLabel[]; refs: LabelRefs }) {
  const invalidate = useThree((s) => s.invalidate);
  const v = useMemo(() => new THREE.Vector3(), []);
  const viewDir = useMemo(() => new THREE.Vector3(), []);
  // New or changed labels need a frame to get positioned.
  useEffect(() => invalidate(), [labels, invalidate]);
  useFrame(({ camera, size }) => {
    const topDown = Math.abs(camera.getWorldDirection(viewDir).y) > 0.97;
    for (const label of labels) {
      const el = refs.current.get(label.id);
      if (!el) continue;
      v.set(label.at[0], label.at[1], label.at[2]).project(camera);
      const visible = v.z < 1 && v.z > -1 && !(topDown && label.hideWhenTopDown);
      el.style.visibility = visible ? "visible" : "hidden";
      if (visible) {
        const x = ((v.x + 1) / 2) * size.width;
        const y = ((1 - v.y) / 2) * size.height;
        const shift = label.anchor === "left" ? "translate(0, -50%)" : "translate(-50%, -50%)";
        el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) ${shift}`;
      }
    }
  });
  return null;
}

/** Lives next to the <Canvas> (same positioned parent): renders the label elements. */
export function LabelLayer({ labels, refs }: { labels: ProjectedLabel[]; refs: LabelRefs }) {
  return (
    <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden" aria-hidden>
      {labels.map((label) => (
        <div
          key={label.id}
          ref={(el) => {
            if (el) refs.current.set(label.id, el);
            else refs.current.delete(label.id);
          }}
          className={`absolute left-0 top-0 ${label.className}`}
          style={{ visibility: "hidden" }}
        >
          {label.content}
        </div>
      ))}
    </div>
  );
}
