import * as THREE from 'three';
import type { AssetManager } from '../assets/AssetManager';
import type { CampWorld, PerimeterTarget } from '../world/CampWorld';
import type { SpatialAudio } from '../audio/SpatialAudio';
import type { CombatVFX } from '../vfx/CombatVFX';

export type ZombieVariant = 'shambler' | 'runner' | 'brute';

export interface ZombieInstance {
  id: number;
  variant: ZombieVariant;
  isAmbient: boolean;
  root: THREE.Group;
  mixer: THREE.AnimationMixer;
  actions: {
    idle?: THREE.AnimationAction;
    walk?: THREE.AnimationAction;
    attack?: THREE.AnimationAction;
    death?: THREE.AnimationAction;
  };
  currentAction: THREE.AnimationAction | null;
  headMesh: THREE.Object3D | null;
  stumpMesh: THREE.Object3D | null;

  hp: number;
  maxHp: number;
  speed: number;
  attackDamage: number;
  bounty: number;

  state: 'wandering' | 'advancing' | 'attacking' | 'dead';
  target: PerimeterTarget;
  wanderCenter: THREE.Vector3;
  wanderGoal: THREE.Vector3;
  wanderWait: number;

  attackCycleTimer: number;
  attackHitDelivered: boolean;
  groanTimer: number;
  stepAccum: number;
  staggerTimer: number;
  deadTimer: number;
}

export class ZombieManager {
  public zombies: ZombieInstance[] = [];
  private nextId = 1;
  public totalKills = 0;
  public totalHeadshots = 0;

  constructor(
    private scene: THREE.Scene,
    private assets: AssetManager,
    private world: CampWorld,
    private audio: SpatialAudio,
    private vfx: CombatVFX
  ) {}

  public reset(): void {
    for (const z of this.zombies) {
      this.scene.remove(z.root);
    }
    this.zombies = [];
    this.totalKills = 0;
    this.totalHeadshots = 0;
  }

  public get activeHostileCount(): number {
    let count = 0;
    for (const z of this.zombies) {
      if (z.state !== 'dead' && !z.isAmbient) count++;
    }
    return count;
  }

  /**
   * Maintains 6 distant wandering zombies in the outer mist so Blackpine Valley always feels haunted.
   */
  public ensureAmbientZombies(): void {
    let ambientAlive = 0;
    for (const z of this.zombies) {
      if (z.state !== 'dead' && z.isAmbient) ambientAlive++;
    }
    while (ambientAlive < 6) {
      const ang = Math.random() * Math.PI * 2;
      const dist = 56 + Math.random() * 18;
      const pos = new THREE.Vector3(Math.cos(ang) * dist, 0, Math.sin(ang) * dist);
      this.spawnZombie('shambler', pos, true);
      ambientAlive++;
    }
  }

  public spawnWaveZombie(wave: number): void {
    const roll = Math.random();
    let variant: ZombieVariant = 'shambler';
    if (wave >= 2 && roll > 0.72) variant = 'runner';
    if (wave >= 3 && roll < 0.18) variant = 'brute';

    // Spawn emerging from the misty tree line / urban ruins (r = 52..68m)
    const ang = Math.random() * Math.PI * 2;
    const dist = 52 + Math.random() * 16;
    const pos = new THREE.Vector3(Math.cos(ang) * dist, 0, Math.sin(ang) * dist);
    this.spawnZombie(variant, pos, false, wave);
  }

  private spawnZombie(
    variant: ZombieVariant,
    spawnPos: THREE.Vector3,
    isAmbient: boolean,
    wave = 1
  ): void {
    const inst = this.assets.instantiateZombie(variant);
    if (!inst) return;

    inst.root.position.copy(spawnPos);
    this.scene.add(inst.root);

    const mixer = new THREE.AnimationMixer(inst.root);
    const findClip = (name: string) => inst.animations.find((c) => c.name === name);

    const idleClip = findClip('idle_1_loop');
    const walkClip = findClip('walk_1_loop');
    const attackClip = findClip('attack_window') ?? findClip('attack_player_1');
    const deathClip = findClip('death_1');

    const actions: ZombieInstance['actions'] = {};
    if (idleClip) actions.idle = mixer.clipAction(idleClip);
    if (walkClip) actions.walk = mixer.clipAction(walkClip);
    if (attackClip) actions.attack = mixer.clipAction(attackClip);
    if (deathClip) {
      actions.death = mixer.clipAction(deathClip);
      actions.death.setLoop(THREE.LoopOnce, 1);
      actions.death.clampWhenFinished = true;
    }

    const hpScale = 1 + (wave - 1) * 0.14;
    const maxHp =
      variant === 'brute'
        ? Math.round(235 * hpScale)
        : variant === 'runner'
          ? Math.round(78 * hpScale)
          : Math.round(108 * hpScale);

    const speed =
      isAmbient
        ? 0.72
        : variant === 'runner'
          ? 2.65 + Math.random() * 0.35
          : variant === 'brute'
            ? 1.25 + Math.random() * 0.15
            : 1.55 + Math.random() * 0.35;

    const attackDamage = variant === 'brute' ? 38 : variant === 'runner' ? 18 : 24;
    const bounty = variant === 'brute' ? 28 : variant === 'runner' ? 18 : 14;

    // Pick nearest perimeter barricade target with slight lateral spread so hordes don't stack on 1 point
    let bestTarget = this.world.perimeterTargets[0];
    let bestDist = Infinity;
    for (const pt of this.world.perimeterTargets) {
      const d = spawnPos.distanceToSquared(pt.position) + (Math.random() - 0.5) * 35;
      if (d < bestDist) {
        bestDist = d;
        bestTarget = pt;
      }
    }

    const targetWithJitter: PerimeterTarget = {
      sector: bestTarget.sector,
      inwardNormal: bestTarget.inwardNormal,
      position: bestTarget.position
        .clone()
        .add(
          new THREE.Vector3(
            bestTarget.inwardNormal.z * (Math.random() - 0.5) * 3.4,
            0,
            bestTarget.inwardNormal.x * (Math.random() - 0.5) * 3.4
          )
        ),
    };

    const zombie: ZombieInstance = {
      id: this.nextId++,
      variant,
      isAmbient,
      root: inst.root,
      mixer,
      actions,
      currentAction: null,
      headMesh: inst.headMesh,
      stumpMesh: inst.stumpMesh,
      hp: maxHp,
      maxHp,
      speed,
      attackDamage,
      bounty,
      state: isAmbient ? 'wandering' : 'advancing',
      target: targetWithJitter,
      wanderCenter: spawnPos.clone(),
      wanderGoal: spawnPos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 8, 0, (Math.random() - 0.5) * 8)),
      wanderWait: Math.random() * 3,
      attackCycleTimer: 0,
      attackHitDelivered: false,
      groanTimer: 1.5 + Math.random() * 6,
      stepAccum: Math.random() * 1.5,
      staggerTimer: 0,
      deadTimer: 0,
    };

    // Match stride playback rate to exact movement speed to eliminate foot sliding!
    if (actions.walk) {
      actions.walk.timeScale = speed / 1.18;
    }

    this.playAction(zombie, isAmbient ? actions.idle ?? actions.walk : actions.walk);
    this.zombies.push(zombie);
  }

  private playAction(z: ZombieInstance, next?: THREE.AnimationAction, fade = 0.22): void {
    if (!next || z.currentAction === next) return;
    next.reset().play();
    if (z.currentAction) {
      z.currentAction.crossFadeTo(next, fade, false);
    }
    z.currentAction = next;
  }

  /**
   * Raycasts against all alive zombies (head sphere + torso capsule) up to maxDist.
   */
  public raycastShot(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    maxDist: number,
    damage: number,
    headshotMult: number,
    onKillReward?: (bounty: number, isHeadshot: boolean) => void
  ): {
    hit: boolean;
    isHeadshot: boolean;
    point: THREE.Vector3;
    normal: THREE.Vector3;
    dist: number;
  } {
    let closestDist = maxDist;
    let hitZombie: ZombieInstance | null = null;
    let hitIsHead = false;
    const hitPoint = new THREE.Vector3();

    const tmpVec = new THREE.Vector3();
    const headCenter = new THREE.Vector3();
    const bodyCenter = new THREE.Vector3();

    for (const z of this.zombies) {
      if (z.state === 'dead') continue;

      const scale = z.variant === 'brute' ? 1.16 : z.variant === 'runner' ? 0.97 : 1.02;

      // 1. Check Head Sphere (centered at y = 1.55 * scale, r = 0.24 * scale)
      headCenter.copy(z.root.position);
      headCenter.y += 1.54 * scale;
      // Slight forward lean offset during walk/attack
      headCenter.x += Math.sin(z.root.rotation.y) * 0.1 * scale;
      headCenter.z += Math.cos(z.root.rotation.y) * 0.1 * scale;

      const headD = this.intersectRaySphere(origin, dir, headCenter, 0.24 * scale);
      if (headD !== null && headD < closestDist) {
        closestDist = headD;
        hitZombie = z;
        hitIsHead = true;
        hitPoint.copy(origin).addScaledVector(dir, headD);
        continue;
      }

      // 2. Check Upper & Lower Torso Spheres (capsule approximation)
      for (const h of [1.14, 0.68]) {
        bodyCenter.copy(z.root.position);
        bodyCenter.y += h * scale;
        const bodyD = this.intersectRaySphere(origin, dir, bodyCenter, 0.34 * scale);
        if (bodyD !== null && bodyD < closestDist) {
          closestDist = bodyD;
          hitZombie = z;
          hitIsHead = false;
          hitPoint.copy(origin).addScaledVector(dir, bodyD);
        }
      }
    }

    if (!hitZombie) {
      return {
        hit: false,
        isHeadshot: false,
        point: hitPoint,
        normal: tmpVec.set(0, 1, 0),
        dist: maxDist,
      };
    }

    const finalDmg = Math.round(damage * (hitIsHead ? headshotMult : 1.0));
    this.applyDamage(hitZombie, finalDmg, hitIsHead, dir, onKillReward);

    const normal = dir.clone().negate();
    return {
      hit: true,
      isHeadshot: hitIsHead,
      point: hitPoint,
      normal,
      dist: closestDist,
    };
  }

  /**
   * Applies radial blast damage & outward knockback from a Frag Grenade detonation.
   */
  public applyExplosionDamage(
    center: THREE.Vector3,
    radius: number,
    maxDamage: number,
    onKillReward?: (bounty: number, isHeadshot: boolean) => void
  ): void {
    for (const z of this.zombies) {
      if (z.state === 'dead') continue;
      const dist = z.root.position.distanceTo(center);
      if (dist <= radius) {
        const falloff = 1 - (dist / radius) * 0.72;
        const dmg = Math.round(maxDamage * falloff);
        const pushDir = z.root.position.clone().sub(center).setY(0).normalize();
        z.root.position.addScaledVector(pushDir, 1.35 * falloff);
        this.vfx.spawnBulletImpact(
          z.root.position.clone().add(new THREE.Vector3(0, 1.1, 0)),
          pushDir,
          'flesh'
        );
        this.applyDamage(z, dmg, false, pushDir, onKillReward);
      }
    }
  }

  public applyDamage(
    z: ZombieInstance,
    damage: number,
    isHeadshot: boolean,
    shotDir: THREE.Vector3,
    onKillReward?: (bounty: number, isHeadshot: boolean) => void
  ): void {
    if (z.state === 'dead') return;

    // If an ambient zombie is shot, provoke it to charge the perimeter!
    if (z.isAmbient) {
      z.isAmbient = false;
      z.state = 'advancing';
      z.speed = 2.1;
      if (z.actions.walk) z.actions.walk.timeScale = z.speed / 1.18;
      this.playAction(z, z.actions.walk);
    }

    z.hp -= damage;
    z.staggerTimer = 0.14;
    z.root.position.addScaledVector(new THREE.Vector3(shotDir.x, 0, shotDir.z).normalize(), 0.11);

    if (z.hp <= 0) {
      z.hp = 0;
      z.state = 'dead';
      z.deadTimer = 0;
      this.totalKills++;
      if (isHeadshot) {
        this.totalHeadshots++;
        // Lethal headshot decapitation mesh swap!
        if (z.headMesh && z.stumpMesh) {
          z.headMesh.visible = false;
          z.stumpMesh.visible = true;
        }
      }
      this.playAction(z, z.actions.death, 0.12);
      onKillReward?.(z.bounty, isHeadshot);
    }
  }

  private intersectRaySphere(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    center: THREE.Vector3,
    radius: number
  ): number | null {
    const ocX = origin.x - center.x;
    const ocY = origin.y - center.y;
    const ocZ = origin.z - center.z;
    const b = ocX * dir.x + ocY * dir.y + ocZ * dir.z;
    const c = ocX * ocX + ocY * ocY + ocZ * ocZ - radius * radius;
    const disc = b * b - c;
    if (disc < 0) return null;
    const t = -b - Math.sqrt(disc);
    return t >= 0 ? t : null;
  }

  public update(
    dt: number,
    onCampDamage: (amount: number, sector: 'NORTH' | 'SOUTH' | 'EAST' | 'WEST') => void
  ): void {
    const groanKeys = [
      'zombie_groan_1',
      'zombie_groan_2',
      'zombie_groan_3',
      'zombie_groan_4',
      'zombie_groan_5',
    ];
    const attackKeys = ['zombie_attack_1', 'zombie_attack_2', 'zombie_attack_3'];

    for (let i = this.zombies.length - 1; i >= 0; i--) {
      const z = this.zombies[i];
      z.mixer.update(dt);

      if (z.state === 'dead') {
        z.deadTimer += dt;
        if (z.deadTimer > 6.5) {
          z.root.position.y -= dt * 0.45;
        }
        if (z.deadTimer > 8.5) {
          this.scene.remove(z.root);
          this.zombies.splice(i, 1);
        }
        continue;
      }

      // Spatial 3D zombie groans
      z.groanTimer -= dt;
      if (z.groanTimer <= 0) {
        z.groanTimer = 4.5 + Math.random() * 8.5;
        const gk = groanKeys[Math.floor(Math.random() * groanKeys.length)];
        this.audio.play3D(
          this.assets,
          gk,
          z.root.position,
          z.isAmbient ? 0.35 : 0.65,
          6,
          z.variant === 'brute' ? 0.78 : 0.92,
          z.variant === 'runner' ? 1.14 : 1.04
        );
      }

      if (z.staggerTimer > 0) {
        z.staggerTimer -= dt;
        continue;
      }

      if (z.state === 'wandering') {
        const toGoal = z.wanderGoal.clone().sub(z.root.position).setY(0);
        const dist = toGoal.length();
        if (dist < 0.6) {
          this.playAction(z, z.actions.idle);
          z.wanderWait -= dt;
          if (z.wanderWait <= 0) {
            z.wanderWait = 2.5 + Math.random() * 4.5;
            z.wanderGoal
              .copy(z.wanderCenter)
              .add(new THREE.Vector3((Math.random() - 0.5) * 10, 0, (Math.random() - 0.5) * 10));
          }
        } else {
          this.playAction(z, z.actions.walk);
          toGoal.normalize();
          z.root.position.addScaledVector(toGoal, z.speed * dt);
          this.smoothFace(z.root, Math.atan2(toGoal.x, toGoal.z), dt * 4);
        }
        continue;
      }

      if (z.state === 'advancing') {
        const toTarget = z.target.position.clone().sub(z.root.position).setY(0);
        const dist = toTarget.length();

        if (dist <= 0.78) {
          z.state = 'attacking';
          z.attackCycleTimer = 0;
          z.attackHitDelivered = false;
          this.playAction(z, z.actions.attack, 0.2);
        } else {
          this.playAction(z, z.actions.walk, 0.2);
          toTarget.normalize();

          // Gentle crowd separation so hordes fan out along the perimeter barricades realistically
          for (let j = 0; j < this.zombies.length; j++) {
            if (i === j) continue;
            const other = this.zombies[j];
            if (other.state === 'dead') continue;
            const dx = z.root.position.x - other.root.position.x;
            const dz = z.root.position.z - other.root.position.z;
            const dSq = dx * dx + dz * dz;
            if (dSq > 0.0001 && dSq < 0.72) {
              const inv = 0.45 / Math.sqrt(dSq);
              toTarget.x += dx * inv;
              toTarget.z += dz * inv;
            }
          }
          toTarget.normalize();

          z.root.position.addScaledVector(toTarget, z.speed * dt);
          this.smoothFace(z.root, Math.atan2(toTarget.x, toTarget.z), dt * 7.5);

          z.stepAccum += z.speed * dt;
          if (z.stepAccum >= 1.75) {
            z.stepAccum = 0;
            this.audio.play3D(this.assets, 'footstep_zombie', z.root.position, 0.28, 4, 0.9, 1.08);
          }
        }
        continue;
      }

      if (z.state === 'attacking') {
        // Face inward toward the fortified wall
        const inward = z.target.inwardNormal;
        this.smoothFace(z.root, Math.atan2(inward.x, inward.z), dt * 8);

        z.attackCycleTimer += dt;
        const cycleDuration = 1.45;
        if (!z.attackHitDelivered && z.attackCycleTimer >= 0.65) {
          z.attackHitDelivered = true;
          onCampDamage(z.attackDamage, z.target.sector);

          const ak = attackKeys[Math.floor(Math.random() * attackKeys.length)];
          this.audio.play3D(this.assets, ak, z.root.position, 0.72, 7, 0.92, 1.08);
          this.audio.play3D(this.assets, 'wood_break', z.root.position, 0.55, 8, 0.85, 1.12);

          const impactPos = z.root.position
            .clone()
            .addScaledVector(inward, 0.55)
            .add(new THREE.Vector3(0, 1.15, 0));
          this.vfx.spawnBulletImpact(impactPos, inward.clone().negate(), 'wood');
        }

        if (z.attackCycleTimer >= cycleDuration) {
          z.attackCycleTimer = 0;
          z.attackHitDelivered = false;
        }
      }
    }
  }

  private smoothFace(obj: THREE.Object3D, targetYaw: number, lerpAmt: number): void {
    let diff = targetYaw - obj.rotation.y;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    obj.rotation.y += diff * Math.min(1, lerpAmt);
  }
}
