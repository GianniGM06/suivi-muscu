import type { Group, Object3D, Vector3 } from "three";

export interface Pose {
  [cle: string]: unknown;
}
export class Rig {
  constructor(root: Object3D);
  solve(pose: Pose): Record<string, unknown>;
}
export const EX: Record<string, { pose(s: number): Pose; props(groupe: Group, pose: Pose): void }>;
export const V: (x?: number, y?: number, z?: number) => Vector3;
