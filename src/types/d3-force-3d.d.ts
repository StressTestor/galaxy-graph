// d3-force-3d ships no type declarations; declare the surface we use.
// Loosely typed on purpose - the force objects are fluent/chainable.
declare module "d3-force-3d" {
  /* eslint-disable @typescript-eslint/no-explicit-any */
  export function forceSimulation(nodes?: any[], numDimensions?: number): any;
  export function forceLink(links?: any[]): any;
  export function forceManyBody(): any;
  export function forceCenter(x?: number, y?: number, z?: number): any;
  export function forceRadial(
    radius: number | ((d: any, i: number, data: any[]) => number),
    x?: number,
    y?: number,
    z?: number
  ): any;
  export function forceX(x?: number | ((d: any, i: number, data: any[]) => number)): any;
  export function forceY(y?: number | ((d: any, i: number, data: any[]) => number)): any;
  export function forceZ(z?: number | ((d: any, i: number, data: any[]) => number)): any;
  export function forceCollide(radius?: number | ((d: any) => number)): any;
}
