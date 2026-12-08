import * as THREE from 'three';
import { CameraMode } from '../types/game';

const _desiredPos = new THREE.Vector3();
const _lookTarget = new THREE.Vector3();
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _orbitCenter = new THREE.Vector3();

const DRIVE_MODES: CameraMode[] = ['chase', 'hood', 'bumper', 'orbit'];

export class CameraController {
  public mode: CameraMode = 'chase';
  private currentPos = new THREE.Vector3(0, 2.5, -7.2);
  private currentLookAt = new THREE.Vector3(0, 1.0, 10);
  private trauma = 0;

  private orbitYaw = 0.68;
  private orbitPitch = 0.22;
  private orbitRadius = 5.8;

  private isDragging = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private titleElapsed = 0;
  private lateralLag = 0;
  private wasShowroom = false;
  private showroomSnapFrames = 0;
  private photoSnapFrames = 0;

  private domElement: HTMLElement | null = null;

  private onPointerDownBound = (e: PointerEvent) => {
    this.isDragging = true;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
  };

  private onPointerMoveBound = (e: PointerEvent) => {
    if (!this.isDragging) return;
    if (this.mode !== 'orbit' && this.mode !== 'showroom' && this.mode !== 'photo') {
      return;
    }
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.orbitYaw -= dx * 0.0085;
    this.orbitPitch = THREE.MathUtils.clamp(this.orbitPitch + dy * 0.006, 0.06, 0.88);
  };

  private onPointerUpBound = () => {
    this.isDragging = false;
  };

  private onWheelBound = (e: WheelEvent) => {
    if (this.mode !== 'orbit' && this.mode !== 'showroom' && this.mode !== 'photo') {
      return;
    }
    this.orbitRadius = THREE.MathUtils.clamp(
      this.orbitRadius + e.deltaY * 0.004,
      4.0,
      9.5,
    );
  };

  public attach(domElement: HTMLElement): void {
    this.domElement = domElement;
    domElement.addEventListener('pointerdown', this.onPointerDownBound);
    domElement.addEventListener('wheel', this.onWheelBound, { passive: true });
    window.addEventListener('pointermove', this.onPointerMoveBound);
    window.addEventListener('pointerup', this.onPointerUpBound);
  }

  public cycleMode(): CameraMode {
    const idx = DRIVE_MODES.indexOf(this.mode);
    this.mode = DRIVE_MODES[(idx + 1) % DRIVE_MODES.length];
    return this.mode;
  }

  public setShowroomActive(active: boolean): void {
    if (active && !this.wasShowroom) {
      this.wasShowroom = true;
      this.showroomSnapFrames = 2;
      // Front-left 3/4 angle showcasing sculpted nose, side profile & rims
      this.orbitYaw = -0.62;
      this.orbitPitch = 0.21;
      this.orbitRadius = 6.2;
      this.mode = 'showroom';
    } else if (!active && this.wasShowroom) {
      this.wasShowroom = false;
      if (this.mode === 'showroom') {
        this.mode = 'chase';
      }
    }
  }

  public setPhotoMode(active: boolean, carYaw = 0): void {
    if (active) {
      this.mode = 'photo';
      this.photoSnapFrames = 2;
      this.orbitYaw = carYaw - 0.58;
      this.orbitPitch = 0.22;
      this.orbitRadius = 6.2;
    } else if (this.mode === 'photo') {
      this.mode = 'chase';
    }
  }

  public addTrauma(amount: number): void {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  public snapBehindVehicle(
    carPos: THREE.Vector3,
    carYaw: number,
    camera: THREE.PerspectiveCamera,
  ): void {
    _forward.set(Math.sin(carYaw), 0, Math.cos(carYaw));
    this.currentPos.copy(carPos).addScaledVector(_forward, -7.1);
    this.currentPos.y += 2.38;
    this.currentLookAt.copy(carPos).addScaledVector(_forward, 11.5);
    this.currentLookAt.y += 0.84;
    camera.position.copy(this.currentPos);
    camera.lookAt(this.currentLookAt);
  }

  public update(
    dt: number,
    camera: THREE.PerspectiveCamera,
    carPos: THREE.Vector3,
    carYaw: number,
    speedKmh: number,
    steerInput: number,
    options: {
      isTitle?: boolean;
      isShowroom?: boolean;
      isPhoto?: boolean;
      nitroActive?: boolean;
    } = {},
  ): void {
    this.trauma = Math.max(0, this.trauma - dt * 1.9);

    _forward.set(Math.sin(carYaw), 0, Math.cos(carYaw));
    _right.set(Math.cos(carYaw), 0, -Math.sin(carYaw));

    if (options.isShowroom) {
      this.setShowroomActive(true);
      if (!this.isDragging) {
        this.orbitYaw += dt * 0.22;
      }
      const cosP = Math.cos(this.orbitPitch);
      const camX = carPos.x + Math.sin(this.orbitYaw) * cosP * this.orbitRadius;
      const camY = carPos.y + Math.sin(this.orbitPitch) * this.orbitRadius + 0.55;
      const camZ = carPos.z + Math.cos(this.orbitYaw) * cosP * this.orbitRadius;
      _desiredPos.set(camX, camY, camZ);

      // Offset camera aim slightly to the right so the car frames in the open left-center stage
      const viewDirX = carPos.x - camX;
      const viewDirZ = carPos.z - camZ;
      const lenXZ = Math.hypot(viewDirX, viewDirZ) || 1;
      const camRightX = -viewDirZ / lenXZ;
      const camRightZ = viewDirX / lenXZ;
      _lookTarget.set(
        carPos.x + camRightX * 0.92,
        carPos.y + 0.38,
        carPos.z + camRightZ * 0.92,
      );

      if (this.showroomSnapFrames > 0) {
        this.showroomSnapFrames--;
        this.currentPos.copy(_desiredPos);
        this.currentLookAt.copy(_lookTarget);
      } else {
        const alpha = 1 - Math.exp(-12.0 * dt);
        this.currentPos.lerp(_desiredPos, alpha);
        this.currentLookAt.lerp(_lookTarget, alpha);
      }
      camera.fov = THREE.MathUtils.damp(camera.fov, 46, 8, dt);
      camera.updateProjectionMatrix();
      camera.position.copy(this.currentPos);
      camera.lookAt(this.currentLookAt);
      return;
    }

    if (this.wasShowroom) {
      this.setShowroomActive(false);
    }

    if (options.isPhoto || this.mode === 'photo') {
      const cosP = Math.cos(this.orbitPitch);
      _desiredPos.set(
        carPos.x + Math.sin(this.orbitYaw) * cosP * this.orbitRadius,
        carPos.y + Math.sin(this.orbitPitch) * this.orbitRadius + 0.65,
        carPos.z + Math.cos(this.orbitYaw) * cosP * this.orbitRadius,
      );
      _lookTarget.set(carPos.x, carPos.y + 0.55, carPos.z);
      if (this.photoSnapFrames > 0) {
        this.photoSnapFrames--;
        this.currentPos.copy(_desiredPos);
        this.currentLookAt.copy(_lookTarget);
      } else {
        const alpha = 1 - Math.exp(-12.0 * dt);
        this.currentPos.lerp(_desiredPos, alpha);
        this.currentLookAt.lerp(_lookTarget, alpha);
      }
      camera.fov = THREE.MathUtils.damp(camera.fov, 50, 6, dt);
      camera.updateProjectionMatrix();
      camera.position.copy(this.currentPos);
      camera.lookAt(this.currentLookAt);
      return;
    }

    if (options.isTitle) {
      this.titleElapsed += dt;
      const sway = Math.sin(this.titleElapsed * 0.28) * 0.35;
      _desiredPos
        .copy(carPos)
        .addScaledVector(_forward, -7.7)
        .addScaledVector(_right, sway - 0.9);
      _desiredPos.y = carPos.y + 2.45;
      _lookTarget.copy(carPos).addScaledVector(_forward, 8.8);
      _lookTarget.y = carPos.y + 0.75;

      const alpha = 1 - Math.exp(-5.0 * dt);
      this.currentPos.lerp(_desiredPos, alpha);
      this.currentLookAt.lerp(_lookTarget, alpha);
      camera.fov = THREE.MathUtils.damp(camera.fov, 54, 5, dt);
      camera.updateProjectionMatrix();
      camera.position.copy(this.currentPos);
      camera.lookAt(this.currentLookAt);
      return;
    }

    const absSpeed = Math.abs(speedKmh);
    let targetFov = 56;

    if (this.mode === 'chase') {
      // Pulled back & slightly elevated so full car, shadow & rear tires frame cleanly
      const speedRatio = Math.min(1, absSpeed / 230);
      const highSpeedBoost = absSpeed > 140 ? ((absSpeed - 140) / 110) * 10 : 0;
      targetFov =
        56 +
        speedRatio * 12 +
        highSpeedBoost +
        (options.nitroActive ? 6.5 : 0);

      const distBack = 7.55 + speedRatio * 1.15;
      const heightUp = 2.58 + speedRatio * 0.22;

      this.lateralLag = THREE.MathUtils.damp(
        this.lateralLag,
        -steerInput * (0.55 + speedRatio * 0.52),
        6.5,
        dt,
      );

      _desiredPos
        .copy(carPos)
        .addScaledVector(_forward, -distBack)
        .addScaledVector(_right, this.lateralLag);
      _desiredPos.y = carPos.y + heightUp;

      _lookTarget.copy(carPos).addScaledVector(_forward, 10.5);
      _lookTarget.y = carPos.y + 0.72;

      const posAlpha = 1 - Math.exp(-13.5 * dt);
      const lookAlpha = 1 - Math.exp(-17.0 * dt);
      this.currentPos.lerp(_desiredPos, posAlpha);
      this.currentLookAt.lerp(_lookTarget, lookAlpha);
    } else if (this.mode === 'hood') {
      targetFov = 64 + Math.min(10, absSpeed * 0.05) + (options.nitroActive ? 5 : 0);
      _desiredPos.copy(carPos).addScaledVector(_forward, 0.55);
      _desiredPos.y = carPos.y + 1.08;
      _lookTarget.copy(carPos).addScaledVector(_forward, 22.0);
      _lookTarget.y = carPos.y + 0.85;
      this.currentPos.copy(_desiredPos);
      this.currentLookAt.copy(_lookTarget);
    } else if (this.mode === 'bumper') {
      targetFov = 68 + Math.min(12, absSpeed * 0.05) + (options.nitroActive ? 6 : 0);
      _desiredPos.copy(carPos).addScaledVector(_forward, 2.35);
      _desiredPos.y = carPos.y + 0.44;
      _lookTarget.copy(carPos).addScaledVector(_forward, 24.0);
      _lookTarget.y = carPos.y + 0.46;
      this.currentPos.copy(_desiredPos);
      this.currentLookAt.copy(_lookTarget);
    } else {
      targetFov = 54;
      const cosP = Math.cos(this.orbitPitch);
      _desiredPos.set(
        carPos.x + Math.sin(this.orbitYaw) * cosP * this.orbitRadius,
        carPos.y + Math.sin(this.orbitPitch) * this.orbitRadius + 0.8,
        carPos.z + Math.cos(this.orbitYaw) * cosP * this.orbitRadius,
      );
      _orbitCenter.set(carPos.x, carPos.y + 0.55, carPos.z);
      const alpha = 1 - Math.exp(-12.0 * dt);
      this.currentPos.lerp(_desiredPos, alpha);
      this.currentLookAt.lerp(_orbitCenter, alpha);
    }

    camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 6.0, dt);
    camera.updateProjectionMatrix();

    // Subtle suspension shake at high speeds + impact trauma + nitro rumble
    const shakeMag =
      this.trauma * this.trauma * 0.42 +
      (absSpeed > 140 ? ((absSpeed - 140) / 110) * 0.016 : 0) +
      (options.nitroActive ? 0.018 : 0);

    camera.position.copy(this.currentPos);
    if (shakeMag > 0.001) {
      camera.position.x += (Math.random() - 0.5) * shakeMag;
      camera.position.y += (Math.random() - 0.5) * shakeMag * 0.8;
    }
    camera.lookAt(this.currentLookAt);
  }

  public dispose(): void {
    if (this.domElement) {
      this.domElement.removeEventListener('pointerdown', this.onPointerDownBound);
      this.domElement.removeEventListener('wheel', this.onWheelBound);
    }
    window.removeEventListener('pointermove', this.onPointerMoveBound);
    window.removeEventListener('pointerup', this.onPointerUpBound);
  }
}
