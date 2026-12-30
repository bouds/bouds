import * as THREE from 'three';
import type { AssetManager } from '../assets/AssetManager';
import { ProceduralPBR } from '../assets/ProceduralPBR';
import type { SpatialAudio } from '../audio/SpatialAudio';
import type { CombatVFX } from '../vfx/CombatVFX';
import type { FPSController } from './FPSController';
import type { CampWorld } from '../world/CampWorld';

export type WeaponId = 'pistol' | 'rifle' | 'machinegun';

export interface WeaponSpec {
  id: WeaponId;
  slot: 1 | 2 | 3;
  nameKey: string;
  modeKey: string;
  automatic: boolean;
  rpm: number;
  damage: number;
  headshotMult: number;
  magSize: number;
  mag: number;
  reserve: number;
  maxReserve: number;
  reloadDuration: number;
  hipSpread: number;
  adsSpread: number;
  recoilPitch: number;
  recoilYaw: number;
  hipPos: THREE.Vector3;
  adsPos: THREE.Vector3;
  muzzleLocal: THREE.Vector3;
  leftHandGrip: THREE.Vector3;
  rightHandGrip: THREE.Vector3;
}

export interface BulletHitCallback {
  (
    rayOrigin: THREE.Vector3,
    rayDir: THREE.Vector3,
    damage: number,
    headshotMult: number,
    weaponId: WeaponId
  ): {
    hitPoint: THREE.Vector3;
    hitNormal: THREE.Vector3;
    surface: 'flesh' | 'headshot' | 'concrete' | 'metal' | 'wood' | 'dirt' | 'none';
  };
}

export interface GrenadeExplosionCallback {
  (center: THREE.Vector3, radius: number, maxDamage: number): void;
}

interface LiveGrenade {
  mesh: THREE.Group;
  vel: THREE.Vector3;
  fuse: number;
  bounced: boolean;
}

export class WeaponSystem {
  public weapons: Record<WeaponId, WeaponSpec>;
  public currentId: WeaponId = 'rifle';
  public grenades = 3;
  public maxGrenades = 6;

  public isADS = false;
  public adsFactor = 0; // 0 = hip, 1 = full ADS
  public isReloading = false;
  public currentSpreadPx = 8;

  private reloadTimer = 0;
  private reloadStage = 0;
  private fireCooldown = 0;
  private triggerHeld = false;
  private semiLocked = false;

  // Viewmodel hierarchy inside viewmodelCamera
  private vmAnchor = new THREE.Group();
  private weaponMeshes!: Record<WeaponId, THREE.Group>;
  private vmFlashSprite!: THREE.Sprite;
  private vmFlashLight!: THREE.PointLight;
  private vmFlashTimer = 0;

  // Articulated tactical arms
  private rightArmGroup = new THREE.Group();
  private leftArmGroup = new THREE.Group();

  // Procedural spring & sway states
  private kickZ = 0;
  private kickPitch = 0;
  private slideKick = 0;
  private switchDip = 0;
  private pendingSwitch: WeaponId | null = null;
  private throwAnimTimer = 0;
  private swayX = 0;
  private swayY = 0;
  private bobTimer = 0;

  private liveGrenades: LiveGrenade[] = [];

  constructor(
    private vmCamera: THREE.PerspectiveCamera,
    private worldScene: THREE.Scene,
    private assets: AssetManager,
    private vfx: CombatVFX
  ) {
    this.weapons = {
      pistol: {
        id: 'pistol',
        slot: 1,
        nameKey: 'weapon.pistolName',
        modeKey: 'weapon.pistolMode',
        automatic: false,
        rpm: 420,
        damage: 42,
        headshotMult: 2.6,
        magSize: 15,
        mag: 15,
        reserve: 90,
        maxReserve: 180,
        reloadDuration: 1.55,
        hipSpread: 0.012,
        adsSpread: 0.0022,
        recoilPitch: 0.028,
        recoilYaw: 0.009,
        hipPos: new THREE.Vector3(0.155, -0.165, -0.34),
        adsPos: new THREE.Vector3(0.0, -0.105, -0.29),
        muzzleLocal: new THREE.Vector3(0, 0.072, -0.17),
        rightHandGrip: new THREE.Vector3(0.0, -0.015, 0.045),
        leftHandGrip: new THREE.Vector3(-0.018, -0.02, 0.052),
      },
      rifle: {
        id: 'rifle',
        slot: 2,
        nameKey: 'weapon.rifleName',
        modeKey: 'weapon.rifleMode',
        automatic: true,
        rpm: 700,
        damage: 38,
        headshotMult: 2.4,
        magSize: 30,
        mag: 30,
        reserve: 150,
        maxReserve: 300,
        reloadDuration: 2.05,
        hipSpread: 0.022,
        adsSpread: 0.003,
        recoilPitch: 0.021,
        recoilYaw: 0.008,
        hipPos: new THREE.Vector3(0.195, -0.175, -0.42),
        adsPos: new THREE.Vector3(0.0, -0.088, -0.33),
        muzzleLocal: new THREE.Vector3(0, 0.032, -0.56),
        rightHandGrip: new THREE.Vector3(0.0, -0.068, 0.095),
        leftHandGrip: new THREE.Vector3(-0.014, -0.018, -0.22),
      },
      machinegun: {
        id: 'machinegun',
        slot: 3,
        nameKey: 'weapon.mgName',
        modeKey: 'weapon.mgMode',
        automatic: true,
        rpm: 600,
        damage: 48,
        headshotMult: 2.2,
        magSize: 75,
        mag: 75,
        reserve: 150,
        maxReserve: 375,
        reloadDuration: 2.75,
        hipSpread: 0.032,
        adsSpread: 0.0055,
        recoilPitch: 0.026,
        recoilYaw: 0.013,
        hipPos: new THREE.Vector3(0.21, -0.195, -0.46),
        adsPos: new THREE.Vector3(0.0, -0.106, -0.36),
        muzzleLocal: new THREE.Vector3(0, 0.042, -0.62),
        rightHandGrip: new THREE.Vector3(0.0, -0.055, 0.14),
        leftHandGrip: new THREE.Vector3(-0.016, -0.012, -0.21),
      },
    };

    this.buildViewmodelRig();
    this.bindInput();
  }

  private buildViewmodelRig(): void {
    this.vmCamera.add(this.vmAnchor);

    this.weaponMeshes = {
      pistol: this.assets.instantiateWeapon('pistol'),
      rifle: this.assets.instantiateWeapon('rifle'),
      machinegun: this.assets.instantiateWeapon('machinegun'),
    };

    for (const [id, mesh] of Object.entries(this.weaponMeshes)) {
      mesh.visible = id === this.currentId;
      this.vmAnchor.add(mesh);
    }

    // Build sculpted PBR tactical forearms & gloved hands (never crude boxes)
    const sleeveMaps = ProceduralPBR.createTacticalFabricPBR('#323a2f', 4, false);
    const gloveMaps = ProceduralPBR.createTacticalFabricPBR('#1c1c1d', 4, true);

    const sleeveMat = new THREE.MeshStandardMaterial({
      map: sleeveMaps.map,
      normalMap: sleeveMaps.normalMap,
      roughnessMap: sleeveMaps.roughnessMap,
      roughness: 0.9,
      metalness: 0.04,
    });
    const gloveMat = new THREE.MeshStandardMaterial({
      map: gloveMaps.map,
      normalMap: gloveMaps.normalMap,
      roughnessMap: gloveMaps.roughnessMap,
      roughness: 0.62,
      metalness: 0.12,
    });

    this.rightArmGroup = this.createTacticalArm(sleeveMat, gloveMat, false);
    this.leftArmGroup = this.createTacticalArm(sleeveMat, gloveMat, true);
    this.vmAnchor.add(this.rightArmGroup);
    this.vmAnchor.add(this.leftArmGroup);

    // Viewmodel Muzzle Flash Sprite + Local Light
    this.vmFlashSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.vfx.getMuzzleFlashTexture(),
        color: 0xffd996,
        blending: THREE.AdditiveBlending,
        transparent: true,
        opacity: 0,
        depthTest: false,
      })
    );
    this.vmFlashSprite.scale.setScalar(0.18);
    this.vmAnchor.add(this.vmFlashSprite);

    this.vmFlashLight = new THREE.PointLight(0xffa947, 0, 2.5, 1.5);
    this.vmAnchor.add(this.vmFlashLight);
  }

  /**
   * Builds a realistic contoured forearm sleeve, wrist cuff, and gloved hand with curved fingers
   * whose origin (0,0,0) sits cleanly at the palm grip point!
   */
  private createTacticalArm(
    sleeveMat: THREE.MeshStandardMaterial,
    gloveMat: THREE.MeshStandardMaterial,
    isLeft: boolean
  ): THREE.Group {
    const handRoot = new THREE.Group();
    const side = isLeft ? -1 : 1;

    // Contoured palm & padded knuckle glove shell
    const palmGeo = new THREE.SphereGeometry(0.036, 16, 12);
    palmGeo.scale(0.78, 0.92, 1.18);
    const palm = new THREE.Mesh(palmGeo, gloveMat);
    handRoot.add(palm);

    // 4 curled fingers wrapping around grip/handguard
    const fingerGeo = new THREE.CapsuleGeometry(0.0085, 0.034, 6, 10);
    for (let f = 0; f < 4; f++) {
      const finger = new THREE.Mesh(fingerGeo, gloveMat);
      finger.position.set(side * -0.022, 0.016 - f * 0.014, -0.016);
      finger.rotation.z = side * 1.15;
      finger.rotation.y = 0.25 * side;
      handRoot.add(finger);
    }

    // Opposable thumb wrapping over top
    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.0095, 0.03, 6, 10), gloveMat);
    thumb.position.set(side * 0.012, 0.028, -0.012);
    thumb.rotation.x = -0.65;
    thumb.rotation.z = side * -0.55;
    handRoot.add(thumb);

    // Tactical wrist cuff / field watch on left support wrist
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.037, 0.045, 14), gloveMat);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.set(side * 0.008, -0.012, 0.055);
    handRoot.add(cuff);

    // Tapered organic ripstop forearm sleeve extending back toward shoulder
    const forearmGeo = new THREE.CylinderGeometry(0.036, 0.052, 0.36, 16);
    forearmGeo.rotateX(Math.PI / 2);
    const forearm = new THREE.Mesh(forearmGeo, sleeveMat);
    forearm.position.set(side * 0.065, -0.062, 0.225);
    forearm.rotation.y = side * -0.28;
    forearm.rotation.x = 0.26;
    handRoot.add(forearm);

    return handRoot;
  }

  private bindInput(): void {
    window.addEventListener('mousedown', (e) => {
      if (e.button === 0) {
        this.triggerHeld = true;
      } else if (e.button === 2) {
        this.isADS = true;
      }
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) {
        this.triggerHeld = false;
        this.semiLocked = false;
      } else if (e.button === 2) {
        this.isADS = false;
      }
    });

    window.addEventListener('contextmenu', (e) => e.preventDefault());

    document.addEventListener('mousemove', (e) => {
      if (document.pointerLockElement === null) return;
      this.swayX = Math.max(-0.025, Math.min(0.025, this.swayX - e.movementX * 0.00012));
      this.swayY = Math.max(-0.025, Math.min(0.025, this.swayY + e.movementY * 0.00012));
    });

    window.addEventListener('wheel', (e) => {
      if (document.pointerLockElement === null) return;
      const order: WeaponId[] = ['pistol', 'rifle', 'machinegun'];
      const idx = order.indexOf(this.currentId);
      const next = order[(idx + (e.deltaY > 0 ? 1 : 2)) % 3];
      this.switchWeapon(next);
    });
  }

  public get current(): WeaponSpec {
    return this.weapons[this.currentId];
  }

  public reset(): void {
    this.weapons.pistol.mag = 15;
    this.weapons.pistol.reserve = 90;
    this.weapons.rifle.mag = 30;
    this.weapons.rifle.reserve = 150;
    this.weapons.machinegun.mag = 75;
    this.weapons.machinegun.reserve = 150;
    this.grenades = 3;
    this.currentId = 'rifle';
    this.isReloading = false;
    this.isADS = false;
    this.triggerHeld = false;
    for (const [id, mesh] of Object.entries(this.weaponMeshes)) {
      mesh.visible = id === this.currentId;
    }
    for (const g of this.liveGrenades) {
      this.worldScene.remove(g.mesh);
    }
    this.liveGrenades = [];
  }

  public switchWeapon(target: WeaponId): void {
    if (target === this.currentId || this.pendingSwitch === target || this.throwAnimTimer > 0) {
      return;
    }
    this.isReloading = false;
    this.isADS = false;
    this.pendingSwitch = target;
  }

  public startReload(audio: SpatialAudio): void {
    const w = this.current;
    if (this.isReloading || w.mag >= w.magSize || w.reserve <= 0 || this.pendingSwitch) {
      return;
    }
    this.isReloading = true;
    this.isADS = false;
    this.reloadTimer = 0;
    this.reloadStage = 0;

    // Stage 0 sound: magazine release
    audio.play2D(
      this.assets,
      w.id === 'pistol' ? 'pistol_mag_out' : 'rifle_bolt_back',
      0.65,
      0.96,
      1.04
    );
  }

  public throwGrenade(
    camera: THREE.PerspectiveCamera,
    audio: SpatialAudio
  ): boolean {
    if (this.grenades <= 0 || this.throwAnimTimer > 0) return false;

    this.grenades--;
    this.isADS = false;
    this.throwAnimTimer = 0.46;

    const gMesh = this.assets.instantiateWeapon('grenade');
    const spawnPos = new THREE.Vector3();
    const fwd = new THREE.Vector3();
    camera.getWorldPosition(spawnPos);
    camera.getWorldDirection(fwd);

    spawnPos.addScaledVector(fwd, 0.65);
    spawnPos.y -= 0.12;
    gMesh.position.copy(spawnPos);
    this.worldScene.add(gMesh);

    const throwVel = fwd.clone().multiplyScalar(17.5);
    throwVel.y += 3.6;

    this.liveGrenades.push({
      mesh: gMesh,
      vel: throwVel,
      fuse: 2.15,
      bounced: false,
    });

    audio.play2D(this.assets, 'pistol_slide_back', 0.45, 1.15, 1.25);
    return true;
  }

  public releaseTrigger(): void {
    this.triggerHeld = false;
    this.isADS = false;
  }

  public update(
    dt: number,
    elapsed: number,
    camera: THREE.PerspectiveCamera,
    controller: FPSController,
    world: CampWorld,
    audio: SpatialAudio,
    controlsEnabled: boolean,
    onBulletFire: BulletHitCallback,
    onGrenadeExplode: GrenadeExplosionCallback
  ): { fired: boolean; hitSurface: string } {
    let fired = false;
    let hitSurface = 'none';

    if (!controlsEnabled) {
      this.triggerHeld = false;
      this.isADS = false;
    }

    // 1. Update live thrown grenades in world space
    this.updateGrenades(dt, world, audio, onGrenadeExplode);

    // 2. Weapon switch holster/draw choreography
    if (this.pendingSwitch) {
      this.switchDip += dt * 5.2;
      if (this.switchDip >= 1.0) {
        this.currentId = this.pendingSwitch;
        this.pendingSwitch = null;
        for (const [id, mesh] of Object.entries(this.weaponMeshes)) {
          mesh.visible = id === this.currentId;
        }
        audio.play2D(this.assets, 'pistol_slide_forward', 0.45, 0.92, 1.05);
      }
    } else if (this.switchDip > 0) {
      this.switchDip = Math.max(0, this.switchDip - dt * 5.2);
    }

    if (this.throwAnimTimer > 0) {
      this.throwAnimTimer = Math.max(0, this.throwAnimTimer - dt);
    }

    const w = this.current;
    const activeMesh = this.weaponMeshes[this.currentId];
    const parts = activeMesh.userData.parts ?? {};

    // 3. Reload multi-stage mechanical choreography
    if (this.isReloading) {
      this.reloadTimer += dt;
      const progress = this.reloadTimer / w.reloadDuration;

      if (progress >= 0.52 && this.reloadStage === 0) {
        this.reloadStage = 1;
        audio.play2D(this.assets, 'pistol_mag_in', 0.72, 0.94, 1.03);
      } else if (progress >= 0.82 && this.reloadStage === 1) {
        this.reloadStage = 2;
        audio.play2D(
          this.assets,
          w.id === 'pistol' ? 'pistol_slide_forward' : 'rifle_bolt_forward',
          0.72,
          0.96,
          1.04
        );
      }

      // Animate actual detachable magazine mesh during reload!
      if (parts.magazine && parts.magRestPos) {
        const magDip =
          progress < 0.28
            ? (progress / 0.28)
            : progress < 0.55
              ? 1 - (progress - 0.28) / 0.27
              : 0;
        parts.magazine.position.copy(parts.magRestPos);
        parts.magazine.position.y -= magDip * (w.id === 'pistol' ? 0.09 : 12.0);
      }

      if (this.reloadTimer >= w.reloadDuration) {
        const needed = w.magSize - w.mag;
        const load = Math.min(needed, w.reserve);
        w.mag += load;
        w.reserve -= load;
        this.isReloading = false;
        if (parts.magazine && parts.magRestPos) {
          parts.magazine.position.copy(parts.magRestPos);
        }
      }
    }

    // 4. ADS interpolation
    const wantADS = this.isADS && !this.isReloading && !this.pendingSwitch && !controller.isSprinting && this.throwAnimTimer <= 0;
    this.adsFactor += ((wantADS ? 1 : 0) - this.adsFactor) * Math.min(1, dt * 16);

    // 5. Firing logic
    this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    const canFire =
      controlsEnabled &&
      !this.isReloading &&
      !this.pendingSwitch &&
      this.switchDip < 0.15 &&
      this.throwAnimTimer <= 0 &&
      this.fireCooldown <= 0;

    if (canFire && this.triggerHeld && (!this.semiLocked || w.automatic)) {
      if (w.mag > 0) {
        w.mag--;
        this.fireCooldown = 60 / w.rpm;
        if (!w.automatic) this.semiLocked = true;
        fired = true;

        // Kickback & camera recoil
        const adsMult = 1 - this.adsFactor * 0.36;
        this.kickZ = Math.min(0.065, this.kickZ + (w.id === 'machinegun' ? 0.036 : 0.028) * adsMult);
        this.kickPitch = Math.min(0.14, this.kickPitch + (w.id === 'pistol' ? 0.065 : 0.042) * adsMult);
        this.slideKick = 1.0;

        controller.addRecoil(
          w.recoilPitch * adsMult * (0.85 + Math.random() * 0.3),
          (Math.random() - 0.5) * 2 * w.recoilYaw * adsMult
        );

        // Viewmodel muzzle flash
        this.vmFlashTimer = 0.048;
        this.vmFlashSprite.material.rotation = Math.random() * Math.PI * 2;
        this.vmFlashSprite.material.opacity = 0.96;
        this.vmFlashLight.intensity = 5.5;

        // World muzzle flash light + ejected brass casing + audio
        const camPos = new THREE.Vector3();
        const camFwd = new THREE.Vector3();
        const camRight = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
        camera.getWorldPosition(camPos);
        camera.getWorldDirection(camFwd);

        const muzzleWorld = camPos.clone().addScaledVector(camFwd, 0.72).addScaledVector(camRight, 0.16 * (1 - this.adsFactor));
        muzzleWorld.y -= 0.1;

        this.vfx.spawnPlayerMuzzleLight(muzzleWorld);
        this.vfx.spawnBrassCasing(
          camPos.clone().addScaledVector(camFwd, 0.38).addScaledVector(camRight, 0.2),
          camRight
        );
        audio.playWeaponFire(this.assets, w.id, null);

        // Ballistic spread & hitscan
        const spreadAngle =
          (w.hipSpread * (1 - this.adsFactor) + w.adsSpread * this.adsFactor) *
          (1 + controller.moveSpeedRatio * 0.65);

        const shotDir = camFwd.clone();
        shotDir.x += (Math.random() - 0.5) * spreadAngle;
        shotDir.y += (Math.random() - 0.5) * spreadAngle;
        shotDir.z += (Math.random() - 0.5) * spreadAngle;
        shotDir.normalize();

        const res = onBulletFire(camPos, shotDir, w.damage, w.headshotMult, w.id);
        hitSurface = res.surface;
        this.vfx.spawnTracer(muzzleWorld, res.hitPoint);

        if (res.surface !== 'none') {
          this.vfx.spawnBulletImpact(res.hitPoint, res.hitNormal, res.surface);
          audio.playImpact(res.surface, res.hitPoint, true);
        }

        // Auto-reload convenience when clicking empty on next shot or hitting 0 with reserve
      } else {
        this.semiLocked = true;
        this.fireCooldown = 0.24;
        audio.play2D(this.assets, 'empty_click', 0.7, 0.98, 1.04);
        if (w.reserve > 0) {
          this.startReload(audio);
        }
      }
    }

    // 6. Animate mechanical weapon slide / bolt
    this.slideKick = Math.max(0, this.slideKick - dt * 18);
    if (w.id === 'pistol' && parts.slide) {
      const lockBack = w.mag === 0 ? 0.032 : 0;
      parts.slide.position.x = parts.slideRestX - Math.max(lockBack, this.slideKick * 0.036);
    }

    // Decay flash & springs
    if (this.vmFlashTimer > 0) {
      this.vmFlashTimer -= dt;
      if (this.vmFlashTimer <= 0) {
        this.vmFlashSprite.material.opacity = 0;
        this.vmFlashLight.intensity = 0;
      }
    }

    this.kickZ += (0 - this.kickZ) * Math.min(1, dt * 18);
    this.kickPitch += (0 - this.kickPitch) * Math.min(1, dt * 16);
    this.swayX += (0 - this.swayX) * Math.min(1, dt * 10);
    this.swayY += (0 - this.swayY) * Math.min(1, dt * 10);

    // 7. Position vmAnchor (Hip <-> ADS + breathing + walk bob + sprint low-ready + reload tilt)
    this.bobTimer += dt * (controller.isGrounded && controller.moveSpeedRatio > 0.15 ? (controller.isSprinting ? 11.5 : 8.2) : 1.6);

    const targetPos = new THREE.Vector3().lerpVectors(w.hipPos, w.adsPos, this.adsFactor);
    const bobScale = (1 - this.adsFactor * 0.78) * Math.min(1.2, controller.moveSpeedRatio);
    const walkX = Math.cos(this.bobTimer) * 0.008 * bobScale;
    const walkY = Math.abs(Math.sin(this.bobTimer)) * -0.009 * bobScale + Math.sin(elapsed * 1.9) * 0.0022 * (1 - this.adsFactor);

    const sprintAmt = controller.isSprinting && !this.isReloading ? 1 : 0;
    const reloadP = this.isReloading ? Math.sin((this.reloadTimer / w.reloadDuration) * Math.PI) : 0;
    const throwP = this.throwAnimTimer > 0 ? Math.sin((this.throwAnimTimer / 0.46) * Math.PI) : 0;

    this.vmAnchor.position.set(
      targetPos.x + this.swayX + walkX - sprintAmt * 0.05,
      targetPos.y + this.swayY + walkY - this.switchDip * 0.28 - reloadP * 0.055 - throwP * 0.14,
      targetPos.z + this.kickZ
    );

    this.vmAnchor.rotation.set(
      this.kickPitch - sprintAmt * 0.22 + reloadP * 0.24 - throwP * 0.35,
      sprintAmt * 0.42 + reloadP * 0.22,
      -this.swayX * 1.8 + reloadP * 0.32
    );

    // Sync muzzle flash position to current weapon muzzle
    this.vmFlashSprite.position.copy(w.muzzleLocal);
    this.vmFlashLight.position.copy(w.muzzleLocal);

    // 8. Position articulated right & left gloved hands onto current weapon grips!
    this.rightArmGroup.position.copy(w.rightHandGrip);
    this.leftArmGroup.position.copy(w.leftHandGrip);
    if (this.isReloading) {
      // Left support hand smoothly moves down to magwell & up to charging handle during reload
      const progress = this.reloadTimer / w.reloadDuration;
      if (progress < 0.65) {
        const reach = Math.sin((progress / 0.65) * Math.PI);
        this.leftArmGroup.position.y -= reach * 0.13;
        this.leftArmGroup.position.z += reach * 0.14;
      } else {
        const rack = Math.sin(((progress - 0.65) / 0.35) * Math.PI);
        this.leftArmGroup.position.y += rack * 0.045;
        this.leftArmGroup.position.z += rack * 0.18;
      }
    }

    // Dynamic crosshair spread in pixels
    const basePx = w.id === 'pistol' ? 6 : w.id === 'rifle' ? 9 : 13;
    this.currentSpreadPx =
      (basePx + controller.moveSpeedRatio * 8 + this.kickZ * 260) * (1 - this.adsFactor * 0.72);

    return { fired, hitSurface };
  }

  private updateGrenades(
    dt: number,
    world: CampWorld,
    audio: SpatialAudio,
    onExplode: GrenadeExplosionCallback
  ): void {
    for (let i = this.liveGrenades.length - 1; i >= 0; i--) {
      const g = this.liveGrenades[i];
      g.fuse -= dt;
      g.vel.y -= 17.5 * dt;

      g.mesh.position.addScaledVector(g.vel, dt);
      g.mesh.rotation.x += dt * 8.5;
      g.mesh.rotation.z += dt * 6.2;

      const floorY =
        Math.abs(g.mesh.position.x) < 24.5 && Math.abs(g.mesh.position.z) < 24.5
          ? world.getFloorHeight(g.mesh.position.x, g.mesh.position.z, g.mesh.position.y)
          : 0;

      if (g.mesh.position.y <= floorY + 0.08) {
        g.mesh.position.y = floorY + 0.08;
        if (Math.abs(g.vel.y) > 1.8) {
          audio.play3D(this.assets, 'empty_click', g.mesh.position, 0.55, 4, 0.72, 0.85);
        }
        g.vel.y = Math.abs(g.vel.y) * 0.36;
        g.vel.x *= 0.68;
        g.vel.z *= 0.68;
      }

      if (g.fuse <= 0) {
        const blastPos = g.mesh.position.clone();
        this.worldScene.remove(g.mesh);
        this.liveGrenades.splice(i, 1);

        this.vfx.spawnExplosion(blastPos);
        audio.playExplosion(blastPos);
        onExplode(blastPos, 8.8, 420);
      }
    }
  }
}
