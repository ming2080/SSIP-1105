import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  DeviceCategoryType,
  ShipModelLevel,
  SpatialDevice,
  YardWorkerPoint,
} from './Dashboard';
import {
  AnimatedCraneRef,
  AnimatedVehicleRef,
  BerthVesselMeta,
  buildDaytimeSkyAndWater,
  buildFullShipyardYard,
  buildProjectInspectionDock,
} from './shipyard3d/shipyardEnvironment';
import { disposeObjectTree } from './shipyard3d/shipyardMaterials';
import {
  getQualityConfig,
  Shipyard3DQuality,
  useShipyard3DQuality,
} from './shipyard3d/shipyardQuality';
import {
  applyShipFloorAndLayerHighlight,
  LayeredShipHandle,
  resolveShipKindFromProject,
} from './shipyard3d/shipyardVessels';
import {
  build3DDevicesGroup,
  build3DFencesGroup,
  build3DWorkersGroup,
  Device3DSpec,
  getLiveYard3DFences,
  getProject3DFences,
  Worker3DSpec,
} from './shipyard3d/shipyardOverlays3d';
import {
  AlertTriangle,
  Camera,
  Compass,
  MapPin,
  Radio,
  Ship,
  User,
  Users,
  Volume2,
  Wind,
} from 'lucide-react';

export type YardCameraPreset = 'overview' | 'slipway' | 'pier' | 'top' | 'side' | 'stern';

export interface ProjectMarkerInput {
  id: string;
  role: string;
  name: string;
  type: 'online' | 'offline' | 'alarm';
  top: string;
  left: string;
}

interface ProjectedPin {
  key: string;
  kind: 'worker_group' | 'device' | 'pick_marker';
  worldPos: THREE.Vector3;
  // Worker group payload
  workers?: (YardWorkerPoint | ProjectMarkerInput)[];
  area?: string;
  status?: 'online' | 'alarm' | 'offline';
  // Device payload
  device?: SpatialDevice;
  accentColor?: string;
  // Pick marker payload
  pickCoords?: { x: number; y: number; z: number };
  pickLabel?: string;
}

interface Shipyard3DSceneProps {
  viewScope: 'yard' | 'project';
  projectId?: string;
  selectedModelLevel: ShipModelLevel;
  selectedFloor?: number | 'all';
  isPanelsVisible?: boolean;
  cameraPreset?: YardCameraPreset;
  presetVersion?: number;
  autoRotate?: boolean;
  simulateTide?: boolean;
  showLabels?: boolean;
  showPersonnelLayer?: boolean;
  showDeviceLayer?: boolean;
  showFenceLayer?: boolean;
  showShipDistributionLayer?: boolean;
  selectedDeviceCategory?: DeviceCategoryType;
  selectedDeviceCategories?: Exclude<DeviceCategoryType, 'all'>[];
  activePopupKey?: string | null;
  popupAnchorRef?: React.RefObject<HTMLDivElement | null>;
  spatialDevices?: SpatialDevice[];
  yardWorkers?: YardWorkerPoint[];
  projectMarkers?: ProjectMarkerInput[];
  pickMode?: boolean;
  pickedPoint3d?: { x: number; y: number; z: number } | null;
  pickedLabel?: string;
  onPickPosition3d?: (pos: { x: number; y: number; z: number }) => void;
  onBackgroundClick?: (e?: React.MouseEvent) => void;
  onSelectProject?: (projectId: string) => void;
  onSelectFenceId?: (fenceId: string) => void;
  onSelectDevice?: (device: SpatialDevice) => void;
  onSelectYardWorkerGroup?: (workers: YardWorkerPoint[]) => void;
  onSelectProjectWorker?: (marker: ProjectMarkerInput) => void;
  qualityMode?: Shipyard3DQuality;
  className?: string;
}

interface CameraTarget {
  position: [number, number, number];
  target: [number, number, number];
}

function getCameraTarget(
  viewScope: 'yard' | 'project',
  preset: YardCameraPreset,
  isPanelsVisible = true
): CameraTarget {
  if (viewScope === 'project') {
    switch (preset) {
      case 'side':
        return { position: [0, 12, 46], target: [0, 3.5, 0] };
      case 'top':
        return { position: [0.5, 56, 4], target: [0, 2, 0] };
      case 'stern':
        return { position: [-36, 15, 24], target: [-6, 3.5, 0] };
      case 'overview':
      default:
        return { position: [34, 24, 38], target: [0, 3.5, 0] };
    }
  }

  switch (preset) {
    case 'slipway':
      return { position: [4, 52, 92], target: [44, 8, -16] };
    case 'pier':
      return { position: [-18, 54, 40], target: [8, 6, -48] };
    case 'top':
      return { position: [0, 220, 24], target: [0, 0, 24] };
    case 'overview':
    default:
      if (!isPanelsVisible) {
        return { position: [-92, 62, 185], target: [0, 7, 16] };
      }
      return { position: [-115, 76, 215], target: [0, 8, 16] };
  }
}

function parsePct(v: string): number {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : 50;
}

/**
 * Map a semantic location or screen percentage from Dashboard data onto 3D yard coordinates.
 */
function mapYardCoordTo3D(leftStr: string, topStr: string, hint: string): [number, number, number] {
  const lx = parsePct(leftStr);
  const ty = parsePct(topStr);

  if (hint.includes('1#船台') || hint.includes('2万吨船台')) {
    return [84 + (lx - 15) * 0.4, 3.8, -22 + (ty - 12) * 0.6];
  }
  if (hint.includes('3号码头') || hint.includes('S105')) {
    return [14 + (lx - 75) * 0.5, 4.2, -66 + (ty - 36) * 0.5];
  }
  if (hint.includes('龙门吊')) {
    return [-38 + (lx - 26) * 0.8, 1.0, -34 + (ty - 24) * 0.7];
  }
  if (hint.includes('钢材') || hint.includes('预处理') || hint.includes('下料')) {
    return [-56 + (lx - 35) * 0.9, 1.0, 28 + (ty - 64) * 0.8];
  }
  // General fallback across shipyard footprint
  const x = -105 + (lx / 100) * 215;
  const z = -78 + (ty / 100) * 165;
  return [x, 1.0, z];
}

/**
 * Map a project-level (left%, top%) onto the inspected 3D vessel deck.
 */
function mapProjectCoordTo3D(leftStr: string, topStr: string, floor: number | 'all'): [number, number, number] {
  const lx = parsePct(leftStr);
  const ty = parsePct(topStr);
  const x = ((lx - 50) / 35) * 18;
  const z = ((ty - 36) / 20) * 4.2;
  const y = typeof floor === 'number' ? Math.min(9.5, 1.4 + floor * 1.05) : 4.8;
  return [x, y, z];
}

export function Shipyard3DScene({
  viewScope,
  projectId = 'PRJ-2026-LNG01',
  selectedModelLevel = 'all',
  selectedFloor = 'all',
  isPanelsVisible = true,
  cameraPreset = 'overview',
  presetVersion = 0,
  autoRotate = false,
  simulateTide = false,
  showLabels = true,
  showPersonnelLayer = true,
  showDeviceLayer = true,
  showFenceLayer = true,
  showShipDistributionLayer = false,
  selectedDeviceCategory = 'all',
  selectedDeviceCategories,
  activePopupKey = null,
  popupAnchorRef,
  spatialDevices = [],
  yardWorkers = [],
  projectMarkers = [],
  pickMode = false,
  pickedPoint3d = null,
  pickedLabel,
  onPickPosition3d,
  onBackgroundClick,
  onSelectProject,
  onSelectFenceId,
  onSelectDevice,
  onSelectYardWorkerGroup,
  onSelectProjectWorker,
  qualityMode: qualityModeProp,
  className = '',
}: Shipyard3DSceneProps) {
  const [storedQuality] = useShipyard3DQuality();
  const qualityMode = qualityModeProp ?? storedQuality;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const pinElsRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const pinRenderCacheRef = useRef<Map<string, string>>(new Map());
  const containerRectRef = useRef<{ left: number; top: number; width: number; height: number }>({
    left: 0,
    top: 0,
    width: typeof window !== 'undefined' ? window.innerWidth : 1280,
    height: typeof window !== 'undefined' ? window.innerHeight : 720,
  });
  const popupCardSizeRef = useRef<{ width: number; height: number }>({ width: 320, height: 330 });
  const lastPopupTransformRef = useRef<string>('');
  const [webglError, setWebglError] = useState<string | null>(null);
  const [hoveredVessel, setHoveredVessel] = useState<{
    meta: BerthVesselMeta;
    x: number;
    y: number;
  } | null>(null);

  const autoRotateRef = useRef(autoRotate);
  autoRotateRef.current = autoRotate;

  const simulateTideRef = useRef(simulateTide);
  simulateTideRef.current = simulateTide;

  const showLabelsRef = useRef(showLabels);
  showLabelsRef.current = showLabels;

  const showBerthHalosRef = useRef(showShipDistributionLayer);
  showBerthHalosRef.current = showShipDistributionLayer;

  const onBackgroundClickRef = useRef(onBackgroundClick);
  onBackgroundClickRef.current = onBackgroundClick;

  const onSelectProjectRef = useRef(onSelectProject);
  onSelectProjectRef.current = onSelectProject;

  const onSelectFenceIdRef = useRef(onSelectFenceId);
  onSelectFenceIdRef.current = onSelectFenceId;

  const pickModeRef = useRef(pickMode);
  pickModeRef.current = pickMode;

  const onPickPosition3dRef = useRef(onPickPosition3d);
  onPickPosition3dRef.current = onPickPosition3d;

  const activePopupKeyRef = useRef(activePopupKey);
  activePopupKeyRef.current = activePopupKey;

  const popupAnchorRefProp = useRef(popupAnchorRef);
  popupAnchorRefProp.current = popupAnchorRef;
  const syncPopupRef = useRef<(() => void) | null>(null);

  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const activeGroupRef = useRef<THREE.Group | null>(null);
  const overlayGroupRef = useRef<THREE.Group | null>(null);
  const pickMarkerGroupRef = useRef<THREE.Group | null>(null);
  const waterMeshRef = useRef<THREE.Mesh | null>(null);
  const shipHandleRef = useRef<LayeredShipHandle | null>(null);
  const baseProjectShipYRef = useRef<number>(-0.25);

  const cranesRef = useRef<AnimatedCraneRef[]>([]);
  const vehiclesRef = useRef<AnimatedVehicleRef[]>([]);
  const radarSpinnersRef = useRef<THREE.Object3D[]>([]);
  const labelSpritesRef = useRef<THREE.Sprite[]>([]);
  const berthHighlightRef = useRef<THREE.Group | null>(null);
  const interactiveShipsRef = useRef<{ meshGroup: THREE.Object3D; meta: BerthVesselMeta; baseY: number }[]>([]);
  const fencePulseMatsRef = useRef<THREE.MeshBasicMaterial[]>([]);
  const devicePulseRingsRef = useRef<THREE.Mesh[]>([]);
  const fenceMeshesRef = useRef<THREE.Object3D[]>([]);

  const cameraTweenRef = useRef<{
    active: boolean;
    targetPos: THREE.Vector3;
    targetLook: THREE.Vector3;
  }>({
    active: false,
    targetPos: new THREE.Vector3(),
    targetLook: new THREE.Vector3(),
  });

  // Compute 3D specs for devices & workers + projected pin list
  const { deviceSpecs3d, workerSpecs3d, projectedPins } = useMemo(() => {
    const devFiltered = showDeviceLayer
      ? spatialDevices.filter((d) =>
        selectedDeviceCategories
          ? selectedDeviceCategories.includes(d.category)
          : selectedDeviceCategory === 'all' || d.category === selectedDeviceCategory
      )
      : [];

    const devSpecs: Device3DSpec[] = devFiltered.map((d) => {
      const [x, y, z] =
        viewScope === 'yard'
          ? (d.worldPos3d ?? mapYardCoordTo3D(d.left, d.top, `${d.name} ${d.location}`))
          : mapProjectCoordTo3D(d.left, d.top, selectedFloor);
      return {
        id: d.id,
        name: d.name,
        category: d.category,
        worldPos: [x, y, z],
        coverageRadius: d.coverageRadius,
        color: d.coverageColor,
        payload: d,
      };
    });

    const wSpecs: Worker3DSpec[] = [];
    const pins: ProjectedPin[] = [];

    devFiltered.forEach((d, idx) => {
      const [x, y, z] = devSpecs[idx].worldPos;
      pins.push({
        key: `dev-${d.id}`,
        kind: 'device',
        worldPos: new THREE.Vector3(x, y + (d.category === 'main_station' ? 9.2 : 5.2), z),
        device: d,
        accentColor: d.coverageColor,
      });
    });

    if (showPersonnelLayer) {
      if (viewScope === 'yard') {
        const grouped = new Map<string, YardWorkerPoint[]>();
        yardWorkers.forEach((w) => {
          const k = `${w.top}_${w.left}`;
          if (!grouped.has(k)) grouped.set(k, []);
          grouped.get(k)!.push(w);
        });

        grouped.forEach((workers, key) => {
          const first = workers[0];
          const [x, y, z] = first.worldPos3d ?? mapYardCoordTo3D(first.left, first.top, first.area);
          const status = first.status === '告警' ? 'alarm' : first.status === '离线' ? 'offline' : 'online';
          wSpecs.push({
            id: first.id,
            name: first.name,
            role: first.role,
            status,
            worldPos: [x, y, z],
            count: workers.length,
            accentColor: workers.length > 1 ? '#2b7de9' : status === 'alarm' ? '#ef4444' : '#10b981',
            payload: workers,
          });
          pins.push({
            key: `w-${key}`,
            kind: 'worker_group',
            worldPos: new THREE.Vector3(x, y + 3.0, z),
            workers,
            area: first.area,
            status,
            accentColor: workers.length > 1 ? '#2b7de9' : status === 'alarm' ? '#ef4444' : '#10b981',
          });
        });
      } else {
        const grouped = new Map<string, ProjectMarkerInput[]>();
        projectMarkers.forEach((m) => {
          const k = `${m.top}_${m.left}`;
          if (!grouped.has(k)) grouped.set(k, []);
          grouped.get(k)!.push(m);
        });

        grouped.forEach((markers, key) => {
          const first = markers[0];
          const [x, y, z] = mapProjectCoordTo3D(first.left, first.top, selectedFloor);
          wSpecs.push({
            id: first.id,
            name: first.name,
            role: first.role,
            status: first.type,
            worldPos: [x, y, z],
            count: markers.length,
            accentColor: markers.length > 1 ? '#2b7de9' : first.type === 'alarm' ? '#ef4444' : '#10b981',
            payload: markers,
          });
          pins.push({
            key: `pm-${key}`,
            kind: 'worker_group',
            worldPos: new THREE.Vector3(x, y + 2.4, z),
            workers: markers,
            status: first.type,
            accentColor: markers.length > 1 ? '#2b7de9' : first.type === 'alarm' ? '#ef4444' : '#10b981',
          });
        });
      }
    }

    if (
      pickedPoint3d &&
      Number.isFinite(pickedPoint3d.x) &&
      Number.isFinite(pickedPoint3d.y) &&
      Number.isFinite(pickedPoint3d.z)
    ) {
      const markerHeightOffset = viewScope === 'project' ? 3.2 : 6.8;
      pins.push({
        key: 'pick-marker-3d',
        kind: 'pick_marker',
        worldPos: new THREE.Vector3(
          pickedPoint3d.x,
          pickedPoint3d.y + markerHeightOffset,
          pickedPoint3d.z
        ),
        pickCoords: pickedPoint3d,
        pickLabel: pickedLabel,
      });
    }

    return { deviceSpecs3d: devSpecs, workerSpecs3d: wSpecs, projectedPins: pins };
  }, [
    viewScope,
    selectedFloor,
    showPersonnelLayer,
    showDeviceLayer,
    selectedDeviceCategory,
    selectedDeviceCategories,
    spatialDevices,
    yardWorkers,
    projectMarkers,
    pickedPoint3d,
    pickedLabel,
  ]);

  const projectedPinsRef = useRef<ProjectedPin[]>(projectedPins);
  projectedPinsRef.current = projectedPins;

  useLayoutEffect(() => {
    const anchorEl = popupAnchorRefProp.current?.current;
    if (anchorEl && activePopupKey) {
      popupCardSizeRef.current = {
        width: anchorEl.offsetWidth || 320,
        height: anchorEl.offsetHeight || 330,
      };
    }
    lastPopupTransformRef.current = '';
    syncPopupRef.current?.();
  }, [activePopupKey, projectedPins]);

  // 1. Initialize WebGLRenderer, Daytime Lighting, Skybox & Water (re-runs on qualityMode switch)
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const quality = getQualityConfig(qualityMode);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: quality.antialias,
        powerPreference: qualityMode === 'low' ? 'default' : 'high-performance',
        alpha: false,
      });
    } catch (err) {
      setWebglError(err instanceof Error ? err.message : 'WebGL 初始化失败');
      return;
    }

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality.maxPixelRatio));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = quality.shadows;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xcde7fa);
    scene.fog = new THREE.Fog(0xcde7fa, 290, 1480);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.5, 4500);
    const initialCam = getCameraTarget(viewScope, cameraPreset, isPanelsVisible);
    camera.position.set(...initialCam.position);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...initialCam.target);
    controls.enableDamping = true;
    controls.dampingFactor = 0.065;
    controls.maxPolarAngle = Math.PI * 0.478;
    controls.minPolarAngle = 0.08;
    controls.minDistance = 15;
    controls.maxDistance = 460;
    controls.autoRotateSpeed = 0.55;
    controls.update();
    controlsRef.current = controls;

    const stopTween = () => {
      cameraTweenRef.current.active = false;
    };
    controls.addEventListener('start', stopTween);

    const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x5c6b7a, 1.15);
    scene.add(hemiLight);

    const ambientLight = new THREE.AmbientLight(0xe2e8f0, 0.35);
    scene.add(ambientLight);

    const sunLight = new THREE.DirectionalLight(0xfff8eb, 2.35);
    sunLight.position.set(-115, 150, -85);
    sunLight.castShadow = quality.shadows;
    sunLight.shadow.mapSize.width = quality.shadowMapSize;
    sunLight.shadow.mapSize.height = quality.shadowMapSize;
    sunLight.shadow.camera.near = 25;
    sunLight.shadow.camera.far = 440;
    const d = 165;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0004;
    scene.add(sunLight);

    const fillLight = new THREE.DirectionalLight(0xbfdbfe, 0.55);
    fillLight.position.set(110, 65, 95);
    scene.add(fillLight);

    const { water, waterNormals, skyMat, cloudGroup } = buildDaytimeSkyAndWater(scene, qualityMode);
    waterMeshRef.current = water;

    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    const fallbackGroundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const fallbackHitPoint = new THREE.Vector3();
    let downPos: { x: number; y: number } | null = null;
    let lastHoverCheckMs = 0;

    const isHierarchyVisible = (obj: THREE.Object3D): boolean => {
      let curr: THREE.Object3D | null = obj;
      while (curr) {
        if (!curr.visible) return false;
        if (curr === berthHighlightRef.current || curr === pickMarkerGroupRef.current) return false;
        if (curr.userData?.fenceId || curr.userData?.ignorePick) return false;
        curr = curr.parent;
      }
      return true;
    };

    const pickWorldPoint = (clientX: number, clientY: number): { x: number; y: number; z: number } | null => {
      const rect = containerRectRef.current;
      const rw = rect.width || window.innerWidth;
      const rh = rect.height || window.innerHeight;
      pointerNdc.x = ((clientX - rect.left) / rw) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rh) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);

      const targets: THREE.Object3D[] = [];
      if (activeGroupRef.current) targets.push(activeGroupRef.current);
      if (waterMeshRef.current) targets.push(waterMeshRef.current);

      if (targets.length > 0) {
        const hits = raycaster.intersectObjects(targets, true);
        const solidHit = hits.find(
          (h) => h.object instanceof THREE.Mesh && isHierarchyVisible(h.object)
        );
        if (solidHit) {
          return {
            x: Number(solidHit.point.x.toFixed(2)),
            y: Number(Math.max(0, solidHit.point.y).toFixed(2)),
            z: Number(solidHit.point.z.toFixed(2)),
          };
        }
      }

      if (raycaster.ray.intersectPlane(fallbackGroundPlane, fallbackHitPoint)) {
        return {
          x: Number(fallbackHitPoint.x.toFixed(2)),
          y: 0,
          z: Number(fallbackHitPoint.z.toFixed(2)),
        };
      }
      return null;
    };

    const getHitObject = (clientX: number, clientY: number) => {
      const rect = containerRectRef.current;
      const rw = rect.width || window.innerWidth;
      const rh = rect.height || window.innerHeight;
      pointerNdc.x = ((clientX - rect.left) / rw) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rh) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);

      if (interactiveShipsRef.current.length > 0) {
        const shipRoots = interactiveShipsRef.current.map((s) => s.meshGroup);
        const shipHits = raycaster.intersectObjects(shipRoots, true);
        if (shipHits.length > 0) {
          let curr: THREE.Object3D | null = shipHits[0].object;
          while (curr) {
            if (curr.userData?.vesselMeta) {
              return { type: 'vessel' as const, meta: curr.userData.vesselMeta as BerthVesselMeta };
            }
            curr = curr.parent;
          }
        }
      }

      if (fenceMeshesRef.current.length > 0) {
        const fenceHits = raycaster.intersectObjects(fenceMeshesRef.current, true);
        if (fenceHits.length > 0) {
          let curr: THREE.Object3D | null = fenceHits[0].object;
          while (curr) {
            if (curr.userData?.fenceId) {
              return { type: 'fence' as const, fenceId: curr.userData.fenceId as string };
            }
            curr = curr.parent;
          }
        }
      }

      return null;
    };

    const handlePointerDown = (e: PointerEvent) => {
      downPos = { x: e.clientX, y: e.clientY };
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (pickModeRef.current) {
        renderer.domElement.style.cursor = e.buttons !== 0 ? 'grabbing' : 'crosshair';
        setHoveredVessel((prev) => (prev ? null : prev));
        return;
      }
      if (e.buttons !== 0 || cameraTweenRef.current.active) {
        setHoveredVessel((prev) => (prev ? null : prev));
        return;
      }
      const now = performance.now();
      if (now - lastHoverCheckMs < (qualityMode === 'low' ? 110 : 65)) {
        return;
      }
      lastHoverCheckMs = now;

      const hit = getHitObject(e.clientX, e.clientY);
      if (hit?.type === 'vessel') {
        renderer.domElement.style.cursor = 'pointer';
        const rect = containerRectRef.current;
        setHoveredVessel({
          meta: hit.meta,
          x: e.clientX - rect.left,
          y: e.clientY - rect.top,
        });
      } else if (hit?.type === 'fence') {
        renderer.domElement.style.cursor = 'pointer';
        setHoveredVessel((prev) => (prev ? null : prev));
      } else {
        renderer.domElement.style.cursor = 'grab';
        setHoveredVessel((prev) => (prev ? null : prev));
      }
    };

    const handlePointerUp = (e: PointerEvent) => {
      if (!downPos) return;
      const dist = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
      downPos = null;
      if (dist >= 5 || e.button !== 0) return;

      if (pickModeRef.current) {
        const picked = pickWorldPoint(e.clientX, e.clientY);
        if (picked && onPickPosition3dRef.current) {
          onPickPosition3dRef.current(picked);
        }
        return;
      }

      const hit = getHitObject(e.clientX, e.clientY);
      if (hit?.type === 'vessel' && !hit.meta.isTugboat && onSelectProjectRef.current) {
        setHoveredVessel(null);
        onSelectProjectRef.current(hit.meta.projectId);
        return;
      }
      if (hit?.type === 'fence' && onSelectFenceIdRef.current) {
        onSelectFenceIdRef.current(hit.fenceId);
        return;
      }
      if (onBackgroundClickRef.current) {
        onBackgroundClickRef.current();
      }
    };

    const domEl = renderer.domElement;
    domEl.addEventListener('pointerdown', handlePointerDown);
    domEl.addEventListener('pointermove', handlePointerMove, { passive: true });
    domEl.addEventListener('pointerup', handlePointerUp);

    const refreshRect = () => {
      const r = container.getBoundingClientRect();
      containerRectRef.current = {
        left: r.left,
        top: r.top,
        width: r.width || container.clientWidth || window.innerWidth,
        height: r.height || container.clientHeight || window.innerHeight,
      };
    };

    const updateSize = () => {
      refreshRect();
      const { width: w, height: h } = containerRectRef.current;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      pinRenderCacheRef.current.clear();
      lastPopupTransformRef.current = '';
    };
    updateSize();
    const resizeObserver = new ResizeObserver(updateSize);
    resizeObserver.observe(container);
    window.addEventListener('resize', updateSize);
    window.addEventListener('scroll', refreshRect, { passive: true });

    let animId = 0;
    let isDisposed = false;
    const startMs = performance.now();
    let lastRenderMs = 0;
    const minFrameIntervalMs = quality.targetFps < 60 ? 1000 / quality.targetFps : 0;
    const tmpVec = new THREE.Vector3();

    const syncPopupPosition = () => {
      const anchorEl = popupAnchorRefProp.current?.current;
      if (!anchorEl) return;
      const activeKey = activePopupKeyRef.current;
      if (!activeKey) {
        if (lastPopupTransformRef.current !== 'hidden') {
          anchorEl.style.opacity = '0';
          anchorEl.style.pointerEvents = 'none';
          lastPopupTransformRef.current = 'hidden';
        }
        return;
      }
      const pin = projectedPinsRef.current.find((p) => p.key === activeKey);
      if (!pin) {
        if (lastPopupTransformRef.current !== 'hidden') {
          anchorEl.style.opacity = '0';
          anchorEl.style.pointerEvents = 'none';
          lastPopupTransformRef.current = 'hidden';
        }
        return;
      }
      tmpVec.copy(pin.worldPos).project(camera);
      if (tmpVec.z > 1 || tmpVec.z < -1) {
        if (lastPopupTransformRef.current !== 'hidden') {
          anchorEl.style.opacity = '0';
          anchorEl.style.pointerEvents = 'none';
          lastPopupTransformRef.current = 'hidden';
        }
        return;
      }
      const rect = containerRectRef.current;
      const sx = rect.left + (tmpVec.x * 0.5 + 0.5) * rect.width;
      const sy = rect.top + (-tmpVec.y * 0.5 + 0.5) * rect.height;
      if (sx < -60 || sx > window.innerWidth + 60 || sy < -60 || sy > window.innerHeight + 80) {
        if (lastPopupTransformRef.current !== 'hidden') {
          anchorEl.style.opacity = '0';
          anchorEl.style.pointerEvents = 'none';
          lastPopupTransformRef.current = 'hidden';
        }
        return;
      }
      const { width: cardW, height: cardH } = popupCardSizeRef.current;
      const minX = Math.max(20, cardW * 0.5 + 14);
      const clampedX = Math.max(minX, Math.min(window.innerWidth - minX, sx));
      const topSafeClearance = 148;
      const minY = Math.min(window.innerHeight - 24, cardH + topSafeClearance);
      const iconTopY = sy - 28;
      const clampedY = Math.max(minY, Math.min(window.innerHeight - 24, iconTopY - 8));
      const stateKey = `${clampedX.toFixed(1)},${clampedY.toFixed(1)}`;
      if (lastPopupTransformRef.current !== stateKey) {
        anchorEl.style.opacity = '1';
        anchorEl.style.pointerEvents = 'auto';
        anchorEl.style.transform = `translate3d(${clampedX.toFixed(1)}px, ${clampedY.toFixed(1)}px, 0) translate(-50%, -100%)`;
        lastPopupTransformRef.current = stateKey;
      }
    };
    syncPopupRef.current = syncPopupPosition;

    const animate = (nowMs: number) => {
      if (isDisposed) return;
      animId = requestAnimationFrame(animate);
      if (document.hidden) return;
      if (minFrameIntervalMs > 0 && nowMs - lastRenderMs < minFrameIntervalMs) {
        return;
      }
      lastRenderMs = nowMs;

      const t = (nowMs - startMs) * 0.001;

      skyMat.uniforms.uTime.value = t;
      if (cloudGroup.children.length > 0) {
        cloudGroup.rotation.y = t * 0.004;
      }
      if (waterNormals) {
        waterNormals.offset.x = (t * 0.015) % 1;
        waterNormals.offset.y = (t * 0.01) % 1;
      }
      const tideDelta = simulateTideRef.current ? (Math.sin(t * 0.65) * 0.5 + 0.5) * 1.1 : 0;
      water.position.y = -0.35 + tideDelta;

      if (simulateTideRef.current || qualityMode !== 'low') {
        interactiveShipsRef.current.forEach((entry) => {
          if (entry.meta.zoneNumber === 1 || entry.meta.zoneNumber === 6) return;
          entry.meshGroup.position.y = entry.baseY + tideDelta + Math.sin(t * 1.1 + entry.baseY) * 0.05;
        });
      }
      if (shipHandleRef.current) {
        shipHandleRef.current.root.position.y = baseProjectShipYRef.current + tideDelta * 0.6;
      }

      // Cranes
      cranesRef.current.forEach((c) => {
        if (c.type === 'goliath' && c.trolley) {
          c.trolley.position.z = c.basePos + Math.sin(t * c.speed + c.phase) * c.range;
        }
        if ((c.type === 'portal' || c.type === 'tower') && c.jibPivot) {
          c.jibPivot.rotation.y = c.basePos + Math.sin(t * c.speed + c.phase) * c.range;
        }
      });

      // Shipyard SPMT & transport trucks patrolling roads
      vehiclesRef.current.forEach((v) => {
        const span = v.max - v.min;
        const norm = 0.5 + 0.5 * Math.sin(t * (v.speed / Math.max(10, span)) + v.phase);
        const pos = v.min + norm * span;
        if (v.axis === 'x') v.mesh.position.x = pos;
        else v.mesh.position.z = pos;
      });

      // Ship navigation radar scanners
      radarSpinnersRef.current.forEach((r) => {
        r.rotation.y = t * 1.6;
      });

      // Electronic fence glow pulse
      fencePulseMatsRef.current.forEach((m, i) => {
        m.opacity = 0.16 + 0.07 * Math.sin(t * 2.2 + i);
      });

      // Device coverage ring pulse
      devicePulseRingsRef.current.forEach((ring, i) => {
        const pulse = 0.88 + 0.18 * Math.sin(t * 2.4 + i);
        ring.scale.setScalar(pulse);
      });

      if (cameraTweenRef.current.active) {
        camera.position.lerp(cameraTweenRef.current.targetPos, 0.085);
        controls.target.lerp(cameraTweenRef.current.targetLook, 0.085);
        if (
          camera.position.distanceTo(cameraTweenRef.current.targetPos) < 0.25 &&
          controls.target.distanceTo(cameraTweenRef.current.targetLook) < 0.25
        ) {
          cameraTweenRef.current.active = false;
        }
      }

      controls.autoRotate = autoRotateRef.current && !cameraTweenRef.current.active;
      controls.update();
      renderer.render(scene, camera);

      // Project 3D worker/device pins onto overlay DOM elements only when screen position changes
      const { width: cw, height: ch } = containerRectRef.current;
      projectedPinsRef.current.forEach((pin) => {
        const el = pinElsRef.current.get(pin.key);
        if (!el) return;
        tmpVec.copy(pin.worldPos).project(camera);
        if (tmpVec.z > 1 || tmpVec.z < -1) {
          if (pinRenderCacheRef.current.get(pin.key) !== 'hidden') {
            el.style.opacity = '0';
            el.style.pointerEvents = 'none';
            pinRenderCacheRef.current.set(pin.key, 'hidden');
          }
          return;
        }
        const sx = ((tmpVec.x * 0.5 + 0.5) * cw).toFixed(1);
        const sy = ((-tmpVec.y * 0.5 + 0.5) * ch).toFixed(1);
        const cacheVal = `${sx},${sy}`;
        if (pinRenderCacheRef.current.get(pin.key) !== cacheVal) {
          el.style.opacity = '1';
          el.style.pointerEvents = 'auto';
          el.style.transform = `translate3d(${sx}px, ${sy}px, 0) translate(-50%, -100%)`;
          pinRenderCacheRef.current.set(pin.key, cacheVal);
        }
      });
      syncPopupPosition();
    };

    animId = requestAnimationFrame(animate);

    return () => {
      isDisposed = true;
      cancelAnimationFrame(animId);
      resizeObserver.disconnect();
      window.removeEventListener('resize', updateSize);
      window.removeEventListener('scroll', refreshRect);
      controls.removeEventListener('start', stopTween);
      domEl.removeEventListener('pointerdown', handlePointerDown);
      domEl.removeEventListener('pointermove', handlePointerMove);
      domEl.removeEventListener('pointerup', handlePointerUp);
      controls.dispose();
      disposeObjectTree(scene);
      renderer.dispose();
      if (domEl.parentNode === container) {
        container.removeChild(domEl);
      }
      sceneRef.current = null;
      cameraRef.current = null;
      controlsRef.current = null;
      waterMeshRef.current = null;
      pickMarkerGroupRef.current = null;
      pinRenderCacheRef.current.clear();
      lastPopupTransformRef.current = '';
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qualityMode]);

  // 2. Rebuild Yard vs Single-Project Inspection model
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;

    if (activeGroupRef.current) {
      scene.remove(activeGroupRef.current);
      disposeObjectTree(activeGroupRef.current);
      activeGroupRef.current = null;
    }
    shipHandleRef.current = null;
    cranesRef.current = [];
    vehiclesRef.current = [];
    radarSpinnersRef.current = [];
    labelSpritesRef.current = [];
    berthHighlightRef.current = null;
    interactiveShipsRef.current = [];
    setHoveredVessel(null);

    if (viewScope === 'yard') {
      const built = buildFullShipyardYard(scene, qualityMode);
      activeGroupRef.current = built.yardGroup;
      cranesRef.current = built.cranes;
      vehiclesRef.current = built.vehicles;
      radarSpinnersRef.current = built.radarSpinners;
      interactiveShipsRef.current = built.interactiveShips;
      labelSpritesRef.current = built.labelSprites;
      berthHighlightRef.current = built.berthHighlightGroup;
      built.labelSprites.forEach((sp) => {
        sp.visible = showLabelsRef.current;
      });
      built.berthHighlightGroup.visible = showBerthHalosRef.current;
    } else {
      const kind = resolveShipKindFromProject(projectId);
      const built = buildProjectInspectionDock(scene, kind, qualityMode);
      activeGroupRef.current = built.projectGroup;
      shipHandleRef.current = built.shipHandle;
      baseProjectShipYRef.current = built.baseShipY;
      radarSpinnersRef.current = built.shipHandle.radarSpinners;
      applyShipFloorAndLayerHighlight(built.shipHandle, selectedModelLevel, selectedFloor);
    }

    const nextCam = getCameraTarget(viewScope, viewScope === 'project' ? 'overview' : cameraPreset, isPanelsVisible);
    cameraTweenRef.current.targetPos.set(...nextCam.position);
    cameraTweenRef.current.targetLook.set(...nextCam.target);
    cameraTweenRef.current.active = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewScope, projectId, qualityMode]);

  useEffect(() => {
    labelSpritesRef.current.forEach((sp) => {
      sp.visible = showLabels;
    });
  }, [showLabels]);

  useEffect(() => {
    if (berthHighlightRef.current) {
      berthHighlightRef.current.visible = showShipDistributionLayer;
    }
  }, [showShipDistributionLayer]);

  const [fenceSyncVersion, setFenceSyncVersion] = useState(0);

  useEffect(() => {
    const syncFences = () => setFenceSyncVersion((v) => v + 1);
    window.addEventListener('shipyard_fences_updated', syncFences);
    return () => window.removeEventListener('shipyard_fences_updated', syncFences);
  }, []);

  // 3. Rebuild 3D Fences, IoT Devices, and 3D Worker meshes when layer toggles or project changes
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;

    if (overlayGroupRef.current) {
      scene.remove(overlayGroupRef.current);
      disposeObjectTree(overlayGroupRef.current);
      overlayGroupRef.current = null;
    }
    fencePulseMatsRef.current = [];
    devicePulseRingsRef.current = [];
    fenceMeshesRef.current = [];
    pinRenderCacheRef.current.clear();

    const overlayGroup = new THREE.Group();

    if (showFenceLayer) {
      const specs = viewScope === 'yard' ? getLiveYard3DFences() : getProject3DFences(projectId);
      const { group, pulseMaterials } = build3DFencesGroup(specs);
      overlayGroup.add(group);
      fencePulseMatsRef.current = pulseMaterials;
      fenceMeshesRef.current = group.children;
    }

    if (showDeviceLayer && deviceSpecs3d.length > 0) {
      const { group, pulseRings } = build3DDevicesGroup(deviceSpecs3d);
      overlayGroup.add(group);
      devicePulseRingsRef.current = pulseRings;
    }

    if (showPersonnelLayer && workerSpecs3d.length > 0) {
      const wGroup = build3DWorkersGroup(workerSpecs3d, false);
      overlayGroup.add(wGroup);
    }

    scene.add(overlayGroup);
    overlayGroupRef.current = overlayGroup;
  }, [viewScope, projectId, qualityMode, showFenceLayer, showDeviceLayer, showPersonnelLayer, deviceSpecs3d, workerSpecs3d, fenceSyncVersion]);

  // 4. Floor & layer highlighting in project mode
  useEffect(() => {
    if (viewScope === 'project' && shipHandleRef.current) {
      applyShipFloorAndLayerHighlight(shipHandleRef.current, selectedModelLevel, selectedFloor);
    }
  }, [viewScope, selectedModelLevel, selectedFloor]);

  // 5. Camera flight on preset change or HUD visibility toggle
  useEffect(() => {
    const nextCam = getCameraTarget(viewScope, cameraPreset, isPanelsVisible);
    cameraTweenRef.current.targetPos.set(...nextCam.position);
    cameraTweenRef.current.targetLook.set(...nextCam.target);
    cameraTweenRef.current.active = true;
  }, [cameraPreset, presetVersion, viewScope, isPanelsVisible]);

  // 6. Live 3D coordinate pick beacon marker
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;

    if (pickMarkerGroupRef.current) {
      scene.remove(pickMarkerGroupRef.current);
      disposeObjectTree(pickMarkerGroupRef.current);
      pickMarkerGroupRef.current = null;
    }

    if (
      !pickedPoint3d ||
      !Number.isFinite(pickedPoint3d.x) ||
      !Number.isFinite(pickedPoint3d.y) ||
      !Number.isFinite(pickedPoint3d.z)
    ) {
      return;
    }

    const markerGroup = new THREE.Group();
    markerGroup.name = 'PickMarker3D';
    markerGroup.position.set(pickedPoint3d.x, pickedPoint3d.y, pickedPoint3d.z);
    const scaleFactor = viewScope === 'project' ? 0.45 : 1.0;
    markerGroup.scale.setScalar(scaleFactor);

    const outerRingGeo = new THREE.RingGeometry(1.4, 2.0, 32);
    outerRingGeo.rotateX(-Math.PI / 2);
    const outerRingMat = new THREE.MeshBasicMaterial({
      color: 0x00e5ff,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const outerRing = new THREE.Mesh(outerRingGeo, outerRingMat);
    outerRing.position.y = 0.08;
    markerGroup.add(outerRing);

    const innerDiscGeo = new THREE.CircleGeometry(0.65, 24);
    innerDiscGeo.rotateX(-Math.PI / 2);
    const innerDiscMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.7,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const innerDisc = new THREE.Mesh(innerDiscGeo, innerDiscMat);
    innerDisc.position.y = 0.1;
    markerGroup.add(innerDisc);

    const poleGeo = new THREE.CylinderGeometry(0.14, 0.14, 5.4, 12);
    const poleMat = new THREE.MeshBasicMaterial({ color: 0x00e5ff });
    const pole = new THREE.Mesh(poleGeo, poleMat);
    pole.position.y = 2.75;
    markerGroup.add(pole);

    const headGeo = new THREE.SphereGeometry(0.75, 18, 18);
    const headMat = new THREE.MeshStandardMaterial({
      color: 0x00e5ff,
      emissive: 0x00b8d4,
      emissiveIntensity: 0.75,
      roughness: 0.2,
      metalness: 0.3,
    });
    const head = new THREE.Mesh(headGeo, headMat);
    head.position.y = 5.65;
    markerGroup.add(head);

    scene.add(markerGroup);
    pickMarkerGroupRef.current = markerGroup;

    return () => {
      if (pickMarkerGroupRef.current === markerGroup) {
        scene.remove(markerGroup);
        disposeObjectTree(markerGroup);
        pickMarkerGroupRef.current = null;
      }
    };
  }, [pickedPoint3d?.x, pickedPoint3d?.y, pickedPoint3d?.z, viewScope, qualityMode]);

  if (webglError) {
    return (
      <div className={`relative w-full h-full bg-[#020b14] flex flex-col items-center justify-center text-[#8ab4f8] ${className}`}>
        <AlertTriangle className="w-8 h-8 text-amber-400 mb-2" />
        <p className="text-sm font-bold text-white">Three.js 3D 渲染初始化失败</p>
        <p className="text-xs text-[#8ab4f8]/80 mt-1">{webglError}</p>
      </div>
    );
  }

  return (
    <div className={`relative w-full h-full overflow-hidden select-none bg-[#0b1a2e] ${className}`}>
      <div ref={containerRef} className="w-full h-full" />

      {/* 3D 空间投影交互点位层 (随 3D 镜头实时同步位移，复刻参考站蓝色聚类胶囊与单人/设备点位) */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden z-10">
        {projectedPins.map((pin) => {
          if (pin.kind === 'device' && pin.device) {
            const dev = pin.device;
            return (
              <div
                key={pin.key}
                ref={(el) => {
                  if (el) pinElsRef.current.set(pin.key, el);
                  else pinElsRef.current.delete(pin.key);
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectDevice?.(dev);
                }}
                className="absolute top-0 left-0 pointer-events-auto cursor-pointer group -mt-1"
                style={{ opacity: 0 }}
                title={`${dev.name} (${dev.categoryLabel})`}
              >
                <div
                  className="w-7 h-7 rounded-full border-2 border-white flex items-center justify-center shadow-[0_2px_10px_rgba(0,0,0,0.65)] transition-transform group-hover:scale-125"
                  style={{ backgroundColor: dev.coverageColor, boxShadow: `0 0 14px ${dev.coverageColor}` }}
                >
                  {dev.category === 'main_station' && <Radio className="w-3.5 h-3.5 text-white" />}
                  {dev.category === 'gas_detector' && <Wind className="w-3.5 h-3.5 text-white" />}
                  {dev.category === 'alarm' && <Volume2 className="w-3.5 h-3.5 text-white" />}
                  {dev.category === 'camera' && <Camera className="w-3.5 h-3.5 text-white" />}
                </div>
                <div className="absolute top-full mt-1 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded bg-[#041731]/90 border border-[#00d2ff]/60 text-[9px] text-white whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity text-center pointer-events-none">
                  {dev.name}
                </div>
              </div>
            );
          }

          if (pin.kind === 'worker_group' && pin.workers && pin.workers.length > 0) {
            const count = pin.workers.length;
            const isCluster = count > 1;
            const isAlarm = pin.status === 'alarm';
            const isOffline = pin.status === 'offline';

            return (
              <div
                key={pin.key}
                ref={(el) => {
                  if (el) pinElsRef.current.set(pin.key, el);
                  else pinElsRef.current.delete(pin.key);
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  if (viewScope === 'yard') {
                    onSelectYardWorkerGroup?.(pin.workers as YardWorkerPoint[]);
                  } else {
                    onSelectProjectWorker?.(pin.workers![0] as ProjectMarkerInput);
                  }
                }}
                className="absolute top-0 left-0 pointer-events-auto cursor-pointer group flex flex-col items-center"
                style={{ opacity: 0 }}
              >
                <div
                  className={`flex items-center justify-center border-2 border-white shadow-[0_3px_10px_rgba(0,0,0,0.55)] transition-transform group-hover:scale-115 ${isCluster
                    ? 'px-2 h-6 rounded-full bg-gradient-to-b from-[#3b82f6] to-[#1d4ed8] text-white'
                    : isAlarm
                      ? 'w-6.5 h-6.5 rounded-full bg-gradient-to-b from-[#ff5252] to-[#b71c1c] text-white animate-pulse'
                      : isOffline
                        ? 'w-6.5 h-6.5 rounded-full bg-gradient-to-b from-[#ffb300] to-[#e65100] text-white'
                        : 'w-6.5 h-6.5 rounded-full bg-gradient-to-b from-[#00e676] to-[#007e33] text-white'
                    }`}
                >
                  {isCluster ? (
                    <div className="flex items-center gap-1 leading-none">
                      <Users className="w-3 h-3 text-white" />
                      <span className="font-mono text-[11px] font-black">{count}</span>
                    </div>
                  ) : (
                    <User className="w-3.5 h-3.5 text-white" />
                  )}
                </div>
                <div
                  className={`w-0 h-0 border-l-[4px] border-l-transparent border-r-[4px] border-r-transparent border-t-[5px] -mt-[1px] ${isCluster
                    ? 'border-t-[#1d4ed8]'
                    : isAlarm
                      ? 'border-t-[#b71c1c]'
                      : isOffline
                        ? 'border-t-[#e65100]'
                        : 'border-t-[#007e33]'
                    }`}
                />
                <div className="absolute top-full mt-0.5 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded bg-[#041731]/92 border border-[#00d2ff]/70 text-[10px] text-white whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
                  {isCluster
                    ? `${pin.area || '作业区'} (${count}人)`
                    : `${(pin.workers[0] as { name: string }).name} · ${(pin.workers[0] as { role: string }).role}`}
                </div>
              </div>
            );
          }

          if (pin.kind === 'pick_marker' && pin.pickCoords) {
            return (
              <div
                key={pin.key}
                ref={(el) => {
                  if (el) pinElsRef.current.set(pin.key, el);
                  else pinElsRef.current.delete(pin.key);
                }}
                className="absolute top-0 left-0 pointer-events-none flex flex-col items-center z-20"
                style={{ opacity: 0 }}
              >
                <div className="bg-[#041731]/95 text-cyan-200 border border-cyan-400/80 text-[11px] font-mono font-bold px-2.5 py-1.5 rounded-lg shadow-[0_6px_20px_rgba(0,0,0,0.75)] whitespace-nowrap flex flex-col items-center gap-0.5">
                  <div className="flex items-center gap-1.5 text-white">
                    <MapPin className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                    <span className="font-sans font-bold text-xs">{pin.pickLabel || '设备定位坐标'}</span>
                  </div>
                  <div className="text-[10px] text-cyan-300">
                    X: {pin.pickCoords.x} · Y: {pin.pickCoords.y} · Z: {pin.pickCoords.z}
                  </div>
                </div>
                <div className="w-0 h-0 border-l-[5px] border-l-transparent border-r-[5px] border-r-transparent border-t-[6px] border-t-cyan-400/80 -mt-[1px]" />
              </div>
            );
          }

          return null;
        })}
      </div>

      {/* 3D 船舶悬停快速信息卡片 */}
      {hoveredVessel && viewScope === 'yard' && (
        <div
          className="absolute z-30 pointer-events-none -translate-x-1/2 -translate-y-full pb-3 transition-transform duration-75"
          style={{ left: hoveredVessel.x, top: hoveredVessel.y }}
        >
          <div className="bg-[#041731]/95 border border-[#00d2ff] rounded-xl px-3 py-2 shadow-[0_8px_24px_rgba(0,0,0,0.85),0_0_16px_rgba(0,210,255,0.35)] backdrop-blur-md min-w-[220px]">
            <div className="flex items-center gap-1.5 text-xs font-bold text-white">
              <Ship className="w-3.5 h-3.5 text-[#00d2ff] shrink-0" />
              <span className="truncate max-w-[185px]">{hoveredVessel.meta.name}</span>
            </div>
            <div className="mt-1 flex items-center justify-between text-[10px] text-[#8ab4f8] font-mono">
              <span>{hoveredVessel.meta.dockName}</span>
              <span className="text-[#00e676] font-bold">{hoveredVessel.meta.progress}%</span>
            </div>
            <div className="mt-1 flex items-center justify-between text-[10px] text-cyan-200/90">
              <span>阶段: {hoveredVessel.meta.phase}</span>
              <span>在岗 {hoveredVessel.meta.workers}人</span>
            </div>
            {!hoveredVessel.meta.isTugboat && (
              <div className="mt-1 pt-1 border-t border-[#1f4a7c]/60 text-[10px] text-[#00e5ff] flex items-center gap-1">
                <Compass className="w-3 h-3" />
                <span>点击船舶切换至单船 3D 分层模型</span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
