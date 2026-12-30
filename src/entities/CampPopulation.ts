import * as THREE from 'three';
import type { AssetManager } from '../assets/AssetManager';
import type { CampWorld, CampBed, CampSeat, DefenderPost } from '../world/CampWorld';
import type { ZombieManager, ZombieInstance } from './ZombieManager';
import type { SpatialAudio } from '../audio/SpatialAudio';
import type { CombatVFX } from '../vfx/CombatVFX';

interface AlliedDefender {
  id: string;
  post: DefenderPost;
  root: THREE.Group;
  mixer: THREE.AnimationMixer;
  idleAction?: THREE.AnimationAction;
  walkAction?: THREE.AnimationAction;
  runAction?: THREE.AnimationAction;
  currentAction: THREE.AnimationAction | null;

  // Bone references for realistic rifle/pistol grip & aiming pitch
  spineBone: THREE.Object3D | null;
  rightArmBone: THREE.Object3D | null;
  rightForeArmBone: THREE.Object3D | null;
  rightHandBone: THREE.Object3D | null;
  leftArmBone: THREE.Object3D | null;
  leftForeArmBone: THREE.Object3D | null;
  weaponMesh: THREE.Group;

  mode: 'on_post' | 'descending' | 'camp_break' | 'ascending';
  navQueue: THREE.Vector3[];
  breakWaitTimer: number;
  staysOnWatch: boolean;

  fireCooldown: number;
  burstRemaining: number;
  reloadTimer: number;
  aimYaw: number;
  aimPitch: number;
  recoilKick: number;
}

interface SurvivorBones {
  hips?: THREE.Object3D;
  spine?: THREE.Object3D;
  spine1?: THREE.Object3D;
  neck?: THREE.Object3D;
  head?: THREE.Object3D;
  leftArm?: THREE.Object3D;
  leftForeArm?: THREE.Object3D;
  rightArm?: THREE.Object3D;
  rightForeArm?: THREE.Object3D;
  leftUpLeg?: THREE.Object3D;
  leftLeg?: THREE.Object3D;
  rightUpLeg?: THREE.Object3D;
  rightLeg?: THREE.Object3D;
}

interface CivilianSurvivor {
  id: string;
  kind: 'survivor_male' | 'survivor_female';
  isQuartermaster: boolean;
  root: THREE.Group;
  bones: SurvivorBones;
  bindQuats: Map<THREE.Object3D, THREE.Quaternion>;
  bindHipsPos: THREE.Vector3;

  activity: 'walking' | 'sitting' | 'sleeping' | 'standing_chat' | 'quartermaster' | 'sheltering';
  targetPos: THREE.Vector3;
  activityTimer: number;
  phaseOffset: number;
  walkCycle: number;
  assignedSeat: CampSeat | null;
  assignedBed: CampBed | null;
}

export class CampPopulation {
  public defenders: AlliedDefender[] = [];
  public survivors: CivilianSurvivor[] = [];
  private calloutCooldown = 10;

  constructor(
    private scene: THREE.Scene,
    private assets: AssetManager,
    private world: CampWorld,
    private zombies: ZombieManager,
    private audio: SpatialAudio,
    private vfx: CombatVFX
  ) {}

  public spawnAll(): void {
    this.spawnAlliedDefenders();
    this.spawnCivilianSurvivors();
  }

  private findBone(root: THREE.Object3D, exactBaseName: string): THREE.Object3D | null {
    let found: THREE.Object3D | null = null;
    const targetLower = exactBaseName.toLowerCase();
    root.traverse((o) => {
      if (found) return;
      // Strip 'mixamorig:' or 'mixamorig' prefix
      const clean = o.name.replace(/^mixamorig:?/i, '').toLowerCase();
      if (clean === targetLower) {
        found = o;
      }
    });
    return found;
  }

  private spawnAlliedDefenders(): void {
    const uniformTints = [
      0xd8dfd0, // Olive Tactical
      0xc9d2dc, // Urban Slate
      0xdfd5c3, // Coyote Tan
      0xbec4be, // Charcoal Guard
      0xd4dcc8, // Woodland Ranger
      0xcfd4d8, // Recon Grey
      0xdcd4c6, // Sandstorm
      0xc7d1c4, // Pine Camo
    ];

    this.world.defenderPosts.forEach((post, idx) => {
      const bundle = this.assets.instantiateCharacter('soldier', uniformTints[idx % uniformTints.length]);
      if (!bundle) return;

      bundle.root.position.copy(post.standPos);
      bundle.root.rotation.y = post.outwardYaw;
      this.scene.add(bundle.root);

      const mixer = new THREE.AnimationMixer(bundle.root);
      const idleClip = bundle.animations.find((a) => a.name === 'Idle');
      const walkClip = bundle.animations.find((a) => a.name === 'Walk');
      const runClip = bundle.animations.find((a) => a.name === 'Run');

      const idleAction = idleClip ? mixer.clipAction(idleClip) : undefined;
      const walkAction = walkClip ? mixer.clipAction(walkClip) : undefined;
      const runAction = runClip ? mixer.clipAction(runClip) : undefined;

      idleAction?.play();

      const spineBone = this.findBone(bundle.root, 'Spine1');
      const rightArmBone = this.findBone(bundle.root, 'RightArm');
      const rightForeArmBone = this.findBone(bundle.root, 'RightForeArm');
      const rightHandBone = this.findBone(bundle.root, 'RightHand');
      const leftArmBone = this.findBone(bundle.root, 'LeftArm');
      const leftForeArmBone = this.findBone(bundle.root, 'LeftForeArm');

      // Attach calibrated 3D PBR weapon directly to defender's right hand (scaled into cm bone space!)
      const weaponMesh = this.assets.instantiateWeapon(post.weaponType);
      if (rightHandBone) {
        // Soldier.glb skeleton is scaled 0.01 at Character root, so hand local space is in centimeters (100x)
        weaponMesh.scale.setScalar(95);
        if (post.weaponType === 'pistol') {
          weaponMesh.position.set(-2, 10, 3);
          weaponMesh.rotation.set(Math.PI / 2, Math.PI, 0);
        } else {
          weaponMesh.position.set(-3, 14, 4);
          weaponMesh.rotation.set(Math.PI / 2, Math.PI, 0);
        }
        rightHandBone.add(weaponMesh);
      } else {
        weaponMesh.position.set(0.22, 1.28, 0.35);
        weaponMesh.rotation.y = Math.PI;
        bundle.root.add(weaponMesh);
      }

      this.defenders.push({
        id: post.id,
        post,
        root: bundle.root,
        mixer,
        idleAction,
        walkAction,
        runAction,
        currentAction: idleAction ?? null,
        spineBone,
        rightArmBone,
        rightForeArmBone,
        rightHandBone,
        leftArmBone,
        leftForeArmBone,
        weaponMesh,
        mode: 'on_post',
        navQueue: [],
        breakWaitTimer: 0,
        // Half of defenders stay on watchtower/perimeter overwatch during prep, half come down to resupply & stretch!
        staysOnWatch: idx % 2 === 0,
        fireCooldown: Math.random() * 0.5,
        burstRemaining: 0,
        reloadTimer: 0,
        aimYaw: post.outwardYaw,
        aimPitch: -0.1,
        recoilKick: 0,
      });
    });
  }

  private spawnCivilianSurvivors(): void {
    // 1. Dedicated Quartermaster behind the North Armory counter
    this.createSurvivor(
      'quartermaster',
      'survivor_male',
      new THREE.Vector3(-8.5, 0, -13.35),
      0, // Facing +Z toward approaching customer
      true,
      0xd8d2c5
    );

    // 2. Five Living Camp Civilian Survivors (varied male & female rigs & clothing tints)
    const specs: Array<{
      id: string;
      kind: 'survivor_male' | 'survivor_female';
      pos: THREE.Vector3;
      tint: number;
      initialActivity: CivilianSurvivor['activity'];
    }> = [
      {
        id: 'surv-1',
        kind: 'survivor_female',
        pos: new THREE.Vector3(0.2, 0, 1.4),
        tint: 0xe6dfd5,
        initialActivity: 'sitting',
      },
      {
        id: 'surv-2',
        kind: 'survivor_male',
        pos: new THREE.Vector3(3.8, 0, -0.4),
        tint: 0xc2cfc8,
        initialActivity: 'sitting',
      },
      {
        id: 'surv-3',
        kind: 'survivor_female',
        pos: new THREE.Vector3(-10.5, 0, 3.2),
        tint: 0xcfd6e6,
        initialActivity: 'sleeping',
      },
      {
        id: 'surv-4',
        kind: 'survivor_male',
        pos: new THREE.Vector3(4.5, 0, -4.2),
        tint: 0xd9c9b8,
        initialActivity: 'walking',
      },
      {
        id: 'surv-5',
        kind: 'survivor_female',
        pos: new THREE.Vector3(6.0, 0, 8.2),
        tint: 0xd6dfd0,
        initialActivity: 'standing_chat',
      },
    ];

    specs.forEach((s, idx) => {
      const surv = this.createSurvivor(s.id, s.kind, s.pos, idx * 1.1, false, s.tint);
      if (surv) {
        this.assignNewSurvivorActivity(surv, s.initialActivity);
      }
    });
  }

  private createSurvivor(
    id: string,
    kind: 'survivor_male' | 'survivor_female',
    pos: THREE.Vector3,
    yaw: number,
    isQuartermaster: boolean,
    tint: number
  ): CivilianSurvivor | null {
    const bundle = this.assets.instantiateCharacter(kind, tint);
    if (!bundle) return null;

    bundle.root.position.copy(pos);
    bundle.root.rotation.y = yaw;
    this.scene.add(bundle.root);

    const bones: SurvivorBones = {
      hips: this.findBone(bundle.root, 'Hips') ?? undefined,
      spine: this.findBone(bundle.root, 'Spine') ?? undefined,
      spine1: this.findBone(bundle.root, 'Spine1') ?? undefined,
      neck: this.findBone(bundle.root, 'Neck') ?? undefined,
      head: this.findBone(bundle.root, 'Head') ?? undefined,
      leftArm: this.findBone(bundle.root, 'LeftArm') ?? undefined,
      leftForeArm: this.findBone(bundle.root, 'LeftForeArm') ?? undefined,
      rightArm: this.findBone(bundle.root, 'RightArm') ?? undefined,
      rightForeArm: this.findBone(bundle.root, 'RightForeArm') ?? undefined,
      leftUpLeg: this.findBone(bundle.root, 'LeftUpLeg') ?? undefined,
      leftLeg: this.findBone(bundle.root, 'LeftLeg') ?? undefined,
      rightUpLeg: this.findBone(bundle.root, 'RightUpLeg') ?? undefined,
      rightLeg: this.findBone(bundle.root, 'RightLeg') ?? undefined,
    };

    // If female rig starts in Mixamo T-pose, lower upper arms to a natural relaxed human A-pose first!
    if (kind === 'survivor_female') {
      if (bones.leftArm) {
        bones.leftArm.quaternion.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(1.18, 0.08, -0.06)));
      }
      if (bones.rightArm) {
        bones.rightArm.quaternion.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(1.18, -0.08, 0.06)));
      }
    }

    const bindQuats = new Map<THREE.Object3D, THREE.Quaternion>();
    for (const b of Object.values(bones)) {
      if (b) bindQuats.set(b, b.quaternion.clone());
    }
    const bindHipsPos = bones.hips ? bones.hips.position.clone() : new THREE.Vector3();

    const surv: CivilianSurvivor = {
      id,
      kind,
      isQuartermaster,
      root: bundle.root,
      bones,
      bindQuats,
      bindHipsPos,
      activity: isQuartermaster ? 'quartermaster' : 'walking',
      targetPos: pos.clone(),
      activityTimer: 12 + Math.random() * 14,
      phaseOffset: Math.random() * Math.PI * 2,
      walkCycle: Math.random() * 6,
      assignedSeat: null,
      assignedBed: null,
    };

    this.survivors.push(surv);
    return surv;
  }

  public update(
    dt: number,
    elapsed: number,
    shouldHoldPosts: boolean,
    isCombatWave: boolean,
    playerPos: THREE.Vector3,
    onKillReward: (bounty: number, isHeadshot: boolean) => void,
    onRadioCallout?: (msgKey: string) => void
  ): void {
    this.calloutCooldown = Math.max(0, this.calloutCooldown - dt);

    for (const def of this.defenders) {
      this.updateDefender(def, dt, elapsed, shouldHoldPosts, onKillReward, onRadioCallout);
    }

    for (const surv of this.survivors) {
      this.updateSurvivor(surv, dt, elapsed, isCombatWave, playerPos);
    }
  }

  private switchDefenderAnim(
    def: AlliedDefender,
    next?: THREE.AnimationAction,
    timeScale = 1.0
  ): void {
    if (!next) return;
    next.timeScale = timeScale;
    if (def.currentAction === next) return;
    next.reset().play();
    if (def.currentAction) {
      def.currentAction.crossFadeTo(next, 0.22, false);
    }
    def.currentAction = next;
  }

  private updateDefender(
    def: AlliedDefender,
    dt: number,
    elapsed: number,
    shouldHoldPosts: boolean,
    onKillReward: (bounty: number, isHeadshot: boolean) => void,
    onRadioCallout?: (msgKey: string) => void
  ): void {
    def.mixer.update(dt);
    def.recoilKick = Math.max(0, def.recoilKick - dt * 10);

    // State transitions between Wave Overwatch and Between-Wave Camp Equipment Prep
    if (!shouldHoldPosts && !def.staysOnWatch && def.mode === 'on_post') {
      def.mode = 'descending';
      const wp =
        this.world.patrolWaypoints[
          Math.floor(Math.random() * this.world.patrolWaypoints.length)
        ].clone();
      def.navQueue = [def.post.stairTopPos.clone(), def.post.stairFootPos.clone(), wp];
    } else if (shouldHoldPosts && (def.mode === 'camp_break' || def.mode === 'descending')) {
      def.mode = 'ascending';
      def.navQueue = [
        def.post.stairFootPos.clone(),
        def.post.stairTopPos.clone(),
        def.post.standPos.clone(),
      ];
    }

    // Navigation movement along stairs & camp courtyard
    if (def.mode === 'descending' || def.mode === 'ascending') {
      if (def.navQueue.length === 0) {
        if (def.mode === 'descending') {
          def.mode = 'camp_break';
          def.breakWaitTimer = 7 + Math.random() * 8;
        } else {
          def.mode = 'on_post';
          def.root.position.copy(def.post.standPos);
          def.aimYaw = def.post.outwardYaw;
        }
      } else {
        const goal = def.navQueue[0];
        const diff = goal.clone().sub(def.root.position);
        const horizDist = Math.hypot(diff.x, diff.z);
        const moveSpd = shouldHoldPosts ? 4.1 : 2.15;

        if (horizDist < 0.35) {
          def.root.position.copy(goal);
          def.navQueue.shift();
        } else {
          const step = Math.min(horizDist, moveSpd * dt);
          def.root.position.x += (diff.x / horizDist) * step;
          def.root.position.z += (diff.z / horizDist) * step;
          // Smooth vertical tracking up/down stairs
          const floorY = this.world.getFloorHeight(
            def.root.position.x,
            def.root.position.z,
            def.root.position.y + 0.45
          );
          def.root.position.y += (floorY - def.root.position.y) * Math.min(1, dt * 14);

          const yaw = Math.atan2(diff.x, diff.z);
          this.lerpAngle(def.root, yaw, dt * 8);
          this.switchDefenderAnim(
            def,
            shouldHoldPosts ? def.runAction ?? def.walkAction : def.walkAction,
            shouldHoldPosts ? 1.05 : 0.95
          );
        }
      }
      this.applyDefenderUpperBodyReadyPose(def, false);
      return;
    }

    if (def.mode === 'camp_break') {
      this.switchDefenderAnim(def, def.idleAction, 1.0);
      def.breakWaitTimer -= dt;
      if (def.breakWaitTimer <= 0) {
        const nextWp =
          this.world.patrolWaypoints[
            Math.floor(Math.random() * this.world.patrolWaypoints.length)
          ].clone();
        def.mode = 'descending';
        def.navQueue = [nextWp];
      }
      this.applyDefenderUpperBodyReadyPose(def, false);
      return;
    }

    // ON PERIMETER FIRING POST: Scan & Engage Approaching Zombies!
    this.switchDefenderAnim(def, def.idleAction, 1.0);

    let bestZombie: ZombieInstance | null = null;
    let bestScore = Infinity;

    for (const z of this.zombies.zombies) {
      if (z.state === 'dead' || z.isAmbient) continue;
      const dist = def.root.position.distanceTo(z.root.position);
      if (dist > 48) continue;

      // Prefer zombies in this defender's assigned sector
      const sectorBonus = z.target.sector === def.post.sector ? 0.55 : 1.15;
      const score = dist * sectorBonus;
      if (score < bestScore) {
        bestScore = score;
        bestZombie = z;
      }
    }

    if (!bestZombie) {
      // Overwatch scanning arc across the misty tree line
      const scanYaw = def.post.outwardYaw + Math.sin(elapsed * 0.55 + def.post.standPos.x) * 0.35;
      this.lerpAngle(def.root, scanYaw, dt * 3.5);
      def.aimPitch += (-0.06 - def.aimPitch) * Math.min(1, dt * 4);
      this.applyDefenderUpperBodyReadyPose(def, false);
      return;
    }

    // Aim toward hostile zombie
    const targetChest = bestZombie.root.position.clone().add(new THREE.Vector3(0, 1.25, 0));
    const muzzleOrigin = def.root.position.clone().add(new THREE.Vector3(0, 1.48, 0));
    const toTarget = targetChest.clone().sub(muzzleOrigin);
    const desiredYaw = Math.atan2(toTarget.x, toTarget.z);
    const horiz = Math.hypot(toTarget.x, toTarget.z);
    const desiredPitch = Math.atan2(toTarget.y, Math.max(0.5, horiz));

    this.lerpAngle(def.root, desiredYaw, dt * 8.5);
    def.aimPitch += (desiredPitch - def.aimPitch) * Math.min(1, dt * 8.5);
    this.applyDefenderUpperBodyReadyPose(def, true);

    // Reloading timer
    if (def.reloadTimer > 0) {
      def.reloadTimer -= dt;
      return;
    }

    // Burst fire cadence
    def.fireCooldown -= dt;
    if (def.fireCooldown <= 0) {
      const wType = def.post.weaponType;
      if (def.burstRemaining <= 0) {
        def.burstRemaining =
          wType === 'machinegun'
            ? 5 + Math.floor(Math.random() * 4)
            : wType === 'rifle'
              ? 3 + Math.floor(Math.random() * 2)
              : 2;
      }

      def.burstRemaining--;
      def.recoilKick = 1.0;

      const shotInterval =
        wType === 'machinegun' ? 0.12 : wType === 'rifle' ? 0.14 : 0.34;
      def.fireCooldown =
        def.burstRemaining > 0
          ? shotInterval
          : wType === 'machinegun'
            ? 0.95 + Math.random() * 0.65
            : 0.75 + Math.random() * 0.65;

      // Occasional magazine reload cycle
      if (def.burstRemaining === 0 && Math.random() < 0.24) {
        def.reloadTimer = 1.8;
        if (this.calloutCooldown <= 0 && Math.random() < 0.35) {
          this.calloutCooldown = 14;
          onRadioCallout?.('radio.allyCallout3');
        }
      } else if (this.calloutCooldown <= 0 && Math.random() < 0.08) {
        this.calloutCooldown = 14;
        onRadioCallout?.(Math.random() > 0.5 ? 'radio.allyCallout1' : 'radio.allyCallout2');
      }

      // World muzzle position & firing VFX + spatial sound
      const dir = toTarget.clone().normalize();
      dir.x += (Math.random() - 0.5) * 0.045;
      dir.y += (Math.random() - 0.5) * 0.045;
      dir.z += (Math.random() - 0.5) * 0.045;
      dir.normalize();

      const muzzlePos = muzzleOrigin.clone().addScaledVector(dir, 0.62);
      this.vfx.spawnWorldMuzzleFlash(muzzlePos, dir, 0.36);
      this.audio.playWeaponFire(this.assets, wType, muzzlePos);

      // Allied damage balanced so defenders meaningfully thin & stagger approaching waves while leaving exhilarating action for the player!
      const allyDmg = wType === 'machinegun' ? 18 : wType === 'rifle' ? 19 : 16;
      const hitRes = this.zombies.raycastShot(
        muzzlePos,
        dir,
        54,
        allyDmg,
        1.5,
        onKillReward
      );
      const endPt = hitRes.hit ? hitRes.point : muzzlePos.clone().addScaledVector(dir, 36);
      this.vfx.spawnTracer(muzzlePos, endPt, 0xffc46b);
      if (hitRes.hit) {
        this.vfx.spawnBulletImpact(
          hitRes.point,
          hitRes.normal,
          hitRes.isHeadshot ? 'headshot' : 'flesh'
        );
      }
    }
  }

  /**
   * Poses the defender's upper arms and forearms after AnimationMixer evaluation so weapons
   * are held naturally in a two-handed tactical firing or low-ready stance (eliminating dangling arms).
   */
  private applyDefenderUpperBodyReadyPose(def: AlliedDefender, aiming: boolean): void {
    if (aiming) {
      if (def.spineBone) {
        def.spineBone.rotation.x += -def.aimPitch * 0.55 - def.recoilKick * 0.06;
      }
      if (def.rightArmBone) {
        def.rightArmBone.rotation.x -= 0.72 + def.recoilKick * 0.08;
        def.rightArmBone.rotation.z -= 0.25;
      }
      if (def.rightForeArmBone) {
        def.rightForeArmBone.rotation.x -= 0.62;
      }
      if (def.leftArmBone && def.post.weaponType !== 'pistol') {
        def.leftArmBone.rotation.x -= 0.78;
        def.leftArmBone.rotation.y += 0.42;
      }
      if (def.leftForeArmBone && def.post.weaponType !== 'pistol') {
        def.leftForeArmBone.rotation.x -= 0.52;
      }
    } else {
      // Natural low-ready patrol carry across chest
      if (def.rightArmBone) {
        def.rightArmBone.rotation.x -= 0.32;
      }
      if (def.rightForeArmBone) {
        def.rightForeArmBone.rotation.x -= 0.55;
      }
      if (def.leftArmBone && def.post.weaponType !== 'pistol') {
        def.leftArmBone.rotation.x -= 0.36;
        def.leftArmBone.rotation.y += 0.32;
      }
    }
  }

  private releaseSurvivorFurniture(surv: CivilianSurvivor): void {
    if (surv.assignedSeat) {
      surv.assignedSeat.occupiedBy = null;
      surv.assignedSeat = null;
    }
    if (surv.assignedBed) {
      surv.assignedBed.occupiedBy = null;
      surv.assignedBed = null;
    }
    // Restore upright root orientation
    surv.root.rotation.x = 0;
    surv.root.rotation.z = 0;
    surv.root.position.y = 0;
  }

  private assignNewSurvivorActivity(
    surv: CivilianSurvivor,
    preferred?: CivilianSurvivor['activity']
  ): void {
    if (surv.isQuartermaster) return;
    this.releaseSurvivorFurniture(surv);

    const choices: Array<CivilianSurvivor['activity']> = preferred
      ? [preferred]
      : ['sitting', 'walking', 'sleeping', 'standing_chat'];

    for (const act of choices) {
      if (act === 'sitting') {
        const freeSeat = this.world.campfireSeats.find((s) => s.occupiedBy === null);
        if (freeSeat) {
          freeSeat.occupiedBy = surv.id;
          surv.assignedSeat = freeSeat;
          surv.activity = 'walking'; // Walk to seat first, then sit!
          surv.targetPos.copy(freeSeat.position);
          surv.activityTimer = 16 + Math.random() * 14;
          return;
        }
      }
      if (act === 'sleeping') {
        const freeBed = this.world.bunkBeds.find((b) => b.occupiedBy === null);
        if (freeBed) {
          freeBed.occupiedBy = surv.id;
          surv.assignedBed = freeBed;
          surv.activity = 'walking'; // Walk into bunkhouse to the cot first, then lie down!
          surv.targetPos.set(freeBed.position.x + 0.85, 0, freeBed.position.z);
          surv.activityTimer = 18 + Math.random() * 16;
          return;
        }
      }
    }

    // Default: walk to a communal / supply waypoint and socialize
    const wp =
      this.world.patrolWaypoints[
        Math.floor(Math.random() * this.world.patrolWaypoints.length)
      ];
    surv.activity = 'walking';
    surv.targetPos
      .copy(wp)
      .add(new THREE.Vector3((Math.random() - 0.5) * 1.6, 0, (Math.random() - 0.5) * 1.6));
    surv.activityTimer = 9 + Math.random() * 10;
  }

  private resetSurvivorToBindPose(surv: CivilianSurvivor): void {
    for (const [bone, q] of surv.bindQuats.entries()) {
      bone.quaternion.copy(q);
    }
    if (surv.bones.hips) {
      surv.bones.hips.position.copy(surv.bindHipsPos);
    }
  }

  private applyBoneDeltaEuler(
    surv: CivilianSurvivor,
    bone: THREE.Object3D | undefined,
    rx: number,
    ry: number,
    rz: number
  ): void {
    if (!bone) return;
    const base = surv.bindQuats.get(bone);
    if (!base) return;
    const dq = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'XYZ'));
    bone.quaternion.copy(base).multiply(dq);
  }

  private updateSurvivor(
    surv: CivilianSurvivor,
    dt: number,
    elapsed: number,
    isCombatWave: boolean,
    playerPos: THREE.Vector3
  ): void {
    this.resetSurvivorToBindPose(surv);
    const t = elapsed + surv.phaseOffset;

    // 1. Quartermaster behind North Armory counter
    if (surv.isQuartermaster) {
      const toPlayer = playerPos.clone().sub(surv.root.position);
      if (toPlayer.length() < 6.0) {
        this.lerpAngle(surv.root, Math.atan2(toPlayer.x, toPlayer.z), dt * 5);
      } else {
        this.lerpAngle(surv.root, 0, dt * 3);
      }
      this.applyBoneDeltaEuler(surv, surv.bones.spine1, Math.sin(t * 1.5) * 0.03, Math.sin(t * 0.7) * 0.06, 0);
      this.applyBoneDeltaEuler(surv, surv.bones.head, Math.sin(t * 1.1) * 0.04, Math.cos(t * 0.8) * 0.12, 0);
      this.applyBoneDeltaEuler(surv, surv.bones.leftForeArm, -0.35, 0, 0);
      this.applyBoneDeltaEuler(surv, surv.bones.rightForeArm, -0.28, 0, 0);
      return;
    }

    // During combat waves, non-sleeping survivors stay near the protected campfire / bunkhouse porch rather than wandering near walls
    if (surv.activity === 'walking') {
      const diff = surv.targetPos.clone().sub(surv.root.position).setY(0);
      const dist = diff.length();
      const walkSpeed = 1.38;

      if (dist < 0.28) {
        if (surv.assignedSeat) {
          surv.activity = 'sitting';
          surv.root.position.copy(surv.assignedSeat.position);
        } else if (surv.assignedBed) {
          surv.activity = 'sleeping';
        } else {
          surv.activity = 'standing_chat';
        }
      } else {
        diff.normalize();
        surv.root.position.addScaledVector(diff, Math.min(dist, walkSpeed * dt));
        surv.root.position.y = this.world.getFloorHeight(surv.root.position.x, surv.root.position.z, 0.15);
        this.lerpAngle(surv.root, Math.atan2(diff.x, diff.z), dt * 7);

        // Biomechanically calibrated human walk cycle (stride-locked to 1.38 m/s — zero foot sliding!)
        surv.walkCycle += dt * 5.2;
        const c = surv.walkCycle;
        const hipSwing = Math.sin(c) * 0.42;
        const kneeL = Math.max(0, -Math.cos(c)) * 0.62;
        const kneeR = Math.max(0, Math.cos(c)) * 0.62;

        // Note: UpLeg bone local +Y points down thigh (180° Z from spine), so +X swings leg forward/backward cleanly
        this.applyBoneDeltaEuler(surv, surv.bones.leftUpLeg, hipSwing, 0, 0);
        this.applyBoneDeltaEuler(surv, surv.bones.rightUpLeg, -hipSwing, 0, 0);
        this.applyBoneDeltaEuler(surv, surv.bones.leftLeg, -kneeL, 0, 0);
        this.applyBoneDeltaEuler(surv, surv.bones.rightLeg, -kneeR, 0, 0);

        // Counter-swinging relaxed arms & subtle torso twist
        this.applyBoneDeltaEuler(surv, surv.bones.spine1, 0.03, Math.sin(c) * 0.07, 0);
        this.applyBoneDeltaEuler(surv, surv.bones.leftArm, 0, 0, -hipSwing * 0.45);
        this.applyBoneDeltaEuler(surv, surv.bones.rightArm, 0, 0, -hipSwing * 0.45);
        this.applyBoneDeltaEuler(surv, surv.bones.leftForeArm, -0.25, 0, 0);
        this.applyBoneDeltaEuler(surv, surv.bones.rightForeArm, -0.25, 0, 0);

        if (surv.bones.hips) {
          const isCm = surv.kind === 'survivor_female';
          surv.bones.hips.position.y =
            surv.bindHipsPos.y + Math.abs(Math.cos(c)) * (isCm ? 2.2 : 0.022);
        }
        return;
      }
    }

    surv.activityTimer -= dt;
    if (surv.activityTimer <= 0 && !isCombatWave) {
      const nextPool: Array<CivilianSurvivor['activity']> = ['sitting', 'sleeping', 'standing_chat', 'walking'];
      const pick = nextPool[Math.floor(Math.random() * nextPool.length)];
      this.assignNewSurvivorActivity(surv, pick);
      return;
    }

    // 2. Sitting by the Central Stone Fire Pit warming hands & conversing
    if (surv.activity === 'sitting' && surv.assignedSeat) {
      const seat = surv.assignedSeat;
      surv.root.position.set(seat.position.x, -0.42, seat.position.z);
      const toFire = seat.lookAt.clone().sub(seat.position);
      this.lerpAngle(surv.root, Math.atan2(toFire.x, toFire.z), dt * 6);

      // Seated thighs horizontal, knees bent 85° downward, torso leaning gently toward warmth of fire
      this.applyBoneDeltaEuler(surv, surv.bones.leftUpLeg, 1.42, 0, 0.08);
      this.applyBoneDeltaEuler(surv, surv.bones.rightUpLeg, 1.42, 0, -0.08);
      this.applyBoneDeltaEuler(surv, surv.bones.leftLeg, -1.42, 0, 0);
      this.applyBoneDeltaEuler(surv, surv.bones.rightLeg, -1.42, 0, 0);
      this.applyBoneDeltaEuler(surv, surv.bones.spine, 0.14 + Math.sin(t * 1.3) * 0.03, 0, 0);
      this.applyBoneDeltaEuler(surv, surv.bones.head, 0.05, Math.sin(t * 0.75) * 0.22, 0);
      // Hands raised slightly forward warming palms toward the fire pit
      this.applyBoneDeltaEuler(surv, surv.bones.leftForeArm, -0.82 + Math.sin(t * 2.1) * 0.05, 0.18, 0);
      this.applyBoneDeltaEuler(surv, surv.bones.rightForeArm, -0.82 + Math.cos(t * 2.0) * 0.05, -0.18, 0);
      return;
    }

    // 3. Sleeping / Resting on Cots inside West Bunkhouse
    if (surv.activity === 'sleeping' && surv.assignedBed) {
      const bed = surv.assignedBed;
      // Lie supine along the mattress with head resting on pillow
      surv.root.position.set(bed.position.x + 0.72, bed.position.y + 0.08, bed.position.z);
      surv.root.rotation.set(-Math.PI / 2, 0, Math.PI / 2);

      // Slow calm breathing chest movement & slightly bent relaxed knees
      this.applyBoneDeltaEuler(surv, surv.bones.spine1, Math.sin(t * 1.2) * 0.035, 0, 0);
      this.applyBoneDeltaEuler(surv, surv.bones.leftUpLeg, 0.18, 0, 0.04);
      this.applyBoneDeltaEuler(surv, surv.bones.rightUpLeg, 0.22, 0, -0.04);
      this.applyBoneDeltaEuler(surv, surv.bones.leftLeg, -0.24, 0, 0);
      this.applyBoneDeltaEuler(surv, surv.bones.rightLeg, -0.28, 0, 0);
      this.applyBoneDeltaEuler(surv, surv.bones.leftForeArm, -0.45, 0.25, 0);
      this.applyBoneDeltaEuler(surv, surv.bones.rightForeArm, -0.38, -0.22, 0);
      return;
    }

    // 4. Standing / Socializing / Observing Camp
    const toFire = this.world.firePos.clone().sub(surv.root.position);
    this.lerpAngle(surv.root, Math.atan2(toFire.x, toFire.z), dt * 3);
    this.applyBoneDeltaEuler(surv, surv.bones.spine1, Math.sin(t * 1.6) * 0.03, Math.sin(t * 0.9) * 0.08, 0);
    this.applyBoneDeltaEuler(surv, surv.bones.head, Math.sin(t * 1.2) * 0.06, Math.sin(t * 0.65) * 0.25, 0);
    this.applyBoneDeltaEuler(
      surv,
      surv.bones.leftForeArm,
      -0.42 + Math.sin(t * 2.2) * 0.12,
      0.1,
      0
    );
    this.applyBoneDeltaEuler(
      surv,
      surv.bones.rightForeArm,
      -0.35 + Math.cos(t * 1.9) * 0.1,
      -0.1,
      0
    );
  }

  private lerpAngle(obj: THREE.Object3D, targetYaw: number, factor: number): void {
    let diff = targetYaw - obj.rotation.y;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    obj.rotation.y += diff * Math.min(1, factor);
  }
}
