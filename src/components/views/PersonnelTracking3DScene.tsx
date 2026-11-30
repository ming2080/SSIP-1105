import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { DetailedPersonnel, TrajectoryPoint } from '@/src/data/mockPersonnel';
import {
  AnimatedCraneRef,
  AnimatedVehicleRef,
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
  ShipModelLevelId,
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
  mapPersonnelPointToYard3D,
  resolveTrajectoryRoute3D,
  RouteMode,
  samplePolyline,
} from './shipyard3d/shipyardPathfinding';
import { AlertTriangle, MapPin, Navigation, User } from 'lucide-react';

export type TrackingCameraPreset = 'overview' | 'follow' | 'top' | 'gate';

interface PersonnelTracking3DSceneProps {
  mapViewMode: 'shipyard' | 'vessel';
  projectId: string;
  selectedModelLevel?: ShipModelLevelId;
  selectedFloor?: number | 'all';
  personnelList: DetailedPersonnel[];
  selectedPersonId: string;
  onSelectPerson?: (personId: string) => void;
  focusOnlySelected?: boolean;
  showFences?: boolean;
  showBasestations?: boolean;
  showTrajectoryPath?: boolean;
  showWorkerAvatars?: boolean;
  showLabels?: boolean;
  routeMode: RouteMode;
  filteredTrajectory: TrajectoryPoint[];
  currentStepIndex: number;
  isPlayingTrajectory: boolean;
  playbackSpeed: number;
  cameraPreset?: TrackingCameraPreset;
  presetVersion?: number;
  qualityMode?: Shipyard3DQuality;
  onRouteStatsChange?: (stats: { distanceM: number; crossings: string[] }) => void;
}

interface PinProjection {
  key: string;
  person: DetailedPersonnel;
  worldPos: THREE.Vector3;
  isSelected: boolean;
}

interface CrossingMarker {
  key: string;
  obstacleName: string;
  worldPos: THREE.Vector3;
}

const YARD_TRACKING_BASESTATIONS: Device3DSpec[] = [
  { id: 'PT-BS-01', name: '定位基站 BS-01 (1号干船坞)', category: 'main_station', worldPos: [70, 2.2, -26], coverageRadius: 85, color: '#00d2ff', payload: null },
  { id: 'PT-BS-02', name: '定位基站 BS-02 (西北龙门吊)', category: 'main_station', worldPos: [-36, 1.0, -34], coverageRadius: 95, color: '#00d2ff', payload: null },
  { id: 'PT-BS-03', name: '定位基站 BS-03 (3号码头)', category: 'main_station', worldPos: [-4, 1.5, -72], coverageRadius: 95, color: '#00d2ff', payload: null },
  { id: 'PT-BS-04', name: '定位基站 BS-04 (户外分段区)', category: 'main_station', worldPos: [-134, 1.0, 18], coverageRadius: 90, color: '#00d2ff', payload: null },
  { id: 'PT-BS-05', name: '定位基站 BS-05 (总装车间)', category: 'main_station', worldPos: [-2, 9.2, 14], coverageRadius: 85, color: '#00d2ff', payload: null },
  { id: 'PT-BS-06', name: '定位基站 BS-06 (东区仓库)', category: 'main_station', worldPos: [86, 9.0, 50], coverageRadius: 90, color: '#00d2ff', payload: null },
];

function mapVesselPointTo3D(pt: TrajectoryPoint | undefined, fallback: DetailedPersonnel['vesselPos'], floor: number | 'all'): [number, number, number] {
  const xPct = pt?.vesselPos?.x ?? pt?.x ?? fallback.x;
  const yPct = pt?.vesselPos?.y ?? pt?.y ?? fallback.y;
  const deckText = pt?.vesselPos?.deck ?? fallback.deck;

  const x = ((xPct - 50) / 35) * 18;
  const z = ((yPct - 50) / 35) * 5.2;
  let y = 5.0;
  if (typeof floor === 'number') {
    y = Math.min(9.6, 1.4 + floor * 1.05);
  } else if (deckText.includes('驾驶')) {
    y = 9.4;
  } else if (deckText.includes('生活区') || deckText.includes('Upper')) {
    y = 7.2;
  } else if (deckText.includes('底层') || deckText.includes('货舱')) {
    y = 3.2;
  }
  return [x, y, z];
}

export function PersonnelTracking3DScene({
  mapViewMode,
  projectId,
  selectedModelLevel = 'all',
  selectedFloor = 'all',
  personnelList,
  selectedPersonId,
  onSelectPerson,
  focusOnlySelected = false,
  showFences = true,
  showBasestations = true,
  showTrajectoryPath = true,
  showWorkerAvatars = true,
  showLabels = true,
  routeMode,
  filteredTrajectory,
  currentStepIndex,
  isPlayingTrajectory,
  playbackSpeed,
  cameraPreset = 'overview',
  presetVersion = 0,
  qualityMode: qualityModeProp,
  onRouteStatsChange,
}: PersonnelTracking3DSceneProps) {
  const [storedQuality] = useShipyard3DQuality();
  const qualityMode = qualityModeProp ?? storedQuality;

  const containerRef = useRef<HTMLDivElement>(null);
  const [webglError, setWebglError] = useState<string | null>(null);
  const containerSizeRef = useRef<{ width: number; height: number }>({
    width: typeof window !== 'undefined' ? window.innerWidth : 1280,
    height: typeof window !== 'undefined' ? window.innerHeight : 720,
  });
  const pinRenderCacheRef = useRef<Map<string, string>>(new Map());

  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const activeGroupRef = useRef<THREE.Group | null>(null);
  const overlayGroupRef = useRef<THREE.Group | null>(null);
  const trajectoryGroupRef = useRef<THREE.Group | null>(null);
  const shipHandleRef = useRef<LayeredShipHandle | null>(null);
  const walkerAvatarRef = useRef<THREE.Group | null>(null);

  const cranesRef = useRef<AnimatedCraneRef[]>([]);
  const vehiclesRef = useRef<AnimatedVehicleRef[]>([]);
  const radarSpinnersRef = useRef<THREE.Object3D[]>([]);
  const labelSpritesRef = useRef<THREE.Sprite[]>([]);
  const fencePulseMatsRef = useRef<THREE.MeshBasicMaterial[]>([]);
  const devicePulseRingsRef = useRef<THREE.Mesh[]>([]);
  const showLabelsRef = useRef(showLabels);
  showLabelsRef.current = showLabels;

  const pinElsRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const crossingElsRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const cameraTweenRef = useRef<{ active: boolean; targetPos: THREE.Vector3; targetLook: THREE.Vector3 }>({
    active: false,
    targetPos: new THREE.Vector3(),
    targetLook: new THREE.Vector3(),
  });

  const selectedPerson = useMemo(
    () => personnelList.find((p) => p.id === selectedPersonId) || personnelList[0],
    [personnelList, selectedPersonId]
  );

  // Determine which workers should appear in the 3D scene (Dashboard jump isolates clicked person only!)
  const visibleWorkers = useMemo(() => {
    const activeOnes = personnelList.filter((p) => p.status !== 'inactive');
    if (focusOnlySelected && selectedPerson) {
      return [selectedPerson];
    }
    return activeOnes;
  }, [personnelList, focusOnlySelected, selectedPerson]);

  // Resolve full 3D trajectory up to `currentStepIndex`, plus current segment for smooth animation
  const resolvedRoute = useMemo(() => {
    if (!selectedPerson || filteredTrajectory.length === 0) {
      return {
        fullPoints: [] as [number, number, number][],
        prevPoints: [] as [number, number, number][],
        latestSegPoints: [] as [number, number, number][],
        waypoints: [] as [number, number, number][],
        crossings: [] as { obstacleName: string; entryPoint: [number, number, number] }[],
        totalDistance: 0,
      };
    }

    const activeSlice = filteredTrajectory.slice(0, Math.min(filteredTrajectory.length, currentStepIndex + 1));
    const waypoints: [number, number, number][] = activeSlice.map((pt) =>
      mapViewMode === 'shipyard'
        ? mapPersonnelPointToYard3D(
            pt.location,
            pt.shipyardPos?.areaName || pt.zone,
            pt.shipyardPos?.x ?? pt.x,
            pt.shipyardPos?.y ?? pt.y
          )
        : mapVesselPointTo3D(pt, selectedPerson.vesselPos, selectedFloor)
    );

    if (mapViewMode === 'vessel') {
      let totalDistance = 0;
      for (let i = 1; i < waypoints.length; i++) {
        totalDistance += Math.hypot(
          waypoints[i][0] - waypoints[i - 1][0],
          waypoints[i][1] - waypoints[i - 1][1],
          waypoints[i][2] - waypoints[i - 1][2]
        );
      }
      const latestSeg = waypoints.length >= 2 ? [waypoints[waypoints.length - 2], waypoints[waypoints.length - 1]] : waypoints;
      return {
        fullPoints: waypoints,
        prevPoints: waypoints.slice(0, Math.max(0, waypoints.length - 1)),
        latestSegPoints: latestSeg,
        waypoints,
        crossings: [],
        totalDistance,
      };
    }

    const resolvedAll = resolveTrajectoryRoute3D(waypoints, routeMode);
    const prevSliceWaypoints = waypoints.slice(0, Math.max(1, waypoints.length - 1));
    const resolvedPrev =
      waypoints.length >= 2 ? resolveTrajectoryRoute3D(prevSliceWaypoints, routeMode) : { points: [] };
    const latestSeg =
      waypoints.length >= 2
        ? resolveTrajectoryRoute3D([waypoints[waypoints.length - 2], waypoints[waypoints.length - 1]], routeMode).points
        : waypoints;

    return {
      fullPoints: resolvedAll.points,
      prevPoints: resolvedPrev.points,
      latestSegPoints: latestSeg,
      waypoints,
      crossings: resolvedAll.crossings,
      totalDistance: resolvedAll.totalDistance,
    };
  }, [selectedPerson, filteredTrajectory, currentStepIndex, mapViewMode, routeMode, selectedFloor]);

  // Notify parent of route mileage & obstacle crossings
  useEffect(() => {
    onRouteStatsChange?.({
      distanceM: Math.round(resolvedRoute.totalDistance),
      crossings: Array.from(new Set(resolvedRoute.crossings.map((c) => c.obstacleName))),
    });
  }, [resolvedRoute.totalDistance, resolvedRoute.crossings, onRouteStatsChange]);

  // Build projected pin list for workers & crossing markers
  const { workerPins, crossingMarkers } = useMemo(() => {
    const pins: PinProjection[] = [];
    if (showWorkerAvatars) {
      visibleWorkers.forEach((p) => {
        const isSel = selectedPerson?.id === p.id;
        let coords: [number, number, number];
        if (isSel && showTrajectoryPath && resolvedRoute.waypoints.length > 0) {
          coords = resolvedRoute.waypoints[resolvedRoute.waypoints.length - 1];
        } else if (mapViewMode === 'shipyard') {
          coords = mapPersonnelPointToYard3D(
            p.shipyardPos.subArea || p.shipyardPos.areaName,
            p.shipyardPos.areaName,
            p.shipyardPos.x,
            p.shipyardPos.y
          );
        } else {
          coords = mapVesselPointTo3D(undefined, p.vesselPos, selectedFloor);
        }
        pins.push({
          key: `pt-w-${p.id}`,
          person: p,
          worldPos: new THREE.Vector3(coords[0], coords[1] + 3.2, coords[2]),
          isSelected: isSel,
        });
      });
    }

    const crossings: CrossingMarker[] =
      showTrajectoryPath && mapViewMode === 'shipyard' && routeMode === 'direct'
        ? resolvedRoute.crossings.map((c, idx) => ({
            key: `cross-${idx}`,
            obstacleName: c.obstacleName,
            worldPos: new THREE.Vector3(c.entryPoint[0], c.entryPoint[1] + 1.8, c.entryPoint[2]),
          }))
        : [];

    return { workerPins: pins, crossingMarkers: crossings };
  }, [
    showWorkerAvatars,
    visibleWorkers,
    selectedPerson,
    showTrajectoryPath,
    resolvedRoute,
    mapViewMode,
    selectedFloor,
    routeMode,
  ]);

  const workerPinsRef = useRef(workerPins);
  workerPinsRef.current = workerPins;
  const crossingMarkersRef = useRef(crossingMarkers);
  crossingMarkersRef.current = crossingMarkers;
  const activeRouteRef = useRef(resolvedRoute);
  activeRouteRef.current = resolvedRoute;
  const playbackStateRef = useRef({
    isPlaying: isPlayingTrajectory,
    speed: playbackSpeed,
    stepStartMs: performance.now(),
    lastStep: currentStepIndex,
    showTrajectory: showTrajectoryPath,
  });

  if (playbackStateRef.current.lastStep !== currentStepIndex) {
    playbackStateRef.current.lastStep = currentStepIndex;
    playbackStateRef.current.stepStartMs = performance.now();
  }
  playbackStateRef.current.isPlaying = isPlayingTrajectory;
  playbackStateRef.current.speed = playbackSpeed;
  playbackStateRef.current.showTrajectory = showTrajectoryPath;

  // 1. Initialize WebGLRenderer, Skybox, Sea & Lighting (re-runs on qualityMode switch)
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
    containerSizeRef.current = { width, height };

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
    camera.position.set(-108, 74, 206);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 6, 16);
    controls.enableDamping = true;
    controls.dampingFactor = 0.065;
    controls.maxPolarAngle = Math.PI * 0.478;
    controls.minPolarAngle = 0.08;
    controls.minDistance = 14;
    controls.maxDistance = 460;
    controls.update();
    controlsRef.current = controls;

    controls.addEventListener('start', () => {
      cameraTweenRef.current.active = false;
    });

    scene.add(new THREE.HemisphereLight(0xdbeafe, 0x5c6b7a, 1.15));
    scene.add(new THREE.AmbientLight(0xe2e8f0, 0.35));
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

    const { waterNormals, skyMat, cloudGroup } = buildDaytimeSkyAndWater(scene, qualityMode);

    const updateSize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      containerSizeRef.current = { width: w, height: h };
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      pinRenderCacheRef.current.clear();
    };
    const resizeObserver = new ResizeObserver(updateSize);
    resizeObserver.observe(container);
    window.addEventListener('resize', updateSize);

    let animId = 0;
    let isDisposed = false;
    const startMs = performance.now();
    let lastRenderMs = 0;
    const minFrameIntervalMs = quality.targetFps < 60 ? 1000 / quality.targetFps : 0;
    const tmpVec = new THREE.Vector3();
    const selectedLivePosVec = new THREE.Vector3();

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

      cranesRef.current.forEach((c) => {
        if (c.type === 'goliath' && c.trolley) c.trolley.position.z = c.basePos + Math.sin(t * c.speed + c.phase) * c.range;
        if ((c.type === 'portal' || c.type === 'tower') && c.jibPivot) c.jibPivot.rotation.y = c.basePos + Math.sin(t * c.speed + c.phase) * c.range;
      });
      vehiclesRef.current.forEach((v) => {
        const span = v.max - v.min;
        const norm = 0.5 + 0.5 * Math.sin(t * (v.speed / Math.max(10, span)) + v.phase);
        if (v.axis === 'x') v.mesh.position.x = v.min + norm * span;
        else v.mesh.position.z = v.min + norm * span;
      });
      radarSpinnersRef.current.forEach((r) => {
        r.rotation.y = t * 1.6;
      });
      fencePulseMatsRef.current.forEach((m, i) => {
        m.opacity = 0.16 + 0.07 * Math.sin(t * 2.2 + i);
      });
      devicePulseRingsRef.current.forEach((ring, i) => {
        ring.scale.setScalar(0.88 + 0.18 * Math.sin(t * 2.4 + i));
      });

      // Smooth animated walking position along latest resolved trajectory segment
      const walkerObj = walkerAvatarRef.current;
      const routeState = activeRouteRef.current;
      const pb = playbackStateRef.current;
      let hasSelectedLivePos = false;
      if (walkerObj && pb.showTrajectory && routeState.latestSegPoints.length >= 1) {
        const segDurMs = 1500 / Math.max(1, pb.speed);
        const elapsed = nowMs - pb.stepStartMs;
        const prog = pb.isPlaying ? Math.min(1, elapsed / segDurMs) : 1;
        const sampled = samplePolyline(routeState.latestSegPoints, prog);
        walkerObj.position.set(sampled.pos[0], sampled.pos[1], sampled.pos[2]);
        walkerObj.rotation.y = sampled.yaw;
        selectedLivePosVec.set(sampled.pos[0], sampled.pos[1] + 3.4, sampled.pos[2]);
        hasSelectedLivePos = true;
      }

      if (cameraTweenRef.current.active) {
        camera.position.lerp(cameraTweenRef.current.targetPos, 0.085);
        controls.target.lerp(cameraTweenRef.current.targetLook, 0.085);
        if (camera.position.distanceTo(cameraTweenRef.current.targetPos) < 0.25) {
          cameraTweenRef.current.active = false;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      const { width: cw, height: ch } = containerSizeRef.current;

      workerPinsRef.current.forEach((pin) => {
        const el = pinElsRef.current.get(pin.key);
        if (!el) return;
        const pos = pin.isSelected && hasSelectedLivePos ? selectedLivePosVec : pin.worldPos;
        tmpVec.copy(pos).project(camera);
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

      crossingMarkersRef.current.forEach((cm) => {
        const el = crossingElsRef.current.get(cm.key);
        if (!el) return;
        tmpVec.copy(cm.worldPos).project(camera);
        if (tmpVec.z > 1 || tmpVec.z < -1) {
          if (pinRenderCacheRef.current.get(cm.key) !== 'hidden') {
            el.style.opacity = '0';
            pinRenderCacheRef.current.set(cm.key, 'hidden');
          }
          return;
        }
        const sx = ((tmpVec.x * 0.5 + 0.5) * cw).toFixed(1);
        const sy = ((-tmpVec.y * 0.5 + 0.5) * ch).toFixed(1);
        const cacheVal = `${sx},${sy}`;
        if (pinRenderCacheRef.current.get(cm.key) !== cacheVal) {
          el.style.opacity = '1';
          el.style.transform = `translate3d(${sx}px, ${sy}px, 0) translate(-50%, -100%)`;
          pinRenderCacheRef.current.set(cm.key, cacheVal);
        }
      });
    };

    animId = requestAnimationFrame(animate);

    return () => {
      isDisposed = true;
      cancelAnimationFrame(animId);
      resizeObserver.disconnect();
      window.removeEventListener('resize', updateSize);
      controls.dispose();
      disposeObjectTree(scene);
      renderer.dispose();
      if (renderer.domElement.parentNode === container) container.removeChild(renderer.domElement);
      sceneRef.current = null;
      cameraRef.current = null;
      controlsRef.current = null;
      pinRenderCacheRef.current.clear();
    };
  }, [qualityMode]);

  // 2. Rebuild Shipyard vs Vessel 3D Model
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

    if (mapViewMode === 'shipyard') {
      const built = buildFullShipyardYard(scene, qualityMode);
      activeGroupRef.current = built.yardGroup;
      cranesRef.current = built.cranes;
      vehiclesRef.current = built.vehicles;
      radarSpinnersRef.current = built.radarSpinners;
      labelSpritesRef.current = built.labelSprites;
      built.labelSprites.forEach((sp) => {
        sp.visible = showLabelsRef.current;
      });
    } else {
      const kind = resolveShipKindFromProject(projectId);
      const built = buildProjectInspectionDock(scene, kind, qualityMode);
      activeGroupRef.current = built.projectGroup;
      shipHandleRef.current = built.shipHandle;
      radarSpinnersRef.current = built.shipHandle.radarSpinners;
      applyShipFloorAndLayerHighlight(built.shipHandle, selectedModelLevel, selectedFloor);
    }
  }, [mapViewMode, projectId, qualityMode]);

  useEffect(() => {
    labelSpritesRef.current.forEach((sp) => {
      sp.visible = showLabels;
    });
  }, [showLabels]);

  useEffect(() => {
    if (mapViewMode === 'vessel' && shipHandleRef.current) {
      applyShipFloorAndLayerHighlight(shipHandleRef.current, selectedModelLevel, selectedFloor);
    }
  }, [mapViewMode, selectedModelLevel, selectedFloor]);

  // 3. Camera Preset Tweening
  useEffect(() => {
    if (mapViewMode === 'vessel') {
      cameraTweenRef.current.targetPos.set(34, 24, 38);
      cameraTweenRef.current.targetLook.set(0, 3.5, 0);
      cameraTweenRef.current.active = true;
      return;
    }

    if (cameraPreset === 'follow' && workerPins.length > 0) {
      const targetPin = workerPins.find((p) => p.isSelected) || workerPins[0];
      const p = targetPin.worldPos;
      cameraTweenRef.current.targetPos.set(p.x - 28, p.y + 34, p.z + 44);
      cameraTweenRef.current.targetLook.set(p.x, p.y, p.z);
    } else if (cameraPreset === 'top') {
      cameraTweenRef.current.targetPos.set(0, 215, 22);
      cameraTweenRef.current.targetLook.set(0, 0, 22);
    } else if (cameraPreset === 'gate') {
      cameraTweenRef.current.targetPos.set(-18, 42, 165);
      cameraTweenRef.current.targetLook.set(16, 4, 86);
    } else {
      cameraTweenRef.current.targetPos.set(-108, 74, 206);
      cameraTweenRef.current.targetLook.set(0, 6, 16);
    }
    cameraTweenRef.current.active = true;
  }, [mapViewMode, cameraPreset, presetVersion]);

  const [fenceSyncVersion, setFenceSyncVersion] = useState(0);

  useEffect(() => {
    const handleFenceSync = () => setFenceSyncVersion((v) => v + 1);
    window.addEventListener('shipyard_fences_updated', handleFenceSync);
    return () => window.removeEventListener('shipyard_fences_updated', handleFenceSync);
  }, []);

  // 4. Rebuild Fences, Basestations & Workers 3D Beacons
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
    pinRenderCacheRef.current.clear();

    const grp = new THREE.Group();

    if (showFences) {
      const fences = mapViewMode === 'shipyard' ? getLiveYard3DFences() : getProject3DFences(projectId);
      const { group: fg, pulseMaterials } = build3DFencesGroup(fences);
      grp.add(fg);
      fencePulseMatsRef.current = pulseMaterials;
    }

    if (showBasestations && mapViewMode === 'shipyard') {
      const { group: dg, pulseRings } = build3DDevicesGroup(YARD_TRACKING_BASESTATIONS);
      grp.add(dg);
      devicePulseRingsRef.current = pulseRings;
    }

    if (showWorkerAvatars) {
      const specs: Worker3DSpec[] = workerPins
        .filter((p) => !(p.isSelected && showTrajectoryPath)) // selected walker uses animated walkerAvatarRef
        .map((pin) => ({
          id: pin.person.id,
          name: pin.person.name,
          role: pin.person.role,
          status: pin.person.status === 'warning' ? 'alarm' : 'online',
          worldPos: [pin.worldPos.x, pin.worldPos.y - 3.0, pin.worldPos.z],
          accentColor: pin.isSelected ? '#38bdf8' : '#10b981',
          payload: pin.person,
        }));
      if (specs.length > 0) {
        grp.add(build3DWorkersGroup(specs, false));
      }
    }

    scene.add(grp);
    overlayGroupRef.current = grp;
  }, [mapViewMode, projectId, qualityMode, showFences, showBasestations, showWorkerAvatars, workerPins, showTrajectoryPath, fenceSyncVersion]);

  // 5. Rebuild 3D Trajectory Ribbon, Waypoint Pillars, Obstacle Crossings & Animated Walker
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;

    if (trajectoryGroupRef.current) {
      scene.remove(trajectoryGroupRef.current);
      disposeObjectTree(trajectoryGroupRef.current);
      trajectoryGroupRef.current = null;
    }
    walkerAvatarRef.current = null;

    if (!showTrajectoryPath && !(showWorkerAvatars && selectedPerson)) return;

    const tGroup = new THREE.Group();

    // Build selected active worker 3D avatar
    if (showWorkerAvatars && selectedPerson) {
      const lastPt =
        resolvedRoute.waypoints[resolvedRoute.waypoints.length - 1] ||
        mapPersonnelPointToYard3D(
          selectedPerson.shipyardPos.areaName,
          selectedPerson.shipyardPos.areaName,
          selectedPerson.shipyardPos.x,
          selectedPerson.shipyardPos.y
        );
      const spec: Worker3DSpec = {
        id: selectedPerson.id,
        name: selectedPerson.name,
        role: selectedPerson.role,
        status: selectedPerson.status === 'warning' ? 'alarm' : 'online',
        worldPos: [0, 0, 0],
        accentColor: '#38bdf8',
        payload: selectedPerson,
      };
      const builtW = build3DWorkersGroup([spec], false);
      const avatarNode = builtW.children[0] as THREE.Group;
      avatarNode.scale.setScalar(1.32);
      avatarNode.position.set(lastPt[0], lastPt[1], lastPt[2]);
      tGroup.add(avatarNode);
      walkerAvatarRef.current = avatarNode;
    }

    // Build 3D trajectory path ribbon + waypoint pillars
    if (showTrajectoryPath && resolvedRoute.fullPoints.length >= 2) {
      const curvePts = resolvedRoute.fullPoints.map(([x, y, z]) => new THREE.Vector3(x, y + 0.65, z));
      const curve = new THREE.CatmullRomCurve3(curvePts, false, 'catmullrom', 0.12);
      const segments = Math.max(20, curvePts.length * (qualityMode === 'low' ? 6 : 10));
      const tubeGeo = new THREE.TubeGeometry(curve, segments, 0.42, 6, false);
      const pathColor = routeMode === 'direct' ? 0xf59e0b : 0x00e5ff;
      const tubeMat = new THREE.MeshBasicMaterial({
        color: pathColor,
        transparent: true,
        opacity: 0.92,
      });
      tGroup.add(new THREE.Mesh(tubeGeo, tubeMat));

      // Ground shadow/glow rail under path
      const railGeo = new THREE.TubeGeometry(curve, segments, 0.72, 5, false);
      const railMat = new THREE.MeshBasicMaterial({
        color: routeMode === 'direct' ? 0xef4444 : 0x0284c7,
        transparent: true,
        opacity: 0.28,
      });
      tGroup.add(new THREE.Mesh(railGeo, railMat));

      // Waypoint glowing vertical beacons
      resolvedRoute.waypoints.forEach(([wx, wy, wz], idx) => {
        const isCurrent = idx === resolvedRoute.waypoints.length - 1;
        const pillarH = isCurrent ? 3.2 : 1.9;
        const col = isCurrent ? 0x38bdf8 : routeMode === 'direct' ? 0xfbbf24 : 0x10b981;
        const pillar = new THREE.Mesh(
          new THREE.CylinderGeometry(0.22, 0.28, pillarH, 8),
          new THREE.MeshBasicMaterial({ color: col })
        );
        pillar.position.set(wx, wy + pillarH / 2, wz);
        tGroup.add(pillar);

        const cap = new THREE.Mesh(
          new THREE.SphereGeometry(isCurrent ? 0.55 : 0.36, 8, 8),
          new THREE.MeshBasicMaterial({ color: 0xffffff })
        );
        cap.position.set(wx, wy + pillarH + 0.2, wz);
        tGroup.add(cap);
      });

      // Crossing warning beacons in 'direct' mode
      if (routeMode === 'direct' && mapViewMode === 'shipyard') {
        resolvedRoute.crossings.forEach((cr) => {
          const [cx, cy, cz] = cr.entryPoint;
          const warnDiamond = new THREE.Mesh(
            new THREE.OctahedronGeometry(1.15, 0),
            new THREE.MeshBasicMaterial({ color: 0xef4444 })
          );
          warnDiamond.position.set(cx, cy, cz);
          tGroup.add(warnDiamond);
        });
      }
    }

    scene.add(tGroup);
    trajectoryGroupRef.current = tGroup;
  }, [mapViewMode, qualityMode, showTrajectoryPath, showWorkerAvatars, selectedPerson, resolvedRoute, routeMode]);

  if (webglError) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-slate-950 text-cyan-200 text-xs">
        三维引擎初始化失败：{webglError}
      </div>
    );
  }

  return (
    <div ref={containerRef} className="relative w-full h-full overflow-hidden bg-[#020b14]">
      {/* Projected clickable 3D worker overlays */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden z-20">
        {workerPins.map((pin) => {
          const p = pin.person;
          const isAlarm = p.status === 'warning';
          return (
            <div
              key={pin.key}
              ref={(el) => {
                if (el) pinElsRef.current.set(pin.key, el);
                else pinElsRef.current.delete(pin.key);
              }}
              onClick={(e) => {
                e.stopPropagation();
                onSelectPerson?.(p.id);
              }}
              className="absolute top-0 left-0 pointer-events-auto cursor-pointer group flex flex-col items-center"
              style={{ opacity: 0 }}
            >
              <div
                className={`flex items-center gap-1 px-2 py-0.5 rounded-full border-2 text-white shadow-lg transition-transform ${
                  pin.isSelected
                    ? 'scale-115 bg-gradient-to-r from-blue-600 to-cyan-500 border-yellow-300 ring-4 ring-cyan-400/40'
                    : isAlarm
                      ? 'bg-gradient-to-b from-rose-500 to-red-700 border-white animate-pulse'
                      : 'bg-gradient-to-b from-emerald-500 to-emerald-700 border-white hover:scale-110'
                }`}
              >
                <User className="w-3 h-3 shrink-0" />
                <span className="text-[10px] font-bold whitespace-nowrap">{p.name}</span>
              </div>
              <div
                className={`w-0 h-0 border-l-[4px] border-l-transparent border-r-[4px] border-r-transparent border-t-[5px] -mt-[1px] ${
                  pin.isSelected ? 'border-t-cyan-500' : isAlarm ? 'border-t-red-700' : 'border-t-emerald-700'
                }`}
              />
              <div className="absolute top-full mt-1 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded bg-slate-950/92 border border-cyan-500/60 text-[10px] text-cyan-100 whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
                {p.name} · {p.role} ({mapViewMode === 'shipyard' ? p.shipyardPos.areaName : p.vesselPos.compartment})
              </div>
            </div>
          );
        })}

        {/* Obstacle crossing alert badges in 'direct' mode */}
        {crossingMarkers.map((cm) => (
          <div
            key={cm.key}
            ref={(el) => {
              if (el) crossingElsRef.current.set(cm.key, el);
              else crossingElsRef.current.delete(cm.key);
            }}
            className="absolute top-0 left-0 pointer-events-none flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-950/92 border border-rose-400 text-[10px] font-bold text-rose-200 shadow-lg whitespace-nowrap"
            style={{ opacity: 0 }}
          >
            <AlertTriangle className="w-3 h-3 text-rose-400 shrink-0" />
            <span>直穿障碍: {cm.obstacleName}</span>
          </div>
        ))}
      </div>

      {/* Route mode subtle hint badge bottom-left */}
      {showTrajectoryPath && mapViewMode === 'shipyard' && (
        <div className="absolute bottom-12 left-3 z-20 pointer-events-none flex items-center gap-1.5 bg-slate-950/80 border border-cyan-500/40 px-2.5 py-1 rounded-full text-[10px] text-cyan-200 backdrop-blur-md">
          <Navigation className="w-3 h-3 text-cyan-400" />
          <span>
            {routeMode === 'avoid' ? '避障沿路行进 · 自动绕行车间与船坞障碍物' : '直穿路径模式 · 直线连通点位并标记越障建筑'}
          </span>
          {focusOnlySelected && (
            <span className="ml-1 px-1.5 py-0.2 rounded bg-cyan-500/20 border border-cyan-400/50 text-cyan-300 font-bold flex items-center gap-0.5">
              <MapPin className="w-2.5 h-2.5" />
              仅显示当前人员
            </span>
          )}
        </div>
      )}
    </div>
  );
}
