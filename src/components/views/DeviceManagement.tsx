import React, { useState, useMemo } from 'react';
import { 
  Search, 
  RotateCcw, 
  Plus, 
  Radio, 
  Trash2,
  X, 
  Flame,
  Volume2,
  Video,
  Calendar,
  Layers,
  Cpu,
  AlertTriangle,
  Ship,
  Info,
  MapPin,
  Crosshair,
  Building2,
  Compass,
  Check,
  Link,
  ShieldAlert,
  Eye,
  EyeOff,
  Globe,
  Lock,
  RefreshCw,
  Shield,
  Zap,
  Gauge,
  CheckCircle2,
  Tag
} from 'lucide-react';
import { MOCK_PROJECTS } from '@/src/data/mockProjects';
import { getStoredWorkfaces, WorkfaceRecord } from '@/src/data/workfaceData';
import { syncExcitersToSharedStorage, syncCamerasToSharedStorage } from '@/src/data/boardingPointData';
import { Shipyard3DScene, YardCameraPreset } from './Shipyard3DScene';
import { ShipModelLevel, SHIP_MODEL_LEVELS } from './Dashboard';
import { getShipFloorsForProject } from './shipyard3d/shipyardVessels';
import { useShipyard3DQuality } from './shipyard3d/shipyardQuality';

export type DeviceTab = 'main_station' | 'exciter' | 'gas_detector' | 'alarm' | 'camera';

// 关联作业面与船舶有限空间项定义 (支持多选、动态增删)
export interface DeviceAssociatedWorkface {
  id: string;               // 关联唯一ID
  type: 'workface' | 'confinedSpace'; // 类型: 全厂通用作业面 | 船舶工程有限空间
  workfaceId?: string;      // 作业面/空间ID
  name: string;             // 作业面/舱室名称
  code?: string;            // 编号 (如 WF-SEC-01)
  projectId?: string;       // 工程项目ID (若为有限空间)
  projectName?: string;     // 工程项目名称 (若为有限空间)
  modelLevel?: string;      // 船体分层ID (若为有限空间)
  modelLevelName?: string;  // 船体分层名称 (若为有限空间)
  yardZone?: string;        // 厂区功能分区名称 (若为全厂作业面)
  yardSubArea?: string;     // 厂区车间/工位名称 (若为全厂作业面)
  electricFence?: string;   // 关联电子围栏编号
}

// BIM 3D 模型分层定义
export interface ModelLayerOption {
  id: string; // 'deck' | 'middle' | 'bottom' | 'engine' | 'bridge'
  name: string;
  fullName: string;
  elevation: string;
  badgeBg: string;
  badgeText: string;
  badgeBorder: string;
  dotBg: string;
}

export const MODEL_LAYER_OPTIONS: ModelLayerOption[] = [
  {
    id: 'deck',
    name: '甲板层',
    fullName: '甲板层 (主甲板/露天作业区)',
    elevation: '+18.5m ~ +24.0m',
    badgeBg: 'bg-emerald-50',
    badgeText: 'text-emerald-700',
    badgeBorder: 'border-emerald-200',
    dotBg: 'bg-emerald-500'
  },
  {
    id: 'middle',
    name: '中舱层',
    fullName: '中舱层 (货舱上部/中层平台)',
    elevation: '+8.0m ~ +18.5m',
    badgeBg: 'bg-sky-50',
    badgeText: 'text-sky-700',
    badgeBorder: 'border-sky-200',
    dotBg: 'bg-sky-500'
  },
  {
    id: 'bottom',
    name: '底舱层',
    fullName: '底舱层 (双层底/压载密闭舱)',
    elevation: '0.0m ~ +8.0m',
    badgeBg: 'bg-fuchsia-50',
    badgeText: 'text-fuchsia-700',
    badgeBorder: 'border-fuchsia-200',
    dotBg: 'bg-fuchsia-500'
  },
  {
    id: 'engine',
    name: '机舱区',
    fullName: '机舱动力区 (主机/辅机与管系舱)',
    elevation: '-2.0m ~ +12.0m',
    badgeBg: 'bg-amber-50',
    badgeText: 'text-amber-700',
    badgeBorder: 'border-amber-200',
    dotBg: 'bg-amber-500'
  },
  {
    id: 'bridge',
    name: '驾驶台',
    fullName: '驾驶台 (上层建筑/驾控生活区)',
    elevation: '+24.0m ~ +36.0m',
    badgeBg: 'bg-purple-50',
    badgeText: 'text-purple-700',
    badgeBorder: 'border-purple-200',
    dotBg: 'bg-purple-500'
  }
];

export function getLayerOption(levelId?: string): ModelLayerOption | undefined {
  return MODEL_LAYER_OPTIONS.find(l => l.id === levelId);
}

// 定位衰减系数 (0~31) 对应覆盖范围半径距离 (50米递减到1米)
export function getCoverageRadiusByAttenuation(coeffStrOrNum: string | number): number {
  const coeff = Math.max(0, Math.min(31, Number(coeffStrOrNum) || 0));
  return Math.round(50 - (coeff * 49 / 31));
}

// 全厂作业面候选库 (选择“全厂通用设备”场景时关联，参考东南造船基地平面图与作业面管理)
export interface YardWorkfaceOption {
  id: string;
  code: string;
  name: string;
  zone: string;
  subArea: string;
  safetyOfficer: string;
  fenceCode: string;
  defaultPosition?: { x: number; y: number; z: number };
}

export const YARD_WORKFACE_OPTIONS: YardWorkfaceOption[] = [
  { id: 'WF-YARD-001', code: 'WF-SEC-01', name: '总组装焊平台一巨型分段拼对总组面', zone: '总装焊与分段建造区', subArea: '总组装焊平台一', safetyOfficer: '林海波', fenceCode: 'EF-SEC-01', defaultPosition: { x: 380.5, y: 0.02, z: -260.4 } },
  { id: 'WF-YARD-002', code: 'WF-SEC-02', name: '5071㎡涂装车间密闭喷砂除锈特涂面', zone: '涂装与表面处理区', subArea: '涂装车间', safetyOfficer: '郑文杰', fenceCode: 'EF-SEC-02', defaultPosition: { x: 410.2, y: 2.50, z: -310.8 } },
  { id: 'WF-YARD-003', code: 'WF-SEC-03', name: '128船台滑道搭载总装作业面', zone: '船台船坞与码头作业区', subArea: '128船台', safetyOfficer: '张立峰', fenceCode: 'EF-SEC-03', defaultPosition: { x: 290.0, y: 0.05, z: -180.0 } },
  { id: 'WF-YARD-004', code: 'WF-SEC-04', name: '100船台大合拢搭载作业面', zone: '船台船坞与码头作业区', subArea: '100船台', safetyOfficer: '陈志强', fenceCode: 'EF-SEC-04', defaultPosition: { x: 275.4, y: 0.02, z: -150.2 } },
  { id: 'WF-YARD-005', code: 'WF-SEC-05', name: '新舾装码头水上系泊调试作业面', zone: '船台船坞与码头作业区', subArea: '新舾装码头', safetyOfficer: '周卫国', fenceCode: 'EF-SEC-05', defaultPosition: { x: 190.8, y: 0.00, z: -95.6 } },
  { id: 'WF-YARD-006', code: 'WF-SEC-06', name: '制造部内场数控激光切割与下料面', zone: '加工与制造车间区', subArea: '数控切割区', safetyOfficer: '李建军', fenceCode: 'EF-SEC-06', defaultPosition: { x: 450.6, y: 1.20, z: -350.0 } },
  { id: 'WF-YARD-007', code: 'WF-SEC-07', name: '集配部管件冷拔加工及氩弧焊接面', zone: '加工与制造车间区', subArea: '管加工车间', safetyOfficer: '黄伟峰', fenceCode: 'EF-SEC-07', defaultPosition: { x: 420.0, y: 1.00, z: -320.0 } },
  { id: 'WF-YARD-008', code: 'WF-SEC-08', name: '全厂公共区域通用监管作业面', zone: '综合厂区', subArea: '主干道路网', safetyOfficer: '赵大鹏', fenceCode: 'EF-SEC-08', defaultPosition: { x: 350.0, y: 0.00, z: -200.0 } }
];

// 1. 主基站类型
export interface BaseStationDevice {
  id: string;
  seq: number;
  code: string;           // 基站编码
  name: string;           // 基站名称
  associationType?: 'global' | 'project'; // 关联模式: 全厂通用设备 | 造船项目
  projectId?: string;     // 项目ID (如 PRJ-2026-LNG01)
  project: string;        // 所属项目或全厂通用
  modelLevel?: string;    // 模型分层 (deck | middle | bottom | engine | bridge)
  modelLevelName?: string;// 模型分层名称
  workfaceId?: string;    // 关联作业面ID (全厂通用设备)
  workfaceName?: string;  // 关联作业面名称
  confinedSpaceName?: string; // 关联有限空间名称
  associatedWorkfaces?: DeviceAssociatedWorkface[]; // 扩展多作业面/有限空间关联列表
  status: '在线' | '离线'; // 基站状态
  recycleStatus: string;  // 基站回收状态（设备安装、已回收、维护中、待安装、临时撤场、拟拆除等）
  location: string;       // 安装位置
  floor?: string;         // 安装楼层
  signalLossTime?: number | string; // 信号丢失时间 (分钟)
  attenuationCoeff?: number | string; // 衰减系数
  coverageRange?: number | string; // 覆盖范围 (m)
  positionX?: number;     // 安装位置X轴
  positionY?: number;     // 安装位置Y轴
  positionZ?: number;     // 安装位置Z轴
  installationSite?: string; // 基站安装场所 (室外/室内/舱内/船台/码头)
  auxPositioning: '是' | '否'; // 辅助定位
  electricFence?: string; // 电子围栏
  lastUpdated?: string;   // 最后更新时间
  ipAddress?: string;     // IP地址
  macAddress?: string;    // MAC地址
  firmwareVersion?: string; // 固件版本
}

// 2. 气体探测器类型
export interface GasDetectorDevice {
  id: string;
  seq: number;
  createdAt: string;       // 创建时间
  sn: string;              // 设备SN
  name: string;            // 设备名称
  associationType?: 'global' | 'project'; // 关联模式: 全厂通用设备 | 造船项目
  projectId?: string;     // 项目ID
  project: string;         // 所属项目或全厂通用
  modelLevel?: string;    // 模型分层
  modelLevelName?: string;// 模型分层名称
  workfaceId?: string;    // 关联作业面ID (全厂通用设备)
  workfaceName?: string;  // 关联作业面名称
  confinedSpaceName?: string; // 关联有限空间名称
  associatedWorkfaces?: DeviceAssociatedWorkface[]; // 扩展多作业面/有限空间关联列表
  location: string;        // 安装位置
  floor?: string;          // 安装楼层
  positionX?: number;
  positionY?: number;
  positionZ?: number;
  installationSite?: string;
  electricFence?: string;
}

// 3. 声光报警器类型
export interface AlarmDevice {
  id: string;
  seq: number;
  createdAt: string;       // 创建时间
  sn: string;              // 设备SN
  name: string;            // 设备名称
  associationType?: 'global' | 'project'; // 关联模式: 全厂通用设备 | 造船项目
  projectId?: string;     // 项目ID
  project: string;         // 所属项目或全厂通用
  modelLevel?: string;    // 模型分层
  modelLevelName?: string;// 模型分层名称
  workfaceId?: string;    // 关联作业面ID (全厂通用设备)
  workfaceName?: string;  // 关联作业面名称
  confinedSpaceName?: string; // 关联有限空间名称
  associatedWorkfaces?: DeviceAssociatedWorkface[]; // 扩展多作业面/有限空间关联列表
  location: string;        // 安装位置
  floor?: string;          // 安装楼层
  positionX?: number;
  positionY?: number;
  positionZ?: number;
  installationSite?: string;
  electricFence?: string;
}

// 4. 摄像头类型
export interface CameraDevice {
  id: string;
  seq: number;
  code: string;            // 设备编码 (如 CAM-SEC-01)
  name: string;            // 设备名称 (如 总组平台一防爆全景球机)
  ipAddress: string;       // 摄像头IP地址
  port?: string;           // 端口 (默认 554)
  username?: string;       // 登录用户名
  password?: string;       // 登录密码
  streamProtocol?: string; // 拉流协议 (RTSP / RTMP / HLS / GB28181)
  rtspUrl: string;         // 拉流串 (如 rtsp://admin:123456@192.168.205.110:554/h264/ch1/main/av_stream)
  apiUrl?: string;         // API接口 (可选)
  createdAt: string;       // 创建时间
  positionX?: number;
  positionY?: number;
  positionZ?: number;
}

// 激励器设备类型 (与主基站业务要素一致)
export type ExciterDevice = BaseStationDevice;

// 初始数据：激励器
const initialExciters: ExciterDevice[] = [
  {
    id: 'EX-01',
    seq: 1,
    code: 'EX-CODE-01',
    name: '1#液货舱激励器',
    associationType: 'project',
    projectId: 'PRJ-2026-LNG01',
    project: '17.4万m³ 薄膜型大型LNG船 1号舰',
    modelLevel: 'middle',
    modelLevelName: '中舱层 (货舱上部/中层平台)',
    status: '在线',
    recycleStatus: '设备安装',
    location: '1#液货舱左舷',
    floor: '2',
    signalLossTime: 3,
    attenuationCoeff: '0',
    coverageRange: '40',
    positionX: 350.20,
    positionY: 10.10,
    positionZ: -150.40,
    installationSite: '舱内',
    auxPositioning: '是',
    electricFence: 'EF-LNG-CS01',
    lastUpdated: '2026-09-01 10:15:20',
    ipAddress: '192.168.10.151',
    macAddress: '22:6D:7E:CD:5B:E1',
    firmwareVersion: 'v1.2.0'
  },
  {
    id: 'EX-02',
    seq: 2,
    code: 'EX-CODE-02',
    name: '机舱动力区激励器',
    associationType: 'global',
    projectId: '',
    project: '全厂通用设备',
    modelLevel: 'all',
    modelLevelName: '全厂公共区域',
    workfaceId: 'WF-YARD-001',
    workfaceName: '总组装焊平台一巨型分段拼对总组面',
    status: '在线',
    recycleStatus: '设备安装',
    location: '机舱中央集控室',
    floor: '1',
    signalLossTime: 0,
    attenuationCoeff: '0',
    coverageRange: '50',
    positionX: 280.10,
    positionY: 5.40,
    positionZ: -90.20,
    installationSite: '室内',
    auxPositioning: '是',
    electricFence: 'EF-SEC-01',
    lastUpdated: '2026-09-01 11:00:00',
    ipAddress: '192.168.10.152',
    macAddress: '22:6D:7E:CD:5B:E2',
    firmwareVersion: 'v1.2.0'
  },
  {
    id: 'EX-03',
    seq: 3,
    code: 'EX-BOARD-01',
    name: '左舷主舷梯船上侧激励器',
    associationType: 'project',
    projectId: 'PRJ-2026-LNG01',
    project: '17.4万m³ 薄膜型大型LNG船 1号舰',
    modelLevel: 'deck',
    modelLevelName: '甲板层 (主甲板/露天作业区)',
    status: '在线',
    recycleStatus: '设备安装',
    location: '左舷登船舷梯上口（主甲板侧）',
    floor: '1',
    signalLossTime: 3,
    attenuationCoeff: '16',
    coverageRange: '25',
    positionX: 318.40,
    positionY: 19.20,
    positionZ: -118.60,
    installationSite: '码头',
    auxPositioning: '是',
    electricFence: 'EF-LNG-DECK01',
    lastUpdated: '2026-09-02 08:30:00',
    ipAddress: '192.168.10.153',
    macAddress: '22:6D:7E:CD:5B:E3',
    firmwareVersion: 'v1.2.1'
  },
  {
    id: 'EX-04',
    seq: 4,
    code: 'EX-BOARD-02',
    name: '左舷主舷梯地面侧激励器',
    associationType: 'project',
    projectId: 'PRJ-2026-LNG01',
    project: '17.4万m³ 薄膜型大型LNG船 1号舰',
    modelLevel: 'deck',
    modelLevelName: '甲板层 (主甲板/露天作业区)',
    status: '在线',
    recycleStatus: '设备安装',
    location: '左舷登船舷梯下口（船台地面侧）',
    floor: '1',
    signalLossTime: 3,
    attenuationCoeff: '16',
    coverageRange: '25',
    positionX: 306.80,
    positionY: 18.80,
    positionZ: -112.40,
    installationSite: '码头',
    auxPositioning: '是',
    electricFence: 'EF-LNG-DECK01',
    lastUpdated: '2026-09-02 08:32:00',
    ipAddress: '192.168.10.154',
    macAddress: '22:6D:7E:CD:5B:E4',
    firmwareVersion: 'v1.2.1'
  }
];

// 初始数据：主基站
const initialBaseStations: BaseStationDevice[] = [
  {
    id: 'BS-01',
    seq: 1,
    code: 'BS-SEC-01',
    name: '1#船台高精度定位主基站',
    associationType: 'global',
    projectId: '',
    project: '全厂通用设备',
    modelLevel: 'all',
    modelLevelName: '全厂公共区域',
    workfaceId: 'WF-YARD-001',
    workfaceName: '总组装焊平台一巨型分段拼对总组面',
    status: '在线',
    recycleStatus: '设备安装',
    location: '1#船台合拢区',
    floor: '',
    signalLossTime: 5,
    attenuationCoeff: '0',
    coverageRange: '50',
    positionX: 380.50,
    positionY: 0.02,
    positionZ: -260.40,
    installationSite: '室外',
    auxPositioning: '否',
    electricFence: 'EF-SEC-01',
    lastUpdated: '2026-08-29 21:19:43',
    ipAddress: '192.168.10.111',
    macAddress: '11:5D:6D:BC:4A:D7',
    firmwareVersion: 'v2.4.12'
  },
  {
    id: 'BS-02',
    seq: 2,
    code: '115D6DBC4AD7593354',
    name: '7号船台基站',
    associationType: 'project',
    projectId: 'PRJ-2026-LNG01',
    project: '17.4万m³ 薄膜型大型LNG船 1号舰',
    modelLevel: 'bottom',
    modelLevelName: '底舱层 (双层底/压载密闭舱)',
    status: '在线',
    recycleStatus: '设备安装',
    location: '2万吨船台尾段',
    floor: '5',
    signalLossTime: 0,
    attenuationCoeff: '0',
    coverageRange: '50',
    positionX: 312.50,
    positionY: 12.80,
    positionZ: -180.20,
    installationSite: '舱内',
    auxPositioning: '是',
    electricFence: 'EF-LNG-CS02',
    lastUpdated: '2026-08-29 21:17:38',
    ipAddress: '192.168.10.107',
    macAddress: '11:5D:6D:BC:33:54',
    firmwareVersion: 'v2.4.12'
  },
  {
    id: 'BS-03',
    seq: 3,
    code: '115D6DBC4AD7595354',
    name: '5（使用中）',
    associationType: 'project',
    projectId: 'PRJ-2026-BOX12',
    project: '24,000 TEU 超大型集装箱船',
    modelLevel: 'engine',
    modelLevelName: '机舱动力区 (主机/辅机与管系舱)',
    status: '离线',
    recycleStatus: '设备安装',
    location: '机电仓库',
    floor: '5',
    signalLossTime: 5,
    attenuationCoeff: '0',
    coverageRange: '50',
    positionX: 240.50,
    positionY: 4.00,
    positionZ: -110.00,
    auxPositioning: '是',
    electricFence: 'EF-BOX-CS02',
    lastUpdated: '2026-08-29 21:03:17',
    ipAddress: '192.168.10.105',
    macAddress: '11:5D:6D:BC:53:54',
    firmwareVersion: 'v2.4.10'
  },
  {
    id: 'BS-04',
    seq: 4,
    code: '115D6DBC4AD7595754',
    name: '8',
    associationType: 'global',
    projectId: '',
    project: '全厂通用设备',
    modelLevel: 'all',
    modelLevelName: '全厂公共区域',
    workfaceId: 'WF-YARD-005',
    workfaceName: '新舾装码头水上系泊调试作业面',
    status: '离线',
    recycleStatus: '临时撤场',
    location: '登船口',
    floor: '5',
    signalLossTime: 0,
    attenuationCoeff: '0',
    coverageRange: '50m',
    positionX: 190.80,
    positionY: 0.00,
    positionZ: -95.60,
    auxPositioning: '否',
    electricFence: 'EF-SEC-05',
    lastUpdated: '2026-08-29 21:05:00',
    ipAddress: '192.168.10.108',
    macAddress: '11:5D:6D:BC:57:54',
    firmwareVersion: 'v2.4.08'
  },
  {
    id: 'BS-05',
    seq: 5,
    code: '115D6DBC4AD7594A54',
    name: '13',
    associationType: 'project',
    projectId: 'PRJ-2026-TANK02',
    project: '30万吨 VLCC 超大型原油船',
    modelLevel: 'deck',
    modelLevelName: '甲板层 (主甲板/露天作业区)',
    status: '离线',
    recycleStatus: '设备安装',
    location: '4号浮动码头路口',
    floor: '5',
    signalLossTime: 19,
    attenuationCoeff: '19',
    coverageRange: '23m',
    positionX: 330.00,
    positionY: 9.00,
    positionZ: -160.00,
    auxPositioning: '是',
    electricFence: 'EF-TANK-CS01',
    lastUpdated: '2026-08-29 21:09:37',
    ipAddress: '192.168.10.113',
    macAddress: '11:5D:6D:BC:4A:54',
    firmwareVersion: 'v2.4.12'
  },
  {
    id: 'BS-06',
    seq: 6,
    code: '115D6DBC4AD7591752',
    name: '15',
    associationType: 'global',
    projectId: '',
    project: '全厂通用设备',
    workfaceId: 'WF-YARD-008',
    workfaceName: '全厂公共区域通用监管作业面',
    status: '在线',
    recycleStatus: '设备安装',
    location: '北区办公楼',
    floor: '5',
    signalLossTime: 19,
    attenuationCoeff: '19',
    coverageRange: '23m',
    positionX: 350.00,
    positionY: 0.00,
    positionZ: -200.00,
    auxPositioning: '是',
    electricFence: 'EF-SEC-08',
    lastUpdated: '2026-08-29 21:17:42',
    ipAddress: '192.168.10.115',
    macAddress: '11:5D:6D:BC:17:52',
    firmwareVersion: 'v2.4.12'
  },
  {
    id: 'BS-07',
    seq: 7,
    code: '115D6DBC4AD7595654',
    name: '14',
    associationType: 'project',
    projectId: 'PRJ-2026-LNG01',
    project: '17.4万m³ 薄膜型大型LNG船 1号舰',
    modelLevel: 'middle',
    modelLevelName: '中舱层 (货舱上部/中层平台)',
    status: '在线',
    recycleStatus: '设备安装',
    location: '一号轨道路口',
    floor: '5',
    signalLossTime: 19,
    attenuationCoeff: '19',
    coverageRange: '23m',
    positionX: 350.20,
    positionY: 10.10,
    positionZ: -150.40,
    auxPositioning: '是',
    electricFence: 'EF-LNG-CS01',
    lastUpdated: '2026-08-29 21:21:33',
    ipAddress: '192.168.10.114',
    macAddress: '11:5D:6D:BC:56:54',
    firmwareVersion: 'v2.4.12'
  },
  {
    id: 'BS-08',
    seq: 8,
    code: '115D6DBC4AD7595454',
    name: '16',
    associationType: 'project',
    projectId: 'PRJ-2026-BULK04',
    project: '82,000 DWT 卡姆萨尔型散货船',
    modelLevel: 'bridge',
    modelLevelName: '驾驶台 (上层建筑/驾控生活区)',
    status: '在线',
    recycleStatus: '设备安装',
    location: '露天专焊10T中',
    floor: '5',
    signalLossTime: 19,
    attenuationCoeff: '19',
    coverageRange: '23m',
    positionX: 280.00,
    positionY: 6.00,
    positionZ: -120.00,
    auxPositioning: '是',
    electricFence: 'EF-BULK-CS01',
    lastUpdated: '2026-08-29 21:20:01',
    ipAddress: '192.168.10.116',
    macAddress: '11:5D:6D:BC:54:54',
    firmwareVersion: 'v2.4.11'
  }
];

// 初始数据：气体探测器 (包含地图三维坐标与关联作业面/工程项目)
const initialGasDetectors: GasDetectorDevice[] = [
  { id: 'GD-01', seq: 1, createdAt: '2026-08-20 14:32:59', sn: '866833080749440', name: '机舱双燃料气体在线探头', associationType: 'project', projectId: 'PRJ-2026-LNG01', project: '17.4万m³ 薄膜型大型LNG船 1号舰', modelLevel: 'engine', modelLevelName: '机舱动力区 (主机/辅机与管系舱)', location: '517-9号船机舱', floor: '', positionX: 312.50, positionY: 12.80, positionZ: -180.20, electricFence: 'EF-LNG-CS02' },
  { id: 'GD-02', seq: 2, createdAt: '2026-08-20 14:32:46', sn: '866833080749051', name: '1#液货舱防爆四合一气体监测仪', associationType: 'project', projectId: 'PRJ-2026-LNG01', project: '17.4万m³ 薄膜型大型LNG船 1号舰', modelLevel: 'bottom', modelLevelName: '底舱层 (双层底/压载密闭舱)', location: '1#液货舱底板', floor: '', positionX: 350.20, positionY: 10.10, positionZ: -150.40, electricFence: 'EF-LNG-CS01' },
  { id: 'GD-03', seq: 3, createdAt: '2026-08-20 14:32:32', sn: '866833080749630', name: '10#箱位下部受限空间监测探头', associationType: 'project', projectId: 'PRJ-2026-BOX12', project: '24,000 TEU 超大型集装箱船', modelLevel: 'engine', modelLevelName: '机舱动力区 (主机/辅机与管系舱)', location: '平船台机舱', floor: '', positionX: 260.00, positionY: 3.50, positionZ: -140.00, electricFence: 'EF-BOX-CS01' },
  { id: 'GD-04', seq: 4, createdAt: '2026-08-20 14:32:17', sn: '866833080748954', name: '制造内场激光切割氧气浓度仪', associationType: 'global', projectId: '', project: '全厂通用设备', workfaceId: 'WF-YARD-006', workfaceName: '制造部内场数控激光切割与下料面', location: '预处理车间', floor: '', positionX: 450.60, positionY: 1.20, positionZ: -350.00, electricFence: 'EF-SEC-06' },
  { id: 'GD-05', seq: 5, createdAt: '2026-08-20 14:31:56', sn: '866833080749267', name: '货油舱洗舱深井可燃气体探头', associationType: 'project', projectId: 'PRJ-2026-TANK02', project: '30万吨 VLCC 超大型原油船', modelLevel: 'engine', modelLevelName: '机舱动力区 (主机/辅机与管系舱)', location: '628-7机舱', floor: '', positionX: 330.00, positionY: 9.00, positionZ: -160.00, electricFence: 'EF-TANK-CS01' },
  { id: 'GD-06', seq: 6, createdAt: '2026-08-20 14:31:41', sn: '866833080749283', name: '双层底边压载舱氧含量探头', associationType: 'project', projectId: 'PRJ-2026-TANK02', project: '30万吨 VLCC 超大型原油船', modelLevel: 'bottom', modelLevelName: '底舱层 (双层底/压载密闭舱)', location: '628-8机舱', floor: '', positionX: 310.00, positionY: 2.00, positionZ: -130.00, electricFence: 'EF-TANK-CS02' },
  { id: 'GD-07', seq: 7, createdAt: '2026-08-20 14:31:26', sn: '866833080749689', name: '艏楼压载泵舱防爆监测仪', associationType: 'project', projectId: 'PRJ-2026-LNG01', project: '17.4万m³ 薄膜型大型LNG船 1号舰', modelLevel: 'middle', modelLevelName: '中舱层 (货舱上部/中层平台)', location: '716-10机舱', floor: '', positionX: 395.00, positionY: 18.50, positionZ: -280.00, electricFence: 'EF-LNG-CS03' },
  { id: 'GD-08', seq: 8, createdAt: '2026-08-20 14:31:12', sn: '866833080909333', name: '涂装车间VOC与可燃气体检测仪', associationType: 'global', projectId: '', project: '全厂通用设备', workfaceId: 'WF-YARD-002', workfaceName: '5071㎡涂装车间密闭喷砂除锈特涂面', location: '涂装车间', floor: '', positionX: 410.20, positionY: 2.50, positionZ: -310.80, electricFence: 'EF-SEC-02' },
  { id: 'GD-09', seq: 9, createdAt: '2026-08-20 14:30:58', sn: '866833080749341', name: '危化品库特种气体泄漏巡检仪', associationType: 'global', projectId: '', project: '全厂通用设备', workfaceId: 'WF-YARD-008', workfaceName: '全厂公共区域通用监管作业面', location: '危化品仓库', floor: '', positionX: 350.00, positionY: 0.00, positionZ: -200.00, electricFence: 'EF-SEC-08' },
  { id: 'GD-10', seq: 10, createdAt: '2026-08-20 14:30:42', sn: '866833080749317', name: '散货船大舱舷侧隔舱氧量探头', associationType: 'project', projectId: 'PRJ-2026-BULK04', project: '82,000 DWT 卡姆萨尔型散货船', modelLevel: 'engine', modelLevelName: '机舱动力区 (主机/辅机与管系舱)', location: '14500-3机舱', floor: '', positionX: 280.00, positionY: 6.00, positionZ: -120.00, electricFence: 'EF-BULK-CS01' }
];

// 初始数据：声光报警器 (包含地图三维坐标与关联作业面/工程项目)
const initialAlarms: AlarmDevice[] = [
  { id: 'AL-01', seq: 1, createdAt: '2026-08-20 14:35:57', sn: '867655086345884', name: '机舱出入口缺氧联动防爆报警器', associationType: 'project', projectId: 'PRJ-2026-LNG01', project: '17.4万m³ 薄膜型大型LNG船 1号舰', modelLevel: 'engine', modelLevelName: '机舱动力区', location: '145-3机舱', floor: '', positionX: 312.50, positionY: 12.80, positionZ: -180.20, electricFence: 'EF-LNG-CS02' },
  { id: 'AL-02', seq: 2, createdAt: '2026-08-20 14:35:29', sn: '867655086341883', name: '1#舱口受限空间警戒广播器', associationType: 'project', projectId: 'PRJ-2026-LNG01', project: '17.4万m³ 薄膜型大型LNG船 1号舰', modelLevel: 'middle', modelLevelName: '中舱层', location: '519-1机舱', floor: '', positionX: 350.20, positionY: 10.10, positionZ: -150.40, electricFence: 'EF-LNG-CS01' },
  { id: 'AL-03', seq: 3, createdAt: '2026-08-20 14:35:17', sn: '867655086341560', name: '洗舱深井动火警戒声光联动器', associationType: 'project', projectId: 'PRJ-2026-TANK02', project: '30万吨 VLCC 超大型原油船', modelLevel: 'engine', modelLevelName: '机舱动力区', location: '628-7机舱', floor: '', positionX: 330.00, positionY: 9.00, positionZ: -160.00, electricFence: 'EF-TANK-CS01' },
  { id: 'AL-04', seq: 4, createdAt: '2026-08-20 14:35:05', sn: '867655085879206', name: '集配部管件焊接高分贝警报器', associationType: 'global', projectId: '', project: '全厂通用设备', workfaceId: 'WF-YARD-007', workfaceName: '集配部管件冷拔加工及氩弧焊接面', location: '气瓶集中存放区', floor: '', positionX: 420.00, positionY: 1.00, positionZ: -320.00, electricFence: 'EF-SEC-07' },
  { id: 'AL-05', seq: 5, createdAt: '2026-08-20 14:34:51', sn: '867655086346148', name: '总组平台一吊运防碰声光器', associationType: 'global', projectId: '', project: '全厂通用设备', workfaceId: 'WF-YARD-001', workfaceName: '总组装焊平台一巨型分段拼对总组面', location: '总组装焊平台一', floor: '', positionX: 380.50, positionY: 0.02, positionZ: -260.40, electricFence: 'EF-SEC-01' },
  { id: 'AL-06', seq: 6, createdAt: '2026-08-20 14:34:40', sn: '867655086344929', name: '集装箱导轨高空坠落声光告警器', associationType: 'project', projectId: 'PRJ-2026-BOX12', project: '24,000 TEU 超大型集装箱船', modelLevel: 'deck', modelLevelName: '甲板层', location: '716-10机舱', floor: '', positionX: 260.00, positionY: 3.50, positionZ: -140.00, electricFence: 'EF-BOX-CS01' },
  { id: 'AL-07', seq: 7, createdAt: '2026-08-20 14:34:27', sn: '867655085878844', name: '双层底边舱狭窄作业撤离喇叭', associationType: 'project', projectId: 'PRJ-2026-TANK02', project: '30万吨 VLCC 超大型原油船', modelLevel: 'bottom', modelLevelName: '底舱层', location: '628-8机舱', floor: '', positionX: 310.00, positionY: 2.00, positionZ: -130.00, electricFence: 'EF-TANK-CS02' },
  { id: 'AL-08', seq: 8, createdAt: '2026-08-20 14:34:14', sn: '867655086346221', name: '128船台滑道搭载警戒声光器', associationType: 'global', projectId: '', project: '全厂通用设备', workfaceId: 'WF-YARD-003', workfaceName: '128船台滑道搭载总装作业面', location: '128船台滑道', floor: '', positionX: 290.00, positionY: 0.05, positionZ: -180.00, electricFence: 'EF-SEC-03' },
  { id: 'AL-09', seq: 9, createdAt: '2026-08-20 14:33:59', sn: '867655086347864', name: '新舾装码头水上动火警戒器', associationType: 'global', projectId: '', project: '全厂通用设备', workfaceId: 'WF-YARD-005', workfaceName: '新舾装码头水上系泊调试作业面', location: '新舾装码头', floor: '', positionX: 190.80, positionY: 0.00, positionZ: -95.60, electricFence: 'EF-SEC-05' },
  { id: 'AL-10', seq: 10, createdAt: '2026-08-19 14:49:25', sn: '867655086345926', name: '涂装防爆车间溶剂超标联动器', associationType: 'global', projectId: '', project: '全厂通用设备', workfaceId: 'WF-YARD-002', workfaceName: '5071㎡涂装车间密闭喷砂除锈特涂面', location: '涂装车间', floor: '', positionX: 410.20, positionY: 2.50, positionZ: -310.80, electricFence: 'EF-SEC-02' }
];

// 初始数据：摄像头 (包含流配置与三维坐标)
const initialCameras: CameraDevice[] = [
  { id: 'CAM-01', seq: 1, code: 'CAM-SEC-01', name: '总组平台一防爆全景球机', ipAddress: '192.168.205.110', port: '554', username: 'admin', password: 'Ship@2026', streamProtocol: 'RTSP', rtspUrl: 'rtsp://admin:Ship@2026@192.168.205.110:554/h264/ch1/main/av_stream', apiUrl: 'http://192.168.205.110:7571', createdAt: '2026-06-10 16:49:35', positionX: 380.50, positionY: 0.02, positionZ: -260.40 },
  { id: 'CAM-02', seq: 2, code: 'CAM-LNG-02', name: '1#液货舱绝热合拢高点监控球机', ipAddress: '192.168.205.111', port: '554', username: 'admin', password: 'Ship@2026', streamProtocol: 'RTSP', rtspUrl: 'rtsp://admin:Ship@2026@192.168.205.111:554/h264/ch1/main/av_stream', apiUrl: 'http://192.168.205.111:7570', createdAt: '2026-05-13 13:47:20', positionX: 350.20, positionY: 10.10, positionZ: -150.40 },
  { id: 'CAM-03', seq: 3, code: 'CAM-SEC-03', name: '128船台滑道搭载高清监控枪机', ipAddress: '192.168.205.112', port: '554', username: 'operator', password: 'Sec#2026', streamProtocol: 'RTSP', rtspUrl: 'rtsp://operator:Sec#2026@192.168.205.112:554/Streaming/Channels/101', apiUrl: 'http://192.168.205.112:7572', createdAt: '2026-05-13 13:47:04', positionX: 290.00, positionY: 0.05, positionZ: -180.00 },
  { id: 'CAM-04', seq: 4, code: 'CAM-BOX-04', name: '10#箱位下部受限空间红外布控球', ipAddress: '192.168.205.113', port: '554', username: 'admin', password: 'Box@2026', streamProtocol: 'RTSP', rtspUrl: 'rtsp://admin:Box@2026@192.168.205.113:554/cam/realmonitor?channel=1&subtype=0', apiUrl: 'http://192.168.205.113:7573', createdAt: '2026-05-10 11:20:15', positionX: 260.00, positionY: 3.50, positionZ: -140.00 },
  { id: 'CAM-05', seq: 5, code: 'CAM-PAINT-05', name: '涂装车间密闭防爆监控摄像机', ipAddress: '192.168.205.114', port: '554', username: 'admin', password: 'Paint@2026', streamProtocol: 'RTSP', rtspUrl: 'rtsp://admin:Paint@2026@192.168.205.114:554/live/cam_05', apiUrl: 'http://192.168.205.114:7574', createdAt: '2026-04-28 09:30:00', positionX: 410.20, positionY: 2.50, positionZ: -310.80 }
];

export function DeviceManagement() {
  // 当前激活的设备 Tab 页 (主基站 | 气体探测器 | 声光报警器 | 摄像头)
  const [activeTab, setActiveTab] = useState<DeviceTab>('main_station');

  // 数据列表状态
  const [baseStations, setBaseStations] = useState<BaseStationDevice[]>(initialBaseStations);
  const [exciters, setExciters] = useState<ExciterDevice[]>(initialExciters);
  const [gasDetectors, setGasDetectors] = useState<GasDetectorDevice[]>(initialGasDetectors);
  const [alarms, setAlarms] = useState<AlarmDevice[]>(initialAlarms);
  const [cameras, setCameras] = useState<CameraDevice[]>(initialCameras);

  // 将激励器与摄像头列表同步至共享存储，便于船舶项目登船点配置直接关联
  React.useEffect(() => {
    syncExcitersToSharedStorage(exciters);
  }, [exciters]);

  React.useEffect(() => {
    syncCamerasToSharedStorage(cameras);
  }, [cameras]);

  // 1. 搜索条件
  const [searchCode, setSearchCode] = useState<string>('');        // 设备编码/SN/设备名称
  const [selectedProject, setSelectedProject] = useState<string>(''); // 所属项目
  const [selectedModelLevel, setSelectedModelLevel] = useState<string>(''); // 模型分层
  const [startDate, setStartDate] = useState<string>('');          // 开始日期（摄像头专用）
  const [endDate, setEndDate] = useState<string>('');            // 结束日期（摄像头专用）

  // 生效的查询条件
  const [activeQuery, setActiveQuery] = useState({
    code: '',
    project: '',
    modelLevel: '',
    startDate: '',
    endDate: ''
  });

  // 模态框与选中的设备
  const [modalMode, setModalMode] = useState<'create' | 'edit' | 'detail' | null>(null);
  const [selectedDevice, setSelectedDevice] = useState<any>(null);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [isMapPickerOpen, setIsMapPickerOpen] = useState<boolean>(false);
  const [mapViewDevice, setMapViewDevice] = useState<any | null>(null);
  const [showCameraPassword, setShowCameraPassword] = useState<boolean>(false);
  const [showDetailCameraPassword, setShowDetailCameraPassword] = useState<boolean>(false);

  // 驾驶舱同步 3D 坐标拾取器状态
  const [qualityMode, setQualityMode] = useShipyard3DQuality();
  const [pickerViewScope, setPickerViewScope] = useState<'yard' | 'project'>('yard');
  const [pickerProjectId, setPickerProjectId] = useState<string>(MOCK_PROJECTS[0].id);
  const [pickerModelLevel, setPickerModelLevel] = useState<ShipModelLevel>('all');
  const [pickerFloor, setPickerFloor] = useState<number | 'all'>('all');
  const [pickerCameraPreset, setPickerCameraPreset] = useState<YardCameraPreset>('overview');
  const [pickerPresetVersion, setPickerPresetVersion] = useState<number>(0);
  const [pickerShowFenceLayer, setPickerShowFenceLayer] = useState<boolean>(true);
  const [pickerShowLabels, setPickerShowLabels] = useState<boolean>(true);
  const [tempPickCoords, setTempPickCoords] = useState<{ x: number; y: number; z: number } | null>(null);

  // 驾驶舱同步 3D 详情查看视角状态
  const [viewModalCameraPreset, setViewModalCameraPreset] = useState<YardCameraPreset>('overview');
  const [viewModalPresetVersion, setViewModalPresetVersion] = useState<number>(0);
  const [viewModalShowFenceLayer, setViewModalShowFenceLayer] = useState<boolean>(true);
  const [viewModalShowLabels, setViewModalShowLabels] = useState<boolean>(true);
  const [viewModalModelLevel, setViewModalModelLevel] = useState<ShipModelLevel>('all');

  React.useEffect(() => {
    if (!mapViewDevice) return;
    setViewModalCameraPreset('overview');
    setViewModalPresetVersion((v) => v + 1);
    setViewModalShowFenceLayer(true);
    setViewModalShowLabels(true);
    const isCam = activeTab === 'camera' || 'rtspUrl' in mapViewDevice;
    if (isCam || mapViewDevice.associationType === 'global' || mapViewDevice.project === '全厂通用设备') {
      setViewModalModelLevel('all');
    } else {
      const lvl = (mapViewDevice.modelLevel as ShipModelLevel) || 'all';
      setViewModalModelLevel(
        ['all', 'deck', 'middle', 'bottom', 'engine', 'bridge'].includes(lvl) ? lvl : 'all'
      );
    }
  }, [mapViewDevice, activeTab]);

  // 表单校验与提示状态
  const [formError, setFormError] = useState<string | null>(null);

  // 表单临时编辑状态
  const [formFields, setFormFields] = useState<Record<string, any>>({});

  const openMapPicker = () => {
    const useYard = activeTab === 'camera' || formFields.associationType === 'global';
    const matchedPrjId =
      formFields.projectId ||
      MOCK_PROJECTS.find((p) => p.name === formFields.project)?.id ||
      MOCK_PROJECTS[0].id;
    const rawLevel = formFields.modelLevel as ShipModelLevel | undefined;
    const validLevel: ShipModelLevel =
      !useYard && rawLevel && ['all', 'deck', 'middle', 'bottom', 'engine', 'bridge'].includes(rawLevel)
        ? rawLevel
        : 'all';

    setPickerViewScope(useYard ? 'yard' : 'project');
    setPickerProjectId(matchedPrjId);
    setPickerModelLevel(validLevel);
    setPickerFloor('all');
    setPickerCameraPreset('overview');
    setPickerPresetVersion((v) => v + 1);

    const hasExisting =
      formFields.positionX !== null &&
      formFields.positionX !== undefined &&
      formFields.positionX !== '' &&
      !isNaN(Number(formFields.positionX));
    setTempPickCoords(
      hasExisting
        ? {
            x: Number(Number(formFields.positionX).toFixed(2)),
            y: Number(Number(formFields.positionY ?? 0).toFixed(2)),
            z: Number(Number(formFields.positionZ ?? 0).toFixed(2)),
          }
        : null
    );
    setIsMapPickerOpen(true);
  };

  const confirmMapPicker = () => {
    if (tempPickCoords) {
      setFormFields((prev) => ({
        ...prev,
        positionX: tempPickCoords.x,
        positionY: tempPickCoords.y,
        positionZ: tempPickCoords.z,
      }));
      setFormError(null);
    }
    setIsMapPickerOpen(false);
  };

  // 实时同步加载系统作业面数据
  const [storedWorkfaces, setStoredWorkfaces] = useState<WorkfaceRecord[]>(() => {
    try {
      return getStoredWorkfaces();
    } catch {
      return [];
    }
  });

  React.useEffect(() => {
    const handleUpdate = () => {
      try {
        setStoredWorkfaces(getStoredWorkfaces());
      } catch {}
    };
    window.addEventListener('workfaces_updated', handleUpdate);
    return () => window.removeEventListener('workfaces_updated', handleUpdate);
  }, []);

  // 全厂作业面候选库 (整合系统存储与内置全厂作业面)
  const allYardOptions = useMemo(() => {
    const fromStorage = storedWorkfaces
      .filter(w => w.belongingType === 'yard')
      .map(w => ({
        id: w.id,
        code: w.code,
        name: w.name,
        zone: w.yardZoneName || '总装焊与分段建造区',
        subArea: w.yardSubAreaName || '标准工位',
        safetyOfficer: w.safetyOfficer || '',
        fenceCode: `EF-${w.code?.replace('WF-', '') || 'SEC-01'}`
      }));
    const seen = new Set(fromStorage.map(y => y.id));
    const merged = [...fromStorage];
    YARD_WORKFACE_OPTIONS.forEach(opt => {
      if (!seen.has(opt.id)) {
        merged.push(opt);
      }
    });
    return merged;
  }, [storedWorkfaces]);

  // 模态框中动态增删关联作业面/有限空间的表单状态
  const [isAddingAssoc, setIsAddingAssoc] = useState<boolean>(false);
  const [newAssocType, setNewAssocType] = useState<'workface' | 'confinedSpace'>('workface');
  const [newYardWfId, setNewYardWfId] = useState<string>(YARD_WORKFACE_OPTIONS[0].id);
  const [newPrjId, setNewPrjId] = useState<string>(MOCK_PROJECTS[0].id);
  const [newModelLevel, setNewModelLevel] = useState<string>(MODEL_LAYER_OPTIONS[1].id);
  const [newSpaceName, setNewSpaceName] = useState<string>('');

  // 添加关联作业面/有限空间
  const handleAddAssociation = () => {
    const currentAssocs: DeviceAssociatedWorkface[] = formFields.associatedWorkfaces || [];

    if (newAssocType === 'workface') {
      const matched = allYardOptions.find(w => w.id === newYardWfId) || allYardOptions[0];
      if (currentAssocs.some(a => a.type === 'workface' && (a.workfaceId === matched.id || a.name === matched.name))) {
        setFormError(`作业面【${matched.name}】已在关联列表中，请勿重复添加`);
        return;
      }
      const newAssoc: DeviceAssociatedWorkface = {
        id: `assoc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type: 'workface',
        workfaceId: matched.id,
        name: matched.name,
        code: matched.code,
        yardZone: matched.zone,
        yardSubArea: matched.subArea,
        electricFence: matched.fenceCode || 'EF-SEC-01'
      };
      const updated = [...currentAssocs, newAssoc];
      setFormFields({
        ...formFields,
        associatedWorkfaces: updated,
        ...(updated.length === 1 ? {
          associationType: 'global',
          project: '全厂通用设备',
          projectId: '',
          modelLevel: 'all',
          modelLevelName: '全厂公共区域',
          workfaceId: newAssoc.workfaceId,
          workfaceName: newAssoc.name,
          electricFence: newAssoc.electricFence
        } : {})
      });
    } else {
      const prj = MOCK_PROJECTS.find(p => p.id === newPrjId) || MOCK_PROJECTS[0];
      const layerOpt = MODEL_LAYER_OPTIONS.find(l => l.id === newModelLevel) || MODEL_LAYER_OPTIONS[1];
      const spaceName = newSpaceName.trim() || `${layerOpt.name}密闭舱室作业面`;

      if (currentAssocs.some(a => a.type === 'confinedSpace' && a.projectId === prj.id && a.name === spaceName)) {
        setFormError(`有限空间【${spaceName}】已在关联列表中，请勿重复添加`);
        return;
      }

      const newAssoc: DeviceAssociatedWorkface = {
        id: `assoc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type: 'confinedSpace',
        name: spaceName,
        code: `CS-${prj.id.slice(-4)}-0${currentAssocs.length + 1}`,
        projectId: prj.id,
        projectName: prj.name,
        modelLevel: layerOpt.id,
        modelLevelName: layerOpt.fullName,
        electricFence: `EF-${prj.id.slice(-5)}-CS0${currentAssocs.length + 1}`
      };

      const updated = [...currentAssocs, newAssoc];
      setFormFields({
        ...formFields,
        associatedWorkfaces: updated,
        ...(updated.length === 1 ? {
          associationType: 'project',
          projectId: newAssoc.projectId,
          project: newAssoc.projectName,
          modelLevel: newAssoc.modelLevel,
          modelLevelName: newAssoc.modelLevelName,
          confinedSpaceName: newAssoc.name,
          electricFence: newAssoc.electricFence
        } : {})
      });
      setNewSpaceName('');
    }

    setFormError(null);
    setIsAddingAssoc(false);
  };

  // 移除关联作业面/有限空间
  const handleRemoveAssociation = (assocId: string) => {
    const currentAssocs: DeviceAssociatedWorkface[] = formFields.associatedWorkfaces || [];
    const updated = currentAssocs.filter(a => a.id !== assocId);
    
    // 更新首项基准属性
    const nextPrimary = updated[0];
    let syncFields: Record<string, any> = {};
    if (nextPrimary) {
      if (nextPrimary.type === 'workface') {
        syncFields = {
          associationType: 'global',
          project: '全厂通用设备',
          projectId: '',
          modelLevel: 'all',
          modelLevelName: '全厂公共区域',
          workfaceId: nextPrimary.workfaceId,
          workfaceName: nextPrimary.name,
          electricFence: nextPrimary.electricFence
        };
      } else {
        syncFields = {
          associationType: 'project',
          projectId: nextPrimary.projectId,
          project: nextPrimary.projectName,
          modelLevel: nextPrimary.modelLevel,
          modelLevelName: nextPrimary.modelLevelName,
          confinedSpaceName: nextPrimary.name,
          electricFence: nextPrimary.electricFence
        };
      }
    }

    setFormFields({
      ...formFields,
      associatedWorkfaces: updated,
      ...syncFields
    });
  };

  // 顶部筛选与表单用到的全量项目列表
  const projectOptions = useMemo(() => {
    return [
      '全厂通用设备',
      ...MOCK_PROJECTS.map(p => p.name)
    ];
  }, []);

  // 点击“查询/搜索”
  const handleSearch = () => {
    setActiveQuery({
      code: searchCode.trim(),
      project: selectedProject,
      modelLevel: selectedModelLevel,
      startDate,
      endDate
    });
  };

  // 点击“重置”
  const handleReset = () => {
    setSearchCode('');
    setSelectedProject('');
    setSelectedModelLevel('');
    setStartDate('');
    setEndDate('');
    setActiveQuery({
      code: '',
      project: '',
      modelLevel: '',
      startDate: '',
      endDate: ''
    });
  };

  // 过滤后的主基站数据
  const filteredBaseStations = useMemo(() => {
    return baseStations.filter(d => {
      const matchCode = !activeQuery.code || 
        d.code.toLowerCase().includes(activeQuery.code.toLowerCase()) || 
        d.name.toLowerCase().includes(activeQuery.code.toLowerCase());
      const matchProject = !activeQuery.project || 
        d.project === activeQuery.project || 
        d.projectId === activeQuery.project ||
        d.associatedWorkfaces?.some(a => a.projectName === activeQuery.project || a.projectId === activeQuery.project);
      const matchModelLevel = !activeQuery.modelLevel || 
        d.modelLevel === activeQuery.modelLevel ||
        d.associatedWorkfaces?.some(a => a.modelLevel === activeQuery.modelLevel);
      return matchCode && matchProject && matchModelLevel;
    });
  }, [baseStations, activeQuery]);

  // 过滤后的激励器数据
  const filteredExciters = useMemo(() => {
    return exciters.filter(d => {
      const matchCode = !activeQuery.code || 
        d.code.toLowerCase().includes(activeQuery.code.toLowerCase()) || 
        d.name.toLowerCase().includes(activeQuery.code.toLowerCase());
      const matchProject = !activeQuery.project || 
        d.project === activeQuery.project || 
        d.projectId === activeQuery.project ||
        d.associatedWorkfaces?.some(a => a.projectName === activeQuery.project || a.projectId === activeQuery.project);
      const matchModelLevel = !activeQuery.modelLevel || 
        d.modelLevel === activeQuery.modelLevel ||
        d.associatedWorkfaces?.some(a => a.modelLevel === activeQuery.modelLevel);
      return matchCode && matchProject && matchModelLevel;
    });
  }, [exciters, activeQuery]);

  // 过滤后的气体探测器数据
  const filteredGasDetectors = useMemo(() => {
    return gasDetectors.filter(d => {
      const matchSn = !activeQuery.code || 
        d.sn.toLowerCase().includes(activeQuery.code.toLowerCase()) || 
        d.name.toLowerCase().includes(activeQuery.code.toLowerCase());
      const matchProject = !activeQuery.project || 
        d.project === activeQuery.project || 
        d.projectId === activeQuery.project ||
        d.associatedWorkfaces?.some(a => a.projectName === activeQuery.project || a.projectId === activeQuery.project);
      const matchModelLevel = !activeQuery.modelLevel || 
        d.modelLevel === activeQuery.modelLevel ||
        d.associatedWorkfaces?.some(a => a.modelLevel === activeQuery.modelLevel);
      return matchSn && matchProject && matchModelLevel;
    });
  }, [gasDetectors, activeQuery]);

  // 过滤后的声光报警器数据
  const filteredAlarms = useMemo(() => {
    return alarms.filter(d => {
      const matchSn = !activeQuery.code || 
        d.sn.toLowerCase().includes(activeQuery.code.toLowerCase()) || 
        d.name.toLowerCase().includes(activeQuery.code.toLowerCase());
      const matchProject = !activeQuery.project || 
        d.project === activeQuery.project || 
        d.projectId === activeQuery.project ||
        d.associatedWorkfaces?.some(a => a.projectName === activeQuery.project || a.projectId === activeQuery.project);
      const matchModelLevel = !activeQuery.modelLevel || 
        d.modelLevel === activeQuery.modelLevel ||
        d.associatedWorkfaces?.some(a => a.modelLevel === activeQuery.modelLevel);
      return matchSn && matchProject && matchModelLevel;
    });
  }, [alarms, activeQuery]);

  // 过滤后的摄像头数据
  const filteredCameras = useMemo(() => {
    return cameras.filter(d => {
      const kw = activeQuery.code.toLowerCase();
      const matchName = !kw || 
        d.name.toLowerCase().includes(kw) || 
        d.code.toLowerCase().includes(kw) ||
        (d.ipAddress || '').toLowerCase().includes(kw) ||
        (d.rtspUrl || '').toLowerCase().includes(kw);
      let matchDate = true;
      if (activeQuery.startDate && d.createdAt < activeQuery.startDate) matchDate = false;
      if (activeQuery.endDate && d.createdAt > activeQuery.endDate + ' 23:59:59') matchDate = false;
      return matchName && matchDate;
    });
  }, [cameras, activeQuery]);

  // 切换分类 Tab
  const handleTabChange = (tab: DeviceTab) => {
    setActiveTab(tab);
    setMapViewDevice(null);
    setShowCameraPassword(false);
    setShowDetailCameraPassword(false);
    handleReset();
  };

  // 打开新增模态框
  const handleOpenCreate = () => {
    setFormError(null);
    setIsAddingAssoc(false);
    setNewSpaceName('');

    const timeStr = new Date().toISOString().replace('T', ' ').substring(0, 19);
    const defaultAssociation = 'project';
    const defaultProjId = MOCK_PROJECTS[0].id;
    const defaultProjName = MOCK_PROJECTS[0].name;
    const defaultWf = allYardOptions[0] || YARD_WORKFACE_OPTIONS[0];

    const initialAssocs: DeviceAssociatedWorkface[] = [{
      id: `assoc-${Date.now()}-1`,
      type: 'confinedSpace',
      name: '1#液货舱绝热合拢面',
      code: 'WF-LNG-01',
      projectId: defaultProjId,
      projectName: defaultProjName,
      modelLevel: 'middle',
      modelLevelName: MODEL_LAYER_OPTIONS[1].fullName,
      electricFence: 'EF-LNG-CS01'
    }];

    const commonBase = {
      associationType: defaultAssociation,
      projectId: defaultProjId,
      project: defaultProjName,
      modelLevel: 'middle',
      modelLevelName: MODEL_LAYER_OPTIONS[1].fullName,
      workfaceId: defaultWf.id,
      workfaceName: defaultWf.name,
      confinedSpaceName: '1#液货舱绝热合拢面',
      associatedWorkfaces: initialAssocs,
      positionX: 350.20,
      positionY: 10.10,
      positionZ: -150.40,
      electricFence: 'EF-LNG-CS01',
      installationSite: '舱内'
    };

    if (activeTab === 'main_station' || activeTab === 'exciter') {
      setFormFields({
        ...commonBase,
        code: activeTab === 'exciter' ? `EX-DEV-${Date.now().toString().slice(-4)}` : `BS-DEV-${Date.now().toString().slice(-4)}`,
        name: activeTab === 'exciter' ? '1#液货舱激励器' : '1#液货舱主基站',
        status: '在线',
        location: '1#液货舱左舷',
        floor: '2',
        recycleStatus: '设备安装',
        signalLossTime: 5,
        attenuationCoeff: '0',
        coverageRange: '50',
        auxPositioning: '是'
      });
    } else if (activeTab === 'gas_detector') {
      const randomSn = '866833080' + Math.floor(100050 + Math.random() * 899900);
      setFormFields({
        ...commonBase,
        createdAt: timeStr,
        sn: randomSn,
        name: '液货舱四合一在线环境监测探头',
        location: '1#液货舱合拢面底部',
        floor: '2'
      });
    } else if (activeTab === 'alarm') {
      const randomSn = '867655086' + Math.floor(100050 + Math.random() * 899900);
      setFormFields({
        ...commonBase,
        createdAt: timeStr,
        sn: randomSn,
        name: '应急预警防爆声光器',
        location: '1#液货舱进出卡口',
        floor: '2'
      });
    } else if (activeTab === 'camera') {
      const nextIp = `192.168.205.${110 + cameras.length}`;
      setShowCameraPassword(false);
      setFormFields({
        code: `CAM-${1000 + cameras.length + 1}`,
        name: '高清监控布控球机',
        ipAddress: nextIp,
        port: '554',
        username: 'admin',
        password: '',
        streamProtocol: 'RTSP',
        rtspUrl: `rtsp://admin@${nextIp}:554/h264/ch1/main/av_stream`,
        apiUrl: `http://${nextIp}:7570`,
        createdAt: timeStr,
        positionX: 350.20,
        positionY: 10.10,
        positionZ: -150.40
      });
    }
    setModalMode('create');
  };

  // 打开编辑模态框
  const handleOpenEdit = (item: any) => {
    setFormError(null);
    setIsAddingAssoc(false);
    setNewSpaceName('');
    setSelectedDevice(item);
    setShowCameraPassword(false);

    if (activeTab === 'camera') {
      setFormFields({
        id: item.id,
        seq: item.seq,
        code: item.code ?? '',
        name: item.name ?? '',
        ipAddress: item.ipAddress ?? '',
        port: item.port ?? '554',
        username: item.username ?? '',
        password: item.password ?? '',
        streamProtocol: item.streamProtocol ?? 'RTSP',
        rtspUrl: item.rtspUrl ?? '',
        apiUrl: item.apiUrl ?? '',
        createdAt: item.createdAt ?? '',
        positionX: item.positionX ?? 350.20,
        positionY: item.positionY ?? 10.10,
        positionZ: item.positionZ ?? -150.40
      });
      setModalMode('edit');
      return;
    }

    const isGlobal = item.associationType === 'global' || item.project === '全厂通用设备';
    const targetPrjId = item.projectId || (MOCK_PROJECTS.find(p => p.name === item.project)?.id || MOCK_PROJECTS[0].id);
    const targetPrjName = item.project || (isGlobal ? '全厂通用设备' : MOCK_PROJECTS[0].name);

    let initialAssocs: DeviceAssociatedWorkface[] = [];
    if (item.associatedWorkfaces && Array.isArray(item.associatedWorkfaces) && item.associatedWorkfaces.length > 0) {
      initialAssocs = item.associatedWorkfaces.map((a: any) => ({ ...a }));
    } else {
      if (isGlobal) {
        const matchedWf = allYardOptions.find(w => w.id === item.workfaceId || w.name === item.workfaceName) || allYardOptions[0];
        initialAssocs = [{
          id: `assoc-${Date.now()}-1`,
          type: 'workface',
          workfaceId: matchedWf.id,
          name: item.workfaceName || matchedWf.name,
          code: matchedWf.code,
          yardZone: matchedWf.zone,
          yardSubArea: matchedWf.subArea,
          electricFence: item.electricFence || matchedWf.fenceCode
        }];
      } else {
        const prj = MOCK_PROJECTS.find(p => p.id === item.projectId || p.name === item.project) || MOCK_PROJECTS[0];
        const layerOpt = getLayerOption(item.modelLevel) || MODEL_LAYER_OPTIONS[1];
        initialAssocs = [{
          id: `assoc-${Date.now()}-1`,
          type: 'confinedSpace',
          name: item.confinedSpaceName || `${layerOpt.name}密闭舱室作业面`,
          code: `CS-${prj.id.slice(-4)}-01`,
          projectId: prj.id,
          projectName: prj.name,
          modelLevel: layerOpt.id,
          modelLevelName: layerOpt.fullName,
          electricFence: item.electricFence || 'EF-LNG-CS01'
        }];
      }
    }

    setFormFields({
      ...item,
      associationType: isGlobal ? 'global' : 'project',
      projectId: isGlobal ? '' : targetPrjId,
      project: targetPrjName,
      modelLevel: item.modelLevel || 'middle',
      modelLevelName: item.modelLevelName || getLayerOption(item.modelLevel)?.fullName || MODEL_LAYER_OPTIONS[1].fullName,
      workfaceId: item.workfaceId || (isGlobal ? allYardOptions[0]?.id : undefined),
      workfaceName: item.workfaceName || (isGlobal ? allYardOptions[0]?.name : undefined),
      confinedSpaceName: item.confinedSpaceName || (initialAssocs.find(a => a.type === 'confinedSpace')?.name || ''),
      associatedWorkfaces: initialAssocs,
      code: item.code ?? '',
      name: item.name ?? '',
      location: item.location ?? '',
      floor: item.floor ?? '',
      recycleStatus: item.recycleStatus ?? '设备安装',
      signalLossTime: item.signalLossTime ?? 5,
      attenuationCoeff: item.attenuationCoeff ?? '0',
      coverageRange: item.coverageRange ?? '50',
      positionX: item.positionX ?? 350.20,
      positionY: item.positionY ?? 10.10,
      positionZ: item.positionZ ?? -150.40,
      installationSite: item.installationSite ?? '舱内',
      auxPositioning: item.auxPositioning ?? '否',
      electricFence: item.electricFence || (isGlobal ? 'EF-SEC-01' : 'EF-LNG-01'),
      sn: item.sn ?? ''
    });
    setModalMode('edit');
  };

  // 打开详情模态框
  const handleOpenDetail = (item: any) => {
    setSelectedDevice(item);
    setModalMode('detail');
  };

  // 保存新增或修改
  const handleSaveForm = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    // 校验三维坐标是否为空 (当变更关联造船工程项目或船型分层时坐标会被清空为 null，若未重新在地图上采集则做为空判断)
    const isCoordsEmpty = 
      formFields.positionX === null || formFields.positionX === undefined || formFields.positionX === '' ||
      formFields.positionY === null || formFields.positionY === undefined || formFields.positionY === '' ||
      formFields.positionZ === null || formFields.positionZ === undefined || formFields.positionZ === '' ||
      isNaN(Number(formFields.positionX)) || isNaN(Number(formFields.positionY)) || isNaN(Number(formFields.positionZ));

    if (isCoordsEmpty) {
      setFormError(
        activeTab === 'camera'
          ? '⚠️ 三维空间坐标不能为空，请先填写或点击“地图拾取/更新坐标”采集坐标信息！'
          : '⚠️ 关联造船工程项目或船型分层变更后坐标已清空，需要重新采集坐标信息！请点击“地图添加/更新关联 (坐标)”在地图上进行定位采集。'
      );
      return;
    }
    
    // 计算最终关联模式与造船项目（以首个关联项为基准，兼顾系统全局联动）
    const finalAssocs: DeviceAssociatedWorkface[] = formFields.associatedWorkfaces || [];

    let assocType: 'global' | 'project' = 'global';
    let finalProjectId = '';
    let finalProjectName = '全厂通用设备';
    let finalModelLevel = 'all';
    let finalModelLevelName = '全厂公共区域';
    let finalWorkfaceId: string | undefined = undefined;
    let finalWorkfaceName: string | undefined = undefined;
    let finalConfinedSpaceName: string | undefined = undefined;
    let finalElectricFence = 'EF-SEC-01';

    if (finalAssocs.length > 0) {
      const primary = finalAssocs[0];
      if (primary.type === 'workface') {
        assocType = 'global';
        finalProjectId = '';
        finalProjectName = '全厂通用设备';
        finalModelLevel = 'all';
        finalModelLevelName = '全厂公共区域';
        finalWorkfaceId = primary.workfaceId;
        finalWorkfaceName = primary.name;
        finalElectricFence = primary.electricFence || 'EF-SEC-01';
      } else {
        assocType = 'project';
        finalProjectId = primary.projectId || MOCK_PROJECTS[0].id;
        finalProjectName = primary.projectName || MOCK_PROJECTS[0].name;
        finalModelLevel = primary.modelLevel || 'middle';
        finalModelLevelName = primary.modelLevelName || MODEL_LAYER_OPTIONS[1].fullName;
        finalWorkfaceId = primary.workfaceId;
        finalWorkfaceName = primary.name;
        finalConfinedSpaceName = primary.name;
        finalElectricFence = primary.electricFence || 'EF-LNG-CS01';
      }
    } else {
      assocType = formFields.associationType || (formFields.project === '全厂通用设备' ? 'global' : 'project');
      const isGlobal = assocType === 'global';
      if (isGlobal) {
        const matchedWf = allYardOptions.find(w => w.id === formFields.workfaceId) || allYardOptions[0];
        finalWorkfaceId = matchedWf.id;
        finalWorkfaceName = matchedWf.name;
        finalElectricFence = formFields.electricFence || 'EF-SEC-01';
      } else {
        const selectedPrj = MOCK_PROJECTS.find(p => p.id === formFields.projectId) || 
                            MOCK_PROJECTS.find(p => p.name === formFields.project) || 
                            MOCK_PROJECTS[0];
        finalProjectId = selectedPrj.id;
        finalProjectName = selectedPrj.name;
        const layerOpt = getLayerOption(formFields.modelLevel) || MODEL_LAYER_OPTIONS[0];
        finalModelLevel = layerOpt.id;
        finalModelLevelName = layerOpt.fullName;
        finalElectricFence = formFields.electricFence || 'EF-PRJ-01';
      }
    }

    if (activeTab === 'main_station' || activeTab === 'exciter') {
      const setList = activeTab === 'main_station' ? setBaseStations : setExciters;
      const listData = activeTab === 'main_station' ? baseStations : exciters;
      const prefix = activeTab === 'main_station' ? 'BS' : 'EX';

      if (modalMode === 'create') {
        const newItem: ExciterDevice = {
          id: `${prefix}-${Date.now().toString().slice(-4)}`,
          seq: listData.length + 1,
          code: formFields.code || '',
          name: formFields.name || '',
          associationType: assocType,
          projectId: finalProjectId,
          project: finalProjectName,
          modelLevel: finalModelLevel,
          modelLevelName: finalModelLevelName,
          workfaceId: finalWorkfaceId,
          workfaceName: finalWorkfaceName,
          confinedSpaceName: finalConfinedSpaceName,
          associatedWorkfaces: finalAssocs,
          status: formFields.status || '在线',
          recycleStatus: formFields.recycleStatus || '设备安装',
          location: formFields.location || '测试',
          floor: formFields.floor || '',
          signalLossTime: formFields.signalLossTime ?? 5,
          attenuationCoeff: formFields.attenuationCoeff ?? '0',
          coverageRange: formFields.coverageRange ?? '50',
          positionX: Number(formFields.positionX ?? 350.20),
          positionY: Number(formFields.positionY ?? 10.10),
          positionZ: Number(formFields.positionZ ?? -150.40),
          installationSite: formFields.installationSite || '舱内',
          auxPositioning: formFields.auxPositioning || '否',
          electricFence: finalElectricFence,
          lastUpdated: new Date().toISOString().replace('T', ' ').substring(0, 19),
          ipAddress: `192.168.10.${100 + listData.length}`,
          macAddress: `11:5D:6D:BC:${Math.floor(10+Math.random()*89)}:${Math.floor(10+Math.random()*89)}`,
          firmwareVersion: 'v2.4.12'
        };
        setList([newItem, ...listData]);
      } else if (modalMode === 'edit' && selectedDevice) {
        setList(prev => prev.map(d => d.id === selectedDevice.id ? { 
          ...d, 
          ...formFields, 
          associationType: assocType, 
          projectId: finalProjectId,
          project: finalProjectName,
          modelLevel: finalModelLevel,
          modelLevelName: finalModelLevelName,
          workfaceId: finalWorkfaceId,
          workfaceName: finalWorkfaceName,
          confinedSpaceName: finalConfinedSpaceName,
          associatedWorkfaces: finalAssocs,
          positionX: Number(formFields.positionX ?? 350.20),
          positionY: Number(formFields.positionY ?? 10.10),
          positionZ: Number(formFields.positionZ ?? -150.40),
          installationSite: formFields.installationSite || '舱内',
          electricFence: finalElectricFence,
          lastUpdated: new Date().toISOString().replace('T', ' ').substring(0, 19)
        } : d));
      }
    } else if (activeTab === 'gas_detector') {
      if (modalMode === 'create') {
        const newItem: GasDetectorDevice = {
          id: `GD-${Date.now().toString().slice(-4)}`,
          seq: gasDetectors.length + 1,
          createdAt: formFields.createdAt || new Date().toISOString().replace('T', ' ').substring(0, 19),
          sn: formFields.sn || '',
          name: formFields.name || formFields.sn || '',
          associationType: assocType,
          projectId: finalProjectId,
          project: finalProjectName,
          modelLevel: finalModelLevel,
          modelLevelName: finalModelLevelName,
          workfaceId: finalWorkfaceId,
          workfaceName: finalWorkfaceName,
          confinedSpaceName: finalConfinedSpaceName,
          associatedWorkfaces: finalAssocs,
          location: formFields.location || '',
          floor: formFields.floor || '',
          positionX: Number(formFields.positionX ?? 350.20),
          positionY: Number(formFields.positionY ?? 10.10),
          positionZ: Number(formFields.positionZ ?? -150.40),
          installationSite: formFields.installationSite || '舱内',
          electricFence: finalElectricFence
        };
        setGasDetectors([newItem, ...gasDetectors]);
      } else if (modalMode === 'edit' && selectedDevice) {
        setGasDetectors(prev => prev.map(d => d.id === selectedDevice.id ? { 
          ...d, 
          ...formFields, 
          associationType: assocType, 
          projectId: finalProjectId,
          project: finalProjectName,
          modelLevel: finalModelLevel,
          modelLevelName: finalModelLevelName,
          workfaceId: finalWorkfaceId,
          workfaceName: finalWorkfaceName,
          confinedSpaceName: finalConfinedSpaceName,
          associatedWorkfaces: finalAssocs,
          positionX: Number(formFields.positionX ?? 350.20),
          positionY: Number(formFields.positionY ?? 10.10),
          positionZ: Number(formFields.positionZ ?? -150.40),
          electricFence: finalElectricFence
        } : d));
      }
    } else if (activeTab === 'alarm') {
      if (modalMode === 'create') {
        const newItem: AlarmDevice = {
          id: `AL-${Date.now().toString().slice(-4)}`,
          seq: alarms.length + 1,
          createdAt: formFields.createdAt || new Date().toISOString().replace('T', ' ').substring(0, 19),
          sn: formFields.sn || '',
          name: formFields.name || formFields.sn || '',
          associationType: assocType,
          projectId: finalProjectId,
          project: finalProjectName,
          modelLevel: finalModelLevel,
          modelLevelName: finalModelLevelName,
          workfaceId: finalWorkfaceId,
          workfaceName: finalWorkfaceName,
          confinedSpaceName: finalConfinedSpaceName,
          associatedWorkfaces: finalAssocs,
          location: formFields.location || '',
          floor: formFields.floor || '',
          positionX: Number(formFields.positionX ?? 350.20),
          positionY: Number(formFields.positionY ?? 10.10),
          positionZ: Number(formFields.positionZ ?? -150.40),
          installationSite: formFields.installationSite || '舱内',
          electricFence: finalElectricFence
        };
        setAlarms([newItem, ...alarms]);
      } else if (modalMode === 'edit' && selectedDevice) {
        setAlarms(prev => prev.map(d => d.id === selectedDevice.id ? { 
          ...d, 
          ...formFields, 
          associationType: assocType, 
          projectId: finalProjectId,
          project: finalProjectName,
          modelLevel: finalModelLevel,
          modelLevelName: finalModelLevelName,
          workfaceId: finalWorkfaceId,
          workfaceName: finalWorkfaceName,
          confinedSpaceName: finalConfinedSpaceName,
          associatedWorkfaces: finalAssocs,
          positionX: Number(formFields.positionX ?? 350.20),
          positionY: Number(formFields.positionY ?? 10.10),
          positionZ: Number(formFields.positionZ ?? -150.40),
          electricFence: finalElectricFence
        } : d));
      }
    } else if (activeTab === 'camera') {
      if (modalMode === 'create') {
        const newItem: CameraDevice = {
          id: `CAM-${Date.now().toString().slice(-4)}`,
          seq: cameras.length + 1,
          code: (formFields.code || '').trim(),
          name: (formFields.name || '').trim(),
          ipAddress: (formFields.ipAddress || '').trim(),
          port: (formFields.port || '554').trim(),
          username: (formFields.username || '').trim(),
          password: formFields.password || '',
          streamProtocol: formFields.streamProtocol || 'RTSP',
          rtspUrl: (formFields.rtspUrl || '').trim(),
          apiUrl: (formFields.apiUrl || '').trim(),
          createdAt: formFields.createdAt || new Date().toISOString().replace('T', ' ').substring(0, 19),
          positionX: Number(formFields.positionX ?? 350.20),
          positionY: Number(formFields.positionY ?? 10.10),
          positionZ: Number(formFields.positionZ ?? -150.40)
        };
        setCameras([newItem, ...cameras]);
      } else if (modalMode === 'edit' && selectedDevice) {
        setCameras(prev => prev.map(d => d.id === selectedDevice.id ? {
          ...d,
          code: (formFields.code || '').trim(),
          name: (formFields.name || '').trim(),
          ipAddress: (formFields.ipAddress || '').trim(),
          port: (formFields.port || '554').trim(),
          username: (formFields.username || '').trim(),
          password: formFields.password || '',
          streamProtocol: formFields.streamProtocol || 'RTSP',
          rtspUrl: (formFields.rtspUrl || '').trim(),
          apiUrl: (formFields.apiUrl || '').trim(),
          positionX: Number(formFields.positionX ?? 350.20),
          positionY: Number(formFields.positionY ?? 10.10),
          positionZ: Number(formFields.positionZ ?? -150.40)
        } : d));
      }
    }
    setModalMode(null);
    setSelectedDevice(null);
  };

  // 执行删除操作
  const confirmDelete = () => {
    if (!deleteTargetId) return;
    if (activeTab === 'gas_detector') {
      setGasDetectors(prev => prev.filter(d => d.id !== deleteTargetId));
    } else if (activeTab === 'alarm') {
      setAlarms(prev => prev.filter(d => d.id !== deleteTargetId));
    } else if (activeTab === 'camera') {
      setCameras(prev => prev.filter(d => d.id !== deleteTargetId));
    } else if (activeTab === 'main_station') {
      setBaseStations(prev => prev.filter(d => d.id !== deleteTargetId));
    } else if (activeTab === 'exciter') {
      setExciters(prev => prev.filter(d => d.id !== deleteTargetId));
    }
    setDeleteTargetId(null);
    setModalMode(null);
    setSelectedDevice(null);
  };

  // 表格单元格渲染器 1：厂区通用 / 关联项目 (不再显示作业面信息)
  const renderProjectCell = (device: {
    associationType?: 'global' | 'project';
    projectId?: string;
    project: string;
    workfaceName?: string;
  }) => {
    const isGlobal = device.associationType === 'global' || device.project === '全厂通用设备';
    if (isGlobal) {
      return (
        <div className="flex flex-col items-center justify-center">
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-purple-50 text-purple-700 border border-purple-200">
            🏢 全厂通用
          </span>
        </div>
      );
    }

    const fullName = `${device.projectId ? '[' + device.projectId + '] ' : ''}${device.project}`;

    return (
      <div className="flex flex-col items-center gap-1 max-w-[190px] mx-auto">
        <div 
          className="flex items-center justify-center gap-1.5 max-w-[180px] mx-auto overflow-hidden cursor-default" 
          title={fullName}
        >
          <Ship className="w-3.5 h-3.5 text-sky-600 shrink-0" />
          {device.projectId && (
            <span className="font-mono text-sky-700 font-bold text-[10px] bg-sky-100/80 px-1 py-0.2 rounded shrink-0">
              {device.projectId}
            </span>
          )}
          <span className="truncate text-slate-800 font-medium text-xs">{device.project}</span>
        </div>
      </div>
    );
  };

  // 表格单元格渲染器 2：船型分层
  const renderLayerCell = (device: {
    associationType?: 'global' | 'project';
    project: string;
    modelLevel?: string;
    modelLevelName?: string;
  }) => {
    const isGlobal = device.associationType === 'global' || device.project === '全厂通用设备';
    if (isGlobal) {
      return <span className="text-slate-400 font-mono text-xs">-</span>;
    }

    const layer = getLayerOption(device.modelLevel);
    if (layer) {
      return (
        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold border ${layer.badgeBg} ${layer.badgeText} ${layer.badgeBorder}`}>
          <Layers className="w-3 h-3 shrink-0" />
          <span>{layer.name}</span>
        </span>
      );
    }

    if (device.modelLevelName) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-700 border border-slate-200">
          <Layers className="w-3 h-3" />
          <span>{device.modelLevelName}</span>
        </span>
      );
    }

    return <span className="text-slate-400 font-mono text-xs">-</span>;
  };

  return (
    <div className="flex flex-col gap-3 h-full bg-slate-50/50 p-1 font-sans text-slate-800">
      
      {/* 1. 顶部设备类型 Tab 切换栏 */}
      <div className="bg-white border border-slate-200/90 rounded-lg px-4 shadow-2xs flex items-center">
        <div className="flex items-center gap-8 border-b-0 text-sm font-medium">
          {/* 选项卡 1: 主基站 */}
          <button
            onClick={() => handleTabChange('main_station')}
            className={`py-3 px-1.5 border-b-2 transition-all cursor-pointer flex items-center gap-2 ${
              activeTab === 'main_station'
                ? 'border-blue-600 text-blue-600 font-bold'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <span>主基站</span>
          </button>

          {/* 选项卡: 激励器 */}
          <button
            onClick={() => handleTabChange('exciter')}
            className={`py-3 px-1.5 border-b-2 transition-all cursor-pointer flex items-center gap-2 ${
              activeTab === 'exciter'
                ? 'border-blue-600 text-blue-600 font-bold'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <span>激励器</span>
          </button>

          {/* 选项卡 2: 气体探测器 */}
          <button
            onClick={() => handleTabChange('gas_detector')}
            className={`py-3 px-1.5 border-b-2 transition-all cursor-pointer flex items-center gap-2 ${
              activeTab === 'gas_detector'
                ? 'border-blue-600 text-blue-600 font-bold'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <span>气体探测器</span>
          </button>

          {/* 选项卡 3: 声光报警器 */}
          <button
            onClick={() => handleTabChange('alarm')}
            className={`py-3 px-1.5 border-b-2 transition-all cursor-pointer flex items-center gap-2 ${
              activeTab === 'alarm'
                ? 'border-blue-600 text-blue-600 font-bold'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <span>声光报警器</span>
          </button>

          {/* 选项卡 4: 摄像头 */}
          <button
            onClick={() => handleTabChange('camera')}
            className={`py-3 px-1.5 border-b-2 transition-all cursor-pointer flex items-center gap-2 ${
              activeTab === 'camera'
                ? 'border-blue-600 text-blue-600 font-bold'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <span>摄像头</span>
          </button>
        </div>
      </div>

      {/* 2. 顶部查询与筛选面板 */}
      <div className="bg-white border border-slate-200/90 rounded-lg p-3.5 shadow-2xs flex flex-wrap items-center gap-4 justify-between">
        <div className="flex flex-wrap items-center gap-5 text-xs text-slate-700">
          
          {/* 条件 1：编码/SN/设备名称/IP */}
          <div className="flex items-center gap-2">
            <span className="text-slate-600 font-medium whitespace-nowrap">
              {activeTab === 'main_station' && '设备编码'}
              {activeTab === 'exciter' && '设备编码'}
              {activeTab === 'gas_detector' && '设备SN'}
              {activeTab === 'alarm' && '设备SN'}
              {activeTab === 'camera' && '设备名称/IP'}
            </span>
            <input 
              type="text" 
              value={searchCode}
              onChange={(e) => setSearchCode(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
              placeholder={
                activeTab === 'main_station' ? '请输入设备编码' :
                activeTab === 'exciter' ? '请输入设备编码' :
                activeTab === 'gas_detector' ? '请输入设备SN' :
                activeTab === 'alarm' ? '请输入设备SN' : '请输入设备名称、编码或IP'
              }
              className="w-48 px-3 py-1.5 border border-slate-300 rounded text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 bg-white transition-all"
            />
          </div>

          {activeTab !== 'camera' && (
            <>
              {/* 条件 2：所属项目 */}
              <div className="flex items-center gap-2">
                <span className="text-slate-600 font-medium whitespace-nowrap">所属项目</span>
                <select
                  value={selectedProject}
                  onChange={(e) => setSelectedProject(e.target.value)}
                  className="w-48 px-3 py-1.5 border border-slate-300 rounded text-xs text-slate-800 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 bg-white transition-all cursor-pointer"
                >
                  <option value="">全部造船项目</option>
                  {projectOptions.map(p => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
              </div>

              {/* 条件 3：模型分层（新增精准分层筛选） */}
              <div className="flex items-center gap-2">
                <span className="text-slate-600 font-medium whitespace-nowrap">模型分层</span>
                <select
                  value={selectedModelLevel}
                  onChange={(e) => setSelectedModelLevel(e.target.value)}
                  className="w-48 px-3 py-1.5 border border-slate-300 rounded text-xs text-slate-800 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 bg-white transition-all cursor-pointer"
                >
                  <option value="">全部模型分层</option>
                  {MODEL_LAYER_OPTIONS.map(l => (
                    <option key={l.id} value={l.id}>
                      📐 {l.fullName}
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}

          {/* 条件 4：创建时间（摄像头Tab专属） */}
          {activeTab === 'camera' && (
            <div className="flex items-center gap-2">
              <span className="text-slate-600 font-medium whitespace-nowrap">创建时间</span>
              <div className="flex items-center border border-slate-300 rounded px-2 py-1 bg-white focus-within:border-blue-500 focus-within:ring-1 focus-within:ring-blue-500">
                <Calendar className="w-3.5 h-3.5 text-slate-400 mr-1.5" />
                <input 
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="text-xs text-slate-700 outline-none bg-transparent w-28"
                  placeholder="开始日期"
                />
                <span className="mx-1 text-slate-400">-</span>
                <input 
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="text-xs text-slate-700 outline-none bg-transparent w-28"
                  placeholder="结束日期"
                />
              </div>
            </div>
          )}

          {/* 按钮组 */}
          <div className="flex items-center gap-2.5">
            <button
              onClick={handleSearch}
              className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-medium rounded text-xs transition-colors flex items-center gap-1.5 shadow-2xs cursor-pointer"
            >
              <Search className="w-3.5 h-3.5" />
              <span>查询</span>
            </button>

            <button
              onClick={handleReset}
              className="px-4 py-1.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 font-medium rounded text-xs transition-colors flex items-center gap-1.5 shadow-2xs cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
              <span>重置</span>
            </button>
          </div>
        </div>
      </div>

      {/* 3. 操作与新增区域 */}
      <div className="bg-white border border-slate-200/90 rounded-lg p-2.5 px-3.5 shadow-2xs flex justify-between items-center">
        <button
          onClick={handleOpenCreate}
          className="px-3.5 py-1.5 bg-blue-50/80 hover:bg-blue-100/90 text-blue-600 border border-blue-200/80 rounded font-medium text-xs transition-colors flex items-center gap-1.5 shadow-2xs cursor-pointer"
        >
          <Plus className="w-4 h-4 text-blue-600 stroke-[2.5]" />
          <span>新增设备</span>
        </button>

        <div className="text-[11px] text-slate-500 font-mono flex items-center gap-4">
          <span>
            共找到 <strong className="text-blue-600 font-bold">
              {activeTab === 'main_station' && filteredBaseStations.length}
              {activeTab === 'exciter' && filteredExciters.length}
              {activeTab === 'gas_detector' && filteredGasDetectors.length}
              {activeTab === 'alarm' && filteredAlarms.length}
              {activeTab === 'camera' && filteredCameras.length}
            </strong> 台设备
          </span>
          {(activeTab === 'main_station' || activeTab === 'exciter') && (
            <>
              <span className="hidden sm:inline">|</span>
              <span className="hidden sm:inline flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block"></span>
                在线: {activeTab === 'main_station' ? filteredBaseStations.filter(d => d.status === '在线').length : filteredExciters.filter(d => d.status === '在线').length}
              </span>
              <span className="hidden sm:inline flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-rose-500 inline-block"></span>
                离线: {activeTab === 'main_station' ? filteredBaseStations.filter(d => d.status === '离线').length : filteredExciters.filter(d => d.status === '离线').length}
              </span>
            </>
          )}
        </div>
      </div>

      {/* 4. 数据表格区域 */}
      <div className="bg-white border border-slate-200/90 rounded-lg shadow-2xs overflow-hidden flex-1 flex flex-col min-h-0">
        <div className="overflow-x-auto flex-1 scrollbar-thin scrollbar-thumb-slate-300">
          
          {/* TAB 1: 主基站表格 */}
          {activeTab === 'main_station' && (
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-50/90 text-slate-600 border-b border-slate-200 sticky top-0 z-10 font-medium">
                <tr>
                  <th className="py-2.5 px-2 text-center whitespace-nowrap w-12 border-r border-slate-100">序号</th>
                  <th className="py-2.5 px-3 text-center whitespace-nowrap border-r border-slate-100">基站编码</th>
                  <th className="py-2.5 px-3 text-center whitespace-nowrap border-r border-slate-100">基站名称</th>
                  <th className="py-2.5 px-3 text-center whitespace-nowrap border-r border-slate-100 min-w-[160px]">厂区通用/关联项目</th>
                  <th className="py-2.5 px-3 text-center whitespace-nowrap border-r border-slate-100 min-w-[100px]">船型分层</th>
                  <th className="py-2.5 px-3 text-center whitespace-nowrap border-r border-slate-100">基站状态</th>
                  <th className="py-2.5 px-3 text-center whitespace-nowrap border-r border-slate-100">状态</th>
                  <th className="py-2.5 px-3 text-center whitespace-nowrap border-r border-slate-100">安装位置</th>
                  <th className="py-2.5 px-3 text-center whitespace-nowrap border-r border-slate-100">覆盖范围</th>
                  <th className="py-2.5 px-3 text-center whitespace-nowrap border-r border-slate-100">辅助定位</th>
                  <th className="py-2.5 px-3 text-center whitespace-nowrap border-r border-slate-100">最后更新</th>
                  <th className="py-2.5 px-3 text-center whitespace-nowrap min-w-[120px]">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700 bg-white">
                {filteredBaseStations.length === 0 ? (
                  <tr>
                    <td colSpan={12} className="py-12 text-center text-slate-400">
                      暂无符合条件的主基站设备记录
                    </td>
                  </tr>
                ) : (
                  filteredBaseStations.map((device, idx) => (
                    <tr key={device.id} className="hover:bg-blue-50/30 transition-colors">
                      <td className="py-2.5 px-2 text-center text-slate-500 font-mono text-[11px] border-r border-slate-50">{idx + 1}</td>
                      <td className="py-2.5 px-3 text-center font-mono text-slate-800 text-[11px] whitespace-nowrap border-r border-slate-50">{device.code}</td>
                      <td className="py-2.5 px-3 text-center text-slate-800 font-medium whitespace-nowrap border-r border-slate-50">{device.name}</td>
                      <td className="py-2.5 px-3 text-center border-r border-slate-50">
                        {renderProjectCell(device)}
                      </td>
                      <td className="py-2.5 px-3 text-center border-r border-slate-50">
                        {renderLayerCell(device)}
                      </td>
                      <td className="py-2.5 px-3 text-center whitespace-nowrap border-r border-slate-50">
                        {device.status === '在线' ? (
                          <span className="text-emerald-600 font-bold text-[11px] bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">在线</span>
                        ) : (
                          <span className="text-rose-600 font-bold text-[11px] bg-rose-50 border border-rose-200 px-2 py-0.5 rounded-full">离线</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-center text-slate-700 whitespace-nowrap border-r border-slate-50">{device.recycleStatus}</td>
                      <td className="py-2.5 px-3 text-center text-slate-800 whitespace-nowrap border-r border-slate-50">{device.location}</td>
                      <td className="py-2.5 px-3 text-center font-mono text-slate-600 text-[11px] border-r border-slate-50">{device.coverageRange || '-'}</td>
                      <td className="py-2.5 px-3 text-center text-slate-700 whitespace-nowrap border-r border-slate-50">{device.auxPositioning}</td>
                      <td className="py-2.5 px-3 text-center font-mono text-slate-500 text-[11px] whitespace-nowrap border-r border-slate-50">{device.lastUpdated || '-'}</td>
                      <td className="py-2.5 px-3 text-center whitespace-nowrap">
                        <div className="flex items-center justify-center gap-2">
                          <button onClick={() => setMapViewDevice(device)} className="text-emerald-600 hover:text-emerald-800 font-bold hover:underline text-[11px] cursor-pointer inline-flex items-center gap-0.5">
                            <MapPin className="w-3 h-3 text-emerald-600" />
                            <span>查看</span>
                          </button>
                          <button onClick={() => handleOpenEdit(device)} className="text-sky-600 hover:text-sky-800 font-medium hover:underline text-[11px] cursor-pointer">编辑</button>
                          <button onClick={() => setDeleteTargetId(device.id)} className="text-rose-500 hover:text-rose-700 font-medium hover:underline text-[11px] cursor-pointer">删除</button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {/* TAB: 激励器表格 */}
          {activeTab === 'exciter' && (
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-50/90 text-slate-600 border-b border-slate-200 sticky top-0 z-10 font-medium">
                <tr>
                  <th className="py-2.5 px-2 text-center whitespace-nowrap w-12 border-r border-slate-100">序号</th>
                  <th className="py-2.5 px-3 text-center whitespace-nowrap border-r border-slate-100">激励器编码</th>
                  <th className="py-2.5 px-3 text-center whitespace-nowrap border-r border-slate-100">激励器名称</th>
                  <th className="py-2.5 px-3 text-center whitespace-nowrap border-r border-slate-100 min-w-[160px]">厂区通用/关联项目</th>
                  <th className="py-2.5 px-3 text-center whitespace-nowrap border-r border-slate-100 min-w-[100px]">船型分层</th>
                  <th className="py-2.5 px-3 text-center whitespace-nowrap border-r border-slate-100">激励器状态</th>
                  <th className="py-2.5 px-3 text-center whitespace-nowrap border-r border-slate-100">状态</th>
                  <th className="py-2.5 px-3 text-center whitespace-nowrap border-r border-slate-100">安装位置</th>
                  <th className="py-2.5 px-3 text-center whitespace-nowrap border-r border-slate-100">覆盖范围</th>
                  <th className="py-2.5 px-3 text-center whitespace-nowrap border-r border-slate-100">辅助定位</th>
                  <th className="py-2.5 px-3 text-center whitespace-nowrap border-r border-slate-100">最后更新</th>
                  <th className="py-2.5 px-3 text-center whitespace-nowrap min-w-[120px]">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700 bg-white">
                {filteredExciters.length === 0 ? (
                  <tr>
                    <td colSpan={12} className="py-12 text-center text-slate-400">
                      暂无符合条件的激励器设备记录
                    </td>
                  </tr>
                ) : (
                  filteredExciters.map((device, idx) => (
                    <tr key={device.id} className="hover:bg-blue-50/30 transition-colors">
                      <td className="py-2.5 px-2 text-center text-slate-500 font-mono text-[11px] border-r border-slate-50">{idx + 1}</td>
                      <td className="py-2.5 px-3 text-center font-mono text-slate-800 text-[11px] whitespace-nowrap border-r border-slate-50">{device.code}</td>
                      <td className="py-2.5 px-3 text-center text-slate-800 font-medium whitespace-nowrap border-r border-slate-50">{device.name}</td>
                      <td className="py-2.5 px-3 text-center border-r border-slate-50">
                        {renderProjectCell(device)}
                      </td>
                      <td className="py-2.5 px-3 text-center border-r border-slate-50">
                        {renderLayerCell(device)}
                      </td>
                      <td className="py-2.5 px-3 text-center whitespace-nowrap border-r border-slate-50">
                        {device.status === '在线' ? (
                          <span className="text-emerald-600 font-bold text-[11px] bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">在线</span>
                        ) : (
                          <span className="text-rose-600 font-bold text-[11px] bg-rose-50 border border-rose-200 px-2 py-0.5 rounded-full">离线</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-center text-slate-700 whitespace-nowrap border-r border-slate-50">{device.recycleStatus}</td>
                      <td className="py-2.5 px-3 text-center text-slate-800 whitespace-nowrap border-r border-slate-50">{device.location}</td>
                      <td className="py-2.5 px-3 text-center font-mono text-slate-600 text-[11px] border-r border-slate-50">{device.coverageRange || '-'}</td>
                      <td className="py-2.5 px-3 text-center text-slate-700 whitespace-nowrap border-r border-slate-50">{device.auxPositioning}</td>
                      <td className="py-2.5 px-3 text-center font-mono text-slate-500 text-[11px] whitespace-nowrap border-r border-slate-50">{device.lastUpdated || '-'}</td>
                      <td className="py-2.5 px-3 text-center whitespace-nowrap">
                        <div className="flex items-center justify-center gap-2">
                          <button onClick={() => setMapViewDevice(device)} className="text-emerald-600 hover:text-emerald-800 font-bold hover:underline text-[11px] cursor-pointer inline-flex items-center gap-0.5">
                            <MapPin className="w-3 h-3 text-emerald-600" />
                            <span>查看</span>
                          </button>
                          <button onClick={() => handleOpenEdit(device)} className="text-sky-600 hover:text-sky-800 font-medium hover:underline text-[11px] cursor-pointer">编辑</button>
                          <button onClick={() => setDeleteTargetId(device.id)} className="text-rose-500 hover:text-rose-700 font-medium hover:underline text-[11px] cursor-pointer">删除</button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {/* TAB 2: 气体探测器表格 */}
          {activeTab === 'gas_detector' && (
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-50/90 text-slate-600 border-b border-slate-200 sticky top-0 z-10 font-medium">
                <tr>
                  <th className="py-2.5 px-2 text-center whitespace-nowrap w-12 border-r border-slate-100">序号</th>
                  <th className="py-2.5 px-4 text-center whitespace-nowrap border-r border-slate-100">创建时间</th>
                  <th className="py-2.5 px-4 text-center whitespace-nowrap border-r border-slate-100">设备SN</th>
                  <th className="py-2.5 px-3 text-center whitespace-nowrap border-r border-slate-100 min-w-[160px]">厂区通用/关联项目</th>
                  <th className="py-2.5 px-3 text-center whitespace-nowrap border-r border-slate-100 min-w-[100px]">船型分层</th>
                  <th className="py-2.5 px-4 text-center whitespace-nowrap border-r border-slate-100">安装位置</th>
                  <th className="py-2.5 px-4 text-center whitespace-nowrap min-w-[140px]">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700 bg-white">
                {filteredGasDetectors.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-400">
                      暂无气体探测器数据记录
                    </td>
                  </tr>
                ) : (
                  filteredGasDetectors.map((device, idx) => (
                    <tr key={device.id} className="hover:bg-blue-50/30 transition-colors">
                      <td className="py-2.5 px-2 text-center text-slate-500 font-mono text-[11px] border-r border-slate-50">{idx + 1}</td>
                      <td className="py-2.5 px-4 text-center font-mono text-slate-600 text-[11px] whitespace-nowrap border-r border-slate-50">{device.createdAt}</td>
                      <td className="py-2.5 px-4 text-center font-mono text-slate-800 text-[11px] whitespace-nowrap border-r border-slate-50">{device.sn}</td>
                      <td className="py-2.5 px-3 text-center border-r border-slate-50">
                        {renderProjectCell(device)}
                      </td>
                      <td className="py-2.5 px-3 text-center border-r border-slate-50">
                        {renderLayerCell(device)}
                      </td>
                      <td className="py-2.5 px-4 text-center text-slate-800 whitespace-nowrap border-r border-slate-50">{device.location}</td>
                      <td className="py-2.5 px-4 text-center whitespace-nowrap">
                        <div className="flex items-center justify-center gap-2">
                          <button onClick={() => setMapViewDevice(device)} className="text-emerald-600 hover:text-emerald-800 font-bold hover:underline text-[11px] cursor-pointer inline-flex items-center gap-0.5">
                            <MapPin className="w-3 h-3 text-emerald-600" />
                            <span>查看</span>
                          </button>
                          <button onClick={() => handleOpenDetail(device)} className="text-slate-600 hover:text-slate-800 font-medium hover:underline text-[11px] cursor-pointer">详情</button>
                          <button onClick={() => handleOpenEdit(device)} className="text-sky-600 hover:text-sky-800 font-medium hover:underline text-[11px] cursor-pointer">编辑</button>
                          <button onClick={() => setDeleteTargetId(device.id)} className="text-rose-500 hover:text-rose-700 font-medium hover:underline text-[11px] cursor-pointer">删除</button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {/* TAB 3: 声光报警器表格 */}
          {activeTab === 'alarm' && (
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-50/90 text-slate-600 border-b border-slate-200 sticky top-0 z-10 font-medium">
                <tr>
                  <th className="py-2.5 px-2 text-center whitespace-nowrap w-12 border-r border-slate-100">序号</th>
                  <th className="py-2.5 px-4 text-center whitespace-nowrap border-r border-slate-100">创建时间</th>
                  <th className="py-2.5 px-4 text-center whitespace-nowrap border-r border-slate-100">设备SN</th>
                  <th className="py-2.5 px-3 text-center whitespace-nowrap border-r border-slate-100 min-w-[160px]">厂区通用/关联项目</th>
                  <th className="py-2.5 px-3 text-center whitespace-nowrap border-r border-slate-100 min-w-[100px]">船型分层</th>
                  <th className="py-2.5 px-4 text-center whitespace-nowrap border-r border-slate-100">安装位置</th>
                  <th className="py-2.5 px-4 text-center whitespace-nowrap min-w-[140px]">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700 bg-white">
                {filteredAlarms.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-400">
                      暂无声光报警器数据记录
                    </td>
                  </tr>
                ) : (
                  filteredAlarms.map((device, idx) => (
                    <tr key={device.id} className="hover:bg-blue-50/30 transition-colors">
                      <td className="py-2.5 px-2 text-center text-slate-500 font-mono text-[11px] border-r border-slate-50">{idx + 1}</td>
                      <td className="py-2.5 px-4 text-center font-mono text-slate-600 text-[11px] whitespace-nowrap border-r border-slate-50">{device.createdAt}</td>
                      <td className="py-2.5 px-4 text-center font-mono text-slate-800 text-[11px] whitespace-nowrap border-r border-slate-50">{device.sn}</td>
                      <td className="py-2.5 px-3 text-center border-r border-slate-50">
                        {renderProjectCell(device)}
                      </td>
                      <td className="py-2.5 px-3 text-center border-r border-slate-50">
                        {renderLayerCell(device)}
                      </td>
                      <td className="py-2.5 px-4 text-center text-slate-800 whitespace-nowrap border-r border-slate-50">{device.location}</td>
                      <td className="py-2.5 px-4 text-center whitespace-nowrap">
                        <div className="flex items-center justify-center gap-2">
                          <button onClick={() => setMapViewDevice(device)} className="text-emerald-600 hover:text-emerald-800 font-bold hover:underline text-[11px] cursor-pointer inline-flex items-center gap-0.5">
                            <MapPin className="w-3 h-3 text-emerald-600" />
                            <span>查看</span>
                          </button>
                          <button onClick={() => handleOpenDetail(device)} className="text-slate-600 hover:text-slate-800 font-medium hover:underline text-[11px] cursor-pointer">详情</button>
                          <button onClick={() => handleOpenEdit(device)} className="text-sky-600 hover:text-sky-800 font-medium hover:underline text-[11px] cursor-pointer">编辑</button>
                          <button onClick={() => setDeleteTargetId(device.id)} className="text-rose-500 hover:text-rose-700 font-medium hover:underline text-[11px] cursor-pointer">删除</button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {/* TAB 4: 摄像头表格 */}
          {activeTab === 'camera' && (
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-50/90 text-slate-600 border-b border-slate-200 sticky top-0 z-10 font-medium">
                <tr>
                  <th className="py-2.5 px-2 text-center whitespace-nowrap w-12 border-r border-slate-100">序号</th>
                  <th className="py-2.5 px-3 text-center whitespace-nowrap border-r border-slate-100">设备编码</th>
                  <th className="py-2.5 px-4 text-center whitespace-nowrap border-r border-slate-100">设备名称</th>
                  <th className="py-2.5 px-3 text-center whitespace-nowrap border-r border-slate-100">摄像头 IP</th>
                  <th className="py-2.5 px-3 text-center whitespace-nowrap border-r border-slate-100">用户名</th>
                  <th className="py-2.5 px-4 text-center whitespace-nowrap border-r border-slate-100 min-w-[220px]">拉流串</th>
                  <th className="py-2.5 px-4 text-center whitespace-nowrap border-r border-slate-100">创建时间</th>
                  <th className="py-2.5 px-4 text-center whitespace-nowrap min-w-[140px]">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700 bg-white">
                {filteredCameras.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-400">
                      暂无摄像头设备记录
                    </td>
                  </tr>
                ) : (
                  filteredCameras.map((device, idx) => (
                    <tr key={device.id} className="hover:bg-blue-50/30 transition-colors">
                      <td className="py-2.5 px-2 text-center text-slate-500 font-mono text-[11px] border-r border-slate-50">{idx + 1}</td>
                      <td className="py-2.5 px-3 text-center font-mono text-slate-800 text-[11px] whitespace-nowrap border-r border-slate-50">{device.code}</td>
                      <td className="py-2.5 px-4 text-center text-slate-800 font-medium whitespace-nowrap border-r border-slate-50">{device.name}</td>
                      <td className="py-2.5 px-3 text-center font-mono text-slate-700 text-[11px] whitespace-nowrap border-r border-slate-50">
                        <span>{device.ipAddress || '-'}</span>
                        {device.port && <span className="text-slate-400">:{device.port}</span>}
                      </td>
                      <td className="py-2.5 px-3 text-center font-mono text-slate-600 text-[11px] whitespace-nowrap border-r border-slate-50">
                        {device.username || '-'}
                      </td>
                      <td className="py-2.5 px-4 text-center font-mono text-sky-700 text-[11px] border-r border-slate-50 max-w-[260px]">
                        <div className="truncate mx-auto" title={device.rtspUrl || '-'}>
                          {device.rtspUrl || '-'}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-center font-mono text-slate-600 text-[11px] whitespace-nowrap border-r border-slate-50">{device.createdAt}</td>
                      <td className="py-2.5 px-4 text-center whitespace-nowrap">
                        <div className="flex items-center justify-center gap-2.5">
                          <button
                            onClick={() => {
                              setShowDetailCameraPassword(false);
                              setMapViewDevice(device);
                            }}
                            className="text-emerald-600 hover:text-emerald-800 font-bold hover:underline text-[11px] cursor-pointer inline-flex items-center gap-0.5"
                          >
                            <MapPin className="w-3 h-3 text-emerald-600" />
                            <span>查看</span>
                          </button>
                          <button onClick={() => handleOpenEdit(device)} className="text-sky-600 hover:text-sky-800 font-medium hover:underline text-[11px] cursor-pointer">编辑</button>
                          <button onClick={() => setDeleteTargetId(device.id)} className="text-rose-500 hover:text-rose-700 font-medium hover:underline text-[11px] cursor-pointer">删除</button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

        </div>

        {/* 底部页码统计 */}
        <div className="px-4 py-2 bg-slate-50 border-t border-slate-200 text-xs text-slate-500 flex justify-between items-center shrink-0">
          <span>
            显示 1 到 {
              activeTab === 'main_station' ? filteredBaseStations.length :
              activeTab === 'exciter' ? filteredExciters.length :
              activeTab === 'gas_detector' ? filteredGasDetectors.length :
              activeTab === 'alarm' ? filteredAlarms.length : filteredCameras.length
            } 条，共 {
              activeTab === 'main_station' ? filteredBaseStations.length :
              activeTab === 'exciter' ? filteredExciters.length :
              activeTab === 'gas_detector' ? filteredGasDetectors.length :
              activeTab === 'alarm' ? filteredAlarms.length : filteredCameras.length
            } 条设备数据
          </span>
          <div className="flex items-center gap-1 text-[11px]">
            <button className="px-2 py-1 bg-white border border-slate-200 rounded text-slate-400 cursor-not-allowed">上一页</button>
            <button className="px-2.5 py-1 bg-blue-600 text-white rounded font-bold">1</button>
            <button className="px-2 py-1 bg-white border border-slate-200 rounded text-slate-400 cursor-not-allowed">下一页</button>
          </div>
        </div>
      </div>

      {/* 5. 新增 / 编辑 模态框 (包含造船项目及 3D BIM 模型分层关联配置，支持扩展增删多个作业面或有限空间) */}
      {(modalMode === 'create' || modalMode === 'edit') && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden border border-slate-200 animate-in fade-in zoom-in-95 duration-150">
            <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex justify-between items-center shrink-0">
              <h3 className="font-bold text-slate-800 text-sm flex items-center gap-2">
                {(activeTab === 'main_station' || activeTab === 'exciter') && <Radio className="w-4 h-4 text-blue-600" />}
                {activeTab === 'gas_detector' && <Flame className="w-4 h-4 text-amber-500" />}
                {activeTab === 'alarm' && <Volume2 className="w-4 h-4 text-rose-500" />}
                {activeTab === 'camera' && <Video className="w-4 h-4 text-sky-600" />}
                <span>
                  {modalMode === 'create' ? `新增${
                    activeTab === 'main_station' ? '主基站设备' :
                    activeTab === 'exciter' ? '激励器设备' :
                    activeTab === 'gas_detector' ? '气体探测器' :
                    activeTab === 'alarm' ? '声光报警器' : '识别摄像头'
                  }` : `编辑设备参数：${formFields.code || formFields.sn || formFields.name}`}
                </span>
              </h3>
              <button 
                onClick={() => setModalMode(null)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-200/60 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveForm} className="p-5 space-y-4 text-xs overflow-y-auto flex-1">
              
              {/* [可扩展关联作业面与船舶有限空间管理区] (摄像头不关联作业面/有限空间) */}
              {activeTab !== 'camera' && (
              <div className="bg-slate-50/90 rounded-xl border border-slate-200/90 p-3.5 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="p-1 rounded-md bg-blue-100 text-blue-700">
                      <Layers className="w-4 h-4" />
                    </span>
                    <div>
                      <div className="flex items-center gap-2">
                        <label className="text-slate-800 font-bold text-xs">
                          关联作业面 / 有限空间
                        </label>
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200/80 font-semibold">
                          已配置 {(formFields.associatedWorkfaces || []).length} 处空间
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-500 mt-0.5">
                        支持为当前设备灵活关联多处全厂作业面或船舶工程分层舱位，可动态增删扩展
                      </p>
                    </div>
                  </div>

                  {!isAddingAssoc && (
                    <button
                      type="button"
                      onClick={() => setIsAddingAssoc(true)}
                      className="px-2.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded text-[11px] font-semibold flex items-center gap-1 shadow-2xs transition-colors cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>添加作业面 / 空间</span>
                    </button>
                  )}
                </div>

                {/* 动态添加抽屉/表单框 */}
                {isAddingAssoc && (
                  <div className="bg-white p-3.5 rounded-lg border border-blue-200 shadow-xs space-y-3 animate-in fade-in zoom-in-98 duration-150">
                    <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                      <span className="font-bold text-xs text-blue-900 flex items-center gap-1.5">
                        <Plus className="w-3.5 h-3.5 text-blue-600" />
                        添加新的关联作业面 / 船舶有限空间
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setIsAddingAssoc(false);
                          setNewSpaceName('');
                        }}
                        className="text-slate-400 hover:text-slate-600 p-0.5 rounded"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* 选择添加类型 */}
                    <div className="grid grid-cols-2 gap-2 bg-slate-100/80 p-1 rounded-lg">
                      <button
                        type="button"
                        onClick={() => setNewAssocType('workface')}
                        className={`py-1.5 px-3 rounded text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                          newAssocType === 'workface'
                            ? 'bg-white text-purple-700 shadow-xs border border-purple-200'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <Building2 className="w-3.5 h-3.5 text-purple-600" />
                        <span>🏢 全厂通用作业面</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setNewAssocType('confinedSpace')}
                        className={`py-1.5 px-3 rounded text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                          newAssocType === 'confinedSpace'
                            ? 'bg-white text-sky-700 shadow-xs border border-sky-200'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <Ship className="w-3.5 h-3.5 text-blue-600" />
                        <span>🚢 船舶工程有限空间</span>
                      </button>
                    </div>

                    {/* 类型 1：全厂通用作业面选择 */}
                    {newAssocType === 'workface' && (
                      <div className="space-y-2">
                        <label className="block text-slate-700 font-semibold text-[11px]">
                          选择全厂作业面及对应电子围栏 <span className="text-rose-500">*</span>
                        </label>
                        <select
                          value={newYardWfId || allYardOptions[0]?.id}
                          onChange={(e) => setNewYardWfId(e.target.value)}
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-xs text-slate-800 focus:outline-none focus:border-purple-500 bg-white cursor-pointer"
                        >
                          {allYardOptions.map(wf => (
                            <option key={wf.id} value={wf.id}>
                              🏢 [{wf.code}] {wf.name} (工位: {wf.subArea} | 围栏: {wf.fenceCode})
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    {/* 类型 2：船舶工程有限空间选择 */}
                    {newAssocType === 'confinedSpace' && (
                      <div className="space-y-2.5">
                        <div className="grid grid-cols-2 gap-2.5">
                          <div>
                            <label className="block text-slate-700 font-semibold text-[11px] mb-1">
                              所属造船工程项目 <span className="text-rose-500">*</span>
                            </label>
                            <select
                              value={newPrjId || MOCK_PROJECTS[0].id}
                              onChange={(e) => setNewPrjId(e.target.value)}
                              className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-xs text-slate-800 focus:outline-none focus:border-blue-500 bg-white cursor-pointer"
                            >
                              {MOCK_PROJECTS.map(prj => (
                                <option key={prj.id} value={prj.id}>
                                  🚢 [{prj.id}] {prj.name}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="block text-slate-700 font-semibold text-[11px] mb-1">
                              模型分层区域 <span className="text-rose-500">*</span>
                            </label>
                            <select
                              value={newModelLevel || 'middle'}
                              onChange={(e) => setNewModelLevel(e.target.value)}
                              className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-xs text-slate-800 focus:outline-none focus:border-blue-500 bg-white cursor-pointer"
                            >
                              {MODEL_LAYER_OPTIONS.map(layer => (
                                <option key={layer.id} value={layer.id}>
                                  📐 {layer.fullName}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <div>
                          <label className="block text-slate-700 font-semibold text-[11px] mb-1">
                            有限空间 / 舱位作业面名称 (可选，留空将自动生成标准舱室名)
                          </label>
                          <input
                            type="text"
                            value={newSpaceName}
                            onChange={(e) => setNewSpaceName(e.target.value)}
                            placeholder="如: 1#液货舱双层底密闭空间 / 2#压载舱"
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-xs text-slate-800 focus:outline-none focus:border-blue-500 bg-white"
                          />
                        </div>
                      </div>
                    )}

                    <div className="flex justify-end gap-2 pt-1 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => {
                          setIsAddingAssoc(false);
                          setNewSpaceName('');
                        }}
                        className="px-3 py-1 bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 rounded text-xs cursor-pointer"
                      >
                        取消
                      </button>
                      <button
                        type="button"
                        onClick={handleAddAssociation}
                        className="px-3 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded text-xs font-semibold flex items-center gap-1 cursor-pointer shadow-2xs"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>确认添加至关联列表</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* 已关联空间列表 */}
                <div className="space-y-1.5">
                  {(!formFields.associatedWorkfaces || formFields.associatedWorkfaces.length === 0) ? (
                    <div className="p-3 text-center bg-white rounded-lg border border-dashed border-slate-200 text-slate-400 text-xs">
                      暂未关联作业面或有限空间，请点击上方“添加作业面 / 空间”进行配置
                    </div>
                  ) : (
                    formFields.associatedWorkfaces.map((assoc: DeviceAssociatedWorkface, index: number) => {
                      const isFirst = index === 0;
                      return (
                        <div
                          key={assoc.id}
                          className="flex items-center justify-between p-2.5 bg-white rounded-lg border border-slate-200 hover:border-blue-200 transition-colors shadow-2xs group"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="w-5 h-5 rounded-full bg-slate-100 text-slate-500 font-mono text-[10px] font-bold flex items-center justify-center shrink-0">
                              {index + 1}
                            </span>
                            {assoc.type === 'workface' ? (
                              <span className="p-1 rounded bg-purple-50 text-purple-600 shrink-0">
                                <Building2 className="w-3.5 h-3.5" />
                              </span>
                            ) : (
                              <span className="p-1 rounded bg-sky-50 text-blue-600 shrink-0">
                                <Ship className="w-3.5 h-3.5" />
                              </span>
                            )}
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="font-bold text-slate-800 text-xs truncate">
                                  {assoc.name}
                                </span>
                                {assoc.code && (
                                  <span className="font-mono text-[10px] text-slate-500 bg-slate-100 px-1.5 py-0.2 rounded shrink-0">
                                    {assoc.code}
                                  </span>
                                )}
                                {isFirst && (
                                  <span className="text-[9px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.2 rounded shrink-0">
                                    主关联
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-2 text-[10px] text-slate-500 mt-0.5 truncate">
                                {assoc.type === 'workface' ? (
                                  <>
                                    <span>工位: {assoc.yardSubArea || '厂区车间'}</span>
                                    <span>•</span>
                                    <span className="font-mono text-purple-700">围栏: {assoc.electricFence}</span>
                                  </>
                                ) : (
                                  <>
                                    <span className="text-blue-700 font-medium">项目: {assoc.projectName}</span>
                                    <span>•</span>
                                    <span className="text-sky-700">分层: {assoc.modelLevelName}</span>
                                    <span>•</span>
                                    <span className="font-mono text-emerald-700">围栏: {assoc.electricFence}</span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0 ml-2">
                            <button
                              type="button"
                              onClick={() => handleRemoveAssociation(assoc.id)}
                              className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded transition-colors cursor-pointer"
                              title="移除此关联空间"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
              )}

              {/* [模态表单 1] 主基站 / 激励器 特定属性 */}
              {(activeTab === 'main_station' || activeTab === 'exciter') && (
                <div className="space-y-3.5">
                  <div className="grid grid-cols-2 gap-3.5">
                    {/* 1. 编码 */}
                    <div>
                      <label className="block text-slate-700 font-semibold mb-1">
                        {activeTab === 'exciter' ? '激励器编码' : '基站编码'} <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={formFields.code || ''}
                        onChange={(e) => setFormFields({ ...formFields, code: e.target.value })}
                        placeholder={activeTab === 'exciter' ? '请输入激励器编码，如: EX-BOARD-01' : '请输入基站编码，如: BS-SEC-01'}
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-xs focus:outline-none focus:border-blue-500 font-mono"
                      />
                    </div>

                    {/* 2. 名称 */}
                    <div>
                      <label className="block text-slate-700 font-semibold mb-1">
                        {activeTab === 'exciter' ? '激励器名称' : '基站名称'} <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={formFields.name || ''}
                        onChange={(e) => setFormFields({ ...formFields, name: e.target.value })}
                        placeholder={activeTab === 'exciter' ? '请输入激励器名称，如: 1#液货舱激励器' : '请输入基站名称'}
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-xs focus:outline-none focus:border-blue-500"
                      />
                    </div>

                    {/* 3. 安装位置 */}
                    <div>
                      <label className="block text-slate-700 font-semibold mb-1">
                        {activeTab === 'exciter' ? '激励器安装位置' : '基站安装位置'} <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={formFields.location || ''}
                        onChange={(e) => {
                          const newLoc = e.target.value;
                          setFormFields({
                            ...formFields,
                            location: newLoc,
                            electricFence: formFields.electricFence || (newLoc ? `${newLoc}-围栏` : '517-9')
                          });
                        }}
                        placeholder="请输入安装具体位置，如: 左舷登船舷梯上口"
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-xs focus:outline-none focus:border-blue-500"
                      />
                    </div>

                    {/* 5. 设备回收状态 */}
                    <div>
                      <label className="block text-slate-700 font-semibold mb-1">设备回收状态</label>
                      <select
                        value={formFields.recycleStatus || '设备安装'}
                        onChange={(e) => setFormFields({ ...formFields, recycleStatus: e.target.value })}
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-xs focus:outline-none focus:border-blue-500 bg-white cursor-pointer"
                      >
                        <option value="设备安装">设备安装</option>
                        <option value="已回收">已回收</option>
                        <option value="维护中">维护中</option>
                        <option value="待安装">待安装</option>
                        <option value="临时撤场">临时撤场</option>
                        <option value="拟拆除">拟拆除</option>
                      </select>
                    </div>

                    {/* 6. 信号丢失时间（步进器）与 辅助定位 (同第一行) */}
                    <div>
                      <label className="block text-slate-700 font-semibold mb-1">信号丢失时间 (分钟)</label>
                      <div className="flex items-center">
                        <button
                          type="button"
                          onClick={() => setFormFields({ ...formFields, signalLossTime: Math.max(0, (Number(formFields.signalLossTime) || 0) - 1) })}
                          className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-l text-slate-700 font-bold"
                        >
                          —
                        </button>
                        <input
                          type="number"
                          value={formFields.signalLossTime ?? 5}
                          onChange={(e) => setFormFields({ ...formFields, signalLossTime: Number(e.target.value) })}
                          className="w-full text-center py-1 border-t border-b border-slate-300 text-xs font-mono font-bold focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setFormFields({ ...formFields, signalLossTime: (Number(formFields.signalLossTime) || 0) + 1 })}
                          className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-r text-slate-700 font-bold"
                        >
                          +
                        </button>
                      </div>
                    </div>

                    {/* 辅助定位 (与信号丢失时间同行) */}
                    <div>
                      <label className="block text-slate-700 font-semibold mb-1">辅助定位</label>
                      <select
                        value={formFields.auxPositioning || '否'}
                        onChange={(e) => setFormFields({ ...formFields, auxPositioning: e.target.value })}
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-xs focus:outline-none focus:border-blue-500 bg-white cursor-pointer font-medium text-slate-800"
                      >
                        <option value="否">否</option>
                        <option value="是">是</option>
                      </select>
                    </div>

                    {/* 7. 定位衰减系数 (0~31) 与 8. 覆盖范围 (同行) */}
                    <div>
                      <label className="block text-slate-700 font-semibold mb-1">定位衰减系数</label>
                      <select
                        value={String(formFields.attenuationCoeff ?? '0')}
                        onChange={(e) => {
                          const newCoeff = e.target.value;
                          const newCoverage = String(getCoverageRadiusByAttenuation(newCoeff));
                          setFormFields({
                            ...formFields,
                            attenuationCoeff: newCoeff,
                            coverageRange: newCoverage
                          });
                        }}
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-xs focus:outline-none focus:border-blue-500 bg-white cursor-pointer font-mono"
                      >
                        {Array.from({ length: 32 }, (_, i) => (
                          <option key={i} value={String(i)}>
                            {i} (对应 {getCoverageRadiusByAttenuation(i)} 米)
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-slate-700 font-semibold mb-1 flex items-center justify-between">
                        <span>覆盖范围</span>
                        <span className="text-[11px] font-normal text-slate-400">（衰减系数联动）</span>
                      </label>
                      <div className="relative flex items-center">
                        <input
                          type="text"
                          readOnly
                          disabled
                          value={`${getCoverageRadiusByAttenuation(formFields.attenuationCoeff ?? 0)}`}
                          placeholder="50"
                          className="w-full pl-2.5 pr-7 py-1.5 border border-slate-200 bg-slate-100 rounded text-xs text-slate-500 font-mono font-bold cursor-not-allowed select-none"
                        />
                        <span className="absolute right-2.5 text-slate-400 text-xs font-bold pointer-events-none">m</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* [模态表单 2] 气体探测器特定属性 */}
              {activeTab === 'gas_detector' && (
                <div className="space-y-3.5">
                  <div className="grid grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-slate-700 font-semibold mb-1">
                        设备SN编号 <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={formFields.sn || ''}
                        onChange={(e) => setFormFields({ ...formFields, sn: e.target.value, name: formFields.name || `气体探测器-${e.target.value}` })}
                        placeholder="如: 866833080749440"
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-xs focus:outline-none focus:border-blue-500 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-700 font-semibold mb-1">
                        设备名称 <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={formFields.name || ''}
                        onChange={(e) => setFormFields({ ...formFields, name: e.target.value })}
                        placeholder="如: 1#液货舱四合一气体探测器"
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-xs focus:outline-none focus:border-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-700 font-semibold mb-1">
                        安装具体位置 <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={formFields.location || ''}
                        onChange={(e) => setFormFields({ ...formFields, location: e.target.value })}
                        placeholder="如: 1#液货舱下部隔板"
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-xs focus:outline-none focus:border-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-700 font-semibold mb-1">安装场所</label>
                      <select
                        value={formFields.installationSite || '舱内'}
                        onChange={(e) => setFormFields({ ...formFields, installationSite: e.target.value })}
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-xs focus:outline-none focus:border-blue-500 bg-white cursor-pointer"
                      >
                        <option value="舱内">舱内 (密闭/受限空间)</option>
                        <option value="室外">室外 (露天甲板/船台)</option>
                        <option value="室内">室内 (车间/泵房)</option>
                        <option value="码头">码头 (系泊舾装作业区)</option>
                      </select>
                    </div>

                  </div>
                </div>
              )}

              {/* [模态表单 3] 声光报警器特定属性 */}
              {activeTab === 'alarm' && (
                <div className="space-y-3.5">
                  <div className="grid grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-slate-700 font-semibold mb-1">
                        设备SN编号 <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={formFields.sn || ''}
                        onChange={(e) => setFormFields({ ...formFields, sn: e.target.value, name: formFields.name || `声光报警器-${e.target.value}` })}
                        placeholder="如: 867655086345884"
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-xs focus:outline-none focus:border-blue-500 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-700 font-semibold mb-1">
                        设备名称 <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={formFields.name || ''}
                        onChange={(e) => setFormFields({ ...formFields, name: e.target.value })}
                        placeholder="如: 机舱应急声光告警器"
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-xs focus:outline-none focus:border-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-700 font-semibold mb-1">
                        安装具体位置 <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={formFields.location || ''}
                        onChange={(e) => setFormFields({ ...formFields, location: e.target.value })}
                        placeholder="如: 机舱二层辅机平台"
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-xs focus:outline-none focus:border-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-700 font-semibold mb-1">安装场所</label>
                      <select
                        value={formFields.installationSite || '舱内'}
                        onChange={(e) => setFormFields({ ...formFields, installationSite: e.target.value })}
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-xs focus:outline-none focus:border-blue-500 bg-white cursor-pointer"
                      >
                        <option value="舱内">舱内 (密闭动力舱)</option>
                        <option value="室外">室外 (主甲板/船台)</option>
                        <option value="室内">室内 (车间/集控室)</option>
                        <option value="码头">码头 (舾装泊位)</option>
                      </select>
                    </div>

                  </div>
                </div>
              )}

              {/* [模态表单 4] 摄像头特定属性 */}
              {activeTab === 'camera' && (
                <div className="space-y-3.5">
                  <div className="grid grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-slate-700 font-semibold mb-1">
                        设备编码 <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={formFields.code || ''}
                        onChange={(e) => setFormFields({ ...formFields, code: e.target.value })}
                        placeholder="如: CAM-SEC-01"
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-xs focus:outline-none focus:border-blue-500 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-700 font-semibold mb-1">
                        设备名称 <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={formFields.name || ''}
                        onChange={(e) => setFormFields({ ...formFields, name: e.target.value })}
                        placeholder="如: 总组平台一防爆全景球机"
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-xs focus:outline-none focus:border-blue-500"
                      />
                    </div>
                  </div>

                  {/* 摄像头流配置 */}
                  <div className="bg-slate-50/90 rounded-xl border border-slate-200/90 p-3.5 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="p-1 rounded-md bg-sky-100 text-sky-700">
                          <Globe className="w-4 h-4" />
                        </span>
                        <div>
                          <div className="text-slate-800 font-bold text-xs">摄像头流配置</div>
                          <p className="text-[10px] text-slate-500">配置摄像头设备网络 IP、鉴权账号密码及视频拉流地址</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const proto = (formFields.streamProtocol || 'RTSP').toLowerCase();
                          const ip = (formFields.ipAddress || '192.168.205.110').trim();
                          const port = (formFields.port || '554').trim();
                          const user = (formFields.username || '').trim();
                          const pwd = formFields.password || '';
                          const auth = user ? (pwd ? `${user}:${pwd}@` : `${user}@`) : '';
                          const scheme = proto === 'rtmp' ? 'rtmp' : proto === 'hls' ? 'http' : 'rtsp';
                          const suffix = proto === 'hls' ? 'live/stream.m3u8' : proto === 'rtmp' ? 'live/stream' : 'h264/ch1/main/av_stream';
                          setFormFields({
                            ...formFields,
                            rtspUrl: `${scheme}://${auth}${ip}${port ? `:${port}` : ''}/${suffix}`
                          });
                        }}
                        className="px-2.5 py-1 bg-white hover:bg-sky-50 text-sky-700 border border-sky-200 rounded text-[11px] font-semibold flex items-center gap-1 shadow-2xs transition-colors cursor-pointer"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>按配置生成拉流串</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-slate-700 font-semibold mb-1">
                          摄像头 IP <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="text"
                          required
                          value={formFields.ipAddress || ''}
                          onChange={(e) => setFormFields({ ...formFields, ipAddress: e.target.value })}
                          placeholder="如: 192.168.205.110"
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-xs focus:outline-none focus:border-blue-500 font-mono bg-white"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-slate-700 font-semibold mb-1">端口</label>
                          <input
                            type="text"
                            value={formFields.port || ''}
                            onChange={(e) => setFormFields({ ...formFields, port: e.target.value })}
                            placeholder="554"
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-xs focus:outline-none focus:border-blue-500 font-mono bg-white"
                          />
                        </div>
                        <div>
                          <label className="block text-slate-700 font-semibold mb-1">流协议</label>
                          <select
                            value={formFields.streamProtocol || 'RTSP'}
                            onChange={(e) => setFormFields({ ...formFields, streamProtocol: e.target.value })}
                            className="w-full px-2 py-1.5 border border-slate-300 rounded text-xs focus:outline-none focus:border-blue-500 bg-white cursor-pointer font-mono"
                          >
                            <option value="RTSP">RTSP</option>
                            <option value="RTMP">RTMP</option>
                            <option value="HLS">HLS</option>
                            <option value="GB28181">GB28181</option>
                          </select>
                        </div>
                      </div>

                      <div>
                        <label className="block text-slate-700 font-semibold mb-1">用户名</label>
                        <input
                          type="text"
                          value={formFields.username || ''}
                          onChange={(e) => setFormFields({ ...formFields, username: e.target.value })}
                          placeholder="如: admin"
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-xs focus:outline-none focus:border-blue-500 font-mono bg-white"
                        />
                      </div>

                      <div>
                        <label className="block text-slate-700 font-semibold mb-1">密码</label>
                        <div className="relative flex items-center">
                          <input
                            type={showCameraPassword ? 'text' : 'password'}
                            value={formFields.password || ''}
                            onChange={(e) => setFormFields({ ...formFields, password: e.target.value })}
                            placeholder="请输入摄像头登录密码"
                            className="w-full pl-2.5 pr-8 py-1.5 border border-slate-300 rounded text-xs focus:outline-none focus:border-blue-500 font-mono bg-white"
                          />
                          <button
                            type="button"
                            onClick={() => setShowCameraPassword(prev => !prev)}
                            className="absolute right-2 text-slate-400 hover:text-slate-600 cursor-pointer"
                            title={showCameraPassword ? '隐藏密码' : '显示密码'}
                          >
                            {showCameraPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      </div>

                      <div className="col-span-2">
                        <label className="block text-slate-700 font-semibold mb-1">
                          拉流串 <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="text"
                          required
                          value={formFields.rtspUrl || ''}
                          onChange={(e) => setFormFields({ ...formFields, rtspUrl: e.target.value })}
                          placeholder="如: rtsp://admin:123456@192.168.205.110:554/h264/ch1/main/av_stream"
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-xs focus:outline-none focus:border-blue-500 font-mono bg-white"
                        />
                      </div>

                      <div className="col-span-2">
                        <label className="block text-slate-700 font-semibold mb-1">API 接口 URL (选填)</label>
                        <input
                          type="text"
                          value={formFields.apiUrl || ''}
                          onChange={(e) => setFormFields({ ...formFields, apiUrl: e.target.value })}
                          placeholder="如: http://192.168.205.110:7571"
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-xs focus:outline-none focus:border-blue-500 font-mono bg-white"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* [统一地图三维空间定位与地图关联拾取卡片] */}
              <div className="p-3.5 bg-gradient-to-br from-slate-900 to-cyan-950 rounded-xl text-white border border-cyan-800/80 shadow-md space-y-2.5">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={openMapPicker}
                    className="px-3.5 py-1.5 bg-cyan-600 hover:bg-cyan-500 text-white rounded text-[11px] font-bold transition-all shadow-md flex items-center gap-1.5 cursor-pointer ring-1 ring-cyan-400/50 hover:ring-cyan-300"
                  >
                    <MapPin className="w-3.5 h-3.5 text-cyan-200" />
                    <span>{activeTab === 'camera' ? '🗺️ 点击三维模型拾取/更新坐标' : '🗺️ 点击三维模型添加/更新关联 (坐标)'}</span>
                  </button>

                  {(formFields.positionX !== null && formFields.positionX !== undefined) && (
                    <span className="text-emerald-300 text-[11px] font-medium flex items-center gap-1.5 bg-emerald-950/80 px-2.5 py-1 rounded-md border border-emerald-700/60">
                      <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping"></span>
                      <span>{activeTab === 'camera' ? '已设置定位坐标信息' : '已关联定位坐标信息'}</span>
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-2.5 text-xs font-mono">
                  <div>
                    <label className="block text-slate-400 text-[10px] mb-0.5">安装位置X轴 (m)</label>
                    <input
                      type="number"
                      step="0.01"
                      value={formFields.positionX ?? ''}
                      onChange={(e) => {
                        const val = e.target.value === '' ? null : Number(e.target.value);
                        setFormFields({ ...formFields, positionX: val });
                        if (val !== null) setFormError(null);
                      }}
                      placeholder="未采集"
                      className="w-full px-2.5 py-1 bg-slate-950 border border-slate-700 rounded text-cyan-300 font-bold focus:outline-none focus:border-cyan-400 placeholder:text-slate-600 text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-400 text-[10px] mb-0.5">安装位置Y轴 (m)</label>
                    <input
                      type="number"
                      step="0.01"
                      value={formFields.positionY ?? ''}
                      onChange={(e) => {
                        const val = e.target.value === '' ? null : Number(e.target.value);
                        setFormFields({ ...formFields, positionY: val });
                        if (val !== null) setFormError(null);
                      }}
                      placeholder="未采集"
                      className="w-full px-2.5 py-1 bg-slate-950 border border-slate-700 rounded text-cyan-300 font-bold focus:outline-none focus:border-cyan-400 placeholder:text-slate-600 text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-400 text-[10px] mb-0.5">安装位置Z轴 (m)</label>
                    <input
                      type="number"
                      step="0.01"
                      value={formFields.positionZ ?? ''}
                      onChange={(e) => {
                        const val = e.target.value === '' ? null : Number(e.target.value);
                        setFormFields({ ...formFields, positionZ: val });
                        if (val !== null) setFormError(null);
                      }}
                      placeholder="未采集"
                      className="w-full px-2.5 py-1 bg-slate-950 border border-slate-700 rounded text-cyan-300 font-bold focus:outline-none focus:border-cyan-400 placeholder:text-slate-600 text-xs"
                    />
                  </div>
                </div>

                {/* 点击地图添加/返回后展示关联的作业面/工程项目与电子围栏信息 (摄像头不显示此关联信息) */}
                {activeTab !== 'camera' && (
                <div className="pt-2 border-t border-cyan-900/60 grid grid-cols-2 gap-2 text-xs">
                  <div className="flex items-center gap-1.5 bg-slate-950/80 px-3 py-1.5 rounded-lg border border-slate-800">
                    <span className="text-slate-400 text-[11px] shrink-0">关联作业面/工程:</span>
                    <span className="font-bold text-amber-300 text-[11px] truncate">
                      {formFields.associatedWorkfaces && formFields.associatedWorkfaces.length > 0
                        ? `${formFields.associatedWorkfaces[0].name}${formFields.associatedWorkfaces.length > 1 ? ` (等 ${formFields.associatedWorkfaces.length} 处空间)` : ''}`
                        : (formFields.associationType === 'global' ? (formFields.workfaceName || '全厂通用作业面') : (formFields.project || '造船工程项目'))}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 bg-slate-950/80 px-3 py-1.5 rounded-lg border border-slate-800">
                    <span className="text-slate-400 text-[11px] shrink-0">关联电子围栏:</span>
                    <span className="font-mono font-bold text-emerald-400 text-[11px] truncate">
                      🛡️ {formFields.electricFence || (formFields.associationType === 'global' ? 'EF-SEC-01' : 'EF-PRJ-01')}
                    </span>
                  </div>
                </div>
                )}


              </div>

              {formError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-700 text-xs flex items-center justify-between gap-2 animate-in fade-in duration-200">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                    <span className="font-medium">{formError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={openMapPicker}
                    className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded font-bold text-[11px] shrink-0 transition-colors shadow-2xs cursor-pointer"
                  >
                    立即在三维模型采集坐标
                  </button>
                </div>
              )}

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setModalMode(null);
                    setFormError(null);
                  }}
                  className="px-4 py-1.5 bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded text-xs font-medium cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded text-xs font-medium cursor-pointer shadow-2xs"
                >
                  保存提交
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 6. 详情 Modal 弹窗 */}
      {modalMode === 'detail' && selectedDevice && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-lg overflow-hidden border border-slate-200 animate-in fade-in zoom-in-95 duration-150">
            <div className="px-5 py-3.5 bg-slate-900 text-white flex justify-between items-center">
              <div className="flex items-center gap-2">
                <Cpu className="w-4 h-4 text-cyan-400" />
                <span className="font-bold text-sm">
                  {(activeTab === 'main_station' || activeTab === 'exciter') && (activeTab === 'exciter' ? '激励器设备详情' : '基站设备详情')}
                  {activeTab === 'gas_detector' && '气体探测器参数详情'}
                  {activeTab === 'alarm' && '声光报警器状态详情'}
                  {activeTab === 'camera' && '智能摄像头详细配置'}
                </span>
              </div>
              <button 
                onClick={() => setModalMode(null)}
                className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs text-slate-700">
              
              {/* 核心参数列表 */}
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-1.5 font-mono">
                <div className="flex justify-between">
                  <span className="text-slate-500">唯一识别码：</span>
                  <span className="font-bold text-slate-900">{selectedDevice.code || selectedDevice.sn || selectedDevice.id}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">设备名称：</span>
                  <span className="font-bold text-blue-700">{selectedDevice.name}</span>
                </div>
              </div>

              {/* 造船工程项目与空间关联卡片 (支持多作业面/有限空间清单展示，摄像头不显示) */}
              {activeTab !== 'camera' && (
              <div className="p-3 bg-gradient-to-br from-slate-50 to-blue-50/30 rounded-lg border border-slate-200/90 space-y-2.5 text-xs">
                <div className="flex items-center justify-between pb-1.5 border-b border-slate-200/60">
                  <span className="font-bold text-slate-800 flex items-center gap-1.5">
                    <Layers className="w-4 h-4 text-blue-600" />
                    关联作业面与船舶有限空间
                  </span>
                  {selectedDevice.associatedWorkfaces && selectedDevice.associatedWorkfaces.length > 0 ? (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800">
                      已关联 {selectedDevice.associatedWorkfaces.length} 处空间
                    </span>
                  ) : (
                    selectedDevice.associationType === 'global' || selectedDevice.project === '全厂通用设备' ? (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 text-purple-700">
                        全厂通用配置
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-100 text-sky-800">
                        指定项目 3D 绑定
                      </span>
                    )
                  )}
                </div>

                {selectedDevice.associatedWorkfaces && selectedDevice.associatedWorkfaces.length > 0 ? (
                  <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                    {selectedDevice.associatedWorkfaces.map((assoc: any, idx: number) => (
                      <div key={assoc.id || idx} className="p-2 bg-white rounded-lg border border-slate-200/80 space-y-1 shadow-2xs">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-1.5">
                            {assoc.type === 'workface' ? (
                              <span className="p-0.5 bg-purple-50 text-purple-700 rounded"><Building2 className="w-3.5 h-3.5" /></span>
                            ) : (
                              <span className="p-0.5 bg-sky-50 text-blue-600 rounded"><Ship className="w-3.5 h-3.5" /></span>
                            )}
                            <span className="font-bold text-slate-800 text-xs">{assoc.name}</span>
                            {assoc.code && <span className="font-mono text-[10px] text-slate-500 bg-slate-100 px-1 py-0.2 rounded">{assoc.code}</span>}
                          </div>
                          {idx === 0 && (
                            <span className="text-[9px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.2 rounded">
                              主关联
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 text-[10px] text-slate-500 flex-wrap">
                          {assoc.type === 'workface' ? (
                            <>
                              <span>工位: {assoc.yardSubArea || '厂区车间'}</span>
                              <span>•</span>
                              <span className="font-mono text-purple-700">围栏: {assoc.electricFence}</span>
                            </>
                          ) : (
                            <>
                              <span className="text-blue-700 font-medium">项目: {assoc.projectName}</span>
                              <span>•</span>
                              <span className="text-sky-700">分层: {assoc.modelLevelName}</span>
                              <span>•</span>
                              <span className="font-mono text-emerald-700">围栏: {assoc.electricFence}</span>
                            </>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  selectedDevice.associationType === 'global' || selectedDevice.project === '全厂通用设备' ? (
                    <div className="space-y-1.5">
                      <div className="flex justify-between items-center">
                        <span className="text-slate-500">关联全厂作业面：</span>
                        <span className="font-bold text-purple-800">{selectedDevice.workfaceName || '全厂通用作业面'}</span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-slate-500">联动电子围栏：</span>
                        <span className="font-mono font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                          🛡️ {selectedDevice.electricFence || 'EF-SEC-01'}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className="flex justify-between items-center">
                        <span className="text-slate-500">工程项目编码及名称：</span>
                        <div className="flex items-center gap-1.5 font-bold text-slate-900">
                          <span className="font-mono bg-blue-100 text-blue-800 px-1.5 py-0.2 rounded text-[11px]">
                            {selectedDevice.projectId || 'PRJ'}
                          </span>
                          <span>{selectedDevice.project}</span>
                        </div>
                      </div>

                      <div className="flex justify-between items-center">
                        <span className="text-slate-500">船型模型分层：</span>
                        {(() => {
                          const l = getLayerOption(selectedDevice.modelLevel);
                          return l ? (
                            <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-[11px] font-bold border ${l.badgeBg} ${l.badgeText} ${l.badgeBorder}`}>
                              <Layers className="w-3.5 h-3.5" />
                              <span>{l.fullName}</span>
                            </span>
                          ) : (
                            <span className="font-semibold text-slate-800">{selectedDevice.modelLevelName || '通用视角'}</span>
                          );
                        })()}
                      </div>

                      <div className="flex justify-between items-center">
                        <span className="text-slate-500">关联有限空间：</span>
                        <span className="font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded border border-rose-200">
                          🔒 {selectedDevice.confinedSpaceName || '标准工程舱室'}
                        </span>
                      </div>

                      <div className="flex justify-between items-center">
                        <span className="text-slate-500">联动电子围栏：</span>
                        <span className="font-mono font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                          🛡️ {selectedDevice.electricFence || 'EF-LNG-CS01'}
                        </span>
                      </div>
                    </div>
                  )
                )}

                <div className="pt-1.5 border-t border-slate-200/60 flex justify-between items-center font-mono text-[11px]">
                  <span className="text-slate-500 font-sans">物理三维坐标：</span>
                  <span className="text-cyan-700 font-bold bg-cyan-50 px-2 py-0.5 rounded border border-cyan-200">
                    X: {selectedDevice.positionX ?? 350.2}, Y: {selectedDevice.positionY ?? 10.1}, Z: {selectedDevice.positionZ ?? -150.4}
                  </span>
                </div>
              </div>
              )}

              {/* 其他补充参数 */}
              <div className="grid grid-cols-2 gap-x-4 gap-y-2.5">
                {(activeTab === 'main_station' || activeTab === 'exciter') && (
                  <>
                    <div className="flex justify-between border-b border-slate-100 pb-1.5"><span className="text-slate-500">回收状态：</span><span className="font-medium text-slate-800">{selectedDevice.recycleStatus}</span></div>
                    <div className="flex justify-between border-b border-slate-100 pb-1.5"><span className="text-slate-500">安装位置：</span><span className="font-medium text-slate-800">{selectedDevice.location}</span></div>
                    <div className="flex justify-between border-b border-slate-100 pb-1.5"><span className="text-slate-500">覆盖范围：</span><span className="font-mono text-blue-600 font-bold">{selectedDevice.coverageRange || '23m'}</span></div>
                    <div className="flex justify-between border-b border-slate-100 pb-1.5"><span className="text-slate-500">辅助定位：</span><span className="font-medium text-slate-800">{selectedDevice.auxPositioning}</span></div>
                  </>
                )}

                {activeTab === 'gas_detector' && (
                  <>
                    <div className="flex justify-between border-b border-slate-100 pb-1.5"><span className="text-slate-500">安装位置：</span><span className="font-medium text-slate-800">{selectedDevice.location || '未设定'}</span></div>
                    <div className="flex justify-between border-b border-slate-100 pb-1.5"><span className="text-slate-500">创建时间：</span><span className="font-mono text-slate-800">{selectedDevice.createdAt}</span></div>
                  </>
                )}

                {activeTab === 'alarm' && (
                  <>
                    <div className="flex justify-between border-b border-slate-100 pb-1.5"><span className="text-slate-500">安装位置：</span><span className="font-medium text-slate-800">{selectedDevice.location || '未设定'}</span></div>
                    <div className="flex justify-between border-b border-slate-100 pb-1.5"><span className="text-slate-500">创建时间：</span><span className="font-mono text-slate-800">{selectedDevice.createdAt}</span></div>
                  </>
                )}

                {activeTab === 'camera' && (
                  <>
                    <div className="flex justify-between border-b border-slate-100 pb-1.5"><span className="text-slate-500">摄像头 IP：</span><span className="font-mono text-slate-800">{selectedDevice.ipAddress || '-'}{selectedDevice.port ? `:${selectedDevice.port}` : ''}</span></div>
                    <div className="flex justify-between border-b border-slate-100 pb-1.5"><span className="text-slate-500">流协议：</span><span className="font-mono text-slate-800">{selectedDevice.streamProtocol || 'RTSP'}</span></div>
                    <div className="flex justify-between border-b border-slate-100 pb-1.5"><span className="text-slate-500">用户名：</span><span className="font-mono text-slate-800">{selectedDevice.username || '-'}</span></div>
                    <div className="flex justify-between border-b border-slate-100 pb-1.5"><span className="text-slate-500">密码：</span><span className="font-mono text-slate-800">{selectedDevice.password ? '••••••' : '-'}</span></div>
                    <div className="flex justify-between border-b border-slate-100 pb-1.5 col-span-2 gap-2"><span className="text-slate-500 shrink-0">拉流串：</span><span className="font-mono text-sky-700 break-all text-right">{selectedDevice.rtspUrl || '-'}</span></div>
                    <div className="flex justify-between border-b border-slate-100 pb-1.5 col-span-2"><span className="text-slate-500">API接口：</span><span className="font-mono text-sky-700">{selectedDevice.apiUrl || '-'}</span></div>
                    <div className="flex justify-between border-b border-slate-100 pb-1.5 col-span-2"><span className="text-slate-500">物理三维坐标：</span><span className="font-mono text-cyan-700 font-bold">X: {selectedDevice.positionX ?? 350.2}, Y: {selectedDevice.positionY ?? 10.1}, Z: {selectedDevice.positionZ ?? -150.4}</span></div>
                  </>
                )}
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-between items-center">
                <button
                  onClick={() => { setDeleteTargetId(selectedDevice.id); }}
                  className="px-3 py-1.5 text-rose-600 hover:bg-rose-50 rounded border border-rose-200 text-xs font-medium flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>删除设备</span>
                </button>

                <div className="flex gap-2">
                  <button
                    onClick={() => handleOpenEdit(selectedDevice)}
                    className="px-4 py-1.5 bg-blue-50 text-blue-600 border border-blue-200 hover:bg-blue-100 rounded text-xs font-medium cursor-pointer"
                  >
                    编辑参数
                  </button>
                  <button
                    onClick={() => setModalMode(null)}
                    className="px-4 py-1.5 bg-slate-800 hover:bg-slate-900 text-white rounded text-xs font-medium cursor-pointer shadow-2xs"
                  >
                    关闭窗口
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 8. 二次删除确认 模态框 */}
      {deleteTargetId && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-sm overflow-hidden border border-slate-200 p-5 space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-rose-100 flex items-center justify-center text-rose-600 shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h4 className="font-bold text-slate-900 text-sm">确认删除设备记录？</h4>
                <p className="text-slate-500 text-xs mt-0.5">该操作无法撤销，设备将被移出系统名册。</p>
              </div>
            </div>

            <div className="flex justify-end gap-2.5 pt-2 border-t border-slate-100">
              <button
                onClick={() => setDeleteTargetId(null)}
                className="px-3.5 py-1.5 bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded text-xs font-medium cursor-pointer"
              >
                取消
              </button>
              <button
                onClick={confirmDelete}
                className="px-3.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded text-xs font-medium cursor-pointer shadow-2xs"
              >
                确认删除
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 9. 同步驾驶舱三维模型的可视化设备坐标拾取器 Modal (全屏 100vw * 100vh) */}
      {isMapPickerOpen && (() => {
        const pickerFloors = getShipFloorsForProject(pickerProjectId);
        const pickerProjectObj = MOCK_PROJECTS.find((p) => p.id === pickerProjectId) || MOCK_PROJECTS[0];
        const cameraPresets = pickerViewScope === 'yard'
          ? ([
              { id: 'overview', label: '全景鸟瞰' },
              { id: 'slipway', label: '船台重吊' },
              { id: 'pier', label: '舾装码头' },
              { id: 'top', label: '正顶俯视' },
            ] as { id: YardCameraPreset; label: string }[])
          : ([
              { id: 'overview', label: '标准轴测' },
              { id: 'side', label: '左舷平视' },
              { id: 'top', label: '俯视甲板' },
              { id: 'stern', label: '机舱艉部' },
            ] as { id: YardCameraPreset; label: string }[]);

        return (
        <div className="fixed inset-0 z-50 bg-[#020b18] flex flex-col w-screen h-screen overflow-hidden animate-in fade-in duration-200">
          <div className="bg-[#020b18] w-full h-full flex flex-col overflow-hidden">
            {/* 顶栏 Header */}
            <div className="px-6 py-3 bg-[#04142b] border-b border-cyan-900/80 flex items-center justify-between shrink-0 gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="p-2 bg-cyan-500/10 border border-cyan-500/40 rounded-xl text-cyan-400 shrink-0">
                  <Crosshair className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-white font-bold text-base flex items-center gap-2.5 flex-wrap">
                    <span>驾驶舱同步三维模型坐标拾取器</span>
                    <span className="text-xs font-mono px-2.5 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 font-semibold">
                      {pickerViewScope === 'yard' ? '全厂3D全景模型' : `造船项目3D模型 · ${pickerProjectObj.name}`}
                    </span>
                  </h3>
                  <p className="text-slate-400 text-xs mt-0.5 truncate">
                    左键旋转视角、右键平移、滚轮缩放；在三维船厂或船体分层模型任意位置左键单击，即可精确拾取 X / Y / Z 空间坐标并返回表单
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={confirmMapPicker}
                  disabled={!tempPickCoords}
                  className={`px-5 py-2 font-bold rounded-lg text-xs transition-all flex items-center gap-1.5 ${
                    tempPickCoords
                      ? 'bg-cyan-600 hover:bg-cyan-500 text-white cursor-pointer shadow-lg shadow-cyan-600/30'
                      : 'bg-slate-800 text-slate-500 cursor-not-allowed border border-slate-700'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>确认采用当前三维坐标</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsMapPickerOpen(false)}
                  className="text-slate-400 hover:text-white p-2 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
                  title="关闭并取消"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* 同步驾驶舱三维控制与实时坐标栏 */}
            <div className="px-6 py-2.5 bg-[#061833] border-b border-[#1f4a7c]/70 flex flex-wrap items-center justify-between gap-3 text-xs shrink-0">
              <div className="flex items-center flex-wrap gap-2.5">
                {/* 场景切换：全厂全景 vs 单船模型 */}
                <div className="inline-flex items-center bg-[#031024] p-0.5 rounded-lg border border-[#1f4a7c]/80">
                  <button
                    type="button"
                    onClick={() => {
                      setPickerViewScope('yard');
                      setPickerCameraPreset('overview');
                      setPickerPresetVersion((v) => v + 1);
                    }}
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors ${
                      pickerViewScope === 'yard'
                        ? 'bg-cyan-600 text-white shadow-xs'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <Building2 className="w-3.5 h-3.5" />
                    <span>全厂3D全景</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPickerViewScope('project');
                      setPickerCameraPreset('overview');
                      setPickerPresetVersion((v) => v + 1);
                    }}
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors ${
                      pickerViewScope === 'project'
                        ? 'bg-cyan-600 text-white shadow-xs'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <Ship className="w-3.5 h-3.5" />
                    <span>造船项目3D模型</span>
                  </button>
                </div>

                {/* 单船模型项目、分层与楼层联动选择器 */}
                {pickerViewScope === 'project' && (
                  <>
                    <select
                      value={pickerProjectId}
                      onChange={(e) => {
                        setPickerProjectId(e.target.value);
                        setPickerFloor('all');
                        setPickerCameraPreset('overview');
                        setPickerPresetVersion((v) => v + 1);
                      }}
                      className="px-2.5 py-1 bg-[#031024] border border-[#1f4a7c] rounded-lg text-cyan-200 text-xs font-medium focus:outline-none focus:border-cyan-400 cursor-pointer"
                    >
                      {MOCK_PROJECTS.map((prj) => (
                        <option key={prj.id} value={prj.id}>
                          {prj.name}
                        </option>
                      ))}
                    </select>

                    <select
                      value={pickerModelLevel}
                      onChange={(e) => {
                        setPickerModelLevel(e.target.value as ShipModelLevel);
                        setPickerFloor('all');
                      }}
                      className="px-2.5 py-1 bg-[#031024] border border-[#1f4a7c] rounded-lg text-amber-300 text-xs font-medium focus:outline-none focus:border-cyan-400 cursor-pointer"
                    >
                      {SHIP_MODEL_LEVELS.map((lvl) => (
                        <option key={lvl.id} value={lvl.id}>
                          分层: {lvl.shortName}
                        </option>
                      ))}
                    </select>

                    <select
                      value={pickerFloor === 'all' ? 'all' : String(pickerFloor)}
                      onChange={(e) =>
                        setPickerFloor(e.target.value === 'all' ? 'all' : Number(e.target.value))
                      }
                      className="px-2.5 py-1 bg-[#031024] border border-[#1f4a7c] rounded-lg text-emerald-300 text-xs font-medium focus:outline-none focus:border-cyan-400 cursor-pointer"
                    >
                      <option value="all">全部楼层</option>
                      {pickerFloors.map((f) => (
                        <option key={f.floor} value={String(f.floor)}>
                          {f.label}
                        </option>
                      ))}
                    </select>
                  </>
                )}

                {/* 视角预设 */}
                <div className="inline-flex items-center gap-1 bg-[#031024] px-1.5 py-0.5 rounded-lg border border-[#1f4a7c]/80">
                  {cameraPresets.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        setPickerCameraPreset(preset.id);
                        setPickerPresetVersion((v) => v + 1);
                      }}
                      className={`px-2 py-1 rounded text-[11px] font-medium cursor-pointer transition-colors ${
                        pickerCameraPreset === preset.id
                          ? 'bg-cyan-500/25 text-cyan-200 border border-cyan-400/60'
                          : 'text-slate-300 hover:text-white hover:bg-white/5 border border-transparent'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      setPickerCameraPreset('overview');
                      setPickerPresetVersion((v) => v + 1);
                    }}
                    className="px-2 py-1 rounded text-[11px] text-slate-300 hover:text-cyan-200 hover:bg-white/5 cursor-pointer flex items-center gap-1"
                    title="重置默认三维视角"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>重置</span>
                  </button>
                </div>

                {/* 辅助图层开关 */}
                <button
                  type="button"
                  onClick={() => setPickerShowFenceLayer((v) => !v)}
                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium cursor-pointer flex items-center gap-1 transition-colors ${
                    pickerShowFenceLayer
                      ? 'bg-emerald-500/15 border-emerald-500/60 text-emerald-300'
                      : 'bg-[#031024] border-[#1f4a7c]/80 text-slate-400 hover:text-white'
                  }`}
                >
                  <Shield className="w-3.5 h-3.5" />
                  <span>电子围栏</span>
                </button>

                {pickerViewScope === 'yard' && (
                  <button
                    type="button"
                    onClick={() => setPickerShowLabels((v) => !v)}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium cursor-pointer flex items-center gap-1 transition-colors ${
                      pickerShowLabels
                        ? 'bg-cyan-500/15 border-cyan-500/60 text-cyan-300'
                        : 'bg-[#031024] border-[#1f4a7c]/80 text-slate-400 hover:text-white'
                    }`}
                  >
                    <Tag className="w-3.5 h-3.5" />
                    <span>场景标注</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setQualityMode(qualityMode === 'low' ? 'standard' : 'low')}
                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium cursor-pointer flex items-center gap-1 transition-colors ${
                    qualityMode === 'low'
                      ? 'bg-emerald-500/15 border-emerald-500/60 text-emerald-300'
                      : 'bg-[#031024] border-[#1f4a7c]/80 text-slate-400 hover:text-white'
                  }`}
                >
                  {qualityMode === 'low' ? <Zap className="w-3.5 h-3.5" /> : <Gauge className="w-3.5 h-3.5" />}
                  <span>{qualityMode === 'low' ? '低配流畅' : '标准画质'}</span>
                </button>
              </div>

              {/* 实时抓取坐标显示 */}
              <div className="flex items-center gap-3 font-mono text-cyan-300 bg-[#031024] px-3.5 py-1.5 rounded-lg border border-cyan-700/70">
                <span className="text-slate-400 font-sans">已拾取三维坐标:</span>
                {tempPickCoords ? (
                  <>
                    <span>X: <strong className="text-white text-sm">{tempPickCoords.x}</strong></span>
                    <span>Y: <strong className="text-white text-sm">{tempPickCoords.y}</strong></span>
                    <span>Z: <strong className="text-white text-sm">{tempPickCoords.z}</strong></span>
                  </>
                ) : (
                  <span className="text-amber-300 font-sans">请在下方三维模型上点击拾取</span>
                )}
              </div>
            </div>

            {/* 驾驶舱同源 Three.js 3D 交互拾取视窗 */}
            <div className="relative flex-1 bg-[#0b1a2e] overflow-hidden select-none">
              <Shipyard3DScene
                viewScope={pickerViewScope}
                projectId={pickerProjectId}
                selectedModelLevel={pickerModelLevel}
                selectedFloor={pickerFloor}
                isPanelsVisible={false}
                cameraPreset={pickerCameraPreset}
                presetVersion={pickerPresetVersion}
                autoRotate={false}
                simulateTide={false}
                showLabels={pickerShowLabels}
                showPersonnelLayer={false}
                showDeviceLayer={false}
                showFenceLayer={pickerShowFenceLayer}
                showShipDistributionLayer={false}
                pickMode={true}
                pickedPoint3d={tempPickCoords}
                pickedLabel={formFields.name || (activeTab === 'camera' ? '摄像头点位' : '设备安装点位')}
                onPickPosition3d={(pos) => setTempPickCoords(pos)}
                qualityMode={qualityMode}
              />

              {/* 左下角操作指引 */}
              <div className="absolute bottom-4 left-6 z-20 bg-[#041731]/92 px-4 py-2 rounded-xl border border-[#1f4a7c] text-xs text-slate-200 font-mono shadow-xl pointer-events-none flex items-center gap-2">
                <MapPin className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                <span>左键单击船厂设施或船体分层表面精准拾取 (X, Y, Z) 坐标 · 拖拽旋转/右键平移/滚轮缩放</span>
              </div>
            </div>

            {/* 底部确认栏 */}
            <div className="px-6 py-3 bg-[#04142b] border-t border-slate-800 flex justify-between items-center shrink-0 text-xs">
              <span className="text-slate-400">
                当前待返回三维定位坐标:{' '}
                {tempPickCoords ? (
                  <strong className="text-cyan-300 font-mono">
                    X={tempPickCoords.x}, Y={tempPickCoords.y}, Z={tempPickCoords.z}
                  </strong>
                ) : (
                  <strong className="text-amber-300">尚未在三维模型中选点</strong>
                )}
              </span>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setIsMapPickerOpen(false)}
                  className="px-5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs font-medium cursor-pointer transition-colors"
                >
                  取消
                </button>
                <button
                  type="button"
                  onClick={confirmMapPicker}
                  disabled={!tempPickCoords}
                  className={`px-6 py-2 font-bold rounded-lg text-xs transition-all ${
                    tempPickCoords
                      ? 'bg-cyan-600 hover:bg-cyan-500 text-white cursor-pointer shadow-lg shadow-cyan-600/30'
                      : 'bg-slate-800 text-slate-500 cursor-not-allowed border border-slate-700'
                  }`}
                >
                  确认保存并返回坐标
                </button>
              </div>
            </div>
          </div>
        </div>
        );
      })()}

      {/* 10. 查看操作切换到三维地图界面 & 弹窗显示设备详细信息 */}
      {mapViewDevice && (() => {
        const isMapViewCamera = activeTab === 'camera' || 'rtspUrl' in mapViewDevice;
        const viewScopeMode: 'yard' | 'project' =
          isMapViewCamera || mapViewDevice.associationType === 'global' || mapViewDevice.project === '全厂通用设备'
            ? 'yard'
            : 'project';
        const viewProjectId =
          mapViewDevice.projectId ||
          MOCK_PROJECTS.find((p) => p.name === mapViewDevice.project)?.id ||
          MOCK_PROJECTS[0].id;
        const viewPointCoords =
          mapViewDevice.positionX !== undefined && mapViewDevice.positionX !== null
            ? {
                x: Number(mapViewDevice.positionX),
                y: Number(mapViewDevice.positionY ?? 0),
                z: Number(mapViewDevice.positionZ ?? 0),
              }
            : null;
        const viewPresets = viewScopeMode === 'yard'
          ? ([
              { id: 'overview', label: '全景' },
              { id: 'slipway', label: '船台' },
              { id: 'pier', label: '码头' },
              { id: 'top', label: '俯视' },
            ] as { id: YardCameraPreset; label: string }[])
          : ([
              { id: 'overview', label: '轴测' },
              { id: 'side', label: '左舷' },
              { id: 'top', label: '俯视' },
              { id: 'stern', label: '艉部' },
            ] as { id: YardCameraPreset; label: string }[]);

        return (
        <div className="fixed inset-0 z-50 bg-slate-950/90 flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-slate-900 rounded-2xl shadow-2xl w-full max-w-6xl border border-sky-500/30 overflow-hidden flex flex-col h-[86vh]">
            {/* 地图驾驶舱顶部 Header */}
            <div className="px-6 py-3.5 bg-slate-950 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-blue-500/10 border border-blue-500/30 rounded-xl text-blue-400">
                  <MapPin className="w-5 h-5 text-sky-400" />
                </div>
                <div>
                  <h3 className="text-white font-bold text-sm flex items-center gap-2">
                    {mapViewDevice.name} — {isMapViewCamera ? '摄像头三维点位与流配置详情' : '驾驶舱三维空间定位视角'}
                    <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400 text-[10px] font-mono border border-emerald-500/30">
                      {isMapViewCamera ? (mapViewDevice.streamProtocol || 'RTSP') : (mapViewDevice.status || '在线工作')}
                    </span>
                  </h3>
                  <p className="text-slate-400 text-xs">
                    {isMapViewCamera ? '同步驾驶舱三维模型展示摄像头安装点位及视频流接入参数' : '同步驾驶舱三维模型实时展示设备空间坐标及关联工程场景'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setMapViewDevice(null)}
                className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* 主界面：双栏，左侧驾驶舱同源 3D 视角，右侧详细参数弹窗卡片 */}
            <div className="flex-1 flex overflow-hidden">
              {/* 左侧：驾驶舱同源 Three.js 3D 交互窗口 */}
              <div className="flex-1 relative bg-[#0b1a2e] border-r border-slate-800 overflow-hidden select-none">
                {/* 顶部悬浮场景信息与视角切换条 */}
                <div className="absolute top-3 left-3 right-3 z-20 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
                  <div className="pointer-events-auto bg-[#041731]/92 px-3 py-1.5 rounded-xl border border-sky-500/40 text-xs font-mono text-cyan-300 shadow-xl flex items-center gap-2 flex-wrap">
                    {isMapViewCamera ? (
                      <>
                        <span>📹 <strong className="text-white">监控摄像头</strong></span>
                        <span className="text-slate-600">|</span>
                        <span>IP: <strong className="text-cyan-300">{mapViewDevice.ipAddress || '-'}{mapViewDevice.port ? `:${mapViewDevice.port}` : ''}</strong></span>
                        <span className="text-slate-600">|</span>
                        <span>协议: <strong className="text-emerald-400">{mapViewDevice.streamProtocol || 'RTSP'}</strong></span>
                      </>
                    ) : (
                      <>
                        <span>🌐 模式: <strong className="text-white">{viewScopeMode === 'yard' ? '全厂3D全景' : '造船项目3D模型'}</strong></span>
                        <span className="text-slate-600">|</span>
                        {viewScopeMode === 'yard' ? (
                          <span>作业面: <strong className="text-purple-300">{mapViewDevice.workfaceName || '全厂通用作业面'}</strong></span>
                        ) : (
                          <span>分层: <strong className="text-amber-300">{mapViewDevice.modelLevelName || '甲板层'}</strong></span>
                        )}
                      </>
                    )}
                  </div>

                  <div className="pointer-events-auto flex items-center gap-1 bg-[#041731]/92 p-1 rounded-xl border border-[#1f4a7c] shadow-xl">
                    {viewPresets.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          setViewModalCameraPreset(preset.id);
                          setViewModalPresetVersion((v) => v + 1);
                        }}
                        className={`px-2 py-1 rounded-lg text-[11px] font-medium cursor-pointer transition-colors ${
                          viewModalCameraPreset === preset.id
                            ? 'bg-cyan-600 text-white'
                            : 'text-slate-300 hover:text-white hover:bg-white/10'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setViewModalShowFenceLayer((v) => !v)}
                      className={`px-2 py-1 rounded-lg text-[11px] font-medium cursor-pointer transition-colors ${
                        viewModalShowFenceLayer
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      围栏
                    </button>
                    {viewScopeMode === 'yard' && (
                      <button
                        type="button"
                        onClick={() => setViewModalShowLabels((v) => !v)}
                        className={`px-2 py-1 rounded-lg text-[11px] font-medium cursor-pointer transition-colors ${
                          viewModalShowLabels
                            ? 'bg-cyan-500/20 text-cyan-300'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        标注
                      </button>
                    )}
                  </div>
                </div>

                <Shipyard3DScene
                  viewScope={viewScopeMode}
                  projectId={viewProjectId}
                  selectedModelLevel={viewModalModelLevel}
                  selectedFloor="all"
                  isPanelsVisible={false}
                  cameraPreset={viewModalCameraPreset}
                  presetVersion={viewModalPresetVersion}
                  autoRotate={false}
                  simulateTide={false}
                  showLabels={viewModalShowLabels}
                  showPersonnelLayer={false}
                  showDeviceLayer={false}
                  showFenceLayer={viewModalShowFenceLayer}
                  showShipDistributionLayer={false}
                  pickMode={false}
                  pickedPoint3d={viewPointCoords}
                  pickedLabel={mapViewDevice.name}
                  qualityMode={qualityMode}
                />

                <div className="absolute bottom-3 left-3 z-20 bg-[#041731]/92 px-3.5 py-1.5 rounded-xl border border-[#1f4a7c] text-xs text-slate-200 font-mono shadow-xl pointer-events-none flex items-center gap-2">
                  <MapPin className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                  <span>三维空间坐标: X={mapViewDevice.positionX ?? 0}, Y={mapViewDevice.positionY ?? 0}, Z={mapViewDevice.positionZ ?? 0}</span>
                </div>
              </div>

              {/* 右侧：设备详细参数弹窗面板 */}
              <div className="w-80 bg-slate-900 p-5 border-l border-slate-800 overflow-y-auto space-y-4 text-xs text-slate-300">
                <div className="pb-3 border-b border-slate-800">
                  <h4 className="font-bold text-white text-sm mb-1">{mapViewDevice.name}</h4>
                  <p className="text-slate-400 text-[11px] font-mono">编码: {mapViewDevice.code || mapViewDevice.sn}</p>
                </div>

                <div className="space-y-2.5">
                  {isMapViewCamera ? (
                    <>
                      <div className="p-2.5 bg-slate-950 rounded-lg border border-sky-900/60 space-y-2">
                        <span className="text-sky-400 font-bold text-[11px] flex items-center gap-1.5">
                          <Globe className="w-3.5 h-3.5" />
                          <span>摄像头流配置参数</span>
                        </span>
                        <div className="flex justify-between text-slate-400">
                          <span>摄像头 IP:</span>
                          <strong className="text-white font-mono">
                            {mapViewDevice.ipAddress || '-'}{mapViewDevice.port ? `:${mapViewDevice.port}` : ''}
                          </strong>
                        </div>
                        <div className="flex justify-between text-slate-400">
                          <span>流媒体协议:</span>
                          <strong className="text-emerald-400 font-mono">{mapViewDevice.streamProtocol || 'RTSP'}</strong>
                        </div>
                        <div className="flex justify-between text-slate-400">
                          <span>用户名:</span>
                          <strong className="text-white font-mono">{mapViewDevice.username || '-'}</strong>
                        </div>
                        <div className="flex justify-between items-center text-slate-400">
                          <span>密码:</span>
                          <div className="flex items-center gap-1.5">
                            <strong className="text-white font-mono">
                              {mapViewDevice.password
                                ? (showDetailCameraPassword ? mapViewDevice.password : '••••••••')
                                : '-'}
                            </strong>
                            {mapViewDevice.password && (
                              <button
                                type="button"
                                onClick={() => setShowDetailCameraPassword(prev => !prev)}
                                className="text-slate-400 hover:text-cyan-300 cursor-pointer"
                                title={showDetailCameraPassword ? '隐藏密码' : '显示密码'}
                              >
                                {showDetailCameraPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                              </button>
                            )}
                          </div>
                        </div>
                        <div className="pt-1 border-t border-slate-800/80 space-y-1">
                          <span className="text-slate-500 text-[10px] block">拉流串:</span>
                          <div className="p-1.5 rounded bg-slate-900 border border-slate-800 font-mono text-[11px] text-cyan-300 break-all select-all">
                            {mapViewDevice.rtspUrl || '-'}
                          </div>
                        </div>
                        {mapViewDevice.apiUrl && (
                          <div className="space-y-1">
                            <span className="text-slate-500 text-[10px] block">API 接口 URL:</span>
                            <div className="p-1.5 rounded bg-slate-900 border border-slate-800 font-mono text-[11px] text-sky-300 break-all select-all">
                              {mapViewDevice.apiUrl}
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="p-2.5 bg-slate-950 rounded-lg border border-cyan-900/60 space-y-1 font-mono text-cyan-300">
                        <span className="text-slate-500 text-[10px] block font-sans">三维空间坐标 (X / Y / Z)</span>
                        <span className="font-bold text-xs">
                          X: {mapViewDevice.positionX ?? 350.2}, Y: {mapViewDevice.positionY ?? 10.1}, Z: {mapViewDevice.positionZ ?? -150.4}
                        </span>
                      </div>

                      <div className="p-2.5 bg-slate-950 rounded-lg border border-slate-800 flex justify-between items-center text-slate-400">
                        <span>创建时间:</span>
                        <strong className="text-slate-200 font-mono">{mapViewDevice.createdAt || '-'}</strong>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="p-2.5 bg-slate-950 rounded-lg border border-slate-800 space-y-1 font-mono">
                        <span className="text-slate-500 text-[10px] block">项目关联模式</span>
                        <span className="text-sky-400 font-bold block">{mapViewDevice.project || '全厂通用设备'}</span>
                      </div>

                      {mapViewDevice.associationType === 'global' ? (
                        <div className="p-2.5 bg-slate-950 rounded-lg border border-purple-900/60 space-y-1">
                          <span className="text-slate-500 text-[10px] block">关联全厂作业面</span>
                          <span className="text-purple-300 font-bold block">{mapViewDevice.workfaceName || '全厂通用作业面'}</span>
                        </div>
                      ) : (
                        <>
                          <div className="p-2.5 bg-slate-950 rounded-lg border border-slate-800 space-y-1 font-mono">
                            <span className="text-slate-500 text-[10px] block">3D BIM 模型分层</span>
                            <span className="text-amber-300 font-bold block">{mapViewDevice.modelLevelName || '甲板层'}</span>
                          </div>
                          <div className="p-2.5 bg-slate-950 rounded-lg border border-rose-900/60 space-y-1">
                            <span className="text-slate-500 text-[10px] block">关联有限空间 (受限舱室)</span>
                            <span className="text-rose-300 font-bold block">{mapViewDevice.confinedSpaceName || '标准工程舱室'}</span>
                          </div>
                        </>
                      )}

                      <div className="p-2.5 bg-slate-950 rounded-lg border border-cyan-900/60 space-y-1 font-mono text-cyan-300">
                        <span className="text-slate-500 text-[10px] block">三维空间坐标 (X / Y / Z)</span>
                        <span className="font-bold text-xs">
                          X: {mapViewDevice.positionX ?? 350.2}, Y: {mapViewDevice.positionY ?? 10.1}, Z: {mapViewDevice.positionZ ?? -150.4}
                        </span>
                      </div>

                      <div className="p-2.5 bg-slate-950 rounded-lg border border-slate-800 space-y-1.5">
                        <span className="text-slate-500 text-[10px] block">设备属性要素明细</span>
                        <div className="flex justify-between text-slate-400">
                          <span>安装场所:</span>
                          <strong className="text-white">{mapViewDevice.installationSite || '室外'}</strong>
                        </div>
                        <div className="flex justify-between text-slate-400">
                          <span>回收状态:</span>
                          <strong className="text-emerald-400">{mapViewDevice.recycleStatus || '设备安装'}</strong>
                        </div>
                        <div className="flex justify-between text-slate-400">
                          <span>信号丢失:</span>
                          <strong className="text-white">{mapViewDevice.signalLossTime ?? 5} 分钟</strong>
                        </div>
                        <div className="flex justify-between text-slate-400">
                          <span>联动电子围栏:</span>
                          <strong className="text-cyan-300 font-mono">{mapViewDevice.electricFence || (mapViewDevice.associationType === 'global' ? 'EF-SEC-01' : 'EF-LNG-CS01')}</strong>
                        </div>
                      </div>
                    </>
                  )}
                </div>

                <div className="pt-3 border-t border-slate-800 flex justify-end">
                  <button
                    onClick={() => setMapViewDevice(null)}
                    className="w-full py-2 bg-sky-600 hover:bg-sky-500 text-white font-bold rounded-lg transition-colors cursor-pointer text-xs"
                  >
                    返回设备管理表单
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
        );
      })()}

    </div>
  );
}
