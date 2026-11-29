import * as THREE from 'three';

/**
 * Procedural texture generators for realistic industrial shipyard surfaces,
 * workshop roofs/facades, asphalt roads, steel staging pads, and ocean normals.
 */

export function createWaterNormalTexture(): THREE.CanvasTexture {
  const size = 256;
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
}

export function createConcreteApronTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#dde3ea';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle concrete wear & aggregate grain
  for (let i = 0; i < 4000; i++) {
    const shade = 195 + Math.floor(Math.random() * 38);
    ctx.fillStyle = `rgba(${shade}, ${shade + 3}, ${shade + 7}, 0.28)`;
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }

  // Expansion slab joints
  ctx.strokeStyle = 'rgba(100, 116, 139, 0.22)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 512; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 6);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createAsphaltRoadTexture(dashedDirection: 'x' | 'z' = 'x'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#484d55';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 1800; i++) {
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
}

export function createFabricationPadTexture(): THREE.CanvasTexture {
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
}

export function createCorrugatedRoofTexture(
  baseHex: string,
  ribHex: string,
  skylights = 0
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);

  ctx.fillStyle = ribHex;
  for (let x = 0; x < 512; x += 12) {
    ctx.fillRect(x, 0, 4, 512);
  }

  if (skylights > 0) {
    const step = 512 / (skylights + 1);
    for (let i = 1; i <= skylights; i++) {
      ctx.fillStyle = '#facc15';
      ctx.fillRect(28, i * step - 14, 456, 24);
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.fillRect(32, i * step - 10, 448, 6);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createWorkshopFacadeTexture(
  wallHex: string,
  stripeHex?: string,
  hasHangarDoors = true
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = wallHex;
  ctx.fillRect(0, 0, 512, 256);

  // Vertical cladding ribs
  ctx.fillStyle = 'rgba(15, 23, 42, 0.08)';
  for (let x = 0; x < 512; x += 16) {
    ctx.fillRect(x, 0, 3, 256);
  }

  // Clerestory windows near top
  ctx.fillStyle = '#1e3a5f';
  for (let x = 22; x < 490; x += 48) {
    ctx.fillRect(x, 26, 32, 34);
    ctx.fillStyle = 'rgba(125, 211, 252, 0.55)';
    ctx.fillRect(x + 3, 29, 26, 12);
    ctx.fillStyle = '#1e3a5f';
  }

  // Colored brand stripe
  if (stripeHex) {
    ctx.fillStyle = stripeHex;
    ctx.fillRect(0, 178, 512, 54);
  }

  // Industrial hangar roll-up doors
  if (hasHangarDoors) {
    [76, 226, 376].forEach((dx) => {
      ctx.fillStyle = '#334155';
      ctx.fillRect(dx, 108, 64, 148);
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 2;
      for (let ry = 122; ry < 250; ry += 14) {
        ctx.beginPath();
        ctx.moveTo(dx + 2, ry);
        ctx.lineTo(dx + 62, ry);
        ctx.stroke();
      }
      // Yellow safety frame
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 3;
      ctx.strokeRect(dx, 108, 64, 148);
    });
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createContainerTexture(colorHex: string): THREE.CanvasTexture {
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
}

export function createSignLabelSprite(
  title: string,
  subtitle?: string,
  accentHex = '#00d2ff',
  scaleW = 20
): THREE.Sprite {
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

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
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
