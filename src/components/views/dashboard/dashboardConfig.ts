/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * 智慧船厂领导驾驶舱空间孪生配置、船舶分层定义、围栏/设备/人员点位与指标数据集
 */

export type DeviceCategoryType = 'all' | 'main_station' | 'gas_detector' | 'alarm' | 'camera';

export type ShipModelLevel = 'all' | 'deck' | 'middle' | 'bottom' | 'engine' | 'bridge';

export interface ShipModelLevelOption {
  id: ShipModelLevel;
  name: string;
  shortName: string;
  elevation: string;
  description: string;
  color: string;
}

export const SHIP_MODEL_LEVELS: ShipModelLevelOption[] = [
  {
    id: 'all',
    name: '全船立体透视',
    shortName: '全船透视',
    elevation: '全舱段',
    description: '完整呈现船体结构与全域感知',
    color: '#00d2ff',
  },
  {
    id: 'bridge',
    name: '驾驶台 / 上层建筑',
    shortName: '驾驶台',
    elevation: '+26.5m',
    description: '驾控台、通信导航与生活舱室',
    color: '#a855f7',
  },
  {
    id: 'deck',
    name: '主甲板层',
    shortName: '甲板层',
    elevation: '+18.2m',
    description: '露天主甲板、管架与吊装区',
    color: '#06b6d4',
  },
  {
    id: 'middle',
    name: '中舱 / 液货舱层',
    shortName: '中舱层',
    elevation: '+9.6m',
    description: '核心货舱、绝热围护与中层平台',
    color: '#10b981',
  },
  {
    id: 'engine',
    name: '机舱动力区',
    shortName: '机舱区',
    elevation: '+4.8m',
    description: '主机、辅机、配电与高压管系',
    color: '#f59e0b',
  },
  {
    id: 'bottom',
    name: '底舱 / 双层底',
    shortName: '底舱层',
    elevation: '+1.2m',
    description: '压载水舱、管弄与受限密闭空间',
    color: '#ef4444',
  },
];

export interface SpatialElectronicFence {
  id: string;
  code: string;
  name: string;
  scopeType: 'yard' | 'project';
  projectId?: string;
  projectName?: string;
  type: 'dock' | 'crane' | 'assembly' | 'hull' | 'confined' | 'hotwork' | 'height';
  strokeColor: string;
  dangerLevel?: 'high' | 'medium' | 'low';
  todayViolations?: number;
  devices?: Array<{ id: string; name: string; type: string }>;
}

export interface SpatialDevice {
  id: string;
  code: string;
  name: string;
  category: Exclude<DeviceCategoryType, 'all'>;
  categoryLabel: string;
  location: string;
  top: string;
  left: string;
  worldPos3d?: [number, number, number];
  coverageRadius: number;
  coverageColor: string;
  power?: string;
  battery: string;
  valueText?: string;
  status?: 'online' | 'offline' | 'alarm';
  imageUrl?: string;
}

export interface YardWorkerPoint {
  id: string;
  personId?: string;
  name: string;
  role: string;
  area: string;
  status: '在线' | '告警' | '离线' | string;
  top: string;
  left: string;
  worldPos3d?: [number, number, number];
  avatarBg?: string;
}

export interface SpatialWorkerDetail {
  id: string;
  name: string;
  role: string;
  status: string;
  location: string;
  projectName?: string;
  time?: string;
  baseStation?: string;
  battery?: string;
  signalPower?: string;
  phone?: string;
  company?: string;
  wearables?: string[];
  top: string;
  left: string;
  workerRef?: YardWorkerPoint | any;
}

export interface ActiveAlarmData {
  id: string;
  time: string;
  name: string;
  workerId?: string;
  role?: string;
  category?: 'person' | 'environment';
  categoryLabel?: string;
  reason: string;
  location: string;
  projectName?: string;
  dangerLevel?: 'high' | 'medium' | 'low';
  gasReading?: string;
  deviceLinked?: string;
  status?: 'pending' | 'resolved';
}

export type DashboardAlertItem = ActiveAlarmData;

export interface ProjectDashboardConfig {
  id: string;
  name: string;
  shipCode: string;
  shipType: string;
  dockingArea: string;
  phase: string;
  progress: number;
  manager?: string;
  totalPersonnel: number;
  onDutyPersonnel: number;
  offDutyPersonnel: number;
  alarmPersonnel: number;
  unknownPersonnel?: number;
  distributionData: Array<{ name: string; value: number; max: number }>;
  typeData: Array<{ name: string; value: number; count?: number; color: string }>;
  alerts: DashboardAlertItem[];
  deviceSummary: { total: number; online: number; offline: number; fault: number };
  deviceList: Array<{ id: string; name: string; type: string; status: string; location: string }>;
  markers: Array<{
    id: string;
    personId?: string;
    role: string;
    name: string;
    type: 'online' | 'offline' | 'alarm';
    top: string;
    left: string;
  }>;
}

export interface DockZoneConfig {
  dockId: string;
  zoneNumber: number;
  dockName: string;
  currentCount: number;
  maxCapacity: number;
  borderColor: string;
  glowColor: string;
}

export interface InConstructionShipParking {
  projectId: string;
  zoneNumber: number;
  name: string;
  phase: string;
  progress: number;
  workers: number;
  badgeColor: string;
  isTugboat?: boolean;
}

export const DOCK_ZONES_CONFIG: DockZoneConfig[] = [
  {
    dockId: 'DOCK-01',
    zoneNumber: 1,
    dockName: '1号大型干船坞',
    currentCount: 2,
    maxCapacity: 2,
    borderColor: '#00d2ff',
    glowColor: 'rgba(0,210,255,0.35)',
  },
  {
    dockId: 'DOCK-02',
    zoneNumber: 2,
    dockName: '2号船台建造区',
    currentCount: 1,
    maxCapacity: 2,
    borderColor: '#10b981',
    glowColor: 'rgba(16,185,129,0.35)',
  },
  {
    dockId: 'DOCK-03',
    zoneNumber: 3,
    dockName: '3号深水舾装码头',
    currentCount: 2,
    maxCapacity: 3,
    borderColor: '#f59e0b',
    glowColor: 'rgba(245,158,11,0.35)',
  },
  {
    dockId: 'DOCK-04',
    zoneNumber: 4,
    dockName: '4号港池系泊区',
    currentCount: 1,
    maxCapacity: 2,
    borderColor: '#a855f7',
    glowColor: 'rgba(168,85,247,0.35)',
  },
  {
    dockId: 'DOCK-05',
    zoneNumber: 5,
    dockName: '5号海工调试泊位',
    currentCount: 1,
    maxCapacity: 2,
    borderColor: '#06b6d4',
    glowColor: 'rgba(6,182,212,0.35)',
  },
  {
    dockId: 'DOCK-06',
    zoneNumber: 6,
    dockName: '6号交船待航锚地',
    currentCount: 0,
    maxCapacity: 2,
    borderColor: '#64748b',
    glowColor: 'rgba(100,116,139,0.28)',
  },
];

export const IN_CONSTRUCTION_SHIP_PARKINGS: InConstructionShipParking[] = [
  {
    projectId: 'PRJ-2026-LNG01',
    zoneNumber: 1,
    name: '17.4万m³ 大型LNG船 1号舰',
    phase: '合拢焊接',
    progress: 45,
    workers: 286,
    badgeColor: '#00d2ff',
  },
  {
    projectId: 'PRJ-2026-BULK04',
    zoneNumber: 1,
    name: '82,000 DWT 卡姆萨尔型散货船',
    phase: '船台搭载',
    progress: 32,
    workers: 142,
    badgeColor: '#38bdf8',
  },
  {
    projectId: 'PRJ-2026-BOX12',
    zoneNumber: 2,
    name: '24,000 TEU 超大型集装箱船',
    phase: '系泊试验',
    progress: 68,
    workers: 215,
    badgeColor: '#10b981',
  },
  {
    projectId: 'PRJ-2026-TANK02',
    zoneNumber: 3,
    name: '30万吨 VLCC 超大型原油船',
    phase: '水下舾装',
    progress: 85,
    workers: 198,
    badgeColor: '#f59e0b',
  },
  {
    projectId: 'PRJ-2026-PCTC05',
    zoneNumber: 3,
    name: '7,600车位 LNG双燃料汽车运输船',
    phase: '舾装调试',
    progress: 74,
    workers: 164,
    badgeColor: '#fbbf24',
  },
  {
    projectId: 'PRJ-2026-PSV01',
    zoneNumber: 4,
    name: '75M 动力定位平台供应船 (DP-2)',
    phase: '试航准备',
    progress: 96,
    workers: 84,
    badgeColor: '#a855f7',
  },
  {
    projectId: 'TUG-AUX-01',
    zoneNumber: 5,
    name: '港作拖轮 东南拖1号',
    phase: '靠泊保障',
    progress: 100,
    workers: 12,
    badgeColor: '#06b6d4',
    isTugboat: true,
  },
];

export const yardDistributionData = [
  { name: '船体装焊一部', value: 312, max: 350 },
  { name: '分段总组车间', value: 248, max: 350 },
  { name: '舾装管系作业部', value: 214, max: 350 },
  { name: '涂装防腐作业部', value: 168, max: 350 },
  { name: '电气调试工程部', value: 146, max: 350 },
  { name: '起重吊装保障部', value: 104, max: 350 },
  { name: '安环与质检部', value: 92, max: 350 },
];

export const yardTypeData = [
  { name: '自有技术工人', value: 48, count: 616, color: '#00d2ff' },
  { name: '外协专业施工', value: 39, count: 501, color: '#00e676' },
  { name: '安全与管理人员', value: 9, count: 116, color: '#ffb300' },
  { name: '船东及船检驻场', value: 4, count: 51, color: '#a855f7' },
];

export const yardAlarmTrendData = [
  { day: '09-01', 告警总数: 14 },
  { day: '09-02', 告警总数: 19 },
  { day: '09-03', 告警总数: 11 },
  { day: '09-04', 告警总数: 16 },
  { day: '09-05', 告警总数: 9 },
  { day: '09-06', 告警总数: 13 },
  { day: '今日', 告警总数: 8 },
];

export const projectAlarmTrendMap: Record<string, Array<{ day: string; 告警总数: number }>> = {
  'PRJ-2026-LNG01': [
    { day: '09-01', 告警总数: 4 },
    { day: '09-02', 告警总数: 6 },
    { day: '09-03', 告警总数: 3 },
    { day: '09-04', 告警总数: 5 },
    { day: '09-05', 告警总数: 2 },
    { day: '09-06', 告警总数: 4 },
    { day: '今日', 告警总数: 3 },
  ],
  'PRJ-2026-BOX12': [
    { day: '09-01', 告警总数: 3 },
    { day: '09-02', 告警总数: 4 },
    { day: '09-03', 告警总数: 2 },
    { day: '09-04', 告警总数: 3 },
    { day: '09-05', 告警总数: 2 },
    { day: '09-06', 告警总数: 3 },
    { day: '今日', 告警总数: 2 },
  ],
  'PRJ-2026-TANK02': [
    { day: '09-01', 告警总数: 5 },
    { day: '09-02', 告警总数: 4 },
    { day: '09-03', 告警总数: 3 },
    { day: '09-04', 告警总数: 4 },
    { day: '09-05', 告警总数: 3 },
    { day: '09-06', 告警总数: 2 },
    { day: '今日', 告警总数: 2 },
  ],
  'PRJ-2026-BULK04': [
    { day: '09-01', 告警总数: 2 },
    { day: '09-02', 告警总数: 3 },
    { day: '09-03', 告警总数: 1 },
    { day: '09-04', 告警总数: 2 },
    { day: '09-05', 告警总数: 1 },
    { day: '09-06', 告警总数: 2 },
    { day: '今日', 告警总数: 1 },
  ],
};

export const yardAlerts: DashboardAlertItem[] = [
  {
    id: 'DASH-ALM-001',
    time: '14:28',
    name: 'GD-LNG-001',
    role: '四合一气体监测',
    category: 'environment',
    categoryLabel: '气体告警',
    reason: '1#液货舱氧含量偏低 (18.4%)',
    location: '1号干船坞 LNG船',
    projectName: '17.4万m³ 薄膜型大型LNG船 1号舰',
    dangerLevel: 'high',
    gasReading: 'O2 18.4% VOL | CH4 0.1% LEL',
    deviceLinked: 'GD-LNG-001 气体探测器 & 声光报警器',
    status: 'pending',
  },
  {
    id: 'DASH-ALM-002',
    time: '14:15',
    name: '赵铁柱',
    workerId: 'EMP-108',
    role: '电焊工',
    category: 'person',
    categoryLabel: '人员禁入',
    reason: '未经授权越界进入龙门吊吊装区',
    location: '1号龙门吊警戒区',
    projectName: '东南造船厂区全域',
    dangerLevel: 'high',
    gasReading: '电子围栏触发越界抓拍',
    deviceLinked: 'FENCE-YARD-01 & CAM-1001',
    status: 'pending',
  },
  {
    id: 'DASH-ALM-003',
    time: '13:42',
    name: '李大伟',
    workerId: 'EMP-205',
    role: '涂装工',
    category: 'person',
    categoryLabel: '安全帽配戴',
    reason: 'AI视觉识别未规范佩戴安全帽',
    location: '3号码头舾装区',
    projectName: '30万吨 VLCC 超大型原油船',
    dangerLevel: 'medium',
    gasReading: 'AI抓拍置信度 96.4%',
    deviceLinked: 'CAM-1002 舾装AI枪机',
    status: 'pending',
  },
  {
    id: 'DASH-ALM-004',
    time: '11:20',
    name: '王强',
    workerId: 'EMP-112',
    role: '装配工',
    category: 'person',
    categoryLabel: '异常停留',
    reason: '底舱受限空间作业超时预警',
    location: 'VLCC 双层底舱',
    projectName: '30万吨 VLCC 超大型原油船',
    dangerLevel: 'medium',
    gasReading: '单次进舱 92 分钟',
    deviceLinked: 'BS-VLCC-02 & 智能定位终端',
    status: 'resolved',
  },
  {
    id: 'DASH-ALM-005',
    time: '09:50',
    name: 'SMK-PAINT-03',
    role: '防爆烟感',
    category: 'environment',
    categoryLabel: '烟感告警',
    reason: '涂装车间回风口粉尘浓度瞬间波动',
    location: '涂装密闭车间',
    projectName: '东南造船厂区全域',
    dangerLevel: 'low',
    gasReading: '已核实为喷砂扬尘，已复位',
    deviceLinked: 'SMK-PAINT-03 防爆烟感',
    status: 'resolved',
  },
];

export const yardDeviceTypes = [
  { name: '定位主基站', value: 186, color: '#00d2ff' },
  { name: '气体探测器', value: 124, color: '#00e676' },
  { name: '声光报警器', value: 108, color: '#ff9800' },
  { name: 'AI监控球机', value: 94, color: '#a855f7' },
];

export const yardDeviceList = [
  { id: 'BS-01', name: '1号干船坞东侧主基站', type: '定位主基站', status: '在线', location: '1号干船坞' },
  { id: 'GD-01', name: 'LNG 1#液货舱气体监测仪', type: '气体探测器', status: '在线', location: 'LNG船中舱' },
  { id: 'AL-01', name: '1号龙门吊防碰声光器', type: '声光报警器', status: '在线', location: '1号龙门吊' },
  { id: 'CAM-01', name: '3号码头登船梯AI球机', type: 'AI监控球机', status: '在线', location: '3号码头' },
];

export const YARD_ELECTRONIC_FENCES: SpatialElectronicFence[] = [
  {
    id: 'FENCE-YARD-01',
    code: 'EF-CRANE-01',
    name: '1号龙门吊立体警戒区',
    scopeType: 'yard',
    type: 'crane',
    strokeColor: '#d946ef',
    dangerLevel: 'high',
    todayViolations: 3,
    devices: [
      { id: 'BS-YARD-01', name: 'BS-YARD-01 主基站', type: '定位基站' },
      { id: 'AL-CRANE-01', name: 'AL-CRANE-01 防爆声光', type: '声光报警器' },
      { id: 'CAM-1001', name: 'CAM-1001 全景球机', type: 'AI摄像头' },
    ],
  },
  {
    id: 'FENCE-YARD-02',
    code: 'EF-STEEL-02',
    name: '钢材切割下料警戒围栏',
    scopeType: 'yard',
    type: 'assembly',
    strokeColor: '#f59e0b',
    dangerLevel: 'medium',
    todayViolations: 2,
    devices: [
      { id: 'BS-YARD-04', name: 'BS-YARD-04 车间基站', type: '定位基站' },
      { id: 'CAM-1003', name: 'CAM-1003 安全帽识别', type: 'AI摄像头' },
    ],
  },
  {
    id: 'FENCE-YARD-03',
    code: 'EF-PIER-03',
    name: '3号码头舾装防落水围栏',
    scopeType: 'yard',
    type: 'dock',
    strokeColor: '#06b6d4',
    dangerLevel: 'medium',
    todayViolations: 4,
    devices: [
      { id: 'BS-YARD-03', name: 'BS-YARD-03 码头基站', type: '定位基站' },
      { id: 'CAM-1002', name: 'CAM-1002 登船梯AI枪机', type: 'AI摄像头' },
    ],
  },
  {
    id: 'FENCE-YARD-04',
    code: 'EF-DOCK-04',
    name: '1号干船坞分段合拢警戒区',
    scopeType: 'yard',
    type: 'hull',
    strokeColor: '#10b981',
    dangerLevel: 'high',
    todayViolations: 3,
    devices: [
      { id: 'BS-YARD-01', name: 'BS-YARD-01 船坞主基站', type: '定位基站' },
      { id: 'GD-DOCK-005', name: 'GD-DOCK-005 气体探头', type: '气体探测器' },
    ],
  },
];

export const PROJECT_ELECTRONIC_FENCES: Record<string, SpatialElectronicFence[]> = {
  'PRJ-2026-LNG01': [
    {
      id: 'PRJ-2026-LNG01-FENCE-1',
      code: 'EF-LNG-CS01',
      name: '1#液货舱受限空间警戒围栏',
      scopeType: 'project',
      projectId: 'PRJ-2026-LNG01',
      projectName: '17.4万m³ 薄膜型大型LNG船 1号舰',
      type: 'confined',
      strokeColor: '#ef4444',
      dangerLevel: 'high',
      todayViolations: 2,
      devices: [
        { id: 'GD-LNG-001', name: 'GD-LNG-001 四合一探头', type: '气体探测器' },
        { id: 'BS-LNG-01', name: 'BS-LNG-01 舱内基站', type: '定位基站' },
      ],
    },
    {
      id: 'PRJ-2026-LNG01-FENCE-2',
      code: 'EF-LNG-DECK02',
      name: '主甲板管架高空防坠围栏',
      scopeType: 'project',
      projectId: 'PRJ-2026-LNG01',
      projectName: '17.4万m³ 薄膜型大型LNG船 1号舰',
      type: 'height',
      strokeColor: '#f59e0b',
      dangerLevel: 'medium',
      todayViolations: 1,
      devices: [
        { id: 'AL-LNG-01', name: 'AL-LNG-01 声光器', type: '声光报警器' },
      ],
    },
  ],
  'PRJ-2026-BOX12': [
    {
      id: 'PRJ-2026-BOX12-FENCE-1',
      code: 'EF-BOX-01',
      name: '艏楼系泊作业警戒区',
      scopeType: 'project',
      projectId: 'PRJ-2026-BOX12',
      projectName: '24,000 TEU 超大型集装箱船',
      type: 'dock',
      strokeColor: '#06b6d4',
      dangerLevel: 'medium',
      todayViolations: 1,
      devices: [{ id: 'BS-BOX-01', name: 'BS-BOX-01 甲板基站', type: '定位基站' }],
    },
  ],
  'PRJ-2026-TANK02': [
    {
      id: 'PRJ-2026-TANK02-FENCE-1',
      code: 'EF-VLCC-01',
      name: '货油舱密闭动火警戒区',
      scopeType: 'project',
      projectId: 'PRJ-2026-TANK02',
      projectName: '30万吨 VLCC 超大型原油船',
      type: 'hotwork',
      strokeColor: '#ef4444',
      dangerLevel: 'high',
      todayViolations: 2,
      devices: [{ id: 'GD-VLCC-003', name: 'GD-VLCC-003 气体探头', type: '气体探测器' }],
    },
  ],
};

export const YARD_SPATIAL_WORKERS: YardWorkerPoint[] = [
  {
    id: 'EMP-001',
    personId: 'EMP-001',
    name: '林峰',
    role: '专职安全员',
    area: '1号干船坞东侧',
    status: '在线',
    top: '44%',
    left: '62%',
    worldPos3d: [62, 1.5, -18],
    avatarBg: 'bg-cyan-600',
  },
  {
    id: 'EMP-002',
    personId: 'EMP-002',
    name: '陈建华',
    role: '电焊班长',
    area: '1号干船坞东侧',
    status: '在线',
    top: '44%',
    left: '62%',
    worldPos3d: [62, 1.5, -18],
    avatarBg: 'bg-blue-600',
  },
  {
    id: 'EMP-108',
    personId: 'EMP-108',
    name: '赵铁柱',
    role: '电焊工',
    area: '1号龙门吊警戒区',
    status: '告警',
    top: '36%',
    left: '38%',
    worldPos3d: [-38, 1.5, -36],
    avatarBg: 'bg-rose-600',
  },
  {
    id: 'EMP-205',
    personId: 'EMP-205',
    name: '李大伟',
    role: '涂装工',
    area: '3号码头舾装泊位',
    status: '在线',
    top: '28%',
    left: '52%',
    worldPos3d: [12, 1.2, -66],
    avatarBg: 'bg-emerald-600',
  },
  {
    id: 'EMP-310',
    personId: 'EMP-310',
    name: '周卫国',
    role: '起重司索工',
    area: '钢材切割下料车间',
    status: '在线',
    top: '62%',
    left: '32%',
    worldPos3d: [-55, 1.5, 28],
    avatarBg: 'bg-indigo-600',
  },
  {
    id: 'EMP-311',
    personId: 'EMP-311',
    name: '吴明轩',
    role: '装配工',
    area: '钢材切割下料车间',
    status: '在线',
    top: '62%',
    left: '32%',
    worldPos3d: [-55, 1.5, 28],
    avatarBg: 'bg-sky-600',
  },
];

export const YARD_SPATIAL_DEVICES: SpatialDevice[] = [
  {
    id: 'DEV-YARD-BS01',
    code: 'BS-YARD-01',
    name: '1号干船坞定位主基站',
    category: 'main_station',
    categoryLabel: '定位主基站',
    location: '1号干船坞东侧灯塔',
    top: '42%',
    left: '68%',
    worldPos3d: [74, 2, -24],
    coverageRadius: 42,
    coverageColor: '#00d2ff',
    power: '24V DC · R: 42m 覆盖',
    battery: '市电+UPS 100%',
    valueText: '已接入标签 64 枚 · 信号 -58 dBm',
    status: 'online',
  },
  {
    id: 'DEV-YARD-BS02',
    code: 'BS-YARD-02',
    name: '钢材车间北门主基站',
    category: 'main_station',
    categoryLabel: '定位主基站',
    location: '钢材切割下料车间',
    top: '58%',
    left: '28%',
    worldPos3d: [-58, 2, 26],
    coverageRadius: 36,
    coverageColor: '#00d2ff',
    power: 'PoE供电 · R: 36m 覆盖',
    battery: '市电 100%',
    valueText: '已接入标签 48 枚 · 信号 -61 dBm',
    status: 'online',
  },
  {
    id: 'DEV-YARD-GD01',
    code: 'GD-LNG-001',
    name: '1号船坞四合一气体探头',
    category: 'gas_detector',
    categoryLabel: '气体探测器',
    location: '1号干船坞坞底合拢区',
    top: '48%',
    left: '60%',
    worldPos3d: [56, 1.5, -10],
    coverageRadius: 18,
    coverageColor: '#00e676',
    power: '防爆本安型',
    battery: '92% (续航 42h)',
    valueText: 'O2 20.6% · CH4 0%LEL · H2S 0ppm · CO 0ppm',
    status: 'online',
  },
  {
    id: 'DEV-YARD-AL01',
    code: 'AL-CRANE-01',
    name: '龙门吊防碰声光报警器',
    category: 'alarm',
    categoryLabel: '声光报警器',
    location: '1号龙门吊警戒区',
    top: '35%',
    left: '40%',
    worldPos3d: [-38, 2, -34],
    coverageRadius: 24,
    coverageColor: '#ff9800',
    power: '115dB 防爆声光',
    battery: '市电 100%',
    valueText: '联动状态：待命监控中',
    status: 'online',
  },
  {
    id: 'DEV-YARD-CAM01',
    code: 'CAM-1002',
    name: '3号码头登船梯AI球机',
    category: 'camera',
    categoryLabel: 'AI识别摄像头',
    location: '3号码头舾装泊位',
    top: '26%',
    left: '50%',
    worldPos3d: [14, 3, -64],
    coverageRadius: 28,
    coverageColor: '#a855f7',
    power: '4K 智能分析球机',
    battery: 'PoE 稳定供电',
    valueText: '安全帽/禁烟/越界识别运行中 · 25fps',
    status: 'online',
  },
];

export const PROJECT_SPATIAL_DEVICES: Record<string, SpatialDevice[]> = {
  'PRJ-2026-LNG01': [
    {
      id: 'DEV-LNG-BS01',
      code: 'BS-LNG-01',
      name: '1#液货舱定位主基站',
      category: 'main_station',
      categoryLabel: '定位主基站',
      location: '1#液货舱左舷中层平台',
      top: '46%',
      left: '38%',
      coverageRadius: 26,
      coverageColor: '#00d2ff',
      power: '防爆UWB+BLE',
      battery: 'UPS 98%',
      valueText: '舱内在线人员 22 人',
      status: 'online',
    },
    {
      id: 'DEV-LNG-GD01',
      code: 'GD-LNG-001',
      name: '1#液货舱四合一气体监测仪',
      category: 'gas_detector',
      categoryLabel: '气体探测器',
      location: '1#液货舱绝热合拢面底部',
      top: '52%',
      left: '50%',
      coverageRadius: 16,
      coverageColor: '#00e676',
      power: 'Ex ia IIC T4',
      battery: '94%',
      valueText: 'O2 18.4% (偏低) · CH4 0.1%LEL',
      status: 'alarm',
    },
    {
      id: 'DEV-LNG-AL01',
      code: 'AL-LNG-01',
      name: '液货舱人孔应急声光器',
      category: 'alarm',
      categoryLabel: '声光报警器',
      location: '主甲板1#液货舱进出卡口',
      top: '44%',
      left: '62%',
      coverageRadius: 20,
      coverageColor: '#ff9800',
      power: '115dB 防爆声光',
      battery: '市电 100%',
      valueText: '联动气测预警已就绪',
      status: 'online',
    },
    {
      id: 'DEV-LNG-CAM01',
      code: 'CAM-LNG-01',
      name: '主甲板管架布控球机',
      category: 'camera',
      categoryLabel: 'AI识别摄像头',
      location: '主甲板中段右舷',
      top: '38%',
      left: '70%',
      coverageRadius: 24,
      coverageColor: '#a855f7',
      power: 'RTSP 4K 红外',
      battery: 'PoE 供电',
      valueText: '实时监控画面正常',
      status: 'online',
    },
  ],
  'PRJ-2026-BOX12': [
    {
      id: 'DEV-BOX-BS01',
      code: 'BS-BOX-01',
      name: '机舱集控室主基站',
      category: 'main_station',
      categoryLabel: '定位主基站',
      location: '集装箱船机舱中层',
      top: '50%',
      left: '44%',
      coverageRadius: 28,
      coverageColor: '#00d2ff',
      battery: '100%',
      valueText: '在线标签 36 枚',
      status: 'online',
    },
    {
      id: 'DEV-BOX-GD01',
      code: 'GD-BOX-01',
      name: '燃油舱可燃气探测器',
      category: 'gas_detector',
      categoryLabel: '气体探测器',
      location: '双层底燃油舱口',
      top: '54%',
      left: '58%',
      coverageRadius: 15,
      coverageColor: '#00e676',
      battery: '91%',
      valueText: 'O2 20.8% · LEL 0%',
      status: 'online',
    },
  ],
  'PRJ-2026-TANK02': [
    {
      id: 'DEV-VLCC-BS01',
      code: 'BS-VLCC-02',
      name: 'VLCC 货油舱主基站',
      category: 'main_station',
      categoryLabel: '定位主基站',
      location: '2#中央货油舱甲板口',
      top: '48%',
      left: '46%',
      coverageRadius: 30,
      coverageColor: '#00d2ff',
      battery: '96%',
      valueText: '在线标签 28 枚',
      status: 'online',
    },
    {
      id: 'DEV-VLCC-GD01',
      code: 'GD-VLCC-003',
      name: 'VLCC 货油舱防爆气体仪',
      category: 'gas_detector',
      categoryLabel: '气体探测器',
      location: '2#货油舱底部',
      top: '53%',
      left: '56%',
      coverageRadius: 18,
      coverageColor: '#00e676',
      battery: '89%',
      valueText: 'O2 20.7% · H2S 0ppm',
      status: 'online',
    },
  ],
};

export const projectListConfig: ProjectDashboardConfig[] = [
  {
    id: 'PRJ-2026-LNG01',
    name: '17.4万m³ 薄膜型大型LNG船 1号舰',
    shipCode: 'HULL-LNG-174',
    shipType: 'LNG运输船',
    dockingArea: '1号干船坞',
    phase: '合拢焊接',
    progress: 45,
    manager: '王建国',
    totalPersonnel: 286,
    onDutyPersonnel: 278,
    offDutyPersonnel: 8,
    alarmPersonnel: 2,
    unknownPersonnel: 0,
    distributionData: [
      { name: '液货舱绝热班组', value: 96, max: 120 },
      { name: '船体装焊一班', value: 74, max: 120 },
      { name: '低温管系舾装班', value: 58, max: 120 },
      { name: '电气仪控班', value: 36, max: 120 },
      { name: '专职安全监护队', value: 22, max: 120 },
    ],
    typeData: [
      { name: '自有技术工人', value: 52, count: 149, color: '#00d2ff' },
      { name: '外协绝热专家', value: 36, count: 103, color: '#00e676' },
      { name: '安全管理人员', value: 8, count: 23, color: '#ffb300' },
      { name: '船东及船检', value: 4, count: 11, color: '#a855f7' },
    ],
    alerts: [
      {
        id: 'LNG-ALM-01',
        time: '14:28',
        name: 'GD-LNG-001',
        role: '四合一气体监测',
        category: 'environment',
        categoryLabel: '气体告警',
        reason: '1#液货舱氧含量低于19.5%标准线',
        location: '1#液货舱底层',
        projectName: '17.4万m³ 薄膜型大型LNG船 1号舰',
        dangerLevel: 'high',
        gasReading: 'O2 18.4% | CH4 0.1%LEL',
        deviceLinked: 'GD-LNG-001 & AL-LNG-01',
        status: 'pending',
      },
      {
        id: 'LNG-ALM-02',
        time: '13:55',
        name: '周志强',
        workerId: 'EMP-120',
        role: '绝热焊工',
        category: 'person',
        categoryLabel: '人员禁入',
        reason: '未持动火票接近2#液货舱隔离空舱',
        location: '2#液货舱人孔口',
        projectName: '17.4万m³ 薄膜型大型LNG船 1号舰',
        dangerLevel: 'medium',
        deviceLinked: 'BS-LNG-01 定位主基站',
        status: 'resolved',
      },
    ],
    deviceSummary: { total: 64, online: 62, offline: 2, fault: 0 },
    deviceList: [
      { id: 'BS-LNG-01', name: '1#液货舱主基站', type: '定位主基站', status: '在线', location: '1#液货舱' },
      { id: 'GD-LNG-001', name: '1#液货舱气体探头', type: '气体探测器', status: '告警', location: '1#液货舱底' },
      { id: 'AL-LNG-01', name: '液货舱口声光器', type: '声光报警器', status: '在线', location: '主甲板' },
    ],
    markers: [
      { id: 'EMP-120', personId: 'EMP-120', role: '绝热焊工', name: '周志强', type: 'alarm', top: '48%', left: '42%' },
      { id: 'EMP-001', personId: 'EMP-001', role: '专职安全员', name: '林峰', type: 'online', top: '44%', left: '54%' },
      { id: 'EMP-002', personId: 'EMP-002', role: '低温管工', name: '陈建华', type: 'online', top: '52%', left: '64%' },
    ],
  },
  {
    id: 'PRJ-2026-BOX12',
    name: '24,000 TEU 超大型集装箱船',
    shipCode: 'HULL-BOX-240',
    shipType: '集装箱班轮',
    dockingArea: '2号船台',
    phase: '系泊试验',
    progress: 68,
    manager: '李海波',
    totalPersonnel: 215,
    onDutyPersonnel: 209,
    offDutyPersonnel: 6,
    alarmPersonnel: 1,
    unknownPersonnel: 0,
    distributionData: [
      { name: '电气调试作业班', value: 78, max: 100 },
      { name: '舾装管系施工班', value: 64, max: 100 },
      { name: '上层建筑内装班', value: 45, max: 100 },
      { name: '安全监护组', value: 28, max: 100 },
    ],
    typeData: [
      { name: '自有技术工人', value: 46, count: 99, color: '#00d2ff' },
      { name: '外协施工人员', value: 42, count: 90, color: '#00e676' },
      { name: '安全管理人员', value: 8, count: 17, color: '#ffb300' },
      { name: '船东及船检', value: 4, count: 9, color: '#a855f7' },
    ],
    alerts: [
      {
        id: 'BOX-ALM-01',
        time: '12:18',
        name: '张海洋',
        workerId: 'EMP-214',
        role: '电气调试工',
        category: 'person',
        categoryLabel: '安全帽配戴',
        reason: '主配电板间未佩戴绝缘防护帽',
        location: '机舱集控室',
        projectName: '24,000 TEU 超大型集装箱船',
        dangerLevel: 'medium',
        deviceLinked: 'CAM-BOX-01',
        status: 'resolved',
      },
    ],
    deviceSummary: { total: 58, online: 56, offline: 2, fault: 0 },
    deviceList: [
      { id: 'BS-BOX-01', name: '机舱集控室主基站', type: '定位主基站', status: '在线', location: '机舱层' },
      { id: 'GD-BOX-01', name: '燃油舱可燃气探头', type: '气体探测器', status: '在线', location: '双层底' },
    ],
    markers: [
      { id: 'EMP-214', personId: 'EMP-214', role: '电气调试工', name: '张海洋', type: 'online', top: '46%', left: '48%' },
      { id: 'EMP-215', personId: 'EMP-215', role: '管系班长', name: '刘振国', type: 'online', top: '50%', left: '60%' },
    ],
  },
  {
    id: 'PRJ-2026-TANK02',
    name: '30万吨 VLCC 超大型原油船',
    shipCode: 'HULL-VLCC-300',
    shipType: '超大型油轮',
    dockingArea: '3号舾装码头',
    phase: '水下舾装',
    progress: 85,
    manager: '张明',
    totalPersonnel: 198,
    onDutyPersonnel: 192,
    offDutyPersonnel: 6,
    alarmPersonnel: 1,
    unknownPersonnel: 0,
    distributionData: [
      { name: '货油舱涂装班', value: 68, max: 90 },
      { name: '泵舱管系试压班', value: 58, max: 90 },
      { name: '甲板舾装班', value: 48, max: 90 },
      { name: '受限空间监护组', value: 24, max: 90 },
    ],
    typeData: [
      { name: '自有技术工人', value: 49, count: 97, color: '#00d2ff' },
      { name: '外协施工人员', value: 40, count: 79, color: '#00e676' },
      { name: '安全管理人员', value: 7, count: 14, color: '#ffb300' },
      { name: '船东及船检', value: 4, count: 8, color: '#a855f7' },
    ],
    alerts: [
      {
        id: 'VLCC-ALM-01',
        time: '13:10',
        name: '王强',
        workerId: 'EMP-112',
        role: '装配工',
        category: 'person',
        categoryLabel: '异常停留',
        reason: '2#中央货油舱受限空间连续作业超时',
        location: '2#中央货油舱',
        projectName: '30万吨 VLCC 超大型原油船',
        dangerLevel: 'medium',
        deviceLinked: 'BS-VLCC-02 & GD-VLCC-003',
        status: 'pending',
      },
    ],
    deviceSummary: { total: 52, online: 50, offline: 2, fault: 0 },
    deviceList: [
      { id: 'BS-VLCC-02', name: 'VLCC货油舱主基站', type: '定位主基站', status: '在线', location: '2#货油舱' },
      { id: 'GD-VLCC-003', name: '货油舱气体监测仪', type: '气体探测器', status: '在线', location: '2#货油舱底' },
    ],
    markers: [
      { id: 'EMP-112', personId: 'EMP-112', role: '装配工', name: '王强', type: 'alarm', top: '52%', left: '50%' },
      { id: 'EMP-113', personId: 'EMP-113', role: '专职安全员', name: '杨培林', type: 'online', top: '45%', left: '58%' },
    ],
  },
  {
    id: 'PRJ-2026-BULK04',
    name: '82,000 DWT 卡姆萨尔型散货船',
    shipCode: 'HULL-BULK-082',
    shipType: '散货船',
    dockingArea: '1号干船坞',
    phase: '船台搭载',
    progress: 32,
    manager: '陈远',
    totalPersonnel: 142,
    onDutyPersonnel: 138,
    offDutyPersonnel: 4,
    alarmPersonnel: 0,
    unknownPersonnel: 0,
    distributionData: [
      { name: '分段搭载装焊班', value: 64, max: 80 },
      { name: '脚手架搭设班', value: 42, max: 80 },
      { name: '起重吊装班', value: 24, max: 80 },
      { name: '质检与安监组', value: 12, max: 80 },
    ],
    typeData: [
      { name: '自有技术工人', value: 50, count: 71, color: '#00d2ff' },
      { name: '外协施工人员', value: 38, count: 54, color: '#00e676' },
      { name: '安全管理人员', value: 8, count: 11, color: '#ffb300' },
      { name: '船东及船检', value: 4, count: 6, color: '#a855f7' },
    ],
    alerts: [],
    deviceSummary: { total: 38, online: 37, offline: 1, fault: 0 },
    deviceList: [
      { id: 'BS-BULK-01', name: '散货船大合拢主基站', type: '定位主基站', status: '在线', location: '3#货舱' },
    ],
    markers: [
      { id: 'EMP-301', personId: 'EMP-301', role: '电焊工', name: '孙建军', type: 'online', top: '48%', left: '50%' },
    ],
  },
  {
    id: 'PRJ-2026-PCTC05',
    name: '7,600车位 LNG双燃料汽车运输船',
    shipCode: 'HULL-PCTC-076',
    shipType: '汽车运输船',
    dockingArea: '3号舾装码头',
    phase: '舾装调试',
    progress: 74,
    manager: '黄潘增',
    totalPersonnel: 164,
    onDutyPersonnel: 159,
    offDutyPersonnel: 5,
    alarmPersonnel: 0,
    unknownPersonnel: 0,
    distributionData: [
      { name: '滚装甲板舾装班', value: 62, max: 80 },
      { name: '双燃料管系班', value: 48, max: 80 },
      { name: '消防通风调试班', value: 36, max: 80 },
      { name: '安全监管组', value: 18, max: 80 },
    ],
    typeData: [
      { name: '自有技术工人', value: 51, count: 84, color: '#00d2ff' },
      { name: '外协施工人员', value: 37, count: 61, color: '#00e676' },
      { name: '安全管理人员', value: 8, count: 13, color: '#ffb300' },
      { name: '船东及船检', value: 4, count: 6, color: '#a855f7' },
    ],
    alerts: [],
    deviceSummary: { total: 44, online: 43, offline: 1, fault: 0 },
    deviceList: [
      { id: 'BS-PCTC-01', name: '汽车舱甲板主基站', type: '定位主基站', status: '在线', location: '6#汽车甲板' },
    ],
    markers: [
      { id: 'EMP-401', personId: 'EMP-401', role: '舾装工', name: '郑晓东', type: 'online', top: '47%', left: '52%' },
    ],
  },
  {
    id: 'PRJ-2026-PSV01',
    name: '75M 动力定位平台供应船 (DP-2)',
    shipCode: 'HULL-PSV-075',
    shipType: '海洋工程船',
    dockingArea: '4号港池系泊区',
    phase: '试航准备',
    progress: 96,
    manager: '林峰',
    totalPersonnel: 84,
    onDutyPersonnel: 82,
    offDutyPersonnel: 2,
    alarmPersonnel: 0,
    unknownPersonnel: 0,
    distributionData: [
      { name: 'DP-2 动定调试班', value: 34, max: 50 },
      { name: '机舱试车班', value: 28, max: 50 },
      { name: '涂装精修班', value: 14, max: 50 },
      { name: '交付安检组', value: 8, max: 50 },
    ],
    typeData: [
      { name: '自有技术工人', value: 58, count: 49, color: '#00d2ff' },
      { name: '外协施工人员', value: 26, count: 22, color: '#00e676' },
      { name: '安全管理人员', value: 10, count: 8, color: '#ffb300' },
      { name: '船东及船检', value: 6, count: 5, color: '#a855f7' },
    ],
    alerts: [],
    deviceSummary: { total: 28, online: 28, offline: 0, fault: 0 },
    deviceList: [
      { id: 'BS-PSV-01', name: '驾驶台调试基站', type: '定位主基站', status: '在线', location: '驾驶甲板' },
    ],
    markers: [
      { id: 'EMP-501', personId: 'EMP-501', role: '仪控工程师', name: '林子豪', type: 'online', top: '44%', left: '46%' },
    ],
  },
];
