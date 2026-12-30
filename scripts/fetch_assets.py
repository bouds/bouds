#!/usr/bin/env python3
"""
Downloads verified CC0 (Poly Haven) and MIT (Three.js, teeeece/all_alone, VirtualNubs/NXR)
3D models, PBR textures, HDRI lighting, and spatial audio assets into public/assets/,
and generates public/assets/manifest.json for offline/browser execution.
"""

import concurrent.futures
import json
import os
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ASSETS_DIR = ROOT / "public" / "assets"
UA = {"User-Agent": "Mozilla/5.0 (ZombieBaseDefense-AssetPipeline/1.0)"}


def fetch_bytes(url: str, retries: int = 3) -> bytes:
    last_err = None
    for _ in range(retries):
        try:
            req = urllib.request.Request(url, headers=UA)
            with urllib.request.urlopen(req, timeout=45) as resp:
                return resp.read()
        except Exception as e:
            last_err = e
    raise RuntimeError(f"Failed to download {url}: {last_err}")


def download_file(url: str, dest: Path) -> bool:
    if dest.exists() and dest.stat().st_size > 64:
        return True
    dest.parent.mkdir(parents=True, exist_ok=True)
    data = fetch_bytes(url)
    dest.write_bytes(data)
    return True


def fetch_polyhaven_gltf(asset_id: str, res: str = "1k") -> str | None:
    meta_url = f"https://api.polyhaven.com/files/{asset_id}"
    try:
        meta = json.loads(fetch_bytes(meta_url).decode("utf-8"))
        if "gltf" not in meta:
            print(f"[WARN] Poly Haven model {asset_id} has no gltf format")
            return None
        chosen_res = res if res in meta["gltf"] else list(meta["gltf"].keys())[0]
        gltf_info = meta["gltf"][chosen_res]["gltf"]
        out_dir = ASSETS_DIR / "models" / "polyhaven" / asset_id
        gltf_filename = Path(gltf_info["url"]).name
        download_file(gltf_info["url"], out_dir / gltf_filename)
        for rel_path, inc_info in gltf_info.get("include", {}).items():
            download_file(inc_info["url"], out_dir / rel_path)
        rel_out = f"/assets/models/polyhaven/{asset_id}/{gltf_filename}"
        print(f"[OK] Poly Haven Model: {asset_id} -> {rel_out}")
        return rel_out
    except Exception as e:
        print(f"[ERR] Poly Haven Model {asset_id}: {e}")
        return None


def fetch_polyhaven_texture(asset_id: str, res: str = "1k") -> dict | None:
    meta_url = f"https://api.polyhaven.com/files/{asset_id}"
    try:
        meta = json.loads(fetch_bytes(meta_url).decode("utf-8"))
        out_dir = ASSETS_DIR / "textures" / asset_id
        maps = {}
        # Diffuse / albedo
        for diff_key in ("Diffuse", "col_1", "col_01", "Albedo"):
            if diff_key in meta and res in meta[diff_key]:
                fmt = "jpg" if "jpg" in meta[diff_key][res] else list(meta[diff_key][res].keys())[0]
                url = meta[diff_key][res][fmt]["url"]
                fname = Path(url).name
                download_file(url, out_dir / fname)
                maps["albedo"] = f"/assets/textures/{asset_id}/{fname}"
                break
        # Normal OpenGL
        if "nor_gl" in meta and res in meta["nor_gl"]:
            fmt = "jpg" if "jpg" in meta["nor_gl"][res] else list(meta["nor_gl"][res].keys())[0]
            url = meta["nor_gl"][res][fmt]["url"]
            fname = Path(url).name
            download_file(url, out_dir / fname)
            maps["normal"] = f"/assets/textures/{asset_id}/{fname}"
        # ARM (AO + Roughness + Metallic)
        if "arm" in meta and res in meta["arm"]:
            fmt = "jpg" if "jpg" in meta["arm"][res] else list(meta["arm"][res].keys())[0]
            url = meta["arm"][res][fmt]["url"]
            fname = Path(url).name
            download_file(url, out_dir / fname)
            maps["arm"] = f"/assets/textures/{asset_id}/{fname}"
        elif "Rough" in meta and res in meta["Rough"]:
            fmt = "jpg" if "jpg" in meta["Rough"][res] else list(meta["Rough"][res].keys())[0]
            url = meta["Rough"][res][fmt]["url"]
            fname = Path(url).name
            download_file(url, out_dir / fname)
            maps["roughness"] = f"/assets/textures/{asset_id}/{fname}"
        print(f"[OK] Poly Haven Texture: {asset_id} -> {list(maps.keys())}")
        return maps
    except Exception as e:
        print(f"[ERR] Poly Haven Texture {asset_id}: {e}")
        return None


def fetch_polyhaven_hdri(asset_id: str, res: str = "2k") -> str | None:
    meta_url = f"https://api.polyhaven.com/files/{asset_id}"
    try:
        meta = json.loads(fetch_bytes(meta_url).decode("utf-8"))
        hdri = meta.get("hdri", {})
        chosen_res = res if res in hdri else ("1k" if "1k" in hdri else list(hdri.keys())[0])
        fmt = "hdr" if "hdr" in hdri[chosen_res] else list(hdri[chosen_res].keys())[0]
        url = hdri[chosen_res][fmt]["url"]
        fname = Path(url).name
        dest = ASSETS_DIR / "hdri" / fname
        download_file(url, dest)
        rel = f"/assets/hdri/{fname}"
        print(f"[OK] Poly Haven HDRI: {asset_id} -> {rel}")
        return rel
    except Exception as e:
        print(f"[ERR] Poly Haven HDRI {asset_id}: {e}")
        return None


def main():
    ASSETS_DIR.mkdir(parents=True, exist_ok=True)

    polyhaven_models = [
        # Weapons & Ordnance
        "service_pistol",
        "bolt_action_rifle_7_62",
        "stick_grenade",
        "ammo_box",
        # Fortifications, Barriers, Ruins
        "concrete_road_barrier",
        "concrete_road_barrier_02",
        "modular_chainlink_fence",
        "modular_factory_facade",
        "modular_urban_apartments_facade",
        "covered_car",
        "old_tyre",
        "cement_bag",
        # Camp Structures, Supply, Sleeping & Communal
        "stone_fire_pit",
        "barrel_stove",
        "Barrel_01",
        "Barrel_02",
        "old_military_crate",
        "wooden_military_crate",
        "wooden_crate_01",
        "steel_frame_shelves_01",
        "medical_box",
        "metal_jerrycan_green",
        "vintage_radio_transceiver",
        "portable_generator",
        "flood_lights",
        "Lantern_01",
        "old_bed_frame",
        "WoodenTable_01",
        "WoodenChair_01",
        "folding_wooden_stool",
        "wooden_picnic_table",
        "Sofa_01",
        "wooden_ladder",
        # Wilderness
        "dead_tree_trunk",
        "boulder_01",
        "rock_moss_set_01",
        "shrub_01",
    ]

    polyhaven_textures = [
        "brown_mud_leaves_01",
        "aerial_grass_rock",
        "asphalt_02",
        "box_profile_metal_sheet",
        "brown_planks_03",
        "concrete_layers_02",
        "brick_wall_006",
        "bark_willow_02",
    ]

    direct_downloads = {
        # Rigged Characters (Three.js MIT)
        "models/characters/Soldier.glb": "https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/models/gltf/Soldier.glb",
        "models/characters/Michelle.glb": "https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/models/gltf/Michelle.glb",
        "models/characters/SurvivorMale.glb": "https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/models/gltf/readyplayer.me.glb",
        # Rigged Zombie + 2K PBR Albedo & Normal (teeeece/all_alone MIT)
        "models/characters/zombie.glb": "https://raw.githubusercontent.com/teeeece/all_alone/main/src/characters/zombie/model/zombie.glb",
        "models/characters/zombie_diff_2k.png": "https://raw.githubusercontent.com/teeeece/all_alone/main/src/characters/zombie/model/zombie_diff_2k.png",
        "models/characters/zombie_norm_2k.png": "https://raw.githubusercontent.com/teeeece/all_alone/main/src/characters/zombie/model/zombie_norm_2k.png",
        # Tactical Firearms + PBR Maps (VirtualNubs/NXR MIT)
        "models/weapons/m4a1/m4a1.glb": "https://raw.githubusercontent.com/VirtualNubs/NXR/master/addons/nxr/assets/models/guns/M4A1/m4a1.glb",
        "models/weapons/m4a1/baseColor.png": "https://raw.githubusercontent.com/VirtualNubs/NXR/master/addons/nxr/assets/models/guns/M4A1_Base_Color.png",
        "models/weapons/m4a1/normal.png": "https://raw.githubusercontent.com/VirtualNubs/NXR/master/addons/nxr/assets/models/guns/M4A1/M4A1_Normal.png",
        "models/weapons/m4a1/roughness.png": "https://raw.githubusercontent.com/VirtualNubs/NXR/master/addons/nxr/assets/models/guns/M4A1/M4A1_Roughness.png",
        "models/weapons/m4a1/metallic.png": "https://raw.githubusercontent.com/VirtualNubs/NXR/master/addons/nxr/assets/models/guns/M4A1/M4A1_Metallic.png",
        "models/weapons/ak/ak.glb": "https://raw.githubusercontent.com/VirtualNubs/NXR/master/addons/nxr/assets/models/guns/AK-47/ak.glb",
        "models/weapons/ak/baseColor.png": "https://raw.githubusercontent.com/VirtualNubs/NXR/master/addons/nxr/assets/models/guns/AK-47/ak_AK47_Base_Color.png",
        "models/weapons/ak/normal.png": "https://raw.githubusercontent.com/VirtualNubs/NXR/master/addons/nxr/assets/models/guns/AK-47/AK47_Normal_DirectX.png",
        "models/weapons/ak/roughness.png": "https://raw.githubusercontent.com/VirtualNubs/NXR/master/addons/nxr/assets/models/guns/AK-47/AK47_Roughness.png",
        "models/weapons/ak/metallic.png": "https://raw.githubusercontent.com/VirtualNubs/NXR/master/addons/nxr/assets/models/guns/AK-47/AK47_Metallic.png",
        # Spatial Audio Samples (MIT)
        "audio/pistol_fire.ogg": "https://raw.githubusercontent.com/VirtualNubs/NXR/master/addons/nxr/assets/audio/sfx/firearm/pistol_fire.ogg",
        "audio/pistol_mag_in.ogg": "https://raw.githubusercontent.com/VirtualNubs/NXR/master/addons/nxr/assets/audio/sfx/firearm/pistol/mag%20in.ogg",
        "audio/pistol_mag_out.ogg": "https://raw.githubusercontent.com/VirtualNubs/NXR/master/addons/nxr/assets/audio/sfx/firearm/pistol/mag%20out.ogg",
        "audio/pistol_slide_back.ogg": "https://raw.githubusercontent.com/VirtualNubs/NXR/master/addons/nxr/assets/audio/sfx/firearm/pistol/slide%20back.ogg",
        "audio/pistol_slide_forward.ogg": "https://raw.githubusercontent.com/VirtualNubs/NXR/master/addons/nxr/assets/audio/sfx/firearm/pistol/slide%20forward.ogg",
        "audio/rifle_fire.wav": "https://raw.githubusercontent.com/VirtualNubs/NXR/master/addons/nxr/assets/audio/sfx/firearm/ak/shot.wav",
        "audio/rifle_bolt_back.wav": "https://raw.githubusercontent.com/VirtualNubs/NXR/master/addons/nxr/assets/audio/sfx/firearm/ak/slide_back.wav",
        "audio/rifle_bolt_forward.wav": "https://raw.githubusercontent.com/VirtualNubs/NXR/master/addons/nxr/assets/audio/sfx/firearm/ak/slide_forward.wav",
        "audio/heavy_fire.ogg": "https://raw.githubusercontent.com/VirtualNubs/NXR/master/addons/nxr/assets/audio/sfx/firearm/sniper/sniper_shot.ogg",
        "audio/range_ambience.ogg": "https://raw.githubusercontent.com/VirtualNubs/NXR/master/addons/nxr/assets/audio/sfx/ambience/range_ambience.ogg",
        "audio/empty_click.ogg": "https://raw.githubusercontent.com/teeeece/all_alone/main/src/weapons/audio/empty_gun_click.ogg",
        "audio/buy.ogg": "https://raw.githubusercontent.com/teeeece/all_alone/main/src/interactables/gun_wall_buy/buy.ogg",
        "audio/wood_break.ogg": "https://raw.githubusercontent.com/teeeece/all_alone/main/src/interactables/boarded_window/wooden_board_pull_away.ogg",
        "audio/footstep_player.ogg": "https://raw.githubusercontent.com/teeeece/all_alone/main/src/characters/player/audio/footstep.ogg",
        "audio/footstep_zombie.ogg": "https://raw.githubusercontent.com/teeeece/all_alone/main/src/characters/zombie/audio/footstep.ogg",
        "audio/zombie_groan_1.mp3": "https://raw.githubusercontent.com/teeeece/all_alone/main/src/characters/zombie/audio/groan_1.mp3",
        "audio/zombie_groan_2.mp3": "https://raw.githubusercontent.com/teeeece/all_alone/main/src/characters/zombie/audio/groan_2.mp3",
        "audio/zombie_groan_3.mp3": "https://raw.githubusercontent.com/teeeece/all_alone/main/src/characters/zombie/audio/groan_3.mp3",
        "audio/zombie_groan_4.mp3": "https://raw.githubusercontent.com/teeeece/all_alone/main/src/characters/zombie/audio/groan_4.mp3",
        "audio/zombie_groan_5.mp3": "https://raw.githubusercontent.com/teeeece/all_alone/main/src/characters/zombie/audio/groan_5.mp3",
        "audio/zombie_attack_1.mp3": "https://raw.githubusercontent.com/teeeece/all_alone/main/src/characters/zombie/audio/attack_1.mp3",
        "audio/zombie_attack_2.mp3": "https://raw.githubusercontent.com/teeeece/all_alone/main/src/characters/zombie/audio/attack_2.mp3",
        "audio/zombie_attack_3.mp3": "https://raw.githubusercontent.com/teeeece/all_alone/main/src/characters/zombie/audio/attack_3.mp3",
    }

    manifest = {
        "version": "1.0.0",
        "hdri": {},
        "textures": {},
        "models": {},
        "characters": {
            "soldier": "/assets/models/characters/Soldier.glb",
            "survivor_female": "/assets/models/characters/Michelle.glb",
            "survivor_male": "/assets/models/characters/SurvivorMale.glb",
            "zombie": {
                "model": "/assets/models/characters/zombie.glb",
                "albedo": "/assets/models/characters/zombie_diff_2k.png",
                "normal": "/assets/models/characters/zombie_norm_2k.png",
            },
        },
        "weapons": {
            "pistol": {
                "model": "",  # populated from service_pistol
            },
            "rifle": {
                "model": "/assets/models/weapons/m4a1/m4a1.glb",
                "albedo": "/assets/models/weapons/m4a1/baseColor.png",
                "normal": "/assets/models/weapons/m4a1/normal.png",
                "roughness": "/assets/models/weapons/m4a1/roughness.png",
                "metallic": "/assets/models/weapons/m4a1/metallic.png",
            },
            "machinegun": {
                "model": "/assets/models/weapons/ak/ak.glb",
                "albedo": "/assets/models/weapons/ak/baseColor.png",
                "normal": "/assets/models/weapons/ak/normal.png",
                "roughness": "/assets/models/weapons/ak/roughness.png",
                "metallic": "/assets/models/weapons/ak/metallic.png",
            },
            "grenade": {
                "model": "",  # populated from stick_grenade
            },
        },
        "audio": {},
    }

    print("=== Fetching HDRI ===")
    hdri_path = fetch_polyhaven_hdri("belfast_sunset_puresky", "2k")
    if hdri_path:
        manifest["hdri"]["sunset"] = hdri_path

    print("=== Fetching Poly Haven PBR Textures ===")
    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as ex:
        futs = {ex.submit(fetch_polyhaven_texture, tid, "1k"): tid for tid in polyhaven_textures}
        for fut in concurrent.futures.as_completed(futs):
            tid = futs[fut]
            res = fut.result()
            if res:
                manifest["textures"][tid] = res

    print("=== Fetching Poly Haven CC0 3D Models ===")
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as ex:
        futs = {ex.submit(fetch_polyhaven_gltf, mid, "1k"): mid for mid in polyhaven_models}
        for fut in concurrent.futures.as_completed(futs):
            mid = futs[fut]
            res = fut.result()
            if res:
                manifest["models"][mid] = res

    if "service_pistol" in manifest["models"]:
        manifest["weapons"]["pistol"]["model"] = manifest["models"]["service_pistol"]
    if "stick_grenade" in manifest["models"]:
        manifest["weapons"]["grenade"]["model"] = manifest["models"]["stick_grenade"]

    print("=== Fetching MIT Characters, Weapons & Audio ===")
    def _dl_pair(rel_and_url):
        rel, url = rel_and_url
        dest = ASSETS_DIR / rel
        try:
            download_file(url, dest)
            print(f"[OK] Direct: {rel}")
            return rel, f"/assets/{rel}"
        except Exception as e:
            print(f"[ERR] Direct {rel}: {e}")
            return rel, None

    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as ex:
        for rel, pub in ex.map(_dl_pair, direct_downloads.items()):
            if pub and rel.startswith("audio/"):
                key = Path(rel).stem
                manifest["audio"][key] = pub

    manifest_path = ASSETS_DIR / "manifest.json"
    manifest_path.write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    print(f"\n=== Wrote manifest to {manifest_path} ===")
    print(f"Models: {len(manifest['models'])}, Textures: {len(manifest['textures'])}, Audio: {len(manifest['audio'])}")


if __name__ == "__main__":
    main()
