import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { DynamicRayCastVehicleController } from '@dimforge/rapier3d-compat';
import { VehicleSpec, VehicleUpgrades } from '../types/vehicle';
import { computeEffectiveVehicleStats, EffectiveVehicleStats } from '../gameplay/rules';
import { VehicleVisualRig } from '../assets/VehicleMeshFactory';
import { PhysicsWorld } from './PhysicsWorld';

const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _vec = new THREE.Vector3();

export interface VehicleControlInput {
  throttle: number; // 0..1
  brake: number; // 0..1
  steer: number; // -1 (right) .. +1 (left)
  handbrake: boolean;
  nitroActive?: boolean;
  sandstormWindX?: number;
}

export class VehiclePhysics {
  public spec: VehicleSpec;
  public stats: EffectiveVehicleStats;
  public chassisBody: RAPIER.RigidBody;
  public chassisCollider: RAPIER.Collider;
  public controller: DynamicRayCastVehicleController;

  private physicsWorld: PhysicsWorld;
  private currentSteer = 0;
  private lastSpeedMs = 0;
  private lastValidPos = { x: 0, y: 0.9, z: 0 };

  constructor(
    physicsWorld: PhysicsWorld,
    spec: VehicleSpec,
    upgrades: VehicleUpgrades | undefined,
    spawnPos: { x: number; y: number; z: number },
    spawnYaw = 0,
  ) {
    this.physicsWorld = physicsWorld;
    this.spec = spec;
    this.stats = computeEffectiveVehicleStats(spec, upgrades);
    this.lastValidPos = { ...spawnPos };

    _euler.set(0, spawnYaw, 0, 'YXZ');
    _quat.setFromEuler(_euler);

    const bodyDesc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(spawnPos.x, spawnPos.y, spawnPos.z)
      .setRotation({ x: _quat.x, y: _quat.y, z: _quat.z, w: _quat.w })
      .setLinearDamping(0.06)
      .setAngularDamping(0.38)
      .setCcdEnabled(true);

    this.chassisBody = physicsWorld.world.createRigidBody(bodyDesc);

    const colliderDesc = RAPIER.ColliderDesc.cuboid(
      spec.width * 0.45,
      spec.height * 0.28,
      spec.length * 0.47,
    )
      .setTranslation(0, 0.12, 0)
      .setMass(spec.massKg)
      .setFriction(0.05)
      .setRestitution(0.15)
      .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS);

    this.chassisCollider = physicsWorld.world.createCollider(
      colliderDesc,
      this.chassisBody,
    );

    this.controller = physicsWorld.world.createVehicleController(this.chassisBody);
    this.controller.indexUpAxis = 1;
    this.controller.setIndexForwardAxis = 2;

    const halfTrack = spec.trackWidth * 0.5;
    const halfBase = spec.wheelBase * 0.5;
    const suspensionRest = 0.24 + spec.groundClearance * 0.55;
    const connY = -0.05;

    const dir = { x: 0, y: -1, z: 0 };
    const axle = { x: -1, y: 0, z: 0 };

    // 0: FL, 1: FR, 2: RL, 3: RR
    const wheelCoords = [
      { x: halfTrack, y: connY, z: halfBase },
      { x: -halfTrack, y: connY, z: halfBase },
      { x: halfTrack, y: connY, z: -halfBase },
      { x: -halfTrack, y: connY, z: -halfBase },
    ];

    for (let i = 0; i < 4; i++) {
      this.controller.addWheel(
        wheelCoords[i],
        dir,
        axle,
        suspensionRest,
        spec.wheelRadius,
      );
      this.controller.setWheelMaxSuspensionTravel(i, 0.28);
      this.controller.setWheelSuspensionStiffness(i, this.stats.suspensionStiffness);
      this.controller.setWheelSuspensionCompression(i, this.stats.suspensionDamping);
      this.controller.setWheelSuspensionRelaxation(
        i,
        this.stats.suspensionDamping * 1.15,
      );
      this.controller.setWheelMaxSuspensionForce(i, spec.massKg * 26);
      this.controller.setWheelFrictionSlip(i, 3.15);
      this.controller.setWheelSideFrictionStiffness(i, 1.38);
    }
  }

  public update(dt: number, input: VehicleControlInput, outOfFuel: boolean): {
    speedKmh: number;
    forwardSpeedMs: number;
    isReversing: boolean;
    isBraking: boolean;
    slipIntensity: number;
    lateralVel: number;
  } {
    const safeDt = Math.min(0.05, Math.max(0.001, dt));

    // NaN & out-of-world guard so a collision spike never freezes the simulation
    const pos = this.chassisBody.translation();
    const rotRaw = this.chassisBody.rotation();
    const velRaw = this.chassisBody.linvel();
    if (
      !Number.isFinite(pos.x) ||
      !Number.isFinite(pos.y) ||
      !Number.isFinite(pos.z) ||
      !Number.isFinite(rotRaw.x) ||
      !Number.isFinite(velRaw.x) ||
      pos.y < -5 ||
      pos.y > 40
    ) {
      this.resetAt({ x: this.lastValidPos.x, y: 0.9, z: this.lastValidPos.z });
    } else {
      this.lastValidPos.x = pos.x;
      this.lastValidPos.y = pos.y;
      this.lastValidPos.z = pos.z;
    }

    const rawSpeed = this.controller.currentVehicleSpeed();
    const forwardMs = Number.isFinite(rawSpeed) ? rawSpeed : 0;
    const speedKmh = forwardMs * 3.6;
    const absKmh = Math.abs(speedKmh);

    if (
      input.throttle > 0.01 ||
      input.brake > 0.01 ||
      input.handbrake ||
      input.nitroActive
    ) {
      this.chassisBody.wakeUp();
    }

    // Smooth steering with speed-dependent angle reduction for highway poise
    const maxSteerAngle =
      THREE.MathUtils.lerp(0.46, 0.13, Math.min(1, absKmh / 190)) *
      this.stats.steerSensitivity;
    const targetSteer = input.steer * maxSteerAngle;
    this.currentSteer = THREE.MathUtils.damp(
      this.currentSteer,
      targetSteer,
      11.5,
      safeDt,
    );
    this.controller.setWheelSteering(0, this.currentSteer);
    this.controller.setWheelSteering(1, this.currentSteer);

    let driveForce = 0;
    let brakeVal = 0;
    let isReversing = false;
    let isBraking = false;

    const nitroMult = input.nitroActive ? 1.48 : 1.0;
    const maxSpeedMs = (this.stats.maxSpeedKmh * (input.nitroActive ? 1.16 : 1.0)) / 3.6;

    if ((input.throttle > 0.01 || input.nitroActive) && !outOfFuel) {
      if (forwardMs < -1.0) {
        brakeVal = this.stats.brakeForce * Math.max(input.throttle, 0.5);
        isBraking = true;
      } else {
        const effectiveThrottle = input.nitroActive ? 1.0 : input.throttle;
        const speedRatio = Math.max(0, forwardMs / maxSpeedMs);
        const taper =
          speedRatio < 0.78 ? 1.0 : Math.max(0, 1 - (speedRatio - 0.78) / 0.26);
        const launchBoost = forwardMs < 20 ? 1.45 : 1.0;
        driveForce =
          this.stats.engineForce * 2.4 * launchBoost * nitroMult * effectiveThrottle * taper;
      }
    }

    if (input.brake > 0.01) {
      if (forwardMs > 1.2) {
        brakeVal = this.stats.brakeForce * 1.45 * input.brake;
        isBraking = true;
      } else if (!outOfFuel && absKmh < 55) {
        driveForce = -this.stats.engineForce * 0.9 * input.brake;
        isReversing = true;
      }
    }

    // Apply drivetrain force according to FWD / RWD / AWD
    const driveType = this.spec.driveType;
    if (driveType === 'FWD') {
      this.controller.setWheelEngineForce(0, driveForce * 0.5);
      this.controller.setWheelEngineForce(1, driveForce * 0.5);
      this.controller.setWheelEngineForce(2, 0);
      this.controller.setWheelEngineForce(3, 0);
    } else if (driveType === 'RWD') {
      this.controller.setWheelEngineForce(0, 0);
      this.controller.setWheelEngineForce(1, 0);
      this.controller.setWheelEngineForce(2, driveForce * 0.5);
      this.controller.setWheelEngineForce(3, driveForce * 0.5);
    } else {
      for (let i = 0; i < 4; i++) {
        this.controller.setWheelEngineForce(i, driveForce * 0.25);
      }
    }

    if (input.handbrake) {
      isBraking = true;
      this.controller.setWheelBrake(0, brakeVal * 0.3);
      this.controller.setWheelBrake(1, brakeVal * 0.3);
      this.controller.setWheelBrake(2, this.stats.brakeForce * 1.45);
      this.controller.setWheelBrake(3, this.stats.brakeForce * 1.45);
      this.controller.setWheelSideFrictionStiffness(2, 0.58);
      this.controller.setWheelSideFrictionStiffness(3, 0.58);
    } else {
      for (let i = 0; i < 4; i++) {
        this.controller.setWheelBrake(i, brakeVal);
      }
      this.controller.setWheelSideFrictionStiffness(2, 1.38);
      this.controller.setWheelSideFrictionStiffness(3, 1.38);
    }

    // Clear any persistent user forces and apply frame-scoped downforce + crosswind impulses
    this.chassisBody.resetForces(true);
    if (absKmh > 60) {
      const downforce = Math.min(1800, forwardMs * forwardMs * 0.32);
      this.chassisBody.applyImpulse({ x: 0, y: -downforce * safeDt, z: 0 }, true);
    }
    if (input.sandstormWindX && Math.abs(input.sandstormWindX) > 0.01 && absKmh > 25) {
      this.chassisBody.applyImpulse(
        { x: input.sandstormWindX * this.spec.massKg * safeDt, y: 0, z: 0 },
        true,
      );
    }

    // Anti-roll & flip-recovery guard for tall commercial/SUV bodies
    const rot = this.chassisBody.rotation();
    _quat.set(rot.x, rot.y, rot.z, rot.w);
    _euler.setFromQuaternion(_quat, 'YXZ');

    if (Math.abs(_euler.z) > 0.78 || Math.abs(_euler.x) > 0.78) {
      // Auto-upright immediately so the car never gets stuck upside-down
      _euler.z = 0;
      _euler.x = 0;
      _quat.setFromEuler(_euler);
      this.chassisBody.setRotation(
        { x: _quat.x, y: _quat.y, z: _quat.z, w: _quat.w },
        true,
      );
      this.chassisBody.setAngvel({ x: 0, y: 0, z: 0 }, true);
    } else {
      const rollRestore = -_euler.z * this.spec.massKg * 4.5;
      const pitchRestore = -_euler.x * this.spec.massKg * 3.5;
      this.chassisBody.applyTorqueImpulse(
        { x: pitchRestore * safeDt, y: 0, z: rollRestore * safeDt },
        true,
      );
    }

    this.controller.updateVehicle(
      safeDt,
      undefined,
      undefined,
      (col) => col.handle === this.physicsWorld.groundColliderHandle,
    );

    const lv = this.chassisBody.linvel();
    _vec.set(lv.x, lv.y, lv.z);
    const rightVecX = Math.cos(_euler.y);
    const rightVecZ = -Math.sin(_euler.y);
    const lateralVel = lv.x * rightVecX + lv.z * rightVecZ;
    const slipIntensity =
      absKmh > 25
        ? Math.min(
            1,
            Math.max(
              Math.abs(lateralVel) / 7.5,
              input.handbrake && absKmh > 40 ? 0.85 : 0,
              isBraking && absKmh > 120 ? 0.45 : 0,
            ),
          )
        : 0;

    this.lastSpeedMs = forwardMs;

    return {
      speedKmh,
      forwardSpeedMs: forwardMs,
      isReversing,
      isBraking,
      slipIntensity,
      lateralVel,
    };
  }

  public syncVisual(
    rig: VehicleVisualRig,
    options: {
      isBraking: boolean;
      isReversing: boolean;
      headlightsOn: boolean;
      leftSignalOn: boolean;
      rightSignalOn: boolean;
      blinkPhase: boolean;
      nitroActive?: boolean;
    },
  ): void {
    const t = this.chassisBody.translation();
    const r = this.chassisBody.rotation();
    if (!Number.isFinite(t.x) || !Number.isFinite(t.y) || !Number.isFinite(t.z)) return;

    rig.root.position.set(t.x, t.y, t.z);
    rig.root.quaternion.set(r.x, r.y, r.z, r.w);

    const connY = -0.05;
    for (let i = 0; i < 4; i++) {
      const wheel = rig.wheels[i];
      if (!wheel) continue;
      const suspLen = this.controller.wheelSuspensionLength(i) ?? 0.24;
      const steer = this.controller.wheelSteering(i) ?? 0;
      const spinRot = this.controller.wheelRotation(i) ?? 0;

      wheel.pivot.position.y = connY - suspLen + 0.04;
      wheel.pivot.rotation.y = steer;
      wheel.spin.rotation.x = spinRot;
    }

    rig.tailLightMaterial.emissiveIntensity = options.isBraking
      ? 4.2
      : options.headlightsOn
        ? 1.7
        : 0.9;
    rig.brakeStripMaterial.emissiveIntensity = options.isBraking ? 4.8 : 0.45;
    rig.reverseLightMaterial.emissiveIntensity = options.isReversing ? 3.5 : 0.0;
    rig.headlightMaterial.emissiveIntensity = options.headlightsOn ? 2.6 : 0.2;

    rig.leftSignalMaterial.emissiveIntensity =
      options.leftSignalOn && options.blinkPhase ? 3.5 : 0.0;
    rig.rightSignalMaterial.emissiveIntensity =
      options.rightSignalOn && options.blinkPhase ? 3.5 : 0.0;

    if (rig.nitroFlames) {
      const show = Boolean(options.nitroActive);
      const flicker = 0.85 + Math.random() * 0.45;
      for (const f of rig.nitroFlames) {
        f.visible = show;
        if (show) {
          f.scale.set(flicker, flicker, 0.85 + Math.random() * 0.7);
        }
      }
    }
  }

  public getPosition(target: THREE.Vector3): THREE.Vector3 {
    const t = this.chassisBody.translation();
    return target.set(
      Number.isFinite(t.x) ? t.x : 0,
      Number.isFinite(t.y) ? t.y : 0.9,
      Number.isFinite(t.z) ? t.z : 0,
    );
  }

  public getYawRadians(): number {
    const r = this.chassisBody.rotation();
    _quat.set(r.x, r.y, r.z, r.w);
    _euler.setFromQuaternion(_quat, 'YXZ');
    return Number.isFinite(_euler.y) ? _euler.y : 0;
  }

  public getLinearVelocity(target: THREE.Vector3): THREE.Vector3 {
    const lv = this.chassisBody.linvel();
    return target.set(
      Number.isFinite(lv.x) ? lv.x : 0,
      Number.isFinite(lv.y) ? lv.y : 0,
      Number.isFinite(lv.z) ? lv.z : 0,
    );
  }

  public getDeltaSpeedMs(): number {
    return this.lastSpeedMs;
  }

  public resetAt(pos: { x: number; y: number; z: number }, yaw = 0): void {
    _euler.set(0, yaw, 0, 'YXZ');
    _quat.setFromEuler(_euler);
    this.chassisBody.setTranslation(pos, true);
    this.chassisBody.setRotation(
      { x: _quat.x, y: _quat.y, z: _quat.z, w: _quat.w },
      true,
    );
    this.chassisBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.chassisBody.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.currentSteer = 0;
  }

  public dispose(): void {
    this.physicsWorld.world.removeVehicleController(this.controller);
    this.physicsWorld.world.removeRigidBody(this.chassisBody);
  }
}
