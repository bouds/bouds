import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { ProceduralPBR } from './ProceduralPBR';

export interface ManifestData {
  version: string;
  hdri: Record<string, string>;
  textures: Record<
    string,
    {
      albedo?: string;
      normal?: string;
      arm?: string;
      roughness?: string;
    }
  >;
  models: Record<string, string>;
  characters: {
    soldier: string;
    survivor_female: string;
    survivor_male: string;
    zombie: {
      model: string;
      albedo: string;
      normal: string;
    };
  };
  weapons: {
    pistol: { model: string };
    rifle: {
      model: string;
      albedo: string;
      normal: string;
      roughness: string;
      metallic: string;
    };
    machinegun: {
      model: string;
      albedo: string;
      normal: string;
      roughness: string;
      metallic: string;
    };
    grenade: { model: string };
  };
  audio: Record<string, string>;
}

export interface CharacterBundle {
  root: THREE.Group;
  animations: THREE.AnimationClip[];
}

export class AssetManager {
  public manifest!: ManifestData;
  private gltfLoader = new GLTFLoader();
  private texLoader = new THREE.TextureLoader();
  private rgbeLoader = new RGBELoader();

  private gltfCache = new Map<string, GLTF>();
  private texSetCache = new Map<
    string,
    {
      albedo?: THREE.Texture;
      normal?: THREE.Texture;
      arm?: THREE.Texture;
      roughness?: THREE.Texture;
    }
  >();
  private rawTexCache = new Map<string, THREE.Texture>();
  private pbrMatCache = new Map<string, THREE.MeshStandardMaterial>();
  private zombieMatCache = new Map<string, THREE.MeshStandardMaterial>();
  private weaponMatCache = new Map<string, THREE.MeshStandardMaterial>();
  private audioBuffers = new Map<string, AudioBuffer>();
  public envTexture: THREE.Texture | null = null;
  public skyBackground: THREE.Texture | null = null;
  private maxAnisotropy = 4;

  public async loadAll(
    renderer: THREE.WebGLRenderer,
    audioCtx: AudioContext | null,
    onProgress?: (fraction: number, label: string) => void
  ): Promise<void> {
    this.maxAnisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

    const resp = await fetch('/assets/manifest.json');
    this.manifest = (await resp.json()) as ManifestData;

    const tasks: Array<{ label: string; run: () => Promise<void> }> = [];

    // 1. HDRI Sky & PMREM Environment
    if (this.manifest.hdri?.sunset) {
      tasks.push({
        label: 'HDRI Sunset Sky',
        run: async () => {
          try {
            const hdrTex = await this.rgbeLoader.loadAsync(this.manifest.hdri.sunset);
            hdrTex.mapping = THREE.EquirectangularReflectionMapping;
            const pmrem = new THREE.PMREMGenerator(renderer);
            pmrem.compileEquirectangularShader();
            this.envTexture = pmrem.fromEquirectangular(hdrTex).texture;
            this.skyBackground = hdrTex;
            pmrem.dispose();
          } catch (err) {
            console.warn('[AssetManager] HDRI fallback triggered:', err);
          }
        },
      });
    }

    // 2. PBR Environment Texture Sets
    for (const [id, paths] of Object.entries(this.manifest.textures)) {
      tasks.push({
        label: `PBR Material: ${id}`,
        run: async () => {
          const entry: {
            albedo?: THREE.Texture;
            normal?: THREE.Texture;
            arm?: THREE.Texture;
            roughness?: THREE.Texture;
          } = {};
          const loadMap = async (url: string | undefined, srgb: boolean) => {
            if (!url) return undefined;
            const t = await this.texLoader.loadAsync(url);
            t.wrapS = THREE.RepeatWrapping;
            t.wrapT = THREE.RepeatWrapping;
            t.anisotropy = this.maxAnisotropy;
            t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
            return t;
          };
          const [albedo, normal, arm, roughness] = await Promise.all([
            loadMap(paths.albedo, true),
            loadMap(paths.normal, false),
            loadMap(paths.arm, false),
            loadMap(paths.roughness, false),
          ]);
          entry.albedo = albedo;
          entry.normal = normal;
          entry.arm = arm;
          entry.roughness = roughness;
          this.texSetCache.set(id, entry);
        },
      });
    }

    // 3. Poly Haven 3D Models
    for (const [id, url] of Object.entries(this.manifest.models)) {
      tasks.push({
        label: `3D Model: ${id}`,
        run: async () => {
          await this.loadGLTF(id, url);
        },
      });
    }

    // 4. Rigged Characters & Zombie + 2K Zombie PBR Maps
    tasks.push({
      label: 'Allied Defender Rig',
      run: async () => {
        await this.loadGLTF('char_soldier', this.manifest.characters.soldier);
      },
    });
    tasks.push({
      label: 'Survivor Female Rig',
      run: async () => {
        await this.loadGLTF('char_survivor_female', this.manifest.characters.survivor_female);
      },
    });
    tasks.push({
      label: 'Survivor Male Rig',
      run: async () => {
        await this.loadGLTF('char_survivor_male', this.manifest.characters.survivor_male);
      },
    });
    tasks.push({
      label: 'Zombie Rig & 2K PBR Skin',
      run: async () => {
        await Promise.all([
          this.loadGLTF('char_zombie', this.manifest.characters.zombie.model),
          this.loadGLBTexture('zombie_albedo', this.manifest.characters.zombie.albedo, true),
          this.loadGLBTexture('zombie_normal', this.manifest.characters.zombie.normal, false),
        ]);
      },
    });

    // 5. Tactical Automatic Weapons + 1K PBR Maps
    tasks.push({
      label: 'M4A1 Tactical Carbine PBR',
      run: async () => {
        const w = this.manifest.weapons.rifle;
        await Promise.all([
          this.loadGLTF('weapon_rifle', w.model),
          this.loadGLBTexture('m4_albedo', w.albedo, true),
          this.loadGLBTexture('m4_normal', w.normal, false),
          this.loadGLBTexture('m4_roughness', w.roughness, false),
          this.loadGLBTexture('m4_metallic', w.metallic, false),
        ]);
      },
    });
    tasks.push({
      label: 'RPK-47 Squad Automatic PBR',
      run: async () => {
        const w = this.manifest.weapons.machinegun;
        await Promise.all([
          this.loadGLTF('weapon_machinegun', w.model),
          this.loadGLBTexture('ak_albedo', w.albedo, true),
          this.loadGLBTexture('ak_normal', w.normal, false),
          this.loadGLBTexture('ak_roughness', w.roughness, false),
          this.loadGLBTexture('ak_metallic', w.metallic, false),
        ]);
      },
    });

    // 6. Spatial Audio Buffers
    if (audioCtx) {
      for (const [id, url] of Object.entries(this.manifest.audio)) {
        tasks.push({
          label: `Audio: ${id}`,
          run: async () => {
            try {
              const r = await fetch(url);
              const arr = await r.arrayBuffer();
              const buf = await audioCtx.decodeAudioData(arr);
              this.audioBuffers.set(id, buf);
            } catch (err) {
              console.warn(`[AssetManager] Audio decode warning for ${id}:`, err);
            }
          },
        });
      }
    }

    // Execute in concurrent batches of 8 for rapid streaming with smooth progress reporting
    let completed = 0;
    const total = tasks.length;
    const concurrency = 8;
    let cursor = 0;

    const worker = async () => {
      while (cursor < total) {
        const idx = cursor++;
        const task = tasks[idx];
        try {
          await task.run();
        } catch (err) {
          console.warn(`[AssetManager] Task failed (${task.label}):`, err);
        }
        completed++;
        onProgress?.(completed / total, task.label);
      }
    };

    await Promise.all(Array.from({ length: concurrency }, () => worker()));
  }

  private async loadGLTF(key: string, url: string): Promise<void> {
    if (!url) return;
    const gltf = await this.gltfLoader.loadAsync(url);
    gltf.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const m of mats) {
          const std = m as THREE.MeshStandardMaterial;
          if (std.map) std.map.anisotropy = this.maxAnisotropy;
          if (std.normalMap) std.normalMap.anisotropy = this.maxAnisotropy;
        }
      }
    });
    this.gltfCache.set(key, gltf);
  }

  private async loadGLBTexture(key: string, url: string, srgb: boolean): Promise<void> {
    if (!url) return;
    const tex = await this.texLoader.loadAsync(url);
    tex.flipY = false; // glTF 2.0 UV convention
    tex.anisotropy = this.maxAnisotropy;
    tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    this.rawTexCache.set(key, tex);
  }

  public getAudioBuffer(key: string): AudioBuffer | undefined {
    return this.audioBuffers.get(key);
  }

  /**
   * Creates a tiled PBR MeshStandardMaterial from a loaded Poly Haven texture set
   * (with graceful procedural fallback if offline/missing).
   */
  public createPBRMaterial(
    id: string,
    repeatX = 1,
    repeatY = 1,
    opts?: {
      tint?: number;
      roughness?: number;
      metalness?: number;
      normalScale?: number;
    }
  ): THREE.MeshStandardMaterial {
    const cacheKey = `${id}_${repeatX}_${repeatY}_${opts?.tint ?? 'w'}_${opts?.roughness ?? 'd'}_${opts?.metalness ?? 'd'}`;
    const cached = this.pbrMatCache.get(cacheKey);
    if (cached) return cached;

    const set = this.texSetCache.get(id);
    if (!set || !set.albedo) {
      return ProceduralPBR.createFallbackPBRMaterial(
        opts?.tint ?? 0x55524c,
        opts?.roughness ?? 0.85,
        opts?.metalness ?? 0.1
      );
    }

    const cloneRepeat = (t?: THREE.Texture) => {
      if (!t) return undefined;
      if (repeatX === 1 && repeatY === 1) return t;
      const c = t.clone();
      c.wrapS = THREE.RepeatWrapping;
      c.wrapT = THREE.RepeatWrapping;
      c.repeat.set(repeatX, repeatY);
      return c;
    };

    const map = cloneRepeat(set.albedo);
    const normalMap = cloneRepeat(set.normal);
    const arm = cloneRepeat(set.arm);
    const rough = cloneRepeat(set.roughness);

    const mat = new THREE.MeshStandardMaterial({
      color: opts?.tint ?? 0xffffff,
      map,
      normalMap,
      aoMap: arm,
      aoMapIntensity: 0.85,
      roughnessMap: arm ?? rough,
      metalnessMap: arm,
      roughness: opts?.roughness ?? 1.0,
      metalness: opts?.metalness ?? (arm ? 1.0 : 0.06),
    });

    if (normalMap && opts?.normalScale !== undefined) {
      mat.normalScale.set(opts.normalScale, opts.normalScale);
    }
    this.pbrMatCache.set(cacheKey, mat);
    return mat;
  }

  /**
   * Instantiates a Poly Haven 3D prop grounded cleanly at local y = 0 and centered in X/Z.
   */
  public instantiateProp(
    id: string,
    opts?: { targetHeight?: number; scale?: number; castShadow?: boolean; receiveShadow?: boolean }
  ): THREE.Group | null {
    const gltf = this.gltfCache.get(id);
    if (!gltf) return null;

    const clone = gltf.scene.clone(true);
    clone.updateMatrixWorld(true);

    const box = new THREE.Box3().setFromObject(clone);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    let s = opts?.scale ?? 1.0;
    if (opts?.targetHeight && size.y > 0.0001) {
      s = opts.targetHeight / size.y;
    }

    const wrapper = new THREE.Group();
    clone.scale.multiplyScalar(s);
    clone.updateMatrixWorld(true);

    const scaledBox = new THREE.Box3().setFromObject(clone);
    const scaledCenter = new THREE.Vector3();
    scaledBox.getCenter(scaledCenter);

    clone.position.x -= scaledCenter.x;
    clone.position.z -= scaledCenter.z;
    clone.position.y -= scaledBox.min.y;

    if (opts?.castShadow !== undefined || opts?.receiveShadow !== undefined) {
      clone.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) {
          if (opts.castShadow !== undefined) o.castShadow = opts.castShadow;
          if (opts.receiveShadow !== undefined) o.receiveShadow = opts.receiveShadow;
        }
      });
    }

    wrapper.add(clone);
    return wrapper;
  }

  /**
   * Instantiates a calibrated PBR firearm or grenade oriented with muzzle toward -Z,
   * top rail toward +Y, and animated mechanical sub-parts exposed in userData.parts.
   */
  public instantiateWeapon(type: 'pistol' | 'rifle' | 'machinegun' | 'grenade'): THREE.Group {
    const root = new THREE.Group();
    root.userData.parts = {};

    if (type === 'pistol') {
      const gltf = this.gltfCache.get('service_pistol');
      if (gltf) {
        const model = gltf.scene.clone(true);
        // Remove Poly Haven showcase duplicate (_b) and loose ammo props
        const toRemove: THREE.Object3D[] = [];
        model.traverse((n) => {
          if (
            n.name.endsWith('_b') ||
            n.name.includes('magazine_empty') ||
            n.name.includes('bullet')
          ) {
            toRemove.push(n);
          }
        });
        toRemove.forEach((n) => n.parent?.remove(n));

        const mag = model.getObjectByName('service_pistol_magazine_loaded');
        if (mag) {
          mag.position.x = 0.012;
          mag.position.y = 0.0;
        }
        const slide = model.getObjectByName('service_pistol_slide_a');
        const hammer = model.getObjectByName('service_pistol_hammer_a');
        const trigger = model.getObjectByName('service_pistol_trigger_a');

        // Native +X is muzzle, +Y is up -> rotate +90° around Y so muzzle points down -Z
        model.rotation.y = Math.PI / 2;
        model.scale.setScalar(1.05);
        root.add(model);
        root.userData.parts = {
          slide,
          slideRestX: slide?.position.x ?? 0.0302,
          hammer,
          trigger,
          magazine: mag,
          magRestPos: mag ? mag.position.clone() : new THREE.Vector3(),
        };
      }
      return root;
    }

    if (type === 'rifle') {
      const gltf = this.gltfCache.get('weapon_rifle');
      if (gltf) {
        const model = gltf.scene.clone(true);
        let mat = this.weaponMatCache.get('rifle');
        if (!mat) {
          mat = new THREE.MeshStandardMaterial({
            map: this.rawTexCache.get('m4_albedo') ?? null,
            normalMap: this.rawTexCache.get('m4_normal') ?? null,
            roughnessMap: this.rawTexCache.get('m4_roughness') ?? null,
            metalnessMap: this.rawTexCache.get('m4_metallic') ?? null,
            roughness: 1.0,
            metalness: 1.0,
          });
          this.weaponMatCache.set('rifle', mat);
        }
        model.traverse((o) => {
          if ((o as THREE.Mesh).isMesh) {
            (o as THREE.Mesh).material = mat;
          }
        });

        // Native M4A1 root already maps barrel -> -Z and top sight -> +Y!
        model.scale.setScalar(1.38);
        root.add(model);

        const mag = model.getObjectByName('Magazine');
        const charging = model.getObjectByName('Charging_Handle');
        const trigger = model.getObjectByName('Trigger');
        root.userData.parts = {
          magazine: mag,
          magRestPos: mag ? mag.position.clone() : new THREE.Vector3(),
          chargingHandle: charging,
          chargingRestPos: charging ? charging.position.clone() : new THREE.Vector3(),
          trigger,
        };
      }
      return root;
    }

    if (type === 'machinegun') {
      const gltf = this.gltfCache.get('weapon_machinegun');
      if (gltf) {
        const model = gltf.scene.clone(true);
        let mat = this.weaponMatCache.get('machinegun');
        if (!mat) {
          mat = new THREE.MeshStandardMaterial({
            map: this.rawTexCache.get('ak_albedo') ?? null,
            normalMap: this.rawTexCache.get('ak_normal') ?? null,
            roughnessMap: this.rawTexCache.get('ak_roughness') ?? null,
            metalnessMap: this.rawTexCache.get('ak_metallic') ?? null,
            roughness: 1.0,
            metalness: 1.0,
          });
          mat.normalScale.set(1, -1);
          this.weaponMatCache.set('machinegun', mat);
        }

        model.traverse((o) => {
          if ((o as THREE.Mesh).isMesh) {
            (o as THREE.Mesh).material = mat;
          }
        });

        // Center & scale heavy squad automatic cleanly
        model.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(model);
        const center = new THREE.Vector3();
        box.getCenter(center);
        model.position.sub(center);

        const holder = new THREE.Group();
        holder.add(model);
        holder.scale.setScalar(1.08);
        root.add(holder);

        const mag = model.getObjectByName('Magazine');
        const bolt = model.getObjectByName('Ejection_Port');
        const trigger = model.getObjectByName('Trigger');
        root.userData.parts = {
          magazine: mag,
          magRestPos: mag ? mag.position.clone() : new THREE.Vector3(),
          bolt,
          boltRestPos: bolt ? bolt.position.clone() : new THREE.Vector3(),
          trigger,
        };
      }
      return root;
    }

    // Grenade
    const gGltf = this.gltfCache.get('stick_grenade');
    if (gGltf) {
      const model = gGltf.scene.clone(true);
      model.scale.setScalar(0.82);
      root.add(model);
    }
    return root;
  }

  /**
   * Clones a rigged human character (Soldier, Female Survivor, or Male Survivor)
   * with independent SkinnedMesh skeleton and optional uniform/clothing tint variation.
   */
  public instantiateCharacter(
    kind: 'soldier' | 'survivor_female' | 'survivor_male',
    outfitTint?: number
  ): CharacterBundle | null {
    const key = `char_${kind}`;
    const gltf = this.gltfCache.get(key);
    if (!gltf) return null;

    const cloned = SkeletonUtils.clone(gltf.scene) as THREE.Group;
    cloned.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        const mesh = o as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.frustumCulled = false;
        if (outfitTint !== undefined && mesh.material) {
          const clonedMat = (mesh.material as THREE.MeshStandardMaterial).clone();
          // Subtle color variation while preserving skin/visor realism
          if (!clonedMat.name.toLowerCase().includes('skin') && !clonedMat.name.toLowerCase().includes('head')) {
            clonedMat.color.multiply(new THREE.Color(outfitTint));
          }
          mesh.material = clonedMat;
        }
      }
    });

    // Soldier.glb faces -Z natively while Michelle/ReadyPlayer face +Z; normalize all to face +Z
    const wrapper = new THREE.Group();
    if (kind === 'soldier') {
      cloned.rotation.y = Math.PI;
    }
    wrapper.add(cloned);

    // Also include Soldier's locomotion clips for retargeting if needed
    const soldierAnims = this.gltfCache.get('char_soldier')?.animations ?? [];
    const clips = gltf.animations.length > 0 ? gltf.animations : soldierAnims;

    return {
      root: wrapper,
      animations: clips,
    };
  }

  /**
   * Clones the rigged 2K PBR normal-mapped zombie with LOD management and headshot decapitation nodes.
   */
  public instantiateZombie(variant: 'shambler' | 'runner' | 'brute'): {
    root: THREE.Group;
    animations: THREE.AnimationClip[];
    headMesh: THREE.Object3D | null;
    stumpMesh: THREE.Object3D | null;
    material: THREE.MeshStandardMaterial;
  } | null {
    const gltf = this.gltfCache.get('char_zombie');
    if (!gltf) return null;

    const cloned = SkeletonUtils.clone(gltf.scene) as THREE.Group;

    let mat = this.zombieMatCache.get(variant);
    if (!mat) {
      const tint =
        variant === 'runner'
          ? 0xd9c2bc
          : variant === 'brute'
            ? 0x8d9484
            : 0xc2c8bc;

      mat = new THREE.MeshStandardMaterial({
        color: tint,
        map: this.rawTexCache.get('zombie_albedo') ?? null,
        normalMap: this.rawTexCache.get('zombie_normal') ?? null,
        roughness: variant === 'runner' ? 0.64 : 0.78,
        metalness: 0.04,
      });
      mat.normalScale.set(1.15, 1.15);
      this.zombieMatCache.set(variant, mat);
    }

    let headMesh: THREE.Object3D | null = null;
    let stumpMesh: THREE.Object3D | null = null;
    const toStrip: THREE.Object3D[] = [];

    cloned.traverse((o) => {
      const nm = o.name;
      if (
        nm === 'Body_LOD_2' ||
        nm === 'Body_LOD_3' ||
        nm === 'Head_LOD_2' ||
        nm === 'Head_LOD_3' ||
        nm === 'Neck_Stump_LOD_2' ||
        nm === 'Neck_Stump_LOD_3'
      ) {
        toStrip.push(o);
        return;
      }
      if ((o as THREE.Mesh).isMesh) {
        const mesh = o as THREE.Mesh;
        mesh.material = mat!;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.frustumCulled = false;
      }
      if (nm === 'Neck_Stump_LOD_1') {
        o.visible = false;
        stumpMesh = o;
      }
      if (nm === 'Head_LOD_1') headMesh = o;
    });
    toStrip.forEach((n) => n.parent?.remove(n));

    const wrapper = new THREE.Group();
    const scale = variant === 'brute' ? 1.16 : variant === 'runner' ? 0.97 : 1.02;
    wrapper.scale.setScalar(scale);
    wrapper.add(cloned);

    return {
      root: wrapper,
      animations: gltf.animations,
      headMesh,
      stumpMesh,
      material: mat,
    };
  }
}
