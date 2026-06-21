// Shared uniform refs so scene, starMaterial, blackHole and (later) playback
// all read the same time/now values without scene owning everything.
export interface UniformRef<T> {
  value: T;
}

export class UniformBus {
  uTwinkleTime: UniformRef<number> = { value: 0 };
  uNow: UniformRef<number> = { value: 0 };
  uTwinkleAmp: UniformRef<number> = { value: 0.06 };
  uFlareHalfLife: UniformRef<number> = { value: 24 * 3600 * 1000 };
  uFlareStrength: UniformRef<number> = { value: 0.8 };
  uFlareWhiten: UniformRef<number> = { value: 0.9 };
  uSizeScale: UniformRef<number> = { value: 1 };
  uBHTime: UniformRef<number> = { value: 0 };
}
