import * as THREE from 'three';

export interface SharedPropAssets {
  lampPoleGeo: THREE.BufferGeometry;
  lampArmGeo: THREE.BufferGeometry;
  lampHeadGeo: THREE.BufferGeometry;
  lampPoleMat: THREE.MeshStandardMaterial;
  lampHeadMat: THREE.MeshStandardMaterial;

  palmTrunkGeo: THREE.BufferGeometry;
  palmCrownGeo: THREE.BufferGeometry;
  palmTrunkMat: THREE.MeshStandardMaterial;
  palmCrownMat: THREE.MeshStandardMaterial;

  barrierGeo: THREE.BufferGeometry;
  barrierMat: THREE.MeshStandardMaterial;

  guardrailGeo: THREE.BufferGeometry;
  guardrailMat: THREE.MeshStandardMaterial;

  rockGeo: THREE.BufferGeometry;
  rockMat: THREE.MeshStandardMaterial;

  dispose: () => void;
}

export function createSharedPropAssets(): SharedPropAssets {
  // Curved double-arm median street lamp geometries
  const poleHeight = 8.4;
  const lampPoleGeo = new THREE.CylinderGeometry(0.11, 0.17, poleHeight, 10);
  lampPoleGeo.translate(0, poleHeight * 0.5, 0);

  // Curved dual arm via TubeGeometry
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-2.6, poleHeight + 0.65, 0),
    new THREE.Vector3(-1.3, poleHeight + 0.9, 0),
    new THREE.Vector3(0, poleHeight - 0.1, 0),
    new THREE.Vector3(1.3, poleHeight + 0.9, 0),
    new THREE.Vector3(2.6, poleHeight + 0.65, 0),
  ]);
  const lampArmGeo = new THREE.TubeGeometry(curve, 18, 0.065, 6, false);

  // Twin LED light heads on left & right arm tips
  const leftHead = new THREE.BoxGeometry(0.75, 0.12, 0.34);
  leftHead.translate(-2.6, poleHeight + 0.62, 0);
  const rightHead = new THREE.BoxGeometry(0.75, 0.12, 0.34);
  rightHead.translate(2.6, poleHeight + 0.62, 0);

  // Merge the two heads into one BufferGeometry manually
  const lampHeadGeo = mergeTwoBoxGeos(leftHead, rightHead);
  leftHead.dispose();
  rightHead.dispose();

  const lampPoleMat = new THREE.MeshStandardMaterial({
    color: 0x737b84,
    roughness: 0.42,
    metalness: 0.78,
  });

  const lampHeadMat = new THREE.MeshStandardMaterial({
    color: 0xe6f2ff,
    emissive: new THREE.Color(0xdbeeff),
    emissiveIntensity: 2.2,
    roughness: 0.2,
  });

  // Date palm trunk & multi-frond crown
  const palmTrunkGeo = new THREE.CylinderGeometry(0.18, 0.34, 7.6, 8);
  palmTrunkGeo.translate(0, 3.8, 0);

  const palmCrownGeo = createPalmCrownGeometry();

  const palmTrunkMat = new THREE.MeshStandardMaterial({
    color: 0x6b5239,
    roughness: 0.92,
    metalness: 0.02,
  });

  const palmCrownMat = new THREE.MeshStandardMaterial({
    color: 0x456b2e,
    roughness: 0.72,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });

  // Concrete Jersey median barrier (per 8m segment)
  const barrierGeo = new THREE.BoxGeometry(0.68, 0.88, 7.95);
  barrierGeo.translate(0, 0.44, 0);
  const barrierMat = new THREE.MeshStandardMaterial({
    color: 0x9ca3af,
    roughness: 0.88,
    metalness: 0.05,
  });

  // Steel shoulder guardrail
  const guardrailGeo = new THREE.BoxGeometry(0.18, 0.56, 7.95);
  guardrailGeo.translate(0, 0.52, 0);
  const guardrailMat = new THREE.MeshStandardMaterial({
    color: 0xb6bec8,
    roughness: 0.45,
    metalness: 0.75,
  });

  // Desert sandstone boulders
  const rockGeo = new THREE.DodecahedronGeometry(1.1, 0);
  rockGeo.scale(1.3, 0.65, 1.0);
  rockGeo.translate(0, 0.35, 0);
  const rockMat = new THREE.MeshStandardMaterial({
    color: 0xb6956c,
    roughness: 0.94,
    metalness: 0.02,
  });

  return {
    lampPoleGeo,
    lampArmGeo,
    lampHeadGeo,
    lampPoleMat,
    lampHeadMat,
    palmTrunkGeo,
    palmCrownGeo,
    palmTrunkMat,
    palmCrownMat,
    barrierGeo,
    barrierMat,
    guardrailGeo,
    guardrailMat,
    rockGeo,
    rockMat,
    dispose: () => {
      lampPoleGeo.dispose();
      lampArmGeo.dispose();
      lampHeadGeo.dispose();
      lampPoleMat.dispose();
      lampHeadMat.dispose();
      palmTrunkGeo.dispose();
      palmCrownGeo.dispose();
      palmTrunkMat.dispose();
      palmCrownMat.dispose();
      barrierGeo.dispose();
      barrierMat.dispose();
      guardrailGeo.dispose();
      guardrailMat.dispose();
      rockGeo.dispose();
      rockMat.dispose();
    },
  };
}

function mergeTwoBoxGeos(
  a: THREE.BufferGeometry,
  b: THREE.BufferGeometry,
): THREE.BufferGeometry {
  const posA = a.attributes.position.array as Float32Array;
  const posB = b.attributes.position.array as Float32Array;
  const normA = a.attributes.normal.array as Float32Array;
  const normB = b.attributes.normal.array as Float32Array;

  const idxA = a.index ? (a.index.array as Uint16Array) : null;
  const idxB = b.index ? (b.index.array as Uint16Array) : null;

  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(posA.length + posB.length);
  pos.set(posA, 0);
  pos.set(posB, posA.length);

  const norm = new Float32Array(normA.length + normB.length);
  norm.set(normA, 0);
  norm.set(normB, normA.length);

  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(norm, 3));

  if (idxA && idxB) {
    const vOffset = posA.length / 3;
    const idx = new Uint16Array(idxA.length + idxB.length);
    idx.set(idxA, 0);
    for (let i = 0; i < idxB.length; i++) {
      idx[idxA.length + i] = idxB[i] + vOffset;
    }
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
  }
  return geo;
}

function createPalmCrownGeometry(): THREE.BufferGeometry {
  // 10 arching palm fronds around top of trunk (y = 7.4)
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];

  const frondCount = 10;
  let vertOffset = 0;
  for (let f = 0; f < frondCount; f++) {
    const angle = (f / frondCount) * Math.PI * 2;
    const tilt = f % 2 === 0 ? 0.35 : 0.72;
    const len = f % 2 === 0 ? 3.2 : 2.7;
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);

    // 3 segments per frond
    const segs = 3;
    for (let s = 0; s <= segs; s++) {
      const t = s / segs;
      const dist = t * len;
      const droop = Math.sin(t * Math.PI * 0.75) * 0.75 - t * t * (1.2 + tilt);
      const halfW = (1 - t * 0.75) * 0.58;

      const cx = cosA * dist;
      const cz = sinA * dist;
      const cy = 7.45 + droop;

      // Left and right frond edge perpendicular in XZ
      const px = -sinA * halfW;
      const pz = cosA * halfW;

      positions.push(cx - px, cy, cz - pz);
      positions.push(cx + px, cy, cz + pz);
      normals.push(0, 1, 0, 0, 1, 0);

      if (s < segs) {
        const b = vertOffset + s * 2;
        indices.push(b, b + 1, b + 2);
        indices.push(b + 1, b + 3, b + 2);
      }
    }
    vertOffset += (segs + 1) * 2;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}
