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
export const initialExciters: ExciterDevice[] = [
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
export const initialBaseStations: BaseStationDevice[] = [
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
export const initialGasDetectors: GasDetectorDevice[] = [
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
export const initialAlarms: AlarmDevice[] = [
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
export const initialCameras: CameraDevice[] = [
  { id: 'CAM-01', seq: 1, code: 'CAM-SEC-01', name: '总组平台一防爆全景球机', ipAddress: '192.168.205.110', port: '554', username: 'admin', password: 'Ship@2026', streamProtocol: 'RTSP', rtspUrl: 'rtsp://admin:Ship@2026@192.168.205.110:554/h264/ch1/main/av_stream', apiUrl: 'http://192.168.205.110:7571', createdAt: '2026-06-10 16:49:35', positionX: 380.50, positionY: 0.02, positionZ: -260.40 },
  { id: 'CAM-02', seq: 2, code: 'CAM-LNG-02', name: '1#液货舱绝热合拢高点监控球机', ipAddress: '192.168.205.111', port: '554', username: 'admin', password: 'Ship@2026', streamProtocol: 'RTSP', rtspUrl: 'rtsp://admin:Ship@2026@192.168.205.111:554/h264/ch1/main/av_stream', apiUrl: 'http://192.168.205.111:7570', createdAt: '2026-05-13 13:47:20', positionX: 350.20, positionY: 10.10, positionZ: -150.40 },
  { id: 'CAM-03', seq: 3, code: 'CAM-SEC-03', name: '128船台滑道搭载高清监控枪机', ipAddress: '192.168.205.112', port: '554', username: 'operator', password: 'Sec#2026', streamProtocol: 'RTSP', rtspUrl: 'rtsp://operator:Sec#2026@192.168.205.112:554/Streaming/Channels/101', apiUrl: 'http://192.168.205.112:7572', createdAt: '2026-05-13 13:47:04', positionX: 290.00, positionY: 0.05, positionZ: -180.00 },
  { id: 'CAM-04', seq: 4, code: 'CAM-BOX-04', name: '10#箱位下部受限空间红外布控球', ipAddress: '192.168.205.113', port: '554', username: 'admin', password: 'Box@2026', streamProtocol: 'RTSP', rtspUrl: 'rtsp://admin:Box@2026@192.168.205.113:554/cam/realmonitor?channel=1&subtype=0', apiUrl: 'http://192.168.205.113:7573', createdAt: '2026-05-10 11:20:15', positionX: 260.00, positionY: 3.50, positionZ: -140.00 },
  { id: 'CAM-05', seq: 5, code: 'CAM-PAINT-05', name: '涂装车间密闭防爆监控摄像机', ipAddress: '192.168.205.114', port: '554', username: 'admin', password: 'Paint@2026', streamProtocol: 'RTSP', rtspUrl: 'rtsp://admin:Paint@2026@192.168.205.114:554/live/cam_05', apiUrl: 'http://192.168.205.114:7574', createdAt: '2026-04-28 09:30:00', positionX: 410.20, positionY: 2.50, positionZ: -310.80 }
];

