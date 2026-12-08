import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { HighwayDefinition } from '../types/world';
import { VEHICLES } from '../data/vehicles';
import { TextureFactory } from '../assets/TextureFactory';
import { buildVehicleMesh, VehicleVisualRig } from '../assets/VehicleMeshFactory';
import { PhysicsWorld } from '../physics/PhysicsWorld';

interface TrafficAgent {
  id: number;
  rig: VehicleVisualRig;
  body: RAPIER.RigidBody;
  colliderHandle: number;
  direction: 1 | -1; // +1 = same direction as player (+Z), -1 = oncoming (-Z)
  laneIndex: number;
  targetLaneIndex: number;
  x: number;
  z: number;
  speedMs: number;
  desiredSpeedMs: number;
  length: number;
  width: number;
  nearMissAwarded: boolean;
  hornCooldown: number;
  signalBlinkTimer: number;
  isBraking: boolean;
  isRival: boolean;
  rivalName: string;
}

export interface NearMissEvent {
  speedKmh: number;
  wrongWay: boolean;
  clearanceM: number;
}

export interface ActiveDuelStatus {
  active: boolean;
  rivalName: string;
  distanceRemainingM: number;
  leadMeters: number;
  finished: boolean;
  playerWon: boolean;
}

const TRAFFIC_COLORS = [
  '#f1f5f9', // white
  '#cbd5e1', // silver
  '#1e293b', // dark slate
  '#334155', // charcoal
  '#0f172a', // taxi black
  '#eab308', // alexandria taxi / gold
  '#991b1b', // maroon
  '#1d4ed8', // cobalt
];

const RIVAL_NAMES = [
  'Cairo Nighthawk',
  'Alex GT-R',
  'Giza Phantom',
  'Delta Ghost',
  'Maadi Apex',
];

const DUEL_DISTANCE_M = 2000;

export class TrafficManager {
  private scene: THREE.Scene;
  private physics: PhysicsWorld;
  private highway: HighwayDefinition;
  private textures: TextureFactory;

  private agents: TrafficAgent[] = [];
  private colliderMap = new Map<number, TrafficAgent>();
  private nextId = 1;

  // Active Rival Duel
  private duelAgentId: number | null = null;
  private duelStartZ = 0;
  private duelRivalName = '';

  // Active Police Pursuit Cruiser
  private policeRig: VehicleVisualRig | null = null;
  private policeBody: RAPIER.RigidBody | null = null;
  private policeColliderHandle: number | null = null;
  private policeX = -8;
  private policeZ = -30;
  private policeSpeedMs = 30;
  private policeFlashTimer = 0;

  constructor(
    scene: THREE.Scene,
    physics: PhysicsWorld,
    highway: HighwayDefinition,
    textures: TextureFactory,
  ) {
    this.scene = scene;
    this.physics = physics;
    this.highway = highway;
    this.textures = textures;
  }

  public setHighway(highway: HighwayDefinition): void {
    this.highway = highway;
    this.reset(0);
  }

  private getLaneX(direction: 1 | -1, laneIndex: number): number {
    const medianHalf = this.highway.medianWidth * 0.5;
    const offset = medianHalf + (laneIndex + 0.5) * this.highway.laneWidth;
    // Right carriageway (same dir +Z) is at -X; oncoming (-Z) is at +X
    return direction === 1 ? -offset : offset;
  }

  public spawnInitial(playerZ: number): void {
    this.clearAll();
    const count = Math.round(16 * this.highway.trafficDensity);
    for (let i = 0; i < count; i++) {
      const ahead = i < count * 0.72;
      const z = ahead
        ? playerZ + 45 + i * 24 + Math.random() * 14
        : playerZ - 35 - i * 18;
      this.spawnAgent(z, playerZ);
    }
  }

  private spawnAgent(z: number, playerZ: number): void {
    const direction: 1 | -1 = Math.random() < 0.68 ? 1 : -1;
    const lanes = this.highway.lanesPerDirection;
    const laneIndex = Math.floor(Math.random() * lanes);
    const x = this.getLaneX(direction, laneIndex);

    if (Math.abs(z - playerZ) < 32 && direction === 1) {
      z = playerZ + 58 + Math.random() * 120;
    }
    for (const other of this.agents) {
      if (
        other.direction === direction &&
        other.laneIndex === laneIndex &&
        Math.abs(other.z - z) < 22
      ) {
        return;
      }
    }

    // Designate ~15% of fast inner-lane same-direction cars as street Rivals
    const makeRival = direction === 1 && laneIndex <= 1 && Math.random() < 0.22;
    const chosen = makeRival
      ? VEHICLES.find((v) => v.id === 'toyota-supra') ??
        VEHICLES.find((v) => v.id === 'luxury-sedan') ??
        VEHICLES[0]
      : laneIndex === lanes - 1 && Math.random() < 0.45
        ? VEHICLES.find((v) => v.id === 'egypt-microbus') ?? VEHICLES[0]
        : VEHICLES[Math.floor(Math.random() * VEHICLES.length)];

    const color = makeRival
      ? chosen.id === 'toyota-supra'
        ? '#eab308'
        : '#dc2626'
      : chosen.id === 'egypt-microbus'
        ? '#f4f4f5'
        : TRAFFIC_COLORS[Math.floor(Math.random() * TRAFFIC_COLORS.length)];

    const rig = buildVehicleMesh(
      chosen,
      color,
      makeRival ? 'metallic' : 'gloss',
      chosen.defaultWheelStyle,
      this.textures,
      { isPlayer: false },
    );
    rig.root.position.set(x, chosen.wheelRadius + 0.14, z);
    rig.root.rotation.y = direction === 1 ? 0 : Math.PI;
    this.scene.add(rig.root);

    const bodyDesc = RAPIER.RigidBodyDesc.kinematicPositionBased()
      .setTranslation(x, chosen.wheelRadius + 0.25, z)
      .setRotation(
        direction === 1
          ? { x: 0, y: 0, z: 0, w: 1 }
          : { x: 0, y: 1, z: 0, w: 0 },
      );
    const body = this.physics.world.createRigidBody(bodyDesc);
    const col = this.physics.world.createCollider(
      RAPIER.ColliderDesc.cuboid(
        chosen.width * 0.46,
        chosen.height * 0.38,
        chosen.length * 0.47,
      )
        .setFriction(0.2)
        .setRestitution(0.25),
      body,
    );

    const laneSpeedKmh = makeRival
      ? 122 + Math.random() * 18
      : 98 - laneIndex * 11 + (Math.random() - 0.5) * 14;
    const speedMs = Math.max(55, laneSpeedKmh) / 3.6;

    const agent: TrafficAgent = {
      id: this.nextId++,
      rig,
      body,
      colliderHandle: col.handle,
      direction,
      laneIndex,
      targetLaneIndex: laneIndex,
      x,
      z,
      speedMs,
      desiredSpeedMs: speedMs,
      length: chosen.length,
      width: chosen.width,
      nearMissAwarded: false,
      hornCooldown: 0,
      signalBlinkTimer: 0,
      isBraking: false,
      isRival: makeRival,
      rivalName: RIVAL_NAMES[this.nextId % RIVAL_NAMES.length],
    };

    this.agents.push(agent);
    this.colliderMap.set(col.handle, agent);
  }

  public isPlayerDrafting(playerPos: THREE.Vector3): boolean {
    if (playerPos.x >= 0) return false;
    for (const a of this.agents) {
      if (a.direction !== 1) continue;
      const dz = a.z - playerPos.z;
      if (dz > 5 && dz < 28 && Math.abs(a.x - playerPos.x) < 1.9) {
        return true;
      }
    }
    return false;
  }

  public findRivalAhead(
    playerPos: THREE.Vector3,
  ): { id: number; name: string; distanceM: number } | null {
    if (this.duelAgentId !== null) return null;
    let best: { id: number; name: string; distanceM: number } | null = null;
    for (const a of this.agents) {
      if (!a.isRival || a.direction !== 1) continue;
      const dz = a.z - playerPos.z;
      const dx = Math.abs(a.x - playerPos.x);
      if (dz > 3 && dz < 55 && dx < 6.5) {
        if (!best || dz < best.distanceM) {
          best = { id: a.id, name: a.rivalName, distanceM: dz };
        }
      }
    }
    return best;
  }

  public startRivalDuel(rivalId: number, playerZ: number): string | null {
    const rival = this.agents.find((a) => a.id === rivalId);
    if (!rival) return null;
    this.duelAgentId = rival.id;
    this.duelStartZ = playerZ;
    this.duelRivalName = rival.rivalName;
    rival.desiredSpeedMs = 205 / 3.6; // ~205 km/h fierce rival pace
    return rival.rivalName;
  }

  public getDuelStatus(playerZ: number): ActiveDuelStatus | null {
    if (this.duelAgentId === null) return null;
    const rival = this.agents.find((a) => a.id === this.duelAgentId);
    const driven = Math.max(0, playerZ - this.duelStartZ);
    const remaining = Math.max(0, DUEL_DISTANCE_M - driven);
    const leadMeters = rival ? playerZ - rival.z : 120;
    const finished = remaining <= 0 || !rival;
    const playerWon = finished && (rival ? playerZ >= rival.z : true);

    if (finished) {
      this.duelAgentId = null;
    }

    return {
      active: !finished,
      rivalName: this.duelRivalName,
      distanceRemainingM: Math.round(remaining),
      leadMeters: Math.round(leadMeters),
      finished,
      playerWon,
    };
  }

  public cancelDuel(): void {
    this.duelAgentId = null;
  }

  public spawnPoliceCruiser(playerPos: THREE.Vector3): void {
    if (this.policeRig) return;
    const cruiserSpec =
      VEHICLES.find((v) => v.id === 'luxury-sedan') ?? VEHICLES[0];
    const rig = buildVehicleMesh(
      cruiserSpec,
      '#f8fafc',
      'gloss',
      'sport',
      this.textures,
      { isPlayer: false, isPolice: true },
    );
    this.policeX = Math.min(-2.8, Math.max(-14, playerPos.x - 3.6));
    this.policeZ = playerPos.z - 28;
    this.policeSpeedMs = 42;
    rig.root.position.set(this.policeX, cruiserSpec.wheelRadius + 0.14, this.policeZ);
    this.scene.add(rig.root);

    const bodyDesc = RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(
      this.policeX,
      cruiserSpec.wheelRadius + 0.25,
      this.policeZ,
    );
    const body = this.physics.world.createRigidBody(bodyDesc);
    const col = this.physics.world.createCollider(
      RAPIER.ColliderDesc.cuboid(
        cruiserSpec.width * 0.45,
        cruiserSpec.height * 0.36,
        cruiserSpec.length * 0.46,
      ).setFriction(0.2),
      body,
    );

    this.policeRig = rig;
    this.policeBody = body;
    this.policeColliderHandle = col.handle;
  }

  public despawnPolice(): void {
    if (this.policeRig) {
      this.scene.remove(this.policeRig.root);
      this.policeRig.dispose();
      this.policeRig = null;
    }
    if (this.policeBody) {
      try {
        this.physics.world.removeRigidBody(this.policeBody);
      } catch {
        // Safe cleanup guard
      }
      this.policeBody = null;
    }
    this.policeColliderHandle = null;
  }

  public update(
    dt: number,
    playerPos: THREE.Vector3,
    playerSpeedKmh: number,
    playerWidth: number,
    onNearMiss: (evt: NearMissEvent) => void,
    onHonkReaction: () => void,
  ): void {
    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    const targetCount = Math.round(16 * this.highway.trafficDensity);
    const lanes = this.highway.lanesPerDirection;
    const medianHalf = this.highway.medianWidth * 0.5;

    for (let i = this.agents.length - 1; i >= 0; i--) {
      const a = this.agents[i];
      if (!a) continue;
      a.hornCooldown = Math.max(0, a.hornCooldown - safeDt);

      const isDuelRival = a.id === this.duelAgentId;

      // Recycle far-behind or far-ahead vehicles (never despawn active duel rival prematurely)
      if (!isDuelRival && (a.z < playerPos.z - 95 || a.z > playerPos.z + 340)) {
        this.removeAgent(i);
        continue;
      }

      // If this is the active Duel Rival, rubber-band competitively while staying within highway speed physics
      if (isDuelRival) {
        const dzRival = a.z - playerPos.z;
        const targetKmh =
          dzRival < -20 ? 235 : dzRival > 65 ? 172 : 208;
        a.desiredSpeedMs = targetKmh / 3.6;
      }

      // 1. Forward following check in same direction & lane
      let closestDist = 999;
      let aheadSpeed = a.desiredSpeedMs;
      for (const other of this.agents) {
        if (other.id === a.id || other.direction !== a.direction) continue;
        if (Math.abs(other.x - a.x) > 2.1) continue;
        const dz = (other.z - a.z) * a.direction;
        if (dz > 0 && dz < closestDist) {
          closestDist = dz;
          aheadSpeed = other.speedMs;
        }
      }

      // Also check player if ahead in same direction & lane
      if (a.direction === 1 && Math.abs(playerPos.x - a.x) < 2.2) {
        const dzPlayer = playerPos.z - a.z;
        if (dzPlayer > 0 && dzPlayer < closestDist) {
          closestDist = dzPlayer;
          aheadSpeed = Math.max(0, playerSpeedKmh / 3.6);
          if (dzPlayer < 16 && a.hornCooldown <= 0 && a.speedMs > aheadSpeed + 4) {
            a.hornCooldown = 3.5;
            onHonkReaction();
          }
        }
      }

      a.isBraking = false;
      if (closestDist < (isDuelRival ? 32 : 22)) {
        if (a.targetLaneIndex === a.laneIndex && closestDist < (isDuelRival ? 28 : 18)) {
          const candidates = [a.laneIndex - 1, a.laneIndex + 1].filter(
            (l) => l >= 0 && l < lanes,
          );
          for (const cand of candidates) {
            const candX = this.getLaneX(a.direction, cand);
            const blocked =
              (a.direction === 1 &&
                Math.abs(playerPos.x - candX) < 2.3 &&
                Math.abs(playerPos.z - a.z) < 20) ||
              this.agents.some(
                (o) =>
                  o.id !== a.id &&
                  o.direction === a.direction &&
                  Math.abs(o.x - candX) < 2.1 &&
                  Math.abs(o.z - a.z) < 22,
              );
            if (!blocked) {
              a.targetLaneIndex = cand;
              break;
            }
          }
        }
        const safeTarget = Math.max(4, Math.min(a.desiredSpeedMs, aheadSpeed * 0.92));
        if (closestDist < 12) {
          a.speedMs = THREE.MathUtils.damp(a.speedMs, Math.min(safeTarget, 3), 7, safeDt);
          a.isBraking = true;
        } else {
          a.speedMs = THREE.MathUtils.damp(a.speedMs, safeTarget, 3.5, safeDt);
          a.isBraking = a.speedMs > safeTarget + 1.5;
        }
      } else {
        a.speedMs = THREE.MathUtils.damp(a.speedMs, a.desiredSpeedMs, 2.2, safeDt);
      }

      // Smooth lane change interpolation
      const targetX = this.getLaneX(a.direction, a.targetLaneIndex);
      const dx = targetX - a.x;
      if (Math.abs(dx) > 0.08) {
        a.x = THREE.MathUtils.damp(a.x, targetX, 3.8, safeDt);
        a.signalBlinkTimer += safeDt;
      } else {
        a.x = targetX;
        a.laneIndex = a.targetLaneIndex;
        a.signalBlinkTimer = 0;
      }

      a.z += a.direction * a.speedMs * safeDt;

      const yaw = a.direction === 1 ? 0 : Math.PI;
      const steerTilt = Math.max(-0.14, Math.min(0.14, dx * 0.08));
      a.rig.root.position.set(a.x, 0.5, a.z);
      a.rig.root.rotation.y = yaw + steerTilt * a.direction;

      for (const w of a.rig.wheels) {
        w.spin.rotation.x += (a.speedMs / 0.35) * safeDt;
      }
      a.rig.tailLightMaterial.emissiveIntensity = a.isBraking ? 3.8 : 1.3;
      a.rig.brakeStripMaterial.emissiveIntensity = a.isBraking ? 4.2 : 0.4;
      const blinkOn = Math.floor(a.signalBlinkTimer * 3.5) % 2 === 0;
      a.rig.leftSignalMaterial.emissiveIntensity = dx > 0.1 && blinkOn ? 3.2 : 0;
      a.rig.rightSignalMaterial.emissiveIntensity = dx < -0.1 && blinkOn ? 3.2 : 0;

      a.body.setNextKinematicTranslation({ x: a.x, y: 0.54, z: a.z });

      // Near-miss detection: lateral edge clearance <= 1.5m while passing above 85 km/h
      if (!a.nearMissAwarded && playerSpeedKmh >= 85) {
        const distZ = Math.abs(playerPos.z - a.z);
        const edgeGapX =
          Math.abs(playerPos.x - a.x) - (playerWidth * 0.5 + a.width * 0.5);
        if (distZ < a.length * 0.72 && edgeGapX > 0.04 && edgeGapX <= 1.55) {
          a.nearMissAwarded = true;
          onNearMiss({
            speedKmh: playerSpeedKmh,
            wrongWay: playerPos.x > medianHalf,
            clearanceM: Number(edgeGapX.toFixed(2)),
          });
        }
      }
    }

    // Update active Police Cruiser pursuit interceptor
    if (this.policeRig && this.policeBody) {
      this.policeFlashTimer += safeDt;
      const targetPoliceZ = playerPos.z - 14;
      const dz = targetPoliceZ - this.policeZ;
      const playerMs = Math.max(25, playerSpeedKmh / 3.6);
      const desiredPoliceSpeed = THREE.MathUtils.clamp(playerMs + dz * 1.4, 24, 72);
      this.policeSpeedMs = THREE.MathUtils.damp(
        this.policeSpeedMs,
        desiredPoliceSpeed,
        4.0,
        safeDt,
      );
      this.policeZ += this.policeSpeedMs * safeDt;

      // Stay in an adjacent lane near the player
      const targetLaneX =
        playerPos.x < -medianHalf - 4.5
          ? playerPos.x + this.highway.laneWidth
          : playerPos.x - this.highway.laneWidth;
      this.policeX = THREE.MathUtils.damp(this.policeX, targetLaneX, 3.2, safeDt);

      this.policeRig.root.position.set(this.policeX, 0.5, this.policeZ);
      this.policeBody.setNextKinematicTranslation({
        x: this.policeX,
        y: 0.54,
        z: this.policeZ,
      });

      for (const w of this.policeRig.wheels) {
        w.spin.rotation.x += (this.policeSpeedMs / 0.35) * safeDt;
      }
      const redPhase = Math.floor(this.policeFlashTimer * 6.5) % 2 === 0;
      if (this.policeRig.policeRedMat) {
        this.policeRig.policeRedMat.emissiveIntensity = redPhase ? 5.0 : 0.2;
      }
      if (this.policeRig.policeBlueMat) {
        this.policeRig.policeBlueMat.emissiveIntensity = redPhase ? 0.2 : 5.0;
      }
    }

    // Keep traffic populated ahead
    while (this.agents.length < targetCount) {
      const spawnZ = playerPos.z + 110 + Math.random() * 190;
      const prevLen = this.agents.length;
      this.spawnAgent(spawnZ, playerPos.z);
      if (this.agents.length === prevLen) break;
    }
  }

  public isTrafficCollider(handle: number): boolean {
    return this.colliderMap.has(handle) || handle === this.policeColliderHandle;
  }

  private removeAgent(index: number): void {
    const a = this.agents[index];
    if (!a) return;
    if (a.id === this.duelAgentId) {
      this.duelAgentId = null;
    }
    this.colliderMap.delete(a.colliderHandle);
    this.scene.remove(a.rig.root);
    a.rig.dispose();
    try {
      this.physics.world.removeRigidBody(a.body);
    } catch {
      // Safe guard
    }
    this.agents.splice(index, 1);
  }

  public clearAll(): void {
    this.duelAgentId = null;
    this.despawnPolice();
    while (this.agents.length > 0) {
      this.removeAgent(this.agents.length - 1);
    }
  }

  public reset(playerZ: number): void {
    this.spawnInitial(playerZ);
  }

  public dispose(): void {
    this.clearAll();
  }
}
