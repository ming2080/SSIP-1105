/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * 有限空间作业票单据状态机与角色操作权限限制矩阵引擎
 * 严格遵循《二、单据状态与操作权限限制矩阵》：
 * - 9 大标准单据状态：草稿、审批中、已驳回、已撤回、作业中（已通过）、待验收、已验收（已关闭）、已拒绝、已作废
 * - 双角色视角隔离：发起人（作业方） vs 审批 / 验收人（管理/安全方）
 */

import {
  ConfinedSpacePermit,
  ConfinedPermitStatus,
  ApprovalStepItem,
  ApprovalHistoryItem,
  ROLE_APPROVAL_CONFIGS,
  buildApprovalStepsForLevel,
  getPermitApprovalHistory,
  formatLocalDateTime,
  canApprovePermitStep
} from './confinedSpacePermitData';

export type CanonicalPermitState =
  | 'draft'
  | 'pending_approval'
  | 'rejected'
  | 'withdrawn'
  | 'working'
  | 'pending_acceptance'
  | 'completed'
  | 'refused'
  | 'cancelled';

export type PermitRolePerspective = 'initiator' | 'approver';

export type PermitActionKey =
  | 'view'
  | 'edit'
  | 'submit'
  | 'physical_delete'
  | 'withdraw'
  | 'approve'
  | 'reject'
  | 'refuse'
  | 'transfer'
  | 'countersign'
  | 'resubmit'
  | 'cancel'
  | 'copy_create'
  | 'report_completion'
  | 'apply_cancel'
  | 'force_stop'
  | 'confirm_acceptance'
  | 'return_acceptance'
  | 'withdraw_acceptance';

export interface PermitStateMeta {
  state: CanonicalPermitState;
  label: string;
  shortLabel: string;
  badgeClass: string;
  dotClass: string;
  tabActiveClass: string;
  initiatorOpsText: string;
  approverOpsText: string;
  constraintText: string;
  isTerminal: boolean;
  isFormLocked: boolean;
}

export const PERMIT_STATE_META: Record<CanonicalPermitState, PermitStateMeta> = {
  draft: {
    state: 'draft',
    label: '草稿',
    shortLabel: '草稿',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-300',
    dotClass: 'bg-slate-400',
    tabActiveClass: 'bg-white text-slate-800 shadow-2xs',
    initiatorOpsText: '编辑、提交、删除',
    approverOpsText: '不可见、无操作',
    constraintText: '表单可自由修改；删除后数据直接清除。',
    isTerminal: false,
    isFormLocked: false
  },
  pending_approval: {
    state: 'pending_approval',
    label: '审批中',
    shortLabel: '审批中',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-300',
    dotClass: 'bg-amber-500 animate-pulse',
    tabActiveClass: 'bg-white text-amber-700 shadow-2xs',
    initiatorOpsText: '查看、撤回（有条件）',
    approverOpsText: '同意、驳回',
    constraintText: '表单锁定不可编辑；若下一节点已审，通常禁止撤回。',
    isTerminal: false,
    isFormLocked: true
  },
  rejected: {
    state: 'rejected',
    label: '已驳回',
    shortLabel: '已驳回',
    badgeClass: 'bg-orange-50 text-orange-800 border-orange-300',
    dotClass: 'bg-orange-500',
    tabActiveClass: 'bg-white text-orange-700 shadow-2xs',
    initiatorOpsText: '编辑、重新提交、作废、复制新建',
    approverOpsText: '仅查看历史记录',
    constraintText: '禁止物理删除；重新提交需保留历史驳回记录。',
    isTerminal: false,
    isFormLocked: false
  },
  withdrawn: {
    state: 'withdrawn',
    label: '已撤回',
    shortLabel: '已撤回',
    badgeClass: 'bg-sky-50 text-sky-800 border-sky-300',
    dotClass: 'bg-sky-500',
    tabActiveClass: 'bg-white text-sky-700 shadow-2xs',
    initiatorOpsText: '编辑、重新提交、作废、复制新建',
    approverOpsText: '仅查看历史记录',
    constraintText: '逻辑同“已驳回”，仅用于区分触发角色。',
    isTerminal: false,
    isFormLocked: false
  },
  working: {
    state: 'working',
    label: '作业中（已通过）',
    shortLabel: '作业中',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-300',
    dotClass: 'bg-emerald-500 animate-pulse',
    tabActiveClass: 'bg-white text-emerald-700 shadow-2xs',
    initiatorOpsText: '查看、确认验收、申请作废',
    approverOpsText: '查看、中止',
    constraintText: '审批内容完全只读；作业票进入有效倒计时，仅允许提交确认验收或触发异常中止。',
    isTerminal: false,
    isFormLocked: true
  },
  pending_acceptance: {
    state: 'pending_acceptance',
    label: '待验收',
    shortLabel: '待验收',
    badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-300',
    dotClass: 'bg-indigo-500 animate-pulse',
    tabActiveClass: 'bg-white text-indigo-700 shadow-2xs',
    initiatorOpsText: '仅查看',
    approverOpsText: '查看、确认验收、验收退回',
    constraintText: '表单只读；验收人需核验现场后才可执行“确认验收”；若不合格则“验收退回”至“作业中”。',
    isTerminal: false,
    isFormLocked: true
  },
  completed: {
    state: 'completed',
    label: '已验收（已关闭）',
    shortLabel: '已验收',
    badgeClass: 'bg-teal-50 text-teal-800 border-teal-300',
    dotClass: 'bg-teal-600',
    tabActiveClass: 'bg-white text-teal-700 shadow-2xs',
    initiatorOpsText: '查看、复制新建',
    approverOpsText: '查看、撤回验收',
    constraintText: '验收人可执行“撤回验收”退回至待验收；发起人全字段只读，仅可查看或复制新建。',
    isTerminal: true,
    isFormLocked: true
  },
  refused: {
    state: 'refused',
    label: '已拒绝',
    shortLabel: '已拒绝',
    badgeClass: 'bg-red-50 text-red-800 border-red-300',
    dotClass: 'bg-red-600',
    tabActiveClass: 'bg-white text-red-700 shadow-2xs',
    initiatorOpsText: '查看、复制新建',
    approverOpsText: '仅查看',
    constraintText: '流程彻底终结，不可编辑与重提，仅可复制内容新建单据。',
    isTerminal: true,
    isFormLocked: true
  },
  cancelled: {
    state: 'cancelled',
    label: '已作废',
    shortLabel: '已作废',
    badgeClass: 'bg-zinc-100 text-zinc-700 border-zinc-300',
    dotClass: 'bg-zinc-500',
    tabActiveClass: 'bg-white text-zinc-700 shadow-2xs',
    initiatorOpsText: '查看、复制新建',
    approverOpsText: '仅查看',
    constraintText: '终态归档，不可恢复；若在“作业中”作废，必须必填作废/中止原因。',
    isTerminal: true,
    isFormLocked: true
  }
};

export const PERMIT_STATE_MACHINE_ORDER: CanonicalPermitState[] = [
  'draft',
  'pending_approval',
  'rejected',
  'withdrawn',
  'working',
  'pending_acceptance',
  'completed',
  'refused',
  'cancelled'
];

export const PERMIT_STATE_MACHINE_LIST: PermitStateMeta[] = PERMIT_STATE_MACHINE_ORDER.map(
  state => PERMIT_STATE_META[state]
);

/**
 * 将存储状态规范映射为 9 大标准单据状态
 */
export function normalizePermitState(status: ConfinedPermitStatus): CanonicalPermitState {
  if (status === 'approved' || status === 'suspended') {
    return 'working';
  }
  return status as CanonicalPermitState;
}

/**
 * 根据登录账号角色自动识别默认操作视角
 */
export function resolveDefaultPermitPerspective(
  user?: { role?: string; username?: string } | null
): PermitRolePerspective {
  const role = user?.role || '';
  if (role.includes('班组长') || role.includes('车间主任') || role.includes('作业员')) {
    return 'initiator';
  }
  if (role.includes('安全') || role.includes('巡检') || role.includes('审核')) {
    return 'approver';
  }
  // 默认管理员/项目经理以发起人视角为主（同时可在页面右上角一键切换双视角）
  return 'initiator';
}

/**
 * 判断审批中单据是否已有节点（包含首节点或后续节点）审批通过
 * 规则：若已有节点（下一节点）已审通过，禁止发起人撤回
 */
export function hasAnyApprovedStep(permit: ConfinedSpacePermit): boolean {
  return (permit.approvalSteps || []).some(
    s => s.stepType !== 'cc' && s.status === 'approved'
  );
}

/**
 * 判断单据对当前角色视角是否可见（草稿对审批/验收人不可见）
 */
export function isPermitVisibleToPerspective(
  permit: ConfinedSpacePermit,
  perspective: PermitRolePerspective
): boolean {
  const state = normalizePermitState(permit.status);
  if (state === 'draft' && perspective === 'approver') {
    return false;
  }
  return true;
}

export interface PermitActionPermissionResult {
  visible: boolean;
  allowed: boolean;
  reason?: string;
}

/**
 * 统一权限限制矩阵校验入口
 */
export function canExecutePermitAction(
  permit: ConfinedSpacePermit,
  action: PermitActionKey,
  perspective: PermitRolePerspective
): PermitActionPermissionResult {
  const state = normalizePermitState(permit.status);

  if (state === 'draft') {
    if (perspective === 'approver') {
      return {
        visible: false,
        allowed: false,
        reason: '草稿状态仅发起人（作业方）可见，管理/安全方不可见且无操作权限'
      };
    }
    const allowed =
      action === 'view' ||
      action === 'edit' ||
      action === 'submit' ||
      action === 'physical_delete';
    return {
      visible: allowed,
      allowed,
      reason: allowed ? undefined : '草稿仅支持编辑、提交或物理删除'
    };
  }

  if (state === 'pending_approval') {
    if (perspective === 'initiator') {
      if (action === 'view') return { visible: true, allowed: true };
      if (action === 'withdraw') {
        const hasApproved = hasAnyApprovedStep(permit);
        return {
          visible: true,
          allowed: !hasApproved,
          reason: hasApproved
            ? '审批流程已有节点签署通过（下一节点已进入审理），禁止发起人撤回'
            : undefined
        };
      }
      if (action === 'edit') {
        return {
          visible: false,
          allowed: false,
          reason: '审批中表单已锁定不可编辑，如需修改请先在首节点审批前执行撤回'
        };
      }
      return {
        visible: false,
        allowed: false,
        reason: '审批中发起人仅可执行查看或有条件撤回'
      };
    }

    // 审批 / 验收人视角
    const isApproverOp =
      action === 'view' ||
      action === 'approve' ||
      action === 'reject';
    if (!isApproverOp) {
      return {
        visible: false,
        allowed: false,
        reason: '审批中管理/安全方仅可执行查看、同意或驳回'
      };
    }
    if (action === 'approve') {
      const gasGate = canApprovePermitStep(permit, 0);
      if (!gasGate.allowed) {
        return {
          visible: true,
          allowed: false,
          reason: gasGate.reason
        };
      }
    }
    return { visible: true, allowed: true };
  }

  if (state === 'rejected' || state === 'withdrawn') {
    if (perspective === 'initiator') {
      if (action === 'physical_delete') {
        return {
          visible: false,
          allowed: false,
          reason: `${PERMIT_STATE_META[state].label}单据禁止物理删除，仅可编辑重提、作废或复制新建`
        };
      }
      const allowed =
        action === 'view' ||
        action === 'edit' ||
        action === 'resubmit' ||
        action === 'cancel' ||
        action === 'copy_create';
      return {
        visible: allowed,
        allowed,
        reason: allowed ? undefined : '当前状态不支持此操作'
      };
    }

    // 审批 / 验收人：仅查看历史记录
    const allowed = action === 'view';
    return {
      visible: allowed,
      allowed,
      reason: allowed ? undefined : `${PERMIT_STATE_META[state].label}单据审批方仅支持查看历史记录`
    };
  }

  if (state === 'working') {
    if (perspective === 'initiator') {
      const allowed =
        action === 'view' ||
        action === 'report_completion' ||
        action === 'apply_cancel';
      return {
        visible: allowed,
        allowed,
        reason: allowed
          ? undefined
          : '作业中（已通过）审批内容完全只读，作业方仅可提交确认验收或申请作废'
      };
    }

    const allowed = action === 'view' || action === 'force_stop';
    return {
      visible: allowed,
      allowed,
      reason: allowed
        ? undefined
        : '作业中（已通过）管理/安全方仅可执行查看或中止'
    };
  }

  if (state === 'pending_acceptance') {
    if (perspective === 'initiator') {
      const allowed = action === 'view';
      return {
        visible: allowed,
        allowed,
        reason: allowed ? undefined : '待验收状态下发起人仅可查看单据'
      };
    }

    const allowed =
      action === 'view' ||
      action === 'confirm_acceptance' ||
      action === 'return_acceptance';
    return {
      visible: allowed,
      allowed,
      reason: allowed ? undefined : '待验收状态下验收方仅可查看、确认验收或验收退回'
    };
  }

  // 终态归档态：completed / refused / cancelled
  if (perspective === 'initiator') {
    const allowed = action === 'view' || action === 'copy_create';
    return {
      visible: allowed,
      allowed,
      reason: allowed
        ? undefined
        : `${PERMIT_STATE_META[state].label}为归档终态，全字段只读，仅可查看或复制新建`
    };
  }

  if (state === 'completed') {
    const allowed = action === 'view' || action === 'withdraw_acceptance';
    return {
      visible: allowed,
      allowed,
      reason: allowed ? undefined : `${PERMIT_STATE_META[state].label}验收人仅支持查看或撤回验收`
    };
  }

  const allowed = action === 'view';
  return {
    visible: allowed,
    allowed,
    reason: allowed ? undefined : `${PERMIT_STATE_META[state].label}为归档终态，审批/验收方仅支持查看`
  };
}

/**
 * 计算作业中（已通过）有效倒计时信息
 */
export interface PermitCountdownInfo {
  label: string;
  isExpired: boolean;
  remainingText: string;
}

export function getPermitCountdownInfo(
  permit: ConfinedSpacePermit,
  now: Date = new Date()
): PermitCountdownInfo | null {
  const state = normalizePermitState(permit.status);
  if (state !== 'working') return null;

  const endSource = permit.countdownEndTime || permit.workEndTime;
  if (!endSource) {
    return {
      label: '有效倒计时 24h',
      isExpired: false,
      remainingText: '有效期 24 小时'
    };
  }

  const normalized = endSource.trim().replace(' ', 'T');
  const endDate = new Date(normalized);
  if (Number.isNaN(endDate.getTime())) {
    return {
      label: '有效窗口内',
      isExpired: false,
      remainingText: `${permit.workStartTime.substring(5, 16)} ~ ${permit.workEndTime.substring(5, 16)}`
    };
  }

  const diffMs = endDate.getTime() - now.getTime();
  if (diffMs <= 0) {
    const overHours = Math.floor(Math.abs(diffMs) / 3600000);
    return {
      label: overHours > 24 ? '已超有效时窗' : `已超时 ${overHours}h`,
      isExpired: true,
      remainingText: `截止 ${endSource.substring(5, 16)}`
    };
  }

  const hours = Math.floor(diffMs / 3600000);
  const mins = Math.floor((diffMs % 3600000) / 60000);
  return {
    label: `剩余 ${hours}h ${String(mins).padStart(2, '0')}m`,
    isExpired: false,
    remainingText: `有效期至 ${endSource.substring(5, 16)}`
  };
}

/**
 * 状态机业务流转构建器：提交草稿 -> 审批中
 */
export function transitionSubmitDraft(
  permit: ConfinedSpacePermit,
  operatorName: string
): ConfinedSpacePermit {
  const nowStr = formatLocalDateTime(new Date());
  const prevHistory = getPermitApprovalHistory(permit);
  const maxRound = prevHistory.reduce((max, item) => Math.max(max, item.round || 1), 1);
  const steps = buildApprovalStepsForLevel(permit.level);

  return {
    ...permit,
    status: 'pending_approval',
    approvalSteps: steps,
    approvalHistory: [
      ...prevHistory,
      {
        id: `AH-${Date.now()}-submit`,
        round: maxRound,
        action: 'submitted',
        roleName: '提交作业审批',
        operatorName,
        time: nowStr,
        comment: `提交${permit.confinedSpaceName}有限空间作业审批申请，进入审批队列。`
      }
    ],
    updatedAt: `${nowStr}:00`
  };
}

/**
 * 状态机业务流转构建器：发起人撤回 (审批中 -> 已撤回)
 */
export function transitionWithdrawPending(
  permit: ConfinedSpacePermit,
  operatorName: string,
  reason?: string
): ConfinedSpacePermit {
  const nowStr = formatLocalDateTime(new Date());
  const prevHistory = getPermitApprovalHistory(permit);
  const maxRound = prevHistory.reduce((max, item) => Math.max(max, item.round || 1), 1);
  const finalReason = reason?.trim() || '发起人主动撤回作业票申请，等待修改调整。';

  return {
    ...permit,
    status: 'withdrawn',
    withdrawInfo: {
      reason: finalReason,
      operatorName,
      time: nowStr
    },
    approvalHistory: [
      ...prevHistory,
      {
        id: `AH-${Date.now()}-withdraw`,
        round: maxRound,
        action: 'withdrawn',
        roleName: '发起人主动撤回',
        operatorName,
        time: nowStr,
        comment: finalReason
      }
    ],
    updatedAt: `${nowStr}:00`
  };
}

/**
 * 状态机业务流转构建器：作废 / 申请作废 / 强制中止（作废） -> 已作废
 */
export function transitionCancelPermit(
  permit: ConfinedSpacePermit,
  operatorName: string,
  perspective: PermitRolePerspective,
  reason: string,
  isForced: boolean = false
): ConfinedSpacePermit {
  const nowStr = formatLocalDateTime(new Date());
  const prevHistory = getPermitApprovalHistory(permit);
  const maxRound = prevHistory.reduce((max, item) => Math.max(max, item.round || 1), 1);
  const fromState = normalizePermitState(permit.status);

  const actionType: ApprovalHistoryItem['action'] = isForced ? 'forced_stop' : 'cancelled';
  const roleLabel = isForced
    ? '管理/安全方中止'
    : fromState === 'working'
      ? '发起人申请作废'
      : '发起人作废单据';

  return {
    ...permit,
    status: 'cancelled',
    isBoardHung: false,
    enteredWorkerCount: 0,
    cancellationInfo: {
      reason: reason.trim(),
      operatorName,
      roleType: perspective,
      time: nowStr,
      fromStatus: permit.status,
      isForced
    },
    approvalHistory: [
      ...prevHistory,
      {
        id: `AH-${Date.now()}-cancel`,
        round: maxRound,
        action: actionType,
        roleName: roleLabel,
        operatorName,
        time: nowStr,
        rejectReason: reason.trim(),
        comment: isForced
          ? `作业票已被管理/安全方中止：${reason.trim()}`
          : `单据已作废归档：${reason.trim()}`
      }
    ],
    updatedAt: `${nowStr}:00`
  };
}

/**
 * 状态机业务流转构建器：发起人确认验收 (作业中 -> 待验收)
 */
export function transitionReportCompletion(
  permit: ConfinedSpacePermit,
  operatorName: string,
  note?: string
): ConfinedSpacePermit {
  const nowStr = formatLocalDateTime(new Date());
  const prevHistory = getPermitApprovalHistory(permit);
  const maxRound = prevHistory.reduce((max, item) => Math.max(max, item.round || 1), 1);
  const finalNote = note?.trim() || '现场施工已完工，人员与工器具全部撤离清场，提交确认验收。';

  return {
    ...permit,
    status: 'pending_acceptance',
    acceptanceReturnReason: undefined,
    completionReport: {
      reporterName: operatorName,
      reportTime: nowStr,
      note: finalNote
    },
    approvalHistory: [
      ...prevHistory,
      {
        id: `AH-${Date.now()}-report`,
        round: maxRound,
        action: 'reported_completion',
        roleName: '发起人确认验收',
        operatorName,
        time: nowStr,
        comment: finalNote
      }
    ],
    updatedAt: `${nowStr}:00`
  };
}

/**
 * 状态机业务流转构建器：验收退回 (待验收 -> 作业中)
 */
export function transitionReturnAcceptance(
  permit: ConfinedSpacePermit,
  operatorName: string,
  reason: string
): ConfinedSpacePermit {
  const nowStr = formatLocalDateTime(new Date());
  const prevHistory = getPermitApprovalHistory(permit);
  const maxRound = prevHistory.reduce((max, item) => Math.max(max, item.round || 1), 1);

  return {
    ...permit,
    status: 'working',
    acceptanceReturnReason: reason.trim(),
    approvalHistory: [
      ...prevHistory,
      {
        id: `AH-${Date.now()}-return-acc`,
        round: maxRound,
        action: 'acceptance_returned',
        roleName: '验收方现场核验退回',
        operatorName,
        time: nowStr,
        rejectReason: reason.trim(),
        comment: `现场核验不合格，已退回至“作业中”继续整改：${reason.trim()}`
      }
    ],
    updatedAt: `${nowStr}:00`
  };
}

/**
 * 状态机业务流转构建器：验收方撤回验收 (已验收 -> 待验收)
 */
export function transitionWithdrawAcceptance(
  permit: ConfinedSpacePermit,
  operatorName: string,
  reason?: string
): ConfinedSpacePermit {
  const nowStr = formatLocalDateTime(new Date());
  const prevHistory = getPermitApprovalHistory(permit);
  const maxRound = prevHistory.reduce((max, item) => Math.max(max, item.round || 1), 1);
  const finalReason = reason?.trim() || '验收人撤回已确认验收状态，单据恢复为“待验收”重新核验。';

  return {
    ...permit,
    status: 'pending_acceptance',
    closeConfirmation: undefined,
    approvalHistory: [
      ...prevHistory,
      {
        id: `AH-${Date.now()}-withdraw-acc`,
        round: maxRound,
        action: 'withdrawn_acceptance',
        roleName: '验收方撤回验收',
        operatorName,
        time: nowStr,
        comment: finalReason
      }
    ],
    updatedAt: `${nowStr}:00`
  };
}

/**
 * 状态机业务流转构建器：审批人拒绝 (审批中 -> 已拒绝，流程彻底终结)
 */
export function transitionRefusePermit(
  permit: ConfinedSpacePermit,
  stepIndex: number,
  operatorName: string,
  reason: string
): ConfinedSpacePermit {
  const nowStr = formatLocalDateTime(new Date());
  const targetStep = permit.approvalSteps[stepIndex];
  const prevHistory = getPermitApprovalHistory(permit);
  const currentRound = prevHistory.reduce((max, item) => Math.max(max, item.round || 1), 1);

  const updatedSteps = permit.approvalSteps.map((s, idx) => {
    if (idx === stepIndex) {
      return {
        ...s,
        approverName: operatorName,
        status: 'rejected' as const,
        rejectReason: reason.trim(),
        comment: `【流程终结拒绝】${reason.trim()}`,
        time: nowStr
      };
    }
    if (idx > stepIndex && s.status === 'pending') {
      return {
        ...s,
        status: 'skipped' as const
      };
    }
    return s;
  });

  return {
    ...permit,
    status: 'refused',
    isBoardHung: false,
    approvalSteps: updatedSteps,
    refusalInfo: {
      reason: reason.trim(),
      operatorName,
      roleName: targetStep?.roleName || `第${stepIndex + 1}级审批`,
      time: nowStr
    },
    approvalHistory: [
      ...prevHistory,
      {
        id: `AH-${Date.now()}-refuse`,
        round: currentRound,
        action: 'refused',
        roleName: targetStep?.roleName || `第${stepIndex + 1}级审批`,
        operatorName,
        time: nowStr,
        rejectReason: reason.trim(),
        comment: `流程彻底终结（拒绝）：${reason.trim()}`
      }
    ],
    updatedAt: `${nowStr}:00`
  };
}

/**
 * 状态机业务流转构建器：转审 (保持审批中，将当前节点转交指定审批人)
 */
export function transitionTransferApprovalStep(
  permit: ConfinedSpacePermit,
  stepIndex: number,
  operatorName: string,
  targetApprover: string,
  reason: string
): ConfinedSpacePermit {
  const nowStr = formatLocalDateTime(new Date());
  const targetStep = permit.approvalSteps[stepIndex];
  const prevHistory = getPermitApprovalHistory(permit);
  const currentRound = prevHistory.reduce((max, item) => Math.max(max, item.round || 1), 1);

  const updatedSteps = permit.approvalSteps.map((s, idx) => {
    if (idx !== stepIndex) return s;
    return {
      ...s,
      transferredFrom: operatorName,
      transferredTo: targetApprover.trim(),
      approverScope: `已转审给：${targetApprover.trim()}（原节点：${s.roleName}）`,
      comment: reason.trim()
    };
  });

  return {
    ...permit,
    status: 'pending_approval',
    approvalSteps: updatedSteps,
    approvalHistory: [
      ...prevHistory,
      {
        id: `AH-${Date.now()}-transfer`,
        round: currentRound,
        action: 'transferred',
        roleName: targetStep?.roleName || `第${stepIndex + 1}级审批`,
        operatorName,
        time: nowStr,
        comment: `由 ${operatorName} 转审至【${targetApprover.trim()}】：${reason.trim()}`
      }
    ],
    updatedAt: `${nowStr}:00`
  };
}

/**
 * 状态机业务流转构建器：加签 (保持审批中，在当前节点前或后插入加签节点)
 */
export function transitionCountersignApprovalStep(
  permit: ConfinedSpacePermit,
  stepIndex: number,
  operatorName: string,
  countersignTarget: string,
  position: 'before' | 'after',
  note: string
): ConfinedSpacePermit {
  const nowStr = formatLocalDateTime(new Date());
  const currentStep = permit.approvalSteps[stepIndex];
  const prevHistory = getPermitApprovalHistory(permit);
  const currentRound = prevHistory.reduce((max, item) => Math.max(max, item.round || 1), 1);

  const newStep: ApprovalStepItem = {
    roleName: `加签核查 · ${countersignTarget.trim()}`,
    stepType: 'approval',
    approverName: '',
    approverScope:
      ROLE_APPROVAL_CONFIGS[countersignTarget.trim()]?.approverScope ||
      `由 ${operatorName} 发起${position === 'before' ? '前加签' : '后加签'} · 指定核签人：${countersignTarget.trim()}`,
    status: 'pending',
    isCountersign: true,
    countersignPosition: position,
    countersignBy: operatorName
  };

  const insertIndex = position === 'before' ? stepIndex : stepIndex + 1;
  const updatedSteps = [...permit.approvalSteps];
  updatedSteps.splice(insertIndex, 0, newStep);

  return {
    ...permit,
    status: 'pending_approval',
    approvalSteps: updatedSteps,
    approvalHistory: [
      ...prevHistory,
      {
        id: `AH-${Date.now()}-countersign`,
        round: currentRound,
        action: 'countersigned',
        roleName: `${currentStep?.roleName || '审批节点'} · ${position === 'before' ? '前加签' : '后加签'}`,
        operatorName,
        time: nowStr,
        comment: `在「${currentStep?.roleName || '当前节点'}」${position === 'before' ? '之前' : '之后'}加签【${countersignTarget.trim()}】：${note.trim()}`
      }
    ],
    updatedAt: `${nowStr}:00`
  };
}
