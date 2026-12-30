export type Language = 'en' | 'th';

const DICT: Record<Language, Record<string, string>> = {
  en: {
    'game.title': 'OUTPOST DAWN',
    'game.subtitle': 'FIRST-PERSON ZOMBIE BASE DEFENSE & SURVIVAL',
    'loading.sector': 'SECTOR 04 // FORTIFIED SURVIVOR COMPOUND',
    'loading.initializing': 'Streaming PBR models, HDRI lighting & spatial audio...',
    'loading.buildingWorld': 'Constructing fortified perimeter, watchtowers & wilderness...',
    'loading.ready': 'Outpost ready for deployment.',

    'menu.location': 'BLACKPINE VALLEY // SURVIVOR OUTPOST',
    'menu.briefing':
      "Hold the fortified perimeter alongside eight allied defenders. Climb elevated guard platforms and watchtowers, repel incoming undead waves, protect the camp's shared defenses, and resupply at physical quartermaster stations between assaults.",
    'menu.pausedBriefing':
      'Simulation paused. Review controls, switch language, or resume defending the survivor compound.',
    'menu.deploy': 'ENTER OUTPOST',
    'menu.resume': 'RESUME DEFENSE',
    'menu.soundOn': 'AUDIO: ON',
    'menu.soundOff': 'AUDIO: MUTED',

    'ctrl.move': 'Move & Climb Platforms',
    'ctrl.sprint': 'Sprint / Jump',
    'ctrl.fire': 'Fire / Aim Down Sights',
    'ctrl.weapons': 'Pistol / Assault Rifle / Machine Gun',
    'ctrl.reloadGrenade': 'Reload / Throw Frag Grenade',
    'ctrl.interactSkip': 'Use Supply Station / Skip Prep Phase',

    'hud.campIntegrity': 'CAMP PERIMETER INTEGRITY',
    'hud.perimeterUnderAttack': 'PERIMETER BARRICADES UNDER ATTACK',
    'hud.sectorBreach': 'HOSTILES ATTACKING {sector} BARRICADE!',
    'hud.hostiles': 'HOSTILES',
    'hud.defenders': 'DEFENDERS',
    'hud.prepTime': 'PREP TIME',
    'hud.skipPrep': '[F] START NEXT WAVE NOW',
    'hud.funds': 'CAMP FUNDS',
    'hud.fragGrenades': 'FRAG GRENADES:',
    'hud.lowAmmo': '[R] RELOAD',
    'hud.reloading': 'RELOADING...',

    'phase.combat': 'COMBAT ASSAULT',
    'phase.prep': 'PREPARATION PHASE',
    'wave.label': 'WAVE {n}',

    'weapon.pistolShort': 'PISTOL',
    'weapon.rifleShort': 'RIFLE',
    'weapon.mgShort': 'MACHINE GUN',
    'weapon.pistolName': '9MM SERVICE PISTOL',
    'weapon.pistolMode': 'SEMI-AUTO // 9×19MM PARABELLUM',
    'weapon.rifleName': 'M4A1 TACTICAL CARBINE',
    'weapon.rifleMode': 'FULL-AUTO // 5.56×45MM NATO',
    'weapon.mgName': 'RPK-47 SQUAD AUTOMATIC',
    'weapon.mgMode': 'HEAVY AUTO // 7.62×39MM DRUM',

    'station.northName': 'NORTH QUARTERMASTER ARMORY',
    'station.northHint': 'Press [E] to purchase Pistol, Rifle & Machine Gun Ammunition',
    'station.southName': 'SOUTH ORDNANCE & MUNITIONS BENCH',
    'station.southHint': 'Press [E] to purchase Frag Grenades & Combat Ammo Packs',
    'waypoint.armory': 'ARMORY SUPPLY',
    'waypoint.ordnance': 'ORDNANCE SUPPLY',

    'shop.eyebrow': 'PHYSICAL SUPPLY STATION REQUISITION',
    'shop.close': '[ESC / E] RESUME',
    'shop.reserveLabel': 'Current Reserve: {cur} / {max}',
    'shop.buyBtn': 'PURCHASE',
    'shop.fullBtn': 'MAX CAPACITY',
    'shop.pistolAmmoTitle': '9MM PISTOL AMMO BOX (+45 RDS)',
    'shop.pistolAmmoDesc': 'Three 15-round magazines of jacketed 9×19mm hollow-point rounds.',
    'shop.rifleAmmoTitle': '5.56MM NATO RIFLE CRATE (+90 RDS)',
    'shop.rifleAmmoDesc': 'Three 30-round STANAG magazines for the M4A1 Tactical Carbine.',
    'shop.mgAmmoTitle': '7.62MM HEAVY DRUM BELT (+150 RDS)',
    'shop.mgAmmoDesc': 'Two 75-round high-capacity drums for sustained perimeter suppression.',
    'shop.grenadeTitle': 'M24 FRAGMENTATION GRENADE (+1)',
    'shop.grenadeDesc': 'High-explosive fragmentation charge capable of clearing clustered hordes.',
    'shop.fullResupplyTitle': 'FULL TACTICAL AMMO RESUPPLY',
    'shop.fullResupplyDesc': 'Tops off reserve ammunition for Pistol, Assault Rifle, and Machine Gun.',

    'banner.waveStartTitle': 'WAVE {n} — HORDE APPROACHING',
    'banner.waveStartSub': 'Man the elevated platforms! Defend the perimeter barricades!',
    'banner.waveClearTitle': 'WAVE {n} REPELLED — +${reward}',
    'banner.waveClearSub': '3:00 Preparation Phase started. Visit Supply Stations to buy ammo & grenades.',
    'banner.prepSkippedTitle': 'DEFENDERS TAKING PERIMETER POSTS',
    'banner.prepSkippedSub': 'Preparation skipped — incoming undead signatures detected in the mist!',

    'radio.deploy': 'Quartermaster: Welcome to Outpost Dawn. Climb the platforms — first wave inbound soon.',
    'radio.prepRoutine': 'Camp Watch: Survivors resting by the fire pit. Defenders checking weapons at racks.',
    'radio.defendersReady': 'Squad Lead: All eight perimeter defenders locked and loaded on firing platforms!',
    'radio.lowAmmo': 'Quartermaster: Running low on magazines! Visit the North Armory or South Ordnance bench.',
    'radio.bought': 'Quartermaster: Requisition complete — {item} added to kit.',
    'radio.allyCallout1': 'North Guard: Movement in the tree line! Lighting them up!',
    'radio.allyCallout2': 'Watchtower: Horde pressing the concrete barricades — keep firing!',
    'radio.allyCallout3': 'East Platform: Reloading! Cover my sector!',
    'radio.survivorChat1': 'Survivor: Keep that fire going... nights in Blackpine get colder every week.',
    'radio.survivorChat2': 'Survivor: Heading to the west bunkhouse to get some rest before the sirens hit.',

    'gameover.eyebrow': 'PERIMETER BREACHED // OUTPOST LOST',
    'gameover.title': 'THE CAMP HAS FALLEN',
    'gameover.summary':
      'Undead hordes overwhelmed the perimeter barricades on Wave {wave}. Reorganize the defense and hold the line longer.',
    'gameover.wavesSurvived': 'WAVES CLEARED',
    'gameover.zombiesEliminated': 'ZOMBIES ELIMINATED',
    'gameover.headshots': 'HEADSHOTS',
    'gameover.restart': 'REBUILD & DEFEND AGAIN',
  },

  th: {
    'game.title': 'OUTPOST DAWN // ป้อมปราการรุ่งอรุณ',
    'game.subtitle': 'เกมยิงมุมมองบุคคลที่หนึ่ง ป้องกันฐานทัพผู้รอดชีวิตจากฝูงซอมบี้',
    'loading.sector': 'เขต 04 // ค่ายผู้รอดชีวิตเสริมแนวป้องกัน',
    'loading.initializing': 'กำลังโหลดโมเดล 3D PBR แสงบรรยากาศ HDRI และระบบเสียง 3 มิติ...',
    'loading.buildingWorld': 'กำลังสร้างกำแพงแนวป้องกัน หอสังเกตการณ์ และป่ารอบค่าย...',
    'loading.ready': 'ค่ายผู้รอดชีวิตพร้อมเข้าประจำการ',

    'menu.location': 'หุบเขาแบล็กไพน์ // ค่ายผู้รอดชีวิตเสริมป้อมปราการ',
    'menu.briefing':
      'ปกป้องแนวกำแพงค่ายร่วมกับทหารพันธมิตร AI ทั้ง 8 นาย ปีนขึ้นแท่นยิงยกระดับและหอคอยสังเกตการณ์ สกัดกั้นคลื่นฝูงซอมบี้ รักษาพลังป้องกันส่วนรวมของค่าย และเดินไปซื้อกระสุนกับระเบิดที่จุดเสบียงระหว่างรอบ',
    'menu.pausedBriefing':
      'พักการเล่นชั่วคราว ตรวจสอบปุ่มควบคุม สลับภาษา หรือกลับเข้าสู่สมรภูมิเพื่อปกป้องค่ายต่อ',
    'menu.deploy': 'เข้าสู่ป้อมปราการ',
    'menu.resume': 'กลับเข้าสู่การป้องกันค่าย',
    'menu.soundOn': 'เสียง: เปิด',
    'menu.soundOff': 'เสียง: ปิดเสียง',

    'ctrl.move': 'เดินสำรวจและปีนขึ้นแท่นป้องกัน',
    'ctrl.sprint': 'วิ่งเร็ว / กระโดด',
    'ctrl.fire': 'ยิงอาวุธ / เล็งผ่านศูนย์เล็ง',
    'ctrl.weapons': 'ปืนพก / ปืนไรเฟิลจู่โจม / ปืนกลหนัก',
    'ctrl.reloadGrenade': 'บรรจุกระสุนใหม่ / ขว้างระเบิดมือ',
    'ctrl.interactSkip': 'ซื้อของที่จุดเสบียง / ข้ามเวลาเตรียมตัว',

    'hud.campIntegrity': 'ความแข็งแกร่งแนวป้องกันค่าย',
    'hud.perimeterUnderAttack': 'แนวสิ่งกีดขวางรอบค่ายกำลังถูกซอมบี้โจมตี!',
    'hud.sectorBreach': 'ฝูงซอมบี้กำลังพังแนวกั้นทิศ{sector}!',
    'hud.hostiles': 'ซอมบี้คงเหลือ',
    'hud.defenders': 'ผู้พิทักษ์ค่าย',
    'hud.prepTime': 'เวลาเตรียมการ',
    'hud.skipPrep': '[F] เริ่มคลื่นถัดไปทันที',
    'hud.funds': 'เงินทุนสะสม',
    'hud.fragGrenades': 'ระเบิดมือสังหาร:',
    'hud.lowAmmo': '[R] บรรจุกระสุน',
    'hud.reloading': 'กำลังบรรจุกระสุน...',

    'phase.combat': 'สถานะปะทะฝูงซอมบี้',
    'phase.prep': 'ช่วงพักเตรียมเสบียง',
    'wave.label': 'คลื่นที่ {n}',

    'weapon.pistolShort': 'ปืนพก',
    'weapon.rifleShort': 'ไรเฟิล',
    'weapon.mgShort': 'ปืนกลหนัก',
    'weapon.pistolName': 'ปืนพกประจำการ 9 มม.',
    'weapon.pistolMode': 'กึ่งอัตโนมัติ // 9×19 มม.',
    'weapon.rifleName': 'ปืนไรเฟิลจู่โจม M4A1',
    'weapon.rifleMode': 'อัตโนมัติเต็มรูปแบบ // 5.56×45 มม.',
    'weapon.mgName': 'ปืนกลหนักประจำหมู่ RPK-47',
    'weapon.mgMode': 'ยิงกดดันต่อเนื่อง // แม็กดรัม 7.62×39 มม.',

    'station.northName': 'คลังแสงพลาธิการทิศเหนือ',
    'station.northHint': 'กด [E] เพื่อซื้อกระสุนปืนพก ปืนไรเฟิล และปืนกลหนัก',
    'station.southName': 'สถานีสรรพาวุธและวัตถุระเบิดทิศใต้',
    'station.southHint': 'กด [E] เพื่อซื้อระเบิดมือสังหารและชุดกระสุนสนาม',
    'waypoint.armory': 'จุดเสบียงคลังแสง',
    'waypoint.ordnance': 'จุดเสบียงระเบิด/กระสุน',

    'shop.eyebrow': 'ระบบเบิกจ่ายยุทโธปกรณ์ ณ จุดจ่ายเสบียงประจำค่าย',
    'shop.close': '[ESC / E] กลับสู่สนามรบ',
    'shop.reserveLabel': 'กระสุนสำรองปัจจุบัน: {cur} / {max}',
    'shop.buyBtn': 'สั่งซื้อ',
    'shop.fullBtn': 'เต็มความจุแล้ว',
    'shop.pistolAmmoTitle': 'กล่องกระสุนปืนพก 9 มม. (+45 นัด)',
    'shop.pistolAmmoDesc': 'ซองกระสุน 9×19 มม. จำนวน 3 ซอง สำหรับปืนพกประจำการ',
    'shop.rifleAmmoTitle': 'ลังกระสุนไรเฟิล 5.56 มม. NATO (+90 นัด)',
    'shop.rifleAmmoDesc': 'ซองกระสุนมาตรฐาน 30 นัด จำนวน 3 ซอง สำหรับปืนไรเฟิล M4A1',
    'shop.mgAmmoTitle': 'แม็กกาซีนดรัมปืนกลหนัก 7.62 มม. (+150 นัด)',
    'shop.mgAmmoDesc': 'ชุดกระสุนความจุสูง 2 ดรัม สำหรับยิงสกัดกั้นฝูงซอมบี้หน้ากำแพง',
    'shop.grenadeTitle': 'ระเบิดมือสังหาร M24 (+1 ลูก)',
    'shop.grenadeDesc': 'ระเบิดแรงสูงทำลายล้างกลุ่มซอมบี้ที่กระจุกตัวหน้าแนวป้องกัน',
    'shop.fullResupplyTitle': 'เติมกระสุนสำรองเต็มอัตราทุกอาวุธ',
    'shop.fullResupplyDesc': 'เติมกระสุนสำรองของปืนพก ปืนไรเฟิล และปืนกลหนักให้เต็มความจุทันที',

    'banner.waveStartTitle': 'คลื่นที่ {n} — ฝูงซอมบี้กำลังบุกเข้าประชิด!',
    'banner.waveStartSub': 'ขึ้นประจำแท่นยิงยกระดับ! ปกป้องแนวกำแพงค่ายไว้ให้ได้!',
    'banner.waveClearTitle': 'สกัดกั้นคลื่นที่ {n} สำเร็จ — ได้รับเงินรางวัล +${reward}',
    'banner.waveClearSub': 'เริ่มช่วงเตรียมตัว 3:00 นาที เดินไปที่จุดเสบียงเพื่อซื้อกระสุนและระเบิดมือ',
    'banner.prepSkippedTitle': 'ผู้พิทักษ์ทั้งหมดเข้าประจำแนวกำแพง',
    'banner.prepSkippedSub': 'ข้ามช่วงเวลาเตรียมการ — ตรวจพบฝูงซอมบี้กำลังเคลื่อนผ่านสายหมอก!',

    'radio.deploy': 'พลาธิการ: ยินดีต้อนรับสู่ค่ายรุ่งอรุณ ปีนขึ้นแท่นยิงได้เลย คลื่นแรกกำลังมา',
    'radio.prepRoutine': 'เวรยามค่าย: ผู้รอดชีวิตกำลังพักผิงไฟ ทหารแนวหน้ากำลังตรวจเช็กอาวุธ',
    'radio.defendersReady': 'หัวหน้าหมู่: ผู้พิทักษ์ทั้ง 8 นายประจำตำแหน่งบนแท่นยิงรอบกำแพงพร้อมรบ!',
    'radio.lowAmmo': 'พลาธิการ: กระสุนใกล้หมด! เดินมาเติมกระสุนที่คลังแสงเหนือหรือโต๊ะสรรพาวุธใต้',
    'radio.bought': 'พลาธิการ: เบิกจ่ายสำเร็จ — เพิ่ม {item} เข้าสู่สัมภาระแล้ว',
    'radio.allyCallout1': 'ยามทิศเหนือ: พบการเคลื่อนไหวที่แนวป่าสน! เปิดฉากยิงสกัด!',
    'radio.allyCallout2': 'หอคอยสังเกตการณ์: ซอมบี้ประชิดแท่งแบริเออร์คอนกรีตแล้ว ยิงกดไว้!',
    'radio.allyCallout3': 'แท่นยิงทิศตะวันออก: กำลังเปลี่ยนซองกระสุน! ช่วยยิงคุ้มกันด้วย!',
    'radio.survivorChat1': 'ชาวค่าย: เติมฟืนไว้หน่อย... ลมหนาวในหุบเขาแบล็กไพน์แรงขึ้นทุกคืน',
    'radio.survivorChat2': 'ชาวค่าย: ขอไปงีบพักที่โรงนอนฝั่งตะวันตกก่อนเสียงไซเรนรอบหน้าจะดังนะ',

    'gameover.eyebrow': 'แนวป้องกันแตกพ่าย // สูญเสียค่ายผู้รอดชีวิต',
    'gameover.title': 'ค่ายผู้รอดชีวิตล่มสลายแล้ว',
    'gameover.summary':
      'ฝูงซอมบี้ทำลายแนวป้องกันส่วนรวมของค่ายลงในคลื่นที่ {wave} จัดเตรียมยุทโธปกรณ์และกลับมาปกป้องค่ายอีกครั้ง',
    'gameover.wavesSurvived': 'คลื่นที่ผ่านได้',
    'gameover.zombiesEliminated': 'ซอมบี้ที่กำจัด',
    'gameover.headshots': 'ยิงศีรษะแม่นยำ',
    'gameover.restart': 'สร้างแนวป้องกันใหม่และสู้ต่อ',
  },
};

type Listener = (lang: Language) => void;

class I18nManager {
  private current: Language = 'en';
  private listeners: Set<Listener> = new Set();

  constructor() {
    const saved = localStorage.getItem('outpost_dawn_lang');
    if (saved === 'en' || saved === 'th') {
      this.current = saved;
    }
  }

  public get lang(): Language {
    return this.current;
  }

  public t(key: string, params?: Record<string, string | number>): string {
    let str = DICT[this.current][key] ?? DICT.en[key] ?? key;
    if (params) {
      for (const [k, v] of Object.entries(params)) {
        str = str.replaceAll(`{${k}}`, String(v));
      }
    }
    return str;
  }

  public setLanguage(lang: Language): void {
    if (this.current === lang) {
      this.applyToDOM();
      return;
    }
    this.current = lang;
    localStorage.setItem('outpost_dawn_lang', lang);
    document.documentElement.lang = lang;
    this.applyToDOM();
    for (const cb of this.listeners) {
      cb(lang);
    }
  }

  public onChange(cb: Listener): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  public applyToDOM(): void {
    document.documentElement.lang = this.current;
    const nodes = document.querySelectorAll<HTMLElement>('[data-i18n]');
    nodes.forEach((el) => {
      const key = el.dataset.i18n;
      if (key) {
        el.textContent = this.t(key);
      }
    });
    document.querySelectorAll<HTMLButtonElement>('.lang-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.lang === this.current);
    });
  }
}

export const i18n = new I18nManager();
