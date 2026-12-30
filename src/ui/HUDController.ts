import * as THREE from 'three';
import { i18n, type Language } from '../i18n/translations';
import type { WaveDirector } from '../systems/WaveDirector';
import type { WeaponSystem } from '../player/WeaponSystem';
import type { SupplyStationDef } from '../world/CampWorld';
import type { SpatialAudio } from '../audio/SpatialAudio';
import type { AssetManager } from '../assets/AssetManager';

export class HUDController {
  // Screens
  private loadingScreen = document.getElementById('loading-screen')!;
  private loadingFill = document.getElementById('loading-bar-fill')!;
  private loadingStatus = document.getElementById('loading-status-text')!;
  private loadingPercent = document.getElementById('loading-percent-text')!;

  private menuScreen = document.getElementById('menu-screen')!;
  private menuDesc = document.getElementById('menu-desc')!;
  private btnDeploy = document.getElementById('btn-deploy')!;
  private btnDeployLabel = document.getElementById('btn-deploy-label')!;
  private btnAudioToggle = document.getElementById('btn-audio-toggle')!;
  private btnAudioLabel = document.getElementById('btn-audio-label')!;

  private hudRoot = document.getElementById('hud-root')!;
  private campHpText = document.getElementById('hud-camp-hp-text')!;
  private campHpFill = document.getElementById('hud-camp-hp-fill')!;
  private campHpDelayed = document.getElementById('hud-camp-hp-delayed')!;
  private breachAlert = document.getElementById('hud-breach-alert')!;
  private breachSector = document.getElementById('hud-breach-sector')!;
  private breachVignette = document.getElementById('breach-vignette')!;
  private flashOverlay = document.getElementById('flash-overlay')!;

  private waveBadge = document.getElementById('hud-wave-badge')!;
  private phaseLabel = document.getElementById('hud-phase-label')!;
  private hostilesBox = document.getElementById('hud-hostiles-box')!;
  private hostilesCount = document.getElementById('hud-hostiles-count')!;
  private prepTimerBox = document.getElementById('hud-prep-timer-box')!;
  private prepClock = document.getElementById('hud-prep-clock')!;
  private btnSkipPrep = document.getElementById('btn-skip-prep')!;

  private crosshairLines = document.getElementById('crosshair-lines')!;
  private hitmarker = document.getElementById('hitmarker')!;
  private banner = document.getElementById('hud-banner')!;
  private bannerTitle = document.getElementById('hud-banner-title')!;
  private bannerSub = document.getElementById('hud-banner-sub')!;

  private interactPrompt = document.getElementById('interact-prompt')!;
  private interactName = document.getElementById('interact-station-name')!;
  private interactHint = document.getElementById('interact-station-hint')!;
  private waypointContainer = document.getElementById('waypoint-container')!;
  private waypointEls = new Map<string, HTMLDivElement>();

  private moneyValue = document.getElementById('hud-money-value')!;
  private radioFeed = document.getElementById('hud-radio-feed')!;

  private weaponName = document.getElementById('hud-weapon-name')!;
  private fireMode = document.getElementById('hud-fire-mode')!;
  private ammoMag = document.getElementById('hud-ammo-mag')!;
  private ammoReserve = document.getElementById('hud-ammo-reserve')!;
  private grenadeCount = document.getElementById('hud-grenade-count')!;
  private reloadHint = document.getElementById('hud-reload-hint')!;
  private slotEls = [
    document.getElementById('slot-1')!,
    document.getElementById('slot-2')!,
    document.getElementById('slot-3')!,
  ];

  private supplyModal = document.getElementById('supply-modal')!;
  private shopTitle = document.getElementById('shop-station-title')!;
  private shopMoney = document.getElementById('shop-money-value')!;
  private shopGrid = document.getElementById('shop-items-grid')!;
  private btnCloseShop = document.getElementById('btn-close-shop')!;

  private gameoverScreen = document.getElementById('gameover-screen')!;
  private gameoverSummary = document.getElementById('gameover-summary')!;
  private statWaves = document.getElementById('stat-waves')!;
  private statKills = document.getElementById('stat-kills')!;
  private statHeadshots = document.getElementById('stat-headshots')!;
  private btnRestart = document.getElementById('btn-restart')!;

  private hitmarkerTimer = 0;
  private bannerTimer = 0;
  private flashTimer = 0;
  public isShopOpen = false;
  public activeStation: SupplyStationDef | null = null;
  private shopDirector: WaveDirector | null = null;
  private shopWeapons: WeaponSystem | null = null;
  private hasDeployedOnce = false;

  public onDeployClick?: () => void;
  public onRestartClick?: () => void;
  public onSkipPrepClick?: () => void;
  public onCloseShop?: () => void;

  constructor(private audio: SpatialAudio, private assets: AssetManager) {
    this.bindUIEvents();
    i18n.applyToDOM();
    i18n.onChange(() => {
      this.updateAudioBtnLabel();
      if (this.hasDeployedOnce) {
        this.btnDeployLabel.textContent = i18n.t('menu.resume');
        this.menuDesc.textContent = i18n.t('menu.pausedBriefing');
      }
      if (this.isShopOpen && this.activeStation && this.shopDirector && this.shopWeapons) {
        this.shopTitle.textContent = i18n.t(this.activeStation.nameKey);
        this.renderShopItems(this.shopDirector, this.shopWeapons);
      }
      this.radioFeed.querySelectorAll<HTMLElement>('.radio-line').forEach((el) => {
        const key = el.dataset.msgKey;
        const itemKey = el.dataset.itemKey;
        if (key) {
          el.textContent = itemKey
            ? i18n.t(key, { item: i18n.t(itemKey) })
            : i18n.t(key);
        }
      });
    });
  }

  private bindUIEvents(): void {
    document.querySelectorAll<HTMLButtonElement>('.lang-btn').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const lang = btn.dataset.lang as Language;
        if (lang) i18n.setLanguage(lang);
      });
    });

    this.btnDeploy.addEventListener('click', () => {
      this.hasDeployedOnce = true;
      this.onDeployClick?.();
    });

    this.btnAudioToggle.addEventListener('click', () => {
      this.audio.toggleMute();
      this.updateAudioBtnLabel();
    });

    this.btnSkipPrep.addEventListener('click', (e) => {
      e.stopPropagation();
      this.onSkipPrepClick?.();
    });

    this.btnCloseShop.addEventListener('click', () => {
      this.closeSupplyShop();
      this.onCloseShop?.();
    });

    this.btnRestart.addEventListener('click', () => {
      this.gameoverScreen.classList.add('hidden');
      this.onRestartClick?.();
    });
  }

  private updateAudioBtnLabel(): void {
    this.btnAudioLabel.textContent = i18n.t(this.audio.muted ? 'menu.soundOff' : 'menu.soundOn');
  }

  public setLoadingProgress(fraction: number, detail?: string): void {
    const pct = Math.min(100, Math.round(fraction * 100));
    this.loadingFill.style.width = `${pct}%`;
    this.loadingPercent.textContent = `${pct}%`;
    if (detail) {
      this.loadingStatus.textContent = `${i18n.t('loading.initializing')} (${detail})`;
    }
  }

  public finishLoadingAndShowMenu(): void {
    this.loadingScreen.classList.add('hidden');
    this.menuScreen.classList.remove('hidden');
    i18n.applyToDOM();
  }

  public showInGameHUD(): void {
    this.menuScreen.classList.add('hidden');
    this.supplyModal.classList.add('hidden');
    this.gameoverScreen.classList.add('hidden');
    this.hudRoot.classList.remove('hidden');
    this.isShopOpen = false;
  }

  public showPauseMenu(): void {
    if (this.isShopOpen) return;
    this.btnDeployLabel.textContent = i18n.t('menu.resume');
    this.menuDesc.textContent = i18n.t('menu.pausedBriefing');
    this.menuScreen.classList.remove('hidden');
  }

  public showHitmarker(isHeadshot: boolean): void {
    this.hitmarker.classList.add('active');
    this.hitmarker.classList.toggle('headshot', isHeadshot);
    this.hitmarkerTimer = isHeadshot ? 0.16 : 0.1;
  }

  public triggerScreenFlash(): void {
    this.flashOverlay.style.opacity = '1';
    this.flashTimer = 0.15;
  }

  public showBanner(title: string, subtitle: string, duration = 4.2): void {
    this.bannerTitle.textContent = title;
    this.bannerSub.textContent = subtitle;
    this.banner.classList.remove('hidden');
    this.bannerTimer = duration;
  }

  public pushRadioMessage(msgKeyOrText: string, itemKey?: string): void {
    const el = document.createElement('div');
    el.className = 'radio-line';
    if (msgKeyOrText.startsWith('radio.')) {
      el.dataset.msgKey = msgKeyOrText;
      if (itemKey) el.dataset.itemKey = itemKey;
      el.textContent = itemKey
        ? i18n.t(msgKeyOrText, { item: i18n.t(itemKey) })
        : i18n.t(msgKeyOrText);
    } else {
      el.textContent = msgKeyOrText;
    }
    this.radioFeed.appendChild(el);
    while (this.radioFeed.children.length > 3) {
      this.radioFeed.removeChild(this.radioFeed.firstChild!);
    }
    setTimeout(() => {
      if (el.parentElement) el.parentElement.removeChild(el);
    }, 8500);
  }

  public openSupplyShop(
    station: SupplyStationDef,
    director: WaveDirector,
    weapons: WeaponSystem
  ): void {
    this.isShopOpen = true;
    this.activeStation = station;
    this.shopDirector = director;
    this.shopWeapons = weapons;
    this.shopTitle.textContent = i18n.t(station.nameKey);
    this.renderShopItems(director, weapons);
    this.supplyModal.classList.remove('hidden');
  }

  public closeSupplyShop(): void {
    this.isShopOpen = false;
    this.supplyModal.classList.add('hidden');
  }

  private renderShopItems(director: WaveDirector, weapons: WeaponSystem): void {
    this.shopMoney.textContent = `$${director.money.toLocaleString()}`;
    this.shopGrid.innerHTML = '';

    const pSpec = weapons.weapons.pistol;
    const rSpec = weapons.weapons.rifle;
    const mSpec = weapons.weapons.machinegun;

    const catalog = [
      {
        titleKey: 'shop.pistolAmmoTitle',
        descKey: 'shop.pistolAmmoDesc',
        cost: 40,
        cur: pSpec.reserve,
        max: pSpec.maxReserve,
        canBuy: pSpec.reserve < pSpec.maxReserve,
        apply: () => {
          pSpec.reserve = Math.min(pSpec.maxReserve, pSpec.reserve + 45);
        },
      },
      {
        titleKey: 'shop.rifleAmmoTitle',
        descKey: 'shop.rifleAmmoDesc',
        cost: 75,
        cur: rSpec.reserve,
        max: rSpec.maxReserve,
        canBuy: rSpec.reserve < rSpec.maxReserve,
        apply: () => {
          rSpec.reserve = Math.min(rSpec.maxReserve, rSpec.reserve + 90);
        },
      },
      {
        titleKey: 'shop.mgAmmoTitle',
        descKey: 'shop.mgAmmoDesc',
        cost: 110,
        cur: mSpec.reserve,
        max: mSpec.maxReserve,
        canBuy: mSpec.reserve < mSpec.maxReserve,
        apply: () => {
          mSpec.reserve = Math.min(mSpec.maxReserve, mSpec.reserve + 150);
        },
      },
      {
        titleKey: 'shop.grenadeTitle',
        descKey: 'shop.grenadeDesc',
        cost: 65,
        cur: weapons.grenades,
        max: weapons.maxGrenades,
        canBuy: weapons.grenades < weapons.maxGrenades,
        apply: () => {
          weapons.grenades = Math.min(weapons.maxGrenades, weapons.grenades + 1);
        },
      },
      {
        titleKey: 'shop.fullResupplyTitle',
        descKey: 'shop.fullResupplyDesc',
        cost: 185,
        cur: pSpec.reserve + rSpec.reserve + mSpec.reserve,
        max: pSpec.maxReserve + rSpec.maxReserve + mSpec.maxReserve,
        canBuy:
          pSpec.reserve < pSpec.maxReserve ||
          rSpec.reserve < rSpec.maxReserve ||
          mSpec.reserve < mSpec.maxReserve,
        apply: () => {
          pSpec.reserve = pSpec.maxReserve;
          rSpec.reserve = rSpec.maxReserve;
          mSpec.reserve = mSpec.maxReserve;
        },
      },
    ];

    for (const item of catalog) {
      const card = document.createElement('div');
      card.className = 'shop-item-card';

      const info = document.createElement('div');
      const h4 = document.createElement('h4');
      h4.className = 'shop-item-title';
      h4.textContent = i18n.t(item.titleKey);

      const desc = document.createElement('p');
      desc.className = 'shop-item-desc';
      desc.textContent = i18n.t(item.descKey);

      const stock = document.createElement('p');
      stock.className = 'shop-item-stock';
      stock.textContent = i18n.t('shop.reserveLabel', { cur: item.cur, max: item.max });

      info.append(h4, desc, stock);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'shop-buy-btn';
      const affordable = director.money >= item.cost;
      btn.disabled = !item.canBuy || !affordable;

      const lbl = document.createElement('span');
      lbl.textContent = item.canBuy ? i18n.t('shop.buyBtn') : i18n.t('shop.fullBtn');
      const price = document.createElement('strong');
      price.textContent = `$${item.cost}`;
      btn.append(lbl, price);

      btn.addEventListener('click', () => {
        if (item.canBuy && director.spendMoney(item.cost)) {
          item.apply();
          this.audio.play2D(this.assets, 'buy', 0.78, 0.98, 1.04);
          this.pushRadioMessage('radio.bought', item.titleKey);
          this.renderShopItems(director, weapons);
        }
      });

      card.append(info, btn);
      this.shopGrid.appendChild(card);
    }
  }

  public showGameOver(
    wave: number,
    wavesCleared: number,
    kills: number,
    headshots: number
  ): void {
    this.isShopOpen = false;
    this.supplyModal.classList.add('hidden');
    this.menuScreen.classList.add('hidden');
    this.gameoverSummary.textContent = i18n.t('gameover.summary', { wave });
    this.statWaves.textContent = String(wavesCleared);
    this.statKills.textContent = kills.toLocaleString();
    this.statHeadshots.textContent = headshots.toLocaleString();
    this.gameoverScreen.classList.remove('hidden');
  }

  public update(
    dt: number,
    director: WaveDirector,
    weapons: WeaponSystem,
    stations: SupplyStationDef[],
    playerPos: THREE.Vector3,
    camera: THREE.PerspectiveCamera
  ): SupplyStationDef | null {
    // 1. Shared Camp Health Bar
    const hpPct = Math.max(0, (director.campHealth / director.maxCampHealth) * 100);
    this.campHpText.textContent = `${director.campHealth.toLocaleString()} / ${director.maxCampHealth.toLocaleString()}`;
    this.campHpFill.style.width = `${hpPct}%`;
    this.campHpDelayed.style.width = `${hpPct}%`;
    this.campHpFill.classList.toggle('warning', hpPct <= 50 && hpPct > 25);
    this.campHpFill.classList.toggle('critical', hpPct <= 25);

    const underAttack = director.isPerimeterUnderAttack;
    this.breachAlert.classList.toggle('hidden', !underAttack);
    if (underAttack && director.activeBreachSector) {
      const sectorLocalized =
        i18n.lang === 'th'
          ? { NORTH: 'เหนือ', SOUTH: 'ใต้', EAST: 'ตะวันออก', WEST: 'ตะวันตก' }[
              director.activeBreachSector
            ]
          : director.activeBreachSector;
      this.breachSector.textContent = i18n.t('hud.sectorBreach', { sector: sectorLocalized });
    }
    this.breachVignette.style.opacity = underAttack ? '0.85' : '0';

    if (this.flashTimer > 0) {
      this.flashTimer = Math.max(0, this.flashTimer - dt);
      if (this.flashTimer <= 0) this.flashOverlay.style.opacity = '0';
    }

    // 2. Wave & Prep Timer
    const waveStr = String(director.wave).padStart(2, '0');
    this.waveBadge.textContent = i18n.t('wave.label', { n: waveStr });
    const isPrep = director.phase === 'prep';
    this.phaseLabel.textContent = i18n.t(isPrep ? 'phase.prep' : 'phase.combat');

    this.hostilesBox.classList.toggle('hidden', isPrep);
    this.prepTimerBox.classList.toggle('hidden', !isPrep);
    this.btnSkipPrep.classList.toggle('hidden', !isPrep);

    if (isPrep) {
      const secs = Math.max(0, Math.ceil(director.prepTimeRemaining));
      const mm = String(Math.floor(secs / 60)).padStart(2, '0');
      const ss = String(secs % 60).padStart(2, '0');
      this.prepClock.textContent = `${mm}:${ss}`;
    } else {
      this.hostilesCount.textContent = String(director.totalHostilesRemaining);
    }

    // 3. Funds, Weapon, Ammo & Grenades
    this.moneyValue.textContent = `$${director.money.toLocaleString()}`;
    const curW = weapons.current;
    this.weaponName.textContent = i18n.t(curW.nameKey);
    this.fireMode.textContent = i18n.t(curW.modeKey);
    this.ammoMag.textContent = String(curW.mag);
    this.ammoReserve.textContent = String(curW.reserve);
    this.grenadeCount.textContent = String(weapons.grenades);

    const lowMag = curW.mag <= Math.ceil(curW.magSize * 0.25);
    this.ammoMag.classList.toggle('low', lowMag);
    this.reloadHint.classList.toggle('hidden', !lowMag && !weapons.isReloading);
    if (weapons.isReloading) {
      this.reloadHint.textContent = i18n.t('hud.reloading');
    } else if (lowMag) {
      this.reloadHint.textContent = i18n.t('hud.lowAmmo');
    }

    this.slotEls.forEach((el, idx) => {
      el.classList.toggle('active', curW.slot === idx + 1);
    });

    // 4. Crosshair & Hitmarker
    this.crosshairLines.style.setProperty('--spread', `${weapons.currentSpreadPx.toFixed(1)}px`);
    this.crosshairLines.classList.toggle('ads', weapons.adsFactor > 0.6);

    if (this.hitmarkerTimer > 0) {
      this.hitmarkerTimer -= dt;
      if (this.hitmarkerTimer <= 0) {
        this.hitmarker.classList.remove('active');
      }
    }

    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) {
        this.banner.classList.add('hidden');
      }
    }

    // 5. Physical Supply Station Proximity & Waypoint Projections
    let nearestStation: SupplyStationDef | null = null;
    let nearestDist = Infinity;

    for (const st of stations) {
      const dist = playerPos.distanceTo(st.position);
      if (dist <= st.interactRadius && dist < nearestDist) {
        nearestDist = dist;
        nearestStation = st;
      }

      // Show subtle world-space supply station marker during Prep Phase or when low on reserve ammo
      const showMarker =
        (isPrep || curW.reserve <= curW.magSize) && dist > st.interactRadius;

      let wpEl = this.waypointEls.get(st.id);
      if (!wpEl) {
        wpEl = document.createElement('div');
        wpEl.className = 'waypoint-tag';
        this.waypointContainer.appendChild(wpEl);
        this.waypointEls.set(st.id, wpEl);
      }

      if (!showMarker) {
        wpEl.classList.add('hidden');
      } else {
        const proj = st.position.clone().add(new THREE.Vector3(0, 1.35, 0)).project(camera);
        if (proj.z > 1) {
          wpEl.classList.add('hidden');
        } else {
          const sx = (proj.x * 0.5 + 0.5) * window.innerWidth;
          const sy = (-proj.y * 0.5 + 0.5) * window.innerHeight;
          wpEl.style.left = `${sx}px`;
          wpEl.style.top = `${sy}px`;
          wpEl.textContent = `${i18n.t(st.waypointKey)} • ${Math.round(dist)}m`;
          wpEl.classList.remove('hidden');
        }
      }
    }

    if (nearestStation && !this.isShopOpen) {
      this.interactName.textContent = i18n.t(nearestStation.nameKey);
      this.interactHint.textContent = i18n.t(nearestStation.hintKey);
      this.interactPrompt.classList.remove('hidden');
    } else {
      this.interactPrompt.classList.add('hidden');
    }

    return nearestStation;
  }
}
