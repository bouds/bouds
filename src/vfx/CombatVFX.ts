import * as THREE from 'three';
import { ProceduralPBR } from '../assets/ProceduralPBR';

interface PuffParticle {
  sprite: THREE.Sprite;
  vel: THREE.Vector3;
  age: number;
  maxAge: number;
  startScale: number;
  endScale: number;
  startOpacity: number;
  gravity: number;
}

interface SparkParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  age: number;
  maxAge: number;
  gravity: number;
  spin: THREE.Vector3;
}

interface TracerBeam {
  line: THREE.Mesh;
  age: number;
  maxAge: number;
}

interface DynamicFlashLight {
  light: THREE.PointLight;
  age: number;
  maxAge: number;
  peakIntensity: number;
}

export class CombatVFX {
  private smokeTex: THREE.CanvasTexture;
  private flashTex: THREE.CanvasTexture;

  private puffs: PuffParticle[] = [];
  private sparks: SparkParticle[] = [];
  private tracers: TracerBeam[] = [];
  private flashes: DynamicFlashLight[] = [];

  private sparkGeo = new THREE.BoxGeometry(0.025, 0.025, 0.09);
  private brassGeo = new THREE.CylinderGeometry(0.006, 0.006, 0.026, 6);
  private brassMat = new THREE.MeshStandardMaterial({
    color: 0xd9a84e,
    roughness: 0.28,
    metalness: 0.92,
  });

  constructor(private scene: THREE.Scene) {
    this.smokeTex = ProceduralPBR.createSoftSmokeTexture();
    this.flashTex = ProceduralPBR.createMuzzleFlashTexture();
    this.brassGeo.rotateX(Math.PI / 2);
  }

  public getMuzzleFlashTexture(): THREE.CanvasTexture {
    return this.flashTex;
  }

  /**
   * World-space muzzle flash + smoke wisp + dynamic flash light (used by Allied Defenders & world lights).
   */
  public spawnWorldMuzzleFlash(pos: THREE.Vector3, dir: THREE.Vector3, scale = 0.42): void {
    const mat = new THREE.SpriteMaterial({
      map: this.flashTex,
      color: 0xffd28a,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      transparent: true,
      opacity: 0.95,
      rotation: Math.random() * Math.PI * 2,
    });
    const sp = new THREE.Sprite(mat);
    sp.position.copy(pos).addScaledVector(dir, 0.12);
    sp.scale.setScalar(scale);
    this.scene.add(sp);

    this.puffs.push({
      sprite: sp,
      vel: dir.clone().multiplyScalar(0.8),
      age: 0,
      maxAge: 0.055,
      startScale: scale,
      endScale: scale * 1.35,
      startOpacity: 0.95,
      gravity: 0,
    });

    // Subtle gunsmoke wisp
    this.spawnSmokePuff(
      pos.clone().addScaledVector(dir, 0.22),
      new THREE.Vector3((Math.random() - 0.5) * 0.3, 0.45 + Math.random() * 0.3, (Math.random() - 0.5) * 0.3),
      0xc8c2b8,
      0.16,
      0.62,
      0.22,
      0.55
    );

    const light = new THREE.PointLight(0xffaa48, 8.5, 11, 1.8);
    light.position.copy(pos);
    this.scene.add(light);
    this.flashes.push({ light, age: 0, maxAge: 0.06, peakIntensity: 8.5 });
  }

  /**
   * Brief world-space dynamic muzzle point light when the player fires in first-person.
   */
  public spawnPlayerMuzzleLight(worldPos: THREE.Vector3, intensity = 11): void {
    const light = new THREE.PointLight(0xffb255, intensity, 14, 1.7);
    light.position.copy(worldPos);
    this.scene.add(light);
    this.flashes.push({ light, age: 0, maxAge: 0.055, peakIntensity: intensity });
  }

  /**
   * Ejects a physical spinning brass shell casing into world space.
   */
  public spawnBrassCasing(pos: THREE.Vector3, rightDir: THREE.Vector3): void {
    const mesh = new THREE.Mesh(this.brassGeo, this.brassMat);
    mesh.position.copy(pos);
    this.scene.add(mesh);

    const vel = rightDir
      .clone()
      .multiplyScalar(1.8 + Math.random() * 1.1)
      .add(new THREE.Vector3(0, 1.4 + Math.random() * 0.8, 0));

    this.sparks.push({
      mesh,
      vel,
      age: 0,
      maxAge: 0.85,
      gravity: 9.8,
      spin: new THREE.Vector3(16, 22, 14),
    });
  }

  /**
   * Hot ballistic tracer streak from muzzle to impact point.
   */
  public spawnTracer(start: THREE.Vector3, end: THREE.Vector3, colorHex = 0xffcf78): void {
    const dist = start.distanceTo(end);
    if (dist < 1.2) return;

    const tracerLen = Math.min(dist * 0.55, 11.0);
    const dir = end.clone().sub(start).normalize();
    const mid = start.clone().addScaledVector(dir, Math.min(dist * 0.55, 4.5 + tracerLen * 0.5));

    const geo = new THREE.CylinderGeometry(0.011, 0.004, tracerLen, 4);
    geo.rotateX(Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(mid);
    mesh.lookAt(end);
    this.scene.add(mesh);

    this.tracers.push({ line: mesh, age: 0, maxAge: 0.065 });
  }

  /**
   * Surface-reactive bullet impacts: blood mist, headshot burst, concrete dust, metal sparks, wood splinters.
   */
  public spawnBulletImpact(
    pos: THREE.Vector3,
    normal: THREE.Vector3,
    surface: 'flesh' | 'headshot' | 'concrete' | 'metal' | 'wood' | 'dirt'
  ): void {
    if (surface === 'flesh' || surface === 'headshot') {
      const count = surface === 'headshot' ? 5 : 2;
      for (let i = 0; i < count; i++) {
        const vel = normal
          .clone()
          .multiplyScalar(0.8 + Math.random() * 1.4)
          .add(
            new THREE.Vector3(
              (Math.random() - 0.5) * 1.6,
              0.4 + Math.random() * 1.2,
              (Math.random() - 0.5) * 1.6
            )
          );
        this.spawnSmokePuff(
          pos,
          vel,
          surface === 'headshot' ? 0x6b0b0b : 0x540e0e,
          0.22,
          surface === 'headshot' ? 1.05 : 0.68,
          0.72,
          0.45
        );
      }

      // Crimson droplets
      const dropCount = surface === 'headshot' ? 10 : 4;
      const dropMat = new THREE.MeshBasicMaterial({ color: 0x5e0909 });
      for (let i = 0; i < dropCount; i++) {
        const m = new THREE.Mesh(this.sparkGeo, dropMat);
        m.scale.set(0.7, 0.7, 0.5);
        m.position.copy(pos);
        this.scene.add(m);
        this.sparks.push({
          mesh: m,
          vel: new THREE.Vector3(
            (Math.random() - 0.5) * 3.8,
            1.1 + Math.random() * 2.5,
            (Math.random() - 0.5) * 3.8
          ),
          age: 0,
          maxAge: 0.45,
          gravity: 11,
          spin: new THREE.Vector3(6, 6, 6),
        });
      }
      return;
    }

    // Environmental impacts (concrete, dirt, wood, metal)
    const dustColor =
      surface === 'dirt'
        ? 0x6e5b47
        : surface === 'wood'
          ? 0x8f7150
          : surface === 'metal'
            ? 0xa49f98
            : 0x99958e;

    for (let i = 0; i < 2; i++) {
      const vel = normal
        .clone()
        .multiplyScalar(0.9 + Math.random() * 1.2)
        .add(new THREE.Vector3((Math.random() - 0.5) * 0.9, 0.5 + Math.random() * 0.7, (Math.random() - 0.5) * 0.9));
      this.spawnSmokePuff(pos, vel, dustColor, 0.18, 0.85, 0.45, 0.65);
    }

    // Ricochet sparks or debris chips
    const chipCount = surface === 'metal' ? 7 : 4;
    const chipMat = new THREE.MeshBasicMaterial({
      color: surface === 'metal' ? 0xffbb55 : dustColor,
    });
    for (let i = 0; i < chipCount; i++) {
      const m = new THREE.Mesh(this.sparkGeo, chipMat);
      if (surface !== 'metal') m.scale.set(0.8, 0.8, 0.4);
      m.position.copy(pos);
      this.scene.add(m);
      const vel = normal
        .clone()
        .multiplyScalar(2.4 + Math.random() * 3.6)
        .add(
          new THREE.Vector3(
            (Math.random() - 0.5) * 4.2,
            1.0 + Math.random() * 2.8,
            (Math.random() - 0.5) * 4.2
          )
        );
      this.sparks.push({
        mesh: m,
        vel,
        age: 0,
        maxAge: surface === 'metal' ? 0.28 : 0.42,
        gravity: 12,
        spin: new THREE.Vector3(12, 9, 15),
      });
    }
  }

  /**
   * Full cinematic fragmentation grenade explosion: blinding flash, fireball core,
   * billowing smoke column, and glowing shrapnel embers!
   */
  public spawnExplosion(pos: THREE.Vector3): void {
    // 1. High-intensity explosion point light
    const blastLight = new THREE.PointLight(0xff9c3b, 48, 34, 1.5);
    blastLight.position.copy(pos).add(new THREE.Vector3(0, 0.8, 0));
    this.scene.add(blastLight);
    this.flashes.push({ light: blastLight, age: 0, maxAge: 0.36, peakIntensity: 48 });

    // 2. White-hot & orange fireball puffs
    for (let i = 0; i < 8; i++) {
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: i < 2 ? this.flashTex : this.smokeTex,
          color: i < 3 ? 0xffdfa0 : 0xff731f,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          transparent: true,
          opacity: 0.95,
          rotation: Math.random() * Math.PI * 2,
        })
      );
      sp.position.copy(pos).add(
        new THREE.Vector3((Math.random() - 0.5) * 1.2, 0.4 + Math.random() * 0.9, (Math.random() - 0.5) * 1.2)
      );
      this.scene.add(sp);
      this.puffs.push({
        sprite: sp,
        vel: new THREE.Vector3((Math.random() - 0.5) * 3.5, 2.2 + Math.random() * 3.2, (Math.random() - 0.5) * 3.5),
        age: 0,
        maxAge: 0.38 + Math.random() * 0.22,
        startScale: 1.2,
        endScale: 4.4 + Math.random() * 1.8,
        startOpacity: 0.95,
        gravity: -1.5,
      });
    }

    // 3. Billowing dark smoke & dust plumes lingering in the valley air
    for (let i = 0; i < 18; i++) {
      const ang = (i / 18) * Math.PI * 2 + Math.random() * 0.3;
      const spd = 1.6 + Math.random() * 4.2;
      const vel = new THREE.Vector3(
        Math.cos(ang) * spd,
        1.4 + Math.random() * 3.8,
        Math.sin(ang) * spd
      );
      this.spawnSmokePuff(
        pos.clone().add(new THREE.Vector3(0, 0.35, 0)),
        vel,
        i % 3 === 0 ? 0x47413c : 0x2c2927,
        1.1,
        4.6 + Math.random() * 2.2,
        0.78,
        1.65 + Math.random() * 0.85
      );
    }

    // 4. Glowing shrapnel & burning embers
    const emberMat = new THREE.MeshBasicMaterial({ color: 0xffaa3b });
    for (let i = 0; i < 28; i++) {
      const m = new THREE.Mesh(this.sparkGeo, emberMat);
      m.scale.setScalar(1.4);
      m.position.copy(pos).add(new THREE.Vector3(0, 0.3, 0));
      this.scene.add(m);
      const ang = Math.random() * Math.PI * 2;
      const hSpd = 4 + Math.random() * 11;
      this.sparks.push({
        mesh: m,
        vel: new THREE.Vector3(Math.cos(ang) * hSpd, 4 + Math.random() * 8.5, Math.sin(ang) * hSpd),
        age: 0,
        maxAge: 0.65 + Math.random() * 0.55,
        gravity: 13.5,
        spin: new THREE.Vector3(14, 18, 11),
      });
    }
  }

  private spawnSmokePuff(
    pos: THREE.Vector3,
    vel: THREE.Vector3,
    colorHex: number,
    startScale: number,
    endScale: number,
    opacity: number,
    maxAge: number
  ): void {
    const mat = new THREE.SpriteMaterial({
      map: this.smokeTex,
      color: colorHex,
      transparent: true,
      opacity,
      depthWrite: false,
      rotation: Math.random() * Math.PI * 2,
    });
    const sp = new THREE.Sprite(mat);
    sp.position.copy(pos);
    sp.scale.setScalar(startScale);
    this.scene.add(sp);

    this.puffs.push({
      sprite: sp,
      vel,
      age: 0,
      maxAge,
      startScale,
      endScale,
      startOpacity: opacity,
      gravity: -0.35,
    });
  }

  public update(dt: number): void {
    // Update puffs
    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const p = this.puffs[i];
      p.age += dt;
      if (p.age >= p.maxAge) {
        this.scene.remove(p.sprite);
        p.sprite.material.dispose();
        this.puffs.splice(i, 1);
        continue;
      }
      const t = p.age / p.maxAge;
      p.vel.multiplyScalar(Math.max(0, 1 - dt * 2.2));
      p.vel.y -= p.gravity * dt;
      p.sprite.position.addScaledVector(p.vel, dt);
      const s = p.startScale + (p.endScale - p.startScale) * (1 - Math.pow(1 - t, 2));
      p.sprite.scale.setScalar(s);
      p.sprite.material.opacity = p.startOpacity * (1 - t * t);
    }

    // Update sparks / brass casings
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.age += dt;
      if (s.age >= s.maxAge) {
        this.scene.remove(s.mesh);
        this.sparks.splice(i, 1);
        continue;
      }
      s.vel.y -= s.gravity * dt;
      s.mesh.position.addScaledVector(s.vel, dt);
      if (s.mesh.position.y < 0.02) {
        s.mesh.position.y = 0.02;
        s.vel.y = Math.abs(s.vel.y) * 0.32;
        s.vel.x *= 0.6;
        s.vel.z *= 0.6;
      }
      s.mesh.rotation.x += s.spin.x * dt;
      s.mesh.rotation.y += s.spin.y * dt;
      s.mesh.rotation.z += s.spin.z * dt;
    }

    // Update tracers
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const tr = this.tracers[i];
      tr.age += dt;
      if (tr.age >= tr.maxAge) {
        this.scene.remove(tr.line);
        tr.line.geometry.dispose();
        (tr.line.material as THREE.Material).dispose();
        this.tracers.splice(i, 1);
        continue;
      }
      (tr.line.material as THREE.MeshBasicMaterial).opacity = 0.78 * (1 - tr.age / tr.maxAge);
    }

    // Update dynamic flash lights
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const fl = this.flashes[i];
      fl.age += dt;
      if (fl.age >= fl.maxAge) {
        this.scene.remove(fl.light);
        this.flashes.splice(i, 1);
        continue;
      }
      fl.light.intensity = fl.peakIntensity * (1 - fl.age / fl.maxAge);
    }
  }
}
