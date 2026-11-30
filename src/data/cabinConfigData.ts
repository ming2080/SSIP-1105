/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * 智慧船厂 - 船舶项目船舱配置与进出人员统计规则数据模型
 * 业务定位：
 * 1. 船舶项目各舱室进出规则设定（多低频激励器与触发模式关联）
 * 2. 统计进入船舱的人员总数及人员花名册
 * 3. 关联作业面大屏的“舱内密集人员数”及空间视图“船舱人员”标签
 */

export interface ExciterDeviceOption {
  id: string;
  code: string;
  name: string;
  location: string;
  floor?: string;
  modelLevel?: string;
  status: '在线' | '离线';
  frequency?: string; // 125KHz 低频门禁 / 2.4GHz / UWB
  coverageRange?: string; // 1.5m ~ 5.0m
}

export interface CabinRuleEntry {
  ruleName: string;
  enabled: boolean;
  detectionMode: 'single_exciter' | 'dual_sequence' | 'signal_rssi';
  associatedDeviceIds: string[]; // 关联的多个激励器设备ID
  debounceSeconds: number;       // 防抖过滤秒数
  description?: string;
}

export interface CabinRuleExit {
  ruleName: string;
  enabled: boolean;
  detectionMode: 'single_exciter' | 'dual_sequence' | 'auto_timeout';
  associatedDeviceIds: string[]; // 关联的多个激励器设备ID
  autoExitHours: number;         // 超时自动出舱小时数
  description?: string;
}

export interface CabinPersonnelItem {
  id: string;
  workerId: string;       // 工号
  name: string;           // 姓名
  team: string;           // 班组
  trade: string;          // 工种
  tagCode: string;        // 标签编号
  phone: string;          // 电话
  location: string;       // 所在船舱位置
  cabinId: string;        // 关联船舱ID
  projectId: string;      // 关联船舶项目ID
  projectName: string;    // 船舶项目名称
  entryTime: string;      // 进入时间
  durationMinutes: number;// 停留分钟数
  duration: string;       // 停留时间展示 (如 "1小时25分")
  status: '在舱作业中' | '停留超时' | '异常闯入' | '关注状态';
  triggeredExciterCode: string; // 触发激励器编码
  triggeredExciterName: string; // 触发激励器名称
}

export interface CabinConfigItem {
  id: string;
  projectId: string;
  projectName: string;
  cabinId: string;
  cabinCode: string;
  cabinName: string;
  modelLevel: string;     // deck | middle | bottom | engine
  modelLevelName: string; // 甲板层 | 中舱层 | 底舱层 | 机舱区
  volume?: number;        // 容积 m³
  capacityLimit: number;  // 定员上限
  denseThreshold: number; // 密集判定门限，默认3人
  maxStayMinutes: number; // 最长滞留预警分钟数，默认120分钟
  entryRule: CabinRuleEntry;
  exitRule: CabinRuleExit;
  currentPersonnelCount: number; // 根据进出规则统计的当前有效在舱人数
  updatedAt: string;
}

// 预设系统可选的低频/微功率激励器设备库
export const MOCK_EXCITER_DEVICES: ExciterDeviceOption[] = [
  {
    id: 'EXC-LNG-01',
    code: 'EX-01-A',
    name: '1#液货舱人孔直梯进舱激励器',
    location: '1#液货舱主甲板人孔口直梯处',
    floor: '主甲板',
    modelLevel: 'deck',
    status: '在线',
    frequency: '125KHz 低频门禁',
    coverageRange: '1.8m 舱口精确定界'
  },
  {
    id: 'EXC-LNG-02',
    code: 'EX-01-B',
    name: '1#液货舱内梯下口出舱激励器',
    location: '1#液货舱内梯底部休息平台',
    floor: '中舱层',
    modelLevel: 'middle',
    status: '在线',
    frequency: '125KHz 低频门禁',
    coverageRange: '2.0m 阶梯感应'
  },
  {
    id: 'EXC-LNG-03',
    code: 'EX-02-A',
    name: '双层底压载舱主入舱通道激励器',
    location: '双层底左舷水密检修人孔门',
    floor: '底舱层',
    modelLevel: 'bottom',
    status: '在线',
    frequency: '125KHz 低频门禁',
    coverageRange: '1.5m 门禁区'
  },
  {
    id: 'EXC-LNG-04',
    code: 'EX-02-B',
    name: '双层底压载舱备用排气口出舱激励器',
    location: '双层底右舷通气孔检修通道',
    floor: '底舱层',
    modelLevel: 'bottom',
    status: '在线',
    frequency: '125KHz 低频门禁',
    coverageRange: '2.2m'
  },
  {
    id: 'EXC-LNG-05',
    code: 'EX-03-A',
    name: '机舱底层动力区人孔进舱激励器',
    location: '主机基座下方管隧入口处',
    floor: '机舱底层',
    modelLevel: 'engine',
    status: '在线',
    frequency: '125KHz 低频门禁',
    coverageRange: '2.5m 舱门通道'
  },
  {
    id: 'EXC-LNG-06',
    code: 'EX-03-B',
    name: '机舱底层集油井检修通道激励器',
    location: '集油井防爆水密门外侧',
    floor: '机舱底层',
    modelLevel: 'engine',
    status: '在线',
    frequency: '125KHz 低频门禁',
    coverageRange: '1.8m'
  },
  {
    id: 'EXC-LNG-07',
    code: 'EX-04-A',
    name: '艏尖隔舱水密检修孔进出一体激励器',
    location: '艏尖舱纵隔壁人孔直爬梯',
    floor: '底舱层',
    modelLevel: 'bottom',
    status: '在线',
    frequency: '125KHz/蓝牙混合',
    coverageRange: '3.0m'
  },
  {
    id: 'EXC-LNG-08',
    code: 'EX-04-B',
    name: '隔离空舱临时工艺观察孔激励器',
    location: '货舱间隔离空舱顶板工艺孔',
    floor: '中舱层',
    modelLevel: 'middle',
    status: '在线',
    frequency: '125KHz 低频门禁',
    coverageRange: '1.5m'
  }
];

// 项目默认初始船舱规则列表
export const INITIAL_PROJECT_CABINS: Record<string, CabinConfigItem[]> = {
  'PRJ-2026-LNG01': [
    {
      id: 'CC-LNG-01',
      projectId: 'PRJ-2026-LNG01',
      projectName: '17.4万m³ 薄膜型大型LNG船 1号舰',
      cabinId: 'WF-LNG-001',
      cabinCode: 'CS-LNG-01',
      cabinName: '1#液货舱双层底压载舱',
      modelLevel: 'bottom',
      modelLevelName: '底舱层 (双层底/压载密闭舱)',
      volume: 4800,
      capacityLimit: 12,
      denseThreshold: 3,
      maxStayMinutes: 120,
      entryRule: {
        ruleName: '人孔直梯进舱感应规则',
        enabled: true,
        detectionMode: 'single_exciter',
        associatedDeviceIds: ['EXC-LNG-01', 'EXC-LNG-03'],
        debounceSeconds: 3,
        description: '当人员佩戴定位标签进入人孔直梯有效场强区时，自动判定为进舱'
      },
      exitRule: {
        ruleName: '人孔直梯出舱与离开规则',
        enabled: true,
        detectionMode: 'single_exciter',
        associatedDeviceIds: ['EXC-LNG-02', 'EXC-LNG-04'],
        autoExitHours: 6,
        description: '感应到出舱激励器或离开舱室基站信号超时未响应时结算出舱'
      },
      currentPersonnelCount: 6,
      updatedAt: '2026-10-29 17:30:00'
    },
    {
      id: 'CC-LNG-02',
      projectId: 'PRJ-2026-LNG01',
      projectName: '17.4万m³ 薄膜型大型LNG船 1号舰',
      cabinId: 'WF-LNG-002',
      cabinCode: 'CS-LNG-02',
      cabinName: 'NO.96薄膜型绝热液货舱',
      modelLevel: 'middle',
      modelLevelName: '中舱层 (货舱上部/中层平台)',
      volume: 6200,
      capacityLimit: 14,
      denseThreshold: 3,
      maxStayMinutes: 90,
      entryRule: {
        ruleName: '绝热舱气闸门进舱感应规则',
        enabled: true,
        detectionMode: 'dual_sequence',
        associatedDeviceIds: ['EXC-LNG-01'],
        debounceSeconds: 2,
        description: '气闸门内侧激励器触发，确认为施工入舱'
      },
      exitRule: {
        ruleName: '气闸门逆向出舱规则',
        enabled: true,
        detectionMode: 'single_exciter',
        associatedDeviceIds: ['EXC-LNG-02'],
        autoExitHours: 4,
        description: '出气闸门感应后自动扣减在舱人数'
      },
      currentPersonnelCount: 8,
      updatedAt: '2026-10-29 17:35:00'
    },
    {
      id: 'CC-LNG-03',
      projectId: 'PRJ-2026-LNG01',
      projectName: '17.4万m³ 薄膜型大型LNG船 1号舰',
      cabinId: 'WF-LNG-003',
      cabinCode: 'CS-LNG-03',
      cabinName: '机舱底层动力区集油井',
      modelLevel: 'engine',
      modelLevelName: '机舱动力区 (主机/辅机与管系舱)',
      volume: 480,
      capacityLimit: 6,
      denseThreshold: 3,
      maxStayMinutes: 60,
      entryRule: {
        ruleName: '水密防爆门进舱判定规则',
        enabled: true,
        detectionMode: 'single_exciter',
        associatedDeviceIds: ['EXC-LNG-05'],
        debounceSeconds: 3,
        description: '进入集油井前门槛感应触发'
      },
      exitRule: {
        ruleName: '集油井离开出舱规则',
        enabled: true,
        detectionMode: 'single_exciter',
        associatedDeviceIds: ['EXC-LNG-06'],
        autoExitHours: 3,
        description: '离开防爆通道结算出舱'
      },
      currentPersonnelCount: 4,
      updatedAt: '2026-10-29 17:40:00'
    },
    {
      id: 'CC-LNG-04',
      projectId: 'PRJ-2026-LNG01',
      projectName: '17.4万m³ 薄膜型大型LNG船 1号舰',
      cabinId: 'WF-LNG-004',
      cabinCode: 'CS-LNG-04',
      cabinName: '艏尖隔舱及隔离空舱',
      modelLevel: 'bottom',
      modelLevelName: '底舱层 (双层底/压载密闭舱)',
      volume: 1200,
      capacityLimit: 5,
      denseThreshold: 3,
      maxStayMinutes: 90,
      entryRule: {
        ruleName: '艏尖舱直爬梯进舱规则',
        enabled: true,
        detectionMode: 'single_exciter',
        associatedDeviceIds: ['EXC-LNG-07'],
        debounceSeconds: 3,
        description: '直爬梯口低频激励器触发'
      },
      exitRule: {
        ruleName: '艏尖舱离开结算规则',
        enabled: true,
        detectionMode: 'single_exciter',
        associatedDeviceIds: ['EXC-LNG-07', 'EXC-LNG-08'],
        autoExitHours: 4,
        description: '感应离开通道判定出舱'
      },
      currentPersonnelCount: 0,
      updatedAt: '2026-10-29 17:42:00'
    }
  ]
};

// 预设在舱人员明细数据
export const INITIAL_CABIN_PERSONNEL: CabinPersonnelItem[] = [
  {
    id: 'CP-01',
    workerId: 'EMP-0821',
    name: '赵铁柱',
    team: '焊装一班',
    trade: '高压焊工',
    tagCode: 'TAG-UWB-9012',
    phone: '138-5126-0471',
    location: '1#液货舱双层底压载舱',
    cabinId: 'CC-LNG-01',
    projectId: 'PRJ-2026-LNG01',
    projectName: '17.4万m³ 薄膜型大型LNG船 1号舰',
    entryTime: '2026-10-29 15:20:14',
    durationMinutes: 135,
    duration: '2小时15分',
    status: '停留超时',
    triggeredExciterCode: 'EX-01-A',
    triggeredExciterName: '1#液货舱人孔直梯进舱激励器'
  },
  {
    id: 'CP-02',
    workerId: 'EMP-0824',
    name: '钱海生',
    team: '焊装一班',
    trade: '装配工',
    tagCode: 'TAG-UWB-9015',
    phone: '139-0602-8834',
    location: '1#液货舱双层底压载舱',
    cabinId: 'CC-LNG-01',
    projectId: 'PRJ-2026-LNG01',
    projectName: '17.4万m³ 薄膜型大型LNG船 1号舰',
    entryTime: '2026-10-29 15:45:00',
    durationMinutes: 110,
    duration: '1小时50分',
    status: '在舱作业中',
    triggeredExciterCode: 'EX-01-A',
    triggeredExciterName: '1#液货舱人孔直梯进舱激励器'
  },
  {
    id: 'CP-03',
    workerId: 'EMP-0829',
    name: '孙建军',
    team: '管系三班',
    trade: '管工',
    tagCode: 'TAG-UWB-9022',
    phone: '137-9921-3360',
    location: '1#液货舱双层底压载舱',
    cabinId: 'CC-LNG-01',
    projectId: 'PRJ-2026-LNG01',
    projectName: '17.4万m³ 薄膜型大型LNG船 1号舰',
    entryTime: '2026-10-29 16:10:30',
    durationMinutes: 85,
    duration: '1小时25分',
    status: '在舱作业中',
    triggeredExciterCode: 'EX-01-A',
    triggeredExciterName: '1#液货舱人孔直梯进舱激励器'
  },
  {
    id: 'CP-04',
    workerId: 'EMP-0831',
    name: '李文斌',
    team: '管系三班',
    trade: '管工',
    tagCode: 'TAG-UWB-9033',
    phone: '136-7530-2218',
    location: '1#液货舱双层底压载舱',
    cabinId: 'CC-LNG-01',
    projectId: 'PRJ-2026-LNG01',
    projectName: '17.4万m³ 薄膜型大型LNG船 1号舰',
    entryTime: '2026-10-29 16:12:10',
    durationMinutes: 83,
    duration: '1小时23分',
    status: '在舱作业中',
    triggeredExciterCode: 'EX-01-A',
    triggeredExciterName: '1#液货舱人孔直梯进舱激励器'
  },
  {
    id: 'CP-05',
    workerId: 'EMP-0835',
    name: '周国强',
    team: '焊装一班',
    trade: '高压焊工',
    tagCode: 'TAG-UWB-9041',
    phone: '135-5948-7702',
    location: '1#液货舱双层底压载舱',
    cabinId: 'CC-LNG-01',
    projectId: 'PRJ-2026-LNG01',
    projectName: '17.4万m³ 薄膜型大型LNG船 1号舰',
    entryTime: '2026-10-29 16:30:00',
    durationMinutes: 65,
    duration: '1小时05分',
    status: '在舱作业中',
    triggeredExciterCode: 'EX-02-A',
    triggeredExciterName: '双层底压载舱主入舱通道激励器'
  },
  {
    id: 'CP-06',
    workerId: 'EMP-0838',
    name: '吴志刚',
    team: '检验五班',
    trade: '质检员',
    tagCode: 'TAG-UWB-9048',
    phone: '138-0501-6645',
    location: '1#液货舱双层底压载舱',
    cabinId: 'CC-LNG-01',
    projectId: 'PRJ-2026-LNG01',
    projectName: '17.4万m³ 薄膜型大型LNG船 1号舰',
    entryTime: '2026-10-29 16:45:15',
    durationMinutes: 50,
    duration: '50分钟',
    status: '在舱作业中',
    triggeredExciterCode: 'EX-02-A',
    triggeredExciterName: '双层底压载舱主入舱通道激励器'
  },
  {
    id: 'CP-07',
    workerId: 'EMP-0842',
    name: '郑永胜',
    team: '涂装二班',
    trade: '特涂工',
    tagCode: 'TAG-UWB-9055',
    phone: '137-0698-9150',
    location: 'NO.96薄膜型绝热液货舱',
    cabinId: 'CC-LNG-02',
    projectId: 'PRJ-2026-LNG01',
    projectName: '17.4万m³ 薄膜型大型LNG船 1号舰',
    entryTime: '2026-10-29 15:50:00',
    durationMinutes: 105,
    duration: '1小时45分',
    status: '停留超时',
    triggeredExciterCode: 'EX-01-A',
    triggeredExciterName: '1#液货舱人孔直梯进舱激励器'
  },
  {
    id: 'CP-08',
    workerId: 'EMP-0845',
    name: '王大海',
    team: '涂装二班',
    trade: '特涂工',
    tagCode: 'TAG-UWB-9060',
    phone: '136-1600-4287',
    location: 'NO.96薄膜型绝热液货舱',
    cabinId: 'CC-LNG-02',
    projectId: 'PRJ-2026-LNG01',
    projectName: '17.4万m³ 薄膜型大型LNG船 1号舰',
    entryTime: '2026-10-29 16:00:20',
    durationMinutes: 95,
    duration: '1小时35分',
    status: '停留超时',
    triggeredExciterCode: 'EX-01-A',
    triggeredExciterName: '1#液货舱人孔直梯进舱激励器'
  },
  {
    id: 'CP-09',
    workerId: 'EMP-0849',
    name: '冯玉明',
    team: '涂装二班',
    trade: '辅助工',
    tagCode: 'TAG-UWB-9066',
    phone: '139-5917-2036',
    location: 'NO.96薄膜型绝热液货舱',
    cabinId: 'CC-LNG-02',
    projectId: 'PRJ-2026-LNG01',
    projectName: '17.4万m³ 薄膜型大型LNG船 1号舰',
    entryTime: '2026-10-29 16:15:00',
    durationMinutes: 80,
    duration: '1小时20分',
    status: '在舱作业中',
    triggeredExciterCode: 'EX-01-A',
    triggeredExciterName: '1#液货舱人孔直梯进舱激励器'
  },
  {
    id: 'CP-10',
    workerId: 'EMP-0853',
    name: '陈立新',
    team: '电气四班',
    trade: '电工',
    tagCode: 'TAG-UWB-9072',
    phone: '135-9906-5519',
    location: 'NO.96薄膜型绝热液货舱',
    cabinId: 'CC-LNG-02',
    projectId: 'PRJ-2026-LNG01',
    projectName: '17.4万m³ 薄膜型大型LNG船 1号舰',
    entryTime: '2026-10-29 16:20:10',
    durationMinutes: 75,
    duration: '1小时15分',
    status: '在舱作业中',
    triggeredExciterCode: 'EX-01-A',
    triggeredExciterName: '1#液货舱人孔直梯进舱激励器'
  },
  {
    id: 'CP-11',
    workerId: 'EMP-0856',
    name: '褚长青',
    team: '电气四班',
    trade: '电工',
    tagCode: 'TAG-UWB-9078',
    phone: '138-6012-7743',
    location: 'NO.96薄膜型绝热液货舱',
    cabinId: 'CC-LNG-02',
    projectId: 'PRJ-2026-LNG01',
    projectName: '17.4万m³ 薄膜型大型LNG船 1号舰',
    entryTime: '2026-10-29 16:25:00',
    durationMinutes: 70,
    duration: '1小时10分',
    status: '在舱作业中',
    triggeredExciterCode: 'EX-01-A',
    triggeredExciterName: '1#液货舱人孔直梯进舱激励器'
  },
  {
    id: 'CP-12',
    workerId: 'EMP-0860',
    name: '卫东升',
    team: '焊装一班',
    trade: '装配工',
    tagCode: 'TAG-UWB-9085',
    phone: '137-7455-0912',
    location: 'NO.96薄膜型绝热液货舱',
    cabinId: 'CC-LNG-02',
    projectId: 'PRJ-2026-LNG01',
    projectName: '17.4万m³ 薄膜型大型LNG船 1号舰',
    entryTime: '2026-10-29 16:35:40',
    durationMinutes: 60,
    duration: '1小时00分',
    status: '在舱作业中',
    triggeredExciterCode: 'EX-01-A',
    triggeredExciterName: '1#液货舱人孔直梯进舱激励器'
  },
  {
    id: 'CP-13',
    workerId: 'EMP-0864',
    name: '蒋光辉',
    team: '焊装一班',
    trade: '高压焊工',
    tagCode: 'TAG-UWB-9091',
    phone: '138-2233-4455',
    location: 'NO.96薄膜型绝热液货舱',
    cabinId: 'CC-LNG-02',
    projectId: 'PRJ-2026-LNG01',
    projectName: '17.4万m³ 薄膜型大型LNG船 1号舰',
    entryTime: '2026-10-29 16:40:00',
    durationMinutes: 55,
    duration: '55分钟',
    status: '在舱作业中',
    triggeredExciterCode: 'EX-01-A',
    triggeredExciterName: '1#液货舱人孔直梯进舱激励器'
  },
  {
    id: 'CP-14',
    workerId: 'EMP-0868',
    name: '沈万山',
    team: '检验五班',
    trade: '质检员',
    tagCode: 'TAG-UWB-9098',
    phone: '139-3344-5566',
    location: 'NO.96薄膜型绝热液货舱',
    cabinId: 'CC-LNG-02',
    projectId: 'PRJ-2026-LNG01',
    projectName: '17.4万m³ 薄膜型大型LNG船 1号舰',
    entryTime: '2026-10-29 16:50:12',
    durationMinutes: 45,
    duration: '45分钟',
    status: '在舱作业中',
    triggeredExciterCode: 'EX-01-A',
    triggeredExciterName: '1#液货舱人孔直梯进舱激励器'
  },
  {
    id: 'CP-15',
    workerId: 'EMP-0872',
    name: '韩春林',
    team: '管系三班',
    trade: '管工',
    tagCode: 'TAG-UWB-9105',
    phone: '137-4455-6677',
    location: '机舱底层动力区集油井',
    cabinId: 'CC-LNG-03',
    projectId: 'PRJ-2026-LNG01',
    projectName: '17.4万m³ 薄膜型大型LNG船 1号舰',
    entryTime: '2026-10-29 16:30:20',
    durationMinutes: 65,
    duration: '1小时05分',
    status: '停留超时',
    triggeredExciterCode: 'EX-03-A',
    triggeredExciterName: '机舱底层动力区人孔进舱激励器'
  },
  {
    id: 'CP-16',
    workerId: 'EMP-0876',
    name: '杨福贵',
    team: '管系三班',
    trade: '钳工',
    tagCode: 'TAG-UWB-9112',
    phone: '136-5566-7788',
    location: '机舱底层动力区集油井',
    cabinId: 'CC-LNG-03',
    projectId: 'PRJ-2026-LNG01',
    projectName: '17.4万m³ 薄膜型大型LNG船 1号舰',
    entryTime: '2026-10-29 16:35:10',
    durationMinutes: 60,
    duration: '1小时00分',
    status: '在舱作业中',
    triggeredExciterCode: 'EX-03-A',
    triggeredExciterName: '机舱底层动力区人孔进舱激励器'
  },
  {
    id: 'CP-17',
    workerId: 'EMP-0880',
    name: '朱天成',
    team: '电气四班',
    trade: '电工',
    tagCode: 'TAG-UWB-9118',
    phone: '135-6677-8899',
    location: '机舱底层动力区集油井',
    cabinId: 'CC-LNG-03',
    projectId: 'PRJ-2026-LNG01',
    projectName: '17.4万m³ 薄膜型大型LNG船 1号舰',
    entryTime: '2026-10-29 16:55:00',
    durationMinutes: 40,
    duration: '40分钟',
    status: '在舱作业中',
    triggeredExciterCode: 'EX-03-A',
    triggeredExciterName: '机舱底层动力区人孔进舱激励器'
  },
  {
    id: 'CP-18',
    workerId: 'EMP-0885',
    name: '秦学军',
    team: '焊装一班',
    trade: '高压焊工',
    tagCode: 'TAG-UWB-9125',
    phone: '138-7788-9900',
    location: '机舱底层动力区集油井',
    cabinId: 'CC-LNG-03',
    projectId: 'PRJ-2026-LNG01',
    projectName: '17.4万m³ 薄膜型大型LNG船 1号舰',
    entryTime: '2026-10-29 17:05:30',
    durationMinutes: 30,
    duration: '30分钟',
    status: '在舱作业中',
    triggeredExciterCode: 'EX-03-A',
    triggeredExciterName: '机舱底层动力区人孔进舱激励器'
  }
];

const CABIN_CONFIGS_STORAGE_KEY = 'ship_cabin_configs_v1';
const CABIN_PERSONNEL_STORAGE_KEY = 'ship_cabin_personnel_v1';

// 读取指定项目的船舱配置
export const getStoredCabinConfigs = (projectId: string): CabinConfigItem[] => {
  try {
    const raw = localStorage.getItem(CABIN_CONFIGS_STORAGE_KEY);
    if (raw) {
      const parsed: Record<string, CabinConfigItem[]> = JSON.parse(raw);
      if (parsed[projectId] && parsed[projectId].length > 0) {
        return parsed[projectId];
      }
    }
  } catch (err) {
    console.error('Failed to load stored cabin configs', err);
  }

  // 兜底返回默认配置
  return INITIAL_PROJECT_CABINS[projectId] || [
    {
      id: `CC-${projectId}-01`,
      projectId: projectId,
      projectName: '船舶工程',
      cabinId: `WF-${projectId}-01`,
      cabinCode: 'CS-01',
      cabinName: '1#主压载水舱',
      modelLevel: 'bottom',
      modelLevelName: '底舱层 (双层底/压载密闭舱)',
      volume: 3600,
      capacityLimit: 10,
      denseThreshold: 3,
      maxStayMinutes: 120,
      entryRule: {
        ruleName: '人孔直梯进舱感应规则',
        enabled: true,
        detectionMode: 'single_exciter',
        associatedDeviceIds: ['EXC-LNG-01'],
        debounceSeconds: 3
      },
      exitRule: {
        ruleName: '人孔直梯出舱结算规则',
        enabled: true,
        detectionMode: 'single_exciter',
        associatedDeviceIds: ['EXC-LNG-02'],
        autoExitHours: 6
      },
      currentPersonnelCount: 4,
      updatedAt: new Date().toISOString().replace('T', ' ').substring(0, 19)
    }
  ];
};

// 保存指定项目的船舱配置
export const saveStoredCabinConfigs = (projectId: string, list: CabinConfigItem[]) => {
  try {
    let allConfigs: Record<string, CabinConfigItem[]> = {};
    const raw = localStorage.getItem(CABIN_CONFIGS_STORAGE_KEY);
    if (raw) {
      allConfigs = JSON.parse(raw);
    }
    allConfigs[projectId] = list;
    localStorage.setItem(CABIN_CONFIGS_STORAGE_KEY, JSON.stringify(allConfigs));

    // 同步更新统计总在舱人数
    const totalInCabin = list.reduce((acc, c) => acc + (c.currentPersonnelCount || 0), 0);
    localStorage.setItem(`ship_cabin_total_${projectId}`, String(totalInCabin));
  } catch (err) {
    console.error('Failed to save cabin configs', err);
  }
};

// 读取在舱人员列表
export const getStoredCabinPersonnel = (projectId?: string): CabinPersonnelItem[] => {
  try {
    const raw = localStorage.getItem(CABIN_PERSONNEL_STORAGE_KEY);
    if (raw) {
      const parsed: CabinPersonnelItem[] = JSON.parse(raw);
      if (projectId) {
        return parsed.filter(p => p.projectId === projectId);
      }
      return parsed;
    }
  } catch (err) {
    console.error('Failed to load stored cabin personnel', err);
  }

  if (projectId) {
    return INITIAL_CABIN_PERSONNEL.filter(p => p.projectId === projectId);
  }
  return INITIAL_CABIN_PERSONNEL;
};

// 保存在舱人员列表
export const saveStoredCabinPersonnel = (list: CabinPersonnelItem[]) => {
  try {
    localStorage.setItem(CABIN_PERSONNEL_STORAGE_KEY, JSON.stringify(list));
    window.dispatchEvent(new CustomEvent('cabin_personnel_updated', { detail: list }));
  } catch (err) {
    console.error('Failed to save cabin personnel', err);
  }
};

// ============================================================================
// 有限空间标签进出舱扫描流水与实时关联状态
// ============================================================================

export interface CabinTagScanRecord {
  id: string;
  cabinId: string;
  cabinCode?: string;
  cabinName: string;
  projectId?: string;
  workerName: string;
  tagCode: string;
  direction: 'in' | 'out';
  scanTime: string;
  deviceCode?: string;
  deviceName?: string;
  role?: string;
  team?: string;
}

const CABIN_SCAN_LOGS_STORAGE_KEY = 'shipyard_cabin_scan_logs_v1';
const WORKFACES_STORAGE_KEY_REF = 'smart_shipyard_workfaces_v3';

export const INITIAL_CABIN_SCAN_LOGS: CabinTagScanRecord[] = [
  // 1#液货舱 (WF-2026-001 / WF-LNG-01) 当前作业中已扫入进舱的6名人员
  {
    id: 'SCAN-INIT-001',
    cabinId: 'WF-2026-001',
    cabinCode: 'WF-LNG-01',
    cabinName: '1#液货舱绝热合拢作业面',
    projectId: 'PRJ-2026-LNG01',
    workerName: '赵宏',
    tagCode: 'TAG-UWB-901',
    direction: 'in',
    scanTime: '2026-11-11 08:15:10',
    deviceCode: 'EX-01-A',
    deviceName: '1#液货舱人孔直梯进舱激励器',
    role: '绝热装配工',
    team: '绝热合拢班'
  },
  {
    id: 'SCAN-INIT-002',
    cabinId: 'WF-2026-001',
    cabinCode: 'WF-LNG-01',
    cabinName: '1#液货舱绝热合拢作业面',
    projectId: 'PRJ-2026-LNG01',
    workerName: '钱大勇',
    tagCode: 'TAG-UWB-902',
    direction: 'in',
    scanTime: '2026-11-11 08:20:05',
    deviceCode: 'EX-01-A',
    deviceName: '1#液货舱人孔直梯进舱激励器',
    role: '特种焊工',
    team: '绝热合拢班'
  },
  {
    id: 'SCAN-INIT-003',
    cabinId: 'WF-2026-001',
    cabinCode: 'WF-LNG-01',
    cabinName: '1#液货舱绝热合拢作业面',
    projectId: 'PRJ-2026-LNG01',
    workerName: '李强',
    tagCode: 'TAG-UWB-904',
    direction: 'in',
    scanTime: '2026-11-11 08:30:18',
    deviceCode: 'EX-01-A',
    deviceName: '1#液货舱人孔直梯进舱激励器',
    role: '氩弧焊工',
    team: '绝热合拢班'
  },
  {
    id: 'SCAN-INIT-004',
    cabinId: 'WF-2026-001',
    cabinCode: 'WF-LNG-01',
    cabinName: '1#液货舱绝热合拢作业面',
    projectId: 'PRJ-2026-LNG01',
    workerName: '孙学文',
    tagCode: 'TAG-UWB-905',
    direction: 'in',
    scanTime: '2026-11-11 08:45:02',
    deviceCode: 'EX-01-A',
    deviceName: '1#液货舱人孔直梯进舱激励器',
    role: '合拢校正工',
    team: '绝热合拢班'
  },
  {
    id: 'SCAN-INIT-005',
    cabinId: 'WF-2026-001',
    cabinCode: 'WF-LNG-01',
    cabinName: '1#液货舱绝热合拢作业面',
    projectId: 'PRJ-2026-LNG01',
    workerName: '吴建军',
    tagCode: 'TAG-UWB-906',
    direction: 'in',
    scanTime: '2026-11-11 09:00:11',
    deviceCode: 'EX-01-A',
    deviceName: '1#液货舱人孔直梯进舱激励器',
    role: '装配钳工',
    team: '绝热合拢班'
  },
  {
    id: 'SCAN-INIT-006',
    cabinId: 'WF-2026-001',
    cabinCode: 'WF-LNG-01',
    cabinName: '1#液货舱绝热合拢作业面',
    projectId: 'PRJ-2026-LNG01',
    workerName: '郑立明',
    tagCode: 'TAG-UWB-907',
    direction: 'in',
    scanTime: '2026-11-11 09:10:22',
    deviceCode: 'EX-01-A',
    deviceName: '1#液货舱人孔直梯进舱激励器',
    role: '探伤无损检测员',
    team: '质检部'
  },
  // 右舷双层底压载水舱清渣作业面 (WF-VLOC-03)：3人已扫入进舱，张福山未被扫到(保持未进舱)
  {
    id: 'SCAN-INIT-101',
    cabinId: 'WF-VLOC-03',
    cabinCode: 'WF-VLOC-03',
    cabinName: '右舷双层底压载水舱清渣作业面',
    projectId: 'PRJ-2026-VLOC03',
    workerName: '刘海明',
    tagCode: 'UWB-VLOC-01',
    direction: 'in',
    scanTime: '2026-11-11 09:02:10',
    deviceCode: 'EX-02-A',
    deviceName: '双层底压载舱主入舱通道激励器',
    role: '专职监护员',
    team: '外协工程一队-压载舱清理班'
  },
  {
    id: 'SCAN-INIT-102',
    cabinId: 'WF-VLOC-03',
    cabinCode: 'WF-VLOC-03',
    cabinName: '右舷双层底压载水舱清渣作业面',
    projectId: 'PRJ-2026-VLOC03',
    workerName: '何文斌',
    tagCode: 'UWB-VLOC-02',
    direction: 'in',
    scanTime: '2026-11-11 09:04:25',
    deviceCode: 'EX-02-A',
    deviceName: '双层底压载舱主入舱通道激励器',
    role: '清理工',
    team: '外协工程一队-压载舱清理班'
  },
  {
    id: 'SCAN-INIT-103',
    cabinId: 'WF-VLOC-03',
    cabinCode: 'WF-VLOC-03',
    cabinName: '右舷双层底压载水舱清渣作业面',
    projectId: 'PRJ-2026-VLOC03',
    workerName: '宋立强',
    tagCode: 'UWB-VLOC-03',
    direction: 'in',
    scanTime: '2026-11-11 09:06:40',
    deviceCode: 'EX-02-A',
    deviceName: '双层底压载舱主入舱通道激励器',
    role: '清理工',
    team: '外协工程一队-压载舱清理班'
  },
  // 主发电机辅机舱管系安装作业面 (WF-2026-004 / WF-AFR-04)：已进舱并已扫码出舱
  {
    id: 'SCAN-INIT-201',
    cabinId: 'WF-2026-004',
    cabinCode: 'WF-AFR-04',
    cabinName: '主发电机辅机舱管系安装作业面',
    projectId: 'PRJ-2026-AFR05',
    workerName: '黄勇',
    tagCode: 'TAG-UWB-801',
    direction: 'in',
    scanTime: '2026-11-10 08:35:00',
    deviceCode: 'EX-03-A',
    deviceName: '辅机舱人孔进舱激励器'
  },
  {
    id: 'SCAN-INIT-202',
    cabinId: 'WF-2026-004',
    cabinCode: 'WF-AFR-04',
    cabinName: '主发电机辅机舱管系安装作业面',
    projectId: 'PRJ-2026-AFR05',
    workerName: '谢建平',
    tagCode: 'TAG-UWB-802',
    direction: 'in',
    scanTime: '2026-11-10 08:36:12',
    deviceCode: 'EX-03-A',
    deviceName: '辅机舱人孔进舱激励器'
  },
  {
    id: 'SCAN-INIT-203',
    cabinId: 'WF-2026-004',
    cabinCode: 'WF-AFR-04',
    cabinName: '主发电机辅机舱管系安装作业面',
    projectId: 'PRJ-2026-AFR05',
    workerName: '吴海波',
    tagCode: 'TAG-UWB-803',
    direction: 'in',
    scanTime: '2026-11-10 08:38:05',
    deviceCode: 'EX-03-A',
    deviceName: '辅机舱人孔进舱激励器'
  },
  {
    id: 'SCAN-INIT-204',
    cabinId: 'WF-2026-004',
    cabinCode: 'WF-AFR-04',
    cabinName: '主发电机辅机舱管系安装作业面',
    projectId: 'PRJ-2026-AFR05',
    workerName: '黄勇',
    tagCode: 'TAG-UWB-801',
    direction: 'out',
    scanTime: '2026-11-10 17:18:00',
    deviceCode: 'EX-03-B',
    deviceName: '辅机舱出舱激励器'
  },
  {
    id: 'SCAN-INIT-205',
    cabinId: 'WF-2026-004',
    cabinCode: 'WF-AFR-04',
    cabinName: '主发电机辅机舱管系安装作业面',
    projectId: 'PRJ-2026-AFR05',
    workerName: '谢建平',
    tagCode: 'TAG-UWB-802',
    direction: 'out',
    scanTime: '2026-11-10 17:20:15',
    deviceCode: 'EX-03-B',
    deviceName: '辅机舱出舱激励器'
  },
  {
    id: 'SCAN-INIT-206',
    cabinId: 'WF-2026-004',
    cabinCode: 'WF-AFR-04',
    cabinName: '主发电机辅机舱管系安装作业面',
    projectId: 'PRJ-2026-AFR05',
    workerName: '吴海波',
    tagCode: 'TAG-UWB-803',
    direction: 'out',
    scanTime: '2026-11-10 17:22:30',
    deviceCode: 'EX-03-B',
    deviceName: '辅机舱出舱激励器'
  }
];

export interface CabinMatchRef {
  cabinId?: string;
  cabinCode?: string;
  cabinName?: string;
}

export function isSameCabinRef(a: CabinMatchRef, b: CabinMatchRef): boolean {
  const codeA = a.cabinCode && a.cabinCode !== '-' ? a.cabinCode.trim() : '';
  const codeB = b.cabinCode && b.cabinCode !== '-' ? b.cabinCode.trim() : '';
  if (codeA && codeB && codeA !== codeB) {
    return false;
  }
  if (codeA && codeB && codeA === codeB) {
    return true;
  }
  const nameA = a.cabinName?.trim() || '';
  const nameB = b.cabinName?.trim() || '';
  if (nameA && nameB && nameA === nameB) {
    return true;
  }
  const idA = a.cabinId?.trim() || '';
  const idB = b.cabinId?.trim() || '';
  if (idA && idB && idA === idB) {
    return true;
  }
  return false;
}

export function getStoredCabinScanLogs(cabin?: CabinMatchRef): CabinTagScanRecord[] {
  let all: CabinTagScanRecord[] = INITIAL_CABIN_SCAN_LOGS;
  try {
    const raw = localStorage.getItem(CABIN_SCAN_LOGS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        all = parsed;
      }
    } else {
      localStorage.setItem(CABIN_SCAN_LOGS_STORAGE_KEY, JSON.stringify(INITIAL_CABIN_SCAN_LOGS));
    }
  } catch (err) {
    console.error('Failed to load cabin scan logs', err);
  }

  if (!cabin) return all;
  return all.filter(log =>
    isSameCabinRef(
      { cabinId: log.cabinId, cabinCode: log.cabinCode, cabinName: log.cabinName },
      cabin
    )
  );
}

export function saveStoredCabinScanLogs(logs: CabinTagScanRecord[]): void {
  try {
    localStorage.setItem(CABIN_SCAN_LOGS_STORAGE_KEY, JSON.stringify(logs));
    window.dispatchEvent(new CustomEvent('cabin_scan_updated', { detail: logs }));
  } catch (err) {
    console.error('Failed to save cabin scan logs', err);
  }
}

export function recordCabinTagScan(params: {
  cabinId: string;
  cabinCode?: string;
  cabinName: string;
  projectId?: string;
  projectName?: string;
  workerName: string;
  tagCode: string;
  direction: 'in' | 'out';
  role?: string;
  team?: string;
  phone?: string;
  deviceCode?: string;
  deviceName?: string;
}): CabinTagScanRecord {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');
  const scanTime = `${y}-${m}-${d} ${hh}:${mm}:${ss}`;
  const shortTime = `${hh}:${mm}`;

  let resolvedDeviceCode = params.deviceCode;
  let resolvedDeviceName = params.deviceName;
  let matchedCabinConfig: CabinConfigItem | undefined;

  if (params.projectId) {
    const configs = getStoredCabinConfigs(params.projectId);
    matchedCabinConfig = configs.find(c =>
      isSameCabinRef(
        { cabinId: c.cabinId, cabinCode: c.cabinCode, cabinName: c.cabinName },
        { cabinId: params.cabinId, cabinCode: params.cabinCode, cabinName: params.cabinName }
      )
    ) || configs[0];

    if (matchedCabinConfig && !resolvedDeviceCode) {
      const devId =
        params.direction === 'in'
          ? matchedCabinConfig.entryRule?.associatedDeviceIds?.[0]
          : matchedCabinConfig.exitRule?.associatedDeviceIds?.[0];
      if (devId) {
        const exciter = MOCK_EXCITER_DEVICES.find(e => e.id === devId);
        resolvedDeviceCode = exciter?.code || devId;
        resolvedDeviceName = exciter?.name || (params.direction === 'in' ? '舱口进舱激励器' : '舱口出舱激励器');
      }
    }
  }

  if (!resolvedDeviceCode) {
    resolvedDeviceCode = params.direction === 'in' ? 'EXC-CABIN-IN' : 'EXC-CABIN-OUT';
  }
  if (!resolvedDeviceName) {
    resolvedDeviceName =
      params.direction === 'in'
        ? `${params.cabinName}进舱激励器`
        : `${params.cabinName}出舱激励器`;
  }

  const newRecord: CabinTagScanRecord = {
    id: `SCAN-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    cabinId: params.cabinId,
    cabinCode: params.cabinCode,
    cabinName: params.cabinName,
    projectId: params.projectId,
    workerName: params.workerName,
    tagCode: params.tagCode || '未绑定标签',
    direction: params.direction,
    scanTime,
    deviceCode: resolvedDeviceCode,
    deviceName: resolvedDeviceName,
    role: params.role,
    team: params.team
  };

  // 1. 写入进出舱扫描流水
  const currentLogs = getStoredCabinScanLogs();
  const nextLogs = [...currentLogs, newRecord];
  saveStoredCabinScanLogs(nextLogs);

  // 2. 同步更新在舱人员台账 (ship_cabin_personnel_v1)
  const allCabinPersonnel = getStoredCabinPersonnel();
  const targetCabinConfigId = matchedCabinConfig?.id || params.cabinId;
  const filteredCabinPersonnel = allCabinPersonnel.filter(cp => {
    const sameCabin =
      cp.cabinId === params.cabinId ||
      cp.cabinId === targetCabinConfigId ||
      cp.location === params.cabinName;
    const sameWorker =
      cp.name === params.workerName ||
      (params.tagCode && cp.tagCode === params.tagCode);
    return !(sameCabin && sameWorker);
  });

  if (params.direction === 'in') {
    filteredCabinPersonnel.unshift({
      id: `CP-${Date.now()}`,
      workerId: `EMP-${Date.now().toString().slice(-4)}`,
      name: params.workerName,
      team: params.team || '作业班组',
      trade: params.role || '作业人员',
      tagCode: params.tagCode || '未绑定标签',
      phone: params.phone || '-',
      location: params.cabinName,
      cabinId: targetCabinConfigId,
      projectId: params.projectId || '',
      projectName: params.projectName || '',
      entryTime: scanTime,
      durationMinutes: 1,
      duration: '1分钟',
      status: '在舱作业中',
      triggeredExciterCode: resolvedDeviceCode,
      triggeredExciterName: resolvedDeviceName
    });
  }
  saveStoredCabinPersonnel(filteredCabinPersonnel);

  // 3. 同步更新有限空间作业面实时在舱人员列表 (smart_shipyard_workfaces_v3)
  try {
    const rawWf = localStorage.getItem(WORKFACES_STORAGE_KEY_REF);
    if (rawWf) {
      const workfaces = JSON.parse(rawWf);
      if (Array.isArray(workfaces)) {
        let changed = false;
        const updatedWorkfaces = workfaces.map((wf: any) => {
          if (
            !isSameCabinRef(
              { cabinId: wf.id, cabinCode: wf.code, cabinName: wf.name },
              { cabinId: params.cabinId, cabinCode: params.cabinCode, cabinName: params.cabinName }
            )
          ) {
            return wf;
          }
          changed = true;
          const existingList: any[] = Array.isArray(wf.currentPersonnel) ? wf.currentPersonnel : [];
          const withoutWorker = existingList.filter(
            p =>
              p.name !== params.workerName &&
              !(params.tagCode && p.tagId === params.tagCode)
          );
          const nextList =
            params.direction === 'in'
              ? [
                  {
                    id: `P-${Date.now().toString().slice(-5)}`,
                    name: params.workerName,
                    role: params.role || '入舱作业人员',
                    team: params.team || wf.teamName || '施工班组',
                    tagId: params.tagCode || '未绑定标签',
                    entryTime: shortTime,
                    stayDuration: '刚刚进舱',
                    heartRate: 78,
                    battery: 95,
                    status: 'normal'
                  },
                  ...withoutWorker
                ]
              : withoutWorker;

          return {
            ...wf,
            currentPersonnel: nextList,
            currentPersonnelCount: nextList.length,
            updatedAt: scanTime
          };
        });
        if (changed) {
          localStorage.setItem(WORKFACES_STORAGE_KEY_REF, JSON.stringify(updatedWorkfaces));
          window.dispatchEvent(new CustomEvent('workfaces_updated', { detail: updatedWorkfaces }));
        }
      }
    }
  } catch (err) {
    console.error('Failed to sync workface personnel on scan', err);
  }

  return newRecord;
}
