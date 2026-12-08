import * as THREE from 'three';
import { ChunkType, HighwayDefinition, InteractiveZone } from '../types/world';
import { TextureFactory } from '../assets/TextureFactory';
import { createSharedPropAssets, SharedPropAssets } from '../assets/PropMeshFactory';
import { buildHighwayChunk, BuiltHighwayChunk, CHUNK_LENGTH } from './HighwayChunkBuilder';
import {
  buildConstructionAndRadarLandmark,
  buildFuelStationLandmark,
  buildOverpassAndBillboards,
  buildTollGateLandmark,
  buildOverheadGantry,
  LandmarkBuildResult,
} from './LandmarkBuilder';

interface ManagedChunk {
  chunk: BuiltHighwayChunk;
  landmarks: LandmarkBuildResult[];
  zones: InteractiveZone[];
  tollArms: THREE.Object3D[];
}

const MAX_LAMP_INSTANCES = 48;
const MAX_PALM_INSTANCES = 96;
const MAX_BARRIER_INSTANCES = 140;
const MAX_GUARDRAIL_INSTANCES = 260;
const MAX_ROCK_INSTANCES = 96;

const _haloMat = new THREE.Matrix4();
const _haloPos = new THREE.Vector3();
const _haloScale = new THREE.Vector3(2.2, 2.2, 2.2);
const _haloQuat = new THREE.Quaternion();

export class ChunkManager {
  private scene: THREE.Scene;
  private highway: HighwayDefinition;
  private textures: TextureFactory;
  private props: SharedPropAssets;

  private sharedMaterials: {
    asphaltMat: THREE.MeshStandardMaterial;
    sandMat: THREE.MeshStandardMaterial;
    shoulderMat: THREE.MeshStandardMaterial;
  };

  private lampPoleInst: THREE.InstancedMesh;
  private lampArmInst: THREE.InstancedMesh;
  private lampHeadInst: THREE.InstancedMesh;
  private haloLeftInst: THREE.InstancedMesh;
  private haloRightInst: THREE.InstancedMesh;
  private haloGeo: THREE.PlaneGeometry;
  private haloMat: THREE.MeshBasicMaterial;

  private palmTrunkInst: THREE.InstancedMesh;
  private palmCrownInst: THREE.InstancedMesh;
  private barrierInst: THREE.InstancedMesh;
  private guardrailInst: THREE.InstancedMesh;
  private rockInst: THREE.InstancedMesh;

  private chunks = new Map<number, ManagedChunk>();
  private worldGroup = new THREE.Group();
  private instanceDirty = true;

  constructor(
    scene: THREE.Scene,
    highway: HighwayDefinition,
    textures: TextureFactory,
  ) {
    this.scene = scene;
    this.highway = highway;
    this.textures = textures;
    this.props = createSharedPropAssets();

    const asphaltTex = textures.getAsphaltTextures(
      highway.lanesPerDirection,
      highway.asphaltColor,
    );
    const sandTex = textures.getSandTextures(highway.sandColor);

    this.sharedMaterials = {
      asphaltMat: new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: asphaltTex.map,
        roughnessMap: asphaltTex.roughnessMap,
        bumpMap: asphaltTex.bumpMap,
        bumpScale: 0.032,
        roughness: 0.90,
        metalness: 0.03,
      }),
      sandMat: new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: sandTex.map,
        bumpMap: sandTex.bumpMap,
        bumpScale: 0.16,
        roughness: 0.96,
        metalness: 0.0,
      }),
      shoulderMat: new THREE.MeshStandardMaterial({
        color: new THREE.Color(highway.sandColor).multiplyScalar(0.84),
        roughness: 0.94,
        metalness: 0.02,
      }),
    };

    // InstancedMesh pools for 60 FPS low draw-call highway props
    this.lampPoleInst = new THREE.InstancedMesh(
      this.props.lampPoleGeo,
      this.props.lampPoleMat,
      MAX_LAMP_INSTANCES,
    );
    this.lampArmInst = new THREE.InstancedMesh(
      this.props.lampArmGeo,
      this.props.lampPoleMat,
      MAX_LAMP_INSTANCES,
    );
    this.lampHeadInst = new THREE.InstancedMesh(
      this.props.lampHeadGeo,
      this.props.lampHeadMat,
      MAX_LAMP_INSTANCES,
    );

    // Lamp LED halo glows
    this.haloGeo = new THREE.PlaneGeometry(1, 1);
    this.haloMat = new THREE.MeshBasicMaterial({
      map: textures.getHaloTexture(),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      opacity: 0.65,
    });
    this.haloLeftInst = new THREE.InstancedMesh(
      this.haloGeo,
      this.haloMat,
      MAX_LAMP_INSTANCES,
    );
    this.haloRightInst = new THREE.InstancedMesh(
      this.haloGeo,
      this.haloMat,
      MAX_LAMP_INSTANCES,
    );

    this.palmTrunkInst = new THREE.InstancedMesh(
      this.props.palmTrunkGeo,
      this.props.palmTrunkMat,
      MAX_PALM_INSTANCES,
    );
    this.palmCrownInst = new THREE.InstancedMesh(
      this.props.palmCrownGeo,
      this.props.palmCrownMat,
      MAX_PALM_INSTANCES,
    );

    this.barrierInst = new THREE.InstancedMesh(
      this.props.barrierGeo,
      this.props.barrierMat,
      MAX_BARRIER_INSTANCES,
    );
    this.guardrailInst = new THREE.InstancedMesh(
      this.props.guardrailGeo,
      this.props.guardrailMat,
      MAX_GUARDRAIL_INSTANCES,
    );
    this.rockInst = new THREE.InstancedMesh(
      this.props.rockGeo,
      this.props.rockMat,
      MAX_ROCK_INSTANCES,
    );

    [
      this.lampPoleInst,
      this.lampArmInst,
      this.lampHeadInst,
      this.haloLeftInst,
      this.haloRightInst,
      this.palmTrunkInst,
      this.palmCrownInst,
      this.barrierInst,
      this.guardrailInst,
      this.rockInst,
    ].forEach((inst) => {
      inst.frustumCulled = false;
      inst.count = 0;
      this.worldGroup.add(inst);
    });

    this.scene.add(this.worldGroup);
  }

  public setHighway(highway: HighwayDefinition): void {
    this.highway = highway;
    this.clearAllChunks();

    const asphaltTex = this.textures.getAsphaltTextures(
      highway.lanesPerDirection,
      highway.asphaltColor,
    );
    const sandTex = this.textures.getSandTextures(highway.sandColor);

    this.sharedMaterials.asphaltMat.map = asphaltTex.map;
    this.sharedMaterials.asphaltMat.roughnessMap = asphaltTex.roughnessMap;
    this.sharedMaterials.asphaltMat.bumpMap = asphaltTex.bumpMap;
    this.sharedMaterials.asphaltMat.needsUpdate = true;

    this.sharedMaterials.sandMat.map = sandTex.map;
    this.sharedMaterials.sandMat.bumpMap = sandTex.bumpMap;
    this.sharedMaterials.sandMat.needsUpdate = true;

    this.sharedMaterials.shoulderMat.color
      .set(highway.sandColor)
      .multiplyScalar(0.84);
  }

  private resolveChunkType(index: number): ChunkType {
    if (index <= 0) return 'standard';
    if (index % this.highway.tollIntervalChunks === 0) return 'toll-gate';
    if (index % this.highway.fuelIntervalChunks === 4) return 'fuel-station';
    if (index % 6 === 3) return 'overpass';
    if (index % 5 === 2) return 'construction';
    return 'standard';
  }

  public update(playerZ: number, dt: number): void {
    const currentIdx = Math.floor(playerZ / CHUNK_LENGTH);
    const minIdx = currentIdx - 2;
    const maxIdx = currentIdx + 7;

    let changed = false;

    for (const [idx, managed] of this.chunks.entries()) {
      if (idx < minIdx || idx > maxIdx) {
        this.worldGroup.remove(managed.chunk.group);
        managed.chunk.dispose();
        managed.landmarks.forEach((lm) => {
          this.worldGroup.remove(lm.group);
          lm.dispose();
        });
        this.chunks.delete(idx);
        changed = true;
      }
    }

    for (let idx = minIdx; idx <= maxIdx; idx++) {
      if (!this.chunks.has(idx)) {
        const type = this.resolveChunkType(idx);
        const chunk = buildHighwayChunk(
          idx,
          type,
          this.highway,
          this.textures,
          this.sharedMaterials,
        );
        this.worldGroup.add(chunk.group);

        const landmarks: LandmarkBuildResult[] = [];
        const zones: InteractiveZone[] = [];
        const tollArms: THREE.Object3D[] = [];

        // Place an iconic bilingual gantry right ahead of spawn (chunk 1) and periodically
        if (idx === 1 || (idx > 1 && idx % 4 === 1 && type !== 'toll-gate')) {
          const gantry = buildOverheadGantry(
            Math.abs(idx),
            idx * CHUNK_LENGTH + 22,
            this.highway,
            this.textures,
          );
          this.worldGroup.add(gantry.group);
          landmarks.push(gantry);
        }

        if (type === 'fuel-station') {
          const lm = buildFuelStationLandmark(
            idx,
            idx * CHUNK_LENGTH,
            this.highway,
            this.textures,
          );
          this.worldGroup.add(lm.group);
          landmarks.push(lm);
          zones.push(...lm.zones);
        } else if (type === 'toll-gate') {
          const lm = buildTollGateLandmark(
            idx,
            idx * CHUNK_LENGTH,
            this.highway,
            this.textures,
          );
          this.worldGroup.add(lm.group);
          landmarks.push(lm);
          zones.push(...lm.zones);
          tollArms.push(...lm.tollArms);
        } else if (type === 'overpass') {
          const lm = buildOverpassAndBillboards(
            idx,
            idx * CHUNK_LENGTH,
            this.highway,
            this.textures,
          );
          this.worldGroup.add(lm.group);
          landmarks.push(lm);
        } else if (type === 'construction') {
          const lm = buildConstructionAndRadarLandmark(
            idx,
            idx * CHUNK_LENGTH,
            this.highway,
          );
          this.worldGroup.add(lm.group);
          landmarks.push(lm);
          zones.push(...lm.zones);
        }

        this.chunks.set(idx, { chunk, landmarks, zones, tollArms });
        changed = true;
      }
    }

    if (changed || this.instanceDirty) {
      this.rebuildInstanceBuffers();
      this.instanceDirty = false;
    }

    // Animate toll gate barrier arms lifting on player approach
    for (const managed of this.chunks.values()) {
      for (const z of managed.zones) {
        if (z.type !== 'toll-gate') continue;
        const dist = z.zStart - playerZ;
        const shouldOpen = dist < 42 && dist > -18;
        const targetRot = shouldOpen ? -Math.PI * 0.44 : 0;
        for (const arm of managed.tollArms) {
          arm.rotation.z = THREE.MathUtils.damp(arm.rotation.z, targetRot, 8, dt);
        }
      }
    }
  }

  private rebuildInstanceBuffers(): void {
    let lampCount = 0;
    let palmCount = 0;
    let barrierCount = 0;
    let railCount = 0;
    let rockCount = 0;

    for (const { chunk } of this.chunks.values()) {
      const inst = chunk.instances;

      for (const m of inst.lamps) {
        if (lampCount >= MAX_LAMP_INSTANCES) break;
        this.lampPoleInst.setMatrixAt(lampCount, m);
        this.lampArmInst.setMatrixAt(lampCount, m);
        this.lampHeadInst.setMatrixAt(lampCount, m);

        // Compute left/right LED head halo positions without per-loop Vector3 allocations
        _haloPos.setFromMatrixPosition(m);
        _haloPos.x -= 2.6;
        _haloPos.y += 8.95;
        _haloMat.compose(_haloPos, _haloQuat, _haloScale);
        this.haloLeftInst.setMatrixAt(lampCount, _haloMat);

        _haloPos.x += 5.2;
        _haloMat.compose(_haloPos, _haloQuat, _haloScale);
        this.haloRightInst.setMatrixAt(lampCount, _haloMat);
        lampCount++;
      }

      for (const p of inst.palms) {
        if (palmCount >= MAX_PALM_INSTANCES) break;
        this.palmTrunkInst.setMatrixAt(palmCount, p.matrix);
        this.palmCrownInst.setMatrixAt(palmCount, p.matrix);
        this.palmCrownInst.setColorAt(palmCount, p.colorTint);
        palmCount++;
      }

      for (const m of inst.barriers) {
        if (barrierCount >= MAX_BARRIER_INSTANCES) break;
        this.barrierInst.setMatrixAt(barrierCount, m);
        barrierCount++;
      }

      for (const m of inst.guardrails) {
        if (railCount >= MAX_GUARDRAIL_INSTANCES) break;
        this.guardrailInst.setMatrixAt(railCount, m);
        railCount++;
      }

      for (const r of inst.rocks) {
        if (rockCount >= MAX_ROCK_INSTANCES) break;
        this.rockInst.setMatrixAt(rockCount, r.matrix);
        this.rockInst.setColorAt(rockCount, r.colorTint);
        rockCount++;
      }
    }

    this.lampPoleInst.count = lampCount;
    this.lampArmInst.count = lampCount;
    this.lampHeadInst.count = lampCount;
    this.haloLeftInst.count = lampCount;
    this.haloRightInst.count = lampCount;

    this.palmTrunkInst.count = palmCount;
    this.palmCrownInst.count = palmCount;
    this.barrierInst.count = barrierCount;
    this.guardrailInst.count = railCount;
    this.rockInst.count = rockCount;

    [
      this.lampPoleInst,
      this.lampArmInst,
      this.lampHeadInst,
      this.haloLeftInst,
      this.haloRightInst,
      this.palmTrunkInst,
      this.palmCrownInst,
      this.barrierInst,
      this.guardrailInst,
      this.rockInst,
    ].forEach((mesh) => {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    });
  }

  public getActiveZones(): InteractiveZone[] {
    const out: InteractiveZone[] = [];
    for (const managed of this.chunks.values()) {
      for (const z of managed.zones) {
        out.push(z);
      }
    }
    return out;
  }

  public clearAllChunks(): void {
    for (const managed of this.chunks.values()) {
      this.worldGroup.remove(managed.chunk.group);
      managed.chunk.dispose();
      managed.landmarks.forEach((lm) => {
        this.worldGroup.remove(lm.group);
        lm.dispose();
      });
    }
    this.chunks.clear();
    this.instanceDirty = true;
  }

  public dispose(): void {
    this.clearAllChunks();
    this.scene.remove(this.worldGroup);
    this.sharedMaterials.asphaltMat.dispose();
    this.sharedMaterials.sandMat.dispose();
    this.sharedMaterials.shoulderMat.dispose();
    this.haloGeo.dispose();
    this.haloMat.dispose();
    this.props.dispose();
  }
}
