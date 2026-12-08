import * as THREE from 'three';
import { ChunkType, HighwayDefinition } from '../types/world';
import { TextureFactory } from '../assets/TextureFactory';

export const CHUNK_LENGTH = 80;

export interface ChunkInstanceTransforms {
  lamps: THREE.Matrix4[];
  palms: { matrix: THREE.Matrix4; colorTint: THREE.Color }[];
  barriers: THREE.Matrix4[];
  guardrails: THREE.Matrix4[];
  rocks: { matrix: THREE.Matrix4; colorTint: THREE.Color }[];
}

export interface BuiltHighwayChunk {
  index: number;
  zStart: number;
  type: ChunkType;
  group: THREE.Group;
  instances: ChunkInstanceTransforms;
  dispose: () => void;
}

const _dummy = new THREE.Object3D();

function seededRand(seed: number): () => number {
  let s = (seed * 9301 + 49297) % 233280;
  if (s <= 0) s += 233280;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

export function buildHighwayChunk(
  index: number,
  type: ChunkType,
  highway: HighwayDefinition,
  textures: TextureFactory,
  sharedMaterials: {
    asphaltMat: THREE.MeshStandardMaterial;
    sandMat: THREE.MeshStandardMaterial;
    shoulderMat: THREE.MeshStandardMaterial;
  },
): BuiltHighwayChunk {
  const zStart = index * CHUNK_LENGTH;
  const zCenter = zStart + CHUNK_LENGTH * 0.5;
  const group = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];

  const carriagewayW = highway.lanesPerDirection * highway.laneWidth;
  const medianHalf = highway.medianWidth * 0.5;
  const rightCenterX = -(medianHalf + carriagewayW * 0.5);
  const leftCenterX = medianHalf + carriagewayW * 0.5;
  const roadEdgeX = medianHalf + carriagewayW;

  // 1. Right & Left Carriageway Asphalt Surfaces (Y = 0.03 above terrain to avoid Z-fighting)
  const roadGeo = new THREE.PlaneGeometry(carriagewayW, CHUNK_LENGTH);
  roadGeo.rotateX(-Math.PI / 2);
  disposables.push(roadGeo);

  const rightRoad = new THREE.Mesh(roadGeo, sharedMaterials.asphaltMat);
  rightRoad.position.set(rightCenterX, 0.03, zCenter);
  rightRoad.receiveShadow = true;
  group.add(rightRoad);

  const leftRoad = new THREE.Mesh(roadGeo, sharedMaterials.asphaltMat);
  leftRoad.position.set(leftCenterX, 0.03, zCenter);
  leftRoad.receiveShadow = true;
  group.add(leftRoad);

  // 2. Paved / gravel shoulders & median strip (Y = 0.015)
  const shoulderGeo = new THREE.PlaneGeometry(highway.shoulderWidth, CHUNK_LENGTH);
  shoulderGeo.rotateX(-Math.PI / 2);
  disposables.push(shoulderGeo);

  const rightShoulder = new THREE.Mesh(shoulderGeo, sharedMaterials.shoulderMat);
  rightShoulder.position.set(
    -(roadEdgeX + highway.shoulderWidth * 0.5),
    0.015,
    zCenter,
  );
  rightShoulder.receiveShadow = true;
  group.add(rightShoulder);

  const leftShoulder = new THREE.Mesh(shoulderGeo, sharedMaterials.shoulderMat);
  leftShoulder.position.set(
    roadEdgeX + highway.shoulderWidth * 0.5,
    0.015,
    zCenter,
  );
  leftShoulder.receiveShadow = true;
  group.add(leftShoulder);

  // 3. Undulating Desert Sand Terrain on both flanks (extends 180m out into horizon fog)
  const desertWidth = 175;
  const desertGeo = new THREE.PlaneGeometry(desertWidth, CHUNK_LENGTH, 10, 6);
  desertGeo.rotateX(-Math.PI / 2);
  const posAttr = desertGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const lx = posAttr.getX(i);
    const lz = posAttr.getZ(i) + zCenter;
    const distFromRoad = Math.abs(lx) - desertWidth * 0.5;
    // Keep inner edge flush at y=0, roll into dunes further out
    const edgeDist = desertWidth * 0.5 - Math.abs(lx);
    const ramp = THREE.MathUtils.smoothstep(edgeDist, 0, 45);
    const duneHeight =
      (Math.sin(lz * 0.038 + lx * 0.05) * 2.4 +
        Math.cos(lz * 0.021 - lx * 0.035) * 1.8 +
        1.4) *
      ramp;
    void distFromRoad;
    posAttr.setY(i, Math.max(0, duneHeight));
  }
  desertGeo.computeVertexNormals();
  disposables.push(desertGeo);

  // Mirror geometry for right and left flanks
  const rightDesert = new THREE.Mesh(desertGeo, sharedMaterials.sandMat);
  rightDesert.position.set(
    -(roadEdgeX + highway.shoulderWidth + desertWidth * 0.5 - 1.5),
    -0.01,
    zCenter,
  );
  rightDesert.receiveShadow = true;
  group.add(rightDesert);

  const leftDesert = new THREE.Mesh(desertGeo, sharedMaterials.sandMat);
  leftDesert.position.set(
    roadEdgeX + highway.shoulderWidth + desertWidth * 0.5 - 1.5,
    -0.01,
    zCenter,
  );
  leftDesert.scale.x = -1;
  leftDesert.receiveShadow = true;
  group.add(leftDesert);

  // Median ground strip
  const medGeo = new THREE.PlaneGeometry(highway.medianWidth + 0.4, CHUNK_LENGTH);
  medGeo.rotateX(-Math.PI / 2);
  disposables.push(medGeo);
  const medMesh = new THREE.Mesh(medGeo, sharedMaterials.sandMat);
  medMesh.position.set(0, 0.012, zCenter);
  medMesh.receiveShadow = true;
  group.add(medMesh);

  // 4. Instance transforms for lamps, barriers, guardrails, date palms, and desert rocks
  const rand = seededRand(index + 101);
  const instances: ChunkInstanceTransforms = {
    lamps: [],
    palms: [],
    barriers: [],
    guardrails: [],
    rocks: [],
  };

  // Median street lamps spaced every ~26.6m (3 per 80m chunk)
  for (let i = 0; i < 3; i++) {
    const lz = zStart + 13.3 + i * 26.6;
    _dummy.position.set(0, 0, lz);
    _dummy.rotation.set(0, 0, 0);
    _dummy.scale.set(1, 1, 1);
    _dummy.updateMatrix();
    instances.lamps.push(_dummy.matrix.clone());
  }

  // Median barriers & outer guardrails (10 segments of 8m per 80m chunk)
  for (let s = 0; s < 10; s++) {
    const sz = zStart + 4 + s * 8;
    _dummy.position.set(0, 0, sz);
    _dummy.rotation.set(0, 0, 0);
    _dummy.scale.set(1, 1, 1);
    _dummy.updateMatrix();
    instances.barriers.push(_dummy.matrix.clone());

    // Skip outer right guardrail on fuel-station chunk so player can pull into the station!
    if (type !== 'fuel-station') {
      _dummy.position.set(-(roadEdgeX + highway.shoulderWidth + 0.3), 0, sz);
      _dummy.updateMatrix();
      instances.guardrails.push(_dummy.matrix.clone());
    }
    _dummy.position.set(roadEdgeX + highway.shoulderWidth + 0.3, 0, sz);
    _dummy.updateMatrix();
    instances.guardrails.push(_dummy.matrix.clone());
  }

  // Date palms along highway shoulders & desert clusters
  const palmCount = highway.theme === 'coastal' ? 7 : highway.theme === 'urban-ring' ? 3 : 5;
  for (let p = 0; p < palmCount; p++) {
    const side = p % 2 === 0 ? -1 : 1;
    // Keep right shoulder clear when there is a fuel station
    if (type === 'fuel-station' && side === -1) continue;
    const px =
      side * (roadEdgeX + highway.shoulderWidth + 3.5 + rand() * 14);
    const pz = zStart + 6 + rand() * (CHUNK_LENGTH - 12);
    const sc = 0.84 + rand() * 0.34;
    _dummy.position.set(px, 0, pz);
    _dummy.rotation.set(0, rand() * Math.PI * 2, (rand() - 0.5) * 0.08);
    _dummy.scale.set(sc, sc, sc);
    _dummy.updateMatrix();
    const tint = new THREE.Color().setHSL(
      0.24 + (rand() - 0.5) * 0.04,
      0.38,
      0.32 + rand() * 0.1,
    );
    instances.palms.push({ matrix: _dummy.matrix.clone(), colorTint: tint });
  }

  // Desert sandstone boulders
  for (let r = 0; r < 6; r++) {
    const side = r % 2 === 0 ? -1 : 1;
    if (type === 'fuel-station' && side === -1) continue;
    const rx = side * (roadEdgeX + highway.shoulderWidth + 8 + rand() * 32);
    const rz = zStart + 4 + rand() * (CHUNK_LENGTH - 8);
    const sc = 0.7 + rand() * 1.5;
    _dummy.position.set(rx, 0.15, rz);
    _dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    _dummy.scale.set(sc, sc * (0.7 + rand() * 0.5), sc);
    _dummy.updateMatrix();
    const tint = new THREE.Color(highway.sandColor).offsetHSL(
      0,
      0,
      (rand() - 0.5) * 0.1,
    );
    instances.rocks.push({ matrix: _dummy.matrix.clone(), colorTint: tint });
  }

  void textures;

  return {
    index,
    zStart,
    type,
    group,
    instances,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
