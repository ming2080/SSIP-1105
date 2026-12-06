import { MOCK_PROJECTS } from '@/src/data/mockProjects';

// 厂区作业面基础列表（支持多选与批量配置）
export const YARD_WORKFACES = [
  '1号船台搭载作业面 (185段)',
  '2号船台合拢作业面 (517段)',
  '3号大型船坞总装作业面',
  '4号坞内外板涂装作业面',
  '船体分段总装胎架作业面',
  '舾装码头1号码头系泊调试面',
  '舾装码头2号码头起重吊装面',
  '综合管系预制车间作业面',
  '钢材下料与切割作业面',
  '模块总组平台作业面'
];

// 船厂标准工种字典（满足人员范围只按工种过滤）
export const SHIPYARD_WORK_TYPES = [
  '电焊工',
  '气割工',
  '装配钳工',
  '起重挂钩工',
  '打砂除锈工',
  '船体涂装工',
  '脚手架工',
  '管系安装工',
  '射线探伤检测员',
  '专职安全员/监护人',
  '船舶电工',
  '吊车司机',
  '外包特种作业人员'
];

// 船厂标准作业班组字典（满足人员范围只按班组过滤）
export const SHIPYARD_WORK_TEAMS = [
  '船体分段电焊一班',
  '船体合拢焊装二班',
  '船坞搭载装配班',
  '涂装防腐除锈一班',
  '轮机动力管系班',
  '甲板舾装综合班',
  '船舶电气工程班',
  '现场安全巡查监护组',
  '外包工程协力一组',
  '外包工程协力二组'
];

// 厂区电子围栏
export const YARD_ELECTRONIC_FENCES = [
  '800T龙门吊运行警戒区围栏',
  '重件吊装坠落警戒围栏',
  '易燃易爆品仓库防爆围栏',
  '高压试验变电警戒围栏',
  '码头临水防跌落围栏',
  '分段转运通行红线围栏'
];

// 主基站设备列表
export const YARD_BASE_STATIONS = [
  '1号码头主基站 (BS-01)',
  '2号船坞顶角基站 (BS-02)',
  '总装车间高跨基站 (BS-03)',
  '3号船台塔吊主基站 (BS-04)',
  '舾装码头浮吊基站 (BS-05)'
];

// 气体探测器列表
export const YARD_GAS_DETECTORS = [
  '1号船台移动式多合一气体检测仪-G01',
  'LNG液货舱固定式防爆可燃气探测器-G02',
  '涂装车间VOCs有机废气传感器-G03',
  '机舱轴隧硫化氢/一氧化碳传感器-G04',
  '双层底密闭舱氧气监测探头-G05'
];

// 烟雾报警器列表
export const YARD_SMOKE_DETECTORS = [
  '1号船台光电感烟探测器-S01',
  '涂装车间防爆感温感烟探测器-S02',
  '危险化学品仓库吸顶式感烟火警装置-S03',
  '机舱配电室极早期烟雾吸气系统-S04',
  '总装车间红外光束感烟火灾探测器-S05'
];

// 摄像头列表
export const YARD_AI_CAMERAS = [
  '船坞高点360度AI智能球机-CAM01',
  '1号船台搭载面全景AI枪机-CAM02',
  '总装车间安全帽检测抓拍机-CAM03',
  '舾装码头登船通道着装识别机-CAM04',
  '危险品库防爆防烟AI摄像机-CAM05',
  '主干道吸烟与玩手机识别抓拍机-CAM06'
];

// 区域与策略类型动态联动接口
export interface AreaOptionConfig {
  areaType: string;
  targets: string[];
}

/**
 * 策略类型对应区域选项动态联动数据字典
 * 规则 1：只有第二种类型告警（人员行为与定位管控类）才有厂区作业面、有限空间、电子围栏告警这些区域范围选择
 * 规则 2：去掉船舶机舱动力区相关的区域范围选项
 * 规则 3：智能标签状态类不需要选择区域范围（配置为空数组）
 */
export const POLICY_TYPE_AREA_MAP: Record<string, AreaOptionConfig[]> = {
  // 1. 环境感知与安防类：仅对应专属感知设备
  '气体告警': [
    { areaType: '气体探测器', targets: YARD_GAS_DETECTORS }
  ],
  '烟感告警': [
    { areaType: '烟雾报警器', targets: YARD_SMOKE_DETECTORS }
  ],
  '烟雾告警': [
    { areaType: '烟雾报警器', targets: YARD_SMOKE_DETECTORS }
  ],

  // 2. 人员行为与定位管控类
  '人员禁入': [
    { areaType: '电子围栏', targets: YARD_ELECTRONIC_FENCES },
    { areaType: '作业面', targets: YARD_WORKFACES },
    { areaType: '有限空间', targets: MOCK_PROJECTS.map(p => p.name) },
    { areaType: '主基站', targets: YARD_BASE_STATIONS }
  ],
  '人数超员': [
    { areaType: '作业面', targets: YARD_WORKFACES },
    { areaType: '有限空间', targets: MOCK_PROJECTS.map(p => p.name) },
    { areaType: '电子围栏', targets: YARD_ELECTRONIC_FENCES }
  ],
  '安全员/监护人脱岗': [
    { areaType: '有限空间', targets: MOCK_PROJECTS.map(p => p.name) }
  ],
  '安全员脱岗告警': [
    { areaType: '有限空间', targets: MOCK_PROJECTS.map(p => p.name) }
  ],
  '连续长时间工作/异常停留': [
    { areaType: '有限空间', targets: MOCK_PROJECTS.map(p => p.name) }
  ],
  '异常停留': [
    { areaType: '有限空间', targets: MOCK_PROJECTS.map(p => p.name) }
  ],

  // 3. 智能标签状态类：明确不需要选择区域范围（空数组，界面不渲染区域选择项）
  '标签脱落告警': [],
  '标签低电告警': [],
  '标签离线告警': [],

  // 4. AI 智能视觉分析类：仅对应AI抓拍摄像头
  '安全帽配戴': [
    { areaType: '摄像头', targets: YARD_AI_CAMERAS }
  ],
  '安全帽脱落': [
    { areaType: '摄像头', targets: YARD_AI_CAMERAS }
  ],
  '厂区吸烟': [
    { areaType: '摄像头', targets: YARD_AI_CAMERAS }
  ],
  '厂区玩手机': [
    { areaType: '摄像头', targets: YARD_AI_CAMERAS }
  ]
};

// 策略条件联动规则配置接口
export interface PolicyConditionConfig {
  conditionTypes: string[];
  operators: string[];
  defaultValue: number;
  unit: string;
  helpText: string;
  isTimeRangeOnly?: boolean;
}

// 策略条件动态联动字典
export const POLICY_CONDITION_CONFIGS: Record<string, PolicyConditionConfig> = {
  '气体告警': {
    conditionTypes: [],
    operators: [],
    defaultValue: 0,
    unit: '',
    helpText: '由气体探测器设备自身浓度阈值自动触发告警，无需额外设置策略条件'
  },
  '烟感告警': {
    conditionTypes: [],
    operators: [],
    defaultValue: 0,
    unit: '',
    helpText: '由烟雾报警器设备自身火情探测阈值自动触发告警，无需额外设置策略条件'
  },
  '烟雾告警': {
    conditionTypes: [],
    operators: [],
    defaultValue: 0,
    unit: '',
    helpText: '由烟雾报警器设备自身火情探测阈值自动触发告警，无需额外设置策略条件'
  },
  '人员禁入': {
    conditionTypes: ['告警时段'],
    operators: ['处于时段'],
    defaultValue: 1,
    unit: '时段',
    isTimeRangeOnly: true,
    helpText: '电子围栏、有限空间、作业面及主基站区域均按所设告警时段触发人员禁入告警'
  },
  '人数超员': {
    conditionTypes: ['持续时长'],
    operators: ['大于等于', '大于'],
    defaultValue: 5,
    unit: '分钟',
    helpText: '超出区域核定人数并持续达到设定时长后触发超员告警'
  },
  '安全员/监护人脱岗': {
    conditionTypes: ['脱岗离岗时长'],
    operators: ['大于等于', '大于'],
    defaultValue: 10,
    unit: '分钟',
    helpText: '有限空间作业期间，作业票关联的安全监护人员离开监护范围超过设定脱岗离岗时长'
  },
  '安全员脱岗告警': {
    conditionTypes: ['脱岗离岗时长'],
    operators: ['大于等于', '大于'],
    defaultValue: 10,
    unit: '分钟',
    helpText: '有限空间作业期间，作业票关联的安全监护人员离开监护范围超过设定脱岗离岗时长'
  },
  '连续长时间工作/异常停留': {
    conditionTypes: ['同一区域停留时长', '静止不活动时长(晕厥/受困预警)'],
    operators: ['大于等于', '大于'],
    defaultValue: 120,
    unit: '分钟',
    helpText: '有限空间内作业票关联人员滞留超时，或定位标签无位移可能发生意外'
  },
  '异常停留': {
    conditionTypes: ['同一区域停留时长', '静止不活动时长(晕厥/受困预警)'],
    operators: ['大于等于', '大于'],
    defaultValue: 120,
    unit: '分钟',
    helpText: '有限空间内作业票关联人员滞留超时，或定位标签无位移可能发生意外'
  },
  '标签脱落告警': {
    conditionTypes: [],
    operators: [],
    defaultValue: 0,
    unit: '',
    helpText: '标签防拆触点弹开即触发告警，无需设置人员范围及策略条件'
  },
  '标签低电告警': {
    conditionTypes: [],
    operators: [],
    defaultValue: 0,
    unit: '',
    helpText: '标签电量低于系统安全阈值即触发告警，无需设置人员范围及策略条件'
  },
  '标签离线告警': {
    conditionTypes: ['连接失联时长'],
    operators: ['大于等于', '大于'],
    defaultValue: 2,
    unit: '小时',
    helpText: '基站连续未收到标签心跳信号达到设定失联时长(小时)后触发告警'
  },
  '安全帽配戴': {
    conditionTypes: ['未配戴安全帽违规检测数', '未戴安全帽持续帧数'],
    operators: ['大于等于', '大于'],
    defaultValue: 1,
    unit: '个',
    helpText: 'AI视觉摄像头在受控区域内识别到未按规定配戴安全帽行为'
  },
  '安全帽脱落': {
    conditionTypes: ['未配戴安全帽违规检测数', '未戴安全帽持续帧数'],
    operators: ['大于等于', '大于'],
    defaultValue: 1,
    unit: '个',
    helpText: 'AI视觉摄像头在受控区域内识别到未按规定配戴安全帽行为'
  },
  '厂区吸烟': {
    conditionTypes: ['吸烟违规行为识别数', '吸烟持续识别次数'],
    operators: ['大于等于', '大于'],
    defaultValue: 1,
    unit: '次',
    helpText: 'AI视觉算法在禁烟区、涂装车间或船舶作业面识别到吸烟点火行为'
  },
  '厂区玩手机': {
    conditionTypes: ['低头玩手机持续时长', '违规玩手机识别次数'],
    operators: ['大于等于', '大于'],
    defaultValue: 2,
    unit: '分钟',
    helpText: 'AI视觉算法识别在临边、吊装警戒区或高危作业面玩手机行为'
  }
};

// 历史兼容类型归一化映射（含已删除的“人员进入”迁移至“人员禁入”）
export const POLICY_TYPE_ALIAS_MAP: Record<string, string> = {
  '人员进入': '人员禁入',
  '烟雾告警': '烟感告警',
  '安全员脱岗告警': '安全员/监护人脱岗',
  '异常停留': '连续长时间工作/异常停留',
  '安全帽脱落': '安全帽配戴'
};

// 获取今天的日期字符串 YYYYMMDD
export function getTodayDateStr(date: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}`;
}

// 策略单条条件项定义（支持多条件组合与告警时段）
export interface PolicyConditionItem {
  id: string;
  type: string;
  operator: string;
  value: number;
  unit: string;
  timeStart?: string;
  timeEnd?: string;
}

