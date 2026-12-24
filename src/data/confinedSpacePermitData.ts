/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * 福建东南造船有限公司 - 有限空间作业安全管理数据中心
 * 依据：《福建东南造船有限公司 有限空间作业安全管理规定》及《有限空间作业审批表》
 */

import { WorkfaceRecord, getStoredWorkfaces } from './workfaceData';
import { MOCK_PROJECTS, getStoredProjects, getEquivalentProjectIds } from './mockProjects';
import type { CreatedProjectData } from '@/src/components/views/CreateProjectModal';

// 作业等级: 一级有限空间作业 (最高级) | 二级有限空间作业
export type ConfinedSpaceLevel = 'level_1' | 'level_2';

// 存在以下特定危险作业
export interface SpecificOperationFlags {
  gasCutting: boolean;      // 气割明火作业
  manualArcWelding: boolean;// 手工电弧焊
  co2Welding: boolean;      // CO2气体保护焊
  argonArcWelding: boolean; // 氩弧焊
  coating: boolean;         // 涂装作业
}

// 危险有害因素辨识
export interface HazardIdentification {
  hypoxia: boolean;         // 缺氧 (<19.5%)
  gasAccumulation: boolean; // 气体聚集
  naturalGas: boolean;      // 天然气
  coatingExhaust: boolean;  // 涂装废气
  o2Abnormal: boolean;      // O2 异常
  h2s: boolean;             // H2S
  co: boolean;              // CO
  co2: boolean;             // CO2
  dust: boolean;            // 粉尘
  otherHazards: string;     // 其他危险因素
}

// 8 项主要安全措施核验 (审批表原件对应)
export interface ConfinedSafetyMeasures {
  instrumentReliable: boolean;     // 1. 测定用仪器准确可靠性
  gasDustQualified: boolean;       // 2. 气体及粉尘检测合格
  ventilationGood: boolean;        // 3. 通风设备、通风排气良好
  hatchBoardHung: boolean;         // 4. 施工舱口挂牌 (挂"舱内有人施工"标识牌)
  lightingElectricityGood: boolean;// 5. 照明设施、用电完好 (36V及以下或防爆隔离电源)
  ppeProvided: boolean;            // 6. 配备个人防护用品及防毒用具 (正压送风大头帽/防尘口罩等)
  toolsIntact: boolean;            // 7. 施工工具完好 (绝缘良好无破损, 橡胶软管符合GB/T2550-2016)
  guardianInPlace: boolean;        // 8. 监护到位 (一级有限空间必须达到"一舱一人专职监护")
}

export const SAFETY_MEASURE_ITEMS: ReadonlyArray<{
  key: keyof ConfinedSafetyMeasures;
  label: string;
}> = [
  { key: 'instrumentReliable', label: '1. 测定用仪器准确可靠性' },
  { key: 'gasDustQualified', label: '2. 气体及粉尘检测合格' },
  { key: 'ventilationGood', label: '3. 通风设备、通风排气良好' },
  { key: 'hatchBoardHung', label: '4. 施工舱口挂牌 (挂“舱内有人施工”牌)' },
  { key: 'lightingElectricityGood', label: '5. 照明设施、用电完好 (36V隔离电源)' },
  { key: 'ppeProvided', label: '6. 配备个人防护用品及防毒用具' },
  { key: 'toolsIntact', label: '7. 施工工具完好 (橡胶管卡箍紧固)' },
  { key: 'guardianInPlace', label: '8. 监护到位 (一舱一人专职全过程)' }
];

// 气体检测多角色执行选项（拆分后支持多角色按职责执行检测并录入明细表）
export const GAS_TESTER_ROLES: ReadonlyArray<{
  value: string;
  label: string;
  desc: string;
}> = [
  { value: '专职气体检测员', label: '专职气体检测员', desc: '持证气体检测专员（初始多点/复测）' },
  { value: '现场安全员', label: '现场安全员', desc: '安环部/分厂当班安全员复核检测' },
  { value: '专职监护人', label: '专职监护人', desc: '舱口监护员2小时动态巡检复测' },
  { value: '作业班组长/施工负责人', label: '作业班组长/施工负责人', desc: '作业前及过程班组自检' },
  { value: '安环部巡检员', label: '安环部巡检员', desc: '安环部专项抽检及合规复验' }
];

// 单次气体检测记录条目
export interface GasCheckRecordItem {
  id: string;
  cabinName: string;            // 舱室名称 / 检测部位 (如 上层点、中层点、下层点、进出口近端点、远端点)
  combustibleGasLel: number;    // 可燃气体 %LEL (动火<=1%LEL, 涂装<=10%LEL, 其他<=5%LEL)
  o2Percent: number;            // O2 % (19.5% - 23.5%)
  h2sPpm: number;               // H2S ppm (<= 6 ppm)
  coPpm: number;                // CO ppm (<= 15 ppm)
  testerName: string;           // 检测人员姓名
  testerRole?: string;          // 检测执行角色 (支持多角色执行)
  testTime: string;             // 检测时间 (日 时 分)
  conclusion: 'qualified' | 'unqualified'; // 检测结论: 合格 / 不合格
  instrumentNo: string;         // 仪器编号
  checkType: 'initial' | 'routine' | 'after_interruption'; // 初始检测 | 过程定时(2h) | 中断30min后重检
}

// 审批流节点
export interface ApprovalStepItem {
  roleName: string;             // 审批/抄送角色
  stepType?: 'approval' | 'cc'; // 节点类型: approval(审批节点，默认) | cc(抄送节点，不阻塞审批，通过后自动抄送)
  approverName: string;         // 实际签署人（待审未指定时为空，签批后落人回填）
  approverUserId?: number | string;  // 实际签署系统用户ID
  approverUsername?: string;         // 实际签署系统账号名
  approverEmpId?: string;            // 实际签署人员档案 empID
  approverEmpCode?: string;          // 实际签署人员工号
  approverDeptName?: string;         // 实际签署人员所属部门
  approverPostName?: string;         // 实际签署人员岗位/工种
  approverScope?: string;       // 受理部门/岗位范围说明（待审未定人时展示）
  ccRecipients?: Array<{
    userId: number | string;
    userName: string;
    empId: string;
    empCode: string;
    empName: string;
    deptName: string;
  }>;
  status: 'pending' | 'approved' | 'rejected' | 'skipped';
  comment?: string;             // 审批意见 / 抄送说明
  time?: string;                // 审批/抄送时间
  signatureUrl?: string;        // 电子签名标记
  checkedItems?: string[];      // 勾选核验的合规要点清单
  rejectReason?: string;        // 驳回整改原因 (若被驳回)
  isCountersign?: boolean;      // 是否为加签节点
  countersignPosition?: 'before' | 'after'; // 加签位置（前加签 / 后加签）
  countersignBy?: string;       // 发起加签的操作人
  transferredFrom?: string;     // 转审原负责人/岗位
  transferredTo?: string;       // 转审目标审批人
}

// 审批历史记录条目（完整留痕：提审 -> 通过/驳回/拒绝/转审/加签/撤回 -> 修改重提 -> 报验 -> 验收/退回/作废）
export type ApprovalHistoryAction =
  | 'draft_saved'         // 保存草稿
  | 'submitted'           // 发起申请提交
  | 'resubmitted'         // 修改后重新提交审批
  | 'approved'            // 审批通过
  | 'rejected'            // 审批驳回（可修改重提）
  | 'approval_revoked'    // 审批人撤销审批（退回本节点重新审批）
  | 'refused'             // 审批拒绝（流程彻底终结）
  | 'withdrawn'           // 发起人撤回
  | 'transferred'         // 转审
  | 'countersigned'       // 加签
  | 'reported_completion' // 发起人完工报验
  | 'withdrawn_acceptance'// 发起人撤回报验
  | 'acceptance_returned' // 验收退回至已通过
  | 'accepted'            // 确认验收（闭环）
  | 'cancelled'           // 发起人作废
  | 'forced_stop'         // 安全/管理方强制中止（作废）
  | 'cc';                 // 系统自动抄送

export interface ApprovalHistoryItem {
  id: string;
  round?: number;              // 审批轮次 (第1轮 / 第2轮...)
  action: ApprovalHistoryAction;
  roleName: string;            // 环节/岗位名称
  operatorName: string;        // 提交人 / 审批人 / 驳回人
  operatorUserId?: number | string;
  operatorUsername?: string;
  operatorEmpId?: string;
  operatorEmpCode?: string;
  operatorDeptName?: string;
  time: string;                // 操作/审批时间
  comment?: string;            // 审批意见 / 整改修改说明 / 抄送说明
  rejectReason?: string;       // 驳回/拒绝/退回/作废原因
}

// 各级审批责任角色标准核查清单与常用批复语 (依据《东南造船有限空间作业安全管理规定》第七至十八条)
export const ROLE_APPROVAL_CONFIGS: Record<string, {
  approverScope: string;
  checklist: string[];
  commonPhrases: string[];
}> = {
  '作业部门负责人': {
    approverScope: '申请作业分厂/部门 · 当班负责人（任一授权人可审）',
    checklist: [
      '机械强制通风已落实（正常≥10分钟，长期封闭≥20分钟）',
      '现场施工工具绝缘、气管符合标准，符合防爆要求',
      '已对入舱人员完成进舱安全技术交底，熟悉逃生通道',
      '入舱作业人数严格控制在核定定员（≤9人）限制内',
      '施工照明设施采用安全电压（36V及以下或防爆隔离电源）'
    ],
    commonPhrases: [
      '现场技术交底完备，通风措施已落实，同意作业。',
      '施工工具绝缘良好，已核实人员名单，准予按规程作业。',
      '要求动火期间保持持续机械轴流风机排风，严守9人上限。'
    ]
  },
  '安全环保部区域安全员': {
    approverScope: '安全环保部 · 当班区域安全员（持证任一可审）',
    checklist: [
      '专职检测员在作业前30分钟内完成气体检测，各项指标达标',
      '已落实“一舱一人专职监护”，监护人员已持证到岗且严禁脱岗',
      '舱口已按规定悬挂“舱内有人施工”醒目标牌',
      '防毒面具、长管送风呼吸器、防坠应急绳索等PPE配备齐备',
      '作业区域无易燃易爆杂物积聚，消防灭火器材充足有效'
    ],
    commonPhrases: [
      '现场气体检测已复核达标，一舱一人监护到岗，同意开工。',
      '舱口标牌已挂，安全通道畅通，符合安全管理规定。',
      '注意保持下舱通风，作业期间严密监护，每2小时按时复测。'
    ]
  },
  '安全环保部负责人': {
    approverScope: '安全环保部 · 部门负责人 / 值班领导',
    checklist: [
      '一级高危有限空间（特涂/狭小焊接）专项施工方案审查合格',
      '应急救援预案及医疗救援通道全面就绪，应急器材完备',
      '动火作业票与有限空间审批手续双重核验一致',
      '各级安全责任人到岗履职，风险源辨识充分无遗漏'
    ],
    commonPhrases: [
      '一级有限空间风险辨识充分，安全防护方案完备，准予作业。',
      '特涂高危作业严格执行通风防爆规程，专职监护到岗履职。',
      '落实防毒防燃爆专项措施，批准一级有限空间作业许可。'
    ]
  },
  '生产管理部项目经理': {
    approverScope: '生产管理部 · 造船项目经理（任一授权人可审）',
    checklist: [
      '船舶该区域无上下垂直交叉动火/喷涂冲突，工序衔接安全隔绝',
      '现场物联感知设备与通信对讲联锁正常，撤离通道通畅',
      '施工时间严格控制在批准的24小时作业有效窗口内'
    ],
    commonPhrases: [
      '工序交接无交叉冲突，施工窗口期核准，同意入舱。',
      '船舶建造工序协调完毕，周围拉设警戒带，准予施工。',
      '批准该舱室计划工期，严格遵守24小时时效。'
    ]
  },
  '生产管理部负责人': {
    approverScope: '生产管理部 · 部门负责人 / 值班领导',
    checklist: [
      '分厂与劳务队作业界面划分清晰，全员清点制度落实',
      '船舶整体建造消防值班与通风管系保障就绪'
    ],
    commonPhrases: [
      '建造工序全面协同，安全资源保障到位，同意批准。',
      '核准生产计划与安全配合方案，准予开工。'
    ]
  },
  '公司主要负责人 (总经理)': {
    approverScope: '公司安委会 · 主要负责人 / 授权签发人',
    checklist: [
      '一级重大有限空间作业各级会审程序完整，签字手续合规',
      '公司级应急值守机制激活，现场具备本质安全开工条件'
    ],
    commonPhrases: [
      '批准一级有限空间作业许可，严格执行24小时有效时效。',
      '同意特种高危舱室施工作业，督促专职人员全过程在岗监护。',
      '签发作业指令，牢记“先通风、再检测、后作业”铁律。'
    ]
  }
};

// 一级有限空间：4级审批（作业部门负责人 -> 安全环保部区域安全员 -> 安全环保部负责人 -> 生产管理部项目经理）
// 二级有限空间：1级审批（作业部门负责人）+ 自动抄送第二审批人（安全环保部区域安全员）
export function buildApprovalStepsForLevel(level: ConfinedSpaceLevel): ApprovalStepItem[] {
  if (level === 'level_1') {
    const roles = [
      '作业部门负责人',
      '安全环保部区域安全员',
      '安全环保部负责人',
      '生产管理部项目经理'
    ];
    return roles.map(roleName => ({
      roleName,
      stepType: 'approval' as const,
      approverName: '',
      approverScope: ROLE_APPROVAL_CONFIGS[roleName]?.approverScope || '待岗位授权人受理',
      status: 'pending' as const
    }));
  }

  return [
    {
      roleName: '作业部门负责人',
      stepType: 'approval',
      approverName: '',
      approverScope: ROLE_APPROVAL_CONFIGS['作业部门负责人']?.approverScope || '待岗位授权人受理',
      status: 'pending'
    },
    {
      roleName: '安全环保部区域安全员',
      stepType: 'cc',
      approverName: '',
      approverScope: ROLE_APPROVAL_CONFIGS['安全环保部区域安全员']?.approverScope || '安全环保部 · 当班区域安全员（审批通过后自动抄送）',
      status: 'pending'
    }
  ];
}

// 有限空间作业全生命周期状态 (严格对应单据状态机与权限矩阵)
export type ConfinedPermitStatus =
  | 'draft'               // 草稿
  | 'pending_approval'    // 审批中
  | 'rejected'            // 已驳回
  | 'withdrawn'           // 已撤回
  | 'approved'            // 历史兼容：审批通过 (映射到已通过)
  | 'working'             // 已通过
  | 'pending_acceptance'  // 历史兼容：待验收 (映射到已通过)
  | 'suspended'           // 历史兼容：作业中断
  | 'completed'           // 已验收（已关闭）
  | 'refused'             // 历史兼容：已拒绝（已下线状态）
  | 'cancelled';          // 已作废

// 完整的有限空间作业审批表实体
export interface ConfinedSpacePermit {
  id: string;
  permitNo: string;               // 审批表单号 (如 YXKJ-2026-1111-001)
  
  // 关联已生成的有限空间作业面 (一票一有限空间)
  confinedSpaceId: string;        // 关联有限空间作业面 ID (如 WF-2026-001)
  confinedSpaceIds?: string[];    // 兼容历史字段，仅包含唯一有限空间作业面 ID
  confinedSpaceName: string;      // 舱位/作业面名称
  confinedSpaceCode: string;      // 舱位代码
  
  // 船舶及位置
  projectId: string;              // 船舶项目 ID
  projectName: string;            // 船舶工程名称
  modelLevelName: string;         // 楼层分层/甲板位置 (如 中舱货油/货舱层)
  dockingArea: string;            // 船台/码头位置
  
  // 申请基本信息 (审批表原件)
  applicant: string;              // 申请人
  applicantPhone: string;         // 申请人电话
  applicantUserId?: number | string; // 发起人系统用户ID
  applicantUsername?: string;     // 发起人登录账号
  applicantEmpId?: string;        // 申请人人员档案 empID (用于同人回避与实名溯源)
  applicantEmpCode?: string;      // 申请人工号
  applicantDeptId?: string;       // 申请部门/班组 ID (用于部门负责人精准路由)
  department: string;             // 申请部门 / 施工班组
  applyDate: string;              // 申请时间 (年月日)
  
  level: ConfinedSpaceLevel;      // 作业等级: 一级 / 二级
  levelReason: string;            // 等级判定原因
  
  guardian: string;               // 监护人 (一级必须达到"一舱一人专职监护")
  guardianPhone: string;          // 监护人联系方式
  guardianEmpId?: string;         // 监护人人员档案 empID
  
  workStartTime: string;          // 作业开始时间 (月日时分始)
  workEndTime: string;            // 作业结束时间 (月日时分止，有效时间为24小时)
  
  // 存在以下作业 (多选)
  hasSpecialOperations: boolean;
  specialOperations: SpecificOperationFlags;
  
  // 作业具体内容
  workContent: string;
  
  // 作业人员及人数
  workers: string[];              // 入舱作业人员名单
  workerEmpIds?: string[];        // 入舱作业人员 empID 列表（用于同人回避与实名核验）
  workerCount: number;            // 申请作业人数 (危险有限空间入舱原则上不得多于9人)
  capacityLimit: number;          // 舱室核定定员上限
  
  // 危险有害因素辨识
  hazardIdentification: HazardIdentification;
  
  // 主要安全措施是否到位 (8项)
  safetyMeasures: ConfinedSafetyMeasures;
  
  // 通风置换记录
  ventilationMinutes: number;     // 机械强制通风分钟数 (正常>=10min, 长期封闭>=20min)
  ventilationStatus: 'continuous_running' | 'completed' | 'not_started';
  
  // 气体检测数据记录表 (作业前30min内 + 过程定时复测)
  gasChecks: GasCheckRecordItem[];
  
  // 审批流程节点 (依据东南造船规定)
  // 二级: 作业部门负责人(1级审批) -> 自动抄送安环部区域安全员
  // 一级: 作业部门负责人 -> 安环部区域安全员 -> 安环部负责人 -> 生产管理部项目经理 (4级审批)
  approvalSteps: ApprovalStepItem[];

  // 完整审批往来历史记录（含驳回、修改后重提、复审通过等全过程留痕）
  approvalHistory?: ApprovalHistoryItem[];
  
  // 状态与中后记录
  status: ConfinedPermitStatus;
  
  // 作业中状态跟踪
  isBoardHung: boolean;           // 是否已在舱口悬挂"舱内有人施工"标识牌
  enteredWorkerCount: number;     // 实时在舱人数 (通过定位标签核实)
  lastRoutineCheckTime?: string;  // 上次定时巡检时间 (超过2小时告警)
  interruptionMinutes: number;    // 中断时长 (超过30分钟需重新通风、重新检测)
  
  // 施工完成与闭环验收
  closeConfirmation?: {
    confirmerName: string;        // 确认人
    confirmTime: string;          // 确认时间 (日 时 分)
    toolsCleared: boolean;        // 施工工具、附具已全部清理出舱
    cablesPipesRemoved: boolean;  // 电缆、气管、焊割软管已带出舱外并断开
    fireExtinguished: boolean;    // 火种已彻底清查消灭，做到场清料净
    personnelCleared: boolean;    // 舱内人员已全部撤出并核对清点无误 (杜绝封舱隔绝危险)
    boardRemoved: boolean;        // 施工标识牌已取走
    acceptanceNote?: string;      // 验收说明
    signatureText: string;        // 验收签字
    archiveType: '三联归档完成 (白:申请部门 / 红:安环部 / 蓝:劳务公司)';
  };

  // 状态机流转扩展留痕字段
  completionReport?: {
    reporterName: string;
    reportTime: string;
    note?: string;
  };
  acceptanceReturnReason?: string;
  withdrawInfo?: {
    reason?: string;
    operatorName: string;
    time: string;
  };
  refusalInfo?: {
    reason: string;
    operatorName: string;
    roleName: string;
    time: string;
  };
  cancellationInfo?: {
    reason: string;
    operatorName: string;
    roleType: 'initiator' | 'approver';
    time: string;
    fromStatus: ConfinedPermitStatus;
    isForced?: boolean;
  };
  countdownEndTime?: string;

  createdAt: string;
  updatedAt: string;
}

const STORAGE_KEY = 'southeast_confined_space_permits_v6';
const LEGACY_STORAGE_KEY_V5 = 'southeast_confined_space_permits_v5';
const LEGACY_STORAGE_KEY_V4 = 'southeast_confined_space_permits_v4';
const LEGACY_STORAGE_KEY_V3 = 'southeast_confined_space_permits_v3';

// 初始种子数据：真实映射系统已有的有限空间作业面
export const INITIAL_CONFINED_PERMITS: ConfinedSpacePermit[] = [
  {
    id: 'CSP-20261112-006',
    permitNo: 'YXKJ-2026-1112-001',
    confinedSpaceId: 'WF-2026-002',
    confinedSpaceName: '10#箱位导轨架垂直吊装作业面',
    confinedSpaceCode: 'WF-BOX-02',
    projectId: 'PRJ-2026-BOX12',
    projectName: '24,000 TEU 超大型集装箱船',
    modelLevelName: '甲板层',
    dockingArea: '马尾造船厂 6号船台（平船台）',
    applicant: '王敏',
    applicantPhone: '13866778899',
    department: '总装分厂-导轨精密装配组',
    applyDate: '2026-11-12',
    level: 'level_2',
    levelReason: '箱位导轨架深仓基座手工电弧焊锁紧及激光标定，空间受限且伴随电焊烟尘，属二级有限空间作业',
    guardian: '李建明 (专职安全监护员)',
    guardianPhone: '13812345602',
    workStartTime: '2026-11-12 13:30',
    workEndTime: '2026-11-13 13:30',
    hasSpecialOperations: true,
    specialOperations: {
      gasCutting: false,
      manualArcWelding: true,
      co2Welding: true,
      argonArcWelding: false,
      coating: false
    },
    workContent: '10#箱位底部导轨架锁紧肘板 CO2 气体保护焊及基准线激光复测作业。',
    workers: ['王敏', '何海林', '丁志远', '陈国平'],
    workerCount: 4,
    capacityLimit: 10,
    hazardIdentification: {
      hypoxia: true,
      gasAccumulation: true,
      naturalGas: false,
      coatingExhaust: false,
      o2Abnormal: false,
      h2s: false,
      co: true,
      co2: true,
      dust: true,
      otherHazards: 'CO2 气保焊易导致仓底二氧化碳局部富集及电焊烟尘积聚'
    },
    safetyMeasures: {
      instrumentReliable: true,
      gasDustQualified: true,
      ventilationGood: true,
      hatchBoardHung: true,
      lightingElectricityGood: true,
      ppeProvided: true,
      toolsIntact: true,
      guardianInPlace: true
    },
    ventilationMinutes: 25,
    ventilationStatus: 'continuous_running',
    gasChecks: [
      {
        id: 'GC-601',
        cabinName: '10#箱位底坑-上层通风口',
        combustibleGasLel: 0,
        o2Percent: 20.9,
        h2sPpm: 0,
        coPpm: 2,
        testerName: '李建明',
        testerRole: '现场安全员',
        testTime: '2026-11-12 13:05',
        conclusion: 'qualified',
        instrumentNo: 'DET-GAS-4IN1-016',
        checkType: 'initial'
      },
      {
        id: 'GC-602',
        cabinName: '10#箱位底坑-下层焊点区',
        combustibleGasLel: 0.2,
        o2Percent: 20.7,
        h2sPpm: 0,
        coPpm: 4,
        testerName: '李建明',
        testerRole: '现场安全员',
        testTime: '2026-11-12 13:12',
        conclusion: 'qualified',
        instrumentNo: 'DET-GAS-4IN1-016',
        checkType: 'initial'
      }
    ],
    approvalSteps: [
      { roleName: '作业部门负责人', stepType: 'approval', approverName: '', approverScope: '申请作业分厂/部门 · 当班负责人（任一授权人可审）', status: 'pending' },
      { roleName: '安全环保部区域安全员', stepType: 'cc', approverName: '', approverScope: '安全环保部 · 当班区域安全员（审批通过后自动抄送）', status: 'pending' }
    ],
    approvalHistory: [
      {
        id: 'AH-601',
        round: 1,
        action: 'submitted',
        roleName: '发起作业申请',
        operatorName: '王敏',
        time: '2026-11-12 11:40',
        comment: '提交10#箱位导轨架CO2气保焊二级有限空间作业申请。'
      },
      {
        id: 'AH-602',
        round: 1,
        action: 'rejected',
        roleName: '作业部门负责人',
        operatorName: '陈志强 (总装分厂主管)',
        time: '2026-11-12 12:05',
        rejectReason: '初始通风时间不足20分钟，且未补充仓底焊点区气体检测记录',
        comment: '驳回：请延长机械通风至25分钟以上并补录仓底焊点区气体实测数据后再重报。'
      },
      {
        id: 'AH-603',
        round: 2,
        action: 'resubmitted',
        roleName: '修改后重新提交审批',
        operatorName: '王敏',
        time: '2026-11-12 13:15',
        comment: '已落实25分钟持续强制通风，并由李建明完成上层通风口与下层焊点区双点检测合格后重新提交审批。'
      }
    ],
    status: 'pending_approval',
    isBoardHung: false,
    enteredWorkerCount: 0,
    interruptionMinutes: 0,
    createdAt: '2026-11-12 11:40:00',
    updatedAt: '2026-11-12 13:15:00'
  },
  {
    id: 'CSP-20261112-007',
    permitNo: 'YXKJ-2026-1112-002',
    confinedSpaceId: 'WF-2026-003',
    confinedSpaceName: '艉部主推进机舱管系装配面',
    confinedSpaceCode: 'WF-LNG-03',
    projectId: 'PRJ-2026-LNG01',
    projectName: '17.4万m³ 薄膜型大型LNG船 1号舰',
    modelLevelName: '机舱区',
    dockingArea: '东南造船厂 1号造船台',
    applicant: '许开明',
    applicantPhone: '13799881122',
    department: '动力分厂-管装一班',
    applyDate: '2026-11-12',
    level: 'level_1',
    levelReason: '双燃料主机底层密闭舱段高压燃气供气管系氩弧焊与气割调整，存在可燃气体集聚及狭小空间动火高风险',
    guardian: '孙志刚 (专职有限空间监护员)',
    guardianPhone: '13812345603',
    workStartTime: '2026-11-12 14:00',
    workEndTime: '2026-11-13 14:00',
    hasSpecialOperations: true,
    specialOperations: {
      gasCutting: true,
      manualArcWelding: false,
      co2Welding: false,
      argonArcWelding: true,
      coating: false
    },
    workContent: 'WinGD 双燃料主机底层进气单元支管气割修口及不锈钢管线氩弧打底焊接。',
    workers: ['许开明', '刘成才', '张宝林', '方宏博', '吴小峰'],
    workerCount: 5,
    capacityLimit: 15,
    hazardIdentification: {
      hypoxia: true,
      gasAccumulation: true,
      naturalGas: true,
      coatingExhaust: false,
      o2Abnormal: true,
      h2s: false,
      co: true,
      co2: false,
      dust: true,
      otherHazards: '双燃料舱段狭小底舱氩气下沉窒息与气割明火交叉风险'
    },
    safetyMeasures: {
      instrumentReliable: true,
      gasDustQualified: true,
      ventilationGood: true,
      hatchBoardHung: true,
      lightingElectricityGood: true,
      ppeProvided: true,
      toolsIntact: true,
      guardianInPlace: true
    },
    ventilationMinutes: 30,
    ventilationStatus: 'continuous_running',
    gasChecks: [
      {
        id: 'GC-701',
        cabinName: '机舱底层-燃气汇流排进风口',
        combustibleGasLel: 0,
        o2Percent: 20.9,
        h2sPpm: 0,
        coPpm: 3,
        testerName: '沈建华',
        testerRole: '专职气体检测员',
        testTime: '2026-11-12 13:32',
        conclusion: 'qualified',
        instrumentNo: 'DET-GAS-4IN1-021',
        checkType: 'initial'
      },
      {
        id: 'GC-702',
        cabinName: '机舱底层-艉部管弄深处点',
        combustibleGasLel: 0.4,
        o2Percent: 20.6,
        h2sPpm: 0,
        coPpm: 5,
        testerName: '沈建华',
        testerRole: '专职气体检测员',
        testTime: '2026-11-12 13:38',
        conclusion: 'qualified',
        instrumentNo: 'DET-GAS-4IN1-021',
        checkType: 'initial'
      }
    ],
    approvalSteps: [
      { roleName: '作业部门负责人', stepType: 'approval', approverName: '张德胜 (DN-8017)', approverUserId: 106, approverUsername: 'zhangds', approverEmpId: 'EMP-1017', approverEmpCode: 'DN-8017', approverScope: '申请作业分厂/部门 · 当班负责人（任一授权人可审）', status: 'approved', comment: '现场技术交底完备，通风措施已落实，同意作业。', time: '2026-11-12 13:45' },
      { roleName: '安全环保部区域安全员', stepType: 'approval', approverName: '', approverScope: '安全环保部 · 当班区域安全员（持证任一可审）', status: 'pending' },
      { roleName: '安全环保部负责人', stepType: 'approval', approverName: '', approverScope: '安全环保部 · 部门负责人 / 值班领导', status: 'pending' },
      { roleName: '生产管理部项目经理', stepType: 'approval', approverName: '', approverScope: '生产管理部 · 造船项目经理（任一授权人可审）', status: 'pending' }
    ],
    approvalHistory: [
      {
        id: 'AH-701',
        round: 1,
        action: 'submitted',
        roleName: '发起作业申请',
        operatorName: '许开明',
        time: '2026-11-12 10:20',
        comment: '提交艉部主推进机舱管系氩弧焊与气割一级有限空间作业申请。'
      },
      {
        id: 'AH-702',
        round: 1,
        action: 'approved',
        roleName: '作业部门负责人',
        operatorName: '赵工 (动力分厂主管)',
        time: '2026-11-12 10:35',
        comment: '管系班组资质核验无误，同意流转至安环部安全员复核。'
      },
      {
        id: 'AH-703',
        round: 1,
        action: 'rejected',
        roleName: '安全环保部区域安全员',
        operatorName: '林海波 (区域安全主管)',
        time: '2026-11-12 11:00',
        rejectReason: '缺少艉部管弄深处点气体复测数据，且氩弧焊惰性气体下沉防护交底记录不全',
        comment: '驳回：请补充底层艉部管弄深处点实测数据并完善专职监护人氩气窒息应急措施后再提交。'
      },
      {
        id: 'AH-704',
        round: 2,
        action: 'resubmitted',
        roleName: '修改后重新提交审批',
        operatorName: '许开明',
        time: '2026-11-12 13:30',
        comment: '已增设底层管弄轴流风机持续排风30分钟，补测深处点数据全部达标并补全防窒息专项交底，重新提交审批。'
      },
      {
        id: 'AH-705',
        round: 2,
        action: 'approved',
        roleName: '作业部门负责人',
        operatorName: '赵工 (动力分厂主管)',
        time: '2026-11-12 13:45',
        comment: '现场技术交底完备，通风措施已落实，同意作业。'
      }
    ],
    status: 'pending_approval',
    isBoardHung: false,
    enteredWorkerCount: 0,
    interruptionMinutes: 0,
    createdAt: '2026-11-12 10:20:00',
    updatedAt: '2026-11-12 13:45:00'
  },
  {
    id: 'CSP-20261112-008',
    permitNo: 'YXKJ-2026-1112-003',
    confinedSpaceId: 'WF-2026-005',
    confinedSpaceName: '1#货舱双层底压载密闭舱探伤面',
    confinedSpaceCode: 'WF-BULK-05',
    projectId: 'PRJ-2026-BULK04',
    projectName: '82,000 DWT 卡姆萨尔型散货船',
    modelLevelName: '底舱层',
    dockingArea: '马尾造船厂 2号船坞',
    applicant: '宋建国',
    applicantPhone: '13877665544',
    department: '质检分厂-射线超声探伤组',
    applyDate: '2026-11-12',
    level: 'level_1',
    levelReason: '双层底狭窄压载密闭舱无损探伤与局部补涂作业，曾出现微弱缺氧预警，需重新通风检测后从严会签审批',
    guardian: '韩伟 (专职安环监护员)',
    guardianPhone: '13812345605',
    workStartTime: '2026-11-12 15:00',
    workEndTime: '2026-11-13 15:00',
    hasSpecialOperations: true,
    specialOperations: {
      gasCutting: false,
      manualArcWelding: false,
      co2Welding: false,
      argonArcWelding: false,
      coating: true
    },
    workContent: '1#货舱双层底纵桁焊缝超声波无损复检及局部修补防锈漆涂刷作业。',
    workers: ['宋建国', '韩伟', '陈学文'],
    workerCount: 3,
    capacityLimit: 6,
    hazardIdentification: {
      hypoxia: true,
      gasAccumulation: true,
      naturalGas: false,
      coatingExhaust: true,
      o2Abnormal: true,
      h2s: false,
      co: false,
      co2: false,
      dust: false,
      otherHazards: '双层底内板单人孔进出受限，修补涂装挥发有机气体叠加缺氧风险'
    },
    safetyMeasures: {
      instrumentReliable: true,
      gasDustQualified: false,
      ventilationGood: true,
      hatchBoardHung: false,
      lightingElectricityGood: true,
      ppeProvided: true,
      toolsIntact: true,
      guardianInPlace: true
    },
    ventilationMinutes: 20,
    ventilationStatus: 'continuous_running',
    gasChecks: [],
    approvalSteps: [
      { roleName: '作业部门负责人', stepType: 'approval', approverName: '', approverScope: '申请作业分厂/部门 · 当班负责人（任一授权人可审）', status: 'pending' },
      { roleName: '安全环保部区域安全员', stepType: 'approval', approverName: '', approverScope: '安全环保部 · 当班区域安全员（持证任一可审）', status: 'pending' },
      { roleName: '安全环保部负责人', stepType: 'approval', approverName: '', approverScope: '安全环保部 · 部门负责人 / 值班领导', status: 'pending' },
      { roleName: '生产管理部项目经理', stepType: 'approval', approverName: '', approverScope: '生产管理部 · 造船项目经理（任一授权人可审）', status: 'pending' }
    ],
    approvalHistory: [
      {
        id: 'AH-801',
        round: 1,
        action: 'submitted',
        roleName: '发起作业申请',
        operatorName: '宋建国',
        time: '2026-11-12 13:10',
        comment: '提交1#货舱双层底压载密闭舱无损探伤与局部修补涂装作业申请。'
      },
      {
        id: 'AH-802',
        round: 1,
        action: 'rejected',
        roleName: '作业部门负责人',
        operatorName: '刘建军 (质检分厂主管)',
        time: '2026-11-12 13:35',
        rejectReason: '双层底单人孔受限舱室未明确防有机气体挥发应急撤离通道，且尚未录入最新气体检测结果',
        comment: '驳回：请补充舱内单人孔应急撤离及连续通风说明，并先完成气体检测录入后再重新提审。'
      },
      {
        id: 'AH-803',
        round: 2,
        action: 'resubmitted',
        roleName: '修改后重新提交审批',
        operatorName: '宋建国',
        time: '2026-11-12 14:10',
        comment: '已补充机械强制通风20分钟及修补涂装防毒面具/应急绳索措施，修改后重新提交审批。'
      }
    ],
    status: 'pending_approval',
    isBoardHung: false,
    enteredWorkerCount: 0,
    interruptionMinutes: 0,
    createdAt: '2026-11-12 13:10:00',
    updatedAt: '2026-11-12 14:10:00'
  },
  {
    id: 'CSP-20261111-001',
    permitNo: 'YXKJ-2026-1111-001',
    confinedSpaceId: 'WF-2026-001',
    confinedSpaceIds: ['WF-2026-001'],
    confinedSpaceName: '1#液货舱绝热合拢作业面',
    confinedSpaceCode: 'WF-LNG-01',
    projectId: 'PRJ-2026-LNG01',
    projectName: '17.4万m³ 薄膜型大型LNG船 1号舰',
    modelLevelName: '中舱货油/货舱层',
    dockingArea: '东南造船厂 1号造船台',
    applicant: '周晓峰',
    applicantPhone: '13812345678',
    department: '船体二分厂-绝热结构合拢班',
    applyDate: '2026-11-11',
    level: 'level_1',
    levelReason: 'LNG液化天然气密闭货舱，涉及大型特种绝热箱双面氩弧焊作业，存在窒息、有毒有害气体及狭小空间作业高风险',
    guardian: '周卫国 (持有专职有限空间监护证)',
    guardianPhone: '13812345601',
    workStartTime: '2026-11-11 08:30',
    workEndTime: '2026-11-12 08:30',
    hasSpecialOperations: true,
    specialOperations: {
      gasCutting: false,
      manualArcWelding: false,
      co2Welding: false,
      argonArcWelding: true,
      coating: false
    },
    workContent: '1号液货舱次屏蔽层绝热不锈钢薄膜板氩弧合拢对接焊接及渗透探伤前打磨除锈。',
    workers: ['赵宏', '钱大勇', '李强', '孙学文', '吴建军', '郑立明'],
    workerCount: 6,
    capacityLimit: 12,
    hazardIdentification: {
      hypoxia: true,
      gasAccumulation: true,
      naturalGas: false,
      coatingExhaust: false,
      o2Abnormal: true,
      h2s: false,
      co: true,
      co2: false,
      dust: true,
      otherHazards: '氩气保护焊易发生惰性气体下沉窒息风险'
    },
    safetyMeasures: {
      instrumentReliable: true,
      gasDustQualified: true,
      ventilationGood: true,
      hatchBoardHung: true,
      lightingElectricityGood: true,
      ppeProvided: true,
      toolsIntact: true,
      guardianInPlace: true
    },
    ventilationMinutes: 30,
    ventilationStatus: 'continuous_running',
    gasChecks: [
      {
        id: 'GC-01',
        cabinName: '1#液货舱-进出口上层点',
        combustibleGasLel: 0,
        o2Percent: 20.9,
        h2sPpm: 0,
        coPpm: 4,
        testerName: '郑立明',
        testerRole: '专职气体检测员',
        testTime: '2026-11-11 08:10',
        conclusion: 'qualified',
        instrumentNo: 'DET-GAS-4IN1-008',
        checkType: 'initial'
      },
      {
        id: 'GC-02',
        cabinName: '1#液货舱-底板绝热汇流下层点',
        combustibleGasLel: 0.5,
        o2Percent: 20.8,
        h2sPpm: 0.1,
        coPpm: 6,
        testerName: '郑立明',
        testerRole: '专职气体检测员',
        testTime: '2026-11-11 08:15',
        conclusion: 'qualified',
        instrumentNo: 'DET-GAS-4IN1-008',
        checkType: 'initial'
      },
      {
        id: 'GC-03',
        cabinName: '1#液货舱-艉部合拢远端点 (过程动态监测)',
        combustibleGasLel: 0.8,
        o2Percent: 20.7,
        h2sPpm: 0,
        coPpm: 8,
        testerName: '周卫国',
        testerRole: '专职监护人',
        testTime: '2026-11-11 10:15',
        conclusion: 'qualified',
        instrumentNo: 'DET-GAS-4IN1-008',
        checkType: 'routine'
      }
    ],
    approvalSteps: [
      { roleName: '作业部门负责人', stepType: 'approval', approverName: '张德胜 (DN-8017)', approverUserId: 106, approverUsername: 'zhangds', approverEmpId: 'EMP-1017', approverEmpCode: 'DN-8017', status: 'approved', comment: '安全交底完毕，作业人员证件齐全，同意作业。', time: '2026-11-11 08:00' },
      { roleName: '安全环保部区域安全员', stepType: 'approval', approverName: '黄潘增 (DN-8004)', approverUserId: 145, approverUsername: 'huangpz', approverEmpId: 'EMP-1004', approverEmpCode: 'DN-8004', status: 'approved', comment: '现场通风与气体检测已复验，符合规定。', time: '2026-11-11 08:10' },
      { roleName: '安全环保部负责人', stepType: 'approval', approverName: '李建峰 (DN-8016)', approverUserId: 147, approverUsername: 'lijf', approverEmpId: 'EMP-1016', approverEmpCode: 'DN-8016', status: 'approved', comment: '一级有限空间风险受控，一舱一人监护到位。', time: '2026-11-11 08:15' },
      { roleName: '生产管理部项目经理', stepType: 'approval', approverName: '杨培林 (DN-8011)', approverUserId: 102, approverUsername: 'yangpl', approverEmpId: 'EMP-1011', approverEmpCode: 'DN-8011', status: 'approved', comment: '工序交接无交叉冲突，批准一级有限空间作业入舱施工。', time: '2026-11-11 08:20' }
    ],
    approvalHistory: [
      {
        id: 'AH-101',
        round: 1,
        action: 'submitted',
        roleName: '发起作业申请',
        operatorName: '周晓峰',
        time: '2026-11-10 15:20',
        comment: '首次提交1#液货舱次屏蔽层绝热合拢一级有限空间作业申请。'
      },
      {
        id: 'AH-102',
        round: 1,
        action: 'approved',
        roleName: '作业部门负责人',
        operatorName: '陈志强 (总装二分厂厂长)',
        time: '2026-11-10 15:40',
        comment: '初审入舱班组名单与氩弧焊工种持证情况，同意流转。'
      },
      {
        id: 'AH-103',
        round: 1,
        action: 'rejected',
        roleName: '安全环保部区域安全员',
        operatorName: '林海波 (区域安全主管)',
        time: '2026-11-10 16:05',
        rejectReason: '底板绝热汇流区通风时长不足30分钟，且气体检测仅录入单点数据、未覆盖舱底死角',
        comment: '驳回：请对底板绝热汇流下层点补测确认合格，并将强制通风时长调整为30分钟以上后重新提交。'
      },
      {
        id: 'AH-104',
        round: 2,
        action: 'resubmitted',
        roleName: '修改后重新提交审批',
        operatorName: '周晓峰',
        time: '2026-11-11 07:45',
        comment: '已调整机械持续通风至30分钟，补充进出口上层点及底板绝热汇流下层点双点检测合格报告，修改后重新提审。'
      },
      {
        id: 'AH-105',
        round: 2,
        action: 'approved',
        roleName: '作业部门负责人',
        operatorName: '陈志强 (总装二分厂厂长)',
        time: '2026-11-11 08:00',
        comment: '安全交底完毕，作业人员证件齐全，同意作业。'
      },
      {
        id: 'AH-106',
        round: 2,
        action: 'approved',
        roleName: '安全环保部区域安全员',
        operatorName: '林海波 (区域安全主管)',
        time: '2026-11-11 08:10',
        comment: '现场通风与气体检测已复验，符合规定。'
      },
      {
        id: 'AH-107',
        round: 2,
        action: 'approved',
        roleName: '安全环保部负责人',
        operatorName: '张建国 (安环部部长)',
        time: '2026-11-11 08:15',
        comment: '一级有限空间风险受控，一舱一人监护到位。'
      },
      {
        id: 'AH-108',
        round: 2,
        action: 'approved',
        roleName: '生产管理部项目经理',
        operatorName: '王建国 (LNG建造经理)',
        time: '2026-11-11 08:20',
        comment: '工序交接无交叉冲突，批准一级有限空间作业入舱施工。'
      }
    ],
    status: 'working',
    isBoardHung: true,
    enteredWorkerCount: 6,
    lastRoutineCheckTime: '2026-11-11 10:15',
    interruptionMinutes: 0,
    createdAt: '2026-11-10 15:20:00',
    updatedAt: '2026-11-11 10:20:00'
  },
  {
    id: 'CSP-20261111-002',
    permitNo: 'YXKJ-2026-1111-002',
    confinedSpaceId: 'WF-2026-003',
    confinedSpaceName: '右舷双层底压载水舱清渣作业面',
    confinedSpaceCode: 'WF-VLOC-03',
    projectId: 'PRJ-2026-VLOC03',
    projectName: '30万吨 超大型矿砂船 (VLOC)',
    modelLevelName: '双层底舱/底舱层',
    dockingArea: '东南造船厂 2号大坞内',
    applicant: '李长青',
    applicantPhone: '13788776655',
    department: '外协工程一队-压载舱清理班',
    applyDate: '2026-11-11',
    level: 'level_2',
    levelReason: '双层底压载水舱内焊渣与积存杂物清理打磨，空间容积大于60m³，无化学品残留',
    guardian: '刘海明 (持证安全监护员)',
    guardianPhone: '13611228899',
    workStartTime: '2026-11-11 09:00',
    workEndTime: '2026-11-12 09:00',
    hasSpecialOperations: false,
    specialOperations: {
      gasCutting: false,
      manualArcWelding: false,
      co2Welding: false,
      argonArcWelding: false,
      coating: false
    },
    workContent: '双层底压载水舱焊渣吸尘清除、角钢加强筋毛刺打磨与水密封堵检查。',
    workers: ['刘海明', '何文斌', '宋立强', '张福山'],
    workerCount: 4,
    capacityLimit: 8,
    hazardIdentification: {
      hypoxia: true,
      gasAccumulation: true,
      naturalGas: false,
      coatingExhaust: false,
      o2Abnormal: false,
      h2s: false,
      co: false,
      co2: false,
      dust: true,
      otherHazards: '狭小人孔单向进出，打磨金属粉尘'
    },
    safetyMeasures: {
      instrumentReliable: true,
      gasDustQualified: true,
      ventilationGood: true,
      hatchBoardHung: true,
      lightingElectricityGood: true,
      ppeProvided: true,
      toolsIntact: true,
      guardianInPlace: true
    },
    ventilationMinutes: 20,
    ventilationStatus: 'continuous_running',
    gasChecks: [
      {
        id: 'GC-11',
        cabinName: '右舷双层底-进出人孔口',
        combustibleGasLel: 0,
        o2Percent: 20.9,
        h2sPpm: 0,
        coPpm: 2,
        testerName: '赵金水 (安监检测员)',
        testTime: '2026-11-11 08:45',
        conclusion: 'qualified',
        instrumentNo: 'DET-GAS-4IN1-012',
        checkType: 'initial'
      },
      {
        id: 'GC-12',
        cabinName: '右舷双层底-中段纵桁隔舱点',
        combustibleGasLel: 0,
        o2Percent: 20.8,
        h2sPpm: 0,
        coPpm: 3,
        testerName: '赵金水 (安监检测员)',
        testTime: '2026-11-11 08:50',
        conclusion: 'qualified',
        instrumentNo: 'DET-GAS-4IN1-012',
        checkType: 'initial'
      }
    ],
    approvalSteps: [
      { roleName: '作业部门负责人', stepType: 'approval', approverName: '张德胜 (DN-8017)', approverUserId: 106, approverUsername: 'zhangds', approverEmpId: 'EMP-1017', approverEmpCode: 'DN-8017', status: 'approved', comment: '清理方案与劳防用品已落实，准予二级有限空间作业入舱施工。', time: '2026-11-11 08:40' },
      {
        roleName: '安全环保部区域安全员',
        stepType: 'cc',
        approverName: '黄潘增(DN-8004)、林建国(DN-8000)',
        ccRecipients: [
          { userId: 145, userName: 'huangpz', empId: 'EMP-1004', empCode: 'DN-8004', empName: '黄潘增', deptName: '安环部 / 船坞码头安全督查巡检组' },
          { userId: 1, userName: 'admin', empId: 'EMP-1000', empCode: 'DN-8000', empName: '林建国', deptName: '东南船厂' }
        ],
        status: 'approved',
        comment: '审批已通过，系统已自动抄送安全环保部区域安全员知会。',
        time: '2026-11-11 08:40'
      }
    ],
    approvalHistory: [
      {
        id: 'AH-201',
        round: 1,
        action: 'submitted',
        roleName: '发起作业申请',
        operatorName: '李长青',
        time: '2026-11-11 08:20',
        comment: '提交右舷双层底压载水舱清渣打磨二级有限空间作业申请。'
      },
      {
        id: 'AH-202',
        round: 1,
        action: 'approved',
        roleName: '作业部门负责人',
        operatorName: '马建国 (涂装防腐工程长)',
        time: '2026-11-11 08:40',
        comment: '清理方案与劳防用品已落实，准予二级有限空间作业入舱施工。'
      },
      {
        id: 'AH-203',
        round: 1,
        action: 'cc',
        roleName: '安全环保部区域安全员',
        operatorName: '李建明 (船体安全员)',
        time: '2026-11-11 08:40',
        comment: '审批已通过，系统已自动抄送安全环保部区域安全员知会。'
      }
    ],
    status: 'working',
    isBoardHung: true,
    enteredWorkerCount: 4,
    lastRoutineCheckTime: '2026-11-11 09:00',
    interruptionMinutes: 0,
    createdAt: '2026-11-11 08:20:00',
    updatedAt: '2026-11-11 09:10:00'
  },
  {
    id: 'CSP-20261111-003',
    permitNo: 'YXKJ-2026-1111-003',
    confinedSpaceId: 'WF-2026-005',
    confinedSpaceName: '前沿压载深舱密闭特涂作业面',
    confinedSpaceCode: 'WF-LNG-05',
    projectId: 'PRJ-2026-LNG01',
    projectName: '17.4万m³ 薄膜型大型LNG船 1号舰',
    modelLevelName: '双层底舱/底舱层',
    dockingArea: '东南造船厂 1号造船台',
    applicant: '陆志明',
    applicantPhone: '13699887766',
    department: '海洋特涂防腐专业工程部',
    applyDate: '2026-11-11',
    level: 'level_1',
    levelReason: '密闭深舱进行大面积双组份特涂作业，存在高浓度VOC有机可燃溶剂与气体易积聚爆燃中毒风险',
    guardian: '韩冰 (专职涂装安环监护员)',
    guardianPhone: '13877665544',
    workStartTime: '2026-11-11 13:30',
    workEndTime: '2026-11-12 13:30',
    hasSpecialOperations: true,
    specialOperations: {
      gasCutting: false,
      manualArcWelding: false,
      co2Welding: false,
      argonArcWelding: false,
      coating: true
    },
    workContent: '前沿压载深舱内部结构双组份耐磨耐盐雾环氧无溶剂防腐底漆无气喷涂。',
    workers: ['陆志明', '王大江', '吴海涛', '陈有权'],
    workerCount: 4,
    capacityLimit: 6,
    hazardIdentification: {
      hypoxia: true,
      gasAccumulation: true,
      naturalGas: false,
      coatingExhaust: true,
      o2Abnormal: true,
      h2s: false,
      co: true,
      co2: false,
      dust: false,
      otherHazards: 'VOC挥发性有机溶剂积聚，遇静电易引爆'
    },
    safetyMeasures: {
      instrumentReliable: true,
      gasDustQualified: true,
      ventilationGood: true,
      hatchBoardHung: true,
      lightingElectricityGood: true,
      ppeProvided: true,
      toolsIntact: true,
      guardianInPlace: true
    },
    ventilationMinutes: 40,
    ventilationStatus: 'continuous_running',
    gasChecks: [
      {
        id: 'GC-21',
        cabinName: '前沿压载深舱-顶部排风口',
        combustibleGasLel: 1.5,
        o2Percent: 20.6,
        h2sPpm: 0,
        coPpm: 5,
        testerName: '沈立新 (防爆气体检验师)',
        testTime: '2026-11-11 11:20',
        conclusion: 'qualified',
        instrumentNo: 'DET-GAS-VOC-003',
        checkType: 'initial'
      }
    ],
    approvalSteps: [
      { roleName: '作业部门负责人', stepType: 'approval', approverName: '张志强 (DN-8003)', approverUserId: 103, approverUsername: 'zhangzq', approverEmpId: 'EMP-1003', approverEmpCode: 'DN-8003', status: 'approved', comment: '已落实长管送风大头帽防爆装备。', time: '2026-11-11 11:30' },
      { roleName: '安全环保部区域安全员', stepType: 'approval', approverName: '黄潘增 (DN-8004)', approverUserId: 145, approverUsername: 'huangpz', approverEmpId: 'EMP-1004', approverEmpCode: 'DN-8004', status: 'approved', comment: '通风抽风机防爆接地检测通过。', time: '2026-11-11 11:40' },
      { roleName: '安全环保部负责人', stepType: 'approval', approverName: '李建峰 (DN-8016)', approverUserId: 147, approverUsername: 'lijf', approverEmpId: 'EMP-1016', approverEmpCode: 'DN-8016', status: 'approved', comment: '严格执行涂装停工后连续机械通风不少于2小时。', time: '2026-11-11 11:45' },
      { roleName: '生产管理部项目经理', stepType: 'approval', approverName: '林建国 (DN-8000)', approverUserId: 1, approverUsername: 'admin', approverEmpId: 'EMP-1000', approverEmpCode: 'DN-8000', status: 'approved', comment: '周围15米拉设警戒带，禁止明火，批准特涂一级有限空间作业。', time: '2026-11-11 11:50' }
    ],
    approvalHistory: [
      {
        id: 'AH-301',
        round: 1,
        action: 'submitted',
        roleName: '发起作业申请',
        operatorName: '陆志明',
        time: '2026-11-11 09:20',
        comment: '提交前沿压载深舱无气喷涂一级有限空间作业申请。'
      },
      {
        id: 'AH-302',
        round: 1,
        action: 'approved',
        roleName: '作业部门负责人',
        operatorName: '马建国 (涂装工区长)',
        time: '2026-11-11 09:35',
        comment: '施工人员长管呼吸器配置齐全，初审通过。'
      },
      {
        id: 'AH-303',
        round: 1,
        action: 'approved',
        roleName: '安全环保部区域安全员',
        operatorName: '林海波 (安环工程师)',
        time: '2026-11-11 09:50',
        comment: '现场气体初测合格，同意提交安环部负责人会签。'
      },
      {
        id: 'AH-304',
        round: 1,
        action: 'rejected',
        roleName: '安全环保部负责人',
        operatorName: '张建国 (安环部长)',
        time: '2026-11-11 10:15',
        rejectReason: '深舱特涂抽风机防爆静电接地复验记录缺失，且停工后持续通风方案未写明最低时长',
        comment: '驳回：请补充防爆抽风机静电接地检测参数，并延长作业前通风至40分钟后重提。'
      },
      {
        id: 'AH-305',
        round: 2,
        action: 'resubmitted',
        roleName: '修改后重新提交审批',
        operatorName: '陆志明',
        time: '2026-11-11 11:10',
        comment: '已完成抽风机防爆静电接地联锁核验，作业前机械强制通风延长至40分钟并重新提交审批。'
      },
      {
        id: 'AH-306',
        round: 2,
        action: 'approved',
        roleName: '作业部门负责人',
        operatorName: '马建国 (涂装工区长)',
        time: '2026-11-11 11:30',
        comment: '已落实长管送风大头帽防爆装备。'
      },
      {
        id: 'AH-307',
        round: 2,
        action: 'approved',
        roleName: '安全环保部区域安全员',
        operatorName: '林海波 (安环工程师)',
        time: '2026-11-11 11:40',
        comment: '通风抽风机防爆接地检测通过。'
      },
      {
        id: 'AH-308',
        round: 2,
        action: 'approved',
        roleName: '安全环保部负责人',
        operatorName: '张建国 (安环部长)',
        time: '2026-11-11 11:45',
        comment: '严格执行涂装停工后连续机械通风不少于2小时。'
      },
      {
        id: 'AH-309',
        round: 2,
        action: 'approved',
        roleName: '生产管理部项目经理',
        operatorName: '王建国 (LNG经理)',
        time: '2026-11-11 11:50',
        comment: '周围15米拉设警戒带，禁止明火，批准特涂一级有限空间作业。'
      }
    ],
    status: 'approved',
    isBoardHung: false,
    enteredWorkerCount: 0,
    interruptionMinutes: 0,
    createdAt: '2026-11-11 09:20:00',
    updatedAt: '2026-11-11 12:00:00'
  },
  {
    id: 'CSP-20261111-004',
    permitNo: 'YXKJ-2026-1110-008',
    confinedSpaceId: 'WF-2026-004',
    confinedSpaceName: '主发电机辅机舱管系安装作业面',
    confinedSpaceCode: 'WF-AFR-04',
    projectId: 'PRJ-2026-AFR05',
    projectName: '11.5万吨 阿芙拉型原油轮',
    modelLevelName: '机舱动力区',
    dockingArea: '马尾造船厂 1号造船台',
    applicant: '黄勇',
    applicantPhone: '13866554433',
    department: '机电动力分厂-管系总装一班',
    applyDate: '2026-11-10',
    level: 'level_2',
    levelReason: '辅机舱狭小结构手工电弧焊及冷却水管系高压法兰对位，无易燃易爆有毒化学品',
    guardian: '魏忠仁 (值班机电安全员)',
    guardianPhone: '13933221100',
    workStartTime: '2026-11-10 08:30',
    workEndTime: '2026-11-11 08:30',
    hasSpecialOperations: true,
    specialOperations: {
      gasCutting: false,
      manualArcWelding: true,
      co2Welding: false,
      argonArcWelding: false,
      coating: false
    },
    workContent: '辅机舱循环水冷却主管法兰焊接与支吊架安装。',
    workers: ['黄勇', '谢建平', '吴海波'],
    workerCount: 3,
    capacityLimit: 8,
    hazardIdentification: {
      hypoxia: false,
      gasAccumulation: false,
      naturalGas: false,
      coatingExhaust: false,
      o2Abnormal: false,
      h2s: false,
      co: true,
      co2: false,
      dust: true,
      otherHazards: '电焊烟尘与触电风险'
    },
    safetyMeasures: {
      instrumentReliable: true,
      gasDustQualified: true,
      ventilationGood: true,
      hatchBoardHung: true,
      lightingElectricityGood: true,
      ppeProvided: true,
      toolsIntact: true,
      guardianInPlace: true
    },
    ventilationMinutes: 15,
    ventilationStatus: 'completed',
    gasChecks: [
      {
        id: 'GC-31',
        cabinName: '辅机舱内侧进出口点',
        combustibleGasLel: 0,
        o2Percent: 20.9,
        h2sPpm: 0,
        coPpm: 3,
        testerName: '魏忠仁',
        testTime: '2026-11-10 08:15',
        conclusion: 'qualified',
        instrumentNo: 'DET-GAS-4IN1-005',
        checkType: 'initial'
      }
    ],
    approvalSteps: [
      { roleName: '作业部门负责人', stepType: 'approval', approverName: '陈建峰 (DN-8015)', approverUserId: 104, approverUsername: 'chenjf', approverEmpId: 'EMP-1015', approverEmpCode: 'DN-8015', status: 'approved', comment: '电缆无破皮接头，核准施工。', time: '2026-11-10 08:10' },
      {
        roleName: '安全环保部区域安全员',
        stepType: 'cc',
        approverName: '黄潘增(DN-8004)、林建国(DN-8000)',
        ccRecipients: [
          { userId: 145, userName: 'huangpz', empId: 'EMP-1004', empCode: 'DN-8004', empName: '黄潘增', deptName: '安环部 / 船坞码头安全督查巡检组' },
          { userId: 1, userName: 'admin', empId: 'EMP-1000', empCode: 'DN-8000', empName: '林建国', deptName: '东南船厂' }
        ],
        status: 'approved',
        comment: '审批已通过，系统已自动抄送安全环保部区域安全员知会。',
        time: '2026-11-10 08:10'
      }
    ],
    approvalHistory: [
      {
        id: 'AH-401',
        round: 1,
        action: 'submitted',
        roleName: '发起作业申请',
        operatorName: '黄勇',
        time: '2026-11-10 07:15',
        comment: '提交主发电机辅机舱管系法兰电焊二级有限空间作业申请。'
      },
      {
        id: 'AH-402',
        round: 1,
        action: 'rejected',
        roleName: '作业部门负责人',
        operatorName: '赵工 (机电主管)',
        time: '2026-11-10 07:35',
        rejectReason: '电焊把线存在临时接头未更换，且未注明舱内防触电安全电压照明措施',
        comment: '驳回：请更换整根绝缘完好的焊把线，补充36V隔离照明核查后再重提。'
      },
      {
        id: 'AH-403',
        round: 2,
        action: 'resubmitted',
        roleName: '修改后重新提交审批',
        operatorName: '黄勇',
        time: '2026-11-10 07:55',
        comment: '已更换无接头整根焊把线并核验36V安全照明到位，修改后重新提交审批。'
      },
      {
        id: 'AH-404',
        round: 2,
        action: 'approved',
        roleName: '作业部门负责人',
        operatorName: '赵工 (机电主管)',
        time: '2026-11-10 08:10',
        comment: '电缆无破皮接头，核准施工。'
      },
      {
        id: 'AH-405',
        round: 2,
        action: 'cc',
        roleName: '安全环保部区域安全员',
        operatorName: '李建明',
        time: '2026-11-10 08:10',
        comment: '审批已通过，系统已自动抄送安全环保部区域安全员知会。'
      }
    ],
    status: 'completed',
    isBoardHung: false,
    enteredWorkerCount: 0,
    interruptionMinutes: 0,
    closeConfirmation: {
      confirmerName: '魏忠仁 (现场安全监护人)',
      confirmTime: '2026-11-10 17:30',
      toolsCleared: true,
      cablesPipesRemoved: true,
      fireExtinguished: true,
      personnelCleared: true,
      boardRemoved: true,
      signatureText: '魏忠仁 (已现场核验全舱，无火种无遗留人员，三联单已分送归档)',
      archiveType: '三联归档完成 (白:申请部门 / 红:安环部 / 蓝:劳务公司)'
    },
    createdAt: '2026-11-10 07:15:00',
    updatedAt: '2026-11-10 17:35:00'
  },
  {
    id: 'CSP-20261111-005',
    permitNo: 'YXKJ-2026-1112-005',
    confinedSpaceId: 'WF-2026-002',
    confinedSpaceName: '机舱艉部燃油日用舱检修面',
    confinedSpaceCode: 'WF-FO-02',
    projectId: 'PRJ-2026-LNG01',
    projectName: '17.4万m³ 薄膜型大型LNG船 1号舰',
    modelLevelName: '机舱平台层',
    dockingArea: '东南造船厂 1号造船台',
    applicant: '孙利民',
    applicantPhone: '13955667788',
    department: '机装一分厂-管系检修班',
    applyDate: '2026-11-12',
    level: 'level_1',
    levelReason: '燃油日用舱残油清洗与管路气割阀门更换，涉及可燃气体极易积聚及明火切割作业',
    guardian: '魏强 (专职安环监护员)',
    guardianPhone: '13866554433',
    workStartTime: '2026-11-12 14:00',
    workEndTime: '2026-11-13 14:00',
    hasSpecialOperations: true,
    specialOperations: {
      gasCutting: true,
      manualArcWelding: true,
      co2Welding: false,
      argonArcWelding: false,
      coating: false
    },
    workContent: '燃油舱内部残留油污冲洗及艉部供油管路气割阀门拆换作业。',
    workers: ['孙利民', '钱建林', '朱国平'],
    workerCount: 3,
    capacityLimit: 6,
    hazardIdentification: {
      hypoxia: true,
      gasAccumulation: true,
      naturalGas: false,
      coatingExhaust: false,
      o2Abnormal: true,
      h2s: true,
      co: true,
      co2: false,
      dust: false,
      otherHazards: '燃油蒸气未彻底置换，气割易引燃引爆'
    },
    safetyMeasures: {
      instrumentReliable: true,
      gasDustQualified: false,
      ventilationGood: false,
      hatchBoardHung: false,
      lightingElectricityGood: true,
      ppeProvided: true,
      toolsIntact: true,
      guardianInPlace: true
    },
    ventilationMinutes: 5,
    ventilationStatus: 'not_started',
    gasChecks: [
      {
        id: 'GC-41',
        cabinName: '燃油日用舱-舱底残油积聚点',
        combustibleGasLel: 12.5,
        o2Percent: 18.2,
        h2sPpm: 2.0,
        coPpm: 18,
        testerName: '张敏 (安检人员)',
        testTime: '2026-11-12 13:40',
        conclusion: 'unqualified',
        instrumentNo: 'DET-GAS-4IN1-005',
        checkType: 'initial'
      }
    ],
    approvalSteps: [
      { roleName: '作业部门负责人', stepType: 'approval', approverName: '陈建峰 (DN-8015)', approverUserId: 104, approverUsername: 'chenjf', approverEmpId: 'EMP-1015', approverEmpCode: 'DN-8015', status: 'approved', comment: '申请提交并初审。', time: '2026-11-12 13:30' },
      {
        roleName: '安全环保部区域安全员',
        stepType: 'approval',
        approverName: '林建国 (DN-8000)',
        approverUserId: 1,
        approverUsername: 'admin',
        approverEmpId: 'EMP-1000',
        approverEmpCode: 'DN-8000',
        status: 'rejected',
        comment: '驳回：舱内通风仅5分钟，气体检测LEL 12.5%严重超标，O2仅18.2%缺氧！重新强制通风20分钟后再做检测。',
        rejectReason: '通风时间不足，舱内可燃气体严重超标，缺氧危险未消除',
        time: '2026-11-12 13:50'
      },
      { roleName: '安全环保部负责人', stepType: 'approval', approverName: '', approverScope: '安全环保部 · 部门负责人 / 值班领导', status: 'pending' },
      { roleName: '生产管理部项目经理', stepType: 'approval', approverName: '', approverScope: '生产管理部 · 造船项目经理（任一授权人可审）', status: 'pending' }
    ],
    approvalHistory: [
      {
        id: 'AH-501',
        round: 1,
        action: 'submitted',
        roleName: '发起作业申请',
        operatorName: '孙利民',
        time: '2026-11-12 11:20',
        comment: '提交机舱艉部燃油日用舱检修及气割阀门更换作业申请。'
      },
      {
        id: 'AH-502',
        round: 1,
        action: 'rejected',
        roleName: '作业部门负责人',
        operatorName: '张大勇 (机装厂长)',
        time: '2026-11-12 11:45',
        rejectReason: '入舱施工人数及专职监护人未明确，且燃油舱残油冲洗前未标注防爆照明配置',
        comment: '驳回：请核实入舱作业3人名单及专职监护人魏强到岗信息后重新提交。'
      },
      {
        id: 'AH-503',
        round: 2,
        action: 'resubmitted',
        roleName: '修改后重新提交审批',
        operatorName: '孙利民',
        time: '2026-11-12 13:20',
        comment: '已补齐入舱人员3人名单、专职监护人联系方式及防爆隔离照明措施，重新提交审批。'
      },
      {
        id: 'AH-504',
        round: 2,
        action: 'approved',
        roleName: '作业部门负责人',
        operatorName: '张大勇 (机装厂长)',
        time: '2026-11-12 13:30',
        comment: '申请提交并初审。'
      },
      {
        id: 'AH-505',
        round: 2,
        action: 'rejected',
        roleName: '安全环保部区域安全员',
        operatorName: '林海波 (区域安全主管)',
        time: '2026-11-12 13:50',
        rejectReason: '通风时间不足，舱内可燃气体严重超标，缺氧危险未消除',
        comment: '驳回：舱内通风仅5分钟，气体检测LEL 12.5%严重超标，O2仅18.2%缺氧！重新强制通风20分钟后再做检测。'
      }
    ],
    status: 'rejected',
    isBoardHung: false,
    enteredWorkerCount: 0,
    interruptionMinutes: 0,
    createdAt: '2026-11-12 11:20:00',
    updatedAt: '2026-11-12 13:50:00'
  },
  // 9. 草稿状态示例（仅发起人可见，审批/验收方不可见）
  {
    id: 'CSP-20261112-009',
    permitNo: 'YXKJ-2026-1112-009',
    confinedSpaceId: 'WF-2026-004',
    confinedSpaceName: '3#货舱右舷压载边舱',
    confinedSpaceCode: 'WF-BALLAST-03',
    projectId: 'PRJ-2026-BOX12',
    projectName: '24,000 TEU 超大型集装箱船',
    modelLevelName: '双层底舱层',
    dockingArea: '马尾造船厂 6号船台（平船台）',
    applicant: '张志强',
    applicantPhone: '13905918801',
    department: '制造部-电焊一组',
    applyDate: '2026-11-12',
    level: 'level_2',
    levelReason: '常规舱室焊缝打磨修补，属二级有限空间作业',
    guardian: '刘军 (持证监护员)',
    guardianPhone: '13850012233',
    workStartTime: '2026-11-13 08:30',
    workEndTime: '2026-11-14 08:30',
    hasSpecialOperations: true,
    specialOperations: {
      gasCutting: false,
      manualArcWelding: true,
      co2Welding: false,
      argonArcWelding: false,
      coating: false
    },
    workContent: '3#货舱右舷压载边舱角焊缝打磨及局部补焊作业（草稿待完善气体测点信息）。',
    workers: ['张志强', '赵铁柱', '李明'],
    workerCount: 3,
    capacityLimit: 9,
    hazardIdentification: {
      hypoxia: true,
      gasAccumulation: true,
      naturalGas: false,
      coatingExhaust: false,
      o2Abnormal: false,
      h2s: false,
      co: true,
      co2: false,
      dust: true,
      otherHazards: '舱室打磨产生金属粉尘及电焊烟尘'
    },
    safetyMeasures: {
      instrumentReliable: true,
      gasDustQualified: false,
      ventilationGood: true,
      hatchBoardHung: false,
      lightingElectricityGood: true,
      ppeProvided: true,
      toolsIntact: true,
      guardianInPlace: true
    },
    ventilationMinutes: 15,
    ventilationStatus: 'not_started',
    gasChecks: [],
    approvalSteps: [
      { roleName: '作业部门负责人', stepType: 'approval', approverName: '', approverScope: '申请作业分厂/部门 · 当班负责人（任一授权人可审）', status: 'pending' },
      { roleName: '安全环保部区域安全员', stepType: 'cc', approverName: '', approverScope: '安全环保部 · 当班区域安全员（审批通过后自动抄送）', status: 'pending' }
    ],
    approvalHistory: [
      {
        id: 'AH-901',
        round: 1,
        action: 'draft_saved',
        roleName: '保存草稿',
        operatorName: '张志强',
        time: '2026-11-12 14:10',
        comment: '新建作业票草稿，待补充现场通风与检测条件后提交审核。'
      }
    ],
    status: 'draft',
    isBoardHung: false,
    enteredWorkerCount: 0,
    interruptionMinutes: 0,
    createdAt: '2026-11-12 14:10:00',
    updatedAt: '2026-11-12 14:10:00'
  },
  // 10. 已撤回状态示例（发起人主动撤回）
  {
    id: 'CSP-20261112-010',
    permitNo: 'YXKJ-2026-1112-010',
    confinedSpaceId: 'WF-2026-002',
    confinedSpaceName: '10#箱位导轨架垂直吊装作业面',
    confinedSpaceCode: 'WF-BOX-02',
    projectId: 'PRJ-2026-BOX12',
    projectName: '24,000 TEU 超大型集装箱船',
    modelLevelName: '甲板层',
    dockingArea: '马尾造船厂 6号船台（平船台）',
    applicant: '陈建峰',
    applicantPhone: '13859012345',
    department: '搭载部-船台搭载工段',
    applyDate: '2026-11-12',
    level: 'level_2',
    levelReason: '舱壁定位基准点检查与局部焊接，属二级有限空间作业',
    guardian: '李建明 (专职安全监护员)',
    guardianPhone: '13812345602',
    workStartTime: '2026-11-12 15:00',
    workEndTime: '2026-11-13 15:00',
    hasSpecialOperations: true,
    specialOperations: {
      gasCutting: false,
      manualArcWelding: true,
      co2Welding: false,
      argonArcWelding: false,
      coating: false
    },
    workContent: '10#箱位上部肘板定位焊接（因班组人员临时调整，发起人主动撤回修改）。',
    workers: ['陈建峰', '吴磊'],
    workerCount: 2,
    capacityLimit: 8,
    hazardIdentification: {
      hypoxia: true,
      gasAccumulation: false,
      naturalGas: false,
      coatingExhaust: false,
      o2Abnormal: false,
      h2s: false,
      co: true,
      co2: false,
      dust: true,
      otherHazards: ''
    },
    safetyMeasures: {
      instrumentReliable: true,
      gasDustQualified: true,
      ventilationGood: true,
      hatchBoardHung: false,
      lightingElectricityGood: true,
      ppeProvided: true,
      toolsIntact: true,
      guardianInPlace: true
    },
    ventilationMinutes: 20,
    ventilationStatus: 'completed',
    gasChecks: [
      {
        id: 'GC-1001',
        cabinName: '10#箱位上部焊点区',
        combustibleGasLel: 0.1,
        o2Percent: 20.9,
        h2sPpm: 0,
        coPpm: 1,
        testerName: '李建明',
        testerRole: '现场安全员',
        testTime: '2026-11-12 14:20',
        conclusion: 'qualified',
        instrumentNo: 'DET-GAS-4IN1-016',
        checkType: 'initial'
      }
    ],
    approvalSteps: [
      { roleName: '作业部门负责人', stepType: 'approval', approverName: '', approverScope: '申请作业分厂/部门 · 当班负责人（任一授权人可审）', status: 'pending' },
      { roleName: '安全环保部区域安全员', stepType: 'cc', approverName: '', approverScope: '安全环保部 · 当班区域安全员（审批通过后自动抄送）', status: 'pending' }
    ],
    approvalHistory: [
      {
        id: 'AH-1001',
        round: 1,
        action: 'submitted',
        roleName: '发起作业申请',
        operatorName: '陈建峰',
        time: '2026-11-12 14:25',
        comment: '提交10#箱位局部焊接作业申请。'
      },
      {
        id: 'AH-1002',
        round: 1,
        action: 'withdrawn',
        roleName: '发起人主动撤回',
        operatorName: '陈建峰',
        time: '2026-11-12 14:32',
        comment: '原班组一名焊工临时调配，需撤回更新入舱作业人员名单后重提。'
      }
    ],
    withdrawInfo: {
      reason: '原班组一名焊工临时调配，需撤回更新入舱作业人员名单后重提。',
      operatorName: '陈建峰',
      time: '2026-11-12 14:32'
    },
    status: 'withdrawn',
    isBoardHung: false,
    enteredWorkerCount: 0,
    interruptionMinutes: 0,
    createdAt: '2026-11-12 14:25:00',
    updatedAt: '2026-11-12 14:32:00'
  },
  // 11. 已通过状态示例（各级会签已全部通过，处于作业有效倒计时中，可直接核验确认验收）
  {
    id: 'CSP-20261112-011',
    permitNo: 'YXKJ-2026-1112-011',
    confinedSpaceId: 'WF-2026-001',
    confinedSpaceName: '双层底3号压载舱左舷分段',
    confinedSpaceCode: 'WF-DB-03L',
    projectId: 'PRJ-2026-LNG01',
    projectName: '17.4万方大型LNG运输船',
    modelLevelName: '双层底舱层',
    dockingArea: '长乐基地 2号船坞',
    applicant: '周海涛',
    applicantPhone: '13788890011',
    department: '涂装分厂-特涂一组',
    applyDate: '2026-11-12',
    level: 'level_1',
    levelReason: '双层底狭小舱室密闭修补作业，属一级有限空间',
    guardian: '周卫国 (专职安全监护员)',
    guardianPhone: '13900011122',
    workStartTime: '2026-11-12 08:00',
    workEndTime: '2026-11-13 08:00',
    hasSpecialOperations: false,
    specialOperations: {
      gasCutting: false,
      manualArcWelding: false,
      co2Welding: false,
      argonArcWelding: false,
      coating: true
    },
    workContent: '双层底3号压载舱左舷分段舱底支架局部环氧底漆修补作业。',
    workers: ['周海涛', '刘洋', '黄强'],
    workerCount: 3,
    capacityLimit: 6,
    hazardIdentification: {
      hypoxia: true,
      gasAccumulation: true,
      naturalGas: false,
      coatingExhaust: true,
      o2Abnormal: false,
      h2s: false,
      co: false,
      co2: false,
      dust: false,
      otherHazards: '漆雾挥发有机溶剂蒸气'
    },
    safetyMeasures: {
      instrumentReliable: true,
      gasDustQualified: true,
      ventilationGood: true,
      hatchBoardHung: true,
      lightingElectricityGood: true,
      ppeProvided: true,
      toolsIntact: true,
      guardianInPlace: true
    },
    ventilationMinutes: 30,
    ventilationStatus: 'continuous_running',
    gasChecks: [
      {
        id: 'GC-1101',
        cabinName: '双层底3号左舷-底舱测点',
        combustibleGasLel: 1.2,
        o2Percent: 20.8,
        h2sPpm: 0,
        coPpm: 3,
        testerName: '李建明',
        testerRole: '专职气体检测员',
        testTime: '2026-11-12 07:45',
        conclusion: 'qualified',
        instrumentNo: 'DET-GAS-4IN1-008',
        checkType: 'initial'
      }
    ],
    approvalSteps: [
      { roleName: '作业部门负责人', stepType: 'approval', approverName: '张德胜 (DN-8017)', approverUserId: 106, approverUsername: 'zhangds', approverEmpId: 'EMP-1017', approverEmpCode: 'DN-8017', status: 'approved', comment: '同意', time: '2026-11-12 07:50' },
      { roleName: '安全环保部区域安全员', stepType: 'approval', approverName: '黄潘增 (DN-8004)', approverUserId: 145, approverUsername: 'huangpz', approverEmpId: 'EMP-1004', approverEmpCode: 'DN-8004', status: 'approved', comment: '气体检测合格，同意', time: '2026-11-12 07:53' },
      { roleName: '安全环保部负责人', stepType: 'approval', approverName: '李建峰 (DN-8016)', approverUserId: 147, approverUsername: 'lijf', approverEmpId: 'EMP-1016', approverEmpCode: 'DN-8016', status: 'approved', comment: '防护措施落实，同意', time: '2026-11-12 07:56' },
      { roleName: '生产管理部项目经理', stepType: 'approval', approverName: '杨培林 (DN-8011)', approverUserId: 102, approverUsername: 'yangpl', approverEmpId: 'EMP-1011', approverEmpCode: 'DN-8011', status: 'approved', comment: '同意开工', time: '2026-11-12 07:58' }
    ],
    approvalHistory: [
      {
        id: 'AH-1101',
        round: 1,
        action: 'submitted',
        roleName: '发起作业申请',
        operatorName: '周海涛',
        time: '2026-11-12 07:35',
        comment: '提交双层底3号压载舱左舷分段修补涂装作业申请。'
      },
      {
        id: 'AH-1102',
        round: 1,
        action: 'approved',
        roleName: '生产管理部项目经理',
        operatorName: '王建国',
        time: '2026-11-12 07:58',
        comment: '各级会签通过，进入已通过有效窗口。'
      }
    ],
    status: 'working',
    isBoardHung: true,
    enteredWorkerCount: 0,
    interruptionMinutes: 0,
    createdAt: '2026-11-12 07:35:00',
    updatedAt: '2026-11-12 07:58:00'
  },
  // 12. 已作废状态示例（已通过后由管理/安全方强制中止作废，必须留存作废/中止原因）
  {
    id: 'CSP-20261110-013',
    permitNo: 'YXKJ-2026-1110-013',
    confinedSpaceId: 'WF-2026-001',
    confinedSpaceName: '双层底3号压载舱左舷分段',
    confinedSpaceCode: 'WF-DB-03L',
    projectId: 'PRJ-2026-LNG01',
    projectName: '17.4万方大型LNG运输船',
    modelLevelName: '双层底舱层',
    dockingArea: '长乐基地 2号船坞',
    applicant: '周海涛',
    applicantPhone: '13788890011',
    department: '机电分厂-电缆敷设组',
    applyDate: '2026-11-10',
    level: 'level_2',
    levelReason: '双层底舱穿舱电缆桥架安装，属二级有限空间作业',
    guardian: '周卫国 (专职安全监护员)',
    guardianPhone: '13900011122',
    workStartTime: '2026-11-10 13:00',
    workEndTime: '2026-11-11 13:00',
    hasSpecialOperations: false,
    specialOperations: {
      gasCutting: false,
      manualArcWelding: false,
      co2Welding: false,
      argonArcWelding: false,
      coating: false
    },
    workContent: '双层底3号压载舱左舷分段电缆桥架紧固作业（作业中因台风强对流预警已强制中止作废）。',
    workers: ['周海涛', '刘洋'],
    workerCount: 2,
    capacityLimit: 6,
    hazardIdentification: {
      hypoxia: true,
      gasAccumulation: false,
      naturalGas: false,
      coatingExhaust: false,
      o2Abnormal: false,
      h2s: false,
      co: false,
      co2: false,
      dust: true,
      otherHazards: '舱内临时通风设备停电风险'
    },
    safetyMeasures: {
      instrumentReliable: true,
      gasDustQualified: true,
      ventilationGood: true,
      hatchBoardHung: false,
      lightingElectricityGood: true,
      ppeProvided: true,
      toolsIntact: true,
      guardianInPlace: true
    },
    ventilationMinutes: 20,
    ventilationStatus: 'completed',
    gasChecks: [
      {
        id: 'GC-1301',
        cabinName: '双层底3号左舷-主通道',
        combustibleGasLel: 0,
        o2Percent: 20.9,
        h2sPpm: 0,
        coPpm: 1,
        testerName: '李建明',
        testerRole: '现场安全员',
        testTime: '2026-11-10 12:40',
        conclusion: 'qualified',
        instrumentNo: 'DET-GAS-4IN1-008',
        checkType: 'initial'
      }
    ],
    approvalSteps: [
      { roleName: '作业部门负责人', stepType: 'approval', approverName: '张志强 (DN-8003)', approverUserId: 103, approverUsername: 'zhangzq', approverEmpId: 'EMP-1003', approverEmpCode: 'DN-8003', status: 'approved', comment: '同意作业', time: '2026-11-10 12:50' },
      {
        roleName: '安全环保部区域安全员',
        stepType: 'cc',
        approverName: '黄潘增(DN-8004)、李建峰(DN-8016)',
        ccRecipients: [
          { userId: 145, userName: 'huangpz', empId: 'EMP-1004', empCode: 'DN-8004', empName: '黄潘增', deptName: '安环部 / 船坞码头安全督查巡检组' },
          { userId: 147, userName: 'lijf', empId: 'EMP-1016', empCode: 'DN-8016', empName: '李建峰', deptName: '安环部' }
        ],
        status: 'approved',
        comment: '审批已通过，系统已自动抄送安全环保部区域安全员知会。',
        time: '2026-11-10 12:50'
      }
    ],
    approvalHistory: [
      {
        id: 'AH-1301',
        round: 1,
        action: 'submitted',
        roleName: '发起作业申请',
        operatorName: '周海涛',
        time: '2026-11-10 12:35',
        comment: '提交双层底电缆桥架紧固作业申请。'
      },
      {
        id: 'AH-1302',
        round: 1,
        action: 'approved',
        roleName: '作业部门负责人',
        operatorName: '赵工 (机电主管)',
        time: '2026-11-10 12:50',
        comment: '同意作业'
      },
      {
        id: 'AH-1303',
        round: 1,
        action: 'forced_stop',
        roleName: '管理/安全方强制中止（作废）',
        operatorName: '陈志强 (安全总监)',
        time: '2026-11-10 15:18',
        rejectReason: '船坞区域发布强对流暴雨预警并计划临时停电检修，现场安全员要求全员撤出并强制中止作废本作业票。',
        comment: '已在作业中触发强制中止（作废），全员已安全撤离舱室。'
      }
    ],
    cancellationInfo: {
      reason: '船坞区域发布强对流暴雨预警并计划临时停电检修，现场安全员要求全员撤出并强制中止作废本作业票。',
      operatorName: '陈志强 (安全总监)',
      roleType: 'approver',
      time: '2026-11-10 15:18',
      fromStatus: 'working',
      isForced: true
    },
    status: 'cancelled',
    isBoardHung: false,
    enteredWorkerCount: 0,
    interruptionMinutes: 0,
    createdAt: '2026-11-10 12:35:00',
    updatedAt: '2026-11-10 15:18:00'
  },
  // 13-15. 当日有限空间排期占用示例（用于新建/编辑作业票时直观展示当日 00:00-23:59 时段占用与空闲可选窗口）
  ...(() => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    const todayStr = `${y}-${m}-${d}`;
    const todayCompact = `${y}${m}${d}`;
    const list: ConfinedSpacePermit[] = [
      {
        id: `CSP-${todayCompact}-101`,
        permitNo: `YXKJ-${todayCompact}-101`,
        confinedSpaceId: 'WF-2026-001',
        confinedSpaceIds: ['WF-2026-001'],
        confinedSpaceName: '1#液货舱绝热合拢作业面',
        confinedSpaceCode: 'WF-LNG-01',
        projectId: 'PRJ-2026-LNG01',
        projectName: '17.4万m³ 薄膜型大型LNG船 1号舰',
        modelLevelName: '中舱货油/货舱层',
        dockingArea: '东南造船厂 1号造船台',
        applicant: '周晓峰',
        applicantPhone: '13812345678',
        department: '船体二分厂-绝热结构合拢班',
        applyDate: todayStr,
        level: 'level_1',
        levelReason: '1#液货舱薄膜绝热箱上午班合拢焊接，属一级有限空间作业',
        guardian: '周卫国',
        guardianPhone: '13812345601',
        workStartTime: `${todayStr} 08:00`,
        workEndTime: `${todayStr} 11:30`,
        hasSpecialOperations: true,
        specialOperations: {
          gasCutting: false,
          manualArcWelding: false,
          co2Welding: false,
          argonArcWelding: true,
          coating: false
        },
        workContent: '1#液货舱主屏蔽层绝热板上午班氩弧焊合拢施工作业。',
        workers: ['赵宏', '钱大勇', '李强', '孙学文'],
        workerCount: 4,
        capacityLimit: 12,
        hazardIdentification: {
          hypoxia: true,
          gasAccumulation: true,
          naturalGas: false,
          coatingExhaust: false,
          o2Abnormal: true,
          h2s: false,
          co: true,
          co2: false,
          dust: true,
          otherHazards: '氩气下沉窒息风险'
        },
        safetyMeasures: {
          instrumentReliable: true,
          gasDustQualified: true,
          ventilationGood: true,
          hatchBoardHung: true,
          lightingElectricityGood: true,
          ppeProvided: true,
          toolsIntact: true,
          guardianInPlace: true
        },
        ventilationMinutes: 30,
        ventilationStatus: 'continuous_running',
        gasChecks: [
          {
            id: `GC-${todayCompact}-101`,
            cabinName: '1#液货舱-上层通风口',
            combustibleGasLel: 0,
            o2Percent: 20.9,
            h2sPpm: 0,
            coPpm: 2,
            testerName: '郑立明',
            testerRole: '专职气体检测员',
            testTime: `${todayStr} 07:45`,
            conclusion: 'qualified',
            instrumentNo: 'DET-GAS-4IN1-008',
            checkType: 'initial'
          }
        ],
        approvalSteps: [
          { roleName: '作业部门负责人', stepType: 'approval', approverName: '张德胜 (DN-8017)', approverUserId: 106, approverUsername: 'zhangds', approverEmpId: 'EMP-1017', approverEmpCode: 'DN-8017', status: 'approved', comment: '现场交底与通风就绪，同意作业。', time: `${todayStr} 07:48` },
          { roleName: '安全环保部区域安全员', stepType: 'approval', approverName: '黄潘增 (DN-8004)', approverUserId: 145, approverUsername: 'huangpz', approverEmpId: 'EMP-1004', approverEmpCode: 'DN-8004', status: 'approved', comment: '检测合格，监护到位。', time: `${todayStr} 07:52` },
          { roleName: '安全环保部负责人', stepType: 'approval', approverName: '李建峰 (DN-8016)', approverUserId: 147, approverUsername: 'lijf', approverEmpId: 'EMP-1016', approverEmpCode: 'DN-8016', status: 'approved', comment: '同意作业。', time: `${todayStr} 07:55` },
          { roleName: '生产管理部项目经理', stepType: 'approval', approverName: '杨培林 (DN-8011)', approverUserId: 102, approverUsername: 'yangpl', approverEmpId: 'EMP-1011', approverEmpCode: 'DN-8011', status: 'approved', comment: '核准上午班施工窗口。', time: `${todayStr} 07:58` }
        ],
        approvalHistory: [
          {
            id: `AH-${todayCompact}-101`,
            round: 1,
            action: 'submitted',
            roleName: '发起作业申请',
            operatorName: '周晓峰',
            time: `${todayStr} 07:35`,
            comment: '申请 1#液货舱上午时段有限空间作业。'
          }
        ],
        status: 'working',
        isBoardHung: true,
        enteredWorkerCount: 4,
        lastRoutineCheckTime: `${todayStr} 09:30`,
        interruptionMinutes: 0,
        createdAt: `${todayStr} 07:35:00`,
        updatedAt: `${todayStr} 07:58:00`
      },
      {
        id: `CSP-${todayCompact}-102`,
        permitNo: `YXKJ-${todayCompact}-102`,
        confinedSpaceId: 'WF-2026-001',
        confinedSpaceIds: ['WF-2026-001'],
        confinedSpaceName: '1#液货舱绝热合拢作业面',
        confinedSpaceCode: 'WF-LNG-01',
        projectId: 'PRJ-2026-LNG01',
        projectName: '17.4万m³ 薄膜型大型LNG船 1号舰',
        modelLevelName: '中舱货油/货舱层',
        dockingArea: '东南造船厂 1号造船台',
        applicant: '吴建军',
        applicantPhone: '13822334455',
        department: '质检分厂-射线超声探伤组',
        applyDate: todayStr,
        level: 'level_2',
        levelReason: '1#液货舱下午班无损探伤与焊缝密性复测，属二级有限空间作业',
        guardian: '李建明',
        guardianPhone: '13812345602',
        workStartTime: `${todayStr} 14:00`,
        workEndTime: `${todayStr} 17:30`,
        hasSpecialOperations: false,
        specialOperations: {
          gasCutting: false,
          manualArcWelding: false,
          co2Welding: false,
          argonArcWelding: false,
          coating: false
        },
        workContent: '1#液货舱下午班绝热薄膜焊缝渗透检测及气密性抽检。',
        workers: ['吴建军', '郑立明', '陈学文'],
        workerCount: 3,
        capacityLimit: 12,
        hazardIdentification: {
          hypoxia: true,
          gasAccumulation: true,
          naturalGas: false,
          coatingExhaust: false,
          o2Abnormal: false,
          h2s: false,
          co: false,
          co2: false,
          dust: true,
          otherHazards: '密闭舱室通风监测'
        },
        safetyMeasures: {
          instrumentReliable: true,
          gasDustQualified: true,
          ventilationGood: true,
          hatchBoardHung: false,
          lightingElectricityGood: true,
          ppeProvided: true,
          toolsIntact: true,
          guardianInPlace: true
        },
        ventilationMinutes: 25,
        ventilationStatus: 'continuous_running',
        gasChecks: [
          {
            id: `GC-${todayCompact}-102`,
            cabinName: '1#液货舱-舱底检测点',
            combustibleGasLel: 0,
            o2Percent: 20.8,
            h2sPpm: 0,
            coPpm: 1,
            testerName: '郑立明',
            testerRole: '专职气体检测员',
            testTime: `${todayStr} 13:20`,
            conclusion: 'qualified',
            instrumentNo: 'DET-GAS-4IN1-009',
            checkType: 'initial'
          }
        ],
        approvalSteps: [
          { roleName: '作业部门负责人', stepType: 'approval', approverName: '', approverScope: '申请作业分厂/部门 · 当班负责人（任一授权人可审）', status: 'pending' },
          { roleName: '安全环保部区域安全员', stepType: 'cc', approverName: '', approverScope: '安全环保部 · 当班区域安全员（审批通过后自动抄送）', status: 'pending' }
        ],
        approvalHistory: [
          {
            id: `AH-${todayCompact}-102`,
            round: 1,
            action: 'submitted',
            roleName: '发起作业申请',
            operatorName: '吴建军',
            time: `${todayStr} 13:25`,
            comment: '提交 1#液货舱下午班检测作业审批申请。'
          }
        ],
        status: 'pending_approval',
        isBoardHung: false,
        enteredWorkerCount: 0,
        interruptionMinutes: 0,
        createdAt: `${todayStr} 13:25:00`,
        updatedAt: `${todayStr} 13:25:00`
      },
      {
        id: `CSP-${todayCompact}-103`,
        permitNo: `YXKJ-${todayCompact}-103`,
        confinedSpaceId: 'WF-2026-002',
        confinedSpaceIds: ['WF-2026-002'],
        confinedSpaceName: '10#箱位导轨架垂直吊装作业面',
        confinedSpaceCode: 'WF-BOX-02',
        projectId: 'PRJ-2026-BOX12',
        projectName: '24,000 TEU 超大型集装箱船',
        modelLevelName: '甲板层',
        dockingArea: '马尾造船厂 6号船台（平船台）',
        applicant: '王敏',
        applicantPhone: '13866778899',
        department: '总装分厂-导轨精密装配组',
        applyDate: todayStr,
        level: 'level_2',
        levelReason: '10#箱位导轨架深仓基座锁紧焊接，属二级有限空间作业',
        guardian: '李建明',
        guardianPhone: '13812345602',
        workStartTime: `${todayStr} 09:00`,
        workEndTime: `${todayStr} 13:00`,
        hasSpecialOperations: true,
        specialOperations: {
          gasCutting: false,
          manualArcWelding: true,
          co2Welding: false,
          argonArcWelding: false,
          coating: false
        },
        workContent: '10#箱位导轨架基座垫板手工电弧焊锁紧作业。',
        workers: ['王敏', '何海林', '丁志远'],
        workerCount: 3,
        capacityLimit: 10,
        hazardIdentification: {
          hypoxia: true,
          gasAccumulation: true,
          naturalGas: false,
          coatingExhaust: false,
          o2Abnormal: false,
          h2s: false,
          co: true,
          co2: false,
          dust: true,
          otherHazards: '焊接烟尘积聚'
        },
        safetyMeasures: {
          instrumentReliable: true,
          gasDustQualified: true,
          ventilationGood: true,
          hatchBoardHung: true,
          lightingElectricityGood: true,
          ppeProvided: true,
          toolsIntact: true,
          guardianInPlace: true
        },
        ventilationMinutes: 20,
        ventilationStatus: 'continuous_running',
        gasChecks: [
          {
            id: `GC-${todayCompact}-103`,
            cabinName: '10#箱位-底坑点',
            combustibleGasLel: 0,
            o2Percent: 20.9,
            h2sPpm: 0,
            coPpm: 1,
            testerName: '李建明',
            testerRole: '现场安全员',
            testTime: `${todayStr} 08:40`,
            conclusion: 'qualified',
            instrumentNo: 'DET-GAS-4IN1-016',
            checkType: 'initial'
          }
        ],
        approvalSteps: [
          { roleName: '作业部门负责人', stepType: 'approval', approverName: '张德胜 (DN-8017)', approverUserId: 106, approverUsername: 'zhangds', approverEmpId: 'EMP-1017', approverEmpCode: 'DN-8017', status: 'approved', comment: '核准作业。', time: `${todayStr} 08:50` },
          { roleName: '安全环保部区域安全员', stepType: 'cc', approverName: '黄潘增(DN-8004)', status: 'approved', comment: '审批已通过，系统已自动抄送安全环保部区域安全员知会。', time: `${todayStr} 08:50` }
        ],
        approvalHistory: [
          {
            id: `AH-${todayCompact}-103`,
            round: 1,
            action: 'submitted',
            roleName: '发起作业申请',
            operatorName: '王敏',
            time: `${todayStr} 08:30`,
            comment: '提交10#箱位导轨架上午时段作业申请。'
          }
        ],
        status: 'working',
        isBoardHung: true,
        enteredWorkerCount: 3,
        lastRoutineCheckTime: `${todayStr} 10:30`,
        interruptionMinutes: 0,
        createdAt: `${todayStr} 08:30:00`,
        updatedAt: `${todayStr} 08:50:00`
      }
    ];
    return list;
  })()
];

function normalizePendingApprovalSteps(permits: ConfinedSpacePermit[]): ConfinedSpacePermit[] {
  return permits.map(permit => ({
    ...permit,
    approvalSteps: permit.approvalSteps.map(step => {
      const defaultScope = ROLE_APPROVAL_CONFIGS[step.roleName]?.approverScope || '待岗位授权人受理';
      if (step.status === 'pending') {
        return {
          ...step,
          approverName: '',
          approverScope: step.approverScope || defaultScope
        };
      }
      return {
        ...step,
        approverScope: step.approverScope || defaultScope
      };
    })
  }));
}

function normalizeSingleConfinedSpace(permits: ConfinedSpacePermit[]): {
  list: ConfinedSpacePermit[];
  changed: boolean;
} {
  let changed = false;
  const list = permits.map(p => {
    const hasMultiIds = Boolean(p.confinedSpaceIds && p.confinedSpaceIds.length > 1);
    const hasMultiNames = /[、,，]/.test(p.confinedSpaceName || '');
    const hasMultiCodes = /\s*\/\s*/.test(p.confinedSpaceCode || '');
    if (!hasMultiIds && !hasMultiNames && !hasMultiCodes) {
      return p;
    }
    changed = true;
    const primaryId = p.confinedSpaceId || p.confinedSpaceIds?.[0] || '';
    const primaryName = (p.confinedSpaceName || '').split(/[、,，]/)[0]?.trim() || p.confinedSpaceName;
    const primaryCode = (p.confinedSpaceCode || '').split(/\s*\/\s*/)[0]?.trim() || p.confinedSpaceCode;
    return {
      ...p,
      confinedSpaceId: primaryId,
      confinedSpaceIds: primaryId ? [primaryId] : undefined,
      confinedSpaceName: primaryName,
      confinedSpaceCode: primaryCode
    };
  });
  return { list, changed };
}

function normalizeApprovalWorkflow(permits: ConfinedSpacePermit[]): {
  list: ConfinedSpacePermit[];
  changed: boolean;
} {
  let changed = false;
  const list = permits.map(p => {
    const existing = p.approvalSteps || [];
    // 若存在转审或加签记录，完整保留动态审批链路
    if (existing.some(s => s.isCountersign || s.transferredFrom || s.transferredTo)) {
      return p;
    }

    if (p.level === 'level_1') {
      const targetRoles = [
        '作业部门负责人',
        '安全环保部区域安全员',
        '安全环保部负责人',
        '生产管理部项目经理'
      ];
      const alreadyNormalized =
        existing.length === 4 &&
        existing.every((s, idx) => s.roleName === targetRoles[idx] && s.stepType === 'approval');
      if (alreadyNormalized) return p;

      changed = true;
      const nextSteps: ApprovalStepItem[] = targetRoles.map((roleName, idx) => {
        const match = existing.find(s => s.roleName === roleName) || existing[idx];
        return {
          roleName,
          stepType: 'approval',
          approverName: match?.status === 'pending' ? '' : (match?.approverName || ''),
          approverScope: match?.approverScope || ROLE_APPROVAL_CONFIGS[roleName]?.approverScope || '待岗位授权人受理',
          status: match?.status || 'pending',
          comment: match?.comment,
          time: match?.time,
          signatureUrl: match?.signatureUrl,
          checkedItems: match?.checkedItems,
          rejectReason: match?.rejectReason
        };
      });
      const nextStatus =
        p.status === 'pending_approval' && nextSteps.every(s => s.status === 'approved')
          ? 'working'
          : p.status;
      return {
        ...p,
        approvalSteps: nextSteps,
        status: nextStatus
      };
    }

    // level_2: 1 级审批 (作业部门负责人) + 抄送第二审批人 (安全环保部区域安全员)
    const alreadyNormalizedL2 =
      existing.length === 2 &&
      existing[0]?.roleName === '作业部门负责人' &&
      existing[0]?.stepType === 'approval' &&
      existing[1]?.roleName === '安全环保部区域安全员' &&
      existing[1]?.stepType === 'cc';
    if (alreadyNormalizedL2) return p;

    changed = true;
    const firstMatch = existing.find(s => s.roleName === '作业部门负责人') || existing[0];
    const ccMatch = existing.find(s => s.roleName === '安全环保部区域安全员') || existing[1];
    const firstApproved = firstMatch?.status === 'approved';
    const nextSteps: ApprovalStepItem[] = [
      {
        roleName: '作业部门负责人',
        stepType: 'approval',
        approverName: firstMatch?.status === 'pending' ? '' : (firstMatch?.approverName || ''),
        approverScope: firstMatch?.approverScope || ROLE_APPROVAL_CONFIGS['作业部门负责人']?.approverScope || '待岗位授权人受理',
        status: firstMatch?.status || 'pending',
        comment: firstMatch?.comment,
        time: firstMatch?.time,
        signatureUrl: firstMatch?.signatureUrl,
        checkedItems: firstMatch?.checkedItems,
        rejectReason: firstMatch?.rejectReason
      },
      {
        roleName: '安全环保部区域安全员',
        stepType: 'cc',
        approverName: firstApproved ? (ccMatch?.approverName || '安全环保部区域安全员') : '',
        approverScope: '安全环保部 · 当班区域安全员（审批通过后自动抄送）',
        status: firstApproved ? 'approved' : 'pending',
        comment: firstApproved ? (ccMatch?.comment || '审批已通过，系统已自动抄送安全环保部区域安全员知会。') : undefined,
        time: firstApproved ? (ccMatch?.time || firstMatch?.time) : undefined
      }
    ];
    const nextStatus =
      p.status === 'pending_approval' && firstApproved ? 'working' : p.status;
    return {
      ...p,
      approvalSteps: nextSteps,
      status: nextStatus
    };
  });

  return { list, changed };
}

// 为缺乏 approvalHistory 字段的作业票兜底生成审批历史数组
export function getPermitApprovalHistory(permit: ConfinedSpacePermit): ApprovalHistoryItem[] {
  if (permit.approvalHistory && permit.approvalHistory.length > 0) {
    return permit.approvalHistory;
  }

  const baseTime = (permit.createdAt || permit.applyDate || '').slice(0, 16);
  const history: ApprovalHistoryItem[] = [
    {
      id: `AH-${permit.id}-submit`,
      round: 1,
      action: 'submitted',
      roleName: '发起作业申请',
      operatorName: permit.applicant,
      time: baseTime,
      comment: `提交${permit.confinedSpaceName}有限空间作业审批申请。`
    }
  ];

  (permit.approvalSteps || []).forEach((step, idx) => {
    if (step.stepType === 'cc') {
      if (step.status === 'approved') {
        history.push({
          id: `AH-${permit.id}-cc-${idx}`,
          round: 1,
          action: 'cc',
          roleName: step.roleName,
          operatorName: step.approverName || step.roleName,
          time: step.time || baseTime,
          comment: step.comment || `审批已通过，系统已自动抄送${step.roleName}知会。`
        });
      }
      return;
    }

    if (step.status === 'approved' || step.status === 'rejected') {
      history.push({
        id: `AH-${permit.id}-step-${idx}`,
        round: 1,
        action: step.status,
        roleName: step.roleName,
        operatorName: step.approverName || '岗位授权人',
        time: step.time || baseTime,
        comment: step.comment,
        rejectReason: step.rejectReason
      });
    }
  });

  return history;
}

function normalizeApprovalHistory(permits: ConfinedSpacePermit[]): {
  list: ConfinedSpacePermit[];
  changed: boolean;
} {
  let changed = false;
  const seedMap = new Map(INITIAL_CONFINED_PERMITS.map(seed => [seed.id, seed]));

  const list = permits.map(p => {
    if (p.approvalHistory && p.approvalHistory.length > 0) {
      return p;
    }
    const seed = seedMap.get(p.id);
    if (seed?.approvalHistory && seed.approvalHistory.length > 0) {
      changed = true;
      return {
        ...p,
        approvalHistory: seed.approvalHistory,
        createdAt: seed.createdAt || p.createdAt
      };
    }
    changed = true;
    return {
      ...p,
      approvalHistory: getPermitApprovalHistory(p)
    };
  });

  return { list, changed };
}

export function getStoredConfinedPermits(): ConfinedSpacePermit[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const legacyRaw =
        localStorage.getItem(LEGACY_STORAGE_KEY_V5) ||
        localStorage.getItem(LEGACY_STORAGE_KEY_V4) ||
        localStorage.getItem(LEGACY_STORAGE_KEY_V3);
      if (legacyRaw) {
        const legacyList: ConfinedSpacePermit[] = JSON.parse(legacyRaw);
        const seedIds = new Set(INITIAL_CONFINED_PERMITS.map(seed => seed.id));
        const customPermits = legacyList.filter(item => !seedIds.has(item.id));
        const singleSpace = normalizeSingleConfinedSpace(
          normalizePendingApprovalSteps([...customPermits, ...INITIAL_CONFINED_PERMITS])
        ).list;
        const workflowNormalized = normalizeApprovalWorkflow(singleSpace).list;
        const merged = normalizeApprovalHistory(workflowNormalized).list;
        localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
        localStorage.setItem('shipyard_permit_state_machine_v1', '1');
        return merged;
      }
      localStorage.setItem(STORAGE_KEY, JSON.stringify(INITIAL_CONFINED_PERMITS));
      localStorage.setItem('shipyard_permit_state_machine_v1', '1');
      return INITIAL_CONFINED_PERMITS;
    }
    let parsed: ConfinedSpacePermit[] = JSON.parse(raw);
    const withoutRefused = parsed.filter(item => item.status !== 'refused');
    const refusedRemoved = withoutRefused.length !== parsed.length;
    parsed = withoutRefused;
    let seedInjected = false;
    if (!localStorage.getItem('shipyard_permit_state_machine_v1')) {
      const existingIds = new Set(parsed.map(item => item.id));
      const newStateSeeds = INITIAL_CONFINED_PERMITS.filter(seed => !existingIds.has(seed.id));
      if (newStateSeeds.length > 0) {
        parsed = [...parsed, ...newStateSeeds];
        seedInjected = true;
      }
      localStorage.setItem('shipyard_permit_state_machine_v1', '1');
    }
    let seedApproverMigrated = false;
    if (!localStorage.getItem('shipyard_permit_approver_seed_v1')) {
      const seedMap = new Map(INITIAL_CONFINED_PERMITS.map(seed => [seed.id, seed]));
      const legacyNames = ['陈志强', '林海波', '张建国', '王建国', '马建国', '赵工', '李建明', '张大勇'];
      parsed = parsed.map(item => {
        const seed = seedMap.get(item.id);
        if (!seed) return item;
        const nextSteps = (item.approvalSteps || []).map((st, idx) => {
          const seedStep = seed.approvalSteps[idx];
          if (!seedStep || st.roleName !== seedStep.roleName || st.stepType !== seedStep.stepType) return st;
          const isLegacyApprover =
            !st.approverUsername &&
            Boolean(st.approverName) &&
            legacyNames.some(name => st.approverName.includes(name));
          const isLegacyCc =
            st.stepType === 'cc' &&
            st.status === 'approved' &&
            (!st.ccRecipients || st.ccRecipients.length === 0) &&
            Boolean(seedStep.ccRecipients && seedStep.ccRecipients.length > 0);
          if (isLegacyApprover || isLegacyCc) {
            seedApproverMigrated = true;
            return {
              ...st,
              approverName: seedStep.approverName || st.approverName,
              approverUserId: seedStep.approverUserId ?? st.approverUserId,
              approverUsername: seedStep.approverUsername ?? st.approverUsername,
              approverEmpId: seedStep.approverEmpId ?? st.approverEmpId,
              approverEmpCode: seedStep.approverEmpCode ?? st.approverEmpCode,
              ccRecipients: seedStep.ccRecipients ?? st.ccRecipients
            };
          }
          return st;
        });
        return { ...item, approvalSteps: nextSteps };
      });
      localStorage.setItem('shipyard_permit_approver_seed_v1', '1');
    }
    let pendingAcceptanceMigrated = false;
    parsed = parsed.map(item => {
      if (item.status === 'pending_acceptance') {
        pendingAcceptanceMigrated = true;
        return {
          ...item,
          status: 'working' as const,
          completionReport: undefined
        };
      }
      return item;
    });
    let scheduleSeedInjected = false;
    if (!localStorage.getItem('shipyard_permit_schedule_seed_v2')) {
      const existingIds = new Set(parsed.map(item => item.id));
      const scheduleSeeds = INITIAL_CONFINED_PERMITS.filter(
        seed => !existingIds.has(seed.id) && seed.id.includes('-10')
      );
      if (scheduleSeeds.length > 0) {
        parsed = [...scheduleSeeds, ...parsed];
        scheduleSeedInjected = true;
      }
      localStorage.setItem('shipyard_permit_schedule_seed_v2', '1');
    }
    const singleNormalized = normalizeSingleConfinedSpace(parsed);
    const workflowNormalized = normalizeApprovalWorkflow(singleNormalized.list);
    const historyNormalized = normalizeApprovalHistory(workflowNormalized.list);
    if (refusedRemoved || seedInjected || seedApproverMigrated || pendingAcceptanceMigrated || scheduleSeedInjected || singleNormalized.changed || workflowNormalized.changed || historyNormalized.changed) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(historyNormalized.list));
      return historyNormalized.list;
    }
    return historyNormalized.list;
  } catch {
    return INITIAL_CONFINED_PERMITS;
  }
}

export function saveStoredConfinedPermits(data: ConfinedSpacePermit[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    window.dispatchEvent(new CustomEvent('shipyard_confined_permit_changed'));
  } catch (e) {
    console.error('Failed to save confined space permits', e);
  }
}

// 辅助方法：获取系统中所有被标识为“有限空间”的作业面
export function getAvailableConfinedWorkfaces(): WorkfaceRecord[] {
  const allWorkfaces = getStoredWorkfaces();
  return allWorkfaces.filter(wf => wf.workfaceType === '有限空间' || wf.workType === '密闭舱室作业');
}

// 格式化本地日期时间 (YYYY-MM-DD HH:mm)
export function formatLocalDateTime(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${d} ${hh}:${mm}`;
}

// 解析本地时间字符串 (YYYY-MM-DD HH:mm)
function parseDateTimeString(str?: string): Date | null {
  if (!str) return null;
  const normalized = str.trim().replace(' ', 'T');
  const parsed = new Date(normalized);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

// 计算作业中作业票“每2小时动态复测”合规状态
export interface GasRetestStatus {
  latestCheckTime: string | null;
  elapsedMinutes: number | null;
  remainingMinutes: number;
  isOverdue: boolean;
  nextDueTime: string | null;
  routineCount: number;
}

export function getGasRetestStatus(permit: ConfinedSpacePermit, now: Date = new Date()): GasRetestStatus {
  const checks = permit.gasChecks || [];
  const routineCount = checks.filter(g => g.checkType === 'routine').length;

  let latestDate: Date | null = null;
  let latestCheckTime: string | null = null;

  for (const gc of checks) {
    const dt = parseDateTimeString(gc.testTime);
    if (dt && (!latestDate || dt.getTime() > latestDate.getTime())) {
      latestDate = dt;
      latestCheckTime = gc.testTime;
    }
  }

  if (!latestDate && permit.lastRoutineCheckTime) {
    const dt = parseDateTimeString(permit.lastRoutineCheckTime);
    if (dt) {
      latestDate = dt;
      latestCheckTime = permit.lastRoutineCheckTime;
    }
  }

  if (!latestDate) {
    return {
      latestCheckTime: null,
      elapsedMinutes: null,
      remainingMinutes: 0,
      isOverdue: permit.status === 'working',
      nextDueTime: null,
      routineCount
    };
  }

  const elapsedMinutes = Math.max(0, Math.floor((now.getTime() - latestDate.getTime()) / 60000));
  const remainingMinutes = Math.max(0, 120 - elapsedMinutes);
  const nextDueDate = new Date(latestDate.getTime() + 120 * 60000);
  const nextDueTime = `${String(nextDueDate.getHours()).padStart(2, '0')}:${String(nextDueDate.getMinutes()).padStart(2, '0')}`;

  return {
    latestCheckTime,
    elapsedMinutes,
    remainingMinutes,
    isOverdue: permit.status === 'working' && elapsedMinutes >= 120,
    nextDueTime,
    routineCount
  };
}

export type PermitGasGateStatus = 'missing' | 'unqualified' | 'qualified';

export interface PermitGasApprovalGate {
  allowed: boolean;
  status: PermitGasGateStatus;
  shortLabel: string;
  reason?: string;
}

export interface LatestGasCheckEvaluation {
  hasChecks: boolean;
  latestTime: string | null;
  latestRoundChecks: GasCheckRecordItem[];
  latestQualified: boolean;
  latestUnqualifiedCount: number;
  totalUnqualifiedCount: number;
}

// 按最新一轮检测时间评估当前气体合规状态：
// 若初次检测超标（检测异常），经强制通风并录入新一轮全部合格的复测记录后，状态自动恢复为合格，同时保留历史异常记录备查。
export function evaluateLatestGasChecks(gasChecks: GasCheckRecordItem[] = []): LatestGasCheckEvaluation {
  if (!gasChecks || gasChecks.length === 0) {
    return {
      hasChecks: false,
      latestTime: null,
      latestRoundChecks: [],
      latestQualified: false,
      latestUnqualifiedCount: 0,
      totalUnqualifiedCount: 0
    };
  }

  let latestTime = gasChecks[0].testTime || '';
  let totalUnqualifiedCount = 0;

  for (const item of gasChecks) {
    const t = item.testTime || '';
    if (t.localeCompare(latestTime) > 0) {
      latestTime = t;
    }
    if (item.conclusion === 'unqualified') {
      totalUnqualifiedCount += 1;
    }
  }

  const latestRoundChecks = gasChecks.filter(item => (item.testTime || '') === latestTime);
  const latestUnqualifiedCount = latestRoundChecks.filter(item => item.conclusion === 'unqualified').length;

  return {
    hasChecks: true,
    latestTime: latestTime || null,
    latestRoundChecks,
    latestQualified: latestRoundChecks.length > 0 && latestUnqualifiedCount === 0,
    latestUnqualifiedCount,
    totalUnqualifiedCount
  };
}

// 统一校验“先检测后审批”前置门禁：
// 审批环节必须依赖已录入且最新一轮全部达标合格的气体检测数据；若未检测或最新一轮存在超标，均不可进入审批通过。
export function getPermitGasApprovalGate(permit: ConfinedSpacePermit): PermitGasApprovalGate {
  const evaluation = evaluateLatestGasChecks(permit.gasChecks || []);
  if (!evaluation.hasChecks) {
    return {
      allowed: false,
      status: 'missing',
      shortLabel: '未检测 · 不可通过',
      reason:
        '遵循“先检测后审批”业务顺序：当前作业票尚未录入气体检测数据，审批环节无法通过，请先前往「气体检测管理」完成检测录入。'
    };
  }

  if (!evaluation.latestQualified) {
    return {
      allowed: false,
      status: 'unqualified',
      shortLabel: '检测异常 · 不可通过',
      reason:
        '遵循“先检测后审批”业务顺序：最新一轮气体检测存在超标不合格记录，未达标不可审批通过；请重新通风并前往「气体检测管理」复测达标后再审批。'
    };
  }

  return {
    allowed: true,
    status: 'qualified',
    shortLabel: '检测达标 · 可审批'
  };
}

// 判断某作业票指定审批节点是否满足“先检测后审批”前置条件
export function canApprovePermitStep(
  permit: ConfinedSpacePermit,
  _stepIndex: number
): { allowed: boolean; status: PermitGasGateStatus; shortLabel: string; reason?: string } {
  return getPermitGasApprovalGate(permit);
}

// 判断有限空间是否处于“封舱 / 禁止进入”状态
export function isConfinedSpaceSealed(wf?: WorkfaceRecord | null): boolean {
  if (!wf) return false;
  const s = String(wf.status || '').trim().toLowerCase();
  return (
    s === '禁止进入' ||
    s === 'forbidden' ||
    s === 'restricted' ||
    s === '禁入中' ||
    s === 'paused' ||
    s === '封锁' ||
    s === '封舱' ||
    s === '已封舱' ||
    s === 'sealed' ||
    s === 'completed'
  );
}

// 判断有限空间作业面是否归属于指定造船项目
export function doesWorkfaceMatchProject(
  wf: WorkfaceRecord,
  project: CreatedProjectData
): boolean {
  const wfEquivIds = wf.projectId ? getEquivalentProjectIds(wf.projectId) : [];
  if (wf.projectId && (wf.projectId === project.id || wfEquivIds.includes(project.id))) {
    return true;
  }
  if (wf.linkedProjectIds?.includes(project.id)) {
    return true;
  }
  if (project.shipCode && wf.shipCode && wf.shipCode === project.shipCode) {
    return true;
  }
  if (
    project.name &&
    wf.projectName &&
    (wf.projectName === project.name ||
      wf.projectName.includes(project.name) ||
      project.name.includes(wf.projectName))
  ) {
    return true;
  }
  return false;
}

// 提交审核前实时校验：项目是否已竣工、有限空间是否已封舱/禁止进入
export function validatePermitProjectAndSpace(params: {
  projectId?: string;
  projectName?: string;
  spaceId?: string;
  spaceCode?: string;
  spaceName?: string;
}): { valid: boolean; reason?: string } {
  const liveProjects = getStoredProjects();
  const liveWorkfaces = getAvailableConfinedWorkfaces();

  const matchedSpace = liveWorkfaces.find(
    wf =>
      (params.spaceId && wf.id === params.spaceId) ||
      (params.spaceCode && wf.code === params.spaceCode)
  );

  const equivIds = params.projectId ? getEquivalentProjectIds(params.projectId) : [];
  const wfProjectIds = matchedSpace?.projectId ? getEquivalentProjectIds(matchedSpace.projectId) : [];

  const matchedProject = liveProjects.find(p => {
    if (params.projectId && (p.id === params.projectId || equivIds.includes(p.id))) return true;
    if (matchedSpace?.projectId && (p.id === matchedSpace.projectId || wfProjectIds.includes(p.id))) return true;
    if (
      params.projectName &&
      (p.name === params.projectName ||
        p.name.includes(params.projectName) ||
        params.projectName.includes(p.name))
    ) {
      return true;
    }
    return false;
  });

  if (matchedProject && matchedProject.status === 'completed') {
    return {
      valid: false,
      reason: `所选项目「${matchedProject.name}」已处于竣工状态，不允许提交有限空间作业审核！`
    };
  }

  if (matchedSpace && isConfinedSpaceSealed(matchedSpace)) {
    return {
      valid: false,
      reason: `所选有限空间「${matchedSpace.name}」已处于封舱/禁止进入状态，不允许提交作业申请审核！`
    };
  }

  return { valid: true };
}

// ==================== 有限空间当日 00:00 - 23:59 时段占用与排期冲突校验 ====================

export interface OccupiedSpaceInterval {
  permitId: string;
  permitNo: string;
  applicant: string;
  department: string;
  status: ConfinedPermitStatus;
  statusLabel: string;
  startMin: number; // 0..1438
  endMin: number;   // 1..1439
  startLabel: string; // HH:mm
  endLabel: string;   // HH:mm
  originalStartTime: string;
  originalEndTime: string;
  isCrossDayClipped: boolean;
}

export interface AvailableTimeWindow {
  startMin: number;
  endMin: number;
  startLabel: string;
  endLabel: string;
  durationMinutes: number;
}

export function formatLocalDateOnly(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function minutesToTimeStr(minutes: number): string {
  const clamped = Math.max(0, Math.min(1439, Math.round(minutes)));
  const hh = String(Math.floor(clamped / 60)).padStart(2, '0');
  const mm = String(clamped % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function timeStrToMinutes(timeStr?: string): number | null {
  if (!timeStr) return null;
  const match = /^(\d{2}):(\d{2})$/.exec(timeStr.trim());
  if (!match) return null;
  const hh = Number(match[1]);
  const mm = Number(match[2]);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
  return hh * 60 + mm;
}

/**
 * 判断作业票状态是否占用有限空间（审批中、已通过/作业中均占用；草稿/已驳回/已撤回/已验收/已作废不占用）
 */
export function isPermitOccupyingSpace(status: ConfinedPermitStatus): boolean {
  return (
    status === 'pending_approval' ||
    status === 'working' ||
    status === 'approved' ||
    status === 'pending_acceptance' ||
    status === 'suspended'
  );
}

export function getSpaceOccupancyStatusLabel(status: ConfinedPermitStatus): string {
  if (status === 'pending_approval') return '审批中';
  if (status === 'working' || status === 'approved' || status === 'pending_acceptance' || status === 'suspended') {
    return '已通过';
  }
  return '其他';
}

export function doesPermitMatchProjectAndSpace(
  permit: ConfinedSpacePermit,
  params: {
    projectId?: string;
    projectName?: string;
    spaceId?: string;
    spaceCode?: string;
  }
): boolean {
  const { projectId, projectName, spaceId, spaceCode } = params;
  if (!spaceId && !spaceCode) return false;

  const spaceMatched = Boolean(
    (spaceId && (permit.confinedSpaceId === spaceId || permit.confinedSpaceIds?.includes(spaceId))) ||
    (spaceCode && permit.confinedSpaceCode === spaceCode)
  );
  if (!spaceMatched) return false;

  if (!projectId && !projectName) return true;

  const equivIds = projectId ? getEquivalentProjectIds(projectId) : [];
  const permitEquivIds = permit.projectId ? getEquivalentProjectIds(permit.projectId) : [];

  if (projectId && (permit.projectId === projectId || equivIds.includes(permit.projectId) || permitEquivIds.includes(projectId))) {
    return true;
  }

  if (
    projectName &&
    permit.projectName &&
    (permit.projectName === projectName ||
      permit.projectName.includes(projectName) ||
      projectName.includes(permit.projectName))
  ) {
    return true;
  }

  return false;
}

/**
 * 获取指定项目+有限空间在选中日期（00:00 至 23:59）内的其他票据占用时段列表
 */
export function getOccupiedIntervalsForSpaceOnDate(params: {
  permits: ConfinedSpacePermit[];
  projectId?: string;
  projectName?: string;
  spaceId?: string;
  spaceCode?: string;
  dateStr: string;
  excludePermitId?: string;
}): OccupiedSpaceInterval[] {
  const { permits, projectId, projectName, spaceId, spaceCode, dateStr, excludePermitId } = params;
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr) || (!spaceId && !spaceCode)) {
    return [];
  }

  const dayStart = parseDateTimeString(`${dateStr} 00:00`);
  const dayEnd = parseDateTimeString(`${dateStr} 23:59`);
  if (!dayStart || !dayEnd) return [];

  const dayStartMs = dayStart.getTime();
  const dayEndMs = dayEnd.getTime();
  const results: OccupiedSpaceInterval[] = [];

  for (const permit of permits) {
    if (excludePermitId && permit.id === excludePermitId) continue;
    if (!isPermitOccupyingSpace(permit.status)) continue;
    if (!doesPermitMatchProjectAndSpace(permit, { projectId, projectName, spaceId, spaceCode })) continue;

    const pStart = parseDateTimeString(permit.workStartTime);
    const pEnd = parseDateTimeString(permit.workEndTime);
    if (!pStart || !pEnd || pEnd.getTime() <= pStart.getTime()) continue;

    const pStartMs = pStart.getTime();
    const pEndMs = pEnd.getTime();
    if (pEndMs <= dayStartMs || pStartMs >= dayEndMs) continue;

    const clippedStartMs = Math.max(pStartMs, dayStartMs);
    const clippedEndMs = Math.min(pEndMs, dayEndMs);

    const startMin = Math.max(0, Math.min(1438, Math.floor((clippedStartMs - dayStartMs) / 60000)));
    const endMin = Math.max(1, Math.min(1439, Math.ceil((clippedEndMs - dayStartMs) / 60000)));
    if (endMin <= startMin) continue;

    results.push({
      permitId: permit.id,
      permitNo: permit.permitNo,
      applicant: permit.applicant,
      department: permit.department,
      status: permit.status,
      statusLabel: getSpaceOccupancyStatusLabel(permit.status),
      startMin,
      endMin,
      startLabel: minutesToTimeStr(startMin),
      endLabel: minutesToTimeStr(endMin),
      originalStartTime: permit.workStartTime,
      originalEndTime: permit.workEndTime,
      isCrossDayClipped: pStartMs < dayStartMs || pEndMs > dayEndMs
    });
  }

  return results.sort((a, b) => a.startMin - b.startMin || a.endMin - b.endMin);
}

/**
 * 合并占用区间并计算当日 00:00 - 23:59 内可选择的连续空闲时段
 */
export function getAvailableWindowsForDay(occupied: OccupiedSpaceInterval[]): AvailableTimeWindow[] {
  if (occupied.length === 0) {
    return [
      {
        startMin: 0,
        endMin: 1439,
        startLabel: '00:00',
        endLabel: '23:59',
        durationMinutes: 1439
      }
    ];
  }

  const sorted = [...occupied].sort((a, b) => a.startMin - b.startMin || a.endMin - b.endMin);
  const merged: Array<{ startMin: number; endMin: number }> = [];

  for (const item of sorted) {
    const last = merged[merged.length - 1];
    if (!last || item.startMin > last.endMin) {
      merged.push({ startMin: item.startMin, endMin: item.endMin });
    } else {
      last.endMin = Math.max(last.endMin, item.endMin);
    }
  }

  const windows: AvailableTimeWindow[] = [];
  let cursor = 0;

  for (const block of merged) {
    if (block.startMin > cursor) {
      windows.push({
        startMin: cursor,
        endMin: block.startMin,
        startLabel: minutesToTimeStr(cursor),
        endLabel: minutesToTimeStr(block.startMin),
        durationMinutes: block.startMin - cursor
      });
    }
    cursor = Math.max(cursor, block.endMin);
  }

  if (cursor < 1439) {
    windows.push({
      startMin: cursor,
      endMin: 1439,
      startLabel: minutesToTimeStr(cursor),
      endLabel: '23:59',
      durationMinutes: 1439 - cursor
    });
  }

  return windows;
}

/**
 * 检测 [startMin, endMin] 是否与已有占用区间发生重叠冲突
 */
export function findConflictingOccupiedIntervals(
  startMin: number,
  endMin: number,
  occupied: OccupiedSpaceInterval[]
): OccupiedSpaceInterval[] {
  if (endMin <= startMin) return [];
  return occupied.filter(item => Math.max(startMin, item.startMin) < Math.min(endMin, item.endMin));
}

/**
 * 推荐当日默认可用作业时段（优先白班可用连续区间）
 */
export function getSuggestedFreeRange(
  occupied: OccupiedSpaceInterval[],
  preferredDurationMinutes: number = 240
): { startMin: number; endMin: number } | null {
  const windows = getAvailableWindowsForDay(occupied).filter(w => w.durationMinutes >= 30);
  if (windows.length === 0) {
    const anyWindow = getAvailableWindowsForDay(occupied)[0];
    return anyWindow ? { startMin: anyWindow.startMin, endMin: anyWindow.endMin } : null;
  }

  // 优先尝试落在 08:00 (480) 之后且空间充裕的白天时段
  const daytimeStart = 480;
  for (const w of windows) {
    if (w.endMin >= daytimeStart + 30) {
      const s = Math.max(w.startMin, daytimeStart);
      if (w.endMin - s >= 30) {
        return {
          startMin: s,
          endMin: Math.min(w.endMin, s + preferredDurationMinutes)
        };
      }
    }
  }

  const longest = [...windows].sort((a, b) => b.durationMinutes - a.durationMinutes)[0];
  return {
    startMin: longest.startMin,
    endMin: Math.min(longest.endMin, longest.startMin + preferredDurationMinutes)
  };
}

/**
 * 列出指定项目+有限空间在系统中存在占用排期的日期列表（用于快捷跳转查看）
 */
export function getScheduledDatesForSpace(params: {
  permits: ConfinedSpacePermit[];
  projectId?: string;
  projectName?: string;
  spaceId?: string;
  spaceCode?: string;
  excludePermitId?: string;
}): string[] {
  const { permits, projectId, projectName, spaceId, spaceCode, excludePermitId } = params;
  if (!spaceId && !spaceCode) return [];
  const dates = new Set<string>();

  for (const permit of permits) {
    if (excludePermitId && permit.id === excludePermitId) continue;
    if (!isPermitOccupyingSpace(permit.status)) continue;
    if (!doesPermitMatchProjectAndSpace(permit, { projectId, projectName, spaceId, spaceCode })) continue;

    const pStart = parseDateTimeString(permit.workStartTime);
    const pEnd = parseDateTimeString(permit.workEndTime);
    if (!pStart || !pEnd) continue;

    dates.add(formatLocalDateOnly(pStart));
    const endDateStr = formatLocalDateOnly(pEnd);
    if (pEnd.getHours() > 0 || pEnd.getMinutes() > 0) {
      dates.add(endDateStr);
    }
  }

  return Array.from(dates).sort();
}
