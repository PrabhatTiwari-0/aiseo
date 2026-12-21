"use client";

import { Environment, Html, Lightformer, Line, MeshTransmissionMaterial, RoundedBox } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";

import { usePrefersReducedMotion } from "@/components/three/useScenePalette";

/**
 * Night Market hero: your site is a glass stall in a dark lane, and Lens (AI's light)
 * hovers over it. The beam sweeps the stall's five rows (the five readiness checks);
 * each row lights emerald (readable) or amber (needs work); a missing check stays unlit.
 */

export type FindingTone = "good" | "warn" | "bad";
export interface Finding {
  tone: FindingTone;
  label: string;
}
export type ScenePhase = "example" | "scanning" | "result";
export type SceneTheme = "light" | "dark";

// Four lights only: a check AI can't pass stays unlit (that's the thesis), so "bad" has no colour of its own.
const TONE_COLOR: Record<FindingTone, string> = { good: "#34D399", warn: "#FFB547", bad: "#4B566C" };
const TONE_GLOW: Record<FindingTone, number> = { good: 1, warn: 1, bad: 0 };
const VIOLET = "#8B7BFF";
const ROW_Y = [1.0, 0.5, 0.0, -0.5, -1.0];
const STALL_POS = new THREE.Vector3(0.95, -0.5, 0);
const STALL_ROT = new THREE.Euler(0, -0.16, 0);
const LENS_BASE = new THREE.Vector3(1.5, 1.55, 1.1);
const LENS_SCALE = 0.62;
const DOWN = new THREE.Vector3(0, -1, 0);

function softDotTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, "rgba(255,255,255,1)");
  grd.addColorStop(0.35, "rgba(255,255,255,0.55)");
  grd.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Lantern bokeh far down the lane. */
function Bokeh({ reduced, light }: { reduced: boolean; light: boolean }) {
  const group = useRef<THREE.Group>(null);
  const tex = useMemo(() => softDotTexture(), []);
  const layers = useMemo(() => {
    const palette = [
      { c: new THREE.Color("#FFB547"), w: 0.46 },
      { c: new THREE.Color(VIOLET), w: 0.26 },
      { c: new THREE.Color("#34D399"), w: 0.18 },
      { c: new THREE.Color("#EEF2F7"), w: 0.1 },
    ];
    const pick = (r: number) => {
      let acc = 0;
      for (const p of palette) {
        acc += p.w;
        if (r <= acc) return p.c;
      }
      return palette[0].c;
    };
    // Deterministic pseudo-random so server/client and re-renders agree.
    let seed = 7;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    return [0.35, 0.7, 1.25].map((size, li) => {
      const n = [46, 22, 9][li];
      const pos = new Float32Array(n * 3);
      const col = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        pos[i * 3] = (rand() - 0.5) * 22;
        pos[i * 3 + 1] = (rand() - 0.35) * 10;
        pos[i * 3 + 2] = -5 - rand() * 14;
        const c = pick(rand());
        col.set([c.r, c.g, c.b], i * 3);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
      return { geo, size, opacity: [0.75, 0.5, 0.32][li] };
    });
  }, []);

  useFrame(({ clock }) => {
    if (reduced || !group.current) return;
    const t = clock.elapsedTime;
    group.current.position.x = Math.sin(t * 0.05) * 0.6;
    group.current.position.y = Math.sin(t * 0.07) * 0.15;
  });

  return (
    <group ref={group}>
      {layers.map((l, i) => (
        <points key={i} geometry={l.geo}>
          <pointsMaterial
            map={tex}
            size={l.size}
            sizeAttenuation
            vertexColors
            transparent
            opacity={light ? l.opacity * 0.55 : l.opacity}
            depthWrite={false}
            blending={light ? THREE.NormalBlending : THREE.AdditiveBlending}
          />
        </points>
      ))}
    </group>
  );
}

const rayVertex = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const rayFragment = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying vec2 vUv;
  void main() {
    float across = 1.0 - abs(vUv.x - 0.5) * 2.0;
    float along = smoothstep(0.0, 0.25, vUv.y) * (1.0 - smoothstep(0.55, 1.0, 1.0 - vUv.y) * 0.0);
    float a = pow(across, 2.2) * along * vUv.y * uOpacity;
    gl_FragColor = vec4(uColor, a);
  }
`;

/** Long light rays fanning from high right, like stage light over the market. */
function Rays({ reduced, light }: { reduced: boolean; light: boolean }) {
  const group = useRef<THREE.Group>(null);
  const rays = useMemo(
    () =>
      [
        { angle: 0.62, color: VIOLET, opacity: 0.22, width: 1.1 },
        { angle: 0.78, color: "#EEF2F7", opacity: 0.08, width: 0.5 },
        { angle: 0.9, color: VIOLET, opacity: 0.16, width: 1.6 },
        { angle: 1.05, color: "#34D399", opacity: 0.1, width: 0.8 },
        { angle: 1.2, color: VIOLET, opacity: 0.12, width: 1.2 },
      ].map((r) => ({
        ...r,
        material: new THREE.ShaderMaterial({
          vertexShader: rayVertex,
          fragmentShader: rayFragment,
          uniforms: {
            uColor: { value: new THREE.Color(light && r.color === "#EEF2F7" ? VIOLET : r.color) },
            uOpacity: { value: light ? r.opacity * 0.7 : r.opacity },
          },
          transparent: true,
          depthWrite: false,
          blending: light ? THREE.NormalBlending : THREE.AdditiveBlending,
          side: THREE.DoubleSide,
        }),
      })),
    [light],
  );

  useFrame(({ clock }) => {
    if (reduced || !group.current) return;
    group.current.rotation.z = Math.sin(clock.elapsedTime * 0.12) * 0.05;
  });

  return (
    <group ref={group} position={[6.5, 6.5, -9]}>
      {rays.map((r, i) => (
        <mesh key={i} rotation={[0, 0, r.angle + Math.PI / 2]} material={r.material}>
          <planeGeometry args={[r.width, 26]} />
        </mesh>
      ))}
    </group>
  );
}

const beamVertex = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalV;
  varying vec3 vViewDir;
  void main() {
    vUv = uv;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vNormalV = normalize(normalMatrix * normal);
    vViewDir = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }
`;
const beamFragment = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying vec2 vUv;
  varying vec3 vNormalV;
  varying vec3 vViewDir;
  void main() {
    float facing = pow(abs(dot(vNormalV, vViewDir)), 1.6);
    float along = mix(0.25, 1.0, vUv.y);
    gl_FragColor = vec4(uColor, facing * along * uOpacity);
  }
`;
const spotFragment = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying vec2 vUv;
  void main() {
    float d = distance(vUv, vec2(0.5));
    float a = smoothstep(0.5, 0.0, d);
    gl_FragColor = vec4(uColor, a * a * uOpacity);
  }
`;

function Lens({
  target,
  reduced,
  light,
  offsetX,
}: {
  target: React.MutableRefObject<THREE.Vector3>;
  reduced: boolean;
  light: boolean;
  offsetX: number;
}) {
  // Night: dark metal rim. Day: pale satin rim, so the Lens reads as frosted glass on white.
  const metal = light ? "#E4E2F0" : "#1A2030";
  const grip = light ? "#D6D3E6" : "#0F1420";
  const glassBg = useMemo(() => new THREE.Color(light ? "#F6F5FB" : "#07090F"), [light]);
  const group = useRef<THREE.Group>(null);
  const pupil = useRef<THREE.Group>(null);
  const sclera = useRef<THREE.Group>(null);
  const local = useMemo(() => new THREE.Vector3(), []);

  useFrame(({ clock }, delta) => {
    const g = group.current;
    if (!g) return;
    const t = clock.elapsedTime;
    if (!reduced) {
      g.position.set(LENS_BASE.x + offsetX, LENS_BASE.y + Math.sin(t * 0.9) * 0.07, LENS_BASE.z);
      g.rotation.z = Math.sin(t * 0.6) * 0.04;
    }
    // The eye looks at the spot the beam is reading.
    local.copy(target.current);
    g.worldToLocal(local);
    local.z = 0;
    local.clampLength(0, 1).multiplyScalar(0.16);
    if (pupil.current) {
      const k = reduced ? 1 : 1 - Math.exp(-6 * delta);
      pupil.current.position.x += (local.x - pupil.current.position.x) * k;
      pupil.current.position.y += (local.y - pupil.current.position.y) * k;
    }
    if (sclera.current && !reduced) {
      const phase = t % 5.2;
      sclera.current.scale.y = phase > 5.05 ? 0.12 : 1;
    }
  });

  return (
    <group ref={group} position={[LENS_BASE.x + offsetX, LENS_BASE.y, LENS_BASE.z]} rotation={[0.22, -0.35, 0]} scale={LENS_SCALE}>
      {/* Rim */}
      <mesh>
        <torusGeometry args={[0.9, 0.12, 32, 96]} />
        <meshStandardMaterial color={metal} metalness={light ? 0.55 : 0.85} roughness={0.28} />
      </mesh>
      <mesh position={[0, 0, 0.11]}>
        <torusGeometry args={[0.9, 0.018, 12, 96]} />
        <meshBasicMaterial color={VIOLET} toneMapped={false} />
      </mesh>
      {/* Glass */}
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.86, 0.86, 0.1, 64]} />
        <MeshTransmissionMaterial
          thickness={0.35}
          roughness={0.06}
          transmission={1}
          ior={1.25}
          chromaticAberration={0.06}
          anisotropy={0.2}
          distortion={0.08}
          distortionScale={0.4}
          temporalDistortion={0}
          color={light ? "#FFFFFF" : "#E8E4FF"}
          // The canvas is transparent, so give the glass the page colour to refract;
          // otherwise its transmission buffer clears to black (a dark lens by day).
          background={glassBg}
          samples={4}
          resolution={256}
        />
      </mesh>
      {/* Eye */}
      <group ref={sclera} position={[0, 0.08, 0.07]}>
        <mesh scale={[1, 1, 0.42]}>
          <sphereGeometry args={[0.35, 32, 32]} />
          <meshStandardMaterial color="#FFFFFF" roughness={0.35} />
        </mesh>
        <group ref={pupil} position={[0, 0, 0.1]}>
          <mesh scale={[1, 1, 0.5]}>
            <sphereGeometry args={[0.165, 24, 24]} />
            <meshStandardMaterial color="#07090F" roughness={0.2} />
          </mesh>
          <mesh position={[0.06, 0.06, 0.07]}>
            <sphereGeometry args={[0.045, 12, 12]} />
            <meshBasicMaterial color="#FFFFFF" toneMapped={false} />
          </mesh>
        </group>
      </group>
      {/* Smile */}
      <mesh position={[0, -0.42, 0.07]} rotation={[0, 0, Math.PI]}>
        <torusGeometry args={[0.12, 0.022, 8, 24, Math.PI]} />
        <meshStandardMaterial color="#07090F" />
      </mesh>
      {/* Handle */}
      <group position={[0.72, -0.72, 0]} rotation={[0, 0, Math.PI / 4]}>
        <mesh position={[0, -0.12, 0]}>
          <cylinderGeometry args={[0.17, 0.15, 0.26, 24]} />
          <meshStandardMaterial color={metal} metalness={light ? 0.55 : 0.85} roughness={0.3} />
        </mesh>
        <mesh position={[0, -0.85, 0]}>
          <capsuleGeometry args={[0.13, 1.05, 8, 16]} />
          <meshStandardMaterial color={grip} metalness={light ? 0.2 : 0.4} roughness={0.45} />
        </mesh>
        <mesh position={[0, -0.36, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.145, 0.03, 10, 32]} />
          <meshBasicMaterial color="#34D399" toneMapped={false} />
        </mesh>
      </group>
    </group>
  );
}

function Stall({
  findings,
  lit,
  showLabels,
  siteLabel,
  light,
}: {
  findings: Finding[];
  lit: React.MutableRefObject<number[]>;
  showLabels: boolean;
  siteLabel: string;
  light: boolean;
}) {
  const rowBase = useMemo(() => new THREE.Color(light ? "#EEEDF6" : "#121A2B"), [light]);
  const toneTmp = useMemo(() => new THREE.Color(), []);
  const rows = useRef<(THREE.MeshStandardMaterial | null)[]>([]);
  const lamps = useRef<(THREE.Mesh | null)[]>([]);
  const lines = useRef<({ material: { opacity: number } } | null)[]>([]);

  useFrame(() => {
    findings.forEach((f, i) => {
      const m = rows.current[i];
      const v = lit.current[i] ?? 0;
      const g = v * TONE_GLOW[f.tone];
      if (m) {
        if (light) {
          // Daylight: rows take on their verdict colour as a tint (emissive would wash out on white).
          m.color.copy(rowBase).lerp(toneTmp.set(TONE_COLOR[f.tone]), g * 0.38);
          m.emissiveIntensity = 0;
        } else {
          m.color.copy(rowBase);
          m.emissive.set(TONE_COLOR[f.tone]);
          m.emissiveIntensity = 0.03 + g * 0.15;
        }
      }
      const lamp = lamps.current[i];
      if (lamp) (lamp.material as THREE.MeshBasicMaterial).opacity = 0.15 + v * (f.tone === "bad" ? 0.35 : 0.85);
      const ln = lines.current[i];
      if (ln) ln.material.opacity = v * 0.8;
    });
  });

  return (
    <group position={STALL_POS.toArray()} rotation={STALL_ROT}>
      <RoundedBox args={[2.8, 2.95, 0.1]} radius={0.08} smoothness={4}>
        <meshPhysicalMaterial
          color={light ? "#FFFFFF" : "#0E1526"}
          roughness={light ? 0.45 : 0.32}
          metalness={light ? 0 : 0.15}
          clearcoat={1}
          clearcoatRoughness={0.2}
          transparent
          opacity={light ? 0.82 : 0.86}
        />
      </RoundedBox>
      {/* Lantern strip along the top of the stall */}
      <RoundedBox args={[2.84, 0.05, 0.1]} radius={0.02} position={[0, 1.5, 0.04]}>
        <meshBasicMaterial color="#FFB547" toneMapped={false} />
      </RoundedBox>
      {findings.map((f, i) => (
        <group key={i} position={[0, ROW_Y[i], 0.07]}>
          <RoundedBox args={[2.4, 0.36, 0.04]} radius={0.05}>
            <meshStandardMaterial
              ref={(m) => {
                rows.current[i] = m;
              }}
              color="#121A2B"
              roughness={0.55}
              emissive={TONE_COLOR[f.tone]}
              emissiveIntensity={0.03}
            />
          </RoundedBox>
          {/* Status lamp: the row's verdict as a small light */}
          <mesh
            position={[-1.02, 0, 0.04]}
            ref={(m) => {
              lamps.current[i] = m;
            }}
          >
            <sphereGeometry args={[0.055, 16, 16]} />
            <meshBasicMaterial color={TONE_COLOR[f.tone]} toneMapped={false} transparent opacity={0.15} />
          </mesh>
          {/* Content lines inside the row */}
          <mesh position={[-0.2, 0.06, 0.025]}>
            <planeGeometry args={[[1.4, 1.7, 1.1, 1.5, 1.2][i], 0.05]} />
            <meshBasicMaterial color={light ? "#0B0D17" : "#EEF2F7"} transparent opacity={light ? 0.22 : 0.35} />
          </mesh>
          <mesh position={[-0.45, -0.07, 0.025]}>
            <planeGeometry args={[[0.9, 1.1, 0.7, 0.8, 0.6][i], 0.04]} />
            <meshBasicMaterial color={light ? "#0B0D17" : "#EEF2F7"} transparent opacity={light ? 0.12 : 0.18} />
          </mesh>
        </group>
      ))}
      {showLabels &&
        findings.map((f, i) => (
          <group key={`label-${i}`} position={[0, ROW_Y[i], 0.07]}>
            <Line
              ref={(l) => {
                lines.current[i] = l as unknown as { material: { opacity: number } } | null;
              }}
              points={[
                [-1.4, 0, 0.03],
                [-1.72, 0, 0.03],
              ]}
              color={TONE_COLOR[f.tone]}
              lineWidth={1.2}
              transparent
              opacity={0}
            />
          </group>
        ))}
      {showLabels && (
        <Html position={[0, 1.32, 0.08]} center zIndexRange={[10, 0]} style={{ pointerEvents: "none" }}>
          <div aria-hidden className="whitespace-nowrap font-mono text-[11px] text-ink-2">
            {siteLabel}
          </div>
        </Html>
      )}
    </group>
  );
}

function Beam({
  target,
  lensRef,
  light,
}: {
  target: React.MutableRefObject<THREE.Vector3>;
  lensRef: THREE.Vector3;
  light: boolean;
}) {
  const beam = useRef<THREE.Mesh>(null);
  const spot = useRef<THREE.Mesh>(null);
  const beamMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: beamVertex,
        fragmentShader: beamFragment,
        uniforms: { uColor: { value: new THREE.Color(VIOLET) }, uOpacity: { value: light ? 0.2 : 0.32 } },
        transparent: true,
        depthWrite: false,
        blending: light ? THREE.NormalBlending : THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      }),
    [light],
  );
  const spotMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: rayVertex,
        fragmentShader: spotFragment,
        uniforms: { uColor: { value: new THREE.Color(VIOLET) }, uOpacity: { value: light ? 0.45 : 0.9 } },
        transparent: true,
        depthWrite: false,
        blending: light ? THREE.NormalBlending : THREE.AdditiveBlending,
      }),
    [light],
  );
  const geo = useMemo(() => {
    const g = new THREE.CylinderGeometry(0.04, 0.5, 1, 40, 1, true);
    g.translate(0, -0.5, 0);
    return g;
  }, []);
  const dir = useMemo(() => new THREE.Vector3(), []);

  useFrame(() => {
    const b = beam.current;
    if (!b) return;
    dir.copy(target.current).sub(lensRef);
    const len = dir.length();
    dir.normalize();
    b.position.copy(lensRef);
    b.quaternion.setFromUnitVectors(DOWN, dir);
    b.scale.set(1, len, 1);
    if (spot.current) spot.current.position.copy(target.current);
  });

  return (
    <>
      <mesh ref={beam} geometry={geo} material={beamMat} />
      <mesh ref={spot} rotation={[STALL_ROT.x, STALL_ROT.y, 0]} material={spotMat}>
        <planeGeometry args={[1.5, 1.5]} />
      </mesh>
    </>
  );
}

export function NightMarketScene({
  findings,
  phase,
  showLabels,
  siteLabel,
  theme = "dark",
  offsetX = 0,
  labelRefs,
}: {
  findings: Finding[];
  phase: ScenePhase;
  showLabels: boolean;
  siteLabel: string;
  theme?: SceneTheme;
  /** Shifts the whole stall + Lens sideways (wide canvases put it on the right). */
  offsetX?: number;
  /** DOM labels laid over the canvas; positioned here each frame at each row's leader line. */
  labelRefs?: React.MutableRefObject<(HTMLDivElement | null)[]>;
}) {
  const light = theme === "light";
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const proj = useMemo(() => new THREE.Vector3(), []);
  const reduced = usePrefersReducedMotion();
  const invalidate = useThree((s) => s.invalidate);
  const lit = useRef<number[]>(findings.map(() => 0));
  const target = useRef(new THREE.Vector3());
  const lensWorld = useMemo(() => LENS_BASE.clone(), []);
  const revealStart = useRef<number | null>(null);
  const clock = useThree((s) => s.clock);
  const stallMatrix = useMemo(() => {
    const m = new THREE.Matrix4();
    m.compose(
      STALL_POS.clone().add(new THREE.Vector3(offsetX, 0, 0)),
      new THREE.Quaternion().setFromEuler(STALL_ROT),
      new THREE.Vector3(1, 1, 1),
    );
    return m;
  }, [offsetX]);
  const rowPoint = (i: number, out: THREE.Vector3) =>
    out.set(0, ROW_Y[Math.max(0, Math.min(ROW_Y.length - 1, i))], 0.1).applyMatrix4(stallMatrix);

  const findingsKey = findings.map((f) => f.tone + f.label).join("|");
  useEffect(() => {
    revealStart.current = phase === "scanning" ? null : clock.elapsedTime;
    if (reduced) {
      lit.current = findings.map(() => (phase === "scanning" ? 0 : 1));
      const worst = Math.max(0, findings.findIndex((f) => f.tone !== "good"));
      rowPoint(worst, target.current);
      requestAnimationFrame(placeLabels);
    }
    invalidate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [findingsKey, phase, reduced]);

  const tmp = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ clock: c }, delta) => {
    if (reduced) return;
    const t = c.elapsedTime;
    lensWorld.set(LENS_BASE.x + offsetX, LENS_BASE.y + Math.sin(t * 0.9) * 0.07, LENS_BASE.z);
    let focus: number;
    if (phase === "scanning" || revealStart.current === null) {
      focus = (Math.sin(t * 2.2) * 0.5 + 0.5) * (ROW_Y.length - 1);
      lit.current = lit.current.map((v) => v + (0.04 - v) * (1 - Math.exp(-4 * delta)));
    } else {
      const since = t - revealStart.current;
      const step = 0.42;
      const revealing = since < findings.length * step + 0.3;
      focus = revealing ? Math.min(findings.length - 1, since / step) : Math.floor((since / 2.8) % findings.length);
      lit.current = findings.map((_, i) => {
        const on = since > i * step + 0.15 ? 1 : 0;
        const v = lit.current[i] ?? 0;
        return v + (on - v) * (1 - Math.exp(-6 * delta));
      });
    }
    const lo = Math.floor(focus);
    const frac = focus - lo;
    rowPoint(lo, tmp);
    const hiPoint = rowPoint(lo + 1, new THREE.Vector3());
    tmp.lerp(hiPoint, frac);
    target.current.lerp(tmp, 1 - Math.exp(-8 * delta));
    placeLabels();
  });

  // Pin each DOM label at the outer end of its row's leader line.
  function placeLabels() {
    const els = labelRefs?.current;
    if (!els) return;
    findings.forEach((_, i) => {
      const el = els[i];
      if (!el) return;
      proj.set(-1.76, ROW_Y[i], 0.1).applyMatrix4(stallMatrix).project(camera);
      const x = ((proj.x + 1) / 2) * size.width;
      const y = ((1 - proj.y) / 2) * size.height;
      el.style.transform = `translate(${x}px, ${y}px) translate(-100%, -50%)`;
      el.style.opacity = String(Math.min(1, (lit.current[i] ?? 0) * 1.4));
    });
    // The slot after the rows holds the "Example" tag, pinned above the first row's label.
    const tag = els[findings.length];
    if (tag) {
      proj.set(-1.76, ROW_Y[0] + 0.5, 0.1).applyMatrix4(stallMatrix).project(camera);
      const x = ((proj.x + 1) / 2) * size.width;
      const y = ((1 - proj.y) / 2) * size.height;
      tag.style.transform = `translate(${x}px, ${y}px) translate(-100%, -50%)`;
      tag.style.opacity = "1";
    }
  }

  return (
    <>
      <ambientLight intensity={light ? 0.9 : 0.35} />
      <directionalLight position={[3, 5, 4]} intensity={0.8} color="#DDE3FF" />
      <pointLight position={[2.6, 2.4, 3.2]} intensity={9} distance={9} color={VIOLET} />
      <pointLight position={[0.4, 2.3, 1]} intensity={3} distance={5} color="#FFB547" />
      <Environment resolution={256} frames={1}>
        <Lightformer form="rect" intensity={2.4} position={[0, 5, 2]} scale={[8, 1.5, 1]} color="#EEF2F7" />
        <Lightformer form="ring" intensity={3} position={[5, 1, 3]} scale={2.5} color={VIOLET} />
        <Lightformer form="rect" intensity={1.2} position={[-5, -1, 2]} scale={[3, 4, 1]} color="#34D399" />
      </Environment>
      <Rays reduced={reduced} light={light} />
      <Bokeh reduced={reduced} light={light} />
      <group position={[offsetX, 0, 0]}>
        <Stall
          findings={findings}
          lit={lit}
          showLabels={showLabels}
          siteLabel={siteLabel}
          light={light}
        />
      </group>
      <Beam target={target} lensRef={lensWorld} light={light} />
      <Lens target={target} reduced={reduced} light={light} offsetX={offsetX} />
    </>
  );
}
