import * as THREE from 'three';

/**
 * Generates high-detail procedural PBR textures for conifer pine boughs,
 * tactical cordura/leather FPS gloves, muzzle flashes, volumetric smoke puffs,
 * and graceful PBR material fallbacks.
 */
export class ProceduralPBR {
  /**
   * High-detail alpha-tested evergreen pine branch frond (albedo+alpha & normal)
   * so conifer trees in Blackpine Valley have realistic needle clusters, never cones.
   */
  public static createPineBoughTextures(): {
    map: THREE.CanvasTexture;
    normalMap: THREE.CanvasTexture;
  } {
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, size, size);

    const nCanvas = document.createElement('canvas');
    nCanvas.width = size;
    nCanvas.height = size;
    const nCtx = nCanvas.getContext('2d')!;
    nCtx.fillStyle = 'rgb(128,128,255)';
    nCtx.fillRect(0, 0, size, size);

    // Central woody twig + sub-twigs
    const drawTwig = (
      x0: number,
      y0: number,
      angle: number,
      length: number,
      width: number,
      depth: number
    ) => {
      const x1 = x0 + Math.cos(angle) * length;
      const y1 = y0 + Math.sin(angle) * length;

      // Needle clusters along twig
      const steps = Math.max(10, Math.floor(length / 4.2));
      for (let i = 2; i <= steps; i++) {
        const t = i / steps;
        const px = x0 + (x1 - x0) * t;
        const py = y0 + (y1 - y0) * t;
        const needleCount = depth === 0 ? 7 : 5;
        for (let k = 0; k < needleCount; k++) {
          const side = k % 2 === 0 ? 1 : -1;
          const spread = (0.36 + ((k * 17 + i * 7) % 10) * 0.042) * side;
          const nAngle = angle + spread;
          const nLen = (depth === 0 ? 36 : 26) * (1 - t * 0.35) * (0.8 + ((i * 13 + k) % 5) * 0.08);
          const nx = px + Math.cos(nAngle) * nLen;
          const ny = py + Math.sin(nAngle) * nLen;

          const shade = 26 + ((i * 11 + k * 19) % 24);
          const green = 52 + ((i * 7 + k * 23) % 34);
          ctx.strokeStyle = `rgba(${shade}, ${green}, ${Math.floor(shade * 0.82)}, 0.96)`;
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(nx, ny);
          ctx.stroke();

          // Normal perturbation per needle cluster
          const nxVal = Math.floor(128 + Math.cos(nAngle) * 52);
          const nyVal = Math.floor(128 + Math.sin(nAngle) * 52);
          nCtx.strokeStyle = `rgb(${nxVal}, ${nyVal}, 225)`;
          nCtx.lineWidth = 2.4;
          nCtx.beginPath();
          nCtx.moveTo(px, py);
          nCtx.lineTo(nx, ny);
          nCtx.stroke();
        }
      }

      // Woody stem drawn cleanly
      ctx.strokeStyle = '#3b2b1f';
      ctx.lineWidth = width;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();

      if (depth < 2) {
        const branches = depth === 0 ? 7 : 3;
        for (let b = 1; b <= branches; b++) {
          const bt = b / (branches + 0.6);
          const bx = x0 + (x1 - x0) * bt;
          const by = y0 + (y1 - y0) * bt;
          const subLen = length * (0.46 - bt * 0.22);
          drawTwig(bx, by, angle + 0.58, subLen, width * 0.62, depth + 1);
          drawTwig(bx, by, angle - 0.58, subLen, width * 0.62, depth + 1);
        }
      }
    };

    drawTwig(size * 0.5, size * 0.96, -Math.PI / 2, size * 0.88, 6.0, 0);

    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.needsUpdate = true;

    const normalMap = new THREE.CanvasTexture(nCanvas);
    normalMap.needsUpdate = true;

    return { map, normalMap };
  }

  /**
   * Tactical ripstop sleeve & leather combat glove PBR maps for realistic FPS viewmodel arms.
   */
  public static createTacticalFabricPBR(
    baseHex: string,
    weaveScale = 4,
    isLeather = false
  ): {
    map: THREE.CanvasTexture;
    normalMap: THREE.CanvasTexture;
    roughnessMap: THREE.CanvasTexture;
  } {
    const size = 256;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, size, size);

    const nc = document.createElement('canvas');
    nc.width = size;
    nc.height = size;
    const nctx = nc.getContext('2d')!;
    nctx.fillStyle = 'rgb(128,128,255)';
    nctx.fillRect(0, 0, size, size);

    const rc = document.createElement('canvas');
    rc.width = size;
    rc.height = size;
    const rctx = rc.getContext('2d')!;
    const baseRough = isLeather ? 138 : 208;
    rctx.fillStyle = `rgb(${baseRough},${baseRough},${baseRough})`;
    rctx.fillRect(0, 0, size, size);

    if (!isLeather) {
      // Ripstop military twill micro-grid + subtle wear variation
      for (let y = 0; y < size; y += weaveScale) {
        ctx.fillStyle = y % (weaveScale * 4) === 0 ? 'rgba(0,0,0,0.16)' : 'rgba(255,255,255,0.04)';
        ctx.fillRect(0, y, size, 1);
        nctx.fillStyle = 'rgb(128,148,250)';
        nctx.fillRect(0, y, size, 1);
      }
      for (let x = 0; x < size; x += weaveScale) {
        ctx.fillStyle = x % (weaveScale * 4) === 0 ? 'rgba(0,0,0,0.16)' : 'rgba(0,0,0,0.05)';
        ctx.fillRect(x, 0, 1, size);
        nctx.fillStyle = 'rgb(148,128,250)';
        nctx.fillRect(x, 0, 1, size);
      }
    } else {
      // Fine pebbled tactical glove leather grain
      let seed = 1337;
      const rand = () => {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
      };
      for (let i = 0; i < 2400; i++) {
        const x = rand() * size;
        const y = rand() * size;
        const r = 1.2 + rand() * 2.4;
        ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.11)';
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();

        const nx = Math.floor(110 + rand() * 36);
        const ny = Math.floor(110 + rand() * 36);
        nctx.fillStyle = `rgb(${nx},${ny},242)`;
        nctx.beginPath();
        nctx.arc(x, y, r, 0, Math.PI * 2);
        nctx.fill();
      }
    }

    const wrap = (tex: THREE.CanvasTexture, srgb = false) => {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(3, 3);
      if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
      return tex;
    };

    return {
      map: wrap(new THREE.CanvasTexture(c), true),
      normalMap: wrap(new THREE.CanvasTexture(nc)),
      roughnessMap: wrap(new THREE.CanvasTexture(rc)),
    };
  }

  /**
   * Soft radial volumetric smoke / dust / blood mist sprite texture.
   */
  public static createSoftSmokeTexture(): THREE.CanvasTexture {
    const size = 128;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d')!;

    for (let i = 0; i < 7; i++) {
      const ox = size * 0.5 + Math.cos(i * 0.95) * (i === 0 ? 0 : 12);
      const oy = size * 0.5 + Math.sin(i * 1.15) * (i === 0 ? 0 : 12);
      const rad = i === 0 ? size * 0.46 : size * 0.34;
      const g = ctx.createRadialGradient(ox, oy, 2, ox, oy, rad);
      g.addColorStop(0, 'rgba(255,255,255,0.34)');
      g.addColorStop(0.48, 'rgba(235,235,235,0.16)');
      g.addColorStop(1, 'rgba(200,200,200,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(ox, oy, rad, 0, Math.PI * 2);
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  /**
   * Cinematic multi-spike muzzle flash flare texture.
   */
  public static createMuzzleFlashTexture(): THREE.CanvasTexture {
    const size = 256;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d')!;
    const cx = size / 2;
    const cy = size / 2;

    // Outer hot amber halo
    const halo = ctx.createRadialGradient(cx, cy, 4, cx, cy, size * 0.46);
    halo.addColorStop(0, 'rgba(255,252,232,1)');
    halo.addColorStop(0.22, 'rgba(255,196,92,0.88)');
    halo.addColorStop(0.55, 'rgba(245,112,28,0.32)');
    halo.addColorStop(1, 'rgba(220,60,10,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, size, size);

    // Asymmetric gas-port flash jets
    ctx.save();
    ctx.translate(cx, cy);
    for (let i = 0; i < 6; i++) {
      ctx.rotate(Math.PI / 3 + (i % 2) * 0.08);
      const len = i % 2 === 0 ? size * 0.47 : size * 0.31;
      const g = ctx.createLinearGradient(0, 0, len, 0);
      g.addColorStop(0, 'rgba(255,250,220,0.95)');
      g.addColorStop(0.5, 'rgba(255,168,58,0.55)');
      g.addColorStop(1, 'rgba(255,90,20,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(0, -11);
      ctx.lineTo(len, 0);
      ctx.lineTo(0, 11);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  /**
   * Procedural fallback PBR material set if any external texture path is ever offline/missing.
   */
  public static createFallbackPBRMaterial(colorHex: number, roughness = 0.85, metalness = 0.08): THREE.MeshStandardMaterial {
    const maps = ProceduralPBR.createTacticalFabricPBR(
      '#' + new THREE.Color(colorHex).getHexString(),
      6,
      true
    );
    return new THREE.MeshStandardMaterial({
      map: maps.map,
      normalMap: maps.normalMap,
      roughness,
      metalness,
    });
  }
}
