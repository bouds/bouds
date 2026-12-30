import * as THREE from 'three';
import './style.css';
import { AssetManager } from './assets/AssetManager';
import { GameRenderer } from './engine/Renderer';
import { CampWorld, type SupplyStationDef } from './world/CampWorld';
import { SpatialAudio } from './audio/SpatialAudio';
import { CombatVFX } from './vfx/CombatVFX';
import { FPSController } from './player/FPSController';
import { WeaponSystem } from './player/WeaponSystem';
import { ZombieManager } from './entities/ZombieManager';
import { WaveDirector } from './systems/WaveDirector';
import { CampPopulation } from './entities/CampPopulation';
import { HUDController } from './ui/HUDController';
import { i18n } from './i18n/translations';

class OutpostDawnGame {
  private canvas: HTMLCanvasElement;
  private renderer: GameRenderer;
  private assets = new AssetManager();
  private audio = new SpatialAudio();
  private hud: HUDController;

  private world!: CampWorld;
  private vfx!: CombatVFX;
  private controller!: FPSController;
  private weapons!: WeaponSystem;
  private zombies!: ZombieManager;
  private director!: WaveDirector;
  private population!: CampPopulation;

  private raycaster = new THREE.Raycaster();
  private clock = new THREE.Clock();
  private elapsed = 0;
  private isPlaying = false;
  private isInitialized = false;
  private nearestStation: SupplyStationDef | null = null;
  private survivorChatterTimer = 22;

  constructor() {
    this.canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
    this.renderer = new GameRenderer(this.canvas);
    this.hud = new HUDController(this.audio, this.assets);

    this.boot();
  }

  private async boot(): Promise<void> {
    await this.assets.loadAll(this.renderer.renderer, this.audio.ctx, (frac, label) => {
      this.hud.setLoadingProgress(frac * 0.92, label);
    });

    this.hud.setLoadingProgress(0.96, i18n.t('loading.buildingWorld'));

    this.world = new CampWorld(
      this.renderer.scene,
      this.renderer.viewmodelScene,
      this.assets
    );
    this.world.build();

    this.vfx = new CombatVFX(this.renderer.scene);
    this.controller = new FPSController(this.renderer.camera, this.canvas);
    this.weapons = new WeaponSystem(
      this.renderer.viewmodelCamera,
      this.renderer.scene,
      this.assets,
      this.vfx
    );

    this.zombies = new ZombieManager(
      this.renderer.scene,
      this.assets,
      this.world,
      this.audio,
      this.vfx
    );

    this.director = new WaveDirector(this.zombies);
    this.population = new CampPopulation(
      this.renderer.scene,
      this.assets,
      this.world,
      this.zombies,
      this.audio,
      this.vfx
    );
    this.population.spawnAll();
    this.zombies.ensureAmbientZombies();

    this.wireCallbacksAndHotkeys();

    this.hud.setLoadingProgress(1.0, i18n.t('loading.ready'));
    this.isInitialized = true;
    this.hud.finishLoadingAndShowMenu();

    // Expose diagnostic inspection hook for automated verification
    (window as unknown as Record<string, unknown>).__OUTPOST_GAME = this;

    this.clock.start();
    requestAnimationFrame(this.animate);
  }

  private wireCallbacksAndHotkeys(): void {
    this.director.onWaveStart = (wave) => {
      this.hud.showBanner(
        i18n.t('banner.waveStartTitle', { n: wave }),
        i18n.t('banner.waveStartSub')
      );
    };

    this.director.onWaveClear = (wave, reward) => {
      this.hud.showBanner(
        i18n.t('banner.waveClearTitle', { n: wave, reward }),
        i18n.t('banner.waveClearSub'),
        5.5
      );
      this.hud.pushRadioMessage('radio.prepRoutine');
    };

    this.director.onPrepSkipped = () => {
      this.hud.showBanner(
        i18n.t('banner.prepSkippedTitle'),
        i18n.t('banner.prepSkippedSub'),
        3.2
      );
    };

    this.director.onDefendersRally = () => {
      this.hud.pushRadioMessage('radio.defendersReady');
    };

    this.director.onGameOver = (wave) => {
      this.isPlaying = false;
      this.weapons.releaseTrigger();
      this.controller.exitPointerLock();
      this.hud.showGameOver(
        wave,
        this.director.wavesCleared,
        this.zombies.totalKills,
        this.zombies.totalHeadshots
      );
    };

    this.hud.onDeployClick = async () => {
      await this.audio.resume();
      this.audio.startCampAmbience(this.assets, this.world.firePos);

      if (this.director.phase === 'gameover' || (this.director.wave === 1 && this.director.remainingToSpawn === 0 && this.zombies.activeHostileCount === 0 && this.director.wavesCleared === 0)) {
        this.director.startNewGame();
        this.hud.pushRadioMessage('radio.deploy');
      }

      this.isPlaying = true;
      this.hud.showInGameHUD();
      this.controller.requestPointerLock();
    };

    this.hud.onRestartClick = () => {
      this.controller.reset();
      this.weapons.reset();
      this.director.startNewGame();
      this.isPlaying = true;
      this.hud.showInGameHUD();
      this.controller.requestPointerLock();
    };

    this.hud.onSkipPrepClick = () => {
      this.director.skipPreparation();
      if (this.isPlaying && !this.hud.isShopOpen) {
        this.controller.requestPointerLock();
      }
    };

    this.hud.onCloseShop = () => {
      if (this.isPlaying) {
        this.controller.requestPointerLock();
      }
    };

    // Re-lock pointer when clicking viewport during active gameplay
    this.canvas.addEventListener('click', () => {
      if (this.isPlaying && !this.hud.isShopOpen && !this.controller.isPointerLocked) {
        this.controller.requestPointerLock();
      }
    });

    document.addEventListener('pointerlockchange', () => {
      if (!this.controller.isPointerLocked && this.isPlaying && !this.hud.isShopOpen && this.director.phase !== 'gameover') {
        this.weapons.releaseTrigger();
        this.hud.showPauseMenu();
        this.isPlaying = false;
      }
    });

    window.addEventListener('keydown', (e) => {
      if (!this.isInitialized || this.director.phase === 'gameover') return;

      if (e.code === 'Digit1') {
        if (this.isPlaying && !this.hud.isShopOpen) this.weapons.switchWeapon('pistol');
      } else if (e.code === 'Digit2') {
        if (this.isPlaying && !this.hud.isShopOpen) this.weapons.switchWeapon('rifle');
      } else if (e.code === 'Digit3') {
        if (this.isPlaying && !this.hud.isShopOpen) this.weapons.switchWeapon('machinegun');
      } else if (e.code === 'KeyR') {
        if (this.isPlaying && !this.hud.isShopOpen) this.weapons.startReload(this.audio);
      } else if (e.code === 'KeyG') {
        if (this.isPlaying && !this.hud.isShopOpen) {
          this.weapons.throwGrenade(this.renderer.camera, this.audio);
        }
      } else if (e.code === 'KeyF') {
        if (this.isPlaying && !this.hud.isShopOpen && this.director.phase === 'prep') {
          this.director.skipPreparation();
        }
      } else if (e.code === 'KeyE') {
        if (!this.isPlaying) return;
        if (this.hud.isShopOpen) {
          this.hud.closeSupplyShop();
          this.controller.requestPointerLock();
        } else if (this.nearestStation) {
          this.weapons.releaseTrigger();
          this.controller.exitPointerLock();
          this.hud.openSupplyShop(this.nearestStation, this.director, this.weapons);
        }
      } else if (e.code === 'Escape') {
        if (this.hud.isShopOpen) {
          this.hud.closeSupplyShop();
          this.controller.requestPointerLock();
        }
      }
    });
  }

  private handlePlayerBullet = (
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    damage: number,
    headshotMult: number
  ): {
    hitPoint: THREE.Vector3;
    hitNormal: THREE.Vector3;
    surface: 'flesh' | 'headshot' | 'concrete' | 'metal' | 'wood' | 'dirt' | 'none';
  } => {
    // 1. World static geometry max distance
    this.raycaster.set(origin, dir);
    this.raycaster.far = 140;
    const worldHits = this.raycaster.intersectObjects(this.world.shootableMeshes, false);

    let worldDist = 135;
    let worldPoint = origin.clone().addScaledVector(dir, 135);
    let worldNormal = new THREE.Vector3(0, 1, 0);
    let worldSurface: 'concrete' | 'metal' | 'wood' | 'dirt' | 'none' = 'none';

    if (worldHits.length > 0) {
      const wh = worldHits[0];
      worldDist = wh.distance;
      worldPoint = wh.point.clone();
      if (wh.face) {
        worldNormal = wh.face.normal.clone().transformDirection(wh.object.matrixWorld).normalize();
      }
      const st = wh.object.userData.surfaceType;
      worldSurface =
        st === 'metal' || st === 'wood' || st === 'concrete' || st === 'dirt'
          ? st
          : 'concrete';
    }

    // 2. Check animated zombies closer than worldDist
    const zHit = this.zombies.raycastShot(
      origin,
      dir,
      worldDist,
      damage,
      headshotMult,
      (bounty, isHead) => {
        this.director.addMoney(bounty + (isHead ? 6 : 0));
      }
    );

    if (zHit.hit) {
      this.hud.showHitmarker(zHit.isHeadshot);
      return {
        hitPoint: zHit.point,
        hitNormal: zHit.normal,
        surface: zHit.isHeadshot ? 'headshot' : 'flesh',
      };
    }

    return {
      hitPoint: worldPoint,
      hitNormal: worldNormal,
      surface: worldSurface,
    };
  };

  private handleGrenadeDetonation = (
    center: THREE.Vector3,
    radius: number,
    maxDamage: number
  ): void => {
    this.zombies.applyExplosionDamage(center, radius, maxDamage, (bounty) => {
      this.director.addMoney(bounty);
    });

    const distToPlayer = this.controller.position.distanceTo(center);
    if (distToPlayer < 26) {
      const factor = 1 - distToPlayer / 26;
      this.controller.addCameraShake(0.55 * factor);
      this.renderer.addShock(0.75 * factor);
      if (factor > 0.45) {
        this.hud.triggerScreenFlash();
      }
    }
  };

  private animate = (): void => {
    requestAnimationFrame(this.animate);
    const dt = Math.min(0.05, this.clock.getDelta());
    this.elapsed += dt;

    if (!this.isInitialized) return;

    if (!this.isPlaying && this.director.wavesCleared === 0 && this.director.remainingToSpawn === 0) {
      // Pre-deployment cinematic dusk camera orbit showcasing the living camp & fortifications!
      const orbitAngle = this.elapsed * 0.11;
      const camR = 13.5;
      this.renderer.camera.position.set(
        this.world.firePos.x + Math.cos(orbitAngle) * camR,
        4.6 + Math.sin(this.elapsed * 0.25) * 0.6,
        this.world.firePos.z + Math.sin(orbitAngle) * camR
      );
      this.renderer.camera.lookAt(this.world.firePos.x, 1.35, this.world.firePos.z);

      this.world.update(dt, this.elapsed, this.renderer.camera.quaternion);
      this.population.update(
        dt,
        this.elapsed,
        false,
        false,
        this.renderer.camera.position,
        () => {}
      );
      this.zombies.update(dt, () => {});
      this.renderer.viewmodelScene.visible = false;
      this.renderer.render(dt, this.elapsed, 0);
      return;
    }

    this.renderer.viewmodelScene.visible = true;
    const controlsActive = this.isPlaying && !this.hud.isShopOpen;

    if (this.isPlaying) {
      this.controller.update(
        dt,
        this.world,
        this.audio,
        this.assets,
        this.weapons.adsFactor > 0.5,
        controlsActive
      );

      this.weapons.update(
        dt,
        this.elapsed,
        this.renderer.camera,
        this.controller,
        this.world,
        this.audio,
        controlsActive,
        this.handlePlayerBullet,
        this.handleGrenadeDetonation
      );

      this.director.update(dt);

      this.zombies.update(dt, (dmg, sector) => {
        this.director.damageCamp(dmg, sector);
        this.renderer.addShock(0.18);
      });

      this.population.update(
        dt,
        this.elapsed,
        this.director.shouldDefendersHoldPosts,
        this.director.phase === 'combat',
        this.controller.position,
        (bounty) => {
          // Small shared squad assist bonus when allied defenders drop zombies
          this.director.addMoney(Math.round(bounty * 0.35));
        },
        (msgKey) => {
          this.hud.pushRadioMessage(msgKey);
        }
      );

      // Ambient survivor chatter during Preparation Phase
      if (this.director.phase === 'prep') {
        this.survivorChatterTimer -= dt;
        if (this.survivorChatterTimer <= 0) {
          this.survivorChatterTimer = 20 + Math.random() * 14;
          this.hud.pushRadioMessage(
            Math.random() > 0.5 ? 'radio.survivorChat1' : 'radio.survivorChat2'
          );
        }
      }

      this.nearestStation = this.hud.update(
        dt,
        this.director,
        this.weapons,
        this.world.supplyStations,
        this.controller.position,
        this.renderer.camera
      );
    }

    this.world.update(dt, this.elapsed, this.renderer.camera.quaternion);
    this.vfx.update(dt);
    this.audio.updateListener(
      this.renderer.camera,
      dt,
      this.director.phase === 'prep',
      this.world.firePos
    );

    this.renderer.render(dt, this.elapsed, this.weapons.adsFactor);
  };
}

window.addEventListener('DOMContentLoaded', () => {
  new OutpostDawnGame();
});
