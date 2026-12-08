import RAPIER from '@dimforge/rapier3d-compat';

let rapierInitPromise: Promise<void> | null = null;

export function ensureRapierInit(): Promise<void> {
  if (!rapierInitPromise) {
    rapierInitPromise = RAPIER.init();
  }
  return rapierInitPromise;
}

const SLAB_HALF_LENGTH = 1600;
const SNAP_STEP = 400;

export class PhysicsWorld {
  public world: RAPIER.World;
  public eventQueue: RAPIER.EventQueue;
  private groundBody: RAPIER.RigidBody;
  private medianBody: RAPIER.RigidBody;
  private leftWallBody: RAPIER.RigidBody;
  private rightWallBody: RAPIER.RigidBody;
  private roadHalfWidth: number;
  private medianHalfWidth: number;
  private lastSnapZ = 0;

  public groundColliderHandle: number;
  public barrierColliderHandles = new Set<number>();

  constructor(roadHalfWidth: number, medianHalfWidth: number) {
    this.roadHalfWidth = roadHalfWidth;
    this.medianHalfWidth = medianHalfWidth;

    this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    this.eventQueue = new RAPIER.EventQueue(true);

    // Wide, ultra-long continuous ground slab at exact y = -0.5 so wheels never hit seams
    this.groundBody = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(0, -0.5, 0),
    );
    const groundCollider = this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(140, 0.5, SLAB_HALF_LENGTH).setFriction(1.0),
      this.groundBody,
    );
    this.groundColliderHandle = groundCollider.handle;

    // Median concrete barrier collider (centered at x = 0)
    this.medianBody = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(0, 0.55, 0),
    );
    const medCol = this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(
        Math.max(0.35, this.medianHalfWidth * 0.42),
        0.55,
        SLAB_HALF_LENGTH,
      )
        .setFriction(0.25)
        .setRestitution(0.2),
      this.medianBody,
    );
    this.barrierColliderHandles.add(medCol.handle);

    // Outer shoulder guardrails (allow pull-off space for fuel stations & service aprons)
    const outerLimit = this.roadHalfWidth + 14.0;
    this.leftWallBody = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(outerLimit, 0.65, 0),
    );
    const lCol = this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(0.5, 0.75, SLAB_HALF_LENGTH)
        .setFriction(0.25)
        .setRestitution(0.2),
      this.leftWallBody,
    );
    this.barrierColliderHandles.add(lCol.handle);

    this.rightWallBody = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(-outerLimit, 0.65, 0),
    );
    const rCol = this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(0.5, 0.75, SLAB_HALF_LENGTH)
        .setFriction(0.25)
        .setRestitution(0.2),
      this.rightWallBody,
    );
    this.barrierColliderHandles.add(rCol.handle);
  }

  public updateWorldBoundsCenter(playerZ: number): void {
    if (!Number.isFinite(playerZ)) return;
    if (Math.abs(playerZ - this.lastSnapZ) < 350) return;
    const snappedZ = Math.round(playerZ / SNAP_STEP) * SNAP_STEP;
    if (snappedZ === this.lastSnapZ) return;
    this.lastSnapZ = snappedZ;

    this.groundBody.setTranslation({ x: 0, y: -0.5, z: snappedZ }, true);
    this.medianBody.setTranslation({ x: 0, y: 0.55, z: snappedZ }, true);
    const outerLimit = this.roadHalfWidth + 14.0;
    this.leftWallBody.setTranslation({ x: outerLimit, y: 0.65, z: snappedZ }, true);
    this.rightWallBody.setTranslation({ x: -outerLimit, y: 0.65, z: snappedZ }, true);
  }

  public step(dt: number): void {
    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    this.world.timestep = safeDt;
    this.world.step(this.eventQueue);
  }

  public dispose(): void {
    this.eventQueue.free();
    this.world.free();
  }
}
