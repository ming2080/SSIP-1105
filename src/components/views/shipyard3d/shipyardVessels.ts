import * as THREE from 'three';
import { createContainerTexture, markSharedResource } from './shipyardMaterials';

export type ShipModelLevelId = 'all' | 'deck' | 'middle' | 'bottom' | 'engine' | 'bridge';

export interface BuildShipModelOptions {
  includeInterior?: boolean;
  shadows?: boolean;
  lowDetail?: boolean;
}

const sharedVesselMatCache = new Map<string, THREE.MeshStandardMaterial>();
const sharedHullGeoCache = new Map<string, THREE.BufferGeometry>();

function getSharedVesselMat(
  color: number,
  roughness = 0.45,
  metalness = 0.35,
  emissive = 0x000000
): THREE.MeshStandardMaterial {
  const key = `${color}_${roughness}_${metalness}_${emissive}`;
  const existing = sharedVesselMatCache.get(key);
  if (existing) return existing;
  const mat = markSharedResource(
    new THREE.MeshStandardMaterial({
      color,
      roughness,
      metalness,
      emissive,
      emissiveIntensity: emissive ? 0.35 : 0,
    })
  );
  sharedVesselMatCache.set(key, mat);
  return mat;
}

export type ShipHullKind =
  | 'tanker18500'
  | 'psv75'
  | 'work37'
  | 'lng'
  | 'container'
  | 'bulk'
  | 'pctc'
  | 'wind';

export interface ShipFloorInfo {
  floor: number;
  label: string;
  levelKey: Exclude<ShipModelLevelId, 'all'>;
}

export interface LayeredShipHandle {
  root: THREE.Group;
  floorGroups: {
    floor: number;
    levelKey: Exclude<ShipModelLevelId, 'all'>;
    group: THREE.Group;
    baseY: number;
  }[];
  radarSpinners: THREE.Object3D[];
}

const LEVEL_COLORS: Record<Exclude<ShipModelLevelId, 'all'>, number> = {
  bottom: 0xd946ef,
  engine: 0xf59e0b,
  middle: 0x38bdf8,
  deck: 0x00e676,
  bridge: 0xa855f7,
};

export function resolveShipKindFromProject(projectId: string): ShipHullKind {
  if (projectId.includes('VLCC') || projectId.includes('TANK')) return 'tanker18500';
  if (projectId.includes('LNG')) return 'lng';
  if (projectId.includes('CTN') || projectId.includes('BOX')) return 'container';
  if (projectId.includes('PCTC')) return 'pctc';
  if (projectId.includes('WIND')) return 'wind';
  if (projectId.includes('BULK')) return 'bulk';
  if (projectId.includes('PSV')) return 'psv75';
  if (projectId.includes('TUG')) return 'work37';
  return 'tanker18500';
}

export function getShipFloorsForProject(projectId: string): ShipFloorInfo[] {
  const kind = resolveShipKindFromProject(projectId);
  if (kind === 'work37') {
    return [{ floor: 1, label: '整船', levelKey: 'deck' }];
  }
  if (kind === 'psv75' || kind === 'wind' || kind === 'bulk') {
    return [
      { floor: 1, label: '1F 双层底舱', levelKey: 'bottom' },
      { floor: 2, label: '2F 机舱动力层', levelKey: 'engine' },
      { floor: 3, label: '3F 货舱/泵舱层', levelKey: 'middle' },
      { floor: 4, label: '4F 主甲板作业区', levelKey: 'deck' },
      { floor: 5, label: '5F 上层生活区', levelKey: 'bridge' },
      { floor: 6, label: '6F 驾控甲板层', levelKey: 'bridge' },
      { floor: 7, label: '7F 罗经雷达顶', levelKey: 'bridge' },
    ];
  }
  return [
    { floor: 1, label: '1F 机舱内底', levelKey: 'bottom' },
    { floor: 2, label: '2F 机舱动力平台', levelKey: 'engine' },
    { floor: 3, label: '3F 机舱上平台', levelKey: 'middle' },
    { floor: 4, label: '4F 主甲板', levelKey: 'deck' },
    { floor: 5, label: '5F 生活区一层', levelKey: 'bridge' },
    { floor: 6, label: '6F 生活区二层', levelKey: 'bridge' },
    { floor: 7, label: '7F 生活区三层', levelKey: 'bridge' },
    { floor: 8, label: '8F 驾驶台层', levelKey: 'bridge' },
    { floor: 9, label: '9F 罗经雷达甲板', levelKey: 'bridge' },
  ];
}

function createHullExtrusion(
  length: number,
  beam: number,
  height: number,
  material: THREE.Material,
  shadows = true,
  lowDetail = false
): THREE.Mesh {
  const curveSegments = lowDetail ? 8 : 11;
  const key = `${length.toFixed(2)}_${beam.toFixed(2)}_${height.toFixed(2)}_${curveSegments}`;
  let geo = sharedHullGeoCache.get(key);
  if (!geo) {
    const halfL = length / 2;
    const halfB = beam / 2;
    const shape = new THREE.Shape();

    shape.moveTo(-halfL, -halfB * 0.7);
    shape.quadraticCurveTo(-halfL - length * 0.035, 0, -halfL, halfB * 0.7);
    shape.lineTo(halfL * 0.56, halfB);
    shape.quadraticCurveTo(halfL * 0.88, halfB * 0.64, halfL, 0);
    shape.quadraticCurveTo(halfL * 0.88, -halfB * 0.64, halfL * 0.56, -halfB);
    shape.closePath();

    geo = new THREE.ExtrudeGeometry(shape, {
      depth: height,
      bevelEnabled: !lowDetail,
      bevelThickness: Math.min(0.28, height * 0.12),
      bevelSize: Math.min(0.26, beam * 0.045),
      bevelSegments: 1,
      curveSegments,
    });
    geo.rotateX(-Math.PI / 2);
    markSharedResource(geo);
    sharedHullGeoCache.set(key, geo);
  }

  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = shadows;
  mesh.receiveShadow = shadows;
  return mesh;
}

function makeMat(
  color: number,
  roughness = 0.45,
  metalness = 0.35,
  emissive = 0x000000
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    emissive,
    emissiveIntensity: emissive ? 0.35 : 0,
  });
}

/**
 * Populate 1F~3F internal marine engineering decks with detailed double-bottom ribs,
 * ballast/fuel manifolds, 6-cylinder main diesel engine, turbocharger, catwalks,
 * auxiliary generators, ECR consoles, switchboards, overhead ER crane & bulkheads.
 */
function populateInternalEngineAndBottom(
  f1: THREE.Group,
  f2: THREE.Group,
  f3: THREE.Group,
  length: number,
  beam: number,
  engineX: number
) {
  const steelMat = makeMat(0x64748b, 0.45, 0.65);
  const darkIron = makeMat(0x334155, 0.5, 0.7);
  const pipeBlue = makeMat(0x0284c7, 0.3, 0.7);
  const pipeGreen = makeMat(0x10b981, 0.3, 0.7);
  const pipeFuel = makeMat(0xb45309, 0.35, 0.6);
  const yellowRail = makeMat(0xeab308, 0.45, 0.35);

  // ========== 1F: 机舱内底 / 双层底舱 ==========
  const keelson = new THREE.Mesh(new THREE.BoxGeometry(length * 0.84, 0.9, 0.55), steelMat);
  keelson.position.set(0, 0.68, 0);
  f1.add(keelson);

  [-beam * 0.2, beam * 0.2].forEach((gz) => {
    const sideGirder = new THREE.Mesh(new THREE.BoxGeometry(length * 0.72, 0.75, 0.32), steelMat);
    sideGirder.position.set(0, 0.65, gz);
    f1.add(sideGirder);
  });

  for (let i = -6; i <= 6; i++) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.78, beam * 0.72), steelMat);
    rib.position.set(i * (length * 0.062), 0.68, 0);
    f1.add(rib);
  }

  // Tanktop manhole hatches & color-coded sea-water / ballast / fuel pipe manifolds
  [-1.6, 0, 1.6].forEach((pz, idx) => {
    const pMat = idx === 0 ? pipeGreen : idx === 1 ? pipeBlue : pipeFuel;
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, length * 0.66, 8), pMat);
    pipe.rotation.z = Math.PI / 2;
    pipe.position.set(0, 1.2, pz);
    f1.add(pipe);
  });

  // Twin vertical ballast/bilge pumps in engine bottom
  [-1.8, 1.8].forEach((pz) => {
    const pump = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.95, 10), pipeBlue);
    pump.position.set(engineX + 2.8, 1.15, pz);
    f1.add(pump);
  });

  // Stern rudder & 4-blade bronze propeller
  const propMat = makeMat(0xd97706, 0.25, 0.85);
  const rudder = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.7, 0.28), makeMat(0x881337, 0.5));
  rudder.position.set(-length * 0.49, 0.9, 0);
  f1.add(rudder);

  const propHub = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.46, 0.85, 10), propMat);
  propHub.rotation.z = Math.PI / 2;
  propHub.position.set(-length * 0.46, 0.95, 0);
  f1.add(propHub);
  [0, Math.PI / 2].forEach((ang) => {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.7, 0.42), propMat);
    blade.position.set(-length * 0.46, 0.95, 0);
    blade.rotation.x = ang;
    f1.add(blade);
  });

  // ========== 2F: 机舱动力平台 ==========
  const erFloor = createHullExtrusion(length * 0.24, beam * 0.78, 0.16, darkIron);
  erFloor.position.set(engineX, 1.46, 0);
  f2.add(erFloor);

  // Main 2-stroke slow-speed marine diesel engine (crankcase + scavenge box + 6 cylinders + turbocharger)
  const crankcase = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.75, 2.5), darkIron);
  crankcase.position.set(engineX, 1.92, 0);
  f2.add(crankcase);

  const scavengeBox = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.5, 2.8), steelMat);
  scavengeBox.position.set(engineX, 2.45, 0);
  f2.add(scavengeBox);

  const cylMat = makeMat(0xea580c, 0.35, 0.65);
  for (let c = 0; c < 6; c++) {
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.4, 0.95, 12), cylMat);
    cyl.position.set(engineX - 2.25 + c * 0.9, 2.85, 0);
    f2.add(cyl);

    const rockerCap = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.22, 0.68), makeMat(0xf8fafc, 0.35));
    rockerCap.position.set(engineX - 2.25 + c * 0.9, 3.38, 0);
    f2.add(rockerCap);
  }

  // Exhaust receiver + turbocharger volute
  const exhaustTrunk = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 6.2, 10), makeMat(0x94a3b8, 0.3, 0.8));
  exhaustTrunk.rotation.z = Math.PI / 2;
  exhaustTrunk.position.set(engineX, 3.0, 1.1);
  f2.add(exhaustTrunk);

  const turbo = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 0.95, 12), makeMat(0xdc2626, 0.35));
  turbo.rotation.x = Math.PI / 2;
  turbo.position.set(engineX - 2.6, 2.95, 1.25);
  f2.add(turbo);

  // Yellow catwalk handrails around main engine
  [-1.75, 1.75].forEach((cz) => {
    const catRail = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.08, 0.08), yellowRail);
    catRail.position.set(engineX, 2.65, cz);
    f2.add(catRail);
  });

  // 3 Auxiliary diesel generator sets + air starting bottles
  [-2.85, 2.85].forEach((gz, gi) => {
    const gen = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.85, 1.05), makeMat(0x2563eb, 0.4, 0.6));
    gen.position.set(engineX + 0.5, 2.0, gz);
    f2.add(gen);

    const alt = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.1, 10), steelMat);
    alt.rotation.z = Math.PI / 2;
    alt.position.set(engineX - 1.5, 2.0, gz);
    f2.add(alt);

    if (gi === 0) {
      const airBottle = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 2.2, 10), pipeGreen);
      airBottle.rotation.z = Math.PI / 2;
      airBottle.position.set(engineX + 3.2, 1.95, gz);
      f2.add(airBottle);
    }
  });

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 7.6, 10), propMat);
  shaft.rotation.z = Math.PI / 2;
  shaft.position.set(engineX - 5.3, 1.82, 0);
  f2.add(shaft);

  // ========== 3F: 机舱上平台与货舱隔舱 ==========
  const upperErDeck = createHullExtrusion(length * 0.24, beam * 0.78, 0.16, darkIron);
  upperErDeck.position.set(engineX, 2.95, 0);
  f3.add(upperErDeck);

  // Glass-walled Engine Control Room (ECR) with L-console + glowing cyan screens + switchboards
  const ecrWall = new THREE.Mesh(new THREE.BoxGeometry(3.9, 1.15, 4.8), makeMat(0x1e293b, 0.4, 0.5));
  ecrWall.position.set(engineX + 1.4, 3.6, 0);
  f3.add(ecrWall);

  const ecrScreen = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.55, 3.6),
    new THREE.MeshBasicMaterial({ color: 0x00e5ff })
  );
  ecrScreen.position.set(engineX - 0.5, 3.72, 0);
  f3.add(ecrScreen);

  // High-voltage main switchboard cabinets
  for (let s = -2; s <= 2; s++) {
    const cab = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.1, 0.75), makeMat(0x475569, 0.45));
    cab.position.set(engineX + 2.7, 3.6, s * 0.85);
    f3.add(cab);
  }

  // Overhead ER bridge crane beam
  const erCrane = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.35, beam * 0.65), yellowRail);
  erCrane.position.set(engineX - 2.0, 4.1, 0);
  f3.add(erCrane);

  // Transverse corrugated bulkheads along cargo holds
  const bulkheadMat = makeMat(0x475569, 0.55, 0.45);
  [-8, -1, 6, 13].forEach((bx) => {
    const bh = new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.3, beam * 0.84), bulkheadMat);
    bh.position.set(bx, 3.55, 0);
    f3.add(bh);
  });
}

function addDeckSafetyAndFittings(
  deckGroup: THREE.Group,
  length: number,
  beam: number,
  deckY: number,
  matFn: (c: number, r?: number, m?: number) => THREE.MeshStandardMaterial = makeMat,
  includeFineDetails = true
) {
  const railMat = matFn(0xf8fafc, 0.4, 0.3);
  const winchMat = matFn(0x1e293b, 0.5, 0.6);
  const yellowMat = matFn(0xeab308, 0.45);

  // Port & Starboard deck stanchion guardrails
  const topRailGeo = new THREE.BoxGeometry(length * 0.74, 0.08, 0.08);
  const postGeo = new THREE.BoxGeometry(0.08, 0.6, 0.08);
  const postStep = includeFineDetails ? 3.5 : 7.0;
  [-beam * 0.46, beam * 0.46].forEach((rz) => {
    const topRail = new THREE.Mesh(topRailGeo, railMat);
    topRail.position.set(0, deckY + 0.6, rz);
    deckGroup.add(topRail);

    for (let sx = -length * 0.35; sx <= length * 0.35; sx += postStep) {
      const post = new THREE.Mesh(postGeo, railMat);
      post.position.set(sx, deckY + 0.3, rz);
      deckGroup.add(post);
    }
  });

  // Bow windlass & stern mooring winches + twin bollards
  const winchGeo = new THREE.BoxGeometry(1.5, 0.7, 1.15);
  const bollardGeo = new THREE.CylinderGeometry(0.16, 0.18, 0.5, 6);
  [length * 0.38, -length * 0.42].forEach((wx) => {
    [-1.4, 1.4].forEach((wz) => {
      const winch = new THREE.Mesh(winchGeo, winchMat);
      winch.position.set(wx, deckY + 0.45, wz);
      deckGroup.add(winch);

      if (includeFineDetails) {
        const bollard = new THREE.Mesh(bollardGeo, yellowMat);
        bollard.position.set(wx + (wx > 0 ? 1.4 : -1.2), deckY + 0.35, wz * 1.6);
        deckGroup.add(bollard);
      }
    });
  });

  // Bow anchors + visible anchor chain links (chains only in close-up inspection mode)
  const anchorGeo = new THREE.BoxGeometry(0.95, 1.15, 0.25);
  [-beam * 0.32, beam * 0.32].forEach((az, ai) => {
    const anchor = new THREE.Mesh(anchorGeo, winchMat);
    anchor.position.set(length * 0.43, deckY - 0.8, az);
    deckGroup.add(anchor);

    if (includeFineDetails) {
      const chainMat = matFn(0x475569, 0.5, 0.78);
      const wz = ai === 0 ? -1.4 : 1.4;
      const hawsepipe = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.45, 6), winchMat);
      hawsepipe.position.set(length * 0.425, deckY + 0.18, wz * 0.92);
      deckGroup.add(hawsepipe);

      for (let li = 0; li < 6; li++) {
        const link = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.04, 5, 8), chainMat);
        link.position.set(length * 0.39 + li * 0.26, deckY + 0.24, wz * (0.98 - li * 0.01));
        link.rotation.y = li % 2 === 0 ? 0 : Math.PI / 2;
        deckGroup.add(link);
      }
    }
  });
}

/**
 * Populate interior floor layout inside 5F~9F superstructure tiers so slicing any
 * accommodation/bridge floor reveals real marine rooms, consoles, cabins & furniture.
 */
function populateSuperstructureFloorDetails(
  fg: THREE.Group,
  floor: number,
  aftX: number,
  w: number,
  tY: number,
  d: number,
  includeInterior = true,
  matFn: (c: number, r?: number, m?: number) => THREE.MeshStandardMaterial = makeMat
) {
  if (!includeInterior) {
    if (floor === 5) {
      const boatMat = matFn(0xea580c, 0.4);
      const boatGeo = new THREE.BoxGeometry(2.5, 0.85, 0.95);
      [-d * 0.56, d * 0.56].forEach((lz) => {
        const boat = new THREE.Mesh(boatGeo, boatMat);
        boat.position.set(aftX - 0.8, tY + 0.1, lz);
        fg.add(boat);
      });
    } else if (floor === 8) {
      const win = new THREE.Mesh(
        new THREE.BoxGeometry(w + 0.12, 0.52, d + 0.12),
        getSharedVesselMat(0x0284c7, 0.2, 0.6)
      );
      win.position.set(aftX + 0.75, tY + 0.16, 0);
      fg.add(win);
    }
    return;
  }

  const floorDeck = new THREE.Mesh(
    new THREE.BoxGeometry(w * 0.94, 0.14, d * 0.94),
    matFn(0x475569, 0.65)
  );
  floorDeck.position.set(aftX + (floor - 5) * 0.25, tY - 0.62, 0);
  fg.add(floorDeck);

  const cx = aftX + (floor - 5) * 0.25;
  const partMat = matFn(0xcbd5e1, 0.5);
  const woodMat = matFn(0xa16207, 0.6);
  const screenMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });

  if (floor === 5) {
    // 5F: Crew Mess Hall tables + Galley counters + Lifeboats on davits
    for (let m = -1; m <= 1; m++) {
      const table = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.45, 0.9), woodMat);
      table.position.set(cx + 0.8, tY - 0.32, m * 1.6);
      fg.add(table);
    }
    const galleyCounter = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.55, d * 0.6), matFn(0xe2e8f0, 0.3, 0.6));
    galleyCounter.position.set(cx - 1.6, tY - 0.28, 0);
    fg.add(galleyCounter);

    [-d * 0.56, d * 0.56].forEach((lz) => {
      const boat = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.85, 0.95), matFn(0xea580c, 0.4));
      boat.position.set(aftX - 0.8, tY + 0.1, lz);
      fg.add(boat);
    });
  } else if (floor === 6) {
    // 6F: Port & Starboard Crew Cabins + central corridor partitions + officer lounge table
    [-d * 0.25, d * 0.25].forEach((cz) => {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(w * 0.82, 0.8, 0.14), partMat);
      wall.position.set(cx, tY - 0.18, cz);
      fg.add(wall);
      for (let b = -1; b <= 1; b++) {
        const bunk = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.38, 0.8), matFn(0x2563eb, 0.5));
        bunk.position.set(cx + b * 1.7, tY - 0.35, cz * 1.45);
        fg.add(bunk);
      }
    });
  } else if (floor === 7) {
    // 7F: Cargo Control Room (CCR) consoles + Captain Suite + Meeting Table
    const ccrConsole = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.65, d * 0.55), screenMat);
    ccrConsole.position.set(cx + 1.1, tY - 0.22, 0);
    fg.add(ccrConsole);

    const confTable = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.45, 1.3), woodMat);
    confTable.position.set(cx - 1.1, tY - 0.32, 0);
    fg.add(confTable);
  } else if (floor === 8) {
    // 8F: Navigation Bridge Deck — translucent wrap-around windows, U-shaped ECDIS console, helm wheel, bridge wing stands
    const win = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.12, 0.52, d + 0.12),
      new THREE.MeshBasicMaterial({ color: 0x0ea5e9, transparent: true, opacity: 0.42, depthWrite: false })
    );
    win.position.set(aftX + 0.75, tY + 0.16, 0);
    win.userData.isBridgeGlass = true;
    fg.add(win);

    const navConsole = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.72, d * 0.58), screenMat);
    navConsole.position.set(aftX + 1.45, tY - 0.08, 0);
    fg.add(navConsole);

    const helmStand = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 0.85, 10), matFn(0x1e293b));
    helmStand.position.set(aftX + 0.75, tY - 0.1, 0);
    fg.add(helmStand);

    const chartTable = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.5, 1.4), woodMat);
    chartTable.position.set(aftX - 0.4, tY - 0.26, -1.2);
    fg.add(chartTable);

    // Bridge wing pelorus compass repeaters
    [-d * 0.45, d * 0.45].forEach((wz) => {
      const pelorus = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.85, 8), matFn(0xf8fafc));
      pelorus.position.set(aftX + 0.8, tY + 0.1, wz);
      fg.add(pelorus);
    });
  }
}

export function buildDetailedShipModel(
  kind: ShipHullKind,
  scale = 1,
  options: BuildShipModelOptions = {}
): LayeredShipHandle {
  const { includeInterior = true, shadows = true, lowDetail = false } = options;
  const matFn = includeInterior ? makeMat : getSharedVesselMat;
  const root = new THREE.Group();
  root.scale.setScalar(scale);

  const floorGroups: LayeredShipHandle['floorGroups'] = [];
  const radarSpinners: THREE.Object3D[] = [];

  const addFloor = (floor: number, levelKey: Exclude<ShipModelLevelId, 'all'>) => {
    const group = new THREE.Group();
    group.name = `floor_${floor}`;
    root.add(group);
    floorGroups.push({ floor, levelKey, group, baseY: 0 });
    return group;
  };

  if (kind === 'psv75' || kind === 'wind') {
    const length = 35;
    const beam = 8.6;

    const f1 = addFloor(1, 'bottom');
    f1.add(createHullExtrusion(length * 0.94, beam * 0.88, 1.3, matFn(0x881337, 0.55), shadows, lowDetail));
    const f2 = addFloor(2, 'engine');
    const hullLow = createHullExtrusion(length * 0.97, beam * 0.94, 1.35, matFn(0x1f6b43, 0.45), shadows, lowDetail);
    hullLow.position.y = 1.3;
    f2.add(hullLow);

    const f3 = addFloor(3, 'middle');
    const hullMid = createHullExtrusion(length, beam, 1.35, matFn(0x237a4b, 0.45), shadows, lowDetail);
    hullMid.position.y = 2.65;
    f3.add(hullMid);

    if (includeInterior) {
      populateInternalEngineAndBottom(f1, f2, f3, length, beam, 4.5);
    }

    const f4 = addFloor(4, 'deck');
    const mainDeck = createHullExtrusion(length * 0.99, beam * 0.98, 0.4, matFn(0x525b66, 0.72, 0.2), shadows, lowDetail);
    mainDeck.position.y = 4.0;
    f4.add(mainDeck);

    const timberDeck = new THREE.Mesh(
      new THREE.BoxGeometry(19.5, 0.12, beam * 0.84),
      matFn(0x8c6d46, 0.8, 0.05)
    );
    timberDeck.position.set(-5.8, 4.25, 0);
    f4.add(timberDeck);

    [-beam * 0.45, beam * 0.45].forEach((rz) => {
      const bulwark = new THREE.Mesh(new THREE.BoxGeometry(21, 1.15, 0.34), matFn(0x1f6b43, 0.45));
      bulwark.position.set(-6.0, 4.85, rz);
      bulwark.castShadow = shadows;
      f4.add(bulwark);
    });
    addDeckSafetyAndFittings(f4, length, beam, 4.2, matFn, includeInterior);

    if (kind === 'wind') {
      const legMat = matFn(0xe07e26, 0.4, 0.55);
      const darkMat = matFn(0x1e293b, 0.5, 0.6);
      [
        [-11, -3.5],
        [-11, 3.5],
        [3.5, -3.5],
        [3.5, 3.5],
      ].forEach(([lx, lz]) => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(1.5, 15.5, 1.5), legMat);
        leg.position.set(lx, 11.2, lz);
        leg.castShadow = shadows;
        f4.add(leg);
        const jackhouse = new THREE.Mesh(new THREE.BoxGeometry(2.5, 2.2, 2.5), darkMat);
        jackhouse.position.set(lx, 5.2, lz);
        f4.add(jackhouse);
      });

      const cranePedestal = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.7, 3.6, 10), matFn(0x0284c7, 0.4));
      cranePedestal.position.set(-3.5, 5.8, -2.1);
      f4.add(cranePedestal);
      const craneBoom = new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.85, 0.85), legMat);
      craneBoom.position.set(1.5, 9.6, -2.1);
      craneBoom.rotation.z = 0.42;
      f4.add(craneBoom);

      const helideck = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.4, 0.28, 12), matFn(0x334155, 0.6));
      helideck.position.set(15.2, 9.6, 0);
      f4.add(helideck);
    }

    const whiteMat = matFn(0xf8fafc, 0.34, 0.15);
    const f5 = addFloor(5, 'bridge');
    const house1 = new THREE.Mesh(new THREE.BoxGeometry(8.5, 2.0, beam * 0.84), includeInterior ? whiteMat.clone() : whiteMat);
    house1.position.set(9.2, 5.4, 0);
    house1.castShadow = shadows;
    house1.userData.isShellEnclosure = true;
    f5.add(house1);
    populateSuperstructureFloorDetails(f5, 5, 9.2, 8.5, 5.4, beam * 0.84, includeInterior, matFn);

    const f6 = addFloor(6, 'bridge');
    const house2 = new THREE.Mesh(new THREE.BoxGeometry(6.5, 1.75, beam * 0.82), includeInterior ? whiteMat.clone() : whiteMat);
    house2.position.set(9.6, 7.25, 0);
    house2.castShadow = shadows;
    house2.userData.isShellEnclosure = true;
    f6.add(house2);
    populateSuperstructureFloorDetails(f6, 8, 9.0, 6.5, 7.25, beam * 0.82, includeInterior, matFn);

    const f7 = addFloor(7, 'bridge');
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.25, 3.2, 6), matFn(0xcbd5e1));
    mast.position.set(9.8, 9.7, 0);
    f7.add(mast);

    const radarBar = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.18, 2.1), whiteMat);
    radarBar.position.set(9.8, 11.2, 0);
    f7.add(radarBar);
    radarSpinners.push(radarBar);

    [-1.9, 1.9].forEach((fz) => {
      const funnel = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.55, 2.4, 8), matFn(0x1f6b43));
      funnel.position.set(5.6, 7.4, fz);
      f7.add(funnel);
    });

    return { root, floorGroups, radarSpinners };
  }

  if (kind === 'work37') {
    const length = 26;
    const beam = 6.8;
    const f1 = addFloor(1, 'deck');
    f1.add(createHullExtrusion(length * 0.96, beam * 0.9, 1.0, matFn(0x334155, 0.55), shadows, lowDetail));
    const upper = createHullExtrusion(length, beam, 1.6, matFn(0x64748b, 0.45, 0.35), shadows, lowDetail);
    upper.position.y = 1.0;
    f1.add(upper);
    const deck = createHullExtrusion(length * 0.98, beam * 0.96, 0.32, matFn(0xcbd5e1, 0.55), shadows, lowDetail);
    deck.position.y = 2.6;
    f1.add(deck);
    addDeckSafetyAndFittings(f1, length, beam, 2.8, matFn, includeInterior);

    const fenderMat = matFn(0x111827, 0.85);
    const fenderGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.35, 8);
    [-6, -2, 2, 6].forEach((fx) => {
      [-beam * 0.51, beam * 0.51].forEach((fz) => {
        const tire = new THREE.Mesh(fenderGeo, fenderMat);
        tire.rotation.x = Math.PI / 2;
        tire.position.set(fx, 1.9, fz);
        f1.add(tire);
      });
    });

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(6.4, 2.5, beam * 0.68), matFn(0xf8fafc, 0.35));
    cabin.position.set(3.2, 4.15, 0);
    cabin.castShadow = shadows;
    f1.add(cabin);
    const win = new THREE.Mesh(
      new THREE.BoxGeometry(6.5, 0.55, beam * 0.7),
      getSharedVesselMat(0x0f172a, 0.3)
    );
    win.position.set(3.25, 4.65, 0);
    f1.add(win);

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.16, 2.4, 6), matFn(0xcbd5e1));
    mast.position.set(3.5, 6.5, 0);
    f1.add(mast);
    return { root, floorGroups, radarSpinners };
  }

  // 18500DWT Tanker / LNG / Container / PCTC / Bulk (9 detailed stackable deck layers: 1F..9F)
  const length = 45;
  const beam = 9.8;
  const hullColor =
    kind === 'container' ? 0x2c425c : kind === 'lng' ? 0x1e3a5f : kind === 'pctc' ? 0x3b4d63 : 0x6b7280;
  const deckColor =
    kind === 'tanker18500' ? 0xd1d5db : kind === 'bulk' ? 0x9ca3af : 0x64748b;

  const f1 = addFloor(1, 'bottom');
  f1.add(createHullExtrusion(length * 0.93, beam * 0.86, 1.45, matFn(0x881337, 0.55), shadows, lowDetail));
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(1.15, 10, 8), matFn(0x881337, 0.5));
  bulb.scale.set(2.1, 0.9, 0.9);
  bulb.position.set(length * 0.47, 0.7, 0);
  f1.add(bulb);

  const f2 = addFloor(2, 'engine');
  const hull2 = createHullExtrusion(length * 0.97, beam * 0.93, 1.35, matFn(hullColor, 0.45, 0.4), shadows, lowDetail);
  hull2.position.y = 1.45;
  f2.add(hull2);

  const f3 = addFloor(3, 'middle');
  const hull3 = createHullExtrusion(length, beam, 1.45, matFn(hullColor, 0.42, 0.42), shadows, lowDetail);
  hull3.position.y = 2.8;
  f3.add(hull3);

  const aftX = -length * 0.33;
  if (includeInterior) {
    populateInternalEngineAndBottom(f1, f2, f3, length, beam, aftX + 2.2);
  }

  const f4 = addFloor(4, 'deck');
  const weatherDeck = createHullExtrusion(length * 0.99, beam * 0.98, 0.4, matFn(deckColor, 0.55, 0.25), shadows, lowDetail);
  weatherDeck.position.y = 4.25;
  f4.add(weatherDeck);
  addDeckSafetyAndFittings(f4, length, beam, 4.55, matFn, includeInterior);

  if (kind === 'lng') {
    const tankMat = matFn(0xe2e8f0, 0.32, 0.35);
    const pipeMat = matFn(0x00d2ff, 0.25, 0.75);
    const tankGeo = new THREE.BoxGeometry(5.6, 2.5, beam * 0.62);
    const domeGeo = new THREE.CylinderGeometry(0.95, 1.15, 0.9, 10);
    [-9.5, -2.4, 4.7, 11.8].forEach((tx) => {
      const tank = new THREE.Mesh(tankGeo, tankMat);
      tank.position.set(tx, 5.65, 0);
      tank.castShadow = shadows;
      f4.add(tank);
      const dome = new THREE.Mesh(domeGeo, tankMat);
      dome.position.set(tx, 7.25, 0);
      f4.add(dome);
    });
    const cryoHeader = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 26, 8), pipeMat);
    cryoHeader.rotation.z = Math.PI / 2;
    cryoHeader.position.set(1.2, 7.65, 0);
    f4.add(cryoHeader);
    const compHouse = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.9, 4.2), matFn(0xf8fafc, 0.35));
    compHouse.position.set(1.2, 5.6, beam * 0.34);
    f4.add(compHouse);
  } else if (kind === 'container') {
    const palette = ['#2563eb', '#d97706', '#0d9488', '#dc2626', '#475569'];
    const cMats = palette.map((hex) =>
      markSharedResource(
        new THREE.MeshStandardMaterial({ map: createContainerTexture(hex), roughness: 0.5 })
      )
    );
    const boxGeo = new THREE.BoxGeometry(4.5, 1.35, 1.95);
    const lashingGeo = new THREE.BoxGeometry(0.35, 2.8, beam * 0.84);
    const lashingMat = matFn(0x334155, 0.5);
    [-11, -5.5, 0, 5.5, 11].forEach((bx, bi) => {
      [-2.2, 0, 2.2].forEach((bz, zi) => {
        const tiersCount = bi === 2 ? 3 : 2;
        for (let s = 0; s < tiersCount; s++) {
          const box = new THREE.Mesh(
            boxGeo,
            includeInterior ? cMats[(bi * 3 + zi + s) % cMats.length].clone() : cMats[(bi * 3 + zi + s) % cMats.length]
          );
          box.position.set(bx, 5.3 + s * 1.4, bz);
          box.castShadow = shadows && !lowDetail && s === tiersCount - 1;
          f4.add(box);
        }
      });
      if (bi < 4) {
        const lashing = new THREE.Mesh(lashingGeo, lashingMat);
        lashing.position.set(bx + 2.75, 5.9, 0);
        f4.add(lashing);
      }
    });
  } else if (kind === 'pctc') {
    const garage = new THREE.Mesh(new THREE.BoxGeometry(length * 0.84, 3.4, beam * 0.92), matFn(0xf1f5f9, 0.35));
    garage.position.set(-0.5, 6.25, 0);
    garage.castShadow = shadows;
    f4.add(garage);
    const navyBand = new THREE.Mesh(new THREE.BoxGeometry(length * 0.82, 0.65, beam * 0.935), matFn(0x1d4ed8, 0.4));
    navyBand.position.set(-0.5, 6.4, 0);
    f4.add(navyBand);
    const ramp = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.35, 2.4), matFn(0x475569, 0.5));
    ramp.position.set(-length * 0.47, 5.2, 2.4);
    ramp.rotation.z = -0.35;
    f4.add(ramp);
  } else if (kind === 'bulk') {
    const hatchGeo = new THREE.BoxGeometry(4.3, 1.15, beam * 0.68);
    const hatchMat = matFn(0x991b1b, 0.5);
    [-9.5, -3.8, 1.9, 7.6, 13.3].forEach((hx) => {
      const hatch = new THREE.Mesh(hatchGeo, hatchMat);
      hatch.position.set(hx, 5.15, 0);
      hatch.castShadow = shadows;
      f4.add(hatch);
    });
    const pedGeo = new THREE.CylinderGeometry(0.45, 0.55, 3.4, 8);
    const jibGeo = new THREE.BoxGeometry(5.6, 0.45, 0.45);
    const craneMat = matFn(0xeab308, 0.4);
    [-6.6, 4.7, 10.4].forEach((cx) => {
      const ped = new THREE.Mesh(pedGeo, craneMat);
      ped.position.set(cx, 6.2, 0);
      f4.add(ped);
      const jib = new THREE.Mesh(jibGeo, craneMat);
      jib.position.set(cx + 2.2, 8.1, 0);
      jib.rotation.z = 0.25;
      f4.add(jib);
    });
  } else {
    const pipeMat = matFn(0x94a3b8, 0.35, 0.72);
    const pipeGeo = new THREE.CylinderGeometry(0.14, 0.14, 28, 6);
    [-1.2, -0.45, 0.45, 1.2].forEach((pz) => {
      const pipe = new THREE.Mesh(pipeGeo, pipeMat);
      pipe.rotation.z = Math.PI / 2;
      pipe.position.set(2.5, 4.85, pz);
      f4.add(pipe);
    });
    const catwalk = new THREE.Mesh(new THREE.BoxGeometry(27, 0.16, 1.1), matFn(0x64748b, 0.6));
    catwalk.position.set(2.5, 5.25, 0);
    f4.add(catwalk);
    const manifold = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.2, beam * 0.74), matFn(0x0284c7, 0.4));
    manifold.position.set(2.0, 5.05, 0);
    f4.add(manifold);
    const hoseCrane = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.35, 3.8, 6), matFn(0xeab308, 0.4));
    hoseCrane.position.set(2.0, 6.4, -beam * 0.3);
    f4.add(hoseCrane);
  }

  // 5F~9F Superstructure with detailed floor plans
  const whiteMat = matFn(0xf8fafc, 0.32, 0.15);
  const tierBaseY = kind === 'pctc' ? 7.95 : 4.65;

  const tiers: { floor: number; w: number; h: number; d: number; y: number }[] = [
    { floor: 5, w: 6.9, h: 1.5, d: beam * 0.78, y: tierBaseY + 0.75 },
    { floor: 6, w: 6.1, h: 1.45, d: beam * 0.74, y: tierBaseY + 2.22 },
    { floor: 7, w: 5.3, h: 1.4, d: beam * 0.7, y: tierBaseY + 3.64 },
    { floor: 8, w: 4.6, h: 1.35, d: beam * 0.9, y: tierBaseY + 5.02 },
    { floor: 9, w: 3.5, h: 0.75, d: beam * 0.56, y: tierBaseY + 6.05 },
  ];

  tiers.forEach((t) => {
    const fg = addFloor(t.floor, 'bridge');
    const block = new THREE.Mesh(
      new THREE.BoxGeometry(t.w, t.h, t.d),
      includeInterior && t.floor <= 8 ? whiteMat.clone() : whiteMat
    );
    block.position.set(aftX + (t.floor - 5) * 0.25, t.y, 0);
    block.castShadow = shadows;
    block.receiveShadow = shadows;
    if (t.floor <= 8) {
      block.userData.isShellEnclosure = true;
    }
    fg.add(block);

    if (t.floor <= 8) {
      populateSuperstructureFloorDetails(fg, t.floor, aftX, t.w, t.y, t.d, includeInterior, matFn);
    }

    if (t.floor === 9) {
      const funnel = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.95, 2.5, 8), matFn(0xc23528, 0.45));
      funnel.position.set(aftX - 2.1, t.y + 0.95, 0);
      funnel.castShadow = shadows;
      fg.add(funnel);

      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.22, 3.0, 6), matFn(0xcbd5e1));
      mast.position.set(aftX + 1.0, t.y + 1.8, 0);
      fg.add(mast);

      const radarBar = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.18, 2.2), whiteMat);
      radarBar.position.set(aftX + 1.0, t.y + 3.2, 0);
      fg.add(radarBar);
      radarSpinners.push(radarBar);

      [-1.1, 1.1].forEach((sz) => {
        const dome = new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 6), whiteMat);
        dome.position.set(aftX + 0.4, t.y + 0.8, sz);
        fg.add(dome);
      });
    }
  });

  return { root, floorGroups, radarSpinners };
}

export function applyShipFloorAndLayerHighlight(
  handle: LayeredShipHandle,
  selectedModelLevel: ShipModelLevelId,
  selectedFloor: number | 'all'
) {
  handle.floorGroups.forEach(({ floor, levelKey, group, baseY }) => {
    const isFloorSpecific = selectedFloor !== 'all';
    const isLevelSpecific = selectedModelLevel !== 'all';

    let visibleMode: 'solid' | 'ghost' | 'hidden' = 'solid';
    let targetLift = 0;

    if (isFloorSpecific) {
      if (floor === selectedFloor) {
        visibleMode = 'solid';
        targetLift = 0.6;
      } else if (floor < selectedFloor) {
        visibleMode = 'ghost';
      } else {
        visibleMode = 'hidden';
      }
    } else if (isLevelSpecific) {
      if (levelKey === selectedModelLevel) {
        visibleMode = 'solid';
        targetLift = levelKey === 'deck' || levelKey === 'bridge' ? 1.5 : 0;
      } else {
        visibleMode = 'ghost';
        if (
          (selectedModelLevel === 'bottom' ||
            selectedModelLevel === 'engine' ||
            selectedModelLevel === 'middle') &&
          (levelKey === 'deck' || levelKey === 'bridge')
        ) {
          targetLift = 3.0;
        }
      }
    }

    group.visible = visibleMode !== 'hidden';
    group.position.y = baseY + targetLift;

    group.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      const mat = obj.material;
      if (!(mat instanceof THREE.MeshStandardMaterial || mat instanceof THREE.MeshBasicMaterial)) return;

      if (visibleMode === 'solid') {
        if ((isFloorSpecific || isLevelSpecific) && obj.userData?.isShellEnclosure) {
          mat.transparent = true;
          mat.opacity = 0.14;
          mat.depthWrite = false;
        } else if (obj.userData?.isBridgeGlass) {
          mat.transparent = true;
          mat.opacity = isFloorSpecific || isLevelSpecific ? 0.25 : 0.55;
          mat.depthWrite = false;
        } else {
          mat.transparent = false;
          mat.opacity = 1;
          mat.depthWrite = true;
        }
        if (mat instanceof THREE.MeshStandardMaterial) {
          if ((isFloorSpecific || isLevelSpecific) && !obj.userData?.isShellEnclosure) {
            mat.emissive.setHex(LEVEL_COLORS[levelKey]);
            mat.emissiveIntensity = 0.22;
          } else {
            mat.emissiveIntensity = 0;
          }
        }
      } else if (visibleMode === 'ghost') {
        mat.transparent = true;
        mat.opacity = 0.16;
        mat.depthWrite = false;
        if (mat instanceof THREE.MeshStandardMaterial) {
          mat.emissiveIntensity = 0;
        }
      }
      mat.needsUpdate = true;
    });
  });
}
