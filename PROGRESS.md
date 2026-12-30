# Outpost Dawn: Zombie Base Defense — Development Progress

## Architecture & Milestones

- [x] **Milestone 0 — Project Scaffolding & CC0/MIT Asset Pipeline**
  - Initialized Vite + TypeScript + Three.js engine in `/home/antigravity/bouds/bouds`.
  - Created `scripts/fetch_assets.py` to source verified CC0 (Poly Haven) and MIT (Three.js, `teeeece/all_alone`, `VirtualNubs/NXR`) 3D `.gltf`/`.glb` models, PBR texture maps (albedo, normal, ARM/roughness/metallic), sunset HDRI (`belfast_sunset_puresky_1k.hdr`), and spatial audio samples into `public/assets/` with `public/assets/manifest.json` for offline/browser play.
  - Added GPU material caching, LOD2/LOD3 mesh pruning, and optimized texture resolutions for responsive WebGL performance.
- [x] **Milestone 1 — Photorealistic Fortified Camp World, PBR Materials, Lighting & Post-Processing**
  - HDRI IBL + golden-hour directional sun shadows + exponential dusk mist + ACES Filmic tone mapping.
  - Reinforced perimeter walls, concrete barriers, corrugated metal & sandbag emplacements, 4 climbable elevated guard platforms, 2 tall corner watchtowers, 2 physical supply stations (Quartermaster Armory & Ordnance Bench), West sleeping quarters, Central campfire communal area, outer pine wilderness, abandoned vehicles, and multi-story PBR abandoned ruins.
- [x] **Milestone 2 — FPS Controller, Realistic Articulated Viewmodel Arms, Weapons & Gunplay**
  - Pointer-lock mouse look, smooth collision-checked movement, sprinting, jumping, ramp/stair climbing onto guard platforms & watchtowers.
  - Pistol (`service_pistol`), Assault Rifle (`M4A1`), Heavy Squad Machine Gun (`RPK/AK`), and Throwable Fragmentation Grenades (`stick_grenade`).
  - Articulated gloved tactical arms aligned to weapon grips, ADS iron-sight/optic alignment, recoil recovery, procedural reload choreography, brass shell ejection, and hitmarkers.
- [x] **Milestone 3 — Animated PBR Zombies, Wave Director & Shared Camp Health**
  - Motion-captured PBR normal-mapped zombies (`walk_1_loop`, `idle_1_loop`, `attack_window`, `death_1`) with shambler, runner, and brute variants + headshot multipliers & decapitation mesh swap.
  - Large persistent shared Camp Health pool (5,000 HP; no individual player health bar; game over when Camp Health reaches 0).
  - Wave progression, wave cash rewards, and 3-minute preparation phase with instant Skip Prep button (`F`).
- [x] **Milestone 4 — 8 Allied AI Defenders, Living Camp NPCs & Physical Supply Economy**
  - 8 perimeter tactical AI defenders (`Soldier.glb`) armed with rifles, machine guns, and pistols: hold perimeter platforms during waves, aim/track/shoot approaching zombies with muzzle flashes & spatial gunfire, and patrol/inspect gear during prep phases before returning to defensive posts.
  - Civilian camp survivors (`Michelle.glb`, `SurvivorMale.glb`) walking naturally around camp, sitting by the campfire, resting/sleeping on cots in sleeping quarters, and socializing between waves.
  - Physical Supply Stations requiring proximity interaction (`E`) to purchase Pistol/Rifle/MG ammo and Grenades using wave reward cash.
- [x] **Milestone 5 — Cinematic VFX, Synchronized Spatial 3D Audio, HUD & Full Thai Localization**
  - Muzzle flashes, dynamic point-light bursts, bullet tracers, flesh/blood & surface dust/spark impacts, lingering smoke, and multi-layered grenade explosions with shockwave & debris.
  - Synchronized WebAudio 3D spatial soundscapes: zombie groans/attacks, gunshots, reloads, distant gunfire, footsteps, crackling campfire, wind, and subtle survivor chatter.
  - Tactical HUD (Camp Health bar & breach warnings, Wave/Zombie counter, 3:00 Prep Timer + Skip button, Weapon/Ammo/Grenades, Cash, Proximity Shop UI) with full **English / ภาษาไทย (EN/TH)** localization and instant live toggle updating DOM, Supply Shop items, weapon HUD, and active radio feed messages.
  - Verified zero TypeScript or Vite build errors (`npx tsc --noEmit && npm run build`).
