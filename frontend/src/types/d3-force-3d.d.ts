declare module "d3-force-3d" {
  export interface ForceNode3D {
    id?: string;
    x?: number;
    y?: number;
    z?: number;
    vx?: number;
    vy?: number;
    vz?: number;
    fx?: number | null;
    fy?: number | null;
    fz?: number | null;
  }

  export interface ForceLink3D<N = ForceNode3D> {
    source: string | N;
    target: string | N;
  }

  export function forceSimulation<N extends ForceNode3D>(
    nodes?: N[],
    numDimensions?: number,
  ): {
    force(name: string, force?: unknown): ReturnType<typeof forceSimulation<N>>;
    numDimensions(n: number): ReturnType<typeof forceSimulation<N>>;
    stop(): ReturnType<typeof forceSimulation<N>>;
    tick(iterations?: number): ReturnType<typeof forceSimulation<N>>;
    nodes(): N[];
  };

  export function forceManyBody(): {
    strength(value: number): ReturnType<typeof forceManyBody>;
  };

  export function forceLink<N extends ForceNode3D, L extends ForceLink3D<N>>(
    links?: L[],
  ): {
    id(accessor: (node: N) => string): ReturnType<typeof forceLink<N, L>>;
    distance(value: number | ((link: L) => number)): ReturnType<typeof forceLink<N, L>>;
    strength(value: number): ReturnType<typeof forceLink<N, L>>;
  };

  export function forceCenter(x?: number, y?: number, z?: number): unknown;
}
