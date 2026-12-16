/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * 告警策略表单配置数据源与策略类型动态联动规则
 */

export const YARD_WORKFACES: string[] = [
  '1号船坞坞底合拢作业面',
  '2号船台分段搭载作业面',
  '3号码头舾装涂装作业面',
  '钢材预处理及切割下料作业面',
  '分段总组焊接作业面',
  '喷砂涂装密闭车间作业面',
  '管业加工及预舾装作业面',
  '龙门吊核心重件吊装区',
];

export const SHIPYARD_WORK_TYPES: string[] = [
  '电焊工',
  '装配工',
  '涂装喷砂工',
  '脚手架工',
  '起重司索工',
  '电工/仪控工',
  '管工/舾装工',
  '专职安全员',
  '外协施工人员',
];

export const SHIPYARD_WORK_TEAMS: string[] = [
  '船体装焊一班',
  '船体装焊二班',
  '液货舱绝热班组',
  '分段总组作业队',
  '舾装管系施工班',
  '电气调试作业班',
  '涂装防腐特勤队',
  '起重吊装保障班',
  '安环应急监护队',
];

export const YARD_ELECTRONIC_FENCES: string[] = [
  '1号龙门吊立体警戒区',
  '钢材切割下料警戒围栏',
  '3号码头舾装防落水围栏',
  '1号干船坞分段合拢警戒区',
  '涂装危化品库区禁入围栏',
  'LNG船液货舱受限空间围栏',
];

export const YARD_BASE_STATIONS: string[] = [
  'BS-YARD-01 (1号船坞主基站)',
  'BS-YARD-02 (2号船台主基站)',
  'BS-YARD-03 (3号码头舾装主基站)',
  'BS-YARD-04 (钢材预处理车间主基站)',
  'BS-LNG-01 (LNG 1#液货舱主基站)',
  'BS-VLCC-02 (VLCC 机舱主基站)',
];

export const YARD_GAS_DETECTORS: string[] = [
  'GD-LNG-001 (LNG 1#液货舱四合一气体探头)',
  'GD-LNG-002 (LNG 2#液货舱氧气/甲烷探头)',
  'GD-VLCC-003 (VLCC 货油舱可燃气探头)',
  'GD-PAINT-004 (涂装车间 VOC/苯系物探头)',
  'GD-DOCK-005 (1号船坞双层底硫化氢探头)',
];

export const YARD_SMOKE_DETECTORS: string[] = [
  'SMK-LNG-01 (LNG 1#液货舱光电感烟器)',
  'SMK-BOX-02 (集装箱船机舱集控室烟感)',
  'SMK-PAINT-03 (涂装危化品库防爆烟感)',
  'SMK-WELD-04 (分段总组车间动火烟感)',
];

export const YARD_AI_CAMERAS: string[] = [
  'CAM-1001 (1号干船坞北侧全景球机)',
  'CAM-1002 (3号码头登船梯口AI识别枪机)',
  'CAM-1003 (钢材切割车间安全帽识别球机)',
  'CAM-1004 (涂装车间防爆禁烟AI摄像头)',
  'CAM-1005 (2号船台龙门吊作业监控球机)',
];

export interface AreaOptionConfig {
  areaType: string;
  targets: string[];
  description?: string;
}

export const POLICY_TYPE_AREA_MAP: Record<string, AreaOptionConfig[]> = {
  // 1. 环境感知与安防类
  '气体告警': [
    { areaType: '气体探测器', targets: YARD_GAS_DETECTORS, description: '关联在线气体检测探头点位' },
  ],
  '烟感告警': [
    { areaType: '烟雾报警器', targets: YARD_SMOKE_DETECTORS, description: '关联现场烟雾报警监测点' },
  ],
  '烟雾告警': [
    { areaType: '烟雾报警器', targets: YARD_SMOKE_DETECTORS, description: '关联现场烟雾报警监测点' },
  ],

  // 2. 人员行为与定位管控类
  '人员禁入': [
    { areaType: '电子围栏', targets: YARD_ELECTRONIC_FENCES },
    { areaType: '作业面', targets: YARD_WORKFACES },
    { areaType: '有限空间', targets: [] },
    { areaType: '主基站', targets: YARD_BASE_STATIONS },
  ],
  '人数超员': [
    { areaType: '作业面', targets: YARD_WORKFACES },
    { areaType: '有限空间', targets: [] },
    { areaType: '电子围栏', targets: YARD_ELECTRONIC_FENCES },
  ],
  '安全员/监护人脱岗': [
    { areaType: '有限空间', targets: [] },
  ],
  '连续长时间工作/异常停留': [
    { areaType: '有限空间', targets: [] },
  ],

  // 3. 智能标签状态类（全域监测，无需区域）
  '标签脱落告警': [],
  '标签低电告警': [],
  '标签离线告警': [],

  // 4. AI 智能视觉分析类
  '安全帽配戴': [
    { areaType: '摄像头', targets: YARD_AI_CAMERAS },
  ],
  '厂区吸烟': [
    { areaType: '摄像头', targets: YARD_AI_CAMERAS },
  ],
  '厂区玩手机': [
    { areaType: '摄像头', targets: YARD_AI_CAMERAS },
  ],
};

export interface PolicyConditionConfig {
  conditionTypes: string[];
  operators: string[];
  defaultValue: number;
  unit: string;
  helpText: string;
  isTimeRangeOnly?: boolean;
}

export interface PolicyConditionItem {
  id: string;
  type: string;
  operator: string;
  value: number;
  unit: string;
  timeStart?: string;
  timeEnd?: string;
}

export const POLICY_CONDITION_CONFIGS: Record<string, PolicyConditionConfig> = {
  '气体告警': {
    conditionTypes: [],
    operators: [],
    defaultValue: 0,
    unit: '',
    helpText: '由气体探测器内置国标阈值自动触发报警',
  },
  '烟感告警': {
    conditionTypes: [],
    operators: [],
    defaultValue: 0,
    unit: '',
    helpText: '由烟雾报警器传感状态自动触发报警',
  },
  '人员禁入': {
    conditionTypes: ['告警时段'],
    operators: ['00:00 ~ 23:59'],
    defaultValue: 1,
    unit: '时段',
    helpText: '在设定的管控时段内，非授权人员进入目标区域即刻触发禁入告警',
    isTimeRangeOnly: true,
  },
  '人数超员': {
    conditionTypes: ['持续时长(分钟)'],
    operators: ['大于等于', '大于'],
    defaultValue: 5,
    unit: '分钟',
    helpText: '区域实时在岗人数超过电子围栏/作业面设定上限并持续达到指定时长后触发告警',
  },
  '安全员/监护人脱岗': {
    conditionTypes: ['脱岗时长(分钟)'],
    operators: ['大于等于', '大于'],
    defaultValue: 5,
    unit: '分钟',
    helpText: '作业票指定安全员或监护人离开受限空间监管区域超过设定时长后触发告警',
  },
  '连续长时间工作/异常停留': {
    conditionTypes: ['连续作业时长(分钟)', '静止异常停留时长(分钟)'],
    operators: ['大于等于', '大于'],
    defaultValue: 60,
    unit: '分钟',
    helpText: '有限空间作业人员单次连续进舱超时或静止无响应达到设定时长后触发告警',
  },
  '标签脱落告警': {
    conditionTypes: [],
    operators: [],
    defaultValue: 0,
    unit: '',
    helpText: '定位终端检测到防拆/佩戴传感器脱落状态立即上报',
  },
  '标签低电告警': {
    conditionTypes: [],
    operators: [],
    defaultValue: 0,
    unit: '',
    helpText: '定位终端电量低于硬件预设低电保护阈值时自动触发告警',
  },
  '标签离线告警': {
    conditionTypes: ['连接失联时长'],
    operators: ['大于等于', '大于'],
    defaultValue: 2,
    unit: '小时',
    helpText: '智能定位标签与基站网络失联超过设定小时数后触发离线告警',
  },
  '安全帽配戴': {
    conditionTypes: ['连续识别次数', '识别置信度(%)'],
    operators: ['大于等于', '大于'],
    defaultValue: 2,
    unit: '次',
    helpText: 'AI 摄像头检测到未按规定佩戴安全帽并满足判定条件时触发告警',
  },
  '厂区吸烟': {
    conditionTypes: ['连续识别次数', '识别置信度(%)'],
    operators: ['大于等于', '大于'],
    defaultValue: 1,
    unit: '次',
    helpText: 'AI 摄像头识别到禁烟区域违规吸烟行为时立即抓拍告警',
  },
  '厂区玩手机': {
    conditionTypes: ['持续时长(秒)', '连续识别次数'],
    operators: ['大于等于', '大于'],
    defaultValue: 10,
    unit: '秒',
    helpText: 'AI 摄像头识别到高风险作业期间违规使用手机达到设定阈值时触发告警',
  },
};

export const POLICY_TYPE_ALIAS_MAP: Record<string, string> = {
  '烟雾告警': '烟感告警',
  '人员超员': '人数超员',
  '安全员脱岗告警': '安全员/监护人脱岗',
  '异常停留': '连续长时间工作/异常停留',
  '未佩戴安全帽': '安全帽配戴',
  '吸烟告警': '厂区吸烟',
  '玩手机告警': '厂区玩手机',
};

export function getTodayDateStr(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}${m}${day}`;
}
