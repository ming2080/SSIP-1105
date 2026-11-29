import * as THREE from 'three';
import {
  createAsphaltRoadTexture,
  createConcreteApronTexture,
  createCorrugatedRoofTexture,
  createFabricationPadTexture,
  createSignLabelSprite,
  createWaterNormalTexture,
  createWorkshopFacadeTexture,
} from './shipyardMaterials';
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

function createSoftCloudTexture(): THREE.CanvasTexture {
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

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildDaytimeSkyAndWater(scene: THREE.Scene) {
  const skyGeo = new THREE.SphereGeometry(2200, 48, 32);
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
    fragmentShader: `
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
        float amp = 0.52;
        for (int i = 0; i < 4; i++) {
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

          // Warm solar halo & sun disc
          float sunAmt = max(dot(dir, sunDir), 0.0);
          col += vec3(1.0, 0.94, 0.82) * pow(sunAmt, 14.0) * 0.25;
          col += vec3(1.0, 0.98, 0.92) * smoothstep(0.9980, 0.9996, sunAmt) * 0.85;

          // Layered drifting white cumulus clouds fading cleanly into the horizon mist
          vec2 cloudUv = dir.xz / (h + 0.14) * 0.55 + vec2(uTime * 0.0045, uTime * 0.0018);
          float c1 = fbm(cloudUv * 1.15);
          float c2 = fbm(cloudUv * 2.35 - vec2(uTime * 0.003, 0.0));
          float cloudDensity = smoothstep(0.46, 0.76, c1 * 0.72 + c2 * 0.36);
          float horizonFade = smoothstep(0.012, 0.20, h) * (1.0 - smoothstep(0.75, 0.98, h) * 0.3);
          float cloudAlpha = cloudDensity * horizonFade * 0.95;

          vec3 cloudLit = mix(vec3(0.86, 0.92, 0.98), vec3(1.0, 0.998, 0.99), smoothstep(0.42, 0.80, c1 + sunAmt * 0.18));
          col = mix(col, cloudLit, cloudAlpha);

          // Soft atmospheric mist right along horizon line for seamless sea-sky fusion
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

  // Soft parallax 3D cloud wisps floating high above the harbor & horizon
  const cloudGroup = new THREE.Group();
  const cloudTex = createSoftCloudTexture();
  for (let i = 0; i < 32; i++) {
    const angle = (i / 32) * Math.PI * 2 + (i % 3) * 0.12;
    const dist = 340 + (i % 5) * 110;
    const cloudMat = new THREE.SpriteMaterial({
      map: cloudTex,
      transparent: true,
      opacity: 0.62 + (i % 3) * 0.12,
      depthWrite: false,
      fog: true,
    });
    const sp = new THREE.Sprite(cloudMat);
    sp.position.set(
      Math.cos(angle) * dist,
      95 + (i % 4) * 24,
      Math.sin(angle) * dist
    );
    const scaleW = 145 + (i % 4) * 44;
    sp.scale.set(scaleW, scaleW * 0.42, 1);
    cloudGroup.add(sp);
  }
  scene.add(cloudGroup);

  // Vast circular ocean extending far beyond fog radius for seamless sea-to-sky horizon ("水天相接")
  const waterGeo = new THREE.CircleGeometry(2400, 96);
  waterGeo.rotateX(-Math.PI / 2);
  const waterNormals = createWaterNormalTexture();
  waterNormals.repeat.set(64, 64);

  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x2c6db2,
    normalMap: waterNormals,
    normalScale: new THREE.Vector2(0.48, 0.48),
    roughness: 0.18,
    metalness: 0.34,
  });
  const water = new THREE.Mesh(waterGeo, waterMat);
  water.position.y = -0.35;
  water.receiveShadow = true;
  scene.add(water);

  return { water, waterNormals, skyMat, cloudGroup };
}

/**
 * Helper: add subtle glowing cyan wireframe outline for digital-twin ("虚物化") industrial equipment.
 */
function addVirtualWireOverlay(mesh: THREE.Mesh, colorHex = 0x38bdf8, opacity = 0.32) {
  const edges = new THREE.EdgesGeometry(mesh.geometry, 28);
  const line = new THREE.LineSegments(
    edges,
    new THREE.LineBasicMaterial({ color: colorHex, transparent: true, opacity })
  );
  mesh.add(line);
}

/**
 * Helper: build a true 4-chord open lattice truss segment between (0,0,0) and (0,length,0).
 */
function buildOpenLatticeColumn(
  width: number,
  depth: number,
  length: number,
  bays: number,
  chordRadius: number,
  material: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  const hw = width / 2;
  const hd = depth / 2;

  // 4 corner chords
  [
    [-hw, -hd],
    [hw, -hd],
    [-hw, hd],
    [hw, hd],
  ].forEach(([cx, cz]) => {
    const chord = new THREE.Mesh(new THREE.BoxGeometry(chordRadius, length, chordRadius), material);
    chord.position.set(cx, length / 2, cz);
    chord.castShadow = true;
    g.add(chord);
  });

  // Horizontal & diagonal X-bracing per bay
  const bayH = length / bays;
  const diagLenXZ = Math.hypot(width, bayH);
  const diagAngleXZ = Math.atan2(width, bayH);
  const diagLenZY = Math.hypot(depth, bayH);
  const diagAngleZY = Math.atan2(depth, bayH);

  for (let i = 0; i < bays; i++) {
    const y0 = i * bayH;
    const yMid = y0 + bayH / 2;

    // Top horizontal tie bars for this bay
    [-hd, hd].forEach((cz) => {
      const hBar = new THREE.Mesh(new THREE.BoxGeometry(width, chordRadius * 0.7, chordRadius * 0.7), material);
      hBar.position.set(0, y0 + bayH, cz);
      g.add(hBar);

      const diag = new THREE.Mesh(new THREE.BoxGeometry(chordRadius * 0.6, diagLenXZ, chordRadius * 0.6), material);
      diag.position.set(0, yMid, cz);
      diag.rotation.z = (i % 2 === 0 ? 1 : -1) * diagAngleXZ;
      g.add(diag);
    });

    [-hw, hw].forEach((cx) => {
      const sBar = new THREE.Mesh(new THREE.BoxGeometry(chordRadius * 0.7, chordRadius * 0.7, depth), material);
      sBar.position.set(cx, y0 + bayH, 0);
      g.add(sBar);

      const diag = new THREE.Mesh(new THREE.BoxGeometry(chordRadius * 0.6, diagLenZY, chordRadius * 0.6), material);
      diag.position.set(cx, yMid, 0);
      diag.rotation.x = (i % 2 === 0 ? 1 : -1) * diagAngleZY;
      g.add(diag);
    });
  }

  return g;
}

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
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  const colMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.55, metalness: 0.4 });
  const spanCount = Math.max(2, Math.floor(w / 10));
  for (let i = 0; i <= spanCount; i++) {
    const cx = -w / 2 + (i / spanCount) * w;
    [-d / 2 - 0.15, d / 2 + 0.15].forEach((cz) => {
      const pilaster = new THREE.Mesh(new THREE.BoxGeometry(0.45, h, 0.35), colMat);
      pilaster.position.set(cx, h / 2, cz);
      g.add(pilaster);
    });
  }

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
    panel.castShadow = true;
    panel.receiveShadow = true;
    g.add(panel);
  });

  const ventMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.45, metalness: 0.4 });
  [-runLen * 0.24, runLen * 0.24].forEach((offset) => {
    const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.8, 0.9, 10), ventMat);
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
}): { group: THREE.Group; anim: AnimatedCraneRef } {
  const { x, z, span, height, railLen = 46, rotY = 0, phase = 0 } = options;
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  group.rotation.y = rotY;

  const redMat = new THREE.MeshStandardMaterial({
    color: 0xc23528,
    roughness: 0.4,
    metalness: 0.42,
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x2a313b, roughness: 0.55, metalness: 0.65 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.38 });
  const yellowMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.42 });

  // Ground rail tracks & wheel bogie trucks on both ends
  [-span / 2, span / 2].forEach((zSide) => {
    const track = new THREE.Mesh(new THREE.BoxGeometry(railLen, 0.28, 0.55), darkMat);
    track.position.set(0, 0.2, zSide);
    group.add(track);

    // Multi-wheel articulated bogie sill beam
    const sillBeam = new THREE.Mesh(new THREE.BoxGeometry(10.5, 1.05, 1.9), darkMat);
    sillBeam.position.set(0, 1.05, zSide);
    sillBeam.castShadow = true;
    addVirtualWireOverlay(sillBeam, 0x38bdf8, 0.3);
    group.add(sillBeam);

    // 4 crane wheels + yellow end buffers
    [-4.2, -2.1, 2.1, 4.2].forEach((wx) => {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.9, 10), yellowMat);
      wheel.rotation.x = Math.PI / 2;
      wheel.position.set(wx, 0.45, zSide);
      group.add(wheel);
    });
    [-5.3, 5.3].forEach((bx) => {
      const bumper = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.75, 1.6), yellowMat);
      bumper.position.set(bx, 1.05, zSide);
      group.add(bumper);
    });

    // Open lattice A-frame slanted legs (left & right chords)
    [-3.4, 3.4].forEach((xOff) => {
      const legLen = Math.hypot(xOff, height - 1.4);
      const legTruss = buildOpenLatticeColumn(1.2, 1.5, legLen, 5, 0.24, redMat);
      legTruss.position.set(xOff, 1.4, zSide);
      legTruss.rotation.z = Math.atan2(xOff, height - 1.4);
      group.add(legTruss);
    });

    // Mid-height maintenance gallery + safety ladder
    const gallery = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.35, 2.2), darkMat);
    gallery.position.set(0, height * 0.52, zSide);
    group.add(gallery);
  });

  // Twin overhead box girders + cyan wireframe highlights + upper catwalk handrails
  [-1.2, 1.2].forEach((gx) => {
    const girder = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.5, span + 10), redMat);
    girder.position.set(gx, height + 1.0, 0);
    girder.castShadow = true;
    addVirtualWireOverlay(girder, 0x38bdf8, 0.36);
    group.add(girder);

    // Top handrail along entire girder
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, span + 9.5), yellowMat);
    rail.position.set(gx, height + 2.85, 0);
    group.add(rail);
  });

  // Cross-ties between twin girders
  for (let gz = -span * 0.45; gz <= span * 0.45; gz += 6) {
    const tie = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.45, 0.6), redMat);
    tie.position.set(0, height + 1.8, gz);
    group.add(tie);
  }

  // Machinery house & glass control cabin on top
  const machineryHouse = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.9, 5.2), whiteMat);
  machineryHouse.position.set(0, height + 3.1, -span * 0.26);
  machineryHouse.castShadow = true;
  addVirtualWireOverlay(machineryHouse, 0x00e5ff, 0.3);
  group.add(machineryHouse);

  const beacon = new THREE.Mesh(
    new THREE.SphereGeometry(0.42, 10, 10),
    new THREE.MeshBasicMaterial({ color: 0xff1744 })
  );
  beacon.position.set(0, height + 4.4, -span * 0.26);
  group.add(beacon);

  // Moving upper trolley + suspended hull block
  const trolley = new THREE.Group();
  const crab = new THREE.Mesh(new THREE.BoxGeometry(3.9, 1.2, 3.6), darkMat);
  crab.position.set(0, height + 2.35, 0);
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

  // 4 steel hoist cables + sheave block + hazard-striped spreader + curved hull section
  const cableMat = new THREE.MeshBasicMaterial({ color: 0x94a3b8 });
  [
    [-0.75, -1.0],
    [0.75, -1.0],
    [-0.75, 1.0],
    [0.75, 1.0],
  ].forEach(([cx, cz]) => {
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 9.2, 6), cableMat);
    cable.position.set(cx, height - 3.6, cz);
    trolley.add(cable);
  });

  const spreader = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.55, 3.4), yellowMat);
  spreader.position.set(0, height - 8.4, 0);
  addVirtualWireOverlay(spreader, 0x111827, 0.5);
  trolley.add(spreader);

  const liftedHullBlock = new THREE.Mesh(
    new THREE.BoxGeometry(4.6, 2.0, 5.4),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.42, metalness: 0.45 })
  );
  liftedHullBlock.position.set(0, height - 9.8, 0);
  liftedHullBlock.castShadow = true;
  addVirtualWireOverlay(liftedHullBlock, 0x00e5ff, 0.45);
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
function buildSmallRedPortalCrane(x: number, z: number, span = 12, height = 10.5): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  const redMat = new THREE.MeshStandardMaterial({ color: 0xc4372a, roughness: 0.42, metalness: 0.38 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55 });

  [-span / 2, span / 2].forEach((lz) => {
    const bogie = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.65, 0.9), darkMat);
    bogie.position.set(0, 0.32, lz);
    g.add(bogie);

    const legTruss = buildOpenLatticeColumn(2.4, 0.7, height - 0.6, 4, 0.16, redMat);
    legTruss.position.set(0, 0.6, lz);
    g.add(legTruss);
  });

  const beam = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.0, span + 2.6), redMat);
  beam.position.set(0, height + 0.4, 0);
  beam.castShadow = true;
  addVirtualWireOverlay(beam, 0x38bdf8, 0.28);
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
}): { group: THREE.Group; anim: AnimatedCraneRef } {
  const { x, z, height = 17.5, jibLen = 16, phase = 0 } = options;
  const group = new THREE.Group();
  group.position.set(x, 0, z);

  const orangeMat = new THREE.MeshStandardMaterial({ color: 0xe07e26, roughness: 0.4, metalness: 0.42 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x2d3748, roughness: 0.55, metalness: 0.6 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.38 });
  const wireMat = new THREE.MeshBasicMaterial({ color: 0xcbd5e1 });

  // Portal 4-leg concrete/steel gantry plinth
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.8, 3.8), darkMat);
  plinth.position.y = 0.4;
  plinth.receiveShadow = true;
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
    leg.castShadow = true;
    group.add(leg);
  });

  // Open 4-chord lattice tower mast
  const mast = buildOpenLatticeColumn(1.45, 1.45, height - 2.2, 6, 0.18, orangeMat);
  mast.position.y = 3.5;
  group.add(mast);

  const turretY = height + 1.4;
  const slewingRing = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.25, 0.7, 12), darkMat);
  slewingRing.position.y = turretY;
  group.add(slewingRing);

  // Rotating slewing superstructure
  const jibPivot = new THREE.Group();
  jibPivot.position.y = turretY + 0.4;

  // Slewing platform + glass operator cabin offset to side
  const deck = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.45, 4.4), darkMat);
  deck.position.set(0, 0.25, -0.6);
  jibPivot.add(deck);

  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.9, 2.1), whiteMat);
  cab.position.set(1.25, 1.3, 0.6);
  cab.castShadow = true;
  jibPivot.add(cab);

  const cabGlass = new THREE.Mesh(
    new THREE.BoxGeometry(1.36, 1.0, 1.3),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
  );
  cabGlass.position.set(1.25, 1.45, 0.95);
  jibPivot.add(cabGlass);

  // A-frame apex peak (塔帽)
  const apexH = 4.2;
  const apex = buildOpenLatticeColumn(0.95, 0.95, apexH, 2, 0.14, orangeMat);
  apex.position.set(0, 0.5, -0.2);
  jibPivot.add(apex);

  // Open lattice main jib boom
  const jibGroup = buildOpenLatticeColumn(0.9, 0.9, jibLen, 6, 0.14, orangeMat);
  jibGroup.position.set(0, 1.0, 0.4);
  jibGroup.rotation.x = Math.PI * 0.34;
  jibPivot.add(jibGroup);

  // Counter-jib + stacked counterweight blocks
  const counterBoom = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.55, 6.4), orangeMat);
  counterBoom.position.set(0, 1.2, -3.4);
  addVirtualWireOverlay(counterBoom, 0x38bdf8, 0.28);
  jibPivot.add(counterBoom);

  for (let w = 0; w < 3; w++) {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.5, 1.8), darkMat);
    slab.position.set(0, 1.6 + w * 0.55, -5.6);
    slab.castShadow = true;
    jibPivot.add(slab);
  }

  // Forestay & backstay steel tie-rods from apex peak
  const foreRodLen = Math.hypot(jibLen * 0.58, apexH - 1.0);
  const foreRod = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, foreRodLen, 6), wireMat);
  foreRod.position.set(0, apexH * 0.85, jibLen * 0.28);
  foreRod.rotation.x = Math.PI * 0.44;
  jibPivot.add(foreRod);

  const backRod = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 6.2, 6), wireMat);
  backRod.position.set(0, 3.0, -2.9);
  backRod.rotation.x = -Math.PI * 0.32;
  jibPivot.add(backRod);

  // Hoist wire & hook block at jib tip
  const tipZ = Math.sin(Math.PI * 0.34) * jibLen + 0.4;
  const tipY = Math.cos(Math.PI * 0.34) * jibLen + 1.0;
  const hookLine = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 7.2, 6), wireMat);
  hookLine.position.set(0, tipY - 3.6, tipZ);
  jibPivot.add(hookLine);

  const hookBlock = new THREE.Mesh(
    new THREE.BoxGeometry(0.7, 0.85, 0.7),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 })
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

function buildShipyardVehicle(isSpmt: boolean): THREE.Group {
  const g = new THREE.Group();
  const bodyColor = isSpmt ? 0xf59e0b : 0x2563eb;
  const chassis = new THREE.Mesh(
    new THREE.BoxGeometry(isSpmt ? 7.2 : 5.2, 0.7, isSpmt ? 3.2 : 2.1),
    new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.45 })
  );
  chassis.position.y = 0.85;
  chassis.castShadow = true;
  g.add(chassis);

  if (isSpmt) {
    const cargoBlock = new THREE.Mesh(
      new THREE.BoxGeometry(6.0, 2.2, 3.0),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.5, metalness: 0.4 })
    );
    cargoBlock.position.y = 2.3;
    cargoBlock.castShadow = true;
    g.add(cargoBlock);
  } else {
    const cab = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 1.4, 2.0),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 })
    );
    cab.position.set(1.9, 1.7, 0);
    cab.castShadow = true;
    g.add(cab);
  }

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
  labelSprites: THREE.Sprite[]
): THREE.Group {
  const group = new THREE.Group();

  const yardPad = new THREE.Mesh(new THREE.BoxGeometry(44, 0.24, 72), padMat);
  yardPad.position.set(-134, 0.56, 20);
  yardPad.receiveShadow = true;
  group.add(yardPad);

  // Yellow safety border stripes around outdoor block zone
  [
    [-134, -15.5, 44, 0.45],
    [-134, 55.5, 44, 0.45],
    [-155.8, 20, 0.45, 71.5],
    [-112.2, 20, 0.45, 71.5],
  ].forEach(([sx, sz, sw, sd]) => {
    const line = new THREE.Mesh(new THREE.BoxGeometry(sw, 0.08, sd), curbYellowMat);
    line.position.set(sx, 0.71, sz);
    group.add(line);
  });

  const primerRedMat = new THREE.MeshStandardMaterial({ color: 0xb9382c, roughness: 0.55, metalness: 0.3 });
  const primerBlueMat = new THREE.MeshStandardMaterial({ color: 0x3b6ea5, roughness: 0.5, metalness: 0.38 });
  const whiteBlkMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.42 });
  const scaffoldMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.45, metalness: 0.5 });

  // Helper to place pin-jig cradles beneath an outdoor ship block
  const addCradles = (cx: number, cz: number, w: number, d: number) => {
    for (let px = -w * 0.36; px <= w * 0.36; px += w * 0.36) {
      for (let pz = -d * 0.34; pz <= d * 0.34; pz += d * 0.34) {
        const jig = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, 1.05, 8), scaffoldMat);
        jig.position.set(cx + px, 1.15, cz + pz);
        jig.castShadow = true;
        group.add(jig);
      }
    }
  };

  // Block 1: Large Double-Bottom Hull Section with exposed internal longitudinal ribs
  addCradles(-134, -4, 14, 10);
  const dbBase = new THREE.Mesh(new THREE.BoxGeometry(15.5, 1.6, 10.2), primerBlueMat);
  dbBase.position.set(-134, 2.35, -4);
  dbBase.castShadow = true;
  group.add(dbBase);
  for (let r = -6; r <= 6; r += 2.4) {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.4, 9.6), steelMat);
    frame.position.set(-134 + r, 3.7, -4);
    frame.castShadow = true;
    group.add(frame);
  }
  const sideShell = new THREE.Mesh(new THREE.BoxGeometry(15.2, 2.2, 0.55), primerRedMat);
  sideShell.position.set(-134, 3.8, -8.8);
  sideShell.castShadow = true;
  group.add(sideShell);

  // Block 2: Bulbous Bow Sub-Assembly in oxide-red primer
  addCradles(-134, 14, 11, 8);
  const bowBody = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.8, 9.5, 12), primerRedMat);
  bowBody.rotation.z = Math.PI / 2;
  bowBody.position.set(-134, 3.2, 14);
  bowBody.castShadow = true;
  group.add(bowBody);
  const bulbNose = new THREE.Mesh(new THREE.SphereGeometry(2.4, 14, 10), primerRedMat);
  bulbNose.scale.set(1.6, 0.95, 0.9);
  bulbNose.position.set(-128, 2.6, 14);
  bulbNose.castShadow = true;
  group.add(bulbNose);

  // Block 3: Curved Midship Wing Tank Block + Scaffolding Tower
  addCradles(-134, 32, 14, 9);
  const wingBlk = new THREE.Mesh(new THREE.BoxGeometry(13.8, 3.2, 8.8), primerBlueMat);
  wingBlk.position.set(-134, 3.1, 32);
  wingBlk.castShadow = true;
  group.add(wingBlk);
  const scafTower = new THREE.Mesh(new THREE.BoxGeometry(1.8, 4.4, 2.2), scaffoldMat);
  scafTower.position.set(-142.5, 2.9, 32);
  group.add(scafTower);

  // Block 4: Pre-outfitted Superstructure Deckhouse Block
  addCradles(-134, 48, 12, 8);
  const deckHouseBlk = new THREE.Mesh(new THREE.BoxGeometry(11.6, 3.1, 8.2), whiteBlkMat);
  deckHouseBlk.position.set(-134, 3.1, 48);
  deckHouseBlk.castShadow = true;
  group.add(deckHouseBlk);
  const windowBand = new THREE.Mesh(
    new THREE.BoxGeometry(11.75, 0.65, 8.35),
    new THREE.MeshBasicMaterial({ color: 0x0f172a })
  );
  windowBand.position.set(-134, 3.85, 48);
  group.add(windowBand);

  // Two Outdoor Portal Hoists spanning the outdoor block yard
  [-2, 30].forEach((pz) => {
    group.add(buildSmallRedPortalCrane(-134, pz));
  });

  const blockSign = createSignLabelSprite('户外分段建造区', 'Open-Air Hull Block Yard', '#38bdf8', 17);
  blockSign.position.set(-134, 13.5, 20);
  group.add(blockSign);
  labelSprites.push(blockSign);

  return group;
}

/**
 * Shipyard South Perimeter Fence, Main Arch Gatehouse ("江南智慧船厂大门"),
 * Security Guardhouse, Boom Barriers, and West Freight Logistics Gate.
 */
function buildShipyardGateAndPerimeter(
  concreteMat: THREE.Material,
  steelMat: THREE.Material,
  labelSprites: THREE.Sprite[]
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
  southSegments.forEach(([x0, x1]) => {
    const len = x1 - x0;
    const cx = (x0 + x1) / 2;
    const baseWall = new THREE.Mesh(new THREE.BoxGeometry(len, 1.4, 0.7), wallMat);
    baseWall.position.set(cx, 1.2, 109);
    baseWall.castShadow = true;
    group.add(baseWall);

    const topFence = new THREE.Mesh(new THREE.BoxGeometry(len, 1.3, 0.2), railDarkMat);
    topFence.position.set(cx, 2.55, 109);
    group.add(topFence);

    for (let px = x0; px <= x1; px += 12) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.95, 3.4, 0.95), wallMat);
      pillar.position.set(px, 2.2, 109);
      pillar.castShadow = true;
      group.add(pillar);
    }
  });

  // East & West side perimeter walls connecting south wall to waterfront
  [-162, 154].forEach((wx) => {
    const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.7, 2.5, 128), wallMat);
    sideWall.position.set(wx, 1.75, 45);
    sideWall.castShadow = true;
    group.add(sideWall);
  });

  // --- Main Shipyard Gatehouse at (X = 22, Z = 109) ---
  const gateX = 22;
  const gateZ = 109;
  const plaza = new THREE.Mesh(new THREE.BoxGeometry(30, 0.2, 14), concreteMat);
  plaza.position.set(gateX, 0.52, gateZ);
  plaza.receiveShadow = true;
  group.add(plaza);

  // Twin architectural stone/blue gate piers
  [-12.5, 12.5].forEach((dx) => {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(2.6, 8.8, 3.2), wallMat);
    pier.position.set(gateX + dx, 4.9, gateZ);
    pier.castShadow = true;
    group.add(pier);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.2, 3.4), accentBlueMat);
    trim.position.set(gateX + dx, 8.7, gateZ);
    group.add(trim);
  });

  // Wide spanning gate arch canopy & glowing digital marquee
  const archBeam = new THREE.Mesh(new THREE.BoxGeometry(28.5, 2.1, 4.4), roofMat);
  archBeam.position.set(gateX, 9.6, gateZ);
  archBeam.castShadow = true;
  group.add(archBeam);

  const ledMarquee = new THREE.Mesh(
    new THREE.BoxGeometry(20, 0.95, 4.6),
    new THREE.MeshBasicMaterial({ color: 0x0ea5e9 })
  );
  ledMarquee.position.set(gateX, 9.55, gateZ);
  group.add(ledMarquee);

  // Central security guardhouse booth + dual boom barrier arms
  const guardBooth = new THREE.Mesh(new THREE.BoxGeometry(3.4, 3.6, 5.2), wallMat);
  guardBooth.position.set(gateX, 2.4, gateZ);
  guardBooth.castShadow = true;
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

  // 3 Flagpoles flanking the main gate plaza
  [-17, -19.5, -22].forEach((fx, fi) => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.13, 10.5, 8), steelMat);
    pole.position.set(gateX + fx, 5.8, gateZ + 3.5);
    group.add(pole);
    const flag = new THREE.Mesh(
      new THREE.BoxGeometry(1.9, 1.1, 0.08),
      fi === 0 ? barrierRedMat : accentBlueMat
    );
    flag.position.set(gateX + fx + 1.0, 10.2, gateZ + 3.5);
    group.add(flag);
  });

  const mainGateSign = createSignLabelSprite('船厂主大门', '江南造船总装基地 · 南门出入口', '#00e5ff', 17);
  mainGateSign.position.set(gateX, 13.8, gateZ);
  group.add(mainGateSign);
  labelSprites.push(mainGateSign);

  // --- West Heavy Freight Logistics Gate at (X = -74, Z = 109) ---
  [-74 - 7.8, -74 + 7.8].forEach((px) => {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.8, 6.5, 2.2), wallMat);
    pillar.position.set(px, 3.7, gateZ);
    pillar.castShadow = true;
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
 * Seamless Coastal Mainland Apron, Distant Hills, and External Public Boulevard
 * ("外部公共道路" + "整个三维地图平滑过渡，无突兀感").
 */
function buildExternalPublicRoadAndCoastline(
  vehicles: AnimatedVehicleRef[],
  roadXMat: THREE.Material,
  roadZMat: THREE.Material,
  grassMat: THREE.Material,
  concreteMat: THREE.Material,
  labelSprites: THREE.Sprite[]
): THREE.Group {
  const group = new THREE.Group();
  const coastalEarthMat = new THREE.MeshStandardMaterial({ color: 0x5c7c48, roughness: 0.94 });
  const hillMat = new THREE.MeshStandardMaterial({ color: 0x4f7842, roughness: 0.92 });
  const riprapMat = new THREE.MeshStandardMaterial({ color: 0x8b95a2, roughness: 0.88 });
  const curbMat = new THREE.MeshStandardMaterial({ color: 0xdce4ed, roughness: 0.65 });
  const poleMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.55, roughness: 0.4 });
  const lampGlowMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
  const gantryMat = new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.45, metalness: 0.4 });

  // 1. Vast Southern Mainland Coastal Apron (Z = 108..1360, X = -1400..+1400) so the shipyard connects naturally to land
  const mainland = new THREE.Mesh(new THREE.BoxGeometry(2800, 1.6, 1250), coastalEarthMat);
  mainland.position.set(0, -0.58, 733);
  mainland.receiveShadow = true;
  group.add(mainland);

  // Sloped green & stone shoreline shoulders extending West & East of the shipyard
  [
    [-580, 74, 836, 175],
    [572, 74, 836, 175],
  ].forEach(([cx, cz, cw, cd]) => {
    const shoreWing = new THREE.Mesh(new THREE.BoxGeometry(cw, 1.5, cd), coastalEarthMat);
    shoreWing.position.set(cx, -0.62, cz);
    shoreWing.receiveShadow = true;
    group.add(shoreWing);

    const seawallBank = new THREE.Mesh(new THREE.BoxGeometry(cw, 0.85, 8), riprapMat);
    seawallBank.position.set(cx, -0.15, cz - cd / 2 + 2);
    group.add(seawallBank);
  });

  // Gentle distant rolling coastal hills blending smoothly into atmospheric fog
  [
    { x: -340, z: 360, rx: 140, ry: 22, rz: 85 },
    { x: -130, z: 430, rx: 160, ry: 28, rz: 95 },
    { x: 180, z: 410, rx: 175, ry: 26, rz: 92 },
    { x: 420, z: 340, rx: 150, ry: 24, rz: 85 },
    { x: -520, z: 220, rx: 130, ry: 18, rz: 75 },
    { x: 540, z: 240, rx: 140, ry: 20, rz: 80 },
  ].forEach((h) => {
    const hill = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), hillMat);
    hill.position.set(h.x, -2, h.z);
    hill.scale.set(h.rx, h.ry, h.rz);
    group.add(hill);
  });

  // 2. External 4-Lane Coastal Public Boulevard (Z = 132, X: -720..+720)
  const roadWestLen = 1440;
  const northCarriageway = new THREE.Mesh(new THREE.BoxGeometry(roadWestLen, 0.16, 7.6), roadXMat);
  northCarriageway.position.set(0, 0.34, 127.5);
  northCarriageway.receiveShadow = true;
  group.add(northCarriageway);

  const southCarriageway = new THREE.Mesh(new THREE.BoxGeometry(roadWestLen, 0.16, 7.6), roadXMat);
  southCarriageway.position.set(0, 0.34, 137.5);
  southCarriageway.receiveShadow = true;
  group.add(southCarriageway);

  // Landscaped central median along the public boulevard (broken at Main Gate X=22 & Freight Gate X=-74)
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

  // Sidewalk curbs bordering the external boulevard
  [123.3, 141.7].forEach((cz) => {
    const curb = new THREE.Mesh(new THREE.BoxGeometry(roadWestLen, 0.24, 1.2), curbMat);
    curb.position.set(0, 0.36, cz);
    group.add(curb);
  });

  // Gate Connector Spurs linking Main Gate (X=22) & Freight Gate (X=-74) cleanly onto Public Boulevard
  [
    [22, 118, 12.5, 22],
    [-74, 118, 10.5, 22],
    [22, 340, 12.5, 400],
  ].forEach(([sx, sz, sw, sd]) => {
    const spur = new THREE.Mesh(new THREE.BoxGeometry(sw, 0.16, sd), roadZMat);
    spur.position.set(sx, 0.35, sz);
    spur.receiveShadow = true;
    group.add(spur);
  });

  // External Visitor & Staff Parking Plaza near Main Gate (X = 54, Z = 117.5)
  const parkingLot = new THREE.Mesh(new THREE.BoxGeometry(34, 0.18, 11.5), concreteMat);
  parkingLot.position.set(54, 0.32, 117.5);
  parkingLot.receiveShadow = true;
  group.add(parkingLot);

  // Highway Streetlights along the Public Boulevard
  for (let lx = -220; lx <= 220; lx += 28) {
    [122.8, 142.2].forEach((lz) => {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.16, 7.2, 6), poleMat);
      pole.position.set(lx, 3.9, lz);
      group.add(pole);

      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.2, 0.45), lampGlowMat);
      lamp.position.set(lx, 7.4, lz + (lz < 132 ? 0.6 : -0.6));
      group.add(lamp);
    });
  }

  // Overhead Public Highway Gantry Sign near Main Gate Approach
  [-11, 11].forEach((gx) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 7.8, 8), poleMat);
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

  // Animated vehicles cruising along both lanes of the external public boulevard
  const extTruck1 = buildShipyardVehicle(false);
  extTruck1.position.set(-120, 0.45, 127.5);
  group.add(extTruck1);
  vehicles.push({ mesh: extTruck1, axis: 'x', min: -240, max: 240, speed: 9.5, phase: 0.4 });

  const extTruck2 = buildShipyardVehicle(false);
  extTruck2.position.set(140, 0.45, 137.5);
  extTruck2.rotation.y = Math.PI;
  group.add(extTruck2);
  vehicles.push({ mesh: extTruck2, axis: 'x', min: -240, max: 240, speed: 10.5, phase: 2.3 });

  return group;
}

/**
 * Build complete shipyard with ALL ship assembly slipways & berths positioned
 * right along the waterfront docks and harbor basin!
 */
export function buildFullShipyardYard(scene: THREE.Scene): {
  yardGroup: THREE.Group;
  cranes: AnimatedCraneRef[];
  vehicles: AnimatedVehicleRef[];
  radarSpinners: THREE.Object3D[];
  interactiveShips: { meshGroup: THREE.Object3D; meta: BerthVesselMeta; baseY: number }[];
  labelSprites: THREE.Sprite[];
  berthHighlightGroup: THREE.Group;
} {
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

  // 1. Main shipyard peninsula ground slab (X: -162..+154, Z: -58 waterfront to +110 south perimeter gate)
  const mainLand = new THREE.Mesh(new THREE.BoxGeometry(316, 2.2, 168), concreteMat);
  mainLand.position.set(-4, -0.6, 26);
  mainLand.receiveShadow = true;
  yardGroup.add(mainLand);

  // Outer perimeter grass lawns inside south perimeter wall
  const southGrass = new THREE.Mesh(new THREE.BoxGeometry(316, 2.24, 24), grassMat);
  southGrass.position.set(-4, -0.58, 97);
  southGrass.receiveShadow = true;
  yardGroup.add(southGrass);

  const swGrass = new THREE.Mesh(new THREE.BoxGeometry(48, 2.24, 58), grassMat);
  swGrass.position.set(-100, -0.58, 66);
  swGrass.receiveShadow = true;
  yardGroup.add(swGrass);

  const seGrass = new THREE.Mesh(new THREE.BoxGeometry(44, 2.24, 58), grassMat);
  seGrass.position.set(132, -0.58, 80);
  seGrass.receiveShadow = true;
  yardGroup.add(seGrass);

  // 2. Internal asphalt road loop connecting docks, block yards, workshops, and both south gates
  [
    [-4, 68, 276, 9.2],
    [-22, -4, 152, 8.4],
  ].forEach(([rx, rz, rw, rd]) => {
    const r = new THREE.Mesh(new THREE.BoxGeometry(rw, 0.14, rd), roadXMat);
    r.position.set(rx, 0.54, rz);
    r.receiveShadow = true;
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
    r.receiveShadow = true;
    yardGroup.add(r);
  });

  // Roundabout fountain
  const planter = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.5, 0.45, 24), dockWallMat);
  planter.position.set(8, 0.65, 68);
  yardGroup.add(planter);
  const fountainWater = new THREE.Mesh(
    new THREE.CylinderGeometry(3.2, 3.2, 0.52, 24),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.18, metalness: 0.4 })
  );
  fountainWater.position.set(8, 0.68, 68);
  yardGroup.add(fountainWater);

  // 3. Waterfront Outfitting Quay Aprons & Finger Piers
  const nwApron = new THREE.Mesh(new THREE.BoxGeometry(192, 2.35, 42), concreteMat);
  nwApron.position.set(-65, -0.55, -37);
  nwApron.receiveShadow = true;
  yardGroup.add(nwApron);

  const seawallCurb = new THREE.Mesh(new THREE.BoxGeometry(194, 0.32, 0.6), curbYellowMat);
  seawallCurb.position.set(-64, 0.68, -58);
  yardGroup.add(seawallCurb);

  // 3号码头 Finger Jetty & 4号浮动码头
  const jetty3 = new THREE.Mesh(new THREE.BoxGeometry(7.8, 2.2, 24), dockWallMat);
  jetty3.position.set(-4, -0.5, -69);
  jetty3.receiveShadow = true;
  jetty3.castShadow = true;
  yardGroup.add(jetty3);

  const floatPier4 = new THREE.Mesh(new THREE.BoxGeometry(36, 1.5, 7.6), dockWallMat);
  floatPier4.position.set(48, -0.1, -82);
  floatPier4.receiveShadow = true;
  floatPier4.castShadow = true;
  yardGroup.add(floatPier4);

  const gangway4 = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.6, 16), steelMat);
  gangway4.position.set(48, 0.35, -70);
  yardGroup.add(gangway4);

  for (let bx = -105; bx <= 26; bx += 12) {
    const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.35, 0.85, 8), curbYellowMat);
    bollard.position.set(bx, 1.0, -57.2);
    yardGroup.add(bollard);
  }

  // 4. 6号船台（平船台 — 临水直接面向港池的开放滑道船台! X: 32..64, Z: -58..-10）
  const slip6WallL = new THREE.Mesh(new THREE.BoxGeometry(4.5, 2.5, 50), dockWallMat);
  slip6WallL.position.set(32, 0.0, -33);
  slip6WallL.castShadow = true;
  slip6WallL.receiveShadow = true;
  yardGroup.add(slip6WallL);

  const slip6WallR = new THREE.Mesh(new THREE.BoxGeometry(4.5, 2.5, 50), dockWallMat);
  slip6WallR.position.set(66, 0.0, -33);
  slip6WallR.castShadow = true;
  slip6WallR.receiveShadow = true;
  yardGroup.add(slip6WallR);

  const slip6Pad = new THREE.Mesh(new THREE.BoxGeometry(28, 1.2, 48), padMat);
  slip6Pad.position.set(49, 0.0, -34);
  slip6Pad.receiveShadow = true;
  yardGroup.add(slip6Pad);

  // Keel blocks along 6号平船台 leading straight into the harbor water
  for (let kz = -54; kz <= -16; kz += 4.5) {
    const kb = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.75, 1.2), steelMat);
    kb.position.set(49, 0.85, kz);
    yardGroup.add(kb);
  }

  // 5. 1号船台（东北大型干船坞 — X: 70..108, Z: -58..+24，直接临港池开口）
  const dockLeftWall = new THREE.Mesh(new THREE.BoxGeometry(6, 3.0, 84), dockWallMat);
  dockLeftWall.position.set(70, 0.1, -17);
  dockLeftWall.castShadow = true;
  dockLeftWall.receiveShadow = true;
  yardGroup.add(dockLeftWall);

  const dockRightWall = new THREE.Mesh(new THREE.BoxGeometry(8, 3.0, 84), dockWallMat);
  dockRightWall.position.set(106, 0.1, -17);
  dockRightWall.castShadow = true;
  dockRightWall.receiveShadow = true;
  yardGroup.add(dockRightWall);

  const dockBackWall = new THREE.Mesh(new THREE.BoxGeometry(44, 3.0, 6), dockWallMat);
  dockBackWall.position.set(88, 0.1, 25);
  dockBackWall.receiveShadow = true;
  yardGroup.add(dockBackWall);

  const dockFloor = new THREE.Mesh(new THREE.BoxGeometry(30, 0.8, 80), padMat);
  dockFloor.position.set(88, -1.6, -15);
  dockFloor.receiveShadow = true;
  yardGroup.add(dockFloor);

  // 6. Left-Center Block Fabrication Lanes (分段大组区) feeding straight toward the docks
  [-56, -42, -28].forEach((lz) => {
    const lane = new THREE.Mesh(new THREE.BoxGeometry(58, 0.24, 10.5), padMat);
    lane.position.set(-56, 0.56, lz + 72);
    lane.receiveShadow = true;
    yardGroup.add(lane);

    for (let bx = -76; bx <= -36; bx += 10) {
      const hullSeg = new THREE.Mesh(new THREE.BoxGeometry(6.8, 1.6, 5.4), steelMat);
      hullSeg.position.set(bx, 1.4, lz + 72);
      hullSeg.castShadow = true;
      yardGroup.add(hullSeg);
    }
  });

  // Waterfront Block Pre-Assembly Staging Pad under NW Goliath Crane (X: -40, Z: -34)
  const stagingPadNW = new THREE.Mesh(new THREE.BoxGeometry(48, 0.25, 22), padMat);
  stagingPadNW.position.set(-34, 0.62, -34);
  stagingPadNW.receiveShadow = true;
  yardGroup.add(stagingPadNW);

  // Steel Plate Yard & Pipe Yard stacks beside West fabrication zone (clear of z=68 avenue)
  for (let sy = 0; sy < 4; sy++) {
    const stack = new THREE.Mesh(new THREE.BoxGeometry(8, 0.55, 5.5), steelMat);
    stack.position.set(-96, 0.85 + sy * 0.58, 38 + (sy % 2) * 7.5);
    stack.castShadow = true;
    yardGroup.add(stack);
  }
  const pipeStackMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.4, metalness: 0.65 });
  for (let p = 0; p < 5; p++) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 9.5, 8), pipeStackMat);
    pipe.rotation.z = Math.PI / 2;
    pipe.position.set(-96, 1.0 + (p % 2) * 0.7, 54 + p * 0.9);
    yardGroup.add(pipe);
  }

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
    })
  );

  // Additional Workshops & Warehouses inside expanded East / West / South zones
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
    })
  );

  // Outdoor Hull Block Fabrication Yard (West Wing)
  yardGroup.add(buildOutdoorBlockAssemblyYard(padMat, steelMat, curbYellowMat, labelSprites));

  // South Perimeter Fence, Main Arch Gatehouse & Freight Logistics Gate
  yardGroup.add(buildShipyardGateAndPerimeter(concreteMat, steelMat, labelSprites));

  // Seamless Coastal Mainland, Distant Hills & External Public Boulevard
  yardGroup.add(
    buildExternalPublicRoadAndCoastline(
      vehicles,
      roadXMat,
      roadZMat,
      grassMat,
      concreteMat,
      labelSprites
    )
  );

  // High-mast dockside floodlight towers
  const poleMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.6 });
  [
    [-106, -55],
    [-40, -55],
    [28, -55],
    [68, -52],
    [68, 20],
  ].forEach(([lx, lz]) => {
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.35, 16, 8), poleMat);
    mast.position.set(lx, 8.5, lz);
    yardGroup.add(mast);
    const lampHead = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 0.7, 0.8),
      new THREE.MeshBasicMaterial({ color: 0xfef08a })
    );
    lampHead.position.set(lx, 16.7, lz);
    yardGroup.add(lampHead);
  });

  // 8. Broadleaf trees & animated vehicles
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.9 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x4d9232, roughness: 0.8 });
  [
    [-98, 92], [-86, 96], [-72, 94], [-58, 95], [-44, 93], [-30, 96],
    [28, 97], [44, 96], [62, 95], [78, 93], [94, 92], [104, 82],
    [-16, 60], [-16, 44], [-16, 28],
  ].forEach(([tx, tz]) => {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.45, 2.2, 6), trunkMat);
    trunk.position.set(tx, 1.5, tz);
    trunk.castShadow = true;
    yardGroup.add(trunk);

    const canopy = new THREE.Mesh(new THREE.SphereGeometry(2.1, 10, 8), leafMat);
    canopy.position.set(tx, 3.6, tz);
    canopy.scale.set(1.1, 0.85, 1.1);
    canopy.castShadow = true;
    yardGroup.add(canopy);
  });

  const spmt = buildShipyardVehicle(true);
  spmt.position.set(0, 0.62, -4);
  yardGroup.add(spmt);
  vehicles.push({ mesh: spmt, axis: 'x', min: -84, max: 44, speed: 3.5, phase: 0 });

  const truck1 = buildShipyardVehicle(false);
  truck1.position.set(-22, 0.62, 20);
  truck1.rotation.y = Math.PI / 2;
  yardGroup.add(truck1);
  vehicles.push({ mesh: truck1, axis: 'z', min: 0, max: 64, speed: 4.8, phase: 1.5 });

  // 9. Lattice Truss Cranes spanning waterfront berths & slipways
  // Goliath #1 over 1号船台干船坞
  const goliathDock = buildRedGoliathCrane({
    x: 88,
    z: -16,
    span: 38,
    height: 27,
    railLen: 64,
    rotY: Math.PI / 2,
    phase: 1.6,
  });
  yardGroup.add(goliathDock.group);
  cranes.push(goliathDock.anim);

  // Goliath #2 over NW Waterfront Outfitting & Assembly Apron
  const goliathNW = buildRedGoliathCrane({
    x: -36,
    z: -34,
    span: 28,
    height: 23,
    railLen: 50,
    rotY: Math.PI / 2,
    phase: 0.3,
  });
  yardGroup.add(goliathNW.group);
  cranes.push(goliathNW.anim);

  // 6 small red open-lattice portal cranes on fabrication lanes
  [-70, -44].forEach((cx) => {
    [16, 30, 44].forEach((cz) => {
      yardGroup.add(buildSmallRedPortalCrane(cx, cz));
    });
  });

  // 5 Orange Lattice Tower Cranes positioned right beside waterfront berths & 6号平船台
  [
    { x: 31, z: -22, height: 18, jibLen: 16, phase: 0.4 },
    { x: 31, z: -46, height: 18, jibLen: 16, phase: 2.1 },
    { x: 10, z: -50, height: 16, jibLen: 14, phase: 1.2 },
    { x: 67, z: -12, height: 17, jibLen: 15, phase: 3.1 },
    { x: 67, z: -42, height: 17, jibLen: 15, phase: 4.2 },
  ].forEach((cfg) => {
    const oc = buildOrangeJibCrane(cfg);
    yardGroup.add(oc.group);
    cranes.push(oc.anim);
  });

  // 10. All 7 Active Vessels positioned along the waterfront docks, piers, dry dock, and dockside 6号平船台!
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

  yardVessels.forEach((v) => {
    const handle = buildDetailedShipModel(v.kind, v.scale);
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

    const haloGeo = new THREE.RingGeometry(15, 16.4, 40);
    haloGeo.rotateX(-Math.PI / 2);
    const halo = new THREE.Mesh(
      haloGeo,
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

export function buildProjectInspectionDock(scene: THREE.Scene, kind: ShipHullKind) {
  const projectGroup = new THREE.Group();

  const grid = new THREE.GridHelper(115, 30, 0x7dd3fc, 0x3b82f6);
  grid.position.y = -0.15;
  const mats = Array.isArray(grid.material) ? grid.material : [grid.material];
  mats.forEach((m) => {
    m.transparent = true;
    m.opacity = 0.25;
  });
  projectGroup.add(grid);

  const shipHandle = buildDetailedShipModel(kind, 1.22);
  const baseShipY = -0.25;
  shipHandle.root.position.set(0, baseShipY, 0);
  projectGroup.add(shipHandle.root);

  scene.add(projectGroup);
  return { projectGroup, shipHandle, baseShipY };
}
