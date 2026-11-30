import * as THREE from 'three';
import { getStoredFences, fencePointsToWorld3D } from '@/src/data/fenceStorage';
import { getEquivalentProjectIds, resolveCanonicalProjectId } from '@/src/data/mockProjects';
import { markSharedResource } from './shipyardMaterials';

export interface Spatial3DAnchor {
  id: string;
  kind: 'worker' | 'worker_cluster' | 'device' | 'berth';
  worldPos: THREE.Vector3;
  title: string;
  subtitle?: string;
  status?: 'online' | 'alarm' | 'offline' | 'warning';
  count?: number;
  category?: 'main_station' | 'gas_detector' | 'alarm' | 'camera';
  accentColor: string;
  payload: unknown;
}

export interface Fence3DSpec {
  id: string;
  color: string;
  points: [number, number][]; // [x, z] world coordinates
  yBase: number;
  height: number;
}

export interface Device3DSpec {
  id: string;
  name: string;
  category: 'main_station' | 'gas_detector' | 'alarm' | 'camera';
  worldPos: [number, number, number];
  coverageRadius: number;
  color: string;
  payload: unknown;
}

export interface Worker3DSpec {
  id: string;
  name: string;
  role: string;
  status: 'online' | 'alarm' | 'offline';
  worldPos: [number, number, number];
  count?: number;
  accentColor: string;
  payload: unknown;
}

/**
 * 4 canonical electronic fences matching Dashboard's YARD_ELECTRONIC_FENCES
 * mapped onto actual 3D yard zones (Crane apron, Steel cutting, Pier 3, Dry dock 1).
 */
export const YARD_3D_FENCES: Fence3DSpec[] = [
  {
    id: 'FENCE-YARD-01',
    color: '#d946ef',
    yBase: 0.65,
    height: 6.5,
    points: [
      [-64, -52],
      [-14, -52],
      [-14, -22],
      [-64, -22],
    ],
  },
  {
    id: 'FENCE-YARD-02',
    color: '#f59e0b',
    yBase: 0.65,
    height: 5.5,
    points: [
      [-86, 10],
      [-26, 10],
      [-26, 50],
      [-86, 50],
    ],
  },
  {
    id: 'FENCE-YARD-03',
    color: '#06b6d4',
    yBase: 0.2,
    height: 5.5,
    points: [
      [-12, -78],
      [38, -78],
      [38, -56],
      [-12, -56],
    ],
  },
  {
    id: 'FENCE-YARD-04',
    color: '#10b981',
    yBase: 0.5,
    height: 7.0,
    points: [
      [34, -56],
      [108, -56],
      [108, 22],
      [34, 22],
    ],
  },
];

/**
 * Live yard 3D electronic fences synchronized with fenceStorage (active toggle + custom created fences).
 */
export function getLiveYard3DFences(): Fence3DSpec[] {
  const storedYard = getStoredFences().filter(
    (f) => f.scopeType === 'yard' || !f.projectId || f.projectId === 'yard'
  );
  if (storedYard.length === 0) return YARD_3D_FENCES;

  const canonicalById = new Map(YARD_3D_FENCES.map((f) => [f.id, f]));
  const result: Fence3DSpec[] = [];

  storedYard.forEach((f) => {
    if (f.status !== 'active') return;
    const base = canonicalById.get(f.id);
    if (base) {
      result.push({
        ...base,
        color: f.color || base.color,
      });
    } else {
      result.push({
        id: f.id,
        color: f.color || '#06b6d4',
        yBase: 0.65,
        height: 5.5,
        points: fencePointsToWorld3D(f.points, 'yard'),
      });
    }
  });

  return result;
}

/**
 * Project-mode 3D electronic fences placed directly on the inspected vessel deck,
 * synchronized with fenceStorage.
 */
export function getProject3DFences(projectId: string): Fence3DSpec[] {
  const equivIds = new Set(getEquivalentProjectIds(projectId));
  const canonId = resolveCanonicalProjectId(projectId);
  const colorMap: Record<string, [string, string]> = {
    'PRJ-2026-LNG01': ['#06b6d4', '#ef4444'],
    'PRJ-2026-BOX12': ['#f59e0b', '#00e5ff'],
    'PRJ-2026-CTN02': ['#f59e0b', '#00e5ff'],
    'PRJ-2026-TANK02': ['#ef4444', '#f59e0b'],
    'PRJ-2026-VLCC03': ['#ef4444', '#f59e0b'],
    'PRJ-2026-BULK04': ['#f59e0b', '#10b981'],
    'PRJ-2026-PCTC05': ['#f59e0b', '#06b6d4'],
    'PRJ-2026-WIND06': ['#a855f7', '#00e5ff'],
  };
  const [c1, c2] = colorMap[canonId] || colorMap[projectId] || ['#06b6d4', '#ef4444'];

  const storedProjectFences = getStoredFences().filter(
    (f) => f.scopeType === 'project' && f.status === 'active' && f.projectId && equivIds.has(f.projectId)
  );

  if (storedProjectFences.length > 0) {
    return storedProjectFences.map((f, idx) => ({
      id: f.id,
      color: f.color || (idx % 2 === 0 ? c1 : c2),
      yBase: f.modelLevel === 'bottom' ? 2.2 : f.modelLevel === 'engine' ? 2.8 : 4.5,
      height: 4.0,
      points: fencePointsToWorld3D(f.points, 'vessel'),
    }));
  }

  return [
    {
      id: `${projectId}-FENCE-1`,
      color: c1,
      yBase: 4.5,
      height: 4.0,
      points: [
        [-14, -4.5],
        [-2, -4.5],
        [-2, 4.5],
        [-14, 4.5],
      ],
    },
    {
      id: `${projectId}-FENCE-2`,
      color: c2,
      yBase: 4.5,
      height: 4.0,
      points: [
        [2, -4.5],
        [15, -4.5],
        [15, 4.5],
        [2, 4.5],
      ],
    },
  ];
}

/**
 * Build glowing 3D translucent perimeter curtain + neon boundary line + corner bollards.
 */
export function build3DFencesGroup(
  fences: Fence3DSpec[]
): { group: THREE.Group; pulseMaterials: THREE.MeshBasicMaterial[] } {
  const group = new THREE.Group();
  const pulseMaterials: THREE.MeshBasicMaterial[] = [];

  fences.forEach((f) => {
    const col = new THREE.Color(f.color);
    const pts = f.points;
    const curtainMat = new THREE.MeshBasicMaterial({
      color: col,
      transparent: true,
      opacity: 0.2,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    pulseMaterials.push(curtainMat);

    const linePts: THREE.Vector3[] = [];
    for (let i = 0; i < pts.length; i++) {
      const [x1, z1] = pts[i];
      const [x2, z2] = pts[(i + 1) % pts.length];
      linePts.push(new THREE.Vector3(x1, f.yBase + 0.15, z1));

      const segLen = Math.hypot(x2 - x1, z2 - z1);
      const midX = (x1 + x2) / 2;
      const midZ = (z1 + z2) / 2;
      const angle = Math.atan2(z2 - z1, x2 - x1);

      const wall = new THREE.Mesh(new THREE.PlaneGeometry(segLen, f.height), curtainMat);
      wall.position.set(midX, f.yBase + f.height / 2, midZ);
      wall.rotation.y = -angle;
      wall.userData = { fenceId: f.id };
      group.add(wall);

      // Corner glowing neon post
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.22, f.height + 0.4, 8),
        new THREE.MeshBasicMaterial({ color: col })
      );
      post.position.set(x1, f.yBase + f.height / 2, z1);
      post.userData = { fenceId: f.id };
      group.add(post);
    }

    linePts.push(linePts[0].clone());
    const borderGeo = new THREE.BufferGeometry().setFromPoints(linePts);
    const borderLine = new THREE.Line(
      borderGeo,
      new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: 0.95 })
    );
    group.add(borderLine);
  });

  return { group, pulseMaterials };
}

// Shared overlay geometries & common materials so rebuilding overlays costs almost zero allocations
const sharedWorkerBodyGeo = markSharedResource(new THREE.CylinderGeometry(0.32, 0.38, 1.15, 8));
const sharedWorkerHelmetGeo = markSharedResource(new THREE.SphereGeometry(0.32, 8, 6));
const sharedWorkerRingGeo = markSharedResource(new THREE.RingGeometry(0.65, 0.95, 16).rotateX(-Math.PI / 2));

const sharedWorkerVestMats = new Map<string, THREE.MeshStandardMaterial>();
const sharedWorkerHelmetMats = new Map<string, THREE.MeshStandardMaterial>();
const sharedWorkerRingMats = new Map<string, THREE.MeshBasicMaterial>();

function getWorkerMats(status: Worker3DSpec['status']) {
  if (!sharedWorkerVestMats.has(status)) {
    const vestColor = status === 'alarm' ? 0xef4444 : status === 'offline' ? 0xf59e0b : 0x10b981;
    const helmetColor = status === 'alarm' ? 0xff1744 : 0xea580c;
    const ringColor = status === 'alarm' ? 0xff1744 : 0x00e5ff;
    sharedWorkerVestMats.set(status, markSharedResource(new THREE.MeshStandardMaterial({ color: vestColor, roughness: 0.5 })));
    sharedWorkerHelmetMats.set(status, markSharedResource(new THREE.MeshStandardMaterial({ color: helmetColor, roughness: 0.35 })));
    sharedWorkerRingMats.set(
      status,
      markSharedResource(
        new THREE.MeshBasicMaterial({
          color: ringColor,
          transparent: true,
          opacity: 0.7,
          side: THREE.DoubleSide,
        })
      )
    );
  }
  return {
    vestMat: sharedWorkerVestMats.get(status)!,
    helmetMat: sharedWorkerHelmetMats.get(status)!,
    ringMat: sharedWorkerRingMats.get(status)!,
  };
}

const sharedDevicePoleMat = markSharedResource(
  new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.6, roughness: 0.35 })
);
const sharedCamHeadGeo = markSharedResource(new THREE.BoxGeometry(0.7, 0.5, 1.1));
const sharedCamHeadMat = markSharedResource(new THREE.MeshStandardMaterial({ color: 0xf8fafc, metalness: 0.4 }));
const sharedFovConeGeo = markSharedResource(new THREE.ConeGeometry(3.2, 6.5, 10, 1, true));
const sharedFovConeMat = markSharedResource(
  new THREE.MeshBasicMaterial({
    color: 0xa855f7,
    transparent: true,
    opacity: 0.16,
    side: THREE.DoubleSide,
    depthWrite: false,
  })
);
const sharedGasBoxGeo = markSharedResource(new THREE.BoxGeometry(0.95, 1.1, 0.7));
const sharedGasBoxMat = markSharedResource(
  new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x059669, emissiveIntensity: 0.45 })
);
const sharedStrobeGeo = markSharedResource(new THREE.SphereGeometry(0.6, 10, 8));
const sharedStrobeMat = markSharedResource(new THREE.MeshBasicMaterial({ color: 0xf97316 }));
const sharedStationDishGeo = markSharedResource(new THREE.CylinderGeometry(0.8, 0.35, 1.1, 8));

/**
 * Build 3D IoT hardware beacons (Base Stations, Gas Detectors, Alarm Strobes, AI Cameras)
 * with animated pulsing coverage rings.
 */
export function build3DDevicesGroup(devices: Device3DSpec[]): {
  group: THREE.Group;
  pulseRings: THREE.Mesh[];
} {
  const group = new THREE.Group();
  const pulseRings: THREE.Mesh[] = [];

  devices.forEach((dev) => {
    const [x, y, z] = dev.worldPos;
    const col = new THREE.Color(dev.color);
    const devGroup = new THREE.Group();
    devGroup.position.set(x, y, z);
    devGroup.userData = { deviceId: dev.id, devicePayload: dev.payload };

    const poleHeight = dev.category === 'main_station' ? 7.5 : dev.category === 'camera' ? 5.2 : 3.2;
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.24, poleHeight, 6),
      sharedDevicePoleMat
    );
    pole.position.y = poleHeight / 2;
    devGroup.add(pole);

    // Hardware head by category
    if (dev.category === 'main_station') {
      const dish = new THREE.Mesh(
        sharedStationDishGeo,
        new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.6 })
      );
      dish.position.y = poleHeight + 0.5;
      devGroup.add(dish);
    } else if (dev.category === 'gas_detector') {
      const box = new THREE.Mesh(sharedGasBoxGeo, sharedGasBoxMat);
      box.position.y = poleHeight + 0.4;
      devGroup.add(box);
    } else if (dev.category === 'alarm') {
      const strobe = new THREE.Mesh(sharedStrobeGeo, sharedStrobeMat);
      strobe.position.y = poleHeight + 0.45;
      devGroup.add(strobe);
    } else {
      const camHead = new THREE.Mesh(sharedCamHeadGeo, sharedCamHeadMat);
      camHead.position.y = poleHeight + 0.25;
      devGroup.add(camHead);

      const fovCone = new THREE.Mesh(sharedFovConeGeo, sharedFovConeMat);
      fovCone.rotation.x = Math.PI * 0.65;
      fovCone.position.set(0, poleHeight - 1.5, 2.8);
      devGroup.add(fovCone);
    }

    // Coverage ring on ground/deck
    const radius = Math.max(4, Math.min(18, dev.coverageRadius * 0.12));
    const ringGeo = new THREE.RingGeometry(radius * 0.86, radius, 22);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: col,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.y = 0.25;
    ring.userData = { baseOpacity: 0.55 };
    devGroup.add(ring);
    pulseRings.push(ring);

    group.add(devGroup);
  });

  return { group, pulseRings };
}

/**
 * Build 3D worker figures (safety helmet + high-vis torso) standing at yard & ship coordinates.
 */
export function build3DWorkersGroup(workers: Worker3DSpec[], shadows = false): THREE.Group {
  const group = new THREE.Group();

  workers.forEach((w) => {
    const [x, y, z] = w.worldPos;
    const wg = new THREE.Group();
    wg.position.set(x, y, z);
    wg.userData = { workerId: w.id, workerPayload: w.payload };

    const { vestMat, helmetMat, ringMat } = getWorkerMats(w.status);

    const body = new THREE.Mesh(sharedWorkerBodyGeo, vestMat);
    body.position.y = 0.65;
    body.castShadow = shadows;
    wg.add(body);

    const helmet = new THREE.Mesh(sharedWorkerHelmetGeo, helmetMat);
    helmet.position.y = 1.45;
    helmet.castShadow = shadows;
    wg.add(helmet);

    const ring = new THREE.Mesh(sharedWorkerRingGeo, ringMat);
    ring.position.y = 0.12;
    wg.add(ring);

    group.add(wg);
  });

  return group;
}
