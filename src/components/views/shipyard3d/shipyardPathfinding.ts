import * as THREE from 'three';

export type RouteMode = 'avoid' | 'direct';

export interface YardObstacleBox {
  id: string;
  name: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/**
 * Physical building, warehouse, outdoor block cradle, and dry-dock pit footprints
 * matching `shipyardEnvironment.ts` world coordinates (margin-padded by ~1.5m).
 */
export const YARD_OBSTACLES: YardObstacleBox[] = [
  { id: 'obs-paint', name: '涂装与特种车间', minX: -97.5, maxX: -62.5, minZ: -46.5, maxZ: -25.5 },
  { id: 'obs-inner', name: '制造部内场车间', minX: -89.5, maxX: -58.5, minZ: 40.5, maxZ: 83.5 },
  { id: 'obs-nc', name: '数控切割预处理车间', minX: -18.5, maxX: 14.5, minZ: 3.5, maxZ: 24.5 },
  { id: 'obs-assy-n', name: '总组装焊车间', minX: 16.5, maxX: 51.5, minZ: 2.5, maxZ: 25.5 },
  { id: 'obs-assy-s', name: '总组二跨车间', minX: 16.5, maxX: 51.5, minZ: 27.5, maxZ: 48.5 },
  { id: 'obs-mid-aux', name: '中区预处理辅房', minX: -15.5, maxX: 11.5, minZ: 30.5, maxZ: 49.5 },
  { id: 'obs-laser', name: '激光拼焊制造车间', minX: -57.5, maxX: -30.5, minZ: 79.5, maxZ: 96.5 },
  { id: 'obs-mat-wh', name: '船用材料中心仓库', minX: -151.5, maxX: -116.5, minZ: 69.5, maxZ: 94.5 },
  { id: 'obs-me-wh', name: '机电与舾装仓库', minX: 72.5, maxX: 99.5, minZ: 32.5, maxZ: 67.5 },
  { id: 'obs-pipe-ws', name: '舾装管系加工车间', minX: 119.5, maxX: 148.5, minZ: 0.5, maxZ: 31.5 },
  { id: 'obs-spare-wh', name: '钢材备件综合仓库', minX: 119.5, maxX: 148.5, minZ: 38.5, maxZ: 69.5 },
  { id: 'obs-office', name: '综合办公大楼', minX: -21.5, maxX: 1.5, minZ: 77, maxZ: 91 },
  { id: 'obs-canteen', name: '职工食堂与保障区', minX: 25.5, maxX: 54.5, minZ: 80.5, maxZ: 91.5 },
  { id: 'obs-out-blk', name: '户外分段建造胎架区', minX: -148, maxX: -120, minZ: -12, maxZ: 52 },
  { id: 'obs-slip6', name: '6号平船台槽位', minX: 33, maxX: 65, minZ: -56, maxZ: -12 },
  { id: 'obs-dock1', name: '1号干船坞槽池', minX: 71, maxX: 105, minZ: -56, maxZ: 24 },
];

interface WalkNode {
  id: string;
  x: number;
  z: number;
}

const YARD_WALK_NODES: WalkNode[] = [
  // South gates & external road junctions
  { id: 'gate_main', x: 22, z: 105 },
  { id: 'gate_west', x: -74, z: 105 },
  { id: 'ext_main', x: 22, z: 127 },
  { id: 'ext_west', x: -74, z: 127 },

  // South-Central Avenue (z = 68)
  { id: 'r68_w3', x: -112, z: 68 },
  { id: 'r68_w2', x: -74, z: 68 },
  { id: 'r68_w1', x: -56, z: 68 },
  { id: 'r68_c1', x: -22, z: 68 },
  { id: 'r68_c2', x: -10, z: 68 },
  { id: 'r68_c3', x: 8, z: 68 },
  { id: 'r68_e0', x: 22, z: 68 },
  { id: 'r68_e1', x: 60, z: 68 },
  { id: 'r68_e2', x: 114, z: 68 },

  // North-Central Avenue (z = -4)
  { id: 'r04_w2', x: -106, z: -4 },
  { id: 'r04_w1', x: -56, z: -4 },
  { id: 'r04_c1', x: -22, z: -4 },
  { id: 'r04_c2', x: 16, z: -4 },
  { id: 'r04_e1', x: 60, z: -4 },

  // Vertical corridors (x = -106, -56, -22, 60, 114)
  { id: 'w106_mid', x: -106, z: 28 },
  { id: 'w106_n', x: -106, z: -32 },
  { id: 'w106_q', x: -106, z: -55 },

  { id: 'w56_mid', x: -56, z: 28 },
  { id: 'w56_n', x: -56, z: -24 },
  { id: 'w56_q', x: -56, z: -55 },

  { id: 'c22_mid', x: -22, z: 32 },
  { id: 'c22_n', x: -22, z: -24 },
  { id: 'c22_q', x: -22, z: -55 },

  { id: 'e60_mid', x: 60, z: 32 },
  { id: 'e60_q', x: 67, z: -55 },
  { id: 'e60_dock_w', x: 67, z: -22 },

  { id: 'e114_mid', x: 114, z: 36 },
  { id: 'e114_n', x: 114, z: -4 },
  { id: 'e114_q', x: 112, z: -55 },
  { id: 'e114_dock_e', x: 110, z: -22 },

  // Waterfront Quay Apron & Pier Gangways (z = -55..-82)
  { id: 'q_2w', x: -80, z: -55 },
  { id: 'pier_2w', x: -80, z: -65 },
  { id: 'q_2e', x: -36, z: -55 },
  { id: 'pier_2e', x: -36, z: -65 },
  { id: 'q_3', x: -4, z: -55 },
  { id: 'pier_3', x: 12, z: -66 },
  { id: 'q_6', x: 30, z: -55 },
  { id: 'q_6s', x: 30, z: -34 },
  { id: 'q_4', x: 48, z: -58 },
  { id: 'pier_4', x: 48, z: -82 },
];

const YARD_WALK_EDGES: [string, string][] = [
  // Gates & External Road
  ['ext_main', 'gate_main'],
  ['gate_main', 'r68_e0'],
  ['ext_west', 'gate_west'],
  ['gate_west', 'r68_w2'],
  ['ext_west', 'ext_main'],

  // South Avenue (z = 68)
  ['r68_w3', 'r68_w2'],
  ['r68_w2', 'r68_w1'],
  ['r68_w1', 'r68_c1'],
  ['r68_c1', 'r68_c2'],
  ['r68_c2', 'r68_c3'],
  ['r68_c3', 'r68_e0'],
  ['r68_e0', 'r68_e1'],
  ['r68_e1', 'r68_e2'],

  // North Avenue (z = -4)
  ['r04_w2', 'r04_w1'],
  ['r04_w1', 'r04_c1'],
  ['r04_c1', 'r04_c2'],
  ['r04_c2', 'r04_e1'],

  // West Corridor (x = -106)
  ['r68_w3', 'w106_mid'],
  ['w106_mid', 'r04_w2'],
  ['r04_w2', 'w106_n'],
  ['w106_n', 'w106_q'],

  // Mid-West Fabrication Corridor (x = -56)
  ['r68_w1', 'w56_mid'],
  ['w56_mid', 'r04_w1'],
  ['r04_w1', 'w56_n'],
  ['w56_n', 'w56_q'],

  // Center Corridor (x = -22)
  ['r68_c1', 'c22_mid'],
  ['c22_mid', 'r04_c1'],
  ['r04_c1', 'c22_n'],
  ['c22_n', 'c22_q'],

  // Slipway 6 side corridor (x = 30) & Center-East (x = 60)
  ['r04_c2', 'q_6s'],
  ['q_6s', 'q_6'],
  ['r68_e1', 'e60_mid'],
  ['e60_mid', 'r04_e1'],
  ['r04_e1', 'e60_dock_w'],
  ['e60_dock_w', 'e60_q'],

  // Far-East Corridor (x = 114)
  ['r68_e2', 'e114_mid'],
  ['e114_mid', 'e114_n'],
  ['e114_n', 'e114_dock_e'],
  ['e114_dock_e', 'e114_q'],

  // Waterfront Quay Apron (z = -55) & Pier Gangways (avoiding open slip 6 & dock 1 pits)
  ['w106_q', 'q_2w'],
  ['q_2w', 'pier_2w'],
  ['q_2w', 'w56_q'],
  ['w56_q', 'q_2e'],
  ['q_2e', 'pier_2e'],
  ['q_2e', 'c22_q'],
  ['c22_q', 'q_3'],
  ['q_3', 'pier_3'],
  ['q_3', 'q_6'],
  ['q_6', 'q_4'],
  ['q_4', 'pier_4'],
  ['q_4', 'e60_q'],
];

const NODE_MAP = new Map<string, WalkNode>(YARD_WALK_NODES.map((n) => [n.id, n]));
const ADJACENCY = new Map<string, { id: string; dist: number }[]>();
YARD_WALK_NODES.forEach((n) => ADJACENCY.set(n.id, []));
YARD_WALK_EDGES.forEach(([aId, bId]) => {
  const a = NODE_MAP.get(aId);
  const b = NODE_MAP.get(bId);
  if (!a || !b) return;
  const dist = Math.hypot(a.x - b.x, a.z - b.z);
  ADJACENCY.get(aId)!.push({ id: bId, dist });
  ADJACENCY.get(bId)!.push({ id: aId, dist });
});

/**
 * Liang-Barsky 2D segment-vs-AABB intersection check; returns first hit parameter t in [0,1] or null.
 */
function segmentBoxHitT(
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  box: YardObstacleBox
): number | null {
  const dx = x2 - x1;
  const dz = z2 - z1;
  let t0 = 0;
  let t1 = 1;

  const checks: [number, number][] = [
    [-dx, x1 - box.minX],
    [dx, box.maxX - x1],
    [-dz, z1 - box.minZ],
    [dz, box.maxZ - z1],
  ];

  for (let i = 0; i < 4; i++) {
    const [p, q] = checks[i];
    if (Math.abs(p) < 1e-6) {
      if (q < 0) return null;
    } else {
      const r = q / p;
      if (p < 0) {
        if (r > t1) return null;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return null;
        if (r < t1) t1 = r;
      }
    }
  }

  return t0 <= t1 ? t0 : null;
}

export function segmentIntersectsAnyObstacle(
  x1: number,
  z1: number,
  x2: number,
  z2: number
): YardObstacleBox | null {
  for (const box of YARD_OBSTACLES) {
    if (segmentBoxHitT(x1, z1, x2, z2, box) !== null) {
      return box;
    }
  }
  return null;
}

export function detectObstacleCrossings(
  x1: number,
  y1: number,
  z1: number,
  x2: number,
  y2: number,
  z2: number
): { obstacleName: string; entryPoint: [number, number, number] }[] {
  const hits: { obstacleName: string; entryPoint: [number, number, number]; t: number }[] = [];
  for (const box of YARD_OBSTACLES) {
    const t = segmentBoxHitT(x1, z1, x2, z2, box);
    if (t !== null) {
      const midT = Math.min(1, Math.max(0, t + 0.04));
      hits.push({
        obstacleName: box.name,
        entryPoint: [
          x1 + (x2 - x1) * midT,
          Math.max(y1, y2) + 2.5,
          z1 + (z2 - z1) * midT,
        ],
        t,
      });
    }
  }
  hits.sort((a, b) => a.t - b.t);
  return hits.map(({ obstacleName, entryPoint }) => ({ obstacleName, entryPoint }));
}

function findBestEntryNode(x: number, z: number): WalkNode {
  let bestClear: WalkNode | null = null;
  let bestClearDist = Infinity;
  let bestAny = YARD_WALK_NODES[0];
  let bestAnyDist = Infinity;

  for (const node of YARD_WALK_NODES) {
    const d = Math.hypot(node.x - x, node.z - z);
    if (d < bestAnyDist) {
      bestAnyDist = d;
      bestAny = node;
    }
    if (!segmentIntersectsAnyObstacle(x, z, node.x, node.z) && d < bestClearDist) {
      bestClearDist = d;
      bestClear = node;
    }
  }
  return bestClear ?? bestAny;
}

function astarWalkableNodes(startId: string, goalId: string): WalkNode[] {
  if (startId === goalId) {
    const n = NODE_MAP.get(startId);
    return n ? [n] : [];
  }
  const goal = NODE_MAP.get(goalId)!;
  const open = new Set<string>([startId]);
  const cameFrom = new Map<string, string>();
  const gScore = new Map<string, number>([[startId, 0]]);
  const fScore = new Map<string, number>([
    [startId, Math.hypot(NODE_MAP.get(startId)!.x - goal.x, NODE_MAP.get(startId)!.z - goal.z)],
  ]);

  while (open.size > 0) {
    let currId = '';
    let lowestF = Infinity;
    for (const id of open) {
      const f = fScore.get(id) ?? Infinity;
      if (f < lowestF) {
        lowestF = f;
        currId = id;
      }
    }

    if (currId === goalId) {
      const path: WalkNode[] = [];
      let trace: string | undefined = goalId;
      while (trace) {
        const node = NODE_MAP.get(trace);
        if (node) path.unshift(node);
        trace = cameFrom.get(trace);
      }
      return path;
    }

    open.delete(currId);
    const currG = gScore.get(currId) ?? Infinity;
    for (const neighbor of ADJACENCY.get(currId) || []) {
      const tentativeG = currG + neighbor.dist;
      if (tentativeG < (gScore.get(neighbor.id) ?? Infinity)) {
        cameFrom.set(neighbor.id, currId);
        gScore.set(neighbor.id, tentativeG);
        const nb = NODE_MAP.get(neighbor.id)!;
        fScore.set(neighbor.id, tentativeG + Math.hypot(nb.x - goal.x, nb.z - goal.z));
        open.add(neighbor.id);
      }
    }
  }

  const sNode = NODE_MAP.get(startId);
  const gNode = NODE_MAP.get(goalId);
  return [sNode, gNode].filter((n): n is WalkNode => Boolean(n));
}

export interface ResolvedRouteResult {
  points: [number, number, number][];
  crossings: { obstacleName: string; entryPoint: [number, number, number] }[];
  totalDistance: number;
}

/**
 * Resolve a multi-waypoint trajectory in either:
 * - `'avoid'`: obstacle-avoiding A* route along walkable shipyard roads, corridors & quay aprons
 * - `'direct'`: straight-line waypoint-to-waypoint path with explicit obstacle-piercing detection
 */
export function resolveTrajectoryRoute3D(
  waypoints: [number, number, number][],
  routeMode: RouteMode
): ResolvedRouteResult {
  if (waypoints.length === 0) {
    return { points: [], crossings: [], totalDistance: 0 };
  }
  if (waypoints.length === 1) {
    return { points: [waypoints[0]], crossings: [], totalDistance: 0 };
  }

  const resolvedPoints: [number, number, number][] = [waypoints[0]];
  const crossings: { obstacleName: string; entryPoint: [number, number, number] }[] = [];

  for (let i = 1; i < waypoints.length; i++) {
    const [x1, y1, z1] = waypoints[i - 1];
    const [x2, y2, z2] = waypoints[i];

    if (routeMode === 'direct') {
      const segCrossings = detectObstacleCrossings(x1, y1, z1, x2, y2, z2);
      crossings.push(...segCrossings);
      resolvedPoints.push([x2, y2, z2]);
      continue;
    }

    // Check if straight segment is already completely obstacle-free and short (< 45m)
    const straightDist = Math.hypot(x2 - x1, z2 - z1);
    if (straightDist < 45 && !segmentIntersectsAnyObstacle(x1, z1, x2, z2)) {
      resolvedPoints.push([x2, y2, z2]);
      continue;
    }

    const startNode = findBestEntryNode(x1, z1);
    const goalNode = findBestEntryNode(x2, z2);
    const graphNodes = astarWalkableNodes(startNode.id, goalNode.id);

    // Combine segment endpoints + graph path and apply obstacle-safe string pulling
    const rawSeg: [number, number, number][] = [
      [x1, y1, z1],
      ...graphNodes.map((n, idx) => {
        const frac = (idx + 1) / (graphNodes.length + 1);
        return [n.x, y1 + (y2 - y1) * frac, n.z] as [number, number, number];
      }),
      [x2, y2, z2],
    ];

    // Safe corner shortcutting: only drop intermediate node if direct segment clears all obstacles
    const smoothed: [number, number, number][] = [rawSeg[0]];
    let anchor = 0;
    while (anchor < rawSeg.length - 1) {
      let furthest = anchor + 1;
      for (let j = rawSeg.length - 1; j > anchor + 1; j--) {
        if (!segmentIntersectsAnyObstacle(rawSeg[anchor][0], rawSeg[anchor][2], rawSeg[j][0], rawSeg[j][2])) {
          furthest = j;
          break;
        }
      }
      smoothed.push(rawSeg[furthest]);
      anchor = furthest;
    }

    for (let k = 1; k < smoothed.length; k++) {
      const prev = resolvedPoints[resolvedPoints.length - 1];
      const curr = smoothed[k];
      if (Math.hypot(curr[0] - prev[0], curr[2] - prev[2]) > 0.4) {
        resolvedPoints.push(curr);
      }
    }
  }

  let totalDistance = 0;
  for (let i = 1; i < resolvedPoints.length; i++) {
    const a = resolvedPoints[i - 1];
    const b = resolvedPoints[i];
    totalDistance += Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  }

  return { points: resolvedPoints, crossings, totalDistance };
}

/**
 * Sample an interpolated 3D position + yaw heading along a polyline for `progress01` in [0, 1].
 */
export function samplePolyline(
  points: [number, number, number][],
  progress01: number
): { pos: [number, number, number]; yaw: number } {
  if (points.length === 0) return { pos: [0, 1, 0], yaw: 0 };
  if (points.length === 1) return { pos: points[0], yaw: 0 };

  const clamped = Math.max(0, Math.min(1, progress01));
  const segLens: number[] = [];
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    const d = Math.hypot(
      points[i][0] - points[i - 1][0],
      points[i][1] - points[i - 1][1],
      points[i][2] - points[i - 1][2]
    );
    segLens.push(d);
    total += d;
  }
  if (total < 1e-4) return { pos: points[points.length - 1], yaw: 0 };

  const targetDist = clamped * total;
  let accum = 0;
  for (let i = 0; i < segLens.length; i++) {
    const len = segLens[i];
    if (accum + len >= targetDist || i === segLens.length - 1) {
      const localT = len > 1e-4 ? Math.max(0, Math.min(1, (targetDist - accum) / len)) : 1;
      const a = points[i];
      const b = points[i + 1];
      return {
        pos: [
          a[0] + (b[0] - a[0]) * localT,
          a[1] + (b[1] - a[1]) * localT,
          a[2] + (b[2] - a[2]) * localT,
        ],
        yaw: Math.atan2(b[0] - a[0], b[2] - a[2]),
      };
    }
    accum += len;
  }
  return { pos: points[points.length - 1], yaw: 0 };
}

/**
 * Map `MOCK_PERSONNEL_LIST` semantic locations & screen percentages onto walkable
 * coordinates in the new 3D shipyard scene (gates, workshops, warehouses, piers, slipways).
 */
export function mapPersonnelPointToYard3D(
  locationText: string,
  areaName: string,
  xPct: number,
  yPct: number
): [number, number, number] {
  const txt = `${locationText} ${areaName}`;

  if (txt.includes('主门禁') || txt.includes('大门') || txt.includes('检录口')) {
    return [22, 1.0, 104];
  }
  if (txt.includes('西门') || txt.includes('库房') || txt.includes('仓库')) {
    return [-118, 1.0, 72];
  }
  if (txt.includes('涂装')) {
    return [-78, 1.0, -22];
  }
  if (txt.includes('户外分段') || txt.includes('球鼻艏')) {
    return [-114, 1.0, 18];
  }
  if (txt.includes('二车间') || txt.includes('总装') || txt.includes('总拼')) {
    return [16, 1.0, 26];
  }
  if (txt.includes('钢结构') || txt.includes('切割') || txt.includes('备料')) {
    return [-18, 1.0, 12];
  }
  if (txt.includes('管材') || txt.includes('管廊')) {
    return [66, 1.4, -22];
  }
  if (txt.includes('消防') || txt.includes('应急通道')) {
    return [60, 1.0, -4];
  }
  if (txt.includes('1号船台') || txt.includes('1号造船台')) {
    return txt.includes('舷梯') || txt.includes('登船') ? [68, 2.2, -32] : [86, 4.4, -18];
  }
  if (txt.includes('2号船台') || txt.includes('2号造船台')) {
    return txt.includes('舷梯') || txt.includes('登船') ? [31, 1.6, -34] : [49, 4.4, -34];
  }
  if (txt.includes('1号码头')) {
    return txt.includes('入口') || txt.includes('闸口') ? [-80, 1.2, -55] : [-80, 4.6, -65];
  }
  if (txt.includes('2号码头')) {
    return txt.includes('闸口') ? [-36, 1.2, -55] : [-36, 4.6, -65];
  }
  if (txt.includes('3号码头')) {
    return [12, 4.8, -66];
  }
  if (txt.includes('龙门吊')) {
    return [-36, 1.2, -34];
  }

  // Fallback mapped onto walkable yard corridor grid
  const rawX = THREE.MathUtils.clamp(-115 + (xPct / 100) * 230, -145, 130);
  const rawZ = THREE.MathUtils.clamp(-65 + (yPct / 100) * 168, -65, 102);
  return [rawX, 1.0, rawZ];
}
