import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  createAsphaltRoadTexture,
  createConcreteApronTexture,
  createCorrugatedRoofTexture,
  createFabricationPadTexture,
  createPaintedGantryTextTexture,
  createSignLabelSprite,
  createWaterNormalTexture,
  createWorkshopFacadeTexture,
  markSharedResource,
} from './shipyardMaterials';
import { getQualityConfig, Shipyard3DQuality } from './shipyardQuality';
import { buildDetailedShipModel, ShipHullKind } from './shipyardVessels';

export interface AnimatedCraneRef {
  type: 'goliath' | 'portal' | 'tower';
  trolley?: THREE.Object3D;
  jibPivot?: THREE.Object3D;
  basePos: number;
  phase: number;
  speed: number;
  range: number;
}

export interface AnimatedVehicleRef {
  mesh: THREE.Object3D;
  axis: 'x' | 'z';
  min: number;
  max: number;
  speed: number;
  phase: number;
}

export interface BerthVesselMeta {
  projectId: string;
  name: string;
  dockName: string;
  zoneNumber: number;
  phase: string;
  progress: number;
  workers: number;
  kind: ShipHullKind;
  accentColor: string;
  isTugboat?: boolean;
}

function mergeStaticGeometries(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  if (parts.length === 1) return parts[0];
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return merged;
}

const latticeGeoCache = new Map<string, THREE.BufferGeometry>();
const wireEdgeMatCache = new Map<string, THREE.LineBasicMaterial>();

let cachedCloudTexture: THREE.CanvasTexture | null = null;
function createSoftCloudTexture(): THREE.CanvasTexture {
  if (cachedCloudTexture) return cachedCloudTexture;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 128);

  const puffs = [
    [128, 66, 54, 0.48],
    [82, 74, 42, 0.42],
    [174, 74, 40, 0.4],
    [106, 52, 44, 0.44],
    [152, 54, 42, 0.42],
    [52, 84, 28, 0.3],
    [204, 84, 28, 0.3],
  ];
  puffs.forEach(([cx, cy, r, alpha]) => {
    const grad = ctx.createRadialGradient(cx, cy, r * 0.12, cx, cy, r);
    grad.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
    grad.addColorStop(0.55, `rgba(242, 249, 255, ${alpha * 0.65})`);
    grad.addColorStop(1, 'rgba(230, 242, 255, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  });

  const tex = markSharedResource(new THREE.CanvasTexture(canvas));
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedCloudTexture = tex;
  return tex;
}

export function buildDaytimeSkyAndWater(
  scene: THREE.Scene,
  qualityMode: Shipyard3DQuality = 'standard'
) {
  const quality = getQualityConfig(qualityMode);
  const skyGeo = new THREE.SphereGeometry(
    2200,
    quality.enableCloudsAndWaves ? 32 : 20,
    quality.enableCloudsAndWaves ? 20 : 12
  );
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      sunDir: { value: new THREE.Vector3(-115, 150, -85).normalize() },
      topColor: { value: new THREE.Color(0x2878d8) },
      midColor: { value: new THREE.Color(0x6bb7f0) },
      horizonColor: { value: new THREE.Color(0xcde7fa) },
      belowHorizonColor: { value: new THREE.Color(0xb8dbf2) },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: quality.enableCloudsAndWaves
      ? `
      uniform float uTime;
      uniform vec3 sunDir;
      uniform vec3 topColor;
      uniform vec3 midColor;
      uniform vec3 horizonColor;
      uniform vec3 belowHorizonColor;
      varying vec3 vWorldPos;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float fbm(vec2 p) {
        float val = 0.0;
        float amp = 0.54;
        for (int i = 0; i < 3; i++) {
          val += amp * noise(p);
          p = p * 2.04 + vec2(17.1, 31.7);
          amp *= 0.5;
        }
        return val;
      }

      void main() {
        vec3 dir = normalize(vWorldPos);
        float h = dir.y;
        vec3 col = horizonColor;

        if (h >= 0.0) {
          col = mix(horizonColor, midColor, smoothstep(0.0, 0.24, h));
          col = mix(col, topColor, smoothstep(0.22, 0.85, h));

          float sunAmt = max(dot(dir, sunDir), 0.0);
          col += vec3(1.0, 0.94, 0.82) * pow(sunAmt, 14.0) * 0.25;
          col += vec3(1.0, 0.98, 0.92) * smoothstep(0.9980, 0.9996, sunAmt) * 0.85;

          vec2 cloudUv = dir.xz / (h + 0.14) * 0.55 + vec2(uTime * 0.0045, uTime * 0.0018);
          float c1 = fbm(cloudUv * 1.15);
          float c2 = noise(cloudUv * 2.4 - vec2(uTime * 0.003, 0.0));
          float cloudDensity = smoothstep(0.46, 0.76, c1 * 0.72 + c2 * 0.32);
          float horizonFade = smoothstep(0.012, 0.20, h) * (1.0 - smoothstep(0.75, 0.98, h) * 0.3);
          float cloudAlpha = cloudDensity * horizonFade * 0.92;

          vec3 cloudLit = mix(vec3(0.86, 0.92, 0.98), vec3(1.0, 0.998, 0.99), smoothstep(0.42, 0.80, c1 + sunAmt * 0.18));
          col = mix(col, cloudLit, cloudAlpha);

          float mistBand = 1.0 - smoothstep(0.0, 0.065, h);
          col = mix(col, horizonColor, mistBand * 0.85);
        } else {
          col = mix(horizonColor, belowHorizonColor, smoothstep(0.0, -0.35, h));
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `
      : `
      uniform vec3 sunDir;
      uniform vec3 topColor;
      uniform vec3 midColor;
      uniform vec3 horizonColor;
      uniform vec3 belowHorizonColor;
      varying vec3 vWorldPos;

      void main() {
        vec3 dir = normalize(vWorldPos);
        float h = dir.y;
        vec3 col = horizonColor;
        if (h >= 0.0) {
          col = mix(horizonColor, midColor, smoothstep(0.0, 0.24, h));
          col = mix(col, topColor, smoothstep(0.22, 0.85, h));
          float sunAmt = max(dot(dir, sunDir), 0.0);
          col += vec3(1.0, 0.94, 0.82) * pow(sunAmt, 14.0) * 0.25;
          col += vec3(1.0, 0.98, 0.92) * smoothstep(0.9980, 0.9996, sunAmt) * 0.85;
          float mistBand = 1.0 - smoothstep(0.0, 0.065, h);
          col = mix(col, horizonColor, mistBand * 0.85);
        } else {
          col = mix(horizonColor, belowHorizonColor, smoothstep(0.0, -0.35, h));
        }
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  scene.add(new THREE.Mesh(skyGeo, skyMat));

  // Soft parallax 3D cloud wisps floating high above the harbor & horizon (standard mode only)
  const cloudGroup = new THREE.Group();
  if (quality.enableCloudsAndWaves) {
    const cloudTex = createSoftCloudTexture();
    const sharedCloudMat = new THREE.SpriteMaterial({
      map: cloudTex,
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
      fog: true,
    });
    for (let i = 0; i < 14; i++) {
      const angle = (i / 14) * Math.PI * 2 + (i % 3) * 0.14;
      const dist = 360 + (i % 4) * 125;
      const sp = new THREE.Sprite(sharedCloudMat);
      sp.position.set(
        Math.cos(angle) * dist,
        96 + (i % 4) * 24,
        Math.sin(angle) * dist
      );
      const scaleW = 155 + (i % 4) * 44;
      sp.scale.set(scaleW, scaleW * 0.42, 1);
      cloudGroup.add(sp);
    }
  }
  scene.add(cloudGroup);

  // Vast circular ocean extending far beyond fog radius for seamless sea-to-sky horizon ("水天相接")
  const waterGeo = new THREE.CircleGeometry(2400, quality.enableCloudsAndWaves ? 48 : 32);
  waterGeo.rotateX(-Math.PI / 2);

  let waterNormals: THREE.CanvasTexture | null = null;
  let waterMat: THREE.MeshStandardMaterial;

  if (quality.enableCloudsAndWaves) {
    waterNormals = createWaterNormalTexture();
    waterNormals.repeat.set(64, 64);
    waterMat = new THREE.MeshStandardMaterial({
      color: 0x2c6db2,
      normalMap: waterNormals,
      normalScale: new THREE.Vector2(0.48, 0.48),
      roughness: 0.18,
      metalness: 0.34,
    });
  } else {
    waterMat = new THREE.MeshStandardMaterial({
      color: 0x2a69ac,
      roughness: 0.28,
      metalness: 0.25,
    });
  }

  const water = new THREE.Mesh(waterGeo, waterMat);
  water.position.y = -0.35;
  water.receiveShadow = quality.shadows;
  scene.add(water);

  return { water, waterNormals, skyMat, cloudGroup };
}

/**
 * Helper: add subtle glowing cyan wireframe outline for digital-twin ("虚物化") industrial equipment.
 */
function addVirtualWireOverlay(
  mesh: THREE.Mesh,
  colorHex = 0x38bdf8,
  opacity = 0.32,
  enabled = true
) {
  if (!enabled) return;
  const edges = new THREE.EdgesGeometry(mesh.geometry, 28);
  const key = `${colorHex}_${opacity}`;
  let lineMat = wireEdgeMatCache.get(key);
  if (!lineMat) {
    lineMat = markSharedResource(
      new THREE.LineBasicMaterial({ color: colorHex, transparent: true, opacity })
    );
    wireEdgeMatCache.set(key, lineMat);
  }
  const line = new THREE.LineSegments(edges, lineMat);
  mesh.add(line);
}

/**
 * Helper: build a merged 4-chord open lattice truss segment between (0,0,0) and (0,length,0).
 * Merging into a single cached BufferGeometry cuts ~28-36 draw calls down to 1!
 */
function buildOpenLatticeColumn(
  width: number,
  depth: number,
  length: number,
  bays: number,
  chordRadius: number,
  material: THREE.Material,
  simplified = false,
  shadows = true
): THREE.Mesh {
  const key = `${width.toFixed(2)}_${depth.toFixed(2)}_${length.toFixed(2)}_${bays}_${chordRadius.toFixed(2)}_${simplified}`;
  let geo = latticeGeoCache.get(key);

  if (!geo) {
    const hw = width / 2;
    const hd = depth / 2;
    const parts: THREE.BufferGeometry[] = [];

    // 4 corner chords
    [
      [-hw, -hd],
      [hw, -hd],
      [-hw, hd],
      [hw, hd],
    ].forEach(([cx, cz]) => {
      const chord = new THREE.BoxGeometry(chordRadius, length, chordRadius);
      chord.translate(cx, length / 2, cz);
      parts.push(chord);
    });

    if (simplified) {
      // Lightweight mode: just 2 horizontal tie rings (mid + top)
      [length * 0.5, length].forEach((yTie) => {
        [-hd, hd].forEach((cz) => {
          const hBar = new THREE.BoxGeometry(width, chordRadius * 0.7, chordRadius * 0.7);
          hBar.translate(0, yTie, cz);
          parts.push(hBar);
        });
        [-hw, hw].forEach((cx) => {
          const sBar = new THREE.BoxGeometry(chordRadius * 0.7, chordRadius * 0.7, depth);
          sBar.translate(cx, yTie, 0);
          parts.push(sBar);
        });
      });
    } else {
      const bayH = length / bays;
      const diagLenXZ = Math.hypot(width, bayH);
      const diagAngleXZ = Math.atan2(width, bayH);
      const diagLenZY = Math.hypot(depth, bayH);
      const diagAngleZY = Math.atan2(depth, bayH);

      for (let i = 0; i < bays; i++) {
        const y0 = i * bayH;
        const yMid = y0 + bayH / 2;

        [-hd, hd].forEach((cz) => {
          const hBar = new THREE.BoxGeometry(width, chordRadius * 0.7, chordRadius * 0.7);
          hBar.translate(0, y0 + bayH, cz);
          parts.push(hBar);

          const diag = new THREE.BoxGeometry(chordRadius * 0.6, diagLenXZ, chordRadius * 0.6);
          diag.rotateZ((i % 2 === 0 ? 1 : -1) * diagAngleXZ);
          diag.translate(0, yMid, cz);
          parts.push(diag);
        });

        [-hw, hw].forEach((cx) => {
          const sBar = new THREE.BoxGeometry(chordRadius * 0.7, chordRadius * 0.7, depth);
          sBar.translate(cx, y0 + bayH, 0);
          parts.push(sBar);

          const diag = new THREE.BoxGeometry(chordRadius * 0.6, diagLenZY, chordRadius * 0.6);
          diag.rotateX((i % 2 === 0 ? 1 : -1) * diagAngleZY);
          diag.translate(cx, yMid, 0);
          parts.push(diag);
        });
      }
    }

    geo = markSharedResource(mergeStaticGeometries(parts));
    latticeGeoCache.set(key, geo);
  }

  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = shadows;
  return mesh;
}

const sharedWorkshopColMat = markSharedResource(
  new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.55, metalness: 0.4 })
);
const sharedWorkshopVentMat = markSharedResource(
  new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.45, metalness: 0.4 })
);
const sharedWorkshopVentGeo = markSharedResource(new THREE.CylinderGeometry(0.65, 0.8, 0.9, 8));

function buildDetailedWorkshop(options: {
  x: number;
  z: number;
  w: number;
  h: number;
  d: number;
  wallHex: string;
  roofBase: string;
  roofRib: string;
  skylights?: number;
  stripeHex?: string;
  ridgeAlongZ?: boolean;
  hasHangarDoors?: boolean;
  label?: string;
  shadows?: boolean;
}): THREE.Group {
  const {
    x,
    z,
    w,
    h,
    d,
    wallHex,
    roofBase,
    roofRib,
    skylights = 0,
    stripeHex,
    ridgeAlongZ = false,
    hasHangarDoors = true,
    label,
    shadows = true,
  } = options;

  const g = new THREE.Group();
  g.position.set(x, 0, z);

  const wallTex = createWorkshopFacadeTexture(wallHex, stripeHex, hasHangarDoors);
  const wallMat = new THREE.MeshStandardMaterial({
    map: wallTex,
    roughness: 0.68,
    metalness: 0.18,
  });

  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
  body.position.y = h / 2;
  body.castShadow = shadows;
  body.receiveShadow = shadows;
  g.add(body);

  // Merge all perimeter pilasters of this workshop into 1 single draw call
  const spanCount = Math.max(2, Math.floor(w / 10));
  const pilasterGeos: THREE.BufferGeometry[] = [];
  for (let i = 0; i <= spanCount; i++) {
    const cx = -w / 2 + (i / spanCount) * w;
    [-d / 2 - 0.15, d / 2 + 0.15].forEach((cz) => {
      const p = new THREE.BoxGeometry(0.45, h, 0.35);
      p.translate(cx, h / 2, cz);
      pilasterGeos.push(p);
    });
  }
  const pilasters = new THREE.Mesh(mergeStaticGeometries(pilasterGeos), sharedWorkshopColMat);
  g.add(pilasters);

  const roofTex = createCorrugatedRoofTexture(roofBase, roofRib, skylights);
  const roofMat = new THREE.MeshStandardMaterial({
    map: roofTex,
    roughness: 0.5,
    metalness: 0.28,
  });

  const roofH = Math.min(w, d) * 0.11 + 0.85;
  const pitchSpan = ridgeAlongZ ? w : d;
  const runLen = ridgeAlongZ ? d : w;
  const slopeLen = Math.hypot(pitchSpan / 2 + 0.6, roofH);
  const angle = Math.atan2(roofH, pitchSpan / 2);

  [-1, 1].forEach((side) => {
    const panel = new THREE.Mesh(
      new THREE.BoxGeometry(
        ridgeAlongZ ? slopeLen : runLen + 0.9,
        0.35,
        ridgeAlongZ ? runLen + 0.9 : slopeLen
      ),
      roofMat
    );
    if (ridgeAlongZ) {
      panel.position.set((side * pitchSpan) / 4, h + roofH / 2 - 0.1, 0);
      panel.rotation.z = -side * angle;
    } else {
      panel.position.set(0, h + roofH / 2 - 0.1, (side * pitchSpan) / 4);
      panel.rotation.x = side * angle;
    }
    panel.castShadow = shadows;
    panel.receiveShadow = shadows;
    g.add(panel);
  });

  [-runLen * 0.24, runLen * 0.24].forEach((offset) => {
    const vent = new THREE.Mesh(sharedWorkshopVentGeo, sharedWorkshopVentMat);
    vent.position.set(ridgeAlongZ ? 0 : offset, h + roofH + 0.15, ridgeAlongZ ? offset : 0);
    g.add(vent);
  });

  if (label) {
    const sign = createSignLabelSprite(label, undefined, '#38bdf8', 15);
    sign.position.set(0, h + roofH + 3.2, 0);
    g.add(sign);
  }

  return g;
}

const sharedCraneRedMat = markSharedResource(
  new THREE.MeshStandardMaterial({ color: 0xc23528, roughness: 0.4, metalness: 0.42 })
);
const sharedCraneDarkMat = markSharedResource(
  new THREE.MeshStandardMaterial({ color: 0x2a313b, roughness: 0.55, metalness: 0.65 })
);
const sharedCraneWhiteMat = markSharedResource(
  new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.38 })
);
const sharedCraneYellowMat = markSharedResource(
  new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.42 })
);
const sharedCraneOrangeMat = markSharedResource(
  new THREE.MeshStandardMaterial({ color: 0xe07e26, roughness: 0.4, metalness: 0.42 })
);
const sharedPaintedGantryMat = markSharedResource(
  new THREE.MeshStandardMaterial({
    map: createPaintedGantryTextTexture(['东', '南', '造', '船', '厂']),
    transparent: true,
    alphaTest: 0.08,
    roughness: 0.7,
    metalness: 0.05,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    side: THREE.DoubleSide,
  })
);

/**
 * Detailed truss-leg twin-girder Goliath Gantry Crane with rails, bogies,
 * catwalk handrails, hoist trolley, 4 wire cables, and cyan digital-twin wireframe highlights.
 */
function buildRedGoliathCrane(options: {
  x: number;
  z: number;
  span: number;
  height: number;
  railLen?: number;
  rotY?: number;
  phase?: number;
  shadows?: boolean;
  simplifiedTrusses?: boolean;
  wireOverlays?: boolean;
}): { group: THREE.Group; anim: AnimatedCraneRef } {
  const {
    x,
    z,
    span,
    height,
    railLen = 46,
    rotY = 0,
    phase = 0,
    shadows = true,
    simplifiedTrusses = false,
    wireOverlays = true,
  } = options;
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  group.rotation.y = rotY;

  const redMat = sharedCraneRedMat;
  const darkMat = sharedCraneDarkMat;
  const whiteMat = sharedCraneWhiteMat;
  const yellowMat = sharedCraneYellowMat;

  // Ground rail tracks & wheel bogie trucks on both ends
  const wheelGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.9, 8);
  [-span / 2, span / 2].forEach((zSide) => {
    const track = new THREE.Mesh(new THREE.BoxGeometry(railLen, 0.28, 0.55), darkMat);
    track.position.set(0, 0.2, zSide);
    group.add(track);

    const sillBeam = new THREE.Mesh(new THREE.BoxGeometry(10.5, 1.05, 1.9), darkMat);
    sillBeam.position.set(0, 1.05, zSide);
    sillBeam.castShadow = shadows;
    addVirtualWireOverlay(sillBeam, 0x38bdf8, 0.3, wireOverlays);
    group.add(sillBeam);

    [-4.2, -2.1, 2.1, 4.2].forEach((wx) => {
      const wheel = new THREE.Mesh(wheelGeo, yellowMat);
      wheel.rotation.x = Math.PI / 2;
      wheel.position.set(wx, 0.45, zSide);
      group.add(wheel);
    });
    [-5.3, 5.3].forEach((bx) => {
      const bumper = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.75, 1.6), yellowMat);
      bumper.position.set(bx, 1.05, zSide);
      group.add(bumper);
    });

    [-3.4, 3.4].forEach((xOff) => {
      const legLen = Math.hypot(xOff, height - 1.4);
      const legTruss = buildOpenLatticeColumn(
        1.2,
        1.5,
        legLen,
        5,
        0.24,
        redMat,
        simplifiedTrusses,
        shadows
      );
      legTruss.position.set(xOff, 1.4, zSide);
      legTruss.rotation.z = Math.atan2(xOff, height - 1.4);
      group.add(legTruss);
    });

    const gallery = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.35, 2.2), darkMat);
    gallery.position.set(0, height * 0.52, zSide);
    group.add(gallery);
  });

  // Twin overhead box girders + cyan wireframe highlights + upper catwalk handrails
  [-1.2, 1.2].forEach((gx) => {
    const girder = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.5, span + 10), redMat);
    girder.position.set(gx, height + 1.0, 0);
    girder.castShadow = shadows;
    addVirtualWireOverlay(girder, 0x38bdf8, 0.36, wireOverlays);
    group.add(girder);

    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, span + 9.5), yellowMat);
    rail.position.set(gx, height + 2.85, 0);
    group.add(rail);
  });

  // Cross-ties between twin girders (merged into 1 draw call)
  const tieGeos: THREE.BufferGeometry[] = [];
  for (let gz = -span * 0.45; gz <= span * 0.45; gz += 6) {
    const tie = new THREE.BoxGeometry(2.6, 0.45, 0.6);
    tie.translate(0, height + 1.8, gz);
    tieGeos.push(tie);
  }
  if (tieGeos.length > 0) {
    group.add(new THREE.Mesh(mergeStaticGeometries(tieGeos), redMat));
  }

  // Machinery house & glass control cabin on top
  const machineryHouse = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.9, 5.2), whiteMat);
  machineryHouse.position.set(0, height + 3.1, -span * 0.26);
  machineryHouse.castShadow = shadows;
  addVirtualWireOverlay(machineryHouse, 0x00e5ff, 0.3, wireOverlays);
  group.add(machineryHouse);

  // Flush white-painted "东 南 造 船 厂" lettering blended directly onto the red gantry beam
  const paintedTextLen = Math.min(20, Math.max(14, span * 0.54));

  const topFasciaPlate = new THREE.Mesh(
    new THREE.BoxGeometry(3.45, 0.1, paintedTextLen + 2.0),
    redMat
  );
  topFasciaPlate.position.set(0, height + 2.26, 0);
  topFasciaPlate.castShadow = shadows;
  group.add(topFasciaPlate);

  const topPaintedPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(paintedTextLen, 2.7),
    sharedPaintedGantryMat
  );
  topPaintedPlane.position.set(0, height + 2.33, 0);
  topPaintedPlane.rotation.order = 'YXZ';
  topPaintedPlane.rotation.x = -Math.PI / 2;
  topPaintedPlane.rotation.y = -Math.PI / 2;
  group.add(topPaintedPlane);

  [-1.79, 1.79].forEach((gxSide) => {
    const sidePaintedPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(paintedTextLen, 1.85),
      sharedPaintedGantryMat
    );
    sidePaintedPlane.position.set(gxSide, height + 1.0, 0);
    sidePaintedPlane.rotation.y = gxSide > 0 ? Math.PI / 2 : -Math.PI / 2;
    group.add(sidePaintedPlane);
  });

  const beacon = new THREE.Mesh(
    new THREE.SphereGeometry(0.42, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xff1744 })
  );
  beacon.position.set(0, height + 4.4, -span * 0.26);
  group.add(beacon);

  // Moving upper trolley + suspended hull block
  const trolley = new THREE.Group();
  const crab = new THREE.Mesh(new THREE.BoxGeometry(3.9, 1.0, 3.6), darkMat);
  crab.position.set(0, height + 2.9, 0);
  trolley.add(crab);

  const operatorCab = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.5, 2.0), whiteMat);
  operatorCab.position.set(2.0, height - 0.8, 0);
  trolley.add(operatorCab);
  const cabGlass = new THREE.Mesh(
    new THREE.BoxGeometry(1.98, 0.7, 1.5),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
  );
  cabGlass.position.set(2.0, height - 0.7, 0);
  trolley.add(cabGlass);

  // 4 steel hoist cables merged into 1 mesh
  const cableMat = new THREE.MeshBasicMaterial({ color: 0x94a3b8 });
  const cableGeos: THREE.BufferGeometry[] = [];
  [
    [-0.75, -1.0],
    [0.75, -1.0],
    [-0.75, 1.0],
    [0.75, 1.0],
  ].forEach(([cx, cz]) => {
    const cable = new THREE.CylinderGeometry(0.055, 0.055, 9.2, 5);
    cable.translate(cx, height - 3.6, cz);
    cableGeos.push(cable);
  });
  trolley.add(new THREE.Mesh(mergeStaticGeometries(cableGeos), cableMat));

  const spreader = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.55, 3.4), yellowMat);
  spreader.position.set(0, height - 8.4, 0);
  addVirtualWireOverlay(spreader, 0x111827, 0.5, wireOverlays);
  trolley.add(spreader);

  const liftedHullBlock = new THREE.Mesh(
    new THREE.BoxGeometry(4.6, 2.0, 5.4),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.42, metalness: 0.45 })
  );
  liftedHullBlock.position.set(0, height - 9.8, 0);
  liftedHullBlock.castShadow = shadows;
  addVirtualWireOverlay(liftedHullBlock, 0x00e5ff, 0.45, wireOverlays);
  trolley.add(liftedHullBlock);

  group.add(trolley);

  return {
    group,
    anim: {
      type: 'goliath',
      trolley,
      basePos: 0,
      phase,
      speed: 0.24,
      range: span * 0.28,
    },
  };
}

/**
 * Open-lattice rail-mounted red portal crane for fabrication lanes.
 */
function buildSmallRedPortalCrane(
  x: number,
  z: number,
  span = 12,
  height = 10.5,
  simplifiedTrusses = false,
  wireOverlays = true,
  shadows = true
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  const redMat = sharedCraneRedMat;
  const darkMat = sharedCraneDarkMat;

  [-span / 2, span / 2].forEach((lz) => {
    const bogie = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.65, 0.9), darkMat);
    bogie.position.set(0, 0.32, lz);
    g.add(bogie);

    const legTruss = buildOpenLatticeColumn(
      2.4,
      0.7,
      height - 0.6,
      4,
      0.16,
      redMat,
      simplifiedTrusses,
      shadows
    );
    legTruss.position.set(0, 0.6, lz);
    g.add(legTruss);
  });

  const beam = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.0, span + 2.6), redMat);
  beam.position.set(0, height + 0.4, 0);
  beam.castShadow = shadows;
  addVirtualWireOverlay(beam, 0x38bdf8, 0.28, wireOverlays);
  g.add(beam);

  const hoist = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.9, 1.4), darkMat);
  hoist.position.set(0, height - 0.45, 0);
  g.add(hoist);
  return g;
}

/**
 * Detailed open-lattice Orange Tower / Portal Jib Crane with slewing turret,
 * glass cabin, A-frame apex, forestay/backstay tie rods, lattice boom, counterweight,
 * and cyan digital-twin wireframe edge highlights.
 */
function buildOrangeJibCrane(options: {
  x: number;
  z: number;
  height?: number;
  jibLen?: number;
  phase?: number;
  shadows?: boolean;
  simplifiedTrusses?: boolean;
  wireOverlays?: boolean;
}): { group: THREE.Group; anim: AnimatedCraneRef } {
  const {
    x,
    z,
    height = 17.5,
    jibLen = 16,
    phase = 0,
    shadows = true,
    simplifiedTrusses = false,
    wireOverlays = true,
  } = options;
  const group = new THREE.Group();
  group.position.set(x, 0, z);

  const orangeMat = sharedCraneOrangeMat;
  const darkMat = sharedCraneDarkMat;
  const whiteMat = sharedCraneWhiteMat;
  const wireMat = markSharedResource(new THREE.MeshBasicMaterial({ color: 0xcbd5e1 }));

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.8, 3.8), darkMat);
  plinth.position.y = 0.4;
  plinth.receiveShadow = shadows;
  group.add(plinth);

  [
    [-1.3, -1.3],
    [1.3, -1.3],
    [-1.3, 1.3],
    [1.3, 1.3],
  ].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.42, 3.2, 0.42), darkMat);
    leg.position.set(lx * 0.8, 2.2, lz * 0.8);
    leg.rotation.z = lx > 0 ? 0.16 : -0.16;
    leg.rotation.x = lz > 0 ? -0.16 : 0.16;
    leg.castShadow = shadows;
    group.add(leg);
  });

  const mast = buildOpenLatticeColumn(
    1.45,
    1.45,
    height - 2.2,
    6,
    0.18,
    orangeMat,
    simplifiedTrusses,
    shadows
  );
  mast.position.y = 3.5;
  group.add(mast);

  const turretY = height + 1.4;
  const slewingRing = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.25, 0.7, 10), darkMat);
  slewingRing.position.y = turretY;
  group.add(slewingRing);

  const jibPivot = new THREE.Group();
  jibPivot.position.y = turretY + 0.4;

  const deck = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.45, 4.4), darkMat);
  deck.position.set(0, 0.25, -0.6);
  jibPivot.add(deck);

  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.9, 2.1), whiteMat);
  cab.position.set(1.25, 1.3, 0.6);
  cab.castShadow = shadows;
  jibPivot.add(cab);

  const cabGlass = new THREE.Mesh(
    new THREE.BoxGeometry(1.36, 1.0, 1.3),
    markSharedResource(new THREE.MeshBasicMaterial({ color: 0x38bdf8 }))
  );
  cabGlass.position.set(1.25, 1.45, 0.95);
  jibPivot.add(cabGlass);

  const apexH = 4.2;
  const apex = buildOpenLatticeColumn(0.95, 0.95, apexH, 2, 0.14, orangeMat, simplifiedTrusses, false);
  apex.position.set(0, 0.5, -0.2);
  jibPivot.add(apex);

  const jibGroup = buildOpenLatticeColumn(0.9, 0.9, jibLen, 6, 0.14, orangeMat, simplifiedTrusses, shadows);
  jibGroup.position.set(0, 1.0, 0.4);
  jibGroup.rotation.x = Math.PI * 0.34;
  jibPivot.add(jibGroup);

  const counterBoom = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.55, 6.4), orangeMat);
  counterBoom.position.set(0, 1.2, -3.4);
  addVirtualWireOverlay(counterBoom, 0x38bdf8, 0.28, wireOverlays);
  jibPivot.add(counterBoom);

  const slabBlock = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.6, 1.8), darkMat);
  slabBlock.position.set(0, 2.15, -5.6);
  slabBlock.castShadow = shadows;
  jibPivot.add(slabBlock);

  const foreRodLen = Math.hypot(jibLen * 0.58, apexH - 1.0);
  const foreRod = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, foreRodLen, 5), wireMat);
  foreRod.position.set(0, apexH * 0.85, jibLen * 0.28);
  foreRod.rotation.x = Math.PI * 0.44;
  jibPivot.add(foreRod);

  const backRod = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 6.2, 5), wireMat);
  backRod.position.set(0, 3.0, -2.9);
  backRod.rotation.x = -Math.PI * 0.32;
  jibPivot.add(backRod);

  const tipZ = Math.sin(Math.PI * 0.34) * jibLen + 0.4;
  const tipY = Math.cos(Math.PI * 0.34) * jibLen + 1.0;
  const hookLine = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 7.2, 5), wireMat);
  hookLine.position.set(0, tipY - 3.6, tipZ);
  jibPivot.add(hookLine);

  const hookBlock = new THREE.Mesh(
    new THREE.BoxGeometry(0.7, 0.85, 0.7),
    sharedCraneYellowMat
  );
  hookBlock.position.set(0, tipY - 7.3, tipZ);
  jibPivot.add(hookBlock);

  group.add(jibPivot);

  return {
    group,
    anim: {
      type: 'tower',
      jibPivot,
      basePos: phase,
      phase,
      speed: 0.18,
      range: 0.45,
    },
  };
}

type ShipyardVehicleKind = 'spmt' | 'forklift' | 'dock_tractor' | 'yard_truck' | 'highway_truck';

const sharedVehicleCommonMats = {
  tire: markSharedResource(new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.88 })),
  hub: markSharedResource(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.65, roughness: 0.32 })),
  steel: markSharedResource(new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.55, roughness: 0.45 })),
  glass: markSharedResource(new THREE.MeshBasicMaterial({ color: 0x38bdf8 })),
  headlight: markSharedResource(new THREE.MeshBasicMaterial({ color: 0xfef08a })),
  beacon: markSharedResource(new THREE.MeshBasicMaterial({ color: 0xf59e0b })),
  tail: markSharedResource(new THREE.MeshBasicMaterial({ color: 0xef4444 })),
  yellowSafety: markSharedResource(new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.42 })),
};

function addVehicleAxles(
  group: THREE.Group,
  xs: number[],
  halfTrack: number,
  radius: number,
  width: number,
  tireMat: THREE.Material,
  hubMat: THREE.Material,
  axleMat: THREE.Material,
  radialSegments = 10
): void {
  const axleGeos: THREE.BufferGeometry[] = [];
  const tireGeos: THREE.BufferGeometry[] = [];
  const hubGeos: THREE.BufferGeometry[] = [];

  xs.forEach((ax) => {
    const axle = new THREE.CylinderGeometry(radius * 0.24, radius * 0.24, halfTrack * 2, 6);
    axle.rotateX(Math.PI / 2);
    axle.translate(ax, radius, 0);
    axleGeos.push(axle);

    [-halfTrack, halfTrack].forEach((wz) => {
      const tire = new THREE.CylinderGeometry(radius, radius, width, radialSegments);
      tire.rotateX(Math.PI / 2);
      tire.translate(ax, radius, wz);
      tireGeos.push(tire);

      const hub = new THREE.CylinderGeometry(radius * 0.54, radius * 0.54, width + 0.04, 8);
      hub.rotateX(Math.PI / 2);
      hub.translate(ax, radius, wz);
      hubGeos.push(hub);
    });
  });

  if (axleGeos.length > 0) group.add(new THREE.Mesh(mergeStaticGeometries(axleGeos), axleMat));
  if (tireGeos.length > 0) group.add(new THREE.Mesh(mergeStaticGeometries(tireGeos), tireMat));
  if (hubGeos.length > 0) group.add(new THREE.Mesh(mergeStaticGeometries(hubGeos), hubMat));
}

function buildShipyardVehicle(
  kind: ShipyardVehicleKind | boolean,
  shadows = true,
  lowDetail = false
): THREE.Group {
  const resolvedKind: ShipyardVehicleKind =
    typeof kind === 'boolean' ? (kind ? 'spmt' : 'highway_truck') : kind;

  const g = new THREE.Group();
  const radialSegs = lowDetail ? 8 : 12;
  const tireMat = sharedVehicleCommonMats.tire;
  const hubMat = sharedVehicleCommonMats.hub;
  const steelMat = sharedVehicleCommonMats.steel;
  const glassMat = sharedVehicleCommonMats.glass;
  const headlightMat = sharedVehicleCommonMats.headlight;
  const beaconMat = sharedVehicleCommonMats.beacon;
  const tailMat = sharedVehicleCommonMats.tail;
  const yellowSafetyMat = sharedVehicleCommonMats.yellowSafety;

  if (resolvedKind === 'forklift') {
    // 船厂重型平衡重叉车 (Heavy Shipyard Forklift)
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.38, metalness: 0.2 });
    const counterweightMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 });

    // Front drive tires + rear steer tires
    addVehicleAxles(g, [0.95], 0.85, 0.46, 0.36, tireMat, hubMat, steelMat, radialSegs);
    addVehicleAxles(g, [-1.15], 0.78, 0.36, 0.3, tireMat, hubMat, steelMat, radialSegs);

    const lowerFrame = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.68, 1.55), bodyMat);
    lowerFrame.position.set(-0.1, 0.68, 0);
    lowerFrame.castShadow = shadows;
    g.add(lowerFrame);

    // Rounded rear counterweight
    const counterweight = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.92, 1.52), counterweightMat);
    counterweight.position.set(-1.32, 0.82, 0);
    counterweight.castShadow = shadows;
    g.add(counterweight);

    const stripeBand = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.18, 1.54), yellowSafetyMat);
    stripeBand.position.set(-1.32, 0.52, 0);
    g.add(stripeBand);

    // Operator seat + steering column + ROPS overhead guard cage
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.55, 0.58), tireMat);
    seat.position.set(-0.35, 1.25, 0);
    g.add(seat);

    const steerCol = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.65, 6), steelMat);
    steerCol.position.set(0.45, 1.32, 0);
    steerCol.rotation.z = 0.42;
    g.add(steerCol);

    [
      [0.65, 0.62],
      [0.65, -0.62],
      [-0.78, 0.62],
      [-0.78, -0.62],
    ].forEach(([px, pz]) => {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.42, 0.09), steelMat);
      pillar.position.set(px, 1.66, pz);
      g.add(pillar);
    });

    const roofGuard = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.09, 1.36), steelMat);
    roofGuard.position.set(-0.06, 2.38, 0);
    g.add(roofGuard);

    const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.18, 6), beaconMat);
    beacon.position.set(-0.4, 2.5, 0);
    g.add(beacon);

    // Front dual-stage lifting mast & hydraulic cylinder
    [-0.44, 0.44].forEach((mz) => {
      const mastRail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.85, 0.14), steelMat);
      mastRail.position.set(1.38, 1.65, mz);
      g.add(mastRail);
    });
    const liftCylinder = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 2.35, 6), hubMat);
    liftCylinder.position.set(1.32, 1.5, 0);
    g.add(liftCylinder);

    const carriage = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.72, 1.18), steelMat);
    carriage.position.set(1.5, 0.72, 0);
    g.add(carriage);

    // Twin steel L-forks + palletized shipyard pipe/crate load
    [-0.36, 0.36].forEach((fz) => {
      const forkBlade = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.08, 0.16), steelMat);
      forkBlade.position.set(2.22, 0.42, fz);
      g.add(forkBlade);
    });

    const pallet = new THREE.Mesh(
      new THREE.BoxGeometry(1.25, 0.14, 1.25),
      new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.85 })
    );
    pallet.position.set(2.2, 0.54, 0);
    g.add(pallet);

    const pipeCrate = new THREE.Mesh(
      new THREE.BoxGeometry(1.05, 0.65, 1.05),
      new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.45, metalness: 0.35 })
    );
    pipeCrate.position.set(2.2, 0.94, 0);
    pipeCrate.castShadow = shadows;
    g.add(pipeCrate);

    return g;
  }

  if (resolvedKind === 'dock_tractor') {
    // 船坞重型引坞车 / 牵引车 (Dry-Dock Tow Tractor & Winch Mule)
    const maritimeBlue = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.38, metalness: 0.32 });
    const whiteCab = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.34 });

    addVehicleAxles(g, [-1.55, 1.55], 1.15, 0.55, 0.45, tireMat, hubMat, steelMat, radialSegs);

    // Low-slung armored chassis + yellow safety skirt bumpers
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.78, 2.35), maritimeBlue);
    chassis.position.set(0, 0.86, 0);
    chassis.castShadow = shadows;
    g.add(chassis);

    const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.46, 2.42), yellowSafetyMat);
    frontBumper.position.set(2.42, 0.72, 0);
    g.add(frontBumper);

    const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.46, 2.42), yellowSafetyMat);
    rearBumper.position.set(-2.42, 0.72, 0);
    g.add(rearBumper);

    // Forward panoramic armored cab
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.95, 1.48, 2.15), whiteCab);
    cab.position.set(1.25, 1.88, 0);
    cab.castShadow = shadows;
    g.add(cab);

    const windshield = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.78, 1.88), glassMat);
    windshield.position.set(1.28, 2.02, 0);
    g.add(windshield);

    // Twin roof warning beacons & high-power LED dock floodlight bar
    [-0.62, 0.62].forEach((bz) => {
      const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.22, 6), beaconMat);
      beacon.position.set(1.25, 2.72, bz);
      g.add(beacon);
    });
    const floodBar = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.16, 1.1), headlightMat);
    floodBar.position.set(2.22, 2.55, 0);
    g.add(floodBar);

    [-0.78, 0.78].forEach((hz) => {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.2, 0.34), headlightMat);
      hl.position.set(2.55, 0.96, hz);
      g.add(hl);
    });

    // Rear heavy hydraulic cable winch drum + steel fairlead frame + red A-frame tow drawbar
    const winchSideL = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.95, 0.18), steelMat);
    winchSideL.position.set(-1.1, 1.65, -0.78);
    g.add(winchSideL);
    const winchSideR = winchSideL.clone();
    winchSideR.position.z = 0.78;
    g.add(winchSideR);

    const cableDrum = new THREE.Mesh(
      new THREE.CylinderGeometry(0.46, 0.46, 1.38, radialSegs),
      new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.72, roughness: 0.35 })
    );
    cableDrum.rotation.x = Math.PI / 2;
    cableDrum.position.set(-1.1, 1.72, 0);
    g.add(cableDrum);

    const drawbar = new THREE.Mesh(
      new THREE.BoxGeometry(1.25, 0.16, 0.24),
      new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4 })
    );
    drawbar.position.set(-2.95, 0.65, 0);
    g.add(drawbar);

    // Coupled wheeled dock cradle dolly in tow
    addVehicleAxles(g, [-4.35], 1.0, 0.38, 0.32, tireMat, hubMat, steelMat, radialSegs);
    const dollyDeck = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.35, 1.95), yellowSafetyMat);
    dollyDeck.position.set(-4.35, 0.68, 0);
    g.add(dollyDeck);

    const keelCradle = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.55, 1.3), steelMat);
    keelCradle.position.set(-4.35, 1.12, 0);
    g.add(keelCradle);

    return g;
  }

  if (resolvedKind === 'spmt') {
    // 船厂自走式液压模块平板运输车 (SPMT carrying ship hull block)
    const spmtMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.4 });
    const hullMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.48, metalness: 0.45 });
    const primerBlueMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.42, metalness: 0.35 });

    addVehicleAxles(g, [-3.4, -1.7, 0, 1.7, 3.4], 1.65, 0.44, 0.34, tireMat, hubMat, steelMat, radialSegs);

    const deck = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.65, 3.3), spmtMat);
    deck.position.set(0, 0.92, 0);
    deck.castShadow = shadows;
    g.add(deck);

    // Front power-pack & operator telemetry pod
    const powerPack = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.95, 2.7), steelMat);
    powerPack.position.set(4.15, 1.48, 0);
    g.add(powerPack);

    const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.22, 6), beaconMat);
    beacon.position.set(4.15, 2.08, 0.85);
    g.add(beacon);

    // Wooden cribbing bolsters + curved ship hull section with transverse ribs
    [-2.1, 0.2, 2.3].forEach((cx) => {
      const crib = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.45, 2.85), yellowSafetyMat);
      crib.position.set(cx, 1.42, 0);
      g.add(crib);
    });

    const hullBottom = new THREE.Mesh(new THREE.BoxGeometry(6.1, 1.45, 3.1), primerBlueMat);
    hullBottom.position.set(-0.2, 2.3, 0);
    hullBottom.castShadow = shadows;
    g.add(hullBottom);

    [-2.4, -0.8, 0.8, 2.0].forEach((rx) => {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.85, 3.24), hullMat);
      rib.position.set(rx, 2.45, 0);
      g.add(rib);
    });

    return g;
  }

  if (resolvedKind === 'yard_truck') {
    // 船厂随车吊 / 物料平板运输车
    const cabMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 });
    const bedMat = new THREE.MeshStandardMaterial({ color: 0x1e40af, roughness: 0.45 });
    const boomMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4 });

    addVehicleAxles(g, [-2.1, -0.9, 2.05], 1.05, 0.46, 0.34, tireMat, hubMat, steelMat, radialSegs);

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.45, 2.1), steelMat);
    chassis.position.set(0, 0.68, 0);
    g.add(chassis);

    const flatbed = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.35, 2.25), bedMat);
    flatbed.position.set(-1.15, 1.02, 0);
    flatbed.castShadow = shadows;
    g.add(flatbed);

    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.75, 2.15), cabMat);
    cab.position.set(2.15, 1.68, 0);
    cab.castShadow = shadows;
    g.add(cab);

    const glass = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.72, 1.92), glassMat);
    glass.position.set(2.18, 1.98, 0);
    g.add(glass);

    const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.2, 6), beaconMat);
    beacon.position.set(2.15, 2.64, 0);
    g.add(beacon);

    // Folded hydraulic knuckle-boom crane behind cab
    const craneBase = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 1.25, 8), boomMat);
    craneBase.position.set(0.88, 1.62, 0);
    g.add(craneBase);
    const boom = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 1.95), boomMat);
    boom.position.set(0.88, 2.28, 0);
    g.add(boom);

    // Pipe bundles & gas bottle cage on flatbed
    const pipePack = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.68, 1.45), hubMat);
    pipePack.position.set(-1.35, 1.54, 0);
    g.add(pipePack);

    return g;
  }

  // 'highway_truck': 外部公共主干道重型半挂运输车 (Tractor + Flatbed/Container Semi-Trailer)
  const tractorMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.38 });
  const trailerMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55 });
  const containerMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.45 });

  addVehicleAxles(g, [-4.3, -3.1, 1.35, 3.6], 1.05, 0.48, 0.34, tireMat, hubMat, steelMat, radialSegs);

  const trailerBed = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.42, 2.28), trailerMat);
  trailerBed.position.set(-1.9, 0.92, 0);
  g.add(trailerBed);

  const cargoBox = new THREE.Mesh(new THREE.BoxGeometry(6.4, 2.05, 2.15), containerMat);
  cargoBox.position.set(-1.95, 2.15, 0);
  cargoBox.castShadow = shadows;
  g.add(cargoBox);

  const tractorChassis = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.48, 2.12), steelMat);
  tractorChassis.position.set(2.35, 0.74, 0);
  g.add(tractorChassis);

  const tractorCab = new THREE.Mesh(new THREE.BoxGeometry(1.95, 2.05, 2.18), tractorMat);
  tractorCab.position.set(3.25, 1.85, 0);
  tractorCab.castShadow = shadows;
  g.add(tractorCab);

  const tractorWindshield = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.78, 1.94), glassMat);
  tractorWindshield.position.set(3.28, 2.15, 0);
  g.add(tractorWindshield);

  [-0.74, 0.74].forEach((lz) => {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.22, 0.34), headlightMat);
    hl.position.set(4.24, 1.02, lz);
    g.add(hl);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.18, 0.3), tailMat);
    tl.position.set(-5.52, 0.92, lz);
    g.add(tl);
  });

  return g;
}

/**
 * Outdoor Hull Block Fabrication & Assembly Yard ("户外分段建造区")
 * Features reinforced pin-jig cradles, curved double-bottom/bow/deckhouse blocks,
 * scaffolding towers, welding shelters, and dedicated gantry hoists.
 */
function buildOutdoorBlockAssemblyYard(
  padMat: THREE.Material,
  steelMat: THREE.Material,
  curbYellowMat: THREE.Material,
  labelSprites: THREE.Sprite[],
  shadows = true,
  simplifiedTrusses = false,
  wireOverlays = true
): THREE.Group {
  const group = new THREE.Group();

  const yardPad = new THREE.Mesh(new THREE.BoxGeometry(44, 0.24, 72), padMat);
  yardPad.position.set(-134, 0.56, 20);
  yardPad.receiveShadow = shadows;
  group.add(yardPad);

  // Yellow safety border stripes around outdoor block zone
  const borderGeos: THREE.BufferGeometry[] = [];
  [
    [-134, -15.5, 44, 0.45],
    [-134, 55.5, 44, 0.45],
    [-155.8, 20, 0.45, 71.5],
    [-112.2, 20, 0.45, 71.5],
  ].forEach(([sx, sz, sw, sd]) => {
    const line = new THREE.BoxGeometry(sw, 0.08, sd);
    line.translate(sx, 0.71, sz);
    borderGeos.push(line);
  });
  group.add(new THREE.Mesh(mergeStaticGeometries(borderGeos), curbYellowMat));

  const primerRedMat = new THREE.MeshStandardMaterial({ color: 0xb9382c, roughness: 0.55, metalness: 0.3 });
  const primerBlueMat = new THREE.MeshStandardMaterial({ color: 0x3b6ea5, roughness: 0.5, metalness: 0.38 });
  const whiteBlkMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.42 });
  const scaffoldMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.45, metalness: 0.5 });

  // Merge all pin-jig cradles beneath outdoor blocks into a single draw call
  const cradleGeos: THREE.BufferGeometry[] = [];
  const addCradles = (cx: number, cz: number, w: number, d: number) => {
    for (let px = -w * 0.36; px <= w * 0.36; px += w * 0.36) {
      for (let pz = -d * 0.34; pz <= d * 0.34; pz += d * 0.34) {
        const jig = new THREE.CylinderGeometry(0.22, 0.34, 1.05, 6);
        jig.translate(cx + px, 1.15, cz + pz);
        cradleGeos.push(jig);
      }
    }
  };

  // Block 1: Large Double-Bottom Hull Section with exposed internal longitudinal ribs
  addCradles(-134, -4, 14, 10);
  const dbBase = new THREE.Mesh(new THREE.BoxGeometry(15.5, 1.6, 10.2), primerBlueMat);
  dbBase.position.set(-134, 2.35, -4);
  dbBase.castShadow = shadows;
  group.add(dbBase);
  for (let r = -6; r <= 6; r += 2.4) {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.4, 9.6), steelMat);
    frame.position.set(-134 + r, 3.7, -4);
    group.add(frame);
  }
  const sideShell = new THREE.Mesh(new THREE.BoxGeometry(15.2, 2.2, 0.55), primerRedMat);
  sideShell.position.set(-134, 3.8, -8.8);
  sideShell.castShadow = shadows;
  group.add(sideShell);

  // Block 2: Bulbous Bow Sub-Assembly in oxide-red primer
  addCradles(-134, 14, 11, 8);
  const bowBody = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.8, 9.5, 10), primerRedMat);
  bowBody.rotation.z = Math.PI / 2;
  bowBody.position.set(-134, 3.2, 14);
  bowBody.castShadow = shadows;
  group.add(bowBody);
  const bulbNose = new THREE.Mesh(new THREE.SphereGeometry(2.4, 10, 8), primerRedMat);
  bulbNose.scale.set(1.6, 0.95, 0.9);
  bulbNose.position.set(-128, 2.6, 14);
  bulbNose.castShadow = shadows;
  group.add(bulbNose);

  // Block 3: Curved Midship Wing Tank Block + Scaffolding Tower
  addCradles(-134, 32, 14, 9);
  const wingBlk = new THREE.Mesh(new THREE.BoxGeometry(13.8, 3.2, 8.8), primerBlueMat);
  wingBlk.position.set(-134, 3.1, 32);
  wingBlk.castShadow = shadows;
  group.add(wingBlk);
  const scafTower = new THREE.Mesh(new THREE.BoxGeometry(1.8, 4.4, 2.2), scaffoldMat);
  scafTower.position.set(-142.5, 2.9, 32);
  group.add(scafTower);

  // Block 4: Pre-outfitted Superstructure Deckhouse Block
  addCradles(-134, 48, 12, 8);
  const deckHouseBlk = new THREE.Mesh(new THREE.BoxGeometry(11.6, 3.1, 8.2), whiteBlkMat);
  deckHouseBlk.position.set(-134, 3.1, 48);
  deckHouseBlk.castShadow = shadows;
  group.add(deckHouseBlk);
  const windowBand = new THREE.Mesh(
    new THREE.BoxGeometry(11.75, 0.65, 8.35),
    new THREE.MeshBasicMaterial({ color: 0x0f172a })
  );
  windowBand.position.set(-134, 3.85, 48);
  group.add(windowBand);

  if (cradleGeos.length > 0) {
    group.add(new THREE.Mesh(mergeStaticGeometries(cradleGeos), scaffoldMat));
  }

  // Two Outdoor Portal Hoists spanning the outdoor block yard
  [-2, 30].forEach((pz) => {
    group.add(buildSmallRedPortalCrane(-134, pz, 12, 10.5, simplifiedTrusses, wireOverlays, shadows));
  });

  const blockSign = createSignLabelSprite('户外分段建造区', 'Open-Air Hull Block Yard', '#38bdf8', 17);
  blockSign.position.set(-134, 13.5, 20);
  group.add(blockSign);
  labelSprites.push(blockSign);

  return group;
}

/**
 * Shipyard South Perimeter Fence, Main Arch Gatehouse,
 * Security Guardhouse, Boom Barriers, and West Freight Logistics Gate.
 */
function buildShipyardGateAndPerimeter(
  concreteMat: THREE.Material,
  steelMat: THREE.Material,
  labelSprites: THREE.Sprite[],
  shadows = true
): THREE.Group {
  const group = new THREE.Group();
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xd8e1eb, roughness: 0.65 });
  const accentBlueMat = new THREE.MeshStandardMaterial({ color: 0x1e40af, roughness: 0.4, metalness: 0.35 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x0f2744, roughness: 0.42, metalness: 0.5 });
  const railDarkMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5, metalness: 0.6 });
  const barrierRedMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 });

  // Perimeter wall segments along South edge (Z = 109), leaving openings at X = -74 (freight gate) & X = 22 (main gate)
  const southSegments: [number, number][] = [
    [-162, -83],
    [-65, 8],
    [36, 154],
  ];
  const pillarGeos: THREE.BufferGeometry[] = [];
  southSegments.forEach(([x0, x1]) => {
    const len = x1 - x0;
    const cx = (x0 + x1) / 2;
    const baseWall = new THREE.Mesh(new THREE.BoxGeometry(len, 1.4, 0.7), wallMat);
    baseWall.position.set(cx, 1.2, 109);
    baseWall.castShadow = shadows;
    group.add(baseWall);

    const topFence = new THREE.Mesh(new THREE.BoxGeometry(len, 1.3, 0.2), railDarkMat);
    topFence.position.set(cx, 2.55, 109);
    group.add(topFence);

    for (let px = x0; px <= x1; px += 12) {
      const p = new THREE.BoxGeometry(0.95, 3.4, 0.95);
      p.translate(px, 2.2, 109);
      pillarGeos.push(p);
    }
  });
  if (pillarGeos.length > 0) {
    const pillarsMesh = new THREE.Mesh(mergeStaticGeometries(pillarGeos), wallMat);
    pillarsMesh.castShadow = shadows;
    group.add(pillarsMesh);
  }

  // East & West side perimeter walls connecting south wall to waterfront
  [-162, 154].forEach((wx) => {
    const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.7, 2.5, 128), wallMat);
    sideWall.position.set(wx, 1.75, 45);
    sideWall.castShadow = shadows;
    group.add(sideWall);
  });

  // --- Main Shipyard Gatehouse at (X = 22, Z = 109) ---
  const gateX = 22;
  const gateZ = 109;
  const plaza = new THREE.Mesh(new THREE.BoxGeometry(30, 0.2, 14), concreteMat);
  plaza.position.set(gateX, 0.52, gateZ);
  plaza.receiveShadow = shadows;
  group.add(plaza);

  [-12.5, 12.5].forEach((dx) => {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(2.6, 8.8, 3.2), wallMat);
    pier.position.set(gateX + dx, 4.9, gateZ);
    pier.castShadow = shadows;
    group.add(pier);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.2, 3.4), accentBlueMat);
    trim.position.set(gateX + dx, 8.7, gateZ);
    group.add(trim);
  });

  const archBeam = new THREE.Mesh(new THREE.BoxGeometry(28.5, 2.1, 4.4), roofMat);
  archBeam.position.set(gateX, 9.6, gateZ);
  archBeam.castShadow = shadows;
  group.add(archBeam);

  const ledMarquee = new THREE.Mesh(
    new THREE.BoxGeometry(20, 0.95, 4.6),
    new THREE.MeshBasicMaterial({ color: 0x0ea5e9 })
  );
  ledMarquee.position.set(gateX, 9.55, gateZ);
  group.add(ledMarquee);

  const guardBooth = new THREE.Mesh(new THREE.BoxGeometry(3.4, 3.6, 5.2), wallMat);
  guardBooth.position.set(gateX, 2.4, gateZ);
  guardBooth.castShadow = shadows;
  group.add(guardBooth);

  const guardGlass = new THREE.Mesh(
    new THREE.BoxGeometry(3.55, 1.3, 4.2),
    new THREE.MeshBasicMaterial({ color: 0x1e293b })
  );
  guardGlass.position.set(gateX, 3.1, gateZ);
  group.add(guardGlass);

  const boothRoof = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.45, 6.2), accentBlueMat);
  boothRoof.position.set(gateX, 4.4, gateZ);
  group.add(boothRoof);

  [-5.8, 5.8].forEach((bx) => {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.3, 0.55), whiteMat);
    post.position.set(gateX + bx + (bx < 0 ? -3.4 : 3.4), 1.2, gateZ + 0.6);
    group.add(post);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.16, 0.14), barrierRedMat);
    arm.position.set(gateX + bx, 1.55, gateZ + 0.6);
    group.add(arm);
  });

  [-17, -19.5, -22].forEach((fx, fi) => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.13, 10.5, 6), steelMat);
    pole.position.set(gateX + fx, 5.8, gateZ + 3.5);
    group.add(pole);
    const flag = new THREE.Mesh(
      new THREE.BoxGeometry(1.9, 1.1, 0.08),
      fi === 0 ? barrierRedMat : accentBlueMat
    );
    flag.position.set(gateX + fx + 1.0, 10.2, gateZ + 3.5);
    group.add(flag);
  });

  const mainGateSign = createSignLabelSprite('船厂主大门', '南门综合安检出入口', '#00e5ff', 17);
  mainGateSign.position.set(gateX, 13.8, gateZ);
  group.add(mainGateSign);
  labelSprites.push(mainGateSign);

  // --- West Heavy Freight Logistics Gate at (X = -74, Z = 109) ---
  [-74 - 7.8, -74 + 7.8].forEach((px) => {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.8, 6.5, 2.2), wallMat);
    pillar.position.set(px, 3.7, gateZ);
    pillar.castShadow = shadows;
    group.add(pillar);
  });
  const freightBeam = new THREE.Mesh(new THREE.BoxGeometry(17.5, 1.3, 2.6), accentBlueMat);
  freightBeam.position.set(-74, 7.1, gateZ);
  group.add(freightBeam);

  const freightGateSign = createSignLabelSprite('重件物流西门', '分段/钢材专用通道', '#ffb300', 14);
  freightGateSign.position.set(-74, 10.6, gateZ);
  group.add(freightGateSign);
  labelSprites.push(freightGateSign);

  return group;
}

/**
 * Seamless Coastal Mainland Apron, Distant Hills, and External Public Boulevard.
 */
function buildExternalPublicRoadAndCoastline(
  vehicles: AnimatedVehicleRef[],
  roadXMat: THREE.Material,
  roadZMat: THREE.Material,
  grassMat: THREE.Material,
  concreteMat: THREE.Material,
  labelSprites: THREE.Sprite[],
  shadows = true,
  lowDetail = false
): THREE.Group {
  const group = new THREE.Group();
  const coastalEarthMat = new THREE.MeshStandardMaterial({ color: 0x5c7c48, roughness: 0.94 });
  const hillMat = new THREE.MeshStandardMaterial({ color: 0x4f7842, roughness: 0.92 });
  const riprapMat = new THREE.MeshStandardMaterial({ color: 0x8b95a2, roughness: 0.88 });
  const curbMat = new THREE.MeshStandardMaterial({ color: 0xdce4ed, roughness: 0.65 });
  const poleMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.55, roughness: 0.4 });
  const lampGlowMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
  const gantryMat = new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.45, metalness: 0.4 });

  const mainland = new THREE.Mesh(new THREE.BoxGeometry(2800, 1.6, 1250), coastalEarthMat);
  mainland.position.set(0, -0.58, 733);
  mainland.receiveShadow = shadows;
  group.add(mainland);

  [
    [-580, 74, 836, 175],
    [572, 74, 836, 175],
  ].forEach(([cx, cz, cw, cd]) => {
    const shoreWing = new THREE.Mesh(new THREE.BoxGeometry(cw, 1.5, cd), coastalEarthMat);
    shoreWing.position.set(cx, -0.62, cz);
    shoreWing.receiveShadow = shadows;
    group.add(shoreWing);

    const seawallBank = new THREE.Mesh(new THREE.BoxGeometry(cw, 0.85, 8), riprapMat);
    seawallBank.position.set(cx, -0.15, cz - cd / 2 + 2);
    group.add(seawallBank);
  });

  const sharedHillGeo = new THREE.SphereGeometry(1, 14, 10);
  [
    { x: -340, z: 360, rx: 140, ry: 22, rz: 85 },
    { x: -130, z: 430, rx: 160, ry: 28, rz: 95 },
    { x: 180, z: 410, rx: 175, ry: 26, rz: 92 },
    { x: 420, z: 340, rx: 150, ry: 24, rz: 85 },
    { x: -520, z: 220, rx: 130, ry: 18, rz: 75 },
    { x: 540, z: 240, rx: 140, ry: 20, rz: 80 },
  ].forEach((h) => {
    const hill = new THREE.Mesh(sharedHillGeo, hillMat);
    hill.position.set(h.x, -2, h.z);
    hill.scale.set(h.rx, h.ry, h.rz);
    group.add(hill);
  });

  const roadWestLen = 1440;
  const northCarriageway = new THREE.Mesh(new THREE.BoxGeometry(roadWestLen, 0.16, 7.6), roadXMat);
  northCarriageway.position.set(0, 0.34, 127.5);
  northCarriageway.receiveShadow = shadows;
  group.add(northCarriageway);

  const southCarriageway = new THREE.Mesh(new THREE.BoxGeometry(roadWestLen, 0.16, 7.6), roadXMat);
  southCarriageway.position.set(0, 0.34, 137.5);
  southCarriageway.receiveShadow = shadows;
  group.add(southCarriageway);

  [
    [-400, -82],
    [-66, 13],
    [31, 400],
  ].forEach(([mx0, mx1]) => {
    const mLen = mx1 - mx0;
    const median = new THREE.Mesh(new THREE.BoxGeometry(mLen, 0.32, 2.2), grassMat);
    median.position.set((mx0 + mx1) / 2, 0.4, 132.5);
    group.add(median);
  });

  [123.3, 141.7].forEach((cz) => {
    const curb = new THREE.Mesh(new THREE.BoxGeometry(roadWestLen, 0.24, 1.2), curbMat);
    curb.position.set(0, 0.36, cz);
    group.add(curb);
  });

  [
    [22, 118, 12.5, 22],
    [-74, 118, 10.5, 22],
    [22, 340, 12.5, 400],
  ].forEach(([sx, sz, sw, sd]) => {
    const spur = new THREE.Mesh(new THREE.BoxGeometry(sw, 0.16, sd), roadZMat);
    spur.position.set(sx, 0.35, sz);
    spur.receiveShadow = shadows;
    group.add(spur);
  });

  const parkingLot = new THREE.Mesh(new THREE.BoxGeometry(34, 0.18, 11.5), concreteMat);
  parkingLot.position.set(54, 0.32, 117.5);
  parkingLot.receiveShadow = shadows;
  group.add(parkingLot);

  // Merge all 34 highway streetlight poles and lamp heads into just 2 draw calls!
  const poleGeos: THREE.BufferGeometry[] = [];
  const lampGeos: THREE.BufferGeometry[] = [];
  const lightStep = lowDetail ? 44 : 28;
  for (let lx = -220; lx <= 220; lx += lightStep) {
    [122.8, 142.2].forEach((lz) => {
      const pole = new THREE.CylinderGeometry(0.1, 0.16, 7.2, 5);
      pole.translate(lx, 3.9, lz);
      poleGeos.push(pole);

      const lamp = new THREE.BoxGeometry(0.9, 0.2, 0.45);
      lamp.translate(lx, 7.4, lz + (lz < 132 ? 0.6 : -0.6));
      lampGeos.push(lamp);
    });
  }
  group.add(new THREE.Mesh(mergeStaticGeometries(poleGeos), poleMat));
  group.add(new THREE.Mesh(mergeStaticGeometries(lampGeos), lampGlowMat));

  // Overhead Public Highway Gantry Sign near Main Gate Approach
  [-11, 11].forEach((gx) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 7.8, 6), poleMat);
    post.position.set(-14 + gx * 0.1, 4.1, 132.5 + gx);
    group.add(post);
  });
  const gantryBoard = new THREE.Mesh(new THREE.BoxGeometry(0.6, 2.2, 22), gantryMat);
  gantryBoard.position.set(-14, 7.2, 132.5);
  group.add(gantryBoard);

  const roadSign = createSignLabelSprite('外部公共主干道', '滨海大道 · 船厂南门出入口', '#34d399', 15);
  roadSign.position.set(-14, 11.2, 132.5);
  group.add(roadSign);
  labelSprites.push(roadSign);

  const extTruck1 = buildShipyardVehicle('highway_truck', shadows, lowDetail);
  extTruck1.position.set(-120, 0.45, 127.5);
  group.add(extTruck1);
  vehicles.push({ mesh: extTruck1, axis: 'x', min: -240, max: 240, speed: 9.5, phase: 0.4 });

  const extTruck2 = buildShipyardVehicle('highway_truck', shadows, lowDetail);
  extTruck2.position.set(140, 0.45, 137.5);
  extTruck2.rotation.y = Math.PI;
  group.add(extTruck2);
  vehicles.push({ mesh: extTruck2, axis: 'x', min: -240, max: 240, speed: 10.5, phase: 2.3 });

  [44, 52, 60].forEach((px, idx) => {
    const parkedUtil = buildShipyardVehicle(idx === 1 ? 'forklift' : 'yard_truck', shadows, lowDetail);
    parkedUtil.position.set(px, 0.42, 117.5);
    parkedUtil.rotation.y = Math.PI / 2;
    parkedUtil.scale.setScalar(0.75);
    group.add(parkedUtil);
  });

  return group;
}

/**
 * Build complete shipyard with ALL ship assembly slipways & berths positioned
 * right along the waterfront docks and harbor basin!
 */
export function buildFullShipyardYard(
  scene: THREE.Scene,
  qualityMode: Shipyard3DQuality = 'standard'
): {
  yardGroup: THREE.Group;
  cranes: AnimatedCraneRef[];
  vehicles: AnimatedVehicleRef[];
  radarSpinners: THREE.Object3D[];
  interactiveShips: { meshGroup: THREE.Object3D; meta: BerthVesselMeta; baseY: number }[];
  labelSprites: THREE.Sprite[];
  berthHighlightGroup: THREE.Group;
} {
  const quality = getQualityConfig(qualityMode);
  const shadows = quality.shadows;
  const isLow = quality.mode === 'low';
  const simplifiedTrusses = quality.simplifiedTrusses;
  const wireOverlays = quality.wireOverlays;

  const yardGroup = new THREE.Group();
  const berthHighlightGroup = new THREE.Group();
  const cranes: AnimatedCraneRef[] = [];
  const vehicles: AnimatedVehicleRef[] = [];
  const radarSpinners: THREE.Object3D[] = [];
  const interactiveShips: { meshGroup: THREE.Object3D; meta: BerthVesselMeta; baseY: number }[] = [];
  const labelSprites: THREE.Sprite[] = [];

  const grassMat = new THREE.MeshStandardMaterial({ color: 0x629642, roughness: 0.9 });
  const concreteMat = new THREE.MeshStandardMaterial({ map: createConcreteApronTexture(), roughness: 0.72 });
  const dockWallMat = new THREE.MeshStandardMaterial({ color: 0xcbd3dc, roughness: 0.7 });
  const padMat = new THREE.MeshStandardMaterial({ map: createFabricationPadTexture(), roughness: 0.85 });
  const roadXMat = new THREE.MeshStandardMaterial({ map: createAsphaltRoadTexture('x'), roughness: 0.82 });
  const roadZMat = new THREE.MeshStandardMaterial({ map: createAsphaltRoadTexture('z'), roughness: 0.82 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x9aa5b4, roughness: 0.52, metalness: 0.4 });
  const curbYellowMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.5 });

  // 1. Main shipyard peninsula ground slab
  const mainLand = new THREE.Mesh(new THREE.BoxGeometry(316, 2.2, 168), concreteMat);
  mainLand.position.set(-4, -0.6, 26);
  mainLand.receiveShadow = shadows;
  yardGroup.add(mainLand);

  // Outer perimeter grass lawns inside south perimeter wall
  const southGrass = new THREE.Mesh(new THREE.BoxGeometry(316, 2.24, 24), grassMat);
  southGrass.position.set(-4, -0.58, 97);
  southGrass.receiveShadow = shadows;
  yardGroup.add(southGrass);

  const swGrass = new THREE.Mesh(new THREE.BoxGeometry(48, 2.24, 58), grassMat);
  swGrass.position.set(-100, -0.58, 66);
  swGrass.receiveShadow = shadows;
  yardGroup.add(swGrass);

  const seGrass = new THREE.Mesh(new THREE.BoxGeometry(44, 2.24, 58), grassMat);
  seGrass.position.set(132, -0.58, 80);
  seGrass.receiveShadow = shadows;
  yardGroup.add(seGrass);

  // 2. Internal asphalt road loop connecting docks, block yards, workshops, and both south gates
  [
    [-4, 68, 276, 9.2],
    [-22, -4, 152, 8.4],
  ].forEach(([rx, rz, rw, rd]) => {
    const r = new THREE.Mesh(new THREE.BoxGeometry(rw, 0.14, rd), roadXMat);
    r.position.set(rx, 0.54, rz);
    r.receiveShadow = shadows;
    yardGroup.add(r);
  });

  [
    [-22, 32, 9.2, 76],
    [-106, 20, 8.4, 108],
    [-74, 88, 9.2, 42],
    [60, 32, 8.4, 76],
    [114, 34, 8.4, 78],
    [22, 88, 9.6, 42],
  ].forEach(([rx, rz, rw, rd]) => {
    const r = new THREE.Mesh(new THREE.BoxGeometry(rw, 0.14, rd), roadZMat);
    r.position.set(rx, 0.54, rz);
    r.receiveShadow = shadows;
    yardGroup.add(r);
  });

  // Roundabout fountain
  const planter = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.5, 0.45, 16), dockWallMat);
  planter.position.set(8, 0.65, 68);
  yardGroup.add(planter);
  const fountainWater = new THREE.Mesh(
    new THREE.CylinderGeometry(3.2, 3.2, 0.52, 16),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.18, metalness: 0.4 })
  );
  fountainWater.position.set(8, 0.68, 68);
  yardGroup.add(fountainWater);

  // 3. Waterfront Outfitting Quay Aprons & Finger Piers
  const nwApron = new THREE.Mesh(new THREE.BoxGeometry(192, 2.35, 42), concreteMat);
  nwApron.position.set(-65, -0.55, -37);
  nwApron.receiveShadow = shadows;
  yardGroup.add(nwApron);

  const seawallCurb = new THREE.Mesh(new THREE.BoxGeometry(194, 0.32, 0.6), curbYellowMat);
  seawallCurb.position.set(-64, 0.68, -58);
  yardGroup.add(seawallCurb);

  const jetty3 = new THREE.Mesh(new THREE.BoxGeometry(7.8, 2.2, 24), dockWallMat);
  jetty3.position.set(-4, -0.5, -69);
  jetty3.receiveShadow = shadows;
  jetty3.castShadow = shadows;
  yardGroup.add(jetty3);

  const floatPier4 = new THREE.Mesh(new THREE.BoxGeometry(36, 1.5, 7.6), dockWallMat);
  floatPier4.position.set(48, -0.1, -82);
  floatPier4.receiveShadow = shadows;
  floatPier4.castShadow = shadows;
  yardGroup.add(floatPier4);

  const gangway4 = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.6, 16), steelMat);
  gangway4.position.set(48, 0.35, -70);
  yardGroup.add(gangway4);

  const bollardGeos: THREE.BufferGeometry[] = [];
  for (let bx = -105; bx <= 26; bx += 12) {
    const b = new THREE.CylinderGeometry(0.28, 0.35, 0.85, 6);
    b.translate(bx, 1.0, -57.2);
    bollardGeos.push(b);
  }
  yardGroup.add(new THREE.Mesh(mergeStaticGeometries(bollardGeos), curbYellowMat));

  // 4. 6号船台
  const slip6WallL = new THREE.Mesh(new THREE.BoxGeometry(4.5, 2.5, 50), dockWallMat);
  slip6WallL.position.set(32, 0.0, -33);
  slip6WallL.castShadow = shadows;
  slip6WallL.receiveShadow = shadows;
  yardGroup.add(slip6WallL);

  const slip6WallR = new THREE.Mesh(new THREE.BoxGeometry(4.5, 2.5, 50), dockWallMat);
  slip6WallR.position.set(66, 0.0, -33);
  slip6WallR.castShadow = shadows;
  slip6WallR.receiveShadow = shadows;
  yardGroup.add(slip6WallR);

  const slip6Pad = new THREE.Mesh(new THREE.BoxGeometry(28, 1.2, 48), padMat);
  slip6Pad.position.set(49, 0.0, -34);
  slip6Pad.receiveShadow = shadows;
  yardGroup.add(slip6Pad);

  const keelGeos: THREE.BufferGeometry[] = [];
  for (let kz = -54; kz <= -16; kz += 4.5) {
    const kb = new THREE.BoxGeometry(6.4, 0.75, 1.2);
    kb.translate(49, 0.85, kz);
    keelGeos.push(kb);
  }
  yardGroup.add(new THREE.Mesh(mergeStaticGeometries(keelGeos), steelMat));

  // 5. 1号船台
  const dockLeftWall = new THREE.Mesh(new THREE.BoxGeometry(6, 3.0, 84), dockWallMat);
  dockLeftWall.position.set(70, 0.1, -17);
  dockLeftWall.castShadow = shadows;
  dockLeftWall.receiveShadow = shadows;
  yardGroup.add(dockLeftWall);

  const dockRightWall = new THREE.Mesh(new THREE.BoxGeometry(8, 3.0, 84), dockWallMat);
  dockRightWall.position.set(106, 0.1, -17);
  dockRightWall.castShadow = shadows;
  dockRightWall.receiveShadow = shadows;
  yardGroup.add(dockRightWall);

  const dockBackWall = new THREE.Mesh(new THREE.BoxGeometry(44, 3.0, 6), dockWallMat);
  dockBackWall.position.set(88, 0.1, 25);
  dockBackWall.receiveShadow = shadows;
  yardGroup.add(dockBackWall);

  const dockFloor = new THREE.Mesh(new THREE.BoxGeometry(30, 0.8, 80), padMat);
  dockFloor.position.set(88, -1.6, -15);
  dockFloor.receiveShadow = shadows;
  yardGroup.add(dockFloor);

  // 6. Left-Center Block Fabrication Lanes (分段大组区)
  const hullSegGeos: THREE.BufferGeometry[] = [];
  [-56, -42, -28].forEach((lz) => {
    const lane = new THREE.Mesh(new THREE.BoxGeometry(58, 0.24, 10.5), padMat);
    lane.position.set(-56, 0.56, lz + 72);
    lane.receiveShadow = shadows;
    yardGroup.add(lane);

    for (let bx = -76; bx <= -36; bx += 10) {
      const seg = new THREE.BoxGeometry(6.8, 1.6, 5.4);
      seg.translate(bx, 1.4, lz + 72);
      hullSegGeos.push(seg);
    }
  });
  for (let sy = 0; sy < 4; sy++) {
    const stack = new THREE.BoxGeometry(8, 0.55, 5.5);
    stack.translate(-96, 0.85 + sy * 0.58, 38 + (sy % 2) * 7.5);
    hullSegGeos.push(stack);
  }
  const mergedYardBlocks = new THREE.Mesh(mergeStaticGeometries(hullSegGeos), steelMat);
  mergedYardBlocks.castShadow = shadows;
  yardGroup.add(mergedYardBlocks);

  const stagingPadNW = new THREE.Mesh(new THREE.BoxGeometry(48, 0.25, 22), padMat);
  stagingPadNW.position.set(-34, 0.62, -34);
  stagingPadNW.receiveShadow = shadows;
  yardGroup.add(stagingPadNW);

  const pipeStackMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.4, metalness: 0.65 });
  const pipeGeos: THREE.BufferGeometry[] = [];
  for (let p = 0; p < 5; p++) {
    const pipe = new THREE.CylinderGeometry(0.35, 0.35, 9.5, 6);
    pipe.rotateZ(Math.PI / 2);
    pipe.translate(-96, 1.0 + (p % 2) * 0.7, 54 + p * 0.9);
    pipeGeos.push(pipe);
  }
  yardGroup.add(new THREE.Mesh(mergeStaticGeometries(pipeGeos), pipeStackMat));

  // 7. Industrial Workshops placed cleanly inland behind the waterfront slipways/berths
  yardGroup.add(
    buildDetailedWorkshop({
      x: -74,
      z: 62,
      w: 28,
      h: 9.8,
      d: 40,
      wallHex: '#dbe2ea',
      roofBase: '#bab25e',
      roofRib: '#a49b4a',
      ridgeAlongZ: true,
      label: '制造部内场车间',
      shadows,
    })
  );
  yardGroup.add(
    buildDetailedWorkshop({
      x: -80,
      z: -36,
      w: 32,
      h: 8.8,
      d: 18,
      wallHex: '#edf2f7',
      roofBase: '#2f6ee5',
      roofRib: '#2256ba',
      stripeHex: '#3b82f6',
      label: '涂装与特种车间',
      shadows,
    })
  );
  yardGroup.add(
    buildDetailedWorkshop({
      x: -2,
      z: 14,
      w: 30,
      h: 9.0,
      d: 18,
      wallHex: '#d8dee6',
      roofBase: '#2d3138',
      roofRib: '#1f2329',
      stripeHex: '#70b84e',
      label: '数控切割预处理车间',
      shadows,
    })
  );
  yardGroup.add(
    buildDetailedWorkshop({
      x: 34,
      z: 14,
      w: 32,
      h: 10.4,
      d: 20,
      wallHex: '#dce2e8',
      roofBase: '#5c3d32',
      roofRib: '#492f26',
      skylights: 4,
      label: '总组装焊车间',
      shadows,
    })
  );
  yardGroup.add(
    buildDetailedWorkshop({
      x: 34,
      z: 38,
      w: 32,
      h: 9.8,
      d: 18,
      wallHex: '#dde3ea',
      roofBase: '#c2c8d1',
      roofRib: '#a4acb8',
      stripeHex: '#2563eb',
      shadows,
    })
  );
  yardGroup.add(
    buildDetailedWorkshop({
      x: 86,
      z: 50,
      w: 24,
      h: 8.8,
      d: 32,
      wallHex: '#e2e8f0',
      roofBase: '#d9d07a',
      roofRib: '#bfb560',
      ridgeAlongZ: true,
      label: '机电与舾装仓库',
      shadows,
    })
  );
  yardGroup.add(
    buildDetailedWorkshop({
      x: -2,
      z: 40,
      w: 24,
      h: 7.4,
      d: 16,
      wallHex: '#d8e0e8',
      roofBase: '#466e38',
      roofRib: '#36582a',
      shadows,
    })
  );
  yardGroup.add(
    buildDetailedWorkshop({
      x: -10,
      z: 84,
      w: 20,
      h: 8.0,
      d: 11,
      wallHex: '#f1f5f9',
      roofBase: '#993d32',
      roofRib: '#7c2e25',
      hasHangarDoors: false,
      label: '综合办公大楼',
      shadows,
    })
  );
  yardGroup.add(
    buildDetailedWorkshop({
      x: 40,
      z: 86,
      w: 26,
      h: 5.0,
      d: 7.5,
      wallHex: '#edf2f7',
      roofBase: '#d9b94e',
      roofRib: '#b89a38',
      hasHangarDoors: false,
      label: '职工食堂与保障区',
      shadows,
    })
  );
  yardGroup.add(
    buildDetailedWorkshop({
      x: 12,
      z: 92,
      w: 9,
      h: 4.5,
      d: 6,
      wallHex: '#f8fafc',
      roofBase: '#2563eb',
      roofRib: '#1d4ed8',
      hasHangarDoors: false,
      shadows,
    })
  );
  yardGroup.add(
    buildDetailedWorkshop({
      x: -44,
      z: 88,
      w: 24,
      h: 8.6,
      d: 14,
      wallHex: '#e2e8f0',
      roofBase: '#475569',
      roofRib: '#334155',
      stripeHex: '#0ea5e9',
      skylights: 3,
      label: '激光拼焊制造车间',
      shadows,
    })
  );
  yardGroup.add(
    buildDetailedWorkshop({
      x: -134,
      z: 82,
      w: 32,
      h: 8.6,
      d: 22,
      wallHex: '#dbe4ee',
      roofBase: '#334e68',
      roofRib: '#243b53',
      stripeHex: '#f59e0b',
      skylights: 4,
      label: '船用材料中心仓库',
      shadows,
    })
  );
  yardGroup.add(
    buildDetailedWorkshop({
      x: 134,
      z: 16,
      w: 26,
      h: 9.6,
      d: 28,
      wallHex: '#e2e8f0',
      roofBase: '#0f766e',
      roofRib: '#115e59',
      stripeHex: '#14b8a6',
      ridgeAlongZ: true,
      skylights: 4,
      label: '舾装管系加工车间',
      shadows,
    })
  );
  yardGroup.add(
    buildDetailedWorkshop({
      x: 134,
      z: 54,
      w: 26,
      h: 8.8,
      d: 28,
      wallHex: '#edf2f7',
      roofBase: '#b45309',
      roofRib: '#92400e',
      stripeHex: '#f59e0b',
      ridgeAlongZ: true,
      label: '钢材备件综合仓库',
      shadows,
    })
  );

  // Outdoor Hull Block Fabrication Yard (West Wing)
  yardGroup.add(
    buildOutdoorBlockAssemblyYard(
      padMat,
      steelMat,
      curbYellowMat,
      labelSprites,
      shadows,
      simplifiedTrusses,
      wireOverlays
    )
  );

  // South Perimeter Fence, Main Arch Gatehouse & Freight Logistics Gate
  yardGroup.add(buildShipyardGateAndPerimeter(concreteMat, steelMat, labelSprites, shadows));

  // Seamless Coastal Mainland, Distant Hills & External Public Boulevard
  yardGroup.add(
    buildExternalPublicRoadAndCoastline(
      vehicles,
      roadXMat,
      roadZMat,
      grassMat,
      concreteMat,
      labelSprites,
      shadows,
      isLow
    )
  );

  // High-mast dockside floodlight towers (merged poles & lamp heads = 2 draw calls)
  const poleMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.6 });
  const lampHeadMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  const mastGeos: THREE.BufferGeometry[] = [];
  const headGeos: THREE.BufferGeometry[] = [];
  [
    [-106, -55],
    [-40, -55],
    [28, -55],
    [68, -52],
    [68, 20],
  ].forEach(([lx, lz]) => {
    const mast = new THREE.CylinderGeometry(0.22, 0.35, 16, 6);
    mast.translate(lx, 8.5, lz);
    mastGeos.push(mast);

    const lampHead = new THREE.BoxGeometry(2.2, 0.7, 0.8);
    lampHead.translate(lx, 16.7, lz);
    headGeos.push(lampHead);
  });
  yardGroup.add(new THREE.Mesh(mergeStaticGeometries(mastGeos), poleMat));
  yardGroup.add(new THREE.Mesh(mergeStaticGeometries(headGeos), lampHeadMat));

  // 8. Broadleaf trees merged into 2 draw calls (1 for all trunks, 1 for all canopies)
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.9 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x4d9232, roughness: 0.8 });
  const trunkGeos: THREE.BufferGeometry[] = [];
  const canopyGeos: THREE.BufferGeometry[] = [];
  [
    [-98, 92], [-86, 96], [-72, 94], [-58, 95], [-44, 93], [-30, 96],
    [28, 97], [44, 96], [62, 95], [78, 93], [94, 92], [104, 82],
    [-16, 60], [-16, 44], [-16, 28],
  ].forEach(([tx, tz]) => {
    const trunk = new THREE.CylinderGeometry(0.32, 0.45, 2.2, 5);
    trunk.translate(tx, 1.5, tz);
    trunkGeos.push(trunk);

    const canopy = new THREE.SphereGeometry(2.1, isLow ? 6 : 8, isLow ? 5 : 6);
    canopy.scale(1.1, 0.85, 1.1);
    canopy.translate(tx, 3.6, tz);
    canopyGeos.push(canopy);
  });
  yardGroup.add(new THREE.Mesh(mergeStaticGeometries(trunkGeos), trunkMat));
  const mergedCanopies = new THREE.Mesh(mergeStaticGeometries(canopyGeos), leafMat);
  mergedCanopies.castShadow = shadows;
  yardGroup.add(mergedCanopies);

  // Patrolling specialized shipyard vehicles along internal logistics roads & dock aprons
  const spmt = buildShipyardVehicle('spmt', shadows, isLow);
  spmt.position.set(0, 0.62, -4);
  yardGroup.add(spmt);
  vehicles.push({ mesh: spmt, axis: 'x', min: -84, max: 44, speed: 3.5, phase: 0 });

  const forkliftCentral = buildShipyardVehicle('forklift', shadows, isLow);
  forkliftCentral.position.set(-22, 0.62, 20);
  forkliftCentral.rotation.y = Math.PI / 2;
  yardGroup.add(forkliftCentral);
  vehicles.push({ mesh: forkliftCentral, axis: 'z', min: 6, max: 60, speed: 4.2, phase: 1.1 });

  const dockTractorEast = buildShipyardVehicle('dock_tractor', shadows, isLow);
  dockTractorEast.position.set(114, 0.62, 18);
  dockTractorEast.rotation.y = Math.PI / 2;
  yardGroup.add(dockTractorEast);
  vehicles.push({ mesh: dockTractorEast, axis: 'z', min: -4, max: 62, speed: 4.5, phase: 2.2 });

  const dockTractorQuay = buildShipyardVehicle('dock_tractor', shadows, isLow);
  dockTractorQuay.position.set(-54, 0.62, -51.5);
  yardGroup.add(dockTractorQuay);
  vehicles.push({ mesh: dockTractorQuay, axis: 'x', min: -98, max: -14, speed: 3.8, phase: 0.7 });

  const yardCraneTruck = buildShipyardVehicle('yard_truck', shadows, isLow);
  yardCraneTruck.position.set(56, 0.62, 68);
  yardGroup.add(yardCraneTruck);
  vehicles.push({ mesh: yardCraneTruck, axis: 'x', min: 26, max: 110, speed: 5.4, phase: 1.9 });

  // Stationed forklifts & dock tractors at key warehouse/dry-dock staging bays
  const parkedForkliftPipe = buildShipyardVehicle('forklift', shadows, isLow);
  parkedForkliftPipe.position.set(119, 0.62, 16);
  parkedForkliftPipe.rotation.y = 0;
  yardGroup.add(parkedForkliftPipe);

  const parkedForkliftMat = buildShipyardVehicle('forklift', shadows, isLow);
  parkedForkliftMat.position.set(-114, 0.62, 74);
  parkedForkliftMat.rotation.y = -Math.PI * 0.75;
  yardGroup.add(parkedForkliftMat);

  const parkedDockTractor = buildShipyardVehicle('dock_tractor', shadows, isLow);
  parkedDockTractor.position.set(60, 0.62, 4);
  parkedDockTractor.rotation.y = Math.PI / 2;
  yardGroup.add(parkedDockTractor);

  // 9. Lattice Truss Cranes spanning waterfront berths & slipways
  const goliathDock = buildRedGoliathCrane({
    x: 88,
    z: -16,
    span: 38,
    height: 27,
    railLen: 64,
    rotY: Math.PI / 2,
    phase: 1.6,
    shadows,
    simplifiedTrusses,
    wireOverlays,
  });
  yardGroup.add(goliathDock.group);
  cranes.push(goliathDock.anim);

  const goliathNW = buildRedGoliathCrane({
    x: -36,
    z: -34,
    span: 28,
    height: 23,
    railLen: 50,
    rotY: Math.PI / 2,
    phase: 0.3,
    shadows,
    simplifiedTrusses,
    wireOverlays,
  });
  yardGroup.add(goliathNW.group);
  cranes.push(goliathNW.anim);

  [-70, -44].forEach((cx) => {
    [16, 30, 44].forEach((cz) => {
      yardGroup.add(buildSmallRedPortalCrane(cx, cz, 12, 10.5, simplifiedTrusses, wireOverlays, shadows));
    });
  });

  [
    { x: 31, z: -22, height: 18, jibLen: 16, phase: 0.4 },
    { x: 31, z: -46, height: 18, jibLen: 16, phase: 2.1 },
    { x: 10, z: -50, height: 16, jibLen: 14, phase: 1.2 },
    { x: 67, z: -12, height: 17, jibLen: 15, phase: 3.1 },
    { x: 67, z: -42, height: 17, jibLen: 15, phase: 4.2 },
  ].forEach((cfg) => {
    const oc = buildOrangeJibCrane({
      ...cfg,
      shadows,
      simplifiedTrusses,
      wireOverlays,
    });
    yardGroup.add(oc.group);
    cranes.push(oc.anim);
  });

  // 10. All 7 Active Vessels positioned along waterfront docks (exterior-only LOD in yard overview!)
  const yardVessels: (BerthVesselMeta & { x: number; y: number; z: number; rotY: number; scale: number })[] = [
    {
      projectId: 'PRJ-2026-LNG01',
      name: '17.4万m³ 薄膜型大型LNG船',
      dockName: '1号船台（2万吨船台）',
      zoneNumber: 1,
      phase: '合拢焊接',
      progress: 45,
      workers: 186,
      kind: 'lng',
      accentColor: '#00d2ff',
      x: 88,
      y: -1.1,
      z: -16,
      rotY: -Math.PI / 2,
      scale: 0.96,
    },
    {
      projectId: 'PRJ-2026-PCTC05',
      name: '17.5万吨 PCTC双燃料汽车船',
      dockName: '2号码头 · 西侧泊位',
      zoneNumber: 2,
      phase: '舾装系统调试',
      progress: 72,
      workers: 115,
      kind: 'pctc',
      accentColor: '#ffb300',
      x: -82,
      y: -0.35,
      z: -66,
      rotY: 0,
      scale: 0.85,
    },
    {
      projectId: 'PRJ-2026-BULK04',
      name: '8.2万吨 卡姆萨尔型散货船',
      dockName: '2号码头 · 东侧泊位',
      zoneNumber: 2,
      phase: '分段搭载',
      progress: 30,
      workers: 76,
      kind: 'bulk',
      accentColor: '#00e676',
      x: -36,
      y: -0.35,
      z: -66,
      rotY: Math.PI,
      scale: 0.85,
    },
    {
      projectId: 'PRJ-2026-CTN02',
      name: '24000TEU 超大型集装箱船',
      dockName: '3号码头',
      zoneNumber: 3,
      phase: '系泊试验',
      progress: 85,
      workers: 142,
      kind: 'container',
      accentColor: '#38bdf8',
      x: 16,
      y: -0.35,
      z: -67,
      rotY: Math.PI,
      scale: 0.9,
    },
    {
      projectId: 'PRJ-2026-WIND06',
      name: '1500吨 自升式风电安装船',
      dockName: '4号浮动码头',
      zoneNumber: 4,
      phase: '桩腿合拢搭设',
      progress: 52,
      workers: 88,
      kind: 'wind',
      accentColor: '#a855f7',
      x: 48,
      y: -0.35,
      z: -90,
      rotY: 0,
      scale: 0.88,
    },
    {
      projectId: 'TUG-2026-01',
      name: '5000马力 港作拖轮 (海工拖01)',
      dockName: '5号码头',
      zoneNumber: 5,
      phase: '驻泊护航巡备',
      progress: 100,
      workers: 12,
      kind: 'work37',
      accentColor: '#00e676',
      isTugboat: true,
      x: 118,
      y: -0.35,
      z: -56,
      rotY: Math.PI * 0.15,
      scale: 0.72,
    },
    {
      projectId: 'PRJ-2026-VLCC03',
      name: '30万吨级 超大型原油船(VLCC)',
      dockName: '6号船台（临水总装平船台）',
      zoneNumber: 6,
      phase: '密闭涂装',
      progress: 60,
      workers: 98,
      kind: 'tanker18500',
      accentColor: '#f4511e',
      x: 49,
      y: 0.9,
      z: -34,
      rotY: -Math.PI / 2,
      scale: 0.88,
    },
  ];

  const sharedHaloGeo = new THREE.RingGeometry(15, 16.4, 28);
  sharedHaloGeo.rotateX(-Math.PI / 2);

  yardVessels.forEach((v) => {
    const handle = buildDetailedShipModel(v.kind, v.scale, {
      includeInterior: false,
      shadows,
      lowDetail: isLow,
    });
    handle.root.position.set(v.x, v.y, v.z);
    handle.root.rotation.y = v.rotY;
    handle.root.userData = { vesselMeta: v };
    yardGroup.add(handle.root);
    radarSpinners.push(...handle.radarSpinners);

    const sprite = createSignLabelSprite(
      `${v.zoneNumber}# ${v.dockName.split('·')[0].trim()}`,
      `${v.name.slice(0, 14)} · ${v.progress}%`,
      v.accentColor,
      21
    );
    sprite.position.set(v.x, v.y + (v.kind === 'wind' ? 16 : 13), v.z);
    yardGroup.add(sprite);
    labelSprites.push(sprite);

    const halo = new THREE.Mesh(
      sharedHaloGeo,
      new THREE.MeshBasicMaterial({
        color: v.accentColor,
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
      })
    );
    halo.position.set(v.x, Math.max(0.25, v.y + 0.3), v.z);
    halo.scale.set(1.45, 1, 0.55);
    halo.rotation.y = v.rotY;
    berthHighlightGroup.add(halo);

    interactiveShips.push({ meshGroup: handle.root, meta: v, baseY: v.y });
  });

  yardGroup.add(berthHighlightGroup);
  scene.add(yardGroup);

  return {
    yardGroup,
    cranes,
    vehicles,
    radarSpinners,
    interactiveShips,
    labelSprites,
    berthHighlightGroup,
  };
}

export function buildProjectInspectionDock(
  scene: THREE.Scene,
  kind: ShipHullKind,
  qualityMode: Shipyard3DQuality = 'standard'
) {
  const quality = getQualityConfig(qualityMode);
  const projectGroup = new THREE.Group();

  const grid = new THREE.GridHelper(115, quality.mode === 'low' ? 18 : 30, 0x7dd3fc, 0x3b82f6);
  grid.position.y = -0.15;
  const mats = Array.isArray(grid.material) ? grid.material : [grid.material];
  mats.forEach((m) => {
    m.transparent = true;
    m.opacity = 0.25;
  });
  projectGroup.add(grid);

  const shipHandle = buildDetailedShipModel(kind, 1.22, {
    includeInterior: true,
    shadows: quality.shadows,
    lowDetail: quality.mode === 'low',
  });
  const baseShipY = -0.25;
  shipHandle.root.position.set(0, baseShipY, 0);
  projectGroup.add(shipHandle.root);

  scene.add(projectGroup);
  return { projectGroup, shipHandle, baseShipY };
}
