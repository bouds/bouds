import * as THREE from 'three';
import type { AssetManager } from '../assets/AssetManager';

export class SpatialAudio {
  public ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private ambienceGain: GainNode | null = null;
  public muted = false;
  private ambienceStarted = false;
  private noiseBuffer: AudioBuffer | null = null;

  private firePanner: PannerNode | null = null;
  private distantShotTimer = 8.0;

  constructor() {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (AudioCtx) {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.85;
      this.masterGain.connect(this.ctx.destination);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 0.92;
      this.sfxGain.connect(this.masterGain);

      this.ambienceGain = this.ctx.createGain();
      this.ambienceGain.gain.value = 0.48;
      this.ambienceGain.connect(this.masterGain);

      this.noiseBuffer = this.createWhiteNoiseBuffer(2.0);
    }
  }

  private createWhiteNoiseBuffer(seconds: number): AudioBuffer | null {
    if (!this.ctx) return null;
    const len = Math.floor(this.ctx.sampleRate * seconds);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buf;
  }

  public async resume(): Promise<void> {
    if (this.ctx && this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.85, this.ctx.currentTime, 0.04);
    }
    return this.muted;
  }

  public startCampAmbience(assets: AssetManager, firePos: THREE.Vector3): void {
    if (!this.ctx || !this.ambienceGain || this.ambienceStarted) return;
    this.ambienceStarted = true;

    // 1. Looping outdoor range / valley ambience sample if loaded
    const rangeBuf = assets.getAudioBuffer('range_ambience');
    if (rangeBuf) {
      const src = this.ctx.createBufferSource();
      src.buffer = rangeBuf;
      src.loop = true;
      const g = this.ctx.createGain();
      g.gain.value = 0.35;
      src.connect(g);
      g.connect(this.ambienceGain);
      src.start();
    }

    // 2. Procedural Blackpine forest wind gusts
    if (this.noiseBuffer) {
      const windSrc = this.ctx.createBufferSource();
      windSrc.buffer = this.noiseBuffer;
      windSrc.loop = true;

      const windFilter = this.ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 340;
      windFilter.Q.value = 1.8;

      const lfo = this.ctx.createOscillator();
      lfo.frequency.value = 0.14;
      const lfoGain = this.ctx.createGain();
      lfoGain.gain.value = 160;
      lfo.connect(lfoGain);
      lfoGain.connect(windFilter.frequency);
      lfo.start();

      const windGain = this.ctx.createGain();
      windGain.gain.value = 0.14;
      windSrc.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(this.ambienceGain);
      windSrc.start();

      // 3. Spatial 3D Campfire warm crackle bed at central fire pit
      this.firePanner = this.createPanner(firePos, 2.5, 22);
      const fireNoise = this.ctx.createBufferSource();
      fireNoise.buffer = this.noiseBuffer;
      fireNoise.loop = true;

      const fireLow = this.ctx.createBiquadFilter();
      fireLow.type = 'lowpass';
      fireLow.frequency.value = 260;

      const fireGain = this.ctx.createGain();
      fireGain.gain.value = 0.35;

      fireNoise.connect(fireLow);
      fireLow.connect(fireGain);
      fireGain.connect(this.firePanner);
      this.firePanner.connect(this.ambienceGain);
      fireNoise.start();
    }
  }

  private createPanner(pos: THREE.Vector3, refDist = 4, maxDist = 75): PannerNode {
    const panner = this.ctx!.createPanner();
    panner.panningModel = 'HRTF';
    panner.distanceModel = 'inverse';
    panner.refDistance = refDist;
    panner.maxDistance = maxDist;
    panner.rolloffFactor = 1.15;
    panner.positionX.value = pos.x;
    panner.positionY.value = pos.y;
    panner.positionZ.value = pos.z;
    return panner;
  }

  public updateListener(
    camera: THREE.Camera,
    dt: number,
    isPrepPhase: boolean,
    firePos: THREE.Vector3
  ): void {
    if (!this.ctx) return;

    const pos = new THREE.Vector3();
    const fwd = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    camera.getWorldPosition(pos);
    camera.getWorldDirection(fwd);
    up.applyQuaternion(camera.quaternion);

    const l = this.ctx.listener;
    if (l.positionX) {
      const t = this.ctx.currentTime;
      l.positionX.setTargetAtTime(pos.x, t, 0.015);
      l.positionY.setTargetAtTime(pos.y, t, 0.015);
      l.positionZ.setTargetAtTime(pos.z, t, 0.015);
      l.forwardX.setTargetAtTime(fwd.x, t, 0.015);
      l.forwardY.setTargetAtTime(fwd.y, t, 0.015);
      l.forwardZ.setTargetAtTime(fwd.z, t, 0.015);
      l.upX.setTargetAtTime(up.x, t, 0.015);
      l.upY.setTargetAtTime(up.y, t, 0.015);
      l.upZ.setTargetAtTime(up.z, t, 0.015);
    } else {
      l.setPosition(pos.x, pos.y, pos.z);
      l.setOrientation(fwd.x, fwd.y, fwd.z, up.x, up.y, up.z);
    }

    // Occasional crackling fire pops + distant valley gunfire & subtle camp murmur
    if (this.ambienceStarted && Math.random() < dt * 3.5) {
      this.playFireCracklePop(firePos);
    }

    this.distantShotTimer -= dt;
    if (this.distantShotTimer <= 0) {
      this.distantShotTimer = isPrepPhase ? 9 + Math.random() * 14 : 4 + Math.random() * 8;
      this.playDistantValleyGunfire();
    }

    if (isPrepPhase && Math.random() < dt * 0.45) {
      this.playSubtleSurvivorMurmur(firePos);
    }
  }

  public play2D(
    assets: AssetManager,
    key: string,
    volume = 0.8,
    pitchMin = 0.96,
    pitchMax = 1.04
  ): void {
    if (!this.ctx || !this.sfxGain) return;
    const buf = assets.getAudioBuffer(key);
    if (!buf) return;

    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = pitchMin + Math.random() * (pitchMax - pitchMin);

    const g = this.ctx.createGain();
    g.gain.value = volume;

    src.connect(g);
    g.connect(this.sfxGain);
    src.start();
  }

  public play3D(
    assets: AssetManager,
    key: string,
    pos: THREE.Vector3,
    volume = 0.85,
    refDist = 5,
    pitchMin = 0.94,
    pitchMax = 1.06
  ): void {
    if (!this.ctx || !this.sfxGain) return;
    const buf = assets.getAudioBuffer(key);
    if (!buf) return;

    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = pitchMin + Math.random() * (pitchMax - pitchMin);

    const panner = this.createPanner(pos, refDist, 85);
    const g = this.ctx.createGain();
    g.gain.value = volume;

    src.connect(g);
    g.connect(panner);
    panner.connect(this.sfxGain);
    src.start();
  }

  /**
   * Weapon discharge audio: crisp sample + punchy low-mid mechanical transient.
   */
  public playWeaponFire(
    assets: AssetManager,
    weaponType: 'pistol' | 'rifle' | 'machinegun',
    worldPos: THREE.Vector3 | null // null = first-person player shot
  ): void {
    if (!this.ctx || !this.sfxGain) return;

    const sampleKey =
      weaponType === 'pistol'
        ? 'pistol_fire'
        : weaponType === 'rifle'
          ? 'rifle_fire'
          : 'rifle_fire';

    const pitchMin = weaponType === 'machinegun' ? 0.82 : weaponType === 'rifle' ? 0.98 : 0.97;
    const pitchMax = weaponType === 'machinegun' ? 0.89 : weaponType === 'rifle' ? 1.05 : 1.04;
    const vol = weaponType === 'machinegun' ? 0.82 : 0.76;

    if (worldPos === null) {
      this.play2D(assets, sampleKey, vol, pitchMin, pitchMax);
      if (weaponType === 'machinegun') {
        // Layer deeper heavy-caliber punch from heavy_fire buffer
        this.play2D(assets, 'heavy_fire', 0.34, 1.08, 1.15);
      }
    } else {
      this.play3D(assets, sampleKey, worldPos, vol * 0.68, 6.5, pitchMin, pitchMax);
    }
  }

  /**
   * Multi-layered spatial grenade explosion (chest-thumping sub-bass + blast crack + debris rumble).
   */
  public playExplosion(pos: THREE.Vector3): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const panner = this.createPanner(pos, 10, 140);
    panner.connect(this.sfxGain);

    // Sub-bass shockwave thump
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(26, now + 0.65);

    const subGain = this.ctx.createGain();
    subGain.gain.setValueAtTime(1.35, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.85);
    osc.connect(subGain);
    subGain.connect(panner);
    osc.start(now);
    osc.stop(now + 0.88);

    // Broadband detonation blast & echoing valley rumble
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2800, now);
    filter.frequency.exponentialRampToValueAtTime(190, now + 1.55);

    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(1.25, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 1.65);

    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(panner);
    noise.start(now);
    noise.stop(now + 1.7);
  }

  /**
   * Satisfying tactile hit feedback + spatial surface/flesh impact sound.
   */
  public playImpact(
    surface: 'flesh' | 'headshot' | 'concrete' | 'metal' | 'wood' | 'dirt',
    pos: THREE.Vector3,
    isPlayerShot = false
  ): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    if (isPlayerShot && (surface === 'flesh' || surface === 'headshot')) {
      // Subtle crisp tactile FPS hit confirmation tick
      const tick = this.ctx.createOscillator();
      tick.type = 'triangle';
      tick.frequency.setValueAtTime(surface === 'headshot' ? 1480 : 920, now);
      tick.frequency.exponentialRampToValueAtTime(surface === 'headshot' ? 620 : 340, now + 0.055);
      const tg = this.ctx.createGain();
      tg.gain.setValueAtTime(surface === 'headshot' ? 0.24 : 0.14, now);
      tg.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      tick.connect(tg);
      tg.connect(this.sfxGain);
      tick.start(now);
      tick.stop(now + 0.065);
    }

    const panner = this.createPanner(pos, 3.5, 45);
    panner.connect(this.sfxGain);

    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filt = this.ctx.createBiquadFilter();

    if (surface === 'metal') {
      filt.type = 'bandpass';
      filt.frequency.value = 2400 + Math.random() * 900;
      filt.Q.value = 8;
    } else if (surface === 'flesh' || surface === 'headshot') {
      filt.type = 'lowpass';
      filt.frequency.value = 520;
    } else {
      filt.type = 'bandpass';
      filt.frequency.value = 950;
      filt.Q.value = 1.4;
    }

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

    noise.connect(filt);
    filt.connect(g);
    g.connect(panner);
    noise.start(now);
    noise.stop(now + 0.12);
  }

  private playFireCracklePop(firePos: THREE.Vector3): void {
    if (!this.ctx || !this.ambienceGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const panner = this.createPanner(firePos, 2, 16);
    panner.connect(this.ambienceGain);

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.value = 1600 + Math.random() * 1800;
    hp.Q.value = 3.5;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.18 + Math.random() * 0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.035);

    src.connect(hp);
    hp.connect(g);
    g.connect(panner);
    src.start(now);
    src.stop(now + 0.04);
  }

  private playDistantValleyGunfire(): void {
    if (!this.ctx || !this.ambienceGain || !this.noiseBuffer) return;
    const burstCount = 1 + Math.floor(Math.random() * 3);
    const angle = Math.random() * Math.PI * 2;
    const pos = new THREE.Vector3(Math.cos(angle) * 95, 4, Math.sin(angle) * 95);
    const panner = this.createPanner(pos, 18, 180);
    panner.connect(this.ambienceGain);

    for (let i = 0; i < burstCount; i++) {
      const t = this.ctx.currentTime + i * (0.11 + Math.random() * 0.08);
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(380, t);
      lp.frequency.exponentialRampToValueAtTime(110, t + 0.45);

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.22, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.5);

      src.connect(lp);
      lp.connect(g);
      g.connect(panner);
      src.start(t);
      src.stop(t + 0.55);
    }
  }

  private playSubtleSurvivorMurmur(firePos: THREE.Vector3): void {
    if (!this.ctx || !this.ambienceGain) return;
    const now = this.ctx.currentTime;
    const offsetPos = firePos.clone().add(
      new THREE.Vector3((Math.random() - 0.5) * 4, 1.3, (Math.random() - 0.5) * 4)
    );
    const panner = this.createPanner(offsetPos, 2.2, 16);
    panner.connect(this.ambienceGain);

    // Soft distant formant-filtered murmur cadence around the campfire
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    const baseF = Math.random() > 0.45 ? 125 + Math.random() * 30 : 205 + Math.random() * 35;
    osc.frequency.setValueAtTime(baseF, now);
    osc.frequency.linearRampToValueAtTime(baseF * 0.92, now + 0.42);

    const f1 = this.ctx.createBiquadFilter();
    f1.type = 'bandpass';
    f1.frequency.value = 460 + Math.random() * 240;
    f1.Q.value = 4.5;

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 720;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.032, now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.46);

    osc.connect(f1);
    f1.connect(lp);
    lp.connect(g);
    g.connect(panner);
    osc.start(now);
    osc.stop(now + 0.48);
  }
}
