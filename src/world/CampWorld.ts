import * as THREE from 'three';
import type { AssetManager } from '../assets/AssetManager';
import { ProceduralPBR } from '../assets/ProceduralPBR';

export interface WalkableDeck {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  y: number;
}

export interface WalkableRamp {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  axis: 'x' | 'z';
  yAtMin: number;
  yAtMax: number;
}

export interface BoxCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  minY: number;
  maxY: number;
}

export interface SupplyStationDef {
  id: 'armory' | 'ordnance';
  nameKey: string;
  hintKey: string;
  waypointKey: string;
  position: THREE.Vector3;
  interactRadius: number;
}

export interface DefenderPost {
  id: string;
  sector: 'NORTH' | 'SOUTH' | 'EAST' | 'WEST';
  standPos: THREE.Vector3;
  stairFootPos: THREE.Vector3;
  stairTopPos: THREE.Vector3;
  outwardYaw: number;
  weaponType: 'rifle' | 'machinegun' | 'pistol';
}

export interface CampSeat {
  position: THREE.Vector3;
  lookAt: THREE.Vector3;
  occupiedBy: string | null;
}

export interface CampBed {
  position: THREE.Vector3;
  yaw: number;
  occupiedBy: string | null;
}

export interface PerimeterTarget {
  sector: 'NORTH' | 'SOUTH' | 'EAST' | 'WEST';
  position: THREE.Vector3;
  inwardNormal: THREE.Vector3;
}

export class CampWorld {
  public root = new THREE.Group();
  public decks: WalkableDeck[] = [];
  public ramps: WalkableRamp[] = [];
  public colliders: BoxCollider[] = [];
  public shootableMeshes: THREE.Object3D[] = [];

  public supplyStations: SupplyStationDef[] = [];
  public defenderPosts: DefenderPost[] = [];
  public campfireSeats: CampSeat[] = [];
  public bunkBeds: CampBed[] = [];
  public patrolWaypoints: THREE.Vector3[] = [];
  public perimeterTargets: PerimeterTarget[] = [];

  // Dynamic atmospheric lights
  public sunLight!: THREE.DirectionalLight;
  public vmSunLight!: THREE.DirectionalLight;
  public vmHemiLight!: THREE.HemisphereLight;
  public fireLight!: THREE.PointLight;
  public firePos = new THREE.Vector3(1.5, 0.45, -0.5);

  private fireEmbers: THREE.Points | null = null;
  private fireFlames: THREE.Mesh[] = [];
  private emberPositions!: Float32Array;

  constructor(
    private scene: THREE.Scene,
    private viewmodelScene: THREE.Scene,
    private assets: AssetManager
  ) {}

  public build(): void {
    this.setupAtmosphereAndLighting();
    this.buildTerrainAndRoads();
    this.buildPerimeterWallsAndBarricades();
    this.buildElevatedPlatformsAndWatchtowers();
    this.buildSupplyStations();
    this.buildSleepingQuarters();
    this.buildCommunalCampfireArea();
    this.buildOuterWildernessAndRuins();

    this.scene.add(this.root);

    // Collect static world meshes for bullet raycast impacts (excluding tiny foliage cards)
    this.root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh && !obj.userData.ignoreRaycast) {
        this.shootableMeshes.push(obj);
      }
    });
  }

  private setupAtmosphereAndLighting(): void {
    if (this.assets.envTexture) {
      this.scene.environment = this.assets.envTexture;
      this.scene.environmentIntensity = 0.85;
      this.viewmodelScene.environment = this.assets.envTexture;
      this.viewmodelScene.environmentIntensity = 0.95;
    }

    if (this.assets.skyBackground) {
      this.scene.background = this.assets.skyBackground;
      this.scene.backgroundIntensity = 0.82;
    } else {
      this.scene.background = new THREE.Color(0x2d2624);
    }

    // Moody dusk mist across Blackpine Valley
    this.scene.fog = new THREE.FogExp2(0x282423, 0.0088);

    // Twilight hemisphere fill
    const hemi = new THREE.HemisphereLight(0x9bb2cc, 0x3b3026, 0.85);
    this.scene.add(hemi);

    // Low golden-hour directional sunlight with crisp soft shadows
    this.sunLight = new THREE.DirectionalLight(0xffb46e, 3.25);
    this.sunLight.position.set(-54, 34, -42);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1536, 1536);
    this.sunLight.shadow.camera.near = 8;
    this.sunLight.shadow.camera.far = 165;
    const d = 52;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.00045;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.sunLight);

    // Synced viewmodel lights so FPS arms & metallic weapon receivers react accurately to world sun
    this.vmHemiLight = new THREE.HemisphereLight(0xa6bdd8, 0x47382b, 1.05);
    this.viewmodelScene.add(this.vmHemiLight);

    this.vmSunLight = new THREE.DirectionalLight(0xffbe7d, 2.8);
    this.vmSunLight.position.set(-3, 4, -2);
    this.viewmodelScene.add(this.vmSunLight);
  }

  private buildTerrainAndRoads(): void {
    // Inner compound earth (mud + fallen leaves PBR)
    const mudMat = this.assets.createPBRMaterial('brown_mud_leaves_01', 18, 18, {
      roughness: 0.95,
      normalScale: 1.15,
    });
    const innerGround = new THREE.Mesh(new THREE.PlaneGeometry(64, 64), mudMat);
    innerGround.rotation.x = -Math.PI / 2;
    innerGround.position.y = 0.005;
    innerGround.receiveShadow = true;
    innerGround.userData.surfaceType = 'dirt';
    this.root.add(innerGround);

    // Cracked asphalt central road & staging pad
    const asphaltMat = this.assets.createPBRMaterial('asphalt_02', 6, 16, {
      roughness: 0.9,
    });
    const mainRoad = new THREE.Mesh(new THREE.PlaneGeometry(9.5, 48), asphaltMat);
    mainRoad.rotation.x = -Math.PI / 2;
    mainRoad.position.set(0, 0.015, 0);
    mainRoad.receiveShadow = true;
    mainRoad.userData.surfaceType = 'concrete';
    this.root.add(mainRoad);

    const crossPad = new THREE.Mesh(
      new THREE.PlaneGeometry(34, 8.5),
      this.assets.createPBRMaterial('asphalt_02', 12, 3, { roughness: 0.9 })
    );
    crossPad.rotation.x = -Math.PI / 2;
    crossPad.position.set(-1, 0.016, -11.5);
    crossPad.receiveShadow = true;
    crossPad.userData.surfaceType = 'concrete';
    this.root.add(crossPad);

    // Outer valley terrain (undulating outer forest ridges beyond r = 48m)
    const outerGeo = new THREE.PlaneGeometry(320, 320, 72, 72);
    outerGeo.rotateX(-Math.PI / 2);
    const pos = outerGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const r = Math.max(Math.abs(x), Math.abs(z));
      if (r > 48) {
        const t = Math.min(1, (r - 48) / 95);
        const ridge =
          (Math.sin(x * 0.045) * Math.cos(z * 0.045) +
            Math.sin(x * 0.09 + 1.2) * 0.5 +
            1.15) *
          t *
          t *
          8.5;
        pos.setY(i, ridge - 0.04);
      } else {
        pos.setY(i, -0.01);
      }
    }
    outerGeo.computeVertexNormals();

    const grassRockMat = this.assets.createPBRMaterial('aerial_grass_rock', 46, 46, {
      roughness: 0.96,
      tint: 0xd0cbbd,
    });
    const outerTerrain = new THREE.Mesh(outerGeo, grassRockMat);
    outerTerrain.receiveShadow = true;
    outerTerrain.userData.surfaceType = 'dirt';
    this.root.add(outerTerrain);
  }

  private buildPerimeterWallsAndBarricades(): void {
    const W = 24.5; // Half-extent of fortified perimeter compound
    const wallHeight = 2.35;
    const wallThick = 0.75;

    const concreteMat = this.assets.createPBRMaterial('concrete_layers_02', 14, 1.5, {
      roughness: 0.92,
    });
    const metalWallMat = this.assets.createPBRMaterial('box_profile_metal_sheet', 16, 2, {
      roughness: 0.72,
      metalness: 0.65,
      tint: 0xa79e94,
    });
    const woodBeamMat = this.assets.createPBRMaterial('brown_planks_03', 4, 1, {
      roughness: 0.88,
    });

    const buildWallSpan = (
      cx: number,
      cz: number,
      len: number,
      alongX: boolean
    ) => {
      const sx = alongX ? len : wallThick;
      const sz = alongX ? wallThick : len;

      // Reinforced concrete lower bastion (0 .. 1.05m)
      const baseMesh = new THREE.Mesh(new THREE.BoxGeometry(sx, 1.05, sz), concreteMat);
      baseMesh.position.set(cx, 0.525, cz);
      baseMesh.castShadow = true;
      baseMesh.receiveShadow = true;
      baseMesh.userData.surfaceType = 'concrete';
      this.root.add(baseMesh);

      // Corrugated steel upper blast wall (1.05 .. 2.35m)
      const plateSx = alongX ? len - 0.1 : 0.24;
      const plateSz = alongX ? 0.24 : len - 0.1;
      const plateMesh = new THREE.Mesh(new THREE.BoxGeometry(plateSx, 1.32, plateSz), metalWallMat);
      plateMesh.position.set(cx, 1.7, cz);
      plateMesh.castShadow = true;
      plateMesh.receiveShadow = true;
      plateMesh.userData.surfaceType = 'metal';
      this.root.add(plateMesh);

      // Heavy steel/timber buttress posts every 4.8m
      const postCount = Math.floor(len / 4.8);
      for (let i = 0; i <= postCount; i++) {
        const offset = -len / 2 + (i / postCount) * len;
        const px = alongX ? cx + offset : cx;
        const pz = alongX ? cz : cz + offset;
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.36, wallHeight + 0.25, 0.36), woodBeamMat);
        post.position.set(px, (wallHeight + 0.25) / 2, pz);
        post.castShadow = true;
        post.receiveShadow = true;
        post.userData.surfaceType = 'wood';
        this.root.add(post);
      }

      this.colliders.push({
        minX: cx - sx / 2,
        maxX: cx + sx / 2,
        minZ: cz - sz / 2,
        maxZ: cz + sz / 2,
        minY: 0,
        maxY: wallHeight + 1.8, // blocks player walking over outer wall
      });
    };

    // North, South, East, West reinforced walls
    buildWallSpan(0, -W, W * 2 + wallThick, true);
    buildWallSpan(0, W, W * 2 + wallThick, true);
    buildWallSpan(-W, 0, W * 2 - wallThick, false);
    buildWallSpan(W, 0, W * 2 - wallThick, false);

    // Outer Poly Haven concrete road barriers, chainlink segments, tire stacks, and sandbags
    const placeBarrierRing = (
      x: number,
      z: number,
      rotY: number,
      variant: 'concrete_road_barrier' | 'concrete_road_barrier_02'
    ) => {
      const prop = this.assets.instantiateProp(variant, { scale: 1.15 });
      if (prop) {
        prop.position.set(x, 0, z);
        prop.rotation.y = rotY;
        this.root.add(prop);
      }
    };

    for (let i = -3; i <= 3; i++) {
      const off = i * 5.6;
      const v = Math.abs(i) % 2 === 0 ? 'concrete_road_barrier' : 'concrete_road_barrier_02';
      placeBarrierRing(off, -W - 1.35, 0, v);
      placeBarrierRing(off, W + 1.35, Math.PI, v);
      placeBarrierRing(-W - 1.35, off, Math.PI / 2, v);
      placeBarrierRing(W + 1.35, off, -Math.PI / 2, v);
    }

    // Perimeter attack nodes where zombies claw & slam the outer defenses
    const offsets = [-14, -5, 5, 14];
    for (const o of offsets) {
      this.perimeterTargets.push({
        sector: 'NORTH',
        position: new THREE.Vector3(o, 0, -W - 1.85),
        inwardNormal: new THREE.Vector3(0, 0, 1),
      });
      this.perimeterTargets.push({
        sector: 'SOUTH',
        position: new THREE.Vector3(o, 0, W + 1.85),
        inwardNormal: new THREE.Vector3(0, 0, -1),
      });
      this.perimeterTargets.push({
        sector: 'WEST',
        position: new THREE.Vector3(-W - 1.85, 0, o),
        inwardNormal: new THREE.Vector3(1, 0, 0),
      });
      this.perimeterTargets.push({
        sector: 'EAST',
        position: new THREE.Vector3(W + 1.85, 0, o),
        inwardNormal: new THREE.Vector3(-1, 0, 0),
      });
    }

    // Corner floodlight masts with glowing halogen lamps & volumetric halos
    const floodPositions: Array<[number, number, number]> = [
      [-W + 1.6, -W + 1.6, Math.PI * 0.75],
      [W - 1.6, -W + 1.6, -Math.PI * 0.75],
      [-W + 1.6, W - 1.6, Math.PI * 0.25],
      [W - 1.6, W - 1.6, -Math.PI * 0.25],
    ];

    const poleMat = new THREE.MeshStandardMaterial({
      color: 0x3a3d3f,
      roughness: 0.55,
      metalness: 0.78,
    });
    const lampGlowMat = new THREE.MeshBasicMaterial({ color: 0xfff1cf });
    const haloTex = ProceduralPBR.createSoftSmokeTexture();

    for (const [fx, fz, rot] of floodPositions) {
      const mast = new THREE.Group();
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.095, 5.2, 8), poleMat);
      pole.position.y = 2.6;
      pole.castShadow = true;
      mast.add(pole);

      const crossBar = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.08, 0.08), poleMat);
      crossBar.position.y = 5.18;
      mast.add(crossBar);

      for (const lx of [-0.32, 0.32]) {
        const housing = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.16), poleMat);
        housing.position.set(lx, 5.26, 0.06);
        housing.rotation.x = 0.38;
        mast.add(housing);

        const lens = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.14), lampGlowMat);
        lens.position.set(lx, 5.23, 0.15);
        lens.rotation.x = 0.38;
        mast.add(lens);
      }

      const halo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: haloTex,
          color: 0xffdca0,
          blending: THREE.AdditiveBlending,
          transparent: true,
          opacity: 0.65,
          depthWrite: false,
        })
      );
      halo.position.set(0, 5.25, 0.2);
      halo.scale.setScalar(1.85);
      mast.add(halo);

      mast.position.set(fx, 0, fz);
      mast.rotation.y = rot;
      this.root.add(mast);
    }
  }

  private buildElevatedPlatformsAndWatchtowers(): void {
    const plankMat = this.assets.createPBRMaterial('brown_planks_03', 4, 2, {
      roughness: 0.86,
    });
    const supportMat = this.assets.createPBRMaterial('brown_planks_03', 1, 3, {
      roughness: 0.9,
      tint: 0x8e7a66,
    });
    const roofMetalMat = this.assets.createPBRMaterial('box_profile_metal_sheet', 3, 3, {
      roughness: 0.7,
      metalness: 0.6,
    });

    const addDeckStructure = (
      minX: number,
      maxX: number,
      minZ: number,
      maxZ: number,
      y: number,
      parapetSides: Array<'N' | 'S' | 'E' | 'W'>
    ) => {
      const sx = maxX - minX;
      const sz = maxZ - minZ;
      const cx = (minX + maxX) / 2;
      const cz = (minZ + maxZ) / 2;

      const floor = new THREE.Mesh(new THREE.BoxGeometry(sx, 0.22, sz), plankMat);
      floor.position.set(cx, y - 0.11, cz);
      floor.castShadow = true;
      floor.receiveShadow = true;
      floor.userData.surfaceType = 'wood';
      this.root.add(floor);

      this.decks.push({ minX, maxX, minZ, maxZ, y });

      // Heavy timber support legs at corners & midpoints
      const legXs = sx > 9 ? [minX + 0.3, cx, maxX - 0.3] : [minX + 0.3, maxX - 0.3];
      const legZs = sz > 9 ? [minZ + 0.3, cz, maxZ - 0.3] : [minZ + 0.3, maxZ - 0.3];
      for (const lx of legXs) {
        for (const lz of legZs) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.24, y - 0.1, 0.24), supportMat);
          leg.position.set(lx, (y - 0.1) / 2, lz);
          leg.castShadow = true;
          leg.receiveShadow = true;
          this.root.add(leg);
        }
      }

      // Waist-high firing parapet (0.98m high so player & defenders easily aim over it!)
      const pH = 0.96;
      for (const side of parapetSides) {
        const alongX = side === 'N' || side === 'S';
        const px = side === 'W' ? minX + 0.1 : side === 'E' ? maxX - 0.1 : cx;
        const pz = side === 'N' ? minZ + 0.1 : side === 'S' ? maxZ - 0.1 : cz;
        const psx = alongX ? sx : 0.18;
        const psz = alongX ? 0.18 : sz;

        const rail = new THREE.Mesh(new THREE.BoxGeometry(psx, pH, psz), plankMat);
        rail.position.set(px, y + pH / 2, pz);
        rail.castShadow = true;
        rail.receiveShadow = true;
        rail.userData.surfaceType = 'wood';
        this.root.add(rail);

        // Collider keeps player from accidentally falling off firing side while still allowing jumping over if desired
        this.colliders.push({
          minX: px - psx / 2,
          maxX: px + psx / 2,
          minZ: pz - psz / 2,
          maxZ: pz + psz / 2,
          minY: y,
          maxY: y + 1.02,
        });

        // Stacked sandbags along the firing parapet
        const bagCount = Math.max(2, Math.floor((alongX ? sx : sz) / 2.8));
        for (let b = 0; b < bagCount; b++) {
          const bag = this.assets.instantiateProp('cement_bag', { scale: 0.95 });
          if (bag) {
            const t = (b + 0.5) / bagCount - 0.5;
            const bx = alongX ? cx + t * (sx - 1.4) : px + (side === 'W' ? 0.25 : -0.25);
            const bz = alongX ? pz + (side === 'N' ? 0.25 : -0.25) : cz + t * (sz - 1.4);
            bag.position.set(bx, y, bz);
            bag.rotation.y = alongX ? Math.PI / 2 : 0;
            this.root.add(bag);
          }
        }
      }
    };

    const addStairRamp = (ramp: WalkableRamp) => {
      this.ramps.push(ramp);
      const sx = ramp.maxX - ramp.minX;
      const sz = ramp.maxZ - ramp.minZ;
      const cx = (ramp.minX + ramp.maxX) / 2;
      const cz = (ramp.minZ + ramp.maxZ) / 2;

      const run = ramp.axis === 'x' ? sx : sz;
      const rise = ramp.yAtMax - ramp.yAtMin;
      const steps = Math.max(8, Math.round(Math.abs(rise) / 0.19));

      // Visual individual timber stair treads + stringer beams
      for (let i = 0; i < steps; i++) {
        const t = (i + 0.5) / steps;
        const stepY = ramp.yAtMin + rise * ((i + 1) / steps);
        const treadW = ramp.axis === 'x' ? run / steps + 0.04 : sx;
        const treadD = ramp.axis === 'z' ? run / steps + 0.04 : sz;
        const tx = ramp.axis === 'x' ? ramp.minX + run * t : cx;
        const tz = ramp.axis === 'z' ? ramp.minZ + run * t : cz;

        const tread = new THREE.Mesh(new THREE.BoxGeometry(treadW, 0.09, treadD), plankMat);
        tread.position.set(tx, stepY - 0.045, tz);
        tread.castShadow = true;
        tread.receiveShadow = true;
        tread.userData.surfaceType = 'wood';
        this.root.add(tread);
      }
    };

    const platY = 2.15;

    // 1. NORTH ELEVATED GUARD PLATFORM (z: -24.1 .. -20.6, x: -13 .. 13)
    addDeckStructure(-13, 13, -24.1, -20.6, platY, ['N']);
    // Wide stairs on West end (x: -17.2 -> -13.0) & East end (x: 13.0 -> 17.2)
    addStairRamp({
      minX: -17.4,
      maxX: -13.0,
      minZ: -23.6,
      maxZ: -20.9,
      axis: 'x',
      yAtMin: 0,
      yAtMax: platY,
    });
    addStairRamp({
      minX: 13.0,
      maxX: 17.4,
      minZ: -23.6,
      maxZ: -20.9,
      axis: 'x',
      yAtMin: platY,
      yAtMax: 0,
    });

    // 2. SOUTH ELEVATED GUARD PLATFORM (z: 20.6 .. 24.1, x: -13 .. 13)
    addDeckStructure(-13, 13, 20.6, 24.1, platY, ['S']);
    addStairRamp({
      minX: -17.4,
      maxX: -13.0,
      minZ: 20.9,
      maxZ: 23.6,
      axis: 'x',
      yAtMin: 0,
      yAtMax: platY,
    });
    addStairRamp({
      minX: 13.0,
      maxX: 17.4,
      minZ: 20.9,
      maxZ: 23.6,
      axis: 'x',
      yAtMin: platY,
      yAtMax: 0,
    });

    // 3. EAST ELEVATED GUARD PLATFORM (x: 20.6 .. 24.1, z: -12 .. 12)
    addDeckStructure(20.6, 24.1, -12, 12, platY, ['E']);
    addStairRamp({
      minX: 20.9,
      maxX: 23.6,
      minZ: -16.4,
      maxZ: -12.0,
      axis: 'z',
      yAtMin: 0,
      yAtMax: platY,
    });
    addStairRamp({
      minX: 20.9,
      maxX: 23.6,
      minZ: 12.0,
      maxZ: 16.4,
      axis: 'z',
      yAtMin: platY,
      yAtMax: 0,
    });

    // 4. WEST ELEVATED GUARD PLATFORM (x: -24.1 .. -20.6, z: -12 .. 12)
    addDeckStructure(-24.1, -20.6, -12, 12, platY, ['W']);
    addStairRamp({
      minX: -23.6,
      maxX: -20.9,
      minZ: -16.4,
      maxZ: -12.0,
      axis: 'z',
      yAtMin: 0,
      yAtMax: platY,
    });
    addStairRamp({
      minX: -23.6,
      maxX: -20.9,
      minZ: 12.0,
      maxZ: 16.4,
      axis: 'z',
      yAtMin: platY,
      yAtMax: 0,
    });

    // 5. TWO TALL CORNER WATCHTOWERS (Northeast & Southwest, y = 4.25m, roofed!)
    const towerY = 4.25;
    const buildWatchtower = (cx: number, cz: number, isNE: boolean) => {
      const minX = cx - 2.6;
      const maxX = cx + 2.6;
      const minZ = cz - 2.6;
      const maxZ = cz + 2.6;
      addDeckStructure(minX, maxX, minZ, maxZ, towerY, isNE ? ['N', 'E'] : ['S', 'W']);

      // Roof posts + pitched corrugated metal roof
      const roofY = towerY + 2.75;
      for (const px of [minX + 0.25, maxX - 0.25]) {
        for (const pz of [minZ + 0.25, maxZ - 0.25]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.75, 0.18), supportMat);
          post.position.set(px, towerY + 1.375, pz);
          post.castShadow = true;
          this.root.add(post);
        }
      }
      const roof = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.16, 5.8), roofMetalMat);
      roof.position.set(cx, roofY, cz);
      roof.rotation.x = isNE ? -0.08 : 0.08;
      roof.castShadow = true;
      roof.receiveShadow = true;
      this.root.add(roof);

      // Hanging watchtower lantern & ammo crate
      const lantern = this.assets.instantiateProp('Lantern_01', { targetHeight: 0.34 });
      if (lantern) {
        lantern.position.set(cx, roofY - 0.45, cz);
        this.root.add(lantern);
      }
      const crate = this.assets.instantiateProp('ammo_box', { scale: 1.4 });
      if (crate) {
        crate.position.set(cx + (isNE ? 1.4 : -1.4), towerY, cz + (isNE ? -1.4 : 1.4));
        this.root.add(crate);
      }

      // Smooth climbable stair ramp connecting the adjacent 2.15m platform deck right up to the 4.25m watchtower!
      if (isNE) {
        // Connect from East Platform North landing (x: 17.4..21.0, z: -20.6..-16.6)
        addDeckStructure(17.4, 20.6, -20.6, -17.6, platY, []);
        addStairRamp({
          minX: 18.0,
          maxX: 20.4,
          minZ: -20.5,
          maxZ: -17.7,
          axis: 'x',
          yAtMin: platY,
          yAtMax: platY,
        });
        // Direct wide ramp from x=14.0..18.2 (y: 2.15 -> 4.25) along z=-22.6..-20.2
        addDeckStructure(13.0, 14.2, -23.6, -20.6, platY, []);
        addStairRamp({
          minX: 14.2,
          maxX: minX + 0.2,
          minZ: -23.2,
          maxZ: -20.4,
          axis: 'x',
          yAtMin: platY,
          yAtMax: towerY,
        });
      } else {
        // Southwest Watchtower ramp from South Platform West end (x: -14.2 -> maxX)
        addDeckStructure(-14.2, -13.0, 20.6, 23.6, platY, []);
        addStairRamp({
          minX: maxX - 0.2,
          maxX: -14.2,
          minZ: 20.4,
          maxZ: 23.2,
          axis: 'x',
          yAtMin: towerY,
          yAtMax: platY,
        });
      }
    };

    buildWatchtower(21.2, -21.2, true); // Northeast Watchtower
    buildWatchtower(-21.2, 21.2, false); // Southwest Watchtower

    // Register 8 Allied AI Defender Perimeter Posts (covering all 4 walls + both watchtowers!)
    this.defenderPosts = [
      {
        id: 'def-n1',
        sector: 'NORTH',
        standPos: new THREE.Vector3(-6.5, platY, -22.6),
        stairTopPos: new THREE.Vector3(-13.2, platY, -22.2),
        stairFootPos: new THREE.Vector3(-18.2, 0, -22.2),
        outwardYaw: Math.PI, // facing -Z (North)
        weaponType: 'rifle',
      },
      {
        id: 'def-n2',
        sector: 'NORTH',
        standPos: new THREE.Vector3(6.5, platY, -22.6),
        stairTopPos: new THREE.Vector3(13.2, platY, -22.2),
        stairFootPos: new THREE.Vector3(18.2, 0, -22.2),
        outwardYaw: Math.PI,
        weaponType: 'machinegun',
      },
      {
        id: 'def-tower-ne',
        sector: 'NORTH',
        standPos: new THREE.Vector3(21.4, towerY, -21.4),
        stairTopPos: new THREE.Vector3(14.0, platY, -21.8),
        stairFootPos: new THREE.Vector3(-18.2, 0, -22.2),
        outwardYaw: -Math.PI * 0.75,
        weaponType: 'rifle',
      },
      {
        id: 'def-e1',
        sector: 'EAST',
        standPos: new THREE.Vector3(22.6, platY, -5.5),
        stairTopPos: new THREE.Vector3(22.2, platY, -12.2),
        stairFootPos: new THREE.Vector3(22.2, 0, -17.2),
        outwardYaw: Math.PI / 2, // facing +X (East)
        weaponType: 'machinegun',
      },
      {
        id: 'def-e2',
        sector: 'EAST',
        standPos: new THREE.Vector3(22.6, platY, 6.0),
        stairTopPos: new THREE.Vector3(22.2, platY, 12.2),
        stairFootPos: new THREE.Vector3(22.2, 0, 17.2),
        outwardYaw: Math.PI / 2,
        weaponType: 'pistol',
      },
      {
        id: 'def-s1',
        sector: 'SOUTH',
        standPos: new THREE.Vector3(6.0, platY, 22.6),
        stairTopPos: new THREE.Vector3(13.2, platY, 22.2),
        stairFootPos: new THREE.Vector3(18.2, 0, 22.2),
        outwardYaw: 0, // facing +Z (South)
        weaponType: 'rifle',
      },
      {
        id: 'def-tower-sw',
        sector: 'SOUTH',
        standPos: new THREE.Vector3(-21.4, towerY, 21.4),
        stairTopPos: new THREE.Vector3(-14.0, platY, 21.8),
        stairFootPos: new THREE.Vector3(18.2, 0, 22.2),
        outwardYaw: -Math.PI * 0.25,
        weaponType: 'rifle',
      },
      {
        id: 'def-w1',
        sector: 'WEST',
        standPos: new THREE.Vector3(-22.6, platY, -4.5),
        stairTopPos: new THREE.Vector3(-22.2, platY, -12.2),
        stairFootPos: new THREE.Vector3(-22.2, 0, -17.2),
        outwardYaw: -Math.PI / 2, // facing -X (West)
        weaponType: 'machinegun',
      },
    ];
  }

  private buildSupplyStations(): void {
    const woodMat = this.assets.createPBRMaterial('brown_planks_03', 3, 2, { roughness: 0.88 });
    const metalMat = this.assets.createPBRMaterial('box_profile_metal_sheet', 3, 2, {
      roughness: 0.68,
      metalness: 0.6,
    });

    // STATION 1: NORTH QUARTERMASTER ARMORY (x = -8.5, z = -12.5)
    const ax = -8.5;
    const az = -12.5;
    const buildCanopy = (cx: number, cz: number, w: number, d: number) => {
      for (const px of [cx - w / 2 + 0.2, cx + w / 2 - 0.2]) {
        for (const pz of [cz - d / 2 + 0.2, cz + d / 2 - 0.2]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.85, 0.18), woodMat);
          post.position.set(px, 1.425, pz);
          post.castShadow = true;
          this.root.add(post);
        }
      }
      const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, 0.14, d + 0.5), metalMat);
      roof.position.set(cx, 2.9, cz);
      roof.rotation.x = 0.07;
      roof.castShadow = true;
      roof.receiveShadow = true;
      this.root.add(roof);
    };

    buildCanopy(ax, az, 5.4, 3.8);

    const place = (id: string, x: number, y: number, z: number, rotY = 0, scale?: number, targetHeight?: number) => {
      const p = this.assets.instantiateProp(id, { scale, targetHeight });
      if (p) {
        p.position.set(x, y, z);
        p.rotation.y = rotY;
        this.root.add(p);
      }
      return p;
    };

    // Armory shelves, crates, displayed rifles & ammo boxes
    place('steel_frame_shelves_01', ax - 1.4, 0, az - 1.15, 0, undefined, 2.2);
    place('WoodenTable_01', ax + 0.35, 0, az + 0.45, 0, 1.15);
    place('old_military_crate', ax - 1.7, 0, az + 0.55, 0.2, 1.15);
    place('wooden_military_crate', ax + 1.8, 0, az - 0.5, -0.35, 1.05);
    place('ammo_box', ax + 0.05, 0.63, az + 0.45, 0.3, 1.35);
    place('ammo_box', ax + 0.42, 0.63, az + 0.38, -0.15, 1.35);
    place('bolt_action_rifle_7_62', ax + 0.85, 0.64, az + 0.48, 0.12, 0.95);
    place('Lantern_01', ax - 0.55, 0.63, az + 0.5, 0, undefined, 0.32);

    const armoryLight = new THREE.PointLight(0xffbe6b, 6.5, 11, 1.8);
    armoryLight.position.set(ax, 2.45, az + 0.4);
    this.root.add(armoryLight);

    this.colliders.push({
      minX: ax - 2.3,
      maxX: ax + 2.3,
      minZ: az - 1.5,
      maxZ: az + 0.95,
      minY: 0,
      maxY: 1.5,
    });

    // STATION 2: SOUTH ORDNANCE & MUNITIONS BENCH (x = 9.0, z = 11.5)
    const ox = 9.0;
    const oz = 11.5;
    buildCanopy(ox, oz, 5.2, 3.8);

    place('WoodenTable_01', ox - 0.25, 0, oz - 0.35, Math.PI, 1.15);
    place('wooden_military_crate', ox + 1.65, 0, oz - 0.2, 0.4, 1.1);
    place('portable_generator', ox - 1.85, 0, oz + 0.35, 0.5, 1.05);
    place('metal_jerrycan_green', ox - 1.3, 0, oz + 0.85, -0.3, 1.0);
    place('vintage_radio_transceiver', ox - 0.72, 0.63, oz - 0.35, 0.15, 0.95);
    place('stick_grenade', ox + 0.1, 0.64, oz - 0.32, 0.5, 0.9);
    place('stick_grenade', ox + 0.28, 0.64, oz - 0.4, -0.4, 0.9);
    place('ammo_box', ox + 0.58, 0.63, oz - 0.35, 0.1, 1.35);
    place('Lantern_01', ox - 0.2, 2.45, oz - 0.3, 0, undefined, 0.32);

    const ordnanceLight = new THREE.PointLight(0xffb45c, 6.5, 11, 1.8);
    ordnanceLight.position.set(ox, 2.4, oz - 0.3);
    this.root.add(ordnanceLight);

    this.colliders.push({
      minX: ox - 2.3,
      maxX: ox + 2.3,
      minZ: oz - 0.95,
      maxZ: oz + 1.4,
      minY: 0,
      maxY: 1.5,
    });

    this.supplyStations = [
      {
        id: 'armory',
        nameKey: 'station.northName',
        hintKey: 'station.northHint',
        waypointKey: 'waypoint.armory',
        position: new THREE.Vector3(ax, 1.2, az + 1.15),
        interactRadius: 3.7,
      },
      {
        id: 'ordnance',
        nameKey: 'station.southName',
        hintKey: 'station.southHint',
        waypointKey: 'waypoint.ordnance',
        position: new THREE.Vector3(ox, 1.2, oz - 1.15),
        interactRadius: 3.7,
      },
    ];
  }

  private buildSleepingQuarters(): void {
    // WEST SLEEPING QUARTERS BUNKHOUSE (center x = -13.5, z = 3.5)
    const bx = -13.5;
    const bz = 3.5;
    const bw = 7.4;
    const bd = 9.2;

    const plankMat = this.assets.createPBRMaterial('brown_planks_03', 4, 4, { roughness: 0.88 });
    const metalRoofMat = this.assets.createPBRMaterial('box_profile_metal_sheet', 4, 4, {
      roughness: 0.72,
      metalness: 0.58,
    });

    // Raised wooden bunkhouse floor (flush enough to step onto effortlessly: 0.12m)
    const floor = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.12, bd), plankMat);
    floor.position.set(bx, 0.06, bz);
    floor.receiveShadow = true;
    floor.userData.surfaceType = 'wood';
    this.root.add(floor);

    // Back wall (West), North wall, South wall — open East doorway/porch facing the central campfire!
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.8, bd), plankMat);
    backWall.position.set(bx - bw / 2 + 0.11, 1.4, bz);
    backWall.castShadow = true;
    backWall.receiveShadow = true;
    this.root.add(backWall);

    const northWall = new THREE.Mesh(new THREE.BoxGeometry(bw, 2.8, 0.22), plankMat);
    northWall.position.set(bx, 1.4, bz - bd / 2 + 0.11);
    northWall.castShadow = true;
    northWall.receiveShadow = true;
    this.root.add(northWall);

    const southWall = new THREE.Mesh(new THREE.BoxGeometry(bw, 2.8, 0.22), plankMat);
    southWall.position.set(bx, 1.4, bz + bd / 2 - 0.11);
    southWall.castShadow = true;
    southWall.receiveShadow = true;
    this.root.add(southWall);

    // Sloped corrugated roof
    const roof = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.8, 0.15, bd + 0.6), metalRoofMat);
    roof.position.set(bx + 0.15, 2.92, bz);
    roof.rotation.z = -0.08;
    roof.castShadow = true;
    roof.receiveShadow = true;
    this.root.add(roof);

    // Wall colliders (leaving East front wide open so player & NPCs can walk inside!)
    this.colliders.push(
      { minX: bx - bw / 2, maxX: bx - bw / 2 + 0.3, minZ: bz - bd / 2, maxZ: bz + bd / 2, minY: 0, maxY: 2.9 },
      { minX: bx - bw / 2, maxX: bx + bw / 2, minZ: bz - bd / 2, maxZ: bz - bd / 2 + 0.3, minY: 0, maxY: 2.9 },
      { minX: bx - bw / 2, maxX: bx + bw / 2, minZ: bz + bd / 2 - 0.3, maxZ: bz + bd / 2, minY: 0, maxY: 2.9 }
    );

    // 3 real Poly Haven bed frames + mattresses/blankets + bedside crates & medical box
    const mattressMat = new THREE.MeshStandardMaterial({
      color: 0x5c6356,
      roughness: 0.92,
      metalness: 0.02,
    });
    const pillowMat = new THREE.MeshStandardMaterial({
      color: 0xb5ada0,
      roughness: 0.88,
    });

    const bedZOffsets = [-2.7, 0.1, 2.8];
    for (const zOff of bedZOffsets) {
      const bedX = bx - 1.75;
      const bedZ = bz + zOff;
      const bed = this.assets.instantiateProp('old_bed_frame', { scale: 1.0 });
      if (bed) {
        bed.position.set(bedX, 0.12, bedZ);
        bed.rotation.y = Math.PI / 2;
        this.root.add(bed);
      }
      // Blanket mattress pad on frame so cots look cozy & lived-in
      const mattress = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.14, 0.84), mattressMat);
      mattress.position.set(bedX, 0.52, bedZ);
      mattress.castShadow = true;
      mattress.receiveShadow = true;
      this.root.add(mattress);

      const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.09, 0.58), pillowMat);
      pillow.position.set(bedX - 0.68, 0.62, bedZ);
      this.root.add(pillow);

      this.bunkBeds.push({
        position: new THREE.Vector3(bedX + 0.1, 0.58, bedZ),
        yaw: Math.PI / 2,
        occupiedBy: null,
      });
    }

    // Barrel stove & medical kit inside sleeping quarters
    const stove = this.assets.instantiateProp('barrel_stove', { scale: 1.0 });
    if (stove) {
      stove.position.set(bx + 1.8, 0.12, bz - 3.1);
      this.root.add(stove);
    }
    const med = this.assets.instantiateProp('medical_box', { scale: 0.95 });
    if (med) {
      med.position.set(bx + 1.9, 0.48, bz + 3.2);
      this.root.add(med);
    }
    const crate = this.assets.instantiateProp('wooden_crate_01', { scale: 1.05 });
    if (crate) {
      crate.position.set(bx + 1.9, 0.12, bz + 3.2);
      this.root.add(crate);
    }
    const bunkLantern = this.assets.instantiateProp('Lantern_01', { targetHeight: 0.34 });
    if (bunkLantern) {
      bunkLantern.position.set(bx + 1.9, 0.48, bz + 2.8);
      this.root.add(bunkLantern);
    }
  }

  private buildCommunalCampfireArea(): void {
    // CENTRAL COMMUNAL CAMPFIRE PLAZA (x = 1.5, z = -0.5)
    const fx = this.firePos.x;
    const fz = this.firePos.z;

    const pit = this.assets.instantiateProp('stone_fire_pit', { scale: 1.2 });
    if (pit) {
      pit.position.set(fx, 0, fz);
      this.root.add(pit);
    }

    // Charred logs & glowing coals inside stone fire pit
    const logMat = this.assets.createPBRMaterial('bark_willow_02', 2, 1, {
      tint: 0x3d2e24,
      roughness: 0.95,
    });
    for (let i = 0; i < 4; i++) {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.085, 0.85, 8), logMat);
      log.position.set(fx, 0.24, fz);
      log.rotation.z = Math.PI / 2 - 0.22;
      log.rotation.y = (i * Math.PI) / 4;
      this.root.add(log);
    }

    // Animated layered volumetric fire tongues
    const flameMat = new THREE.MeshBasicMaterial({
      color: 0xff8c2b,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    for (let i = 0; i < 5; i++) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.22 - i * 0.02, 0.72 + (i % 2) * 0.22, 7), flameMat.clone());
      cone.position.set(
        fx + Math.cos(i * 1.25) * 0.14,
        0.46,
        fz + Math.sin(i * 1.25) * 0.14
      );
      cone.userData.ignoreRaycast = true;
      this.fireFlames.push(cone);
      this.root.add(cone);
    }

    // Rising glowing ember particles
    const emberCount = 36;
    this.emberPositions = new Float32Array(emberCount * 3);
    for (let i = 0; i < emberCount; i++) {
      this.emberPositions[i * 3] = fx + (Math.random() - 0.5) * 0.7;
      this.emberPositions[i * 3 + 1] = 0.3 + Math.random() * 2.4;
      this.emberPositions[i * 3 + 2] = fz + (Math.random() - 0.5) * 0.7;
    }
    const emberGeo = new THREE.BufferGeometry();
    emberGeo.setAttribute('position', new THREE.BufferAttribute(this.emberPositions, 3));
    const emberMat = new THREE.PointsMaterial({
      color: 0xffaa44,
      size: 0.065,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.fireEmbers = new THREE.Points(emberGeo, emberMat);
    this.fireEmbers.userData.ignoreRaycast = true;
    this.root.add(this.fireEmbers);

    this.fireLight = new THREE.PointLight(0xff8f38, 14, 22, 1.45);
    this.fireLight.position.set(fx, 1.15, fz);
    this.fireLight.castShadow = false; // Avoid 6-pass cubemap shadow per frame
    this.root.add(this.fireLight);

    // Ring of realistic seats (Sofa, folding stools, wooden chairs, picnic table)
    const sofa = this.assets.instantiateProp('Sofa_01', { scale: 1.08 });
    if (sofa) {
      sofa.position.set(fx + 2.8, 0, fz - 0.2);
      sofa.rotation.y = -Math.PI / 2;
      this.root.add(sofa);
      this.campfireSeats.push({
        position: new THREE.Vector3(fx + 2.65, 0, fz - 0.2),
        lookAt: new THREE.Vector3(fx, 0.5, fz),
        occupiedBy: null,
      });
    }

    const stoolAngles = [Math.PI * 0.75, Math.PI * 1.15, -Math.PI * 0.55];
    for (const ang of stoolAngles) {
      const sx = fx + Math.cos(ang) * 2.45;
      const sz = fz + Math.sin(ang) * 2.45;
      const stool = this.assets.instantiateProp('folding_wooden_stool', { scale: 1.05 });
      if (stool) {
        stool.position.set(sx, 0, sz);
        stool.rotation.y = -ang;
        this.root.add(stool);
      }
      this.campfireSeats.push({
        position: new THREE.Vector3(sx, 0, sz),
        lookAt: new THREE.Vector3(fx, 0.5, fz),
        occupiedBy: null,
      });
    }

    const picnic = this.assets.instantiateProp('wooden_picnic_table', { scale: 0.95 });
    if (picnic) {
      picnic.position.set(fx + 5.8, 0, fz - 5.2);
      picnic.rotation.y = 0.35;
      this.root.add(picnic);
    }

    // Scattered barrels & crates for rich lived-in cover
    const b1 = this.assets.instantiateProp('Barrel_01', { scale: 1.05 });
    if (b1) {
      b1.position.set(fx - 2.6, 0, fz - 2.4);
      this.root.add(b1);
    }
    const b2 = this.assets.instantiateProp('Barrel_02', { scale: 1.05 });
    if (b2) {
      b2.position.set(fx - 3.25, 0, fz - 2.0);
      this.root.add(b2);
    }

    // Camp walking & socializing waypoints for Survivors & Off-duty Defenders
    this.patrolWaypoints = [
      new THREE.Vector3(-4.2, 0, -9.5), // in front of North Armory
      new THREE.Vector3(6.2, 0, 8.8),   // in front of South Ordnance
      new THREE.Vector3(-8.5, 0, 3.2),  // outside Bunkhouse porch
      new THREE.Vector3(4.5, 0, -4.0),  // near Picnic table
      new THREE.Vector3(-1.5, 0, 2.2),  // south of Campfire
      new THREE.Vector3(0.5, 0, -6.5),  // central road
    ];
  }

  private buildOuterWildernessAndRuins(): void {
    // 1. Multi-story Architectural PBR Abandoned Apartment & Industrial Warehouse Ruins (r = 68..95m)
    const brickMat = this.assets.createPBRMaterial('brick_wall_006', 5, 5, {
      tint: 0x6a5c54,
      roughness: 0.94,
    });
    const concreteMat = this.assets.createPBRMaterial('concrete_layers_02', 4, 4, {
      tint: 0x73706a,
      roughness: 0.92,
    });
    const darkWindowMat = new THREE.MeshStandardMaterial({
      color: 0x101316,
      roughness: 0.35,
      metalness: 0.4,
    });

    const ruinSpecs: Array<{
      x: number;
      z: number;
      rotY: number;
      w: number;
      h: number;
      d: number;
      floors: number;
      isConcrete: boolean;
    }> = [
      { x: -38, z: -74, rotY: 0.18, w: 18, h: 11, d: 11, floors: 3, isConcrete: false },
      { x: 18, z: -80, rotY: -0.22, w: 14, h: 18, d: 12, floors: 5, isConcrete: true },
      { x: 44, z: -72, rotY: -0.5, w: 13, h: 14, d: 10, floors: 4, isConcrete: false },
      { x: 76, z: -18, rotY: -Math.PI / 2 + 0.15, w: 20, h: 10, d: 12, floors: 2, isConcrete: true },
      { x: 78, z: 28, rotY: -Math.PI / 2 - 0.2, w: 15, h: 19, d: 12, floors: 5, isConcrete: false },
      { x: 24, z: 78, rotY: Math.PI - 0.15, w: 19, h: 11, d: 11, floors: 3, isConcrete: true },
      { x: -28, z: 76, rotY: Math.PI + 0.25, w: 14, h: 16, d: 11, floors: 4, isConcrete: false },
      { x: -78, z: 20, rotY: Math.PI / 2 - 0.2, w: 15, h: 18, d: 12, floors: 5, isConcrete: true },
      { x: -76, z: -26, rotY: Math.PI / 2 + 0.18, w: 18, h: 11, d: 11, floors: 3, isConcrete: false },
    ];

    const winGeo = new THREE.PlaneGeometry(1.45, 1.75);

    for (const r of ruinSpecs) {
      const bldg = new THREE.Group();
      const bodyMat = r.isConcrete ? concreteMat : brickMat;
      const body = new THREE.Mesh(new THREE.BoxGeometry(r.w, r.h, r.d), bodyMat);
      body.position.y = r.h / 2;
      body.receiveShadow = true;
      bldg.add(body);

      // Rooftop elevator/HVAC penthouse & concrete parapet cornice
      const cornice = new THREE.Mesh(new THREE.BoxGeometry(r.w + 0.45, 0.4, r.d + 0.45), concreteMat);
      cornice.position.y = r.h + 0.2;
      bldg.add(cornice);

      const penthouse = new THREE.Mesh(new THREE.BoxGeometry(r.w * 0.34, 2.3, r.d * 0.36), concreteMat);
      penthouse.position.set(r.w * 0.16, r.h + 1.15, -0.5);
      bldg.add(penthouse);

      // Recessed dark window bays across front facade facing camp
      const cols = Math.max(3, Math.floor(r.w / 2.8));
      for (let fl = 0; fl < r.floors; fl++) {
        const wy = 2.2 + fl * ((r.h - 2.6) / Math.max(1, r.floors - 0.4));
        for (let c = 0; c < cols; c++) {
          const wx = -r.w * 0.38 + (c / Math.max(1, cols - 1)) * (r.w * 0.76);
          const win = new THREE.Mesh(winGeo, darkWindowMat);
          win.position.set(wx, wy, r.d / 2 + 0.04);
          bldg.add(win);
        }
      }

      bldg.position.set(r.x, 0, r.z);
      bldg.rotation.y = r.rotY;
      this.root.add(bldg);
    }

    // 2. Abandoned Wrecked Cars, Tire Stacks & Moss Boulder Clusters in the outer killing zone (r = 31..58m)
    const carCoords: Array<[number, number, number]> = [
      [-6.5, -36.5, 0.42],
      [29.5, -31.0, -0.85],
      [35.0, 14.5, 1.15],
      [-12.0, 38.0, -0.35],
      [-37.5, -11.0, 2.1],
    ];
    for (const [cx, cz, ry] of carCoords) {
      const car = this.assets.instantiateProp('covered_car', { scale: 1.05 });
      if (car) {
        car.position.set(cx, 0, cz);
        car.rotation.y = ry;
        this.root.add(car);
      }
    }

    let seed = 90210;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let i = 0; i < 14; i++) {
      const ang = (i / 14) * Math.PI * 2 + rand() * 0.25;
      const dist = 30 + rand() * 28;
      const rx = Math.cos(ang) * dist;
      const rz = Math.sin(ang) * dist;
      const propId = i % 3 === 0 ? 'old_tyre' : 'rock_moss_set_01';
      const prop = this.assets.instantiateProp(propId, {
        scale: propId === 'old_tyre' ? 1.25 : 0.85 + rand() * 0.5,
        castShadow: true,
      });
      if (prop) {
        prop.position.set(rx, 0, rz);
        prop.rotation.y = rand() * Math.PI * 2;
        this.root.add(prop);
      }
    }

    // 3. Instanced Blackpine Conifer Forest (PBR normal-mapped bark trunks + multi-tiered alpha-tested evergreen bough fronds!)
    this.buildBlackpineForest(rand);
  }

  private buildBlackpineForest(rand: () => number): void {
    const treeCount = 92;
    const trunkMat = this.assets.createPBRMaterial('bark_willow_02', 1, 5, {
      roughness: 0.94,
      tint: 0x6f5b4b,
    });
    const pineTex = ProceduralPBR.createPineBoughTextures();
    const boughMat = new THREE.MeshStandardMaterial({
      map: pineTex.map,
      normalMap: pineTex.normalMap,
      alphaTest: 0.38,
      side: THREE.DoubleSide,
      roughness: 0.86,
      metalness: 0.02,
    });

    const trunkGeo = new THREE.CylinderGeometry(0.11, 0.32, 10.5, 8);
    trunkGeo.translate(0, 5.25, 0);
    const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
    trunkInst.castShadow = true;
    trunkInst.receiveShadow = true;

    // Build a realistic 18-frond drooping pine bough canopy geometry per tree (zero cones!)
    const frondGeos: THREE.BufferGeometry[] = [];
    const tiers = 5;
    for (let tier = 0; tier < tiers; tier++) {
      const tierY = 3.1 + tier * 1.68;
      const tierSpan = 2.95 - tier * 0.46;
      const frondsInTier = tier < 3 ? 4 : 3;
      for (let f = 0; f < frondsInTier; f++) {
        const yaw = (f / frondsInTier) * Math.PI * 2 + tier * 0.72;
        const plane = new THREE.PlaneGeometry(tierSpan * 1.15, tierSpan * 1.25, 2, 2);
        // Curve frond slightly downward like real heavy conifer boughs
        const pAttr = plane.attributes.position;
        for (let k = 0; k < pAttr.count; k++) {
          const py = pAttr.getY(k);
          const norm = (py + tierSpan * 0.625) / (tierSpan * 1.25); // 0 base -> 1 tip
          pAttr.setZ(k, -norm * norm * 0.38);
        }
        plane.computeVertexNormals();
        // Pivot from trunk outward
        plane.translate(0, (tierSpan * 1.25) / 2, 0);
        plane.rotateX(Math.PI * 0.39 + tier * 0.03);
        plane.rotateY(yaw);
        plane.translate(0, tierY, 0);
        frondGeos.push(plane);
      }
    }

    // Merge frond planes into one single draw-call geometry for all 92 pine trees!
    const mergedBoughGeo = this.mergeSimpleGeometries(frondGeos);
    const boughInst = new THREE.InstancedMesh(mergedBoughGeo, boughMat, treeCount);
    boughInst.castShadow = true;
    boughInst.receiveShadow = true;
    boughInst.userData.ignoreRaycast = true;

    const dummy = new THREE.Object3D();
    let placed = 0;
    let attempts = 0;
    while (placed < treeCount && attempts < 600) {
      attempts++;
      const ang = rand() * Math.PI * 2;
      const dist = 37 + rand() * 58;
      const tx = Math.cos(ang) * dist;
      const tz = Math.sin(ang) * dist;
      // Keep main North/South approach road lanes slightly clearer for dramatic sightlines
      if (Math.abs(tx) < 7.5 && Math.abs(tz) < 58) continue;

      const s = 0.85 + rand() * 0.65;
      dummy.position.set(tx, -0.1, tz);
      dummy.rotation.set((rand() - 0.5) * 0.05, rand() * Math.PI * 2, (rand() - 0.5) * 0.05);
      dummy.scale.set(s, s * (0.92 + rand() * 0.24), s);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(placed, dummy.matrix);
      boughInst.setMatrixAt(placed, dummy.matrix);
      placed++;
    }
    trunkInst.count = placed;
    boughInst.count = placed;
    this.root.add(trunkInst);
    this.root.add(boughInst);
  }

  private mergeSimpleGeometries(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
    let totalVerts = 0;
    let totalIndices = 0;
    for (const g of geos) {
      totalVerts += g.attributes.position.count;
      totalIndices += g.index ? g.index.count : g.attributes.position.count;
    }

    const pos = new Float32Array(totalVerts * 3);
    const norm = new Float32Array(totalVerts * 3);
    const uv = new Float32Array(totalVerts * 2);
    const indices = new Uint16Array(totalIndices);

    let vOffset = 0;
    let iOffset = 0;
    for (const g of geos) {
      const p = g.attributes.position;
      const n = g.attributes.normal;
      const u = g.attributes.uv;
      pos.set(p.array as Float32Array, vOffset * 3);
      norm.set(n.array as Float32Array, vOffset * 3);
      uv.set(u.array as Float32Array, vOffset * 2);

      if (g.index) {
        for (let i = 0; i < g.index.count; i++) {
          indices[iOffset + i] = g.index.getX(i) + vOffset;
        }
        iOffset += g.index.count;
      }
      vOffset += p.count;
      g.dispose();
    }

    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
    out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    out.setIndex(new THREE.BufferAttribute(indices, 1));
    return out;
  }

  /**
   * Computes exact walkable floor height at (x, z) taking into account elevated platforms,
   * watchtowers, and smooth stair ramps without snapping through upper decks from underneath.
   */
  public getFloorHeight(x: number, z: number, currentFootY: number): number {
    let bestY = 0;
    const stepAllowance = 0.62;

    for (const d of this.decks) {
      if (x >= d.minX && x <= d.maxX && z >= d.minZ && z <= d.maxZ) {
        if (d.y <= currentFootY + stepAllowance && d.y > bestY) {
          bestY = d.y;
        }
      }
    }

    for (const r of this.ramps) {
      if (x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ) {
        const t =
          r.axis === 'x'
            ? (x - r.minX) / Math.max(0.001, r.maxX - r.minX)
            : (z - r.minZ) / Math.max(0.001, r.maxZ - r.minZ);
        const clampedT = Math.max(0, Math.min(1, t));
        const ry = r.yAtMin + (r.yAtMax - r.yAtMin) * clampedT;
        if (ry <= currentFootY + stepAllowance && ry > bestY) {
          bestY = ry;
        }
      }
    }

    return bestY;
  }

  /**
   * Resolves horizontal capsule/cylinder collision against camp walls, parapets, and stations.
   */
  public resolveHorizontalCollision(pos: THREE.Vector3, radius: number, footY: number): void {
    // Keep player inside fortified compound bounds
    const maxBound = 23.75;
    pos.x = Math.max(-maxBound, Math.min(maxBound, pos.x));
    pos.z = Math.max(-maxBound, Math.min(maxBound, pos.z));

    const bodyMinY = footY + 0.25;
    const bodyMaxY = footY + 1.72;

    for (const box of this.colliders) {
      if (bodyMaxY <= box.minY || bodyMinY >= box.maxY) continue;

      const closestX = Math.max(box.minX, Math.min(pos.x, box.maxX));
      const closestZ = Math.max(box.minZ, Math.min(pos.z, box.maxZ));
      const dx = pos.x - closestX;
      const dz = pos.z - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < radius * radius) {
        const dist = Math.sqrt(distSq);
        if (dist > 0.0001) {
          const push = radius - dist;
          pos.x += (dx / dist) * push;
          pos.z += (dz / dist) * push;
        } else {
          // Inside AABB center fallback
          const penLeft = Math.abs(pos.x - box.minX);
          const penRight = Math.abs(box.maxX - pos.x);
          const penTop = Math.abs(pos.z - box.minZ);
          const penBot = Math.abs(box.maxZ - pos.z);
          const minPen = Math.min(penLeft, penRight, penTop, penBot);
          if (minPen === penLeft) pos.x = box.minX - radius;
          else if (minPen === penRight) pos.x = box.maxX + radius;
          else if (minPen === penTop) pos.z = box.minZ - radius;
          else pos.z = box.maxZ + radius;
        }
      }
    }
  }

  public update(dt: number, elapsed: number, cameraQuat: THREE.Quaternion): void {
    // Sync viewmodel directional sun into camera-local space so weapon metal reflections track world sun!
    const invCam = cameraQuat.clone().invert();
    this.vmSunLight.position.copy(this.sunLight.position).applyQuaternion(invCam);

    // Organic campfire flicker & rising embers
    const flicker =
      11.5 +
      Math.sin(elapsed * 11.3) * 1.4 +
      Math.sin(elapsed * 23.7 + 1.1) * 0.85 +
      Math.cos(elapsed * 7.1) * 0.9;
    this.fireLight.intensity = flicker;

    for (let i = 0; i < this.fireFlames.length; i++) {
      const f = this.fireFlames[i];
      const s = 0.88 + Math.sin(elapsed * (9 + i * 2.3) + i) * 0.18;
      f.scale.set(1 + Math.cos(elapsed * 8 + i) * 0.1, s, 1 + Math.sin(elapsed * 7 + i) * 0.1);
      f.rotation.y = elapsed * (1.2 + i * 0.3);
    }

    if (this.fireEmbers) {
      const arr = this.emberPositions;
      for (let i = 0; i < arr.length / 3; i++) {
        arr[i * 3 + 1] += dt * (0.75 + (i % 5) * 0.18);
        arr[i * 3] += Math.sin(elapsed * 3 + i) * dt * 0.22;
        if (arr[i * 3 + 1] > 3.2) {
          arr[i * 3] = this.firePos.x + (Math.random() - 0.5) * 0.65;
          arr[i * 3 + 1] = 0.28;
          arr[i * 3 + 2] = this.firePos.z + (Math.random() - 0.5) * 0.65;
        }
      }
      this.fireEmbers.geometry.attributes.position.needsUpdate = true;
    }
  }
}
