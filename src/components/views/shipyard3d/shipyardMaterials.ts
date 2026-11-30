import * as THREE from 'three';

/**
 * Procedural texture generators for realistic industrial shipyard surfaces,
 * workshop roofs/facades, asphalt roads, steel staging pads, and ocean normals.
 * Textures are cached in memory and marked shared so view switches never regenerate canvases.
 */

const textureCache = new Map<string, THREE.CanvasTexture>();

export function markSharedResource<
  T extends THREE.BufferGeometry | THREE.Material | THREE.Texture
>(res: T): T {
  res.userData.__sharedCache = true;
  return res;
}

function getOrCreateTexture(
  cacheKey: string,
  factory: () => THREE.CanvasTexture
): THREE.CanvasTexture {
  const cached = textureCache.get(cacheKey);
  if (cached) return cached;
  const tex = markSharedResource(factory());
  textureCache.set(cacheKey, tex);
  return tex;
}

const TEXTURE_SLOTS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'alphaMap'] as const;

export function disposeObjectTree(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (
      obj instanceof THREE.Mesh ||
      obj instanceof THREE.LineSegments ||
      obj instanceof THREE.Line ||
      obj instanceof THREE.Points
    ) {
      if (obj.geometry && !obj.geometry.userData?.__sharedCache) {
        obj.geometry.dispose();
      }
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach((m) => {
        if (!m || m.userData?.__sharedCache) return;
        const anyMat = m as unknown as Record<string, unknown>;
        TEXTURE_SLOTS.forEach((slot) => {
          const tex = anyMat[slot];
          if (tex instanceof THREE.Texture && !tex.userData?.__sharedCache) {
            tex.dispose();
          }
        });
        m.dispose();
      });
    } else if (obj instanceof THREE.Sprite) {
      if (obj.material && !obj.material.userData?.__sharedCache) {
        if (obj.material.map && !obj.material.map.userData?.__sharedCache) {
          obj.material.map.dispose();
        }
        obj.material.dispose();
      }
    }
  });
}

export function createWaterNormalTexture(): THREE.CanvasTexture {
  return getOrCreateTexture('water_normals_128', () => {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const imgData = ctx.createImageData(size, size);
    const data = imgData.data;

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const u = (x / size) * Math.PI * 2;
        const v = (y / size) * Math.PI * 2;
        const dx =
          Math.cos(u * 4 + v * 2) * 0.4 +
          Math.cos(u * 9 - v * 5) * 0.25 +
          Math.sin(u * 14 + v * 11) * 0.15;
        const dy =
          Math.sin(v * 5 + u * 3) * 0.4 +
          Math.sin(v * 8 + u * 6) * 0.25 +
          Math.cos(v * 13 - u * 9) * 0.15;
        const idx = (y * size + x) * 4;
        data[idx] = Math.floor((dx * 0.5 + 0.5) * 255);
        data[idx + 1] = Math.floor((dy * 0.5 + 0.5) * 255);
        data[idx + 2] = 235;
        data[idx + 3] = 255;
      }
    }
    ctx.putImageData(imgData, 0, 0);

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(26, 18);
    return tex;
  });
}

export function createConcreteApronTexture(): THREE.CanvasTexture {
  return getOrCreateTexture('concrete_apron_256', () => {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#dde3ea';
    ctx.fillRect(0, 0, 256, 256);

    // Subtle concrete wear & aggregate grain
    for (let i = 0; i < 1400; i++) {
      const shade = 195 + Math.floor(Math.random() * 38);
      ctx.fillStyle = `rgba(${shade}, ${shade + 3}, ${shade + 7}, 0.28)`;
      ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
    }

    // Expansion slab joints
    ctx.strokeStyle = 'rgba(100, 116, 139, 0.22)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i <= 256; i += 32) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 256);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(256, i);
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(8, 6);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  });
}

export function createAsphaltRoadTexture(dashedDirection: 'x' | 'z' = 'x'): THREE.CanvasTexture {
  return getOrCreateTexture(`asphalt_road_${dashedDirection}`, () => {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#484d55';
    ctx.fillRect(0, 0, 256, 256);

    for (let i = 0; i < 1200; i++) {
      const v = 58 + Math.floor(Math.random() * 28);
      ctx.fillStyle = `rgba(${v}, ${v + 2}, ${v + 4}, 0.35)`;
      ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
    }

    // Edge lines & center dashed lane line
    ctx.fillStyle = 'rgba(226, 232, 240, 0.72)';
    if (dashedDirection === 'x') {
      ctx.fillRect(0, 10, 256, 4);
      ctx.fillRect(0, 242, 256, 4);
      ctx.fillStyle = 'rgba(250, 204, 21, 0.85)';
      for (let x = 12; x < 256; x += 48) {
        ctx.fillRect(x, 126, 26, 4);
      }
    } else {
      ctx.fillRect(10, 0, 4, 256);
      ctx.fillRect(242, 0, 4, 256);
      ctx.fillStyle = 'rgba(250, 204, 21, 0.85)';
      for (let y = 12; y < 256; y += 48) {
        ctx.fillRect(126, y, 4, 26);
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(dashedDirection === 'x' ? 8 : 1, dashedDirection === 'z' ? 8 : 1);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  });
}

export function createFabricationPadTexture(): THREE.CanvasTexture {
  return getOrCreateTexture('fabrication_pad_256', () => {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#473a35';
    ctx.fillRect(0, 0, 256, 256);

    // Welding skid tracks & safety bay lines
    ctx.fillStyle = 'rgba(148, 163, 184, 0.25)';
    for (let y = 24; y < 256; y += 44) {
      ctx.fillRect(8, y, 240, 5);
    }
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.55)';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, 248, 248);

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 1);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  });
}

export function createCorrugatedRoofTexture(
  baseHex: string,
  ribHex: string,
  skylights = 0
): THREE.CanvasTexture {
  return getOrCreateTexture(`roof_${baseHex}_${ribHex}_${skylights}`, () => {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 256, 256);

    ctx.fillStyle = ribHex;
    for (let x = 0; x < 256; x += 8) {
      ctx.fillRect(x, 0, 3, 256);
    }

    if (skylights > 0) {
      const step = 256 / (skylights + 1);
      for (let i = 1; i <= skylights; i++) {
        ctx.fillStyle = '#facc15';
        ctx.fillRect(14, i * step - 7, 228, 12);
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.fillRect(16, i * step - 5, 224, 3);
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  });
}

export function createWorkshopFacadeTexture(
  wallHex: string,
  stripeHex?: string,
  hasHangarDoors = true
): THREE.CanvasTexture {
  return getOrCreateTexture(`facade_${wallHex}_${stripeHex || 'none'}_${hasHangarDoors}`, () => {
    const canvas = document.createElement('canvas');
    canvas.width = 384;
    canvas.height = 192;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = wallHex;
    ctx.fillRect(0, 0, 384, 192);

    // Vertical cladding ribs
    ctx.fillStyle = 'rgba(15, 23, 42, 0.08)';
    for (let x = 0; x < 384; x += 12) {
      ctx.fillRect(x, 0, 2, 192);
    }

    // Clerestory windows near top
    ctx.fillStyle = '#1e3a5f';
    for (let x = 16; x < 368; x += 36) {
      ctx.fillRect(x, 20, 24, 25);
      ctx.fillStyle = 'rgba(125, 211, 252, 0.55)';
      ctx.fillRect(x + 2, 22, 20, 9);
      ctx.fillStyle = '#1e3a5f';
    }

    // Colored brand stripe
    if (stripeHex) {
      ctx.fillStyle = stripeHex;
      ctx.fillRect(0, 134, 384, 40);
    }

    // Industrial hangar roll-up doors
    if (hasHangarDoors) {
      [57, 170, 282].forEach((dx) => {
        ctx.fillStyle = '#334155';
        ctx.fillRect(dx, 81, 48, 111);
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 1.5;
        for (let ry = 92; ry < 188; ry += 10) {
          ctx.beginPath();
          ctx.moveTo(dx + 2, ry);
          ctx.lineTo(dx + 46, ry);
          ctx.stroke();
        }
        // Yellow safety frame
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 2;
        ctx.strokeRect(dx, 81, 48, 111);
      });
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  });
}

export function createContainerTexture(colorHex: string): THREE.CanvasTexture {
  return getOrCreateTexture(`container_${colorHex}`, () => {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = colorHex;
    ctx.fillRect(0, 0, 128, 64);

    ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
    for (let x = 4; x < 124; x += 8) {
      ctx.fillRect(x, 4, 3, 56);
    }
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.lineWidth = 2;
    ctx.strokeRect(2, 2, 124, 60);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  });
}

export function createSignLabelSprite(
  title: string,
  subtitle?: string,
  accentHex = '#00d2ff',
  scaleW = 20
): THREE.Sprite {
  const texture = getOrCreateTexture(`label_${title}_${subtitle || ''}_${accentHex}`, () => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = subtitle ? 132 : 92;
    const ctx = canvas.getContext('2d')!;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = 'rgba(6, 22, 46, 0.88)';
    ctx.beginPath();
    ctx.roundRect(12, 10, 488, subtitle ? 86 : 64, 20);
    ctx.fill();

    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = accentHex;
    ctx.beginPath();
    ctx.arc(40, 42, 8, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 23px -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText(title.slice(0, 22), 60, 42);

    if (subtitle) {
      ctx.fillStyle = '#93c5fd';
      ctx.font = '19px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText(subtitle.slice(0, 32), 60, 74);

      ctx.strokeStyle = accentHex;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(256, 96);
      ctx.lineTo(256, 128);
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  });

  const mat = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: true,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(scaleW, subtitle ? scaleW * 0.26 : scaleW * 0.18, 1);
  return sprite;
}

/**
 * High-contrast industrial gantry signboard texture for 3D crane bridges and gatehouse arches.
 */
export function createGantrySignTexture(
  text = '东 南 造 船 厂',
  bgHex = '#991b1b',
  borderHex = '#fbbf24',
  textHex = '#ffffff'
): THREE.CanvasTexture {
  return getOrCreateTexture(`gantry_sign_${text}_${bgHex}_${borderHex}_${textHex}`, () => {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 224;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle metallic gradient sheen
    const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
    grad.addColorStop(0, 'rgba(255,255,255,0.16)');
    grad.addColorStop(0.5, 'rgba(255,255,255,0.02)');
    grad.addColorStop(1, 'rgba(0,0,0,0.28)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Crisp double industrial border
    ctx.strokeStyle = borderHex;
    ctx.lineWidth = 10;
    ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20);

    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 3;
    ctx.strokeRect(22, 22, canvas.width - 44, canvas.height - 44);

    // Bold industrial lettering centered cleanly
    ctx.fillStyle = textHex;
    ctx.font = '900 108px "PingFang SC", "Microsoft YaHei", "Heiti SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 4;
    ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 4);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  });
}

/**
 * Transparent white painted lettering texture meant to blend directly onto
 * painted red steel gantry beams (no background plate or border frame).
 */
export function createPaintedGantryTextTexture(
  chars: string[] = ['东', '南', '造', '船', '厂']
): THREE.CanvasTexture {
  return getOrCreateTexture(`painted_gantry_${chars.join('')}`, () => {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 192;
    const ctx = canvas.getContext('2d')!;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
    ctx.font = '900 124px "PingFang SC", "Microsoft YaHei", "Heiti SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Evenly distribute characters with balanced spacing (not cramped, not stretched)
    const marginRatio = 0.14;
    const usable = 1 - marginRatio * 2;
    const count = Math.max(1, chars.length);

    chars.forEach((ch, idx) => {
      const t = count === 1 ? 0.5 : marginRatio + (usable * idx) / (count - 1);
      const cx = canvas.width * t;
      const cy = canvas.height * 0.52;
      ctx.fillText(ch, cx, cy);
    });

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  });
}
