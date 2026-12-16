/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * 物联设备管理配置模型、船型分层选项与初始预置设备数据集
 */

export type DeviceTab = 'main_station' | 'exciter' | 'gas_detector' | 'alarm' | 'camera';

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
