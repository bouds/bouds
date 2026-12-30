import * as THREE from 'three';
import type { CampWorld } from '../world/CampWorld';
import type { SpatialAudio } from '../audio/SpatialAudio';
import type { AssetManager } from '../assets/AssetManager';

export class FPSController {
  public position = new THREE.Vector3(-2.0, 0.0, -4.5);
  public velocity = new THREE.Vector3();
  public yaw = Math.PI; // Facing North toward armory & North guard platform initially
  public pitch = 0.04;

  public isGrounded = true;
  public isSprinting = false;
  public moveSpeedRatio = 0; // 0..1.5 used by weapon bob & crosshair spread

  private keys = new Set<string>();
  private eyeHeight = 1.68;
  private radius = 0.42;

  // Recoil & trauma camera kick
  private recoilPitch = 0;
  private recoilYaw = 0;
  private shakeIntensity = 0;
  private landingDip = 0;
  private bobPhase = 0;
  private stepAccum = 0;

  constructor(
    private camera: THREE.PerspectiveCamera,
    private domElement: HTMLElement
  ) {
    this.bindEvents();
  }

  private bindEvents(): void {
    window.addEventListener('keydown', (e) => {
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
    });

    document.addEventListener('mousemove', (e) => {
      if (document.pointerLockElement !== this.domElement) return;
      const sens = 0.00195;
      this.yaw -= e.movementX * sens;
      this.pitch -= e.movementY * sens;
      const limit = Math.PI * 0.47;
      this.pitch = Math.max(-limit, Math.min(limit, this.pitch));
    });
  }

  public requestPointerLock(): void {
    if (document.pointerLockElement !== this.domElement) {
      this.domElement.requestPointerLock?.();
    }
  }

  public exitPointerLock(): void {
    if (document.pointerLockElement) {
      document.exitPointerLock?.();
    }
  }

  public get isPointerLocked(): boolean {
    return document.pointerLockElement === this.domElement;
  }

  public addRecoil(pitchKick: number, yawKick: number): void {
    this.recoilPitch += pitchKick;
    this.recoilYaw += yawKick;
    const limit = Math.PI * 0.47;
    this.pitch = Math.max(-limit, Math.min(limit, this.pitch + pitchKick * 0.65));
    this.yaw += yawKick * 0.65;
  }

  public addCameraShake(amount: number): void {
    this.shakeIntensity = Math.min(0.65, this.shakeIntensity + amount);
  }

  public reset(): void {
    this.position.set(-2.0, 0.0, -4.5);
    this.velocity.set(0, 0, 0);
    this.yaw = 0; // Look toward campfire / North-South compound
    this.yaw = Math.PI;
    this.pitch = 0.03;
    this.recoilPitch = 0;
    this.recoilYaw = 0;
    this.shakeIntensity = 0;
  }

  public update(
    dt: number,
    world: CampWorld,
    audio: SpatialAudio,
    assets: AssetManager,
    isADS: boolean,
    controlsEnabled: boolean
  ): void {
    let wishForward = 0;
    let wishRight = 0;

    if (controlsEnabled) {
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) wishForward += 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) wishForward -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) wishRight += 1;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) wishRight -= 1;
    }

    const movingForward = wishForward > 0;
    this.isSprinting =
      controlsEnabled &&
      (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) &&
      movingForward &&
      !isADS;

    const baseSpeed = isADS ? 3.3 : this.isSprinting ? 7.6 : 5.15;

    // Horizontal wish direction relative to yaw
    const fwdX = -Math.sin(this.yaw);
    const fwdZ = -Math.cos(this.yaw);
    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);

    let dirX = fwdX * wishForward + rightX * wishRight;
    let dirZ = fwdZ * wishForward + rightZ * wishRight;
    const len = Math.hypot(dirX, dirZ);
    if (len > 0.001) {
      dirX /= len;
      dirZ /= len;
    }

    const accel = this.isGrounded ? 18.0 : 5.5;
    const targetVx = dirX * baseSpeed;
    const targetVz = dirZ * baseSpeed;
    this.velocity.x += (targetVx - this.velocity.x) * Math.min(1, accel * dt);
    this.velocity.z += (targetVz - this.velocity.z) * Math.min(1, accel * dt);

    // Jump
    if (controlsEnabled && this.isGrounded && this.keys.has('Space')) {
      this.velocity.y = 6.35;
      this.isGrounded = false;
    }

    // Gravity
    this.velocity.y -= 18.5 * dt;

    // Move & resolve world collision + stairs/platforms
    this.position.x += this.velocity.x * dt;
    this.position.z += this.velocity.z * dt;
    world.resolveHorizontalCollision(this.position, this.radius, this.position.y);

    const prevGrounded = this.isGrounded;
    const floorY = world.getFloorHeight(this.position.x, this.position.z, this.position.y);

    this.position.y += this.velocity.y * dt;

    if (this.position.y <= floorY + 0.02 && this.velocity.y <= 0.4) {
      if (!prevGrounded && this.velocity.y < -3.5) {
        this.landingDip = Math.min(0.16, Math.abs(this.velocity.y) * 0.018);
        audio.play2D(assets, 'footstep_player', 0.42, 0.85, 0.95);
      }
      this.position.y = floorY;
      this.velocity.y = 0;
      this.isGrounded = true;
    } else if (this.position.y < floorY) {
      this.position.y = floorY;
      this.velocity.y = 0;
      this.isGrounded = true;
    } else {
      this.isGrounded = false;
    }

    // Footsteps & head-bob
    const horizSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    this.moveSpeedRatio = horizSpeed / 5.15;

    if (this.isGrounded && horizSpeed > 0.65) {
      const freq = this.isSprinting ? 12.2 : 8.8;
      this.bobPhase += dt * freq;
      this.stepAccum += horizSpeed * dt;
      const stepStride = this.isSprinting ? 2.35 : 1.95;
      if (this.stepAccum >= stepStride) {
        this.stepAccum = 0;
        const onWood = this.position.y > 0.25;
        audio.play2D(
          assets,
          'footstep_player',
          this.isSprinting ? 0.36 : 0.25,
          onWood ? 1.12 : 0.92,
          onWood ? 1.24 : 1.04
        );
      }
    } else {
      this.bobPhase += dt * 1.6;
    }

    // Smooth recovery of recoil & landing dip
    this.recoilPitch += (0 - this.recoilPitch) * Math.min(1, dt * 11.5);
    this.recoilYaw += (0 - this.recoilYaw) * Math.min(1, dt * 11.5);
    this.landingDip += (0 - this.landingDip) * Math.min(1, dt * 9.0);
    this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 1.8);

    const bobAmp = this.isGrounded ? Math.min(1, horizSpeed / 5.5) * (isADS ? 0.008 : 0.028) : 0;
    const bobY = Math.sin(this.bobPhase * 2) * bobAmp;
    const bobX = Math.cos(this.bobPhase) * bobAmp * 0.55;

    const shakeX = (Math.random() - 0.5) * this.shakeIntensity * 0.14;
    const shakeY = (Math.random() - 0.5) * this.shakeIntensity * 0.14;

    this.camera.position.set(
      this.position.x + rightX * bobX + shakeX,
      this.position.y + this.eyeHeight + bobY - this.landingDip + shakeY,
      this.position.z + rightZ * bobX
    );

    const euler = new THREE.Euler(
      Math.max(-Math.PI * 0.48, Math.min(Math.PI * 0.48, this.pitch + this.recoilPitch * 0.35 + shakeY * 0.4)),
      this.yaw + this.recoilYaw * 0.35 + shakeX * 0.4,
      0,
      'YXZ'
    );
    this.camera.quaternion.setFromEuler(euler);

    // Smooth FOV zoom during ADS / Sprint
    const targetFov = isADS ? 52 : this.isSprinting ? 76 : 72;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 14);
      this.camera.updateProjectionMatrix();
    }
  }
}
