import * as THREE from 'three';
import { HighwayDefinition, InteractiveZone } from '../types/world';
import { TextureFactory } from '../assets/TextureFactory';
import { CHUNK_LENGTH } from './HighwayChunkBuilder';

export interface LandmarkBuildResult {
  group: THREE.Group;
  zones: InteractiveZone[];
  tollArms: THREE.Object3D[];
  dispose: () => void;
}

export function buildOverheadGantry(
  chunkIndex: number,
  zPos: number,
  highway: HighwayDefinition,
  textures: TextureFactory,
): LandmarkBuildResult {
  const group = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(res: T): T => {
    disposables.push(res);
    return res;
  };

  const carriagewayW = highway.lanesPerDirection * highway.laneWidth;
  const medianHalf = highway.medianWidth * 0.5;
  const spanHalf = medianHalf + carriagewayW + 1.8;

  const steelMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x8d96a0,
      roughness: 0.42,
      metalness: 0.82,
    }),
  );

  const pillarGeo = track(new THREE.CylinderGeometry(0.24, 0.30, 7.6, 10));
  const leftPillar = new THREE.Mesh(pillarGeo, steelMat);
  leftPillar.position.set(-spanHalf, 3.8, zPos);
  group.add(leftPillar);

  const rightPillar = new THREE.Mesh(pillarGeo, steelMat);
  rightPillar.position.set(spanHalf, 3.8, zPos);
  group.add(rightPillar);

  const centerPillar = new THREE.Mesh(pillarGeo, steelMat);
  centerPillar.position.set(0, 3.8, zPos);
  group.add(centerPillar);

  const beamGeo = track(new THREE.BoxGeometry(spanHalf * 2 + 0.6, 0.55, 0.45));
  const beam = new THREE.Mesh(beamGeo, steelMat);
  beam.position.set(0, 7.45, zPos);
  group.add(beam);

  const dest =
    highway.signDestinations[chunkIndex % highway.signDestinations.length];
  const signTex = textures.getHighwaySignTexture(
    dest,
    chunkIndex % 2 === 0 ? 'green' : 'blue',
  );
  const signMat = track(
    new THREE.MeshStandardMaterial({
      map: signTex,
      roughness: 0.32,
      metalness: 0.08,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: signTex,
      emissiveIntensity: 0.14,
    }),
  );

  // Main bilingual sign over right carriageway (player's side)
  const rightSignGeo = track(new THREE.BoxGeometry(10.5, 3.3, 0.18));
  const rightSign = new THREE.Mesh(rightSignGeo, signMat);
  rightSign.position.set(-(medianHalf + carriagewayW * 0.5), 7.2, zPos - 0.32);
  group.add(rightSign);

  return {
    group,
    zones: [],
    tollArms: [],
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}

export function buildFuelStationLandmark(
  chunkIndex: number,
  zStart: number,
  highway: HighwayDefinition,
  textures: TextureFactory,
): LandmarkBuildResult {
  const group = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(res: T): T => {
    disposables.push(res);
    return res;
  };

  const carriagewayW = highway.lanesPerDirection * highway.laneWidth;
  const roadEdgeX = highway.medianWidth * 0.5 + carriagewayW;
  const padStartX = roadEdgeX + highway.shoulderWidth - 0.3;
  const stationX = -(padStartX + 9.5);
  const zCenter = zStart + CHUNK_LENGTH * 0.5;

  // Paved station pull-in apron
  const apronMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x3f434a,
      roughness: 0.85,
      metalness: 0.05,
    }),
  );
  const apronGeo = track(new THREE.PlaneGeometry(19, 64));
  apronGeo.rotateX(-Math.PI / 2);
  const apron = new THREE.Mesh(apronGeo, apronMat);
  apron.position.set(stationX + 1.5, 0.032, zCenter);
  apron.receiveShadow = true;
  group.add(apron);

  // Refuel pad lane highlight stripe
  const padHighlightMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x16a34a,
      emissive: new THREE.Color(0x22c55e),
      emissiveIntensity: 0.35,
      roughness: 0.4,
    }),
  );
  const padStripeGeo = track(new THREE.PlaneGeometry(4.2, 22));
  padStripeGeo.rotateX(-Math.PI / 2);
  const padStripe = new THREE.Mesh(padStripeGeo, padHighlightMat);
  padStripe.position.set(stationX + 4.4, 0.04, zCenter);
  group.add(padStripe);

  // Canopy roof (green & yellow modern Egyptian service station)
  const greenMat = track(
    new THREE.MeshStandardMaterial({ color: 0x0d6e43, roughness: 0.38, metalness: 0.25 }),
  );
  const yellowMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: new THREE.Color(0xfde047),
      emissiveIntensity: 0.28,
      roughness: 0.3,
    }),
  );
  const whiteMat = track(
    new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.5 }),
  );

  const canopyRoof = new THREE.Mesh(
    track(new THREE.BoxGeometry(10.5, 0.9, 20)),
    greenMat,
  );
  canopyRoof.position.set(stationX + 2.5, 5.4, zCenter);
  group.add(canopyRoof);

  const canopyTrim = new THREE.Mesh(
    track(new THREE.BoxGeometry(10.7, 0.28, 20.2)),
    yellowMat,
  );
  canopyTrim.position.set(stationX + 2.5, 5.05, zCenter);
  group.add(canopyTrim);

  // Subtle dark ambient shadow pad beneath the service station canopy
  const canopyShadowMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x090c10,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    }),
  );
  const canopyShadowGeo = track(new THREE.PlaneGeometry(11.6, 21.5));
  canopyShadowGeo.rotateX(-Math.PI / 2);
  const canopyShadow = new THREE.Mesh(canopyShadowGeo, canopyShadowMat);
  canopyShadow.position.set(stationX + 2.5, 0.036, zCenter);
  group.add(canopyShadow);

  // Canopy pillars & fuel pump islands
  const pillarGeo = track(new THREE.CylinderGeometry(0.24, 0.24, 5.2, 10));
  const pumpGeo = track(new THREE.BoxGeometry(0.95, 1.85, 0.65));
  [-6.5, 0, 6.5].forEach((dz) => {
    const p = new THREE.Mesh(pillarGeo, whiteMat);
    p.position.set(stationX + 0.5, 2.6, zCenter + dz);
    group.add(p);

    const pump = new THREE.Mesh(pumpGeo, yellowMat);
    pump.position.set(stationX + 1.8, 0.95, zCenter + dz);
    group.add(pump);
  });

  // Convenience shop & cafe building behind pumps
  const shop = new THREE.Mesh(
    track(new THREE.BoxGeometry(6.5, 4.2, 16)),
    whiteMat,
  );
  shop.position.set(stationX - 5.2, 2.1, zCenter);
  group.add(shop);

  const shopGlass = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.15, 2.4, 12)),
    track(
      new THREE.MeshStandardMaterial({
        color: 0x1e3a5f,
        emissive: new THREE.Color(0xfef3c7),
        emissiveIntensity: 0.25,
        roughness: 0.1,
      }),
    ),
  );
  shopGlass.position.set(stationX - 1.92, 1.6, zCenter);
  group.add(shopGlass);

  // Glowing Fuel Price Totem at station entrance
  const totemMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.getFuelTotemTexture(),
      emissive: new THREE.Color(0xffffff),
      emissiveMap: textures.getFuelTotemTexture(),
      emissiveIntensity: 0.25,
      roughness: 0.35,
    }),
  );
  const totem = new THREE.Mesh(
    track(new THREE.BoxGeometry(2.2, 6.6, 0.5)),
    totemMat,
  );
  totem.position.set(stationX + 5.8, 3.3, zCenter - 22);
  group.add(totem);

  const zones: InteractiveZone[] = [
    {
      id: `fuel_${chunkIndex}`,
      type: 'fuel-pad',
      zStart: zCenter - 15,
      zEnd: zCenter + 15,
      xMin: stationX - 1.5,
      xMax: -(roadEdgeX - 0.5),
      triggered: false,
    },
  ];

  return {
    group,
    zones,
    tollArms: [],
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}

export function buildTollGateLandmark(
  chunkIndex: number,
  zStart: number,
  highway: HighwayDefinition,
  textures: TextureFactory,
): LandmarkBuildResult {
  const group = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(res: T): T => {
    disposables.push(res);
    return res;
  };

  const zCenter = zStart + CHUNK_LENGTH * 0.5;
  const carriagewayW = highway.lanesPerDirection * highway.laneWidth;
  const medianHalf = highway.medianWidth * 0.5;
  const totalWidth = (medianHalf + carriagewayW + 1.5) * 2;

  const concreteMat = track(
    new THREE.MeshStandardMaterial({ color: 0xd6d3cd, roughness: 0.78 }),
  );
  const canopyMat = track(
    new THREE.MeshStandardMaterial({ color: 0x16385c, roughness: 0.4, metalness: 0.35 }),
  );
  const barrierArmMat = track(
    new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.35 }),
  );

  // Overhead Toll Plaza Canopy
  const roof = new THREE.Mesh(
    track(new THREE.BoxGeometry(totalWidth, 1.4, 9.5)),
    canopyMat,
  );
  roof.position.set(0, 6.2, zCenter);
  group.add(roof);

  // Dark ambient shadow pad beneath the toll plaza canopy
  const tollShadowMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x090c10,
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
    }),
  );
  const tollShadowGeo = track(new THREE.PlaneGeometry(totalWidth, 10.6));
  tollShadowGeo.rotateX(-Math.PI / 2);
  const tollShadow = new THREE.Mesh(tollShadowGeo, tollShadowMat);
  tollShadow.position.set(0, 0.036, zCenter);
  group.add(tollShadow);

  // Bilingual "بوابة رسوم الطريق - الكارتة" banner
  const bannerMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.getTollBannerTexture(),
      emissive: new THREE.Color(0xffffff),
      emissiveMap: textures.getTollBannerTexture(),
      emissiveIntensity: 0.22,
      roughness: 0.3,
    }),
  );
  const banner = new THREE.Mesh(
    track(new THREE.BoxGeometry(carriagewayW + 2, 1.85, 0.22)),
    bannerMat,
  );
  banner.position.set(-(medianHalf + carriagewayW * 0.5), 6.2, zCenter - 4.85);
  group.add(banner);

  // Toll booth islands between lanes (keep lanes wide & open so player never collides unfairly)
  const boothGeo = track(new THREE.BoxGeometry(0.75, 2.7, 5.2));
  const armGeo = track(new THREE.BoxGeometry(highway.laneWidth * 0.72, 0.14, 0.14));
  armGeo.translate(highway.laneWidth * 0.36, 0, 0);

  const tollArms: THREE.Object3D[] = [];

  for (let l = 0; l <= highway.lanesPerDirection; l++) {
    const bx = -(medianHalf + l * highway.laneWidth);
    const booth = new THREE.Mesh(boothGeo, concreteMat);
    booth.position.set(bx, 1.35, zCenter);
    group.add(booth);

    // Support column up to canopy
    const col = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.42, 3.2, 0.42)),
      concreteMat,
    );
    col.position.set(bx, 4.1, zCenter);
    group.add(col);

    // Barrier arm on each lane (lifts smoothly on player approach)
    if (l < highway.lanesPerDirection) {
      const armPivot = new THREE.Group();
      armPivot.position.set(bx - highway.laneWidth + 0.4, 1.25, zCenter + 1.8);
      const armMesh = new THREE.Mesh(armGeo, barrierArmMat);
      armPivot.add(armMesh);
      group.add(armPivot);
      tollArms.push(armPivot);
    }
  }

  const zones: InteractiveZone[] = [
    {
      id: `toll_${chunkIndex}`,
      type: 'toll-gate',
      zStart: zCenter - 4,
      zEnd: zCenter + 4,
      xMin: -(medianHalf + carriagewayW + 2),
      xMax: 2,
      feeEgp: highway.tollFeeEgp,
      triggered: false,
    },
  ];

  return {
    group,
    zones,
    tollArms,
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}

export function buildOverpassAndBillboards(
  chunkIndex: number,
  zStart: number,
  highway: HighwayDefinition,
  textures: TextureFactory,
): LandmarkBuildResult {
  const group = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(res: T): T => {
    disposables.push(res);
    return res;
  };

  const zCenter = zStart + CHUNK_LENGTH * 0.5;
  const carriagewayW = highway.lanesPerDirection * highway.laneWidth;
  const spanW = (highway.medianWidth * 0.5 + carriagewayW + 12) * 2;

  const concreteMat = track(
    new THREE.MeshStandardMaterial({ color: 0xc2bcb2, roughness: 0.88 }),
  );

  // Concrete overpass deck
  const deck = new THREE.Mesh(
    track(new THREE.BoxGeometry(spanW, 1.3, 10.5)),
    concreteMat,
  );
  deck.position.set(0, 7.6, zCenter);
  group.add(deck);

  // Side parapet walls
  const paraGeo = track(new THREE.BoxGeometry(spanW, 0.9, 0.45));
  const p1 = new THREE.Mesh(paraGeo, concreteMat);
  p1.position.set(0, 8.65, zCenter - 5.0);
  const p2 = new THREE.Mesh(paraGeo, concreteMat);
  p2.position.set(0, 8.65, zCenter + 5.0);
  group.add(p1, p2);

  // Bridge piers on median & outer shoulders
  const pierGeo = track(new THREE.BoxGeometry(1.1, 7.2, 2.2));
  [-spanW * 0.46, 0, spanW * 0.46].forEach((px) => {
    const pier = new THREE.Mesh(pierGeo, concreteMat);
    pier.position.set(px, 3.6, zCenter);
    group.add(pier);
  });

  // Roadside Egyptian advertising billboard
  const bbTex = textures.getBillboardTexture(chunkIndex);
  const bbMat = track(
    new THREE.MeshStandardMaterial({
      map: bbTex,
      roughness: 0.4,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: bbTex,
      emissiveIntensity: 0.12,
    }),
  );
  const poleMat = track(
    new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.7, roughness: 0.4 }),
  );
  const bbX = -(highway.medianWidth * 0.5 + carriagewayW + 9.5);
  const bbZ = zStart + 14;
  const bbPole = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.4, 0.45, 7.2, 10)),
    poleMat,
  );
  bbPole.position.set(bbX, 3.6, bbZ);
  group.add(bbPole);

  const bbBoard = new THREE.Mesh(
    track(new THREE.BoxGeometry(11.5, 4.3, 0.35)),
    bbMat,
  );
  bbBoard.position.set(bbX, 8.2, bbZ);
  bbBoard.rotation.y = 0.24;
  group.add(bbBoard);

  return {
    group,
    zones: [],
    tollArms: [],
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}

export function buildConstructionAndRadarLandmark(
  chunkIndex: number,
  zStart: number,
  highway: HighwayDefinition,
): LandmarkBuildResult {
  const group = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(res: T): T => {
    disposables.push(res);
    return res;
  };

  const zCenter = zStart + CHUNK_LENGTH * 0.5;
  const carriagewayW = highway.lanesPerDirection * highway.laneWidth;
  const roadEdgeX = highway.medianWidth * 0.5 + carriagewayW;

  // Yellow desert excavator parked off shoulder
  const yellowMat = track(
    new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.45, metalness: 0.2 }),
  );
  const darkMat = track(
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 }),
  );

  const exX = -(roadEdgeX + highway.shoulderWidth + 6.5);
  const tracks = new THREE.Mesh(track(new THREE.BoxGeometry(2.6, 0.85, 4.2)), darkMat);
  tracks.position.set(exX, 0.42, zCenter);
  const cab = new THREE.Mesh(track(new THREE.BoxGeometry(2.2, 1.8, 2.5)), yellowMat);
  cab.position.set(exX, 1.65, zCenter - 0.3);
  const boom = new THREE.Mesh(track(new THREE.BoxGeometry(0.45, 0.55, 4.6)), yellowMat);
  boom.position.set(exX + 0.5, 2.8, zCenter + 1.8);
  boom.rotation.x = -0.48;
  group.add(tracks, cab, boom);

  // Highway Speed Trap Radar Pole with twin radar pods
  const radarZ = zCenter + 18;
  const pole = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.14, 0.18, 6.2, 8)),
    darkMat,
  );
  pole.position.set(-(roadEdgeX + 1.6), 3.1, radarZ);
  group.add(pole);

  const radarBox = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.7, 0.55, 0.45)),
    track(
      new THREE.MeshStandardMaterial({
        color: 0xf8fafc,
        emissive: new THREE.Color(0xef4444),
        emissiveIntensity: 0.45,
      }),
    ),
  );
  radarBox.position.set(-(roadEdgeX + 0.9), 5.6, radarZ);
  group.add(radarBox);

  const zones: InteractiveZone[] = [
    {
      id: `radar_${chunkIndex}`,
      type: 'speed-trap',
      zStart: radarZ - 3.5,
      zEnd: radarZ + 3.5,
      xMin: -(roadEdgeX + 2),
      xMax: 0,
      targetSpeedKmh: 150,
      triggered: false,
    },
  ];

  return {
    group,
    zones,
    tollArms: [],
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}
