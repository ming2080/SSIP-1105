/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * 物联设备管理配置模型、船型分层选项与初始预置设备数据集
 */

import { APP_EVENTS, emitAppEvent } from '@/src/lib/eventBus';

export type DeviceTab = 'main_station' | 'exciter' | 'gas_detector' | 'alarm' | 'camera';

export type PhysicalDevicePhotoType = 'main_station' | 'exciter' | 'gas_detector' | 'alarm';

/** 默认设备实物图映射（按顺序对应：主基站、激励器、气体探测器、声光报警器） */
export const DEFAULT_DEVICE_IMAGE_BY_TYPE: Record<PhysicalDevicePhotoType, string> = {
  main_station: '/assets/aistudio/image_449353c8.png',
  exciter: '/assets/aistudio/image_2f304128.png',
  gas_detector: '/assets/aistudio/image_886322bd.png',
  alarm: '/assets/aistudio/image_576a65a8.png',
};

export const DEVICE_TYPE_PHOTO_LABELS: Record<PhysicalDevicePhotoType, string> = {
  main_station: '主基站实物图',
  exciter: '激励器实物图',
  gas_detector: '气体探测器实物图',
  alarm: '声光报警器实物图',
};

export function isPhysicalPhotoDeviceType(type: string): type is PhysicalDevicePhotoType {
  return type === 'main_station' || type === 'exciter' || type === 'gas_detector' || type === 'alarm';
}

export function resolveDeviceImageUrl(type: string, customImageUrl?: string): string {
  if (customImageUrl && customImageUrl.trim()) {
    return customImageUrl.trim();
  }
  return isPhysicalPhotoDeviceType(type) ? DEFAULT_DEVICE_IMAGE_BY_TYPE[type] : '';
}

export interface DeviceAssociatedWorkface {
  id: string;
  type: 'workface' | 'confinedSpace';
  workfaceId?: string;
  name: string;
  code: string;
  yardZone?: string;
  yardSubArea?: string;
  projectId?: string;
  projectName?: string;
  modelLevel?: string;
  modelLevelName?: string;
  electricFence?: string;
}

export interface ModelLayerOption {
  id: string;
  name: string;
  fullName: string;
  badgeBg: string;
  badgeText: string;
  badgeBorder: string;
}

export const MODEL_LAYER_OPTIONS: ModelLayerOption[] = [
  {
    id: 'deck',
    name: '甲板层',
    fullName: '甲板层 (主甲板/露天作业区)',
    badgeBg: 'bg-sky-50',
    badgeText: 'text-sky-700',
    badgeBorder: 'border-sky-200',
  },
  {
    id: 'middle',
    name: '中舱层',
    fullName: '中舱层 (货舱上部/中层平台)',
    badgeBg: 'bg-emerald-50',
    badgeText: 'text-emerald-700',
    badgeBorder: 'border-emerald-200',
  },
  {
    id: 'bottom',
    name: '底舱层',
    fullName: '底舱层 (双层底/压载密闭舱)',
    badgeBg: 'bg-rose-50',
    badgeText: 'text-rose-700',
    badgeBorder: 'border-rose-200',
  },
  {
    id: 'engine',
    name: '机舱区',
    fullName: '机舱动力区 (主机/辅机与管系舱)',
    badgeBg: 'bg-amber-50',
    badgeText: 'text-amber-700',
    badgeBorder: 'border-amber-200',
  },
  {
    id: 'bridge',
    name: '驾驶台',
    fullName: '驾驶台 (上层建筑/驾控生活区)',
    badgeBg: 'bg-purple-50',
    badgeText: 'text-purple-700',
    badgeBorder: 'border-purple-200',
  },
];

export function getLayerOption(level?: string): ModelLayerOption | undefined {
  if (!level) return undefined;
  return MODEL_LAYER_OPTIONS.find((l) => l.id === level || l.name === level || l.fullName === level);
}

/** 根据射频衰减系数 (0 ~ 31) 计算对应的近似信号覆盖半径 (米) */
export function getCoverageRadiusByAttenuation(attenuation: number | string): number {
  const num = Number(attenuation);
  if (!Number.isFinite(num) || num <= 0) return 50;
  return Math.max(2, Math.round(50 - num * 1.5));
}

export interface YardWorkfaceOption {
  id: string;
  code: string;
  name: string;
  zone: string;
  subArea: string;
  safetyOfficer?: string;
  fenceCode?: string;
}

export const YARD_WORKFACE_OPTIONS: YardWorkfaceOption[] = [
  {
    id: 'WF-YARD-01',
    code: 'WF-DOCK-01',
    name: '1号干船坞分段合拢作业面',
    zone: '1号大型干船坞',
    subArea: '东侧坞底合拢位',
    safetyOfficer: '林峰',
    fenceCode: 'EF-DOCK-04',
  },
  {
    id: 'WF-YARD-02',
    code: 'WF-STEEL-01',
    name: '钢材预处理与切割下料作业面',
    zone: '钢材加工中心',
    subArea: '数控等离子切割线',
    safetyOfficer: '周卫国',
    fenceCode: 'EF-STEEL-02',
  },
  {
    id: 'WF-YARD-03',
    code: 'WF-PIER-03',
    name: '3号码头舾装与登船梯作业面',
    zone: '3号深水舾装码头',
    subArea: '中段舾装泊位',
    safetyOfficer: '杨培林',
    fenceCode: 'EF-PIER-03',
  },
  {
    id: 'WF-YARD-04',
    code: 'WF-CRANE-01',
    name: '1号龙门吊核心重件吊装带',
    zone: '船台起重作业带',
    subArea: '800T龙门吊作业半径',
    safetyOfficer: '黄潘增',
    fenceCode: 'EF-CRANE-01',
  },
];

export interface BaseStationDevice {
  id: string;
  seq: number;
  code: string;
  name: string;
  associationType: 'global' | 'project';
  projectId: string;
  project: string;
  modelLevel: string;
  modelLevelName: string;
  workfaceId?: string;
  workfaceName?: string;
  confinedSpaceName?: string;
  associatedWorkfaces?: DeviceAssociatedWorkface[];
  status: '在线' | '离线';
  recycleStatus: string;
  location: string;
  floor: string;
  signalLossTime: number;
  attenuationCoeff: string;
  coverageRange: string;
  positionX: number;
  positionY: number;
  positionZ: number;
  installationSite: string;
  auxPositioning: '是' | '否';
  electricFence: string;
  lastUpdated: string;
  ipAddress?: string;
  macAddress?: string;
  firmwareVersion?: string;
  imageUrl?: string;
}

export type ExciterDevice = BaseStationDevice;

export interface GasDetectorDevice {
  id: string;
  seq: number;
  createdAt: string;
  sn: string;
  name: string;
  associationType: 'global' | 'project';
  projectId: string;
  project: string;
  modelLevel: string;
  modelLevelName: string;
  workfaceId?: string;
  workfaceName?: string;
  confinedSpaceName?: string;
  associatedWorkfaces?: DeviceAssociatedWorkface[];
  location: string;
  floor: string;
  positionX: number;
  positionY: number;
  positionZ: number;
  installationSite: string;
  electricFence: string;
  imageUrl?: string;
}

export interface AlarmDevice {
  id: string;
  seq: number;
  createdAt: string;
  sn: string;
  name: string;
  associationType: 'global' | 'project';
  projectId: string;
  project: string;
  modelLevel: string;
  modelLevelName: string;
  workfaceId?: string;
  workfaceName?: string;
  confinedSpaceName?: string;
  associatedWorkfaces?: DeviceAssociatedWorkface[];
  location: string;
  floor: string;
  positionX: number;
  positionY: number;
  positionZ: number;
  installationSite: string;
  electricFence: string;
  imageUrl?: string;
}

export interface CameraDevice {
  id: string;
  seq: number;
  code: string;
  name: string;
  ipAddress: string;
  port: string;
  username: string;
  password: string;
  streamProtocol: string;
  rtspUrl: string;
  apiUrl: string;
  createdAt: string;
  positionX: number;
  positionY: number;
  positionZ: number;
}

export const initialBaseStations: BaseStationDevice[] = [
  {
    id: 'BS-001',
    seq: 1,
    code: 'BS-LNG-001',
    name: 'LNG 1#液货舱主基站',
    associationType: 'project',
    projectId: 'PRJ-2026-LNG01',
    project: '17.4万m³ 薄膜型大型LNG船 1号舰',
    modelLevel: 'middle',
    modelLevelName: '中舱层 (货舱上部/中层平台)',
    confinedSpaceName: '1#液货舱绝热合拢面',
    status: '在线',
    recycleStatus: '设备安装',
    location: '1#液货舱左舷中层',
    floor: '2',
    signalLossTime: 5,
    attenuationCoeff: '4',
    coverageRange: '44',
    positionX: 350.2,
    positionY: 10.1,
    positionZ: -150.4,
    installationSite: '舱内',
    auxPositioning: '是',
    electricFence: 'EF-LNG-CS01',
    lastUpdated: '2026-09-06 14:20:15',
    ipAddress: '192.168.10.101',
    macAddress: '11:5D:6D:BC:21:A4',
    firmwareVersion: 'v2.4.12',
    imageUrl: DEFAULT_DEVICE_IMAGE_BY_TYPE.main_station,
  },
  {
    id: 'BS-002',
    seq: 2,
    code: 'BS-YARD-001',
    name: '1号干船坞东侧定位主基站',
    associationType: 'global',
    projectId: '',
    project: '全厂通用设备',
    modelLevel: 'all',
    modelLevelName: '全厂公共区域',
    workfaceId: 'WF-YARD-01',
    workfaceName: '1号干船坞分段合拢作业面',
    status: '在线',
    recycleStatus: '设备安装',
    location: '1号干船坞东侧灯塔',
    floor: '1',
    signalLossTime: 5,
    attenuationCoeff: '0',
    coverageRange: '50',
    positionX: 74.0,
    positionY: 8.5,
    positionZ: -24.0,
    installationSite: '露天灯塔',
    auxPositioning: '是',
    electricFence: 'EF-DOCK-04',
    lastUpdated: '2026-09-06 14:25:08',
    ipAddress: '192.168.10.102',
    macAddress: '11:5D:6D:BC:21:B9',
    firmwareVersion: 'v2.4.12',
    imageUrl: DEFAULT_DEVICE_IMAGE_BY_TYPE.main_station,
  },
  {
    id: 'BS-003',
    seq: 3,
    code: 'BS-VLCC-002',
    name: 'VLCC 2#货油舱主基站',
    associationType: 'project',
    projectId: 'PRJ-2026-TANK02',
    project: '30万吨 VLCC 超大型原油船',
    modelLevel: 'bottom',
    modelLevelName: '底舱层 (双层底/压载密闭舱)',
    confinedSpaceName: '2#中央货油舱',
    status: '在线',
    recycleStatus: '设备安装',
    location: '2#货油舱人孔通道',
    floor: '1',
    signalLossTime: 5,
    attenuationCoeff: '6',
    coverageRange: '41',
    positionX: 210.6,
    positionY: 4.2,
    positionZ: -86.3,
    installationSite: '舱内',
    auxPositioning: '是',
    electricFence: 'EF-VLCC-01',
    lastUpdated: '2026-09-06 14:18:42',
    ipAddress: '192.168.10.103',
    macAddress: '11:5D:6D:BC:21:C7',
    firmwareVersion: 'v2.4.12',
    imageUrl: DEFAULT_DEVICE_IMAGE_BY_TYPE.main_station,
  },
];

export const initialExciters: ExciterDevice[] = [
  {
    id: 'EX-001',
    seq: 1,
    code: 'EX-BOARD-01',
    name: 'LNG船左舷主舷梯地面激励器',
    associationType: 'project',
    projectId: 'PRJ-2026-LNG01',
    project: '17.4万m³ 薄膜型大型LNG船 1号舰',
    modelLevel: 'deck',
    modelLevelName: '甲板层 (主甲板/露天作业区)',
    confinedSpaceName: '主甲板左舷登船梯口',
    status: '在线',
    recycleStatus: '设备安装',
    location: '左舷主登船梯下口（地面侧）',
    floor: '1',
    signalLossTime: 3,
    attenuationCoeff: '28',
    coverageRange: '8',
    positionX: 312.5,
    positionY: 2.0,
    positionZ: -120.0,
    installationSite: '梯口地面',
    auxPositioning: '是',
    electricFence: 'EF-LNG-DECK02',
    lastUpdated: '2026-09-06 14:22:10',
    ipAddress: '192.168.11.101',
    macAddress: '11:5D:6D:ED:10:01',
    firmwareVersion: 'v2.1.8',
    imageUrl: DEFAULT_DEVICE_IMAGE_BY_TYPE.exciter,
  },
  {
    id: 'EX-002',
    seq: 2,
    code: 'EX-BOARD-02',
    name: 'LNG船左舷主舷梯船上激励器',
    associationType: 'project',
    projectId: 'PRJ-2026-LNG01',
    project: '17.4万m³ 薄膜型大型LNG船 1号舰',
    modelLevel: 'deck',
    modelLevelName: '甲板层 (主甲板/露天作业区)',
    confinedSpaceName: '主甲板左舷登船梯口',
    status: '在线',
    recycleStatus: '设备安装',
    location: '左舷主登船梯上口（甲板侧）',
    floor: '3',
    signalLossTime: 3,
    attenuationCoeff: '28',
    coverageRange: '8',
    positionX: 315.8,
    positionY: 18.2,
    positionZ: -120.4,
    installationSite: '甲板梯口',
    auxPositioning: '是',
    electricFence: 'EF-LNG-DECK02',
    lastUpdated: '2026-09-06 14:22:14',
    ipAddress: '192.168.11.102',
    macAddress: '11:5D:6D:ED:10:02',
    firmwareVersion: 'v2.1.8',
    imageUrl: DEFAULT_DEVICE_IMAGE_BY_TYPE.exciter,
  },
  {
    id: 'EX-003',
    seq: 3,
    code: 'EX-CS-LNG01',
    name: '1#液货舱人孔门禁激励器',
    associationType: 'project',
    projectId: 'PRJ-2026-LNG01',
    project: '17.4万m³ 薄膜型大型LNG船 1号舰',
    modelLevel: 'middle',
    modelLevelName: '中舱层 (货舱上部/中层平台)',
    confinedSpaceName: '1#液货舱绝热合拢面',
    status: '在线',
    recycleStatus: '设备安装',
    location: '1#液货舱主进出人孔口',
    floor: '2',
    signalLossTime: 3,
    attenuationCoeff: '30',
    coverageRange: '5',
    positionX: 348.0,
    positionY: 12.4,
    positionZ: -148.2,
    installationSite: '人孔门禁',
    auxPositioning: '是',
    electricFence: 'EF-LNG-CS01',
    lastUpdated: '2026-09-06 14:19:00',
    ipAddress: '192.168.11.103',
    macAddress: '11:5D:6D:ED:10:03',
    firmwareVersion: 'v2.1.8',
    imageUrl: DEFAULT_DEVICE_IMAGE_BY_TYPE.exciter,
  },
];

export const initialGasDetectors: GasDetectorDevice[] = [
  {
    id: 'GD-001',
    seq: 1,
    createdAt: '2026-05-12 09:30:00',
    sn: '866833080100021',
    name: 'LNG 1#液货舱四合一气体监测探头',
    associationType: 'project',
    projectId: 'PRJ-2026-LNG01',
    project: '17.4万m³ 薄膜型大型LNG船 1号舰',
    modelLevel: 'middle',
    modelLevelName: '中舱层 (货舱上部/中层平台)',
    confinedSpaceName: '1#液货舱绝热合拢面',
    location: '1#液货舱合拢面底部',
    floor: '2',
    positionX: 350.2,
    positionY: 8.6,
    positionZ: -150.4,
    installationSite: '舱内',
    electricFence: 'EF-LNG-CS01',
    imageUrl: DEFAULT_DEVICE_IMAGE_BY_TYPE.gas_detector,
  },
  {
    id: 'GD-002',
    seq: 2,
    createdAt: '2026-06-08 11:15:20',
    sn: '866833080100088',
    name: 'VLCC 2#货油舱防爆气体探头',
    associationType: 'project',
    projectId: 'PRJ-2026-TANK02',
    project: '30万吨 VLCC 超大型原油船',
    modelLevel: 'bottom',
    modelLevelName: '底舱层 (双层底/压载密闭舱)',
    confinedSpaceName: '2#中央货油舱',
    location: '2#货油舱底部泵吸口',
    floor: '1',
    positionX: 212.4,
    positionY: 3.1,
    positionZ: -88.0,
    installationSite: '舱内',
    electricFence: 'EF-VLCC-01',
    imageUrl: DEFAULT_DEVICE_IMAGE_BY_TYPE.gas_detector,
  },
  {
    id: 'GD-003',
    seq: 3,
    createdAt: '2026-07-19 15:40:12',
    sn: '866833080100112',
    name: '涂装车间 VOC/可燃气在线探头',
    associationType: 'global',
    projectId: '',
    project: '全厂通用设备',
    modelLevel: 'all',
    modelLevelName: '全厂公共区域',
    workfaceId: 'WF-YARD-02',
    workfaceName: '钢材预处理与切割下料作业面',
    location: '涂装密闭车间西侧回风口',
    floor: '1',
    positionX: -54.0,
    positionY: 3.5,
    positionZ: 24.0,
    installationSite: '车间壁挂',
    electricFence: 'EF-STEEL-02',
    imageUrl: DEFAULT_DEVICE_IMAGE_BY_TYPE.gas_detector,
  },
];

export const initialAlarms: AlarmDevice[] = [
  {
    id: 'AL-001',
    seq: 1,
    createdAt: '2026-05-12 10:05:00',
    sn: '867655086200011',
    name: '1#液货舱人孔应急防爆声光器',
    associationType: 'project',
    projectId: 'PRJ-2026-LNG01',
    project: '17.4万m³ 薄膜型大型LNG船 1号舰',
    modelLevel: 'deck',
    modelLevelName: '甲板层 (主甲板/露天作业区)',
    confinedSpaceName: '1#液货舱进出卡口',
    location: '主甲板1#液货舱口立柱',
    floor: '3',
    positionX: 352.0,
    positionY: 18.5,
    positionZ: -149.0,
    installationSite: '甲板舱口',
    electricFence: 'EF-LNG-CS01',
    imageUrl: DEFAULT_DEVICE_IMAGE_BY_TYPE.alarm,
  },
  {
    id: 'AL-002',
    seq: 2,
    createdAt: '2026-06-21 14:22:00',
    sn: '867655086200034',
    name: '1号龙门吊防碰声光报警器',
    associationType: 'global',
    projectId: '',
    project: '全厂通用设备',
    modelLevel: 'all',
    modelLevelName: '全厂公共区域',
    workfaceId: 'WF-YARD-04',
    workfaceName: '1号龙门吊核心重件吊装带',
    location: '1号龙门吊轨道东端警戒柱',
    floor: '1',
    positionX: -38.0,
    positionY: 4.0,
    positionZ: -34.0,
    installationSite: '露天立杆',
    electricFence: 'EF-CRANE-01',
    imageUrl: DEFAULT_DEVICE_IMAGE_BY_TYPE.alarm,
  },
];

export const initialCameras: CameraDevice[] = [
  {
    id: 'CAM-001',
    seq: 1,
    code: 'CAM-1001',
    name: '1号干船坞北侧全景球机',
    ipAddress: '192.168.205.101',
    port: '554',
    username: 'admin',
    password: '••••••••',
    streamProtocol: 'RTSP',
    rtspUrl: 'rtsp://admin@192.168.205.101:554/h264/ch1/main/av_stream',
    apiUrl: 'http://192.168.205.101:7570',
    createdAt: '2026-04-10 09:15:00',
    positionX: 72.5,
    positionY: 14.0,
    positionZ: -45.2,
  },
  {
    id: 'CAM-002',
    seq: 2,
    code: 'CAM-1002',
    name: '3号码头登船梯口AI识别枪机',
    ipAddress: '192.168.205.102',
    port: '554',
    username: 'admin',
    password: '••••••••',
    streamProtocol: 'RTSP',
    rtspUrl: 'rtsp://admin@192.168.205.102:554/h264/ch1/main/av_stream',
    apiUrl: 'http://192.168.205.102:7570',
    createdAt: '2026-05-18 16:40:00',
    positionX: 14.0,
    positionY: 6.5,
    positionZ: -64.0,
  },
  {
    id: 'CAM-003',
    seq: 3,
    code: 'CAM-1003',
    name: '钢材切割车间安全帽识别球机',
    ipAddress: '192.168.205.103',
    port: '554',
    username: 'admin',
    password: '••••••••',
    streamProtocol: 'RTSP',
    rtspUrl: 'rtsp://admin@192.168.205.103:554/h264/ch1/main/av_stream',
    apiUrl: 'http://192.168.205.103:7570',
    createdAt: '2026-06-25 11:05:30',
    positionX: -56.0,
    positionY: 9.0,
    positionZ: 28.5,
  },
];

export const IOT_BASE_STATIONS_STORAGE_KEY = 'iot_base_station_devices_v1';
export const IOT_EXCITERS_STORAGE_KEY = 'iot_exciter_devices_v1';
export const IOT_GAS_DETECTORS_STORAGE_KEY = 'iot_gas_detector_devices_v1';
export const IOT_ALARMS_STORAGE_KEY = 'iot_alarm_devices_v1';
export const IOT_CAMERAS_STORAGE_KEY = 'iot_camera_devices_v1';

function readStoredList<T>(key: string, fallback: T[], normalize?: (item: T) => T): T[] {
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return normalize ? parsed.map(normalize) : parsed;
      }
      if (Array.isArray(parsed) && parsed.length === 0) {
        return [];
      }
    }
  } catch {
    // ignore storage read error
  }
  return normalize ? fallback.map(normalize) : [...fallback];
}

function writeStoredList<T>(key: string, list: T[], emitEvent = true): void {
  try {
    localStorage.setItem(key, JSON.stringify(list));
    if (emitEvent) {
      emitAppEvent(APP_EVENTS.DEVICES_UPDATED, { key, count: list.length });
    }
  } catch (err) {
    console.error(`Failed to persist devices for ${key}`, err);
  }
}

export function getStoredBaseStations(): BaseStationDevice[] {
  return readStoredList<BaseStationDevice>(
    IOT_BASE_STATIONS_STORAGE_KEY,
    initialBaseStations,
    (item) => ({ ...item, imageUrl: resolveDeviceImageUrl('main_station', item.imageUrl) })
  );
}

export function saveStoredBaseStations(list: BaseStationDevice[]): void {
  writeStoredList(
    IOT_BASE_STATIONS_STORAGE_KEY,
    list.map((item) => ({ ...item, imageUrl: resolveDeviceImageUrl('main_station', item.imageUrl) }))
  );
}

export function getStoredExciters(): ExciterDevice[] {
  return readStoredList<ExciterDevice>(
    IOT_EXCITERS_STORAGE_KEY,
    initialExciters,
    (item) => ({ ...item, imageUrl: resolveDeviceImageUrl('exciter', item.imageUrl) })
  );
}

export function saveStoredExciters(list: ExciterDevice[]): void {
  writeStoredList(
    IOT_EXCITERS_STORAGE_KEY,
    list.map((item) => ({ ...item, imageUrl: resolveDeviceImageUrl('exciter', item.imageUrl) }))
  );
}

export function getStoredGasDetectors(): GasDetectorDevice[] {
  return readStoredList<GasDetectorDevice>(
    IOT_GAS_DETECTORS_STORAGE_KEY,
    initialGasDetectors,
    (item) => ({ ...item, imageUrl: resolveDeviceImageUrl('gas_detector', item.imageUrl) })
  );
}

export function saveStoredGasDetectors(list: GasDetectorDevice[]): void {
  writeStoredList(
    IOT_GAS_DETECTORS_STORAGE_KEY,
    list.map((item) => ({ ...item, imageUrl: resolveDeviceImageUrl('gas_detector', item.imageUrl) }))
  );
}

export function getStoredAlarms(): AlarmDevice[] {
  return readStoredList<AlarmDevice>(
    IOT_ALARMS_STORAGE_KEY,
    initialAlarms,
    (item) => ({ ...item, imageUrl: resolveDeviceImageUrl('alarm', item.imageUrl) })
  );
}

export function saveStoredAlarms(list: AlarmDevice[]): void {
  writeStoredList(
    IOT_ALARMS_STORAGE_KEY,
    list.map((item) => ({ ...item, imageUrl: resolveDeviceImageUrl('alarm', item.imageUrl) }))
  );
}

export function getStoredCameras(): CameraDevice[] {
  return readStoredList<CameraDevice>(IOT_CAMERAS_STORAGE_KEY, initialCameras);
}

export function saveStoredCameras(list: CameraDevice[]): void {
  writeStoredList(IOT_CAMERAS_STORAGE_KEY, list);
}

/** 根据驾驶舱设备标识匹配物联设备台账中最新配置（含自定义修改后的实物图） */
export function resolveSpatialPhysicalImageUrl(params: {
  category: string;
  id?: string;
  code?: string;
  name?: string;
  electricFence?: string;
  imageUrl?: string;
}): string {
  const { category, id, code, name, imageUrl } = params;
  if (!isPhysicalPhotoDeviceType(category)) {
    return imageUrl || '';
  }

  const normalizeKey = (val?: string) => (val || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
  const idKey = normalizeKey(id);
  const codeKey = normalizeKey(code);
  const nameText = (name || '').trim();

  const pool: Array<{ id?: string; code?: string; sn?: string; name?: string; imageUrl?: string }> =
    category === 'main_station'
      ? getStoredBaseStations()
      : category === 'exciter'
        ? getStoredExciters()
        : category === 'gas_detector'
          ? getStoredGasDetectors()
          : getStoredAlarms();

  // 1. 优先精确匹配 id / code / sn
  const exactMatch = pool.find((item) => {
    const itemId = normalizeKey(item.id);
    const itemCode = normalizeKey(item.code);
    const itemSn = normalizeKey(item.sn);
    return (
      (idKey && (itemId === idKey || itemCode === idKey)) ||
      (codeKey && (itemCode === codeKey || itemSn === codeKey || itemId === codeKey))
    );
  });
  if (exactMatch) {
    return resolveDeviceImageUrl(category, exactMatch.imageUrl);
  }

  // 2. 次优匹配相似编号（如 BS-YARD-01 <-> BS-YARD-001, BS-LNG-01 <-> BS-LNG-001）或名称包含关系
  const fuzzyCode = (val?: string) => (val || '').trim().toUpperCase().replace(/-0*(\d+)$/, '-$1');
  const targetFuzzy = fuzzyCode(code);
  const fuzzyMatch = pool.find((item) => {
    if (targetFuzzy && item.code && fuzzyCode(item.code) === targetFuzzy) return true;
    if (nameText && item.name && (item.name.includes(nameText) || nameText.includes(item.name))) return true;
    return false;
  });
  if (fuzzyMatch) {
    return resolveDeviceImageUrl(category, fuzzyMatch.imageUrl);
  }

  // 3. 按关键词关联（如 1号干船坞 / LNG / VLCC / 龙门吊）
  const keywordMatch = pool.find((item) => {
    const itemName = item.name || '';
    if (nameText.includes('干船坞') && itemName.includes('干船坞')) return true;
    if (nameText.includes('LNG') && itemName.includes('LNG')) return true;
    if (nameText.includes('VLCC') && itemName.includes('VLCC')) return true;
    if (nameText.includes('龙门吊') && itemName.includes('龙门吊')) return true;
    return false;
  });
  if (keywordMatch) {
    return resolveDeviceImageUrl(category, keywordMatch.imageUrl);
  }

  return resolveDeviceImageUrl(category, imageUrl);
}

