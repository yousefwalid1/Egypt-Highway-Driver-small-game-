import * as THREE from 'three';
import { getHighwayById } from '../data/highways';
import { getVehicleById } from '../data/vehicles';
import { useGameStore } from '../store/useGameStore';
import { TextureFactory } from '../assets/TextureFactory';
import { buildVehicleMesh, VehicleVisualRig } from '../assets/VehicleMeshFactory';
import { PhysicsWorld, ensureRapierInit } from '../physics/PhysicsWorld';
import { VehiclePhysics } from '../physics/VehiclePhysics';
import { InputManager } from './InputManager';
import { CameraController } from './CameraController';
import { LightingAndSky } from './LightingAndSky';
import { AudioEngine } from './AudioEngine';
import { ChunkManager } from '../world/ChunkManager';
import { TrafficManager } from '../world/TrafficManager';
import { EconomyManager } from '../gameplay/EconomyManager';
import { ChallengeManager } from '../gameplay/ChallengeManager';
import {
  computeEffectiveVehicleStats,
  computeGearAndRpm,
  stepFuelAndTemp,
  stepNitroState,
} from '../gameplay/rules';
import { createDefaultCustomization } from '../persistence/saveManager';

const _carPos = new THREE.Vector3();
const _carVel = new THREE.Vector3();
const _pDummy = new THREE.Object3D();
const _pColor = new THREE.Color();

interface PooledParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale: number;
  kind: 'smoke' | 'spark' | 'sand';
}

const PARTICLE_POOL_SIZE = 96;

export class GameEngine {
  private container: HTMLElement;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private timer!: THREE.Timer;

  private isSoftwareGl = false;
  private disposed = false;
  private frameId = 0;

  private textures!: TextureFactory;
  private lighting!: LightingAndSky;
  private physics!: PhysicsWorld;
  private vehiclePhysics!: VehiclePhysics;
  private vehicleRig!: VehicleVisualRig;
  private chunks!: ChunkManager;
  private traffic!: TrafficManager;

  public input = new InputManager();
  private cameraCtrl = new CameraController();
  private audio = new AudioEngine();
  private economy = new EconomyManager();
  private challenge!: ChallengeManager;

  private particleInst!: THREE.InstancedMesh;
  private particlePool: PooledParticle[] = [];
  private particleCursor = 0;

  // Vehicle runtime state
  private activeRigVehicleId = '';
  private lastAppliedCustomKey = '';
  private lastAppliedUpgradeKey = '';
  private fuelLiters = 60;
  private engineTempC = 88;
  private healthRatio = 1;
  private distanceKm = 0;
  private headlightsOn = true;
  private leftSignal = false;
  private rightSignal = false;
  private blinkElapsed = 0;
  private lastCollisionTime = 0;
  private telemetryAccum = 0;
  private contractAccumSec = 0;
  private pendingDistContractKm = 0;
  private pendingWrongWayKm = 0;
  private pendingSpeed200Sec = 0;
  private lastZ = 0;
  private wasPlaying = false;
  private refuelToastShown = false;

  // Dynamic gameplay systems
  private nitroRatio = 0.35;
  private nitroActive = false;
  private wrongWayMultiplier = 1;
  private sandstormTimer = 0;
  private sandstormActive = false;
  private policePursuitSec = 0;
  private highBeamFlashSec = 0;
  private timeOfDayLabel: 'Day' | 'Sunset' | 'Night' = 'Day';

  private resizeObserver: ResizeObserver | null = null;
  private storeUnsub: (() => void) | null = null;
  private onCapturePhotoBound: () => void;

  constructor(container: HTMLElement) {
    this.container = container;
    this.onCapturePhotoBound = () => this.capturePhotoPng();
  }

  public async init(): Promise<void> {
    await ensureRapierInit();
    if (this.disposed) return;

    this.isSoftwareGl = (() => {
      try {
        const gl = document.createElement('canvas').getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const width = Math.max(320, this.container.clientWidth || window.innerWidth);
    const height = Math.max(240, this.container.clientHeight || window.innerHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2),
    );
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    const canvas = this.renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
    this.container.appendChild(canvas);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(56, width / height, 0.15, 620);
    this.timer = new THREE.Timer();
    this.cameraCtrl.attach(canvas);

    const store = useGameStore.getState();
    const highway = getHighwayById(store.selectedHighwayId);

    this.textures = new TextureFactory(
      this.isSoftwareGl ? 2 : Math.min(8, this.renderer.capabilities.getMaxAnisotropy()),
    );
    this.lighting = new LightingAndSky(
      this.scene,
      this.renderer,
      highway,
      this.isSoftwareGl,
    );

    const carriagewayW = highway.lanesPerDirection * highway.laneWidth;
    const roadHalfWidth = highway.medianWidth * 0.5 + carriagewayW;

    this.physics = new PhysicsWorld(roadHalfWidth, highway.medianWidth * 0.5);
    this.chunks = new ChunkManager(this.scene, highway, this.textures);
    this.traffic = new TrafficManager(
      this.scene,
      this.physics,
      highway,
      this.textures,
    );
    this.challenge = new ChallengeManager(store.selectedModeId);

    this.initParticlePool();
    this.spawnPlayerVehicle(store.selectedVehicleId, false);
    this.chunks.update(0, 0.016);
    this.traffic.spawnInitial(0);
    this.audio.setRadioStation(store.radioStation);

    // Subscribe directly to store changes for instant vehicle swap & live showroom customization
    this.storeUnsub = useGameStore.subscribe((state, prev) => {
      if (this.disposed) return;

      if (state.radioStation !== prev.radioStation) {
        this.audio.setRadioStation(state.radioStation);
      }

      if (state.photoMode !== prev.photoMode) {
        this.cameraCtrl.setPhotoMode(
          state.photoMode,
          this.vehiclePhysics ? this.vehiclePhysics.getYawRadians() : 0,
        );
      }

      const targetVisualId = state.garageOpen
        ? state.garageInspectId
        : state.selectedVehicleId;

      if (state.selectedVehicleId !== prev.selectedVehicleId) {
        this.swapPlayerVehicle(state.selectedVehicleId, true);
      } else if (state.garageOpen && targetVisualId !== this.activeRigVehicleId) {
        this.swapVisualPreview(targetVisualId);
      } else if (!state.garageOpen && prev.garageOpen && this.activeRigVehicleId !== state.selectedVehicleId) {
        this.swapVisualPreview(state.selectedVehicleId);
      }

      // Apply live customization updates (paint, finish, wheelStyle, tint, stance, plate)
      const custom = state.customizations[targetVisualId];
      if (custom && this.vehicleRig) {
        const key = `${targetVisualId}|${JSON.stringify(custom)}`;
        if (key !== this.lastAppliedCustomKey) {
          this.lastAppliedCustomKey = key;
          this.vehicleRig.applyCustomization(custom, this.textures);
        }
      }

      // Refresh physics stats immediately if an upgrade is purchased on the active car
      const upgrades = state.upgrades[state.selectedVehicleId];
      if (upgrades && this.vehiclePhysics && state.selectedVehicleId === this.vehiclePhysics.spec.id) {
        const uKey = `${state.selectedVehicleId}|${JSON.stringify(upgrades)}`;
        if (uKey !== this.lastAppliedUpgradeKey) {
          this.lastAppliedUpgradeKey = uKey;
          this.vehiclePhysics.stats = computeEffectiveVehicleStats(
            this.vehiclePhysics.spec,
            upgrades,
          );
        }
      }
    });

    // Register engine action hooks to Zustand store
    store.setEngineHooks({
      onRepairRequested: () => this.handleRepair(),
      onVehicleChanged: () => this.handleVehicleSwitch(),
      onWorldResetRequested: () => this.handleWorldReset(),
      onCameraCycleRequested: () => this.handleCameraCycle(),
      onRefuelRequested: () => this.handleManualRefuel(),
      onRecoverRequested: () => this.handleRecoverVehicle(),
    });

    window.addEventListener('ehd:capture-photo', this.onCapturePhotoBound);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    this.startLoop();
  }

  private initParticlePool(): void {
    const geo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.78,
    });
    this.particleInst = new THREE.InstancedMesh(geo, mat, PARTICLE_POOL_SIZE);
    this.particleInst.frustumCulled = false;
    this.particleInst.count = 0;
    this.scene.add(this.particleInst);

    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      this.particlePool.push({
        active: false,
        x: 0,
        y: -10,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.5,
        scale: 1,
        kind: 'smoke',
      });
    }
  }

  private emitParticles(
    x: number,
    y: number,
    z: number,
    count: number,
    kind: 'smoke' | 'spark' | 'sand',
  ): void {
    for (let i = 0; i < count; i++) {
      const p = this.particlePool[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % PARTICLE_POOL_SIZE;
      p.active = true;
      p.kind = kind;
      p.x = x + (Math.random() - 0.5) * (kind === 'sand' ? 18 : 0.5);
      p.y = y + Math.random() * (kind === 'sand' ? 3.5 : 0.3);
      p.z = z + (Math.random() - 0.5) * (kind === 'sand' ? 24 : 0.5);
      p.vx = kind === 'sand' ? 9 + Math.random() * 6 : (Math.random() - 0.5) * (kind === 'spark' ? 10 : 3.5);
      p.vy = kind === 'sand' ? 0.3 : (kind === 'spark' ? 2.5 : 0.8) + Math.random() * (kind === 'spark' ? 6 : 2);
      p.vz = kind === 'sand' ? -4 : (Math.random() - 0.5) * (kind === 'spark' ? 10 : 3.5);
      p.life = 0;
      p.maxLife = kind === 'spark' ? 0.38 : kind === 'sand' ? 0.75 : 0.55;
      p.scale = kind === 'spark' ? 0.85 : kind === 'sand' ? 1.45 : 1.9;
    }
  }

  private updateParticles(dt: number): void {
    let activeCount = 0;
    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      const p = this.particlePool[i];
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.kind === 'spark') p.vy -= 14 * dt;

      const t = 1 - p.life / p.maxLife;
      _pDummy.position.set(p.x, p.y, p.z);
      _pDummy.scale.setScalar(p.scale * t);
      _pDummy.updateMatrix();
      this.particleInst.setMatrixAt(activeCount, _pDummy.matrix);
      _pColor.setHex(
        p.kind === 'spark' ? 0xfbbf24 : p.kind === 'sand' ? 0xd9a868 : 0x52525b,
      );
      this.particleInst.setColorAt(activeCount, _pColor);
      activeCount++;
    }
    this.particleInst.count = activeCount;
    this.particleInst.instanceMatrix.needsUpdate = true;
    if (this.particleInst.instanceColor) {
      this.particleInst.instanceColor.needsUpdate = true;
    }
  }

  private buildRigForVehicle(vehicleId: string): VehicleVisualRig {
    const store = useGameStore.getState();
    const spec = getVehicleById(vehicleId);
    const custom = store.customizations[vehicleId] ?? createDefaultCustomization(vehicleId);
    const rig = buildVehicleMesh(
      spec,
      custom.colorHex,
      custom.finish,
      custom.wheelStyle,
      this.textures,
      {
        isPlayer: true,
        windowTint: custom.windowTint,
        stanceMm: custom.stanceMm,
        plate: custom.plate,
      },
    );
    this.activeRigVehicleId = vehicleId;
    this.lastAppliedCustomKey = `${vehicleId}|${JSON.stringify(custom)}`;
    return rig;
  }

  private swapVisualPreview(vehicleId: string): void {
    if (this.activeRigVehicleId === vehicleId) return;
    const prevPos = this.vehicleRig
      ? this.vehicleRig.root.position.clone()
      : new THREE.Vector3(0, 0.58, 0);
    const prevQuat = this.vehicleRig
      ? this.vehicleRig.root.quaternion.clone()
      : new THREE.Quaternion();

    if (this.vehicleRig) {
      this.scene.remove(this.vehicleRig.root);
      this.vehicleRig.dispose();
    }
    this.vehicleRig = this.buildRigForVehicle(vehicleId);
    this.vehicleRig.root.position.copy(prevPos);
    this.vehicleRig.root.quaternion.copy(prevQuat);
    this.scene.add(this.vehicleRig.root);
  }

  private spawnPlayerVehicle(vehicleId: string, preserveMotion: boolean): void {
    const store = useGameStore.getState();
    const spec = getVehicleById(vehicleId);
    const upgrades = store.upgrades[spec.id];
    const highway = getHighwayById(store.selectedHighwayId);

    let spawnPos = {
      x: -(highway.medianWidth * 0.5 + highway.laneWidth * 1.5),
      y: 0.62,
      z: 0,
    };
    let spawnYaw = 0;
    let prevLinvel = { x: 0, y: 0, z: 0 };

    if (preserveMotion && this.vehiclePhysics) {
      this.vehiclePhysics.getPosition(_carPos);
      this.vehiclePhysics.getLinearVelocity(_carVel);
      spawnYaw = this.vehiclePhysics.getYawRadians();
      spawnPos = {
        x: _carPos.x,
        y: Math.max(0.62, _carPos.y + 0.06),
        z: _carPos.z,
      };
      prevLinvel = { x: _carVel.x, y: 0, z: _carVel.z };
    }

    if (this.vehicleRig) {
      this.scene.remove(this.vehicleRig.root);
      this.vehicleRig.dispose();
    }
    if (this.vehiclePhysics) {
      this.vehiclePhysics.dispose();
    }

    this.vehicleRig = this.buildRigForVehicle(spec.id);
    this.scene.add(this.vehicleRig.root);

    this.vehiclePhysics = new VehiclePhysics(
      this.physics,
      spec,
      upgrades,
      spawnPos,
      spawnYaw,
    );
    if (preserveMotion) {
      this.vehiclePhysics.chassisBody.setLinvel(prevLinvel, true);
    }

    this.lastAppliedUpgradeKey = `${spec.id}|${JSON.stringify(upgrades ?? {})}`;
    this.audio.setEngineProfile(spec);

    this.fuelLiters = spec.fuelCapacityL;
    this.engineTempC = 88;
    this.healthRatio = 1;
    this.lastZ = spawnPos.z;

    this.vehiclePhysics.getPosition(_carPos);
    this.vehiclePhysics.syncVisual(this.vehicleRig, {
      isBraking: false,
      isReversing: false,
      headlightsOn: this.headlightsOn,
      leftSignalOn: false,
      rightSignalOn: false,
      blinkPhase: false,
      nitroActive: false,
    });
    if (!preserveMotion) {
      this.cameraCtrl.snapBehindVehicle(_carPos, spawnYaw, this.camera);
    }
  }

  public swapPlayerVehicle(vehicleId: string, preserveMotion = true): void {
    this.spawnPlayerVehicle(vehicleId, preserveMotion);
    this.pushTelemetrySnapshot(0, 850, 1, false, false, false, false);
  }

  private handleVehicleSwitch(): void {
    const id = useGameStore.getState().selectedVehicleId;
    if (this.vehiclePhysics && this.vehiclePhysics.spec.id === id && this.activeRigVehicleId === id) {
      return;
    }
    this.swapPlayerVehicle(id, true);
  }

  private handleWorldReset(): void {
    const store = useGameStore.getState();
    const highway = getHighwayById(store.selectedHighwayId);
    this.lighting.applyHighwayTheme(this.scene, highway);
    this.chunks.setHighway(highway);

    const carriagewayW = highway.lanesPerDirection * highway.laneWidth;
    const roadHalfWidth = highway.medianWidth * 0.5 + carriagewayW;
    this.physics.dispose();
    this.physics = new PhysicsWorld(roadHalfWidth, highway.medianWidth * 0.5);

    this.traffic.dispose();
    this.traffic = new TrafficManager(
      this.scene,
      this.physics,
      highway,
      this.textures,
    );

    this.distanceKm = 0;
    this.nitroRatio = 0.35;
    this.nitroActive = false;
    this.policePursuitSec = 0;
    this.sandstormTimer = 0;
    this.sandstormActive = false;
    this.economy.reset();
    this.challenge.reset(store.selectedModeId);

    this.vehiclePhysics = undefined as unknown as VehiclePhysics;
    this.spawnPlayerVehicle(store.selectedVehicleId, false);
    this.chunks.update(0, 0.016);
    this.traffic.spawnInitial(0);
  }

  private handleRepair(): void {
    const res = this.economy.performRepair(this.healthRatio, this.engineTempC);
    if (res.repaired) {
      this.healthRatio = 1;
      this.engineTempC = 88;
      this.audio.playChime(true);
      this.pushTelemetrySnapshot(
        this.vehiclePhysics.getDeltaSpeedMs() * 3.6,
        1200,
        1,
        false,
        false,
        false,
        false,
      );
    }
  }

  private handleManualRefuel(): void {
    const spec = this.vehiclePhysics.spec;
    this.fuelLiters = spec.fuelCapacityL;
    this.audio.playChime(true);
    useGameStore.getState().pushToast({
      title: 'Tank Filled',
      subtitle: `${spec.fuelCapacityL} L · Misr Fuel 95`,
      tone: 'reward',
    });
  }

  private handleRecoverVehicle(): void {
    const store = useGameStore.getState();
    const highway = getHighwayById(store.selectedHighwayId);
    const spec = this.vehiclePhysics.spec;
    this.fuelLiters = Math.max(this.fuelLiters, spec.fuelCapacityL * 0.55);
    this.healthRatio = 1;
    this.engineTempC = 88;
    this.vehiclePhysics.getPosition(_carPos);
    const safeX = -(highway.medianWidth * 0.5 + highway.laneWidth * 1.5);
    this.vehiclePhysics.resetAt({ x: safeX, y: 0.72, z: _carPos.z }, 0);
    this.audio.playChime(true);
    store.pushToast({
      title: 'Roadside Tow & Refuel',
      subtitle: '55% fuel restored · Chassis aligned',
      tone: 'reward',
    });
    this.pushTelemetrySnapshot(0, 850, 1, false, false, false, false);
  }

  private handleCameraCycle(): void {
    const mode = this.cameraCtrl.cycleMode();
    useGameStore.getState().updateTelemetry({ cameraMode: mode });
  }

  public capturePhotoPng(): void {
    if (!this.renderer || !this.scene || !this.camera) return;
    this.renderer.render(this.scene, this.camera);
    const dataUrl = this.renderer.domElement.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `egypt-highway-${Date.now()}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    useGameStore.getState().pushToast({
      title: 'Snapshot Saved',
      subtitle: 'PNG downloaded from 3D viewport',
      tone: 'reward',
    });
  }

  private handleResize(): void {
    if (!this.renderer || !this.camera) return;
    const w = Math.max(320, this.container.clientWidth || window.innerWidth);
    const h = Math.max(240, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  private startLoop(): void {
    const tick = () => {
      if (this.disposed) return;

      try {
        this.timer.update();
        const rawDt = this.timer.getDelta();
        const dt = Math.min(rawDt > 0 ? rawDt : 1 / 60, 0.05);
        const elapsed = this.timer.getElapsed();

        this.stepSimulation(dt, elapsed);
        this.renderer.render(this.scene, this.camera);
      } catch (err) {
        console.error('[GameEngine] Frame recovery:', err);
      }

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.afterDraw(tick);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private afterDraw(cb: () => void): void {
    if (this.disposed) return;
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 4);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 16);
      }
    };
    this.frameId = window.setTimeout(poll, 4);
  }

  private stepSimulation(dt: number, elapsed: number): void {
    const store = useGameStore.getState();
    const gameState = store.gameState;
    const modalBlocking = store.garageOpen || store.mapMenuOpen;

    // Unlock audio on any interaction
    if (gameState === 'playing' && !this.wasPlaying && !store.photoMode) {
      this.audio.unlock();
      this.wasPlaying = true;
    } else if (gameState !== 'playing') {
      this.wasPlaying = false;
    }

    this.audio.setSettings(store.settings.audioMuted, store.settings.masterVolume);

    // M cycles In-Car Radio stations!
    if (this.input.consumeJustPressed('KeyM')) {
      this.audio.unlock();
      store.cycleRadioStation();
    }

    // P toggles Photo Mode during active driving
    if (this.input.consumeJustPressed('KeyP')) {
      if (gameState === 'playing' && !modalBlocking) {
        this.input.clearHeld();
        store.setPhotoMode(!store.photoMode);
      }
    }

    if (this.input.consumeJustPressed('Escape')) {
      if (store.photoMode) {
        store.setPhotoMode(false);
      } else if (store.garageOpen) {
        store.setGarageOpen(false);
      } else if (store.mapMenuOpen) {
        store.setMapMenuOpen(false);
      } else if (gameState === 'playing') {
        this.input.clearHeld();
        store.setGameState('paused');
      } else if (gameState === 'paused') {
        store.setGameState('playing');
      }
    }

    // Non-driving states: Title, Paused, Garage Showroom, Map Menu, or Photo Mode
    if (gameState !== 'playing' || modalBlocking || store.photoMode) {
      this.input.clearJustPressed();
      this.audio.update({
        rpm: 850,
        throttle: 0,
        speedKmh: 0,
        slipIntensity: 0,
        hasTurbo: false,
        hornPressed: false,
        policePursuit: false,
        nitroActive: false,
        active: false,
        dt,
      });
      this.vehiclePhysics.getPosition(_carPos);
      this.timeOfDayLabel = this.lighting.update(
        _carPos,
        elapsed,
        dt,
        store.timeOfDayMode,
        this.sandstormActive,
      );
      this.cameraCtrl.update(
        dt,
        this.camera,
        _carPos,
        this.vehiclePhysics.getYawRadians(),
        0,
        0,
        {
          isTitle: gameState === 'title',
          isShowroom: store.garageOpen,
          isPhoto: store.photoMode,
        },
      );
      return;
    }

    // Active driving hotkeys
    if (this.input.consumeJustPressed('KeyC')) {
      this.handleCameraCycle();
    }
    if (this.input.consumeJustPressed('KeyQ')) {
      this.leftSignal = !this.leftSignal;
      if (this.leftSignal) this.rightSignal = false;
    }
    if (this.input.consumeJustPressed('KeyE')) {
      this.rightSignal = !this.rightSignal;
      if (this.rightSignal) this.leftSignal = false;
    }

    this.vehiclePhysics.getPosition(_carPos);
    const rivalAhead = this.traffic.findRivalAhead(_carPos);

    // L toggles headlights OR flashes high-beams ("رعاش") to start a Rival Duel
    if (this.input.consumeJustPressed('KeyL')) {
      if (rivalAhead) {
        const startedName = this.traffic.startRivalDuel(rivalAhead.id, _carPos.z);
        if (startedName) {
          this.highBeamFlashSec = 0.6;
          this.headlightsOn = true;
          this.audio.playChime(true);
          store.pushToast({
            title: `High-Beam Duel · ${startedName}`,
            subtitle: '2.0 km sprint · 5,000 EGP wager!',
            tone: 'warning',
          });
        }
      } else {
        this.headlightsOn = !this.headlightsOn;
      }
    }

    this.highBeamFlashSec = Math.max(0, this.highBeamFlashSec - dt);
    this.blinkElapsed += dt;
    const blinkPhase = Math.floor(this.blinkElapsed * 2.8) % 2 === 0;

    const throttle = this.input.getThrottle();
    const brake = this.input.getBrake();
    const steer = this.input.getSteer();
    const handbrake = this.input.isHandbrake();
    const horn = this.input.isHorn();
    const nitroPressed = this.input.isNitro();
    if (horn) this.audio.unlock();

    // Update Khamasin Sandstorm cycle (~22s active storm every ~75s)
    this.sandstormTimer += dt;
    const prevStorm = this.sandstormActive;
    const cycleMod = this.sandstormTimer % 75;
    this.sandstormActive = cycleMod >= 35 && cycleMod <= 57;
    if (this.sandstormActive && !prevStorm) {
      store.pushToast({
        title: 'Khamasin Sandstorm · عاصفة خماسين',
        subtitle: 'Crosswinds active · 2× EGP Bonus!',
        tone: 'warning',
      });
    }
    const sandstormWindX = this.sandstormActive ? Math.sin(elapsed * 0.85) * 1.25 : 0;

    // Drafting & Nitro step
    const drafting = this.traffic.isPlayerDrafting(_carPos);
    const prevSpeedEst = Math.abs(this.vehiclePhysics.getDeltaSpeedMs() * 3.6);
    const nitroOut = stepNitroState({
      nitroRatio: this.nitroRatio,
      drafting,
      firing: nitroPressed,
      speedKmh: prevSpeedEst,
      dt,
    });
    this.nitroRatio = nitroOut.nitroRatio;
    this.nitroActive = nitroOut.nitroActive;

    const outOfFuel = this.fuelLiters <= 0.05;
    const vehOut = this.vehiclePhysics.update(
      dt,
      {
        throttle,
        brake,
        steer,
        handbrake,
        nitroActive: this.nitroActive && !outOfFuel,
        sandstormWindX,
      },
      outOfFuel,
    );

    this.vehiclePhysics.getPosition(_carPos);
    this.physics.updateWorldBoundsCenter(_carPos.z);

    const highway = getHighwayById(store.selectedHighwayId);
    const isWrongWay =
      _carPos.x > highway.medianWidth * 0.5 + 0.3 && vehOut.speedKmh > 30;
    this.wrongWayMultiplier = isWrongWay ? 2 : 1;
    const totalBonusMult =
      this.wrongWayMultiplier * (this.sandstormActive ? 2 : 1);

    // Update traffic AI & near-miss callbacks
    this.traffic.update(
      dt,
      _carPos,
      vehOut.speedKmh,
      this.vehiclePhysics.spec.width,
      (evt) => {
        this.challenge.onNearMiss(evt.speedKmh, totalBonusMult);
        this.audio.playChime(true);
      },
      () => {
        this.audio.playTrafficHorn();
      },
    );

    // Check active Rival Duel progress
    const duelStatus = this.traffic.getDuelStatus(_carPos.z);
    if (duelStatus?.finished) {
      if (duelStatus.playerWon) {
        store.addCash(5000);
        store.applyContractProgress('duel_win', 1);
        this.audio.playChime(true);
        store.pushToast({
          title: `Victory vs ${duelStatus.rivalName}!`,
          subtitle: 'Highway duel won',
          amountEgp: 5000,
          tone: 'reward',
        });
      } else {
        this.audio.playChime(false);
        store.pushToast({
          title: `${duelStatus.rivalName} Pulled Ahead`,
          subtitle: 'Try flashing another rival with Nitro ready',
          tone: 'warning',
        });
      }
    }

    // Update Police Pursuit timer
    if (this.policePursuitSec > 0) {
      this.policePursuitSec = Math.max(0, this.policePursuitSec - dt);
      if (this.policePursuitSec === 0) {
        this.traffic.despawnPolice();
        store.addCash(4000);
        this.audio.playChime(true);
        store.pushToast({
          title: 'Pursuit Evaded!',
          subtitle: 'Police interceptor shaken off',
          amountEgp: 4000,
          tone: 'reward',
        });
      }
    }

    this.physics.step(dt);

    // Drain collision events for damage & sparks
    this.physics.eventQueue.drainCollisionEvents((h1, h2, started) => {
      if (!started) return;
      const myH = this.vehiclePhysics.chassisCollider.handle;
      if (h1 !== myH && h2 !== myH) return;
      const otherH = h1 === myH ? h2 : h1;
      if (otherH === this.physics.groundColliderHandle) return;

      if (elapsed - this.lastCollisionTime < 0.35) return;
      const isTraffic = this.traffic.isTrafficCollider(otherH);
      const isBarrier = this.physics.barrierColliderHandles.has(otherH);
      if (!isTraffic && !isBarrier) return;

      this.lastCollisionTime = elapsed;
      const speedImpact = Math.min(1, Math.abs(vehOut.speedKmh) / 140);
      const damage = (isTraffic ? 0.12 : 0.06) * (0.35 + speedImpact);
      this.healthRatio = Math.max(0, this.healthRatio - damage);
      this.cameraCtrl.addTrauma(0.38 + speedImpact * 0.45);
      this.audio.playImpact(speedImpact);
      this.emitParticles(_carPos.x, _carPos.y + 0.35, _carPos.z + 1.2, 14, 'spark');

      if (this.healthRatio <= 0.02) {
        this.challenge.onVehicleWrecked();
      }
    });

    // Tire smoke + sandstorm airborne particles
    if (vehOut.slipIntensity > 0.38 && Math.random() < 0.6) {
      this.emitParticles(_carPos.x - 0.7, 0.18, _carPos.z - 1.3, 1, 'smoke');
      this.emitParticles(_carPos.x + 0.7, 0.18, _carPos.z - 1.3, 1, 'smoke');
    }
    if (this.sandstormActive && Math.random() < 0.85) {
      this.emitParticles(_carPos.x - 8, 0.4, _carPos.z + 22, 2, 'sand');
    }
    this.updateParticles(dt);

    // Sync visuals & streaming highway chunks
    this.vehiclePhysics.getPosition(_carPos);
    this.vehiclePhysics.syncVisual(this.vehicleRig, {
      isBraking: vehOut.isBraking,
      isReversing: vehOut.isReversing,
      headlightsOn: this.headlightsOn || this.highBeamFlashSec > 0 || this.timeOfDayLabel === 'Night',
      leftSignalOn: this.leftSignal,
      rightSignalOn: this.rightSignal,
      blinkPhase,
      nitroActive: this.nitroActive && !outOfFuel,
    });

    this.chunks.update(_carPos.z, dt);
    this.timeOfDayLabel = this.lighting.update(
      _carPos,
      elapsed,
      dt,
      store.timeOfDayMode,
      this.sandstormActive,
    );
    this.cameraCtrl.update(
      dt,
      this.camera,
      _carPos,
      this.vehiclePhysics.getYawRadians(),
      vehOut.speedKmh,
      steer,
      {
        nitroActive: this.nitroActive && !outOfFuel,
      },
    );

    // Distance, Contracts, Fuel, Temp & RPM calculations
    const dz = Math.max(0, _carPos.z - this.lastZ);
    this.lastZ = _carPos.z;
    const deltaKm = dz / 1000;
    this.distanceKm += deltaKm;
    this.economy.recordDistance(deltaKm, vehOut.speedKmh, totalBonusMult);

    this.pendingDistContractKm += deltaKm;
    if (isWrongWay) this.pendingWrongWayKm += deltaKm;
    if (vehOut.speedKmh >= 200) this.pendingSpeed200Sec += dt;

    this.contractAccumSec += dt;
    if (this.contractAccumSec >= 0.5) {
      this.contractAccumSec = 0;
      if (this.pendingDistContractKm > 0.005) {
        store.applyContractProgress('distance_km', this.pendingDistContractKm);
        this.pendingDistContractKm = 0;
      }
      if (this.pendingWrongWayKm > 0.005) {
        store.applyContractProgress('wrong_way_km', this.pendingWrongWayKm);
        this.pendingWrongWayKm = 0;
      }
      if (this.pendingSpeed200Sec > 0.05) {
        store.applyContractProgress('speed200_sec', this.pendingSpeed200Sec);
        this.pendingSpeed200Sec = 0;
      }
    }

    const fuelTemp = stepFuelAndTemp({
      fuelLiters: this.fuelLiters,
      fuelCapacityL: this.vehiclePhysics.spec.fuelCapacityL,
      consumptionRatePer100Km: this.vehiclePhysics.spec.fuelConsumptionRate,
      engineTempC: this.engineTempC,
      healthRatio: this.healthRatio,
      speedKmh: vehOut.speedKmh,
      throttle,
      nitroActive: this.nitroActive && !outOfFuel,
      dt,
    });
    this.fuelLiters = fuelTemp.fuelLiters;
    this.engineTempC = fuelTemp.engineTempC;

    if (this.engineTempC > 118) {
      this.healthRatio = Math.max(0, this.healthRatio - dt * 0.012);
    }

    // Check Interactive Zones (Fuel Pads, Toll Gates, Speed Traps)
    let nearFuelPad = false;
    let isRefueling = false;
    const zones = this.chunks.getActiveZones();
    for (const z of zones) {
      const insideZ = _carPos.z >= z.zStart && _carPos.z <= z.zEnd;
      const insideX = _carPos.x >= z.xMin && _carPos.x <= z.xMax;
      if (!insideZ || !insideX) continue;

      if (z.type === 'fuel-pad') {
        nearFuelPad = true;
        if (!this.refuelToastShown && Math.abs(vehOut.speedKmh) > 25) {
          this.refuelToastShown = true;
          store.pushToast({
            title: 'Misr Fuel Service Station',
            subtitle: 'Slow down or press F to refuel',
            tone: 'info',
          });
        }
        if (Math.abs(vehOut.speedKmh) < 25 || this.input.isHeld('KeyF')) {
          isRefueling = true;
          this.fuelLiters = this.economy.refuelStep(
            this.fuelLiters,
            this.vehiclePhysics.spec.fuelCapacityL,
            dt,
          );
        }
      } else if (z.type === 'toll-gate' && !z.triggered) {
        z.triggered = true;
        this.economy.payToll(z.feeEgp ?? 25);
        this.audio.playChime(false);
      } else if (z.type === 'speed-trap' && !z.triggered) {
        z.triggered = true;
        this.audio.playRadarShutter();
        this.cameraCtrl.addTrauma(0.14);
        const ok = this.challenge.onSpeedTrapTriggered(
          vehOut.speedKmh,
          z.targetSpeedKmh ?? 150,
        );
        if (vehOut.speedKmh > 180 && this.policePursuitSec <= 0) {
          this.policePursuitSec = 45;
          this.traffic.spawnPoliceCruiser(_carPos);
          store.pushToast({
            title: 'رادار! Police Pursuit Activated',
            subtitle: 'Clocked >180 km/h · Survive 45s for +4,000 EGP!',
            tone: 'danger',
          });
        } else {
          this.audio.playChime(ok);
        }
      }
    }
    if (!nearFuelPad) {
      this.refuelToastShown = false;
    }

    this.challenge.update(dt);

    const { gear, rpm } = computeGearAndRpm(
      vehOut.speedKmh,
      this.vehiclePhysics.stats.maxSpeedKmh,
      throttle,
      vehOut.isReversing,
    );

    this.audio.update({
      rpm,
      throttle,
      speedKmh: vehOut.speedKmh,
      slipIntensity: vehOut.slipIntensity,
      hasTurbo: this.vehiclePhysics.stats.hasTurbo,
      hornPressed: horn,
      policePursuit: this.policePursuitSec > 0,
      nitroActive: this.nitroActive && !outOfFuel,
      active: true,
      dt,
    });

    // Throttle React/Zustand HUD updates to ~14 Hz
    this.telemetryAccum += dt;
    if (this.telemetryAccum >= 0.07) {
      this.telemetryAccum = 0;
      this.pushTelemetrySnapshot(
        vehOut.speedKmh,
        rpm,
        gear,
        nearFuelPad,
        isRefueling,
        drafting,
        isWrongWay,
        Boolean(rivalAhead),
        duelStatus,
      );
    }
  }

  private pushTelemetrySnapshot(
    speedKmh: number,
    rpm: number,
    gear: number,
    nearFuelPad: boolean,
    isRefueling: boolean,
    drafting: boolean,
    wrongWay: boolean,
    rivalAhead = false,
    duelStatus?: {
      active: boolean;
      rivalName: string;
      distanceRemainingM: number;
      leadMeters: number;
    } | null,
  ): void {
    const store = useGameStore.getState();
    const highway = getHighwayById(store.selectedHighwayId);
    const cap = this.vehiclePhysics.spec.fuelCapacityL;

    store.updateTelemetry({
      speedKmh: Math.max(0, Math.round(Math.abs(speedKmh))),
      rpm,
      gear,
      fuelLiters: this.fuelLiters,
      fuelRatio: Math.max(0, Math.min(1, this.fuelLiters / cap)),
      engineTempC: Math.round(this.engineTempC),
      healthRatio: this.healthRatio,
      distanceKm: Number(this.distanceKm.toFixed(2)),
      cashEgp: store.cashEgp,
      headlightsOn: this.headlightsOn,
      leftSignal: this.leftSignal,
      rightSignal: this.rightSignal,
      cameraMode: this.cameraCtrl.mode,
      nearFuelPad,
      isRefueling,
      currentZoneLabel: highway.name,
      activeSpeedLimitKmh: highway.speedLimitKmh,
      nitroRatio: this.nitroRatio,
      nitroActive: this.nitroActive,
      drafting,
      wrongWay,
      wrongWayMultiplier: this.wrongWayMultiplier,
      sandstormActive: this.sandstormActive,
      policePursuitActive: this.policePursuitSec > 0,
      policeTimeRemainingSec: Math.ceil(this.policePursuitSec),
      duel: {
        active: Boolean(duelStatus?.active),
        rivalName: duelStatus?.rivalName ?? '',
        distanceRemainingM: duelStatus?.distanceRemainingM ?? 0,
        leadMeters: duelStatus?.leadMeters ?? 0,
        wagerEgp: 5000,
      },
      timeOfDayLabel: this.timeOfDayLabel,
      radioStation: store.radioStation,
      rivalAhead,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('ehd:capture-photo', this.onCapturePhotoBound);
    this.storeUnsub?.();
    this.resizeObserver?.disconnect();
    this.input.dispose();
    this.cameraCtrl.dispose();
    this.audio.dispose();
    this.traffic?.dispose();
    this.chunks?.dispose();
    this.vehicleRig?.dispose();
    this.vehiclePhysics?.dispose();
    this.physics?.dispose();
    this.lighting?.dispose();
    this.textures?.dispose();
    this.particleInst?.geometry.dispose();
    (this.particleInst?.material as THREE.Material | undefined)?.dispose();
    this.renderer?.dispose();
    if (this.renderer?.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
