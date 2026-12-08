import * as THREE from 'three';
import {
  CustomPlateConfig,
  PaintFinish,
  VehicleCustomization,
  VehicleSpec,
  WheelStyle,
} from '../types/vehicle';
import { TextureFactory } from './TextureFactory';

export interface VehicleVisualRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  bodyMaterial: THREE.MeshPhysicalMaterial;
  glassMaterial: THREE.MeshPhysicalMaterial;
  rimMaterial: THREE.MeshStandardMaterial;
  plateMaterial: THREE.MeshStandardMaterial;
  wheels: { pivot: THREE.Group; spin: THREE.Group }[];
  tailLightMaterial: THREE.MeshStandardMaterial;
  brakeStripMaterial: THREE.MeshStandardMaterial;
  reverseLightMaterial: THREE.MeshStandardMaterial;
  headlightMaterial: THREE.MeshStandardMaterial;
  leftSignalMaterial: THREE.MeshStandardMaterial;
  rightSignalMaterial: THREE.MeshStandardMaterial;
  nitroFlames?: THREE.Mesh[];
  policeRedMat?: THREE.MeshStandardMaterial;
  policeBlueMat?: THREE.MeshStandardMaterial;
  applyCustomization: (
    custom: Partial<VehicleCustomization>,
    textures: TextureFactory,
  ) => void;
  dispose: () => void;
}

export type ExternalModelLoader = (
  vehicleId: string,
) => Promise<THREE.Group | null>;

let externalModelLoader: ExternalModelLoader | null = null;

export function registerExternalVehicleLoader(loader: ExternalModelLoader): void {
  externalModelLoader = loader;
}

export function getExternalVehicleLoader(): ExternalModelLoader | null {
  return externalModelLoader;
}

export interface BuildVehicleOptions {
  isPlayer?: boolean;
  isPolice?: boolean;
  windowTint?: number;
  stanceMm?: number;
  plate?: CustomPlateConfig;
}

export function buildVehicleMesh(
  spec: VehicleSpec,
  colorHex: string,
  finish: PaintFinish,
  wheelStyle: WheelStyle,
  textures: TextureFactory,
  isPlayerOrOpts: boolean | BuildVehicleOptions = true,
): VehicleVisualRig {
  const opts: BuildVehicleOptions =
    typeof isPlayerOrOpts === 'boolean'
      ? { isPlayer: isPlayerOrOpts }
      : isPlayerOrOpts;
  const isPlayer = opts.isPlayer ?? true;
  const isPolice = opts.isPolice ?? false;
  const initialTint = opts.windowTint ?? 0.72;
  const initialStanceMm = opts.stanceMm ?? 0;
  const initialPlate: CustomPlateConfig = opts.plate ?? {
    letters: spec.bodyShape === 'microbus' ? 'أ ج ه' : 'س ج أ',
    digits: spec.bodyShape === 'microbus' ? '٨١٤٢' : '٤٧٢٩',
    governorate: spec.bodyShape === 'microbus' ? 'giza' : 'cairo',
  };

  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  bodyGroup.position.y = initialStanceMm / 1000;
  root.add(bodyGroup);

  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(res: T): T => {
    disposables.push(res);
    return res;
  };

  // Sculpted PBR Paint Material
  const applyFinishParams = (
    mat: THREE.MeshPhysicalMaterial,
    f: PaintFinish,
  ) => {
    mat.metalness = f === 'metallic' ? 0.68 : f === 'gloss' ? 0.2 : 0.25;
    mat.roughness = f === 'matte' ? 0.56 : f === 'metallic' ? 0.22 : 0.14;
    mat.clearcoat = f === 'matte' ? 0.08 : 1.0;
    mat.clearcoatRoughness = f === 'matte' ? 0.55 : 0.07;
    mat.envMapIntensity = 1.35;
  };

  const bodyMaterial = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(isPolice ? '#f8fafc' : colorHex),
    }),
  );
  applyFinishParams(bodyMaterial, finish);

  const glassMaterial = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0x0b1220).lerp(
        new THREE.Color(0x334155),
        1 - initialTint,
      ),
      metalness: 0.18,
      roughness: 0.06,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      envMapIntensity: 1.5,
    }),
  );

  const darkTrimMaterial = track(
    new THREE.MeshStandardMaterial({
      color: 0x16191f,
      roughness: 0.72,
      metalness: 0.2,
    }),
  );

  const chromeMaterial = track(
    new THREE.MeshStandardMaterial({
      color: 0xdce2ea,
      roughness: 0.16,
      metalness: 0.94,
    }),
  );

  const tailLightMaterial = track(
    new THREE.MeshStandardMaterial({
      color: 0xb91c1c,
      emissive: new THREE.Color(0xf41a1a),
      emissiveIntensity: 1.6,
      roughness: 0.18,
      metalness: 0.15,
    }),
  );

  const brakeStripMaterial = track(
    new THREE.MeshStandardMaterial({
      color: 0x991b1b,
      emissive: new THREE.Color(0xff2020),
      emissiveIntensity: 0.7,
      roughness: 0.18,
    }),
  );

  const reverseLightMaterial = track(
    new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.0,
      roughness: 0.18,
    }),
  );

  const headlightMaterial = track(
    new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      emissive: new THREE.Color(0xfff4d6),
      emissiveIntensity: isPlayer ? 2.0 : 1.3,
      roughness: 0.12,
    }),
  );

  const leftSignalMaterial = track(
    new THREE.MeshStandardMaterial({
      color: 0xd97706,
      emissive: new THREE.Color(0xf59e0b),
      emissiveIntensity: 0.0,
      roughness: 0.22,
    }),
  );

  const rightSignalMaterial = track(
    new THREE.MeshStandardMaterial({
      color: 0xd97706,
      emissive: new THREE.Color(0xf59e0b),
      emissiveIntensity: 0.0,
      roughness: 0.22,
    }),
  );

  const w = spec.width;
  const h = spec.height;
  const l = spec.length;
  const isMicrobus = spec.bodyShape === 'microbus';
  const isSuv = spec.bodyShape === 'suv';
  const isCoupe = spec.bodyShape === 'coupe';
  const isLuxury = spec.bodyShape === 'luxury-sedan';
  const isCompact = spec.bodyShape === 'compact';

  const chassisBottom = -0.18;
  const halfL = l * 0.5;
  const beltY = isMicrobus ? h * 0.43 : isSuv ? h * 0.34 : isCoupe ? h * 0.25 : h * 0.27;
  const hoodY = isMicrobus ? h * 0.28 : isSuv ? h * 0.28 : isCoupe ? h * 0.16 : h * 0.19;
  const roofY = isMicrobus ? h * 0.80 : isSuv ? h * 0.72 : isCoupe ? h * 0.58 : h * 0.62;

  // 1. Sculpted Lower Body Hull with carved wheel-arch cutouts
  const halfTrack = spec.trackWidth * 0.5;
  const halfBase = spec.wheelBase * 0.5;
  const archCutR = spec.wheelRadius + 0.085;
  const archCutY = chassisBottom - 0.02;

  const lowerProfile = new THREE.Shape();
  if (isMicrobus) {
    lowerProfile.moveTo(-halfL + 0.04, chassisBottom);
    lowerProfile.lineTo(-halfBase - archCutR, chassisBottom);
    lowerProfile.absarc(-halfBase, archCutY, archCutR, Math.PI, 0, true);
    lowerProfile.lineTo(halfBase - archCutR, chassisBottom);
    lowerProfile.absarc(halfBase, archCutY, archCutR, Math.PI, 0, true);
    lowerProfile.lineTo(halfL - 0.08, chassisBottom);
    lowerProfile.lineTo(halfL, chassisBottom + 0.24);
    lowerProfile.lineTo(halfL - 0.06, beltY);
    lowerProfile.lineTo(-halfL, beltY);
    lowerProfile.closePath();
  } else if (isCoupe) {
    lowerProfile.moveTo(-halfL + 0.05, chassisBottom);
    lowerProfile.lineTo(-halfBase - archCutR, chassisBottom);
    lowerProfile.absarc(-halfBase, archCutY, archCutR, Math.PI, 0, true);
    lowerProfile.lineTo(halfBase - archCutR, chassisBottom);
    lowerProfile.absarc(halfBase, archCutY, archCutR, Math.PI, 0, true);
    lowerProfile.lineTo(halfL - 0.04, chassisBottom);
    lowerProfile.lineTo(halfL + 0.02, chassisBottom + 0.11);
    lowerProfile.lineTo(halfL - 0.12, hoodY);
    lowerProfile.lineTo(halfL * 0.25, beltY + 0.03);
    lowerProfile.lineTo(-halfL * 0.90, beltY + 0.05);
    lowerProfile.lineTo(-halfL, beltY);
    lowerProfile.lineTo(-halfL + 0.03, chassisBottom + 0.12);
    lowerProfile.closePath();
  } else {
    lowerProfile.moveTo(-halfL + 0.06, chassisBottom);
    lowerProfile.lineTo(-halfBase - archCutR, chassisBottom);
    lowerProfile.absarc(-halfBase, archCutY, archCutR, Math.PI, 0, true);
    lowerProfile.lineTo(halfBase - archCutR, chassisBottom);
    lowerProfile.absarc(halfBase, archCutY, archCutR, Math.PI, 0, true);
    lowerProfile.lineTo(halfL - 0.06, chassisBottom);
    lowerProfile.lineTo(halfL, chassisBottom + 0.15);
    lowerProfile.lineTo(halfL - 0.10, hoodY);
    lowerProfile.lineTo(halfL * 0.35, beltY + 0.025);
    lowerProfile.lineTo(-halfL * 0.91, beltY + 0.035);
    lowerProfile.lineTo(-halfL, beltY - 0.02);
    lowerProfile.lineTo(-halfL, chassisBottom + 0.14);
    lowerProfile.closePath();
  }

  const hullGeo = track(
    new THREE.ExtrudeGeometry(lowerProfile, {
      depth: w - 0.12,
      bevelEnabled: true,
      bevelThickness: 0.048,
      bevelSize: 0.036,
      bevelSegments: 3,
      steps: 1,
    }),
  );
  hullGeo.translate(0, 0, -(w - 0.12) * 0.5);
  hullGeo.rotateY(-Math.PI / 2);
  hullGeo.computeVertexNormals();

  const hullMesh = new THREE.Mesh(hullGeo, bodyMaterial);
  hullMesh.castShadow = isPlayer;
  hullMesh.receiveShadow = true;
  bodyGroup.add(hullMesh);

  // Sculpted Hood Power Bulge (luxury / coupe / sedan)
  if (!isMicrobus) {
    const bulgeGeo = track(
      new THREE.BoxGeometry(w * 0.46, 0.04, l * (isCoupe ? 0.32 : 0.26)),
    );
    const bulge = new THREE.Mesh(bulgeGeo, bodyMaterial);
    bulge.position.set(0, hoodY + 0.025, halfL * 0.56);
    bulge.rotation.x = 0.08;
    bodyGroup.add(bulge);
  }

  // 2. Sculpted Wheel Arch Flares + Between-Wheel Side Skirts + Front Chin Splitter + Rear Diffuser
  const skirtLen = Math.max(0.65, spec.wheelBase - spec.wheelRadius * 2.3);
  const skirtGeo = track(new THREE.BoxGeometry(w + 0.02, 0.10, skirtLen));
  const skirtMesh = new THREE.Mesh(skirtGeo, darkTrimMaterial);
  skirtMesh.position.set(0, chassisBottom + 0.035, 0);
  bodyGroup.add(skirtMesh);

  const splitterGeo = track(new THREE.BoxGeometry(w * 0.96, 0.055, 0.18));
  const splitter = new THREE.Mesh(splitterGeo, darkTrimMaterial);
  splitter.position.set(0, chassisBottom + 0.02, halfL + 0.03);
  bodyGroup.add(splitter);

  const diffuserGeo = track(new THREE.BoxGeometry(w * 0.88, 0.16, 0.18));
  const diffuser = new THREE.Mesh(diffuserGeo, darkTrimMaterial);
  diffuser.position.set(0, chassisBottom + 0.08, -halfL - 0.02);
  bodyGroup.add(diffuser);

  const archGeo = track(
    new THREE.TorusGeometry(spec.wheelRadius + 0.08, 0.04, 8, 18, Math.PI),
  );
  archGeo.rotateY(Math.PI / 2);
  const archMat = isSuv ? darkTrimMaterial : bodyMaterial;
  [
    [w * 0.49, halfBase],
    [-w * 0.49, halfBase],
    [w * 0.49, -halfBase],
    [-w * 0.49, -halfBase],
  ].forEach(([ax, az]) => {
    const arch = new THREE.Mesh(archGeo, archMat);
    arch.position.set(ax, chassisBottom - 0.01, az);
    bodyGroup.add(arch);
  });

  // 3. Sculpted Greenhouse Cabin + A/B/C Pillars + Roof Cap
  const winW = w * (isMicrobus ? 0.88 : 0.80);
  const winProfile = new THREE.Shape();
  const cabFrontZ = isMicrobus
    ? halfL - 0.09
    : isCoupe
      ? halfL * 0.24
      : halfL * 0.33;
  const cabRearZ = isMicrobus
    ? -halfL + 0.05
    : isCoupe
      ? -halfL * 0.84
      : -halfL * (isSuv ? 0.82 : 0.77);
  const roofFrontZ = isMicrobus
    ? halfL - 0.34
    : isCoupe
      ? -halfL * 0.02
      : halfL * 0.03;
  const roofRearZ = isMicrobus
    ? -halfL + 0.12
    : isSuv
      ? -halfL * 0.66
      : isCoupe
        ? -halfL * 0.48
        : -halfL * 0.43;

  winProfile.moveTo(cabRearZ, beltY);
  winProfile.lineTo(cabFrontZ, beltY);
  winProfile.lineTo(roofFrontZ, roofY - 0.03);
  winProfile.lineTo(roofRearZ, roofY - 0.03);
  winProfile.closePath();

  const winGeo = track(
    new THREE.ExtrudeGeometry(winProfile, {
      depth: winW,
      bevelEnabled: true,
      bevelThickness: 0.028,
      bevelSize: 0.02,
      bevelSegments: 2,
    }),
  );
  winGeo.translate(0, 0, -winW * 0.5);
  winGeo.rotateY(-Math.PI / 2);
  winGeo.computeVertexNormals();
  const cabinGlass = new THREE.Mesh(winGeo, glassMaterial);
  cabinGlass.castShadow = isPlayer;
  bodyGroup.add(cabinGlass);

  // Body-colored roof cap
  const roofLen = Math.max(0.55, roofFrontZ - roofRearZ + 0.08);
  const roofGeo = track(new THREE.BoxGeometry(winW + 0.03, 0.065, roofLen));
  const roofMesh = new THREE.Mesh(roofGeo, bodyMaterial);
  roofMesh.position.set(0, roofY, (roofFrontZ + roofRearZ) * 0.5);
  bodyGroup.add(roofMesh);

  // A-Pillars & C-Pillars + B-Pillar divider
  const cPillarLen = Math.hypot(roofRearZ - cabRearZ, roofY - beltY);
  const cPillarAngle = Math.atan2(roofY - beltY, roofRearZ - cabRearZ);
  const cPillarGeo = track(new THREE.BoxGeometry(0.085, 0.065, cPillarLen));

  const aPillarLen = Math.hypot(cabFrontZ - roofFrontZ, roofY - beltY);
  const aPillarAngle = Math.atan2(roofY - beltY, cabFrontZ - roofFrontZ);
  const aPillarGeo = track(new THREE.BoxGeometry(0.065, 0.055, aPillarLen));

  const bPillarGeo = track(new THREE.BoxGeometry(0.05, roofY - beltY, 0.11));

  [-winW * 0.48, winW * 0.48].forEach((px) => {
    const cPil = new THREE.Mesh(cPillarGeo, bodyMaterial);
    cPil.position.set(
      px,
      (beltY + roofY) * 0.5 - 0.01,
      (cabRearZ + roofRearZ) * 0.5,
    );
    cPil.rotation.x = -cPillarAngle;
    bodyGroup.add(cPil);

    const aPil = new THREE.Mesh(aPillarGeo, bodyMaterial);
    aPil.position.set(
      px,
      (beltY + roofY) * 0.5 - 0.01,
      (cabFrontZ + roofFrontZ) * 0.5,
    );
    aPil.rotation.x = aPillarAngle;
    bodyGroup.add(aPil);

    const bPil = new THREE.Mesh(bPillarGeo, darkTrimMaterial);
    bPil.position.set(px * 1.01, (beltY + roofY) * 0.5, -0.08);
    bodyGroup.add(bPil);
  });

  // 4. Aerodynamic Side Mirrors + Door Handles
  const mirrorGeo = track(new THREE.BoxGeometry(0.16, 0.085, 0.14));
  const leftMirror = new THREE.Mesh(mirrorGeo, bodyMaterial);
  leftMirror.position.set(w * 0.5 + 0.04, beltY + 0.07, cabFrontZ * 0.65);
  const rightMirror = new THREE.Mesh(mirrorGeo, bodyMaterial);
  rightMirror.position.set(-w * 0.5 - 0.04, beltY + 0.07, cabFrontZ * 0.65);
  bodyGroup.add(leftMirror, rightMirror);

  // 5. Rear Signature LED Taillights + Spoiler Brake Bar
  const tailY = beltY - 0.06;
  const tailZ = -halfL - 0.095;
  const tailGeo = track(
    new THREE.BoxGeometry(
      isLuxury ? 0.28 : 0.24,
      isLuxury ? 0.18 : 0.12,
      0.07,
    ),
  );
  const leftTail = new THREE.Mesh(tailGeo, tailLightMaterial);
  leftTail.position.set(w * 0.37, tailY, tailZ);
  const rightTail = new THREE.Mesh(tailGeo, tailLightMaterial);
  rightTail.position.set(-w * 0.37, tailY, tailZ);
  bodyGroup.add(leftTail, rightTail);

  // Full-width illuminated brake strip / lightbar
  const brakeBarGeo = track(new THREE.BoxGeometry(w * 0.62, 0.042, 0.07));
  const brakeBar = new THREE.Mesh(brakeBarGeo, brakeStripMaterial);
  brakeBar.position.set(0, beltY + 0.04, tailZ + 0.01);
  bodyGroup.add(brakeBar);

  // Turn signals & reverse lights
  const sigGeo = track(new THREE.BoxGeometry(0.09, 0.07, 0.07));
  const leftSig = new THREE.Mesh(sigGeo, leftSignalMaterial);
  leftSig.position.set(w * 0.46, tailY - 0.03, tailZ);
  const rightSig = new THREE.Mesh(sigGeo, rightSignalMaterial);
  rightSig.position.set(-w * 0.46, tailY - 0.03, tailZ);
  bodyGroup.add(leftSig, rightSig);

  const revGeo = track(new THREE.BoxGeometry(0.11, 0.05, 0.07));
  const leftRev = new THREE.Mesh(revGeo, reverseLightMaterial);
  leftRev.position.set(w * 0.21, tailY - 0.04, tailZ);
  const rightRev = new THREE.Mesh(revGeo, reverseLightMaterial);
  rightRev.position.set(-w * 0.21, tailY - 0.04, tailZ);
  bodyGroup.add(leftRev, rightRev);

  // 6. Custom Egyptian Rear License Plate
  const plateMaterial = track(
    new THREE.MeshStandardMaterial({
      map: textures.getEgyptianPlateTexture(initialPlate),
      roughness: 0.42,
      metalness: 0.12,
    }),
  );
  const plateGeo = track(new THREE.BoxGeometry(0.46, 0.20, 0.022));
  const plateMesh = new THREE.Mesh(plateGeo, plateMaterial);
  plateMesh.position.set(0, tailY - 0.09, tailZ - 0.025);
  bodyGroup.add(plateMesh);

  // 7. Chrome Dual/Quad Exhaust Tips + Nitro Flame Cones (player)
  const exhaustGeo = track(new THREE.CylinderGeometry(0.052, 0.052, 0.16, 12));
  exhaustGeo.rotateX(Math.PI / 2);
  const exL = new THREE.Mesh(exhaustGeo, chromeMaterial);
  exL.position.set(w * 0.28, chassisBottom + 0.07, tailZ - 0.02);
  const exR = new THREE.Mesh(exhaustGeo, chromeMaterial);
  exR.position.set(-w * 0.28, chassisBottom + 0.07, tailZ - 0.02);
  bodyGroup.add(exL, exR);

  let nitroFlames: THREE.Mesh[] | undefined;
  if (isPlayer) {
    const flameGeo = track(new THREE.ConeGeometry(0.065, 0.46, 10));
    flameGeo.rotateX(-Math.PI / 2);
    const flameMat = track(
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.9,
      }),
    );
    const fL = new THREE.Mesh(flameGeo, flameMat);
    fL.position.set(w * 0.28, chassisBottom + 0.07, tailZ - 0.28);
    fL.visible = false;
    const fR = new THREE.Mesh(flameGeo, flameMat);
    fR.position.set(-w * 0.28, chassisBottom + 0.07, tailZ - 0.28);
    fR.visible = false;
    bodyGroup.add(fL, fR);
    nitroFlames = [fL, fR];
  }

  // 8. Front Grille & Angular LED Headlights
  const grilleGeo = track(new THREE.BoxGeometry(w * 0.50, 0.19, 0.06));
  const grille = new THREE.Mesh(grilleGeo, darkTrimMaterial);
  grille.position.set(0, chassisBottom + 0.22, halfL + 0.02);
  bodyGroup.add(grille);

  const headGeo = track(new THREE.BoxGeometry(0.30, 0.095, 0.075));
  const headL = new THREE.Mesh(headGeo, headlightMaterial);
  headL.position.set(w * 0.35, chassisBottom + 0.26, halfL + 0.015);
  const headR = new THREE.Mesh(headGeo, headlightMaterial);
  headR.position.set(-w * 0.35, chassisBottom + 0.26, halfL + 0.015);
  bodyGroup.add(headL, headR);

  // Archetype Signature Features
  if (isMicrobus) {
    const stripeMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x0284c7,
        roughness: 0.32,
        metalness: 0.22,
      }),
    );
    const stripeGeo = track(new THREE.BoxGeometry(w + 0.015, 0.14, l - 0.16));
    const stripe = new THREE.Mesh(stripeGeo, stripeMat);
    stripe.position.set(0, beltY - 0.12, 0);
    bodyGroup.add(stripe);

    const goldBandMat = track(
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.3 }),
    );
    const goldGeo = track(new THREE.BoxGeometry(w + 0.02, 0.045, l - 0.18));
    const goldBand = new THREE.Mesh(goldGeo, goldBandMat);
    goldBand.position.set(0, beltY - 0.21, 0);
    bodyGroup.add(goldBand);

    const rackGeo = track(new THREE.BoxGeometry(w * 0.78, 0.06, l * 0.62));
    const rack = new THREE.Mesh(rackGeo, chromeMaterial);
    rack.position.set(0, roofY + 0.06, -0.1);
    bodyGroup.add(rack);
  }

  if (isCoupe) {
    const wingGeo = track(new THREE.BoxGeometry(w * 0.90, 0.055, 0.24));
    const wing = new THREE.Mesh(wingGeo, darkTrimMaterial);
    wing.position.set(0, beltY + 0.19, -halfL + 0.16);
    const strutGeo = track(new THREE.BoxGeometry(0.05, 0.16, 0.12));
    const sL = new THREE.Mesh(strutGeo, darkTrimMaterial);
    sL.position.set(w * 0.26, beltY + 0.10, -halfL + 0.18);
    const sR = new THREE.Mesh(strutGeo, darkTrimMaterial);
    sR.position.set(-w * 0.26, beltY + 0.10, -halfL + 0.18);
    bodyGroup.add(wing, sL, sR);
  }

  if (isSuv) {
    const railGeo = track(new THREE.BoxGeometry(0.05, 0.05, roofLen * 0.88));
    const rL = new THREE.Mesh(railGeo, chromeMaterial);
    rL.position.set(winW * 0.42, roofY + 0.05, (roofFrontZ + roofRearZ) * 0.5);
    const rR = new THREE.Mesh(railGeo, chromeMaterial);
    rR.position.set(-winW * 0.42, roofY + 0.05, (roofFrontZ + roofRearZ) * 0.5);
    bodyGroup.add(rL, rR);
  }

  if (isCompact) {
    // Subtle rear lip spoiler
    const lipGeo = track(new THREE.BoxGeometry(w * 0.72, 0.04, 0.08));
    const lip = new THREE.Mesh(lipGeo, bodyMaterial);
    lip.position.set(0, beltY + 0.04, -halfL + 0.08);
    bodyGroup.add(lip);
  }

  // Egyptian Highway Police Roof Lightbar & Blue Stripe
  let policeRedMat: THREE.MeshStandardMaterial | undefined;
  let policeBlueMat: THREE.MeshStandardMaterial | undefined;
  if (isPolice) {
    const polStripeMat = track(
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4 }),
    );
    const polStripe = new THREE.Mesh(
      track(new THREE.BoxGeometry(w + 0.015, 0.15, l * 0.74)),
      polStripeMat,
    );
    polStripe.position.set(0, beltY - 0.12, 0);
    bodyGroup.add(polStripe);

    policeRedMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xef4444,
        emissive: new THREE.Color(0xff1a1a),
        emissiveIntensity: 3.5,
      }),
    );
    policeBlueMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x3b82f6,
        emissive: new THREE.Color(0x2563eb),
        emissiveIntensity: 3.5,
      }),
    );
    const barZ = (roofFrontZ + roofRearZ) * 0.5;
    const redPod = new THREE.Mesh(
      track(new THREE.BoxGeometry(winW * 0.42, 0.11, 0.22)),
      policeRedMat,
    );
    redPod.position.set(winW * 0.23, roofY + 0.08, barZ);
    const bluePod = new THREE.Mesh(
      track(new THREE.BoxGeometry(winW * 0.42, 0.11, 0.22)),
      policeBlueMat,
    );
    bluePod.position.set(-winW * 0.23, roofY + 0.08, barZ);
    bodyGroup.add(redPod, bluePod);
  }

  // 9. Soft radial contact shadow plane beneath every vehicle
  const shadowMat = track(
    new THREE.MeshBasicMaterial({
      map: textures.getContactShadowTexture(),
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    }),
  );
  const shadowGeo = track(new THREE.PlaneGeometry(w * 1.38, l * 1.22));
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowDisc = new THREE.Mesh(shadowGeo, shadowMat);
  shadowDisc.position.set(0, chassisBottom - spec.groundClearance + 0.025, 0);
  root.add(shadowDisc);

  // 10. Multi-part 3D Wheels (Tire + Alloy Rim + Multi-Spoke + Brake Rotor & Caliper)
  const tireMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x15171b,
      roughness: 0.88,
      metalness: 0.05,
    }),
  );
  const rimMaterial = track(
    new THREE.MeshStandardMaterial({
      color:
        wheelStyle === 'sport'
          ? 0xdce4ef
          : wheelStyle === 'classic'
            ? 0xe2e8f0
            : 0x64748b,
      roughness: wheelStyle === 'utility' ? 0.42 : 0.18,
      metalness: 0.9,
    }),
  );
  const caliperMat = track(
    new THREE.MeshStandardMaterial({
      color: isCoupe || isLuxury ? 0xdc2626 : 0x64748b,
      roughness: 0.35,
      metalness: 0.4,
    }),
  );

  const tireGeo = track(
    new THREE.CylinderGeometry(spec.wheelRadius, spec.wheelRadius, spec.wheelWidth, 24),
  );
  tireGeo.rotateZ(Math.PI / 2);

  const rimGeo = track(
    new THREE.CylinderGeometry(
      spec.wheelRadius * 0.67,
      spec.wheelRadius * 0.67,
      spec.wheelWidth + 0.018,
      18,
    ),
  );
  rimGeo.rotateZ(Math.PI / 2);

  const rotorGeo = track(
    new THREE.CylinderGeometry(
      spec.wheelRadius * 0.56,
      spec.wheelRadius * 0.56,
      spec.wheelWidth * 0.5,
      16,
    ),
  );
  rotorGeo.rotateZ(Math.PI / 2);

  const spokeGeo = track(
    new THREE.BoxGeometry(spec.wheelWidth + 0.028, spec.wheelRadius * 1.18, 0.045),
  );
  const caliperGeo = track(new THREE.BoxGeometry(0.08, 0.14, 0.11));

  const wheelOffsets: [number, number][] = [
    [halfTrack, halfBase],
    [-halfTrack, halfBase],
    [halfTrack, -halfBase],
    [-halfTrack, -halfBase],
  ];

  const wheels: { pivot: THREE.Group; spin: THREE.Group }[] = wheelOffsets.map(
    ([wx, wz]) => {
      const pivot = new THREE.Group();
      pivot.position.set(wx, chassisBottom + 0.04, wz);
      const spin = new THREE.Group();
      const tire = new THREE.Mesh(tireGeo, tireMat);
      tire.castShadow = isPlayer;
      const rim = new THREE.Mesh(rimGeo, rimMaterial);
      const rotor = new THREE.Mesh(rotorGeo, chromeMaterial);
      spin.add(tire, rim, rotor);

      const spokeCount = wheelStyle === 'sport' ? 5 : wheelStyle === 'classic' ? 6 : 4;
      for (let s = 0; s < spokeCount; s++) {
        const sp = new THREE.Mesh(spokeGeo, darkTrimMaterial);
        sp.rotation.x = (s * Math.PI) / spokeCount;
        spin.add(sp);
      }

      const cal = new THREE.Mesh(caliperGeo, caliperMat);
      cal.position.set(wx > 0 ? 0.03 : -0.03, 0.06, -spec.wheelRadius * 0.35);
      pivot.add(spin, cal);
      root.add(pivot);
      return { pivot, spin };
    },
  );

  const applyCustomization = (
    custom: Partial<VehicleCustomization>,
    texFactory: TextureFactory,
  ) => {
    if (custom.colorHex && !isPolice) {
      bodyMaterial.color.set(custom.colorHex);
    }
    if (custom.finish) {
      applyFinishParams(bodyMaterial, custom.finish);
      bodyMaterial.needsUpdate = true;
    }
    if (custom.wheelStyle) {
      rimMaterial.color.setHex(
        custom.wheelStyle === 'sport'
          ? 0xdce4ef
          : custom.wheelStyle === 'classic'
            ? 0xe2e8f0
            : 0x64748b,
      );
      rimMaterial.roughness = custom.wheelStyle === 'utility' ? 0.42 : 0.18;
    }
    if (typeof custom.windowTint === 'number') {
      glassMaterial.color
        .setHex(0x0b1220)
        .lerp(new THREE.Color(0x475569), 1 - custom.windowTint);
    }
    if (typeof custom.stanceMm === 'number') {
      bodyGroup.position.y = custom.stanceMm / 1000;
    }
    if (custom.plate) {
      plateMaterial.map = texFactory.getEgyptianPlateTexture(custom.plate);
      plateMaterial.needsUpdate = true;
    }
  };

  return {
    root,
    bodyGroup,
    bodyMaterial,
    glassMaterial,
    rimMaterial,
    plateMaterial,
    wheels,
    tailLightMaterial,
    brakeStripMaterial,
    reverseLightMaterial,
    headlightMaterial,
    leftSignalMaterial,
    rightSignalMaterial,
    nitroFlames,
    policeRedMat,
    policeBlueMat,
    applyCustomization,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
