import type { ZombieManager } from '../entities/ZombieManager';

export type GamePhase = 'combat' | 'prep' | 'gameover';

export class WaveDirector {
  public campHealth = 5000;
  public readonly maxCampHealth = 5000;

  public wave = 1;
  public wavesCleared = 0;
  public money = 250;

  public phase: GamePhase = 'combat';
  public prepTimeRemaining = 180; // 3 minutes (180s)

  public remainingToSpawn = 0;
  private spawnTimer = 0;
  private underAttackTimer = 0;
  public activeBreachSector: 'NORTH' | 'SOUTH' | 'EAST' | 'WEST' | null = null;

  // Callbacks for UI banners & radio feed
  public onWaveStart?: (wave: number) => void;
  public onWaveClear?: (wave: number, reward: number) => void;
  public onPrepSkipped?: () => void;
  public onDefendersRally?: () => void;
  public onGameOver?: (wave: number) => void;

  private ralliedForNextWave = false;

  constructor(private zombies: ZombieManager) {}

  public startNewGame(): void {
    this.campHealth = this.maxCampHealth;
    this.wave = 1;
    this.wavesCleared = 0;
    this.money = 250;
    this.underAttackTimer = 0;
    this.activeBreachSector = null;
    this.zombies.reset();
    this.zombies.ensureAmbientZombies();
    this.beginCombatWave(1);
  }

  public beginCombatWave(waveNum: number): void {
    this.wave = waveNum;
    this.phase = 'combat';
    this.remainingToSpawn = 16 + (waveNum - 1) * 7;
    this.spawnTimer = 1.2;
    this.onWaveStart?.(waveNum);
  }

  public skipPreparation(): void {
    if (this.phase !== 'prep') return;
    this.onPrepSkipped?.();
    this.beginCombatWave(this.wave + 1);
  }

  public addMoney(amount: number): void {
    this.money += amount;
  }

  public spendMoney(cost: number): boolean {
    if (this.money < cost) return false;
    this.money -= cost;
    return true;
  }

  public damageCamp(amount: number, sector: 'NORTH' | 'SOUTH' | 'EAST' | 'WEST'): void {
    if (this.phase === 'gameover') return;
    this.campHealth = Math.max(0, this.campHealth - amount);
    this.underAttackTimer = 2.6;
    this.activeBreachSector = sector;

    if (this.campHealth <= 0) {
      this.phase = 'gameover';
      this.onGameOver?.(this.wave);
    }
  }

  public get isPerimeterUnderAttack(): boolean {
    return this.underAttackTimer > 0 && this.campHealth > 0;
  }

  public get totalHostilesRemaining(): number {
    return this.remainingToSpawn + this.zombies.activeHostileCount;
  }

  /**
   * True when defenders should be positioned on their perimeter firing platforms
   * (during active combat waves or the final 18 seconds of preparation).
   */
  public get shouldDefendersHoldPosts(): boolean {
    return this.phase === 'combat' || (this.phase === 'prep' && this.prepTimeRemaining <= 18);
  }

  public update(dt: number): void {
    if (this.phase === 'gameover') return;

    if (this.underAttackTimer > 0) {
      this.underAttackTimer = Math.max(0, this.underAttackTimer - dt);
      if (this.underAttackTimer === 0) {
        this.activeBreachSector = null;
      }
    }

    if (this.phase === 'combat') {
      if (this.remainingToSpawn > 0) {
        this.spawnTimer -= dt;
        const maxConcurrent = Math.min(26, 12 + this.wave * 3);
        if (this.spawnTimer <= 0 && this.zombies.activeHostileCount < maxConcurrent) {
          // Spawn small coordinated 1–3 zombie packs from the tree line
          const pack = Math.min(this.remainingToSpawn, 1 + Math.floor(Math.random() * 2));
          for (let i = 0; i < pack; i++) {
            this.zombies.spawnWaveZombie(this.wave);
          }
          this.remainingToSpawn -= pack;
          this.spawnTimer = Math.max(0.65, 2.05 - this.wave * 0.14);
        }
      } else if (this.zombies.activeHostileCount === 0) {
        // Wave cleared!
        this.wavesCleared = this.wave;
        const reward = 240 + this.wave * 90;
        this.money += reward;
        this.phase = 'prep';
        this.prepTimeRemaining = 180; // Full 3-minute preparation phase
        this.ralliedForNextWave = false;
        this.zombies.ensureAmbientZombies();
        this.onWaveClear?.(this.wave, reward);
      }
      return;
    }

    if (this.phase === 'prep') {
      this.prepTimeRemaining -= dt;
      if (!this.ralliedForNextWave && this.prepTimeRemaining <= 18) {
        this.ralliedForNextWave = true;
        this.onDefendersRally?.();
      }
      if (this.prepTimeRemaining <= 0) {
        this.beginCombatWave(this.wave + 1);
      }
    }
  }
}
