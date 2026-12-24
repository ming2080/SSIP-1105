/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * 福建东南造船有限公司 - 有限空间作业票多级会签审批中心
 * 特性：
 * 1. 聚焦待审批、已驳回与已会签作业票，直观展示多级会签流转进度条
 * 2. 支持一键直达当前待审节点签批，签批人强制锁定当前登录账号
 * 3. 与作业票管理台账实时双向联动
 */

import React, { useState, useMemo, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  FileSignature,
  Clock,
  AlertTriangle,
  Search,
  UserCheck,
  Layers,
  Check,
  RotateCcw,
  Undo2,
  Eye,
  X,
  Lock,
  Calendar
} from 'lucide-react';
import {
  ConfinedSpacePermit,
  ApprovalStepItem,
  ApprovalHistoryItem,
  getStoredConfinedPermits,
  saveStoredConfinedPermits,
  getAvailableConfinedWorkfaces,
  canApprovePermitStep,
  getPermitGasApprovalGate,
  getPermitApprovalHistory,
  formatLocalDateTime
} from '@/src/data/confinedSpacePermitData';
import {
  getReconciledSystemUsers,
  getStoredPersonnelList,
  resolveSessionIdentity,
  ResolvedSessionIdentity,
  evaluateUserStepApprovalAuth,
  resolveCcRecipientsForStep,
  switchActiveSessionUser,
  isSystemUserEnabled,
  isPersonnelActive,
  isUserAssignedRegionalSafetyForProject
} from '@/src/data/userPersonnelLink';
import {
  SystemUser,
  PermitApprovalRole,
  PERMIT_APPROVAL_ROLE_OPTIONS
} from '@/src/data/userManagementData';
import { DhrPersonnelItem } from '@/src/data/dhrPersonnelData';
import { getStoredProjects, getEquivalentProjectIds } from '@/src/data/mockProjects';
import { APP_EVENTS, SessionUserDetail, onAppEvents } from '@/src/lib/eventBus';
import { WorkfaceRecord } from '@/src/data/workfaceData';
import { ViewType } from '@/src/types';
import { ConfinedSpacePermitDetailModal } from './ConfinedSpacePermitDetailModal';
import { StepApprovalModal, SignerAuditMeta } from './StepApprovalModal';
import { TeamTreeSelect, doesDeptMatchPersonnel } from '@/src/components/common/TeamTreeSelect';

interface JobApprovalViewProps {
  currentUser?: Partial<SessionUserDetail> | null;
  onNavigate?: (view: ViewType) => void;
  initialApprovalTab?: 'pending' | 'my_approved' | 'cc_me';
  targetPermitId?: string;
}

type ApprovalStage = 'pending' | 'in_progress' | 'approved' | 'rejected' | 'cancelled';
type ApprovalFilterTab = 'pending' | 'my_approved' | 'cc_me';

function getPermitApprovalStage(p: ConfinedSpacePermit): ApprovalStage | null {
  if (p.status === 'draft' || p.status === 'withdrawn' || p.status === 'refused') return null;
  if (p.status === 'cancelled') return 'cancelled';
  if (p.status === 'rejected') return 'rejected';
  if (
    p.status === 'approved' ||
    p.status === 'working' ||
    p.status === 'pending_acceptance' ||
    p.status === 'completed' ||
    p.status === 'suspended'
  ) {
    return 'approved';
  }
  if (p.status === 'pending_approval' && getPermitGasApprovalGate(p).allowed) {
    const approvedCount = p.approvalSteps.filter(s => s.stepType !== 'cc' && s.status === 'approved').length;
    return approvedCount > 0 ? 'in_progress' : 'pending';
  }
  return null;
}

function matchesCurrentIdentity(
  identity: ResolvedSessionIdentity,
  record: {
    userId?: number | string;
    username?: string;
    empId?: string;
    empCode?: string;
    name?: string;
  }
): boolean {
  if (identity.user?.userId !== undefined && record.userId !== undefined && String(identity.user.userId) === String(record.userId)) {
    return true;
  }
  if (identity.username && record.username && identity.username.trim().toLowerCase() === record.username.trim().toLowerCase()) {
    return true;
  }
  if (identity.empId && record.empId && identity.empId.trim() === record.empId.trim()) {
    return true;
  }
  if (identity.empCode && record.empCode && identity.empCode.trim().toLowerCase() === record.empCode.trim().toLowerCase()) {
    return true;
  }
  if (identity.displayName && record.name) {
    const target = identity.displayName.trim();
    const rawName = record.name.trim();
    if (
      target &&
      (rawName === target ||
        rawName.startsWith(`${target} `) ||
        rawName.startsWith(`${target}(`) ||
        rawName.startsWith(`${target}（`) ||
        rawName.includes(`${target}(`) ||
        rawName.includes(`${target}（`))
    ) {
      return true;
    }
  }
  return false;
}

function isPermitPendingApproval(p: ConfinedSpacePermit): boolean {
  return (
    p.status === 'pending_approval' &&
    getPermitGasApprovalGate(p).allowed &&
    p.approvalSteps.some(s => s.stepType !== 'cc' && s.status === 'pending')
  );
}

/** 判断当前登录用户是否具备指定审批节点的权限（或为该项目的区域安全员） */
function hasNodePermissionForStep(
  p: ConfinedSpacePermit,
  step: ApprovalStepItem | undefined,
  identity: ResolvedSessionIdentity
): boolean {
  if (!step || step.stepType === 'cc') return false;
  const user = identity.user;
  const standaloneRoles = identity.permitApprovalRoles || [];
  const isAdminFallback = Boolean(user && user.userName === 'admin' && standaloneRoles.length >= 4);

  if (step.roleName === '安全环保部区域安全员') {
    if (isAdminFallback) return true;
    return Boolean(user && isUserAssignedRegionalSafetyForProject(user, p.projectId));
  }
  return standaloneRoles.includes(step.roleName as PermitApprovalRole);
}

/** 待审批列表可见性：过滤掉无该节点权限或非本项目区域安全员的票据记录 */
function isPermitVisibleInPendingTab(
  p: ConfinedSpacePermit,
  stepAuth: ReturnType<typeof evaluateUserStepApprovalAuth> | undefined,
  identity: ResolvedSessionIdentity
): boolean {
  if (!isPermitPendingApproval(p)) return false;
  if (!stepAuth) return false;
  if (stepAuth.status === 'role_mismatch' || stepAuth.status === 'project_mismatch') {
    return false;
  }
  const firstPendingIdx = p.approvalSteps.findIndex(s => s.stepType !== 'cc' && s.status === 'pending');
  const currentStep = firstPendingIdx >= 0 ? p.approvalSteps[firstPendingIdx] : undefined;
  return hasNodePermissionForStep(p, currentStep, identity);
}

/**
 * 查找当前登录用户可撤销的已审批节点：
 * 仅当单据处于审批中或已驳回态，且当前用户审批处理过的节点之后无任何已审批/已驳回节点时，允许撤销并重新审批
 */
function findRevocableApprovalStep(
  p: ConfinedSpacePermit,
  identity: ResolvedSessionIdentity
): { stepIndex: number; step: ApprovalStepItem } | null {
  if (p.status !== 'pending_approval' && p.status !== 'rejected') {
    return null;
  }

  let lastProcessedIdx = -1;
  for (let i = p.approvalSteps.length - 1; i >= 0; i--) {
    const s = p.approvalSteps[i];
    if (s.stepType === 'cc') continue;
    if (s.status === 'approved' || s.status === 'rejected') {
      lastProcessedIdx = i;
      break;
    }
  }
  if (lastProcessedIdx < 0) return null;

  const lastStep = p.approvalSteps[lastProcessedIdx];
  const isMine = matchesCurrentIdentity(identity, {
    userId: lastStep.approverUserId,
    username: lastStep.approverUsername,
    empId: lastStep.approverEmpId,
    empCode: lastStep.approverEmpCode,
    name: lastStep.approverName
  });

  if (!isMine) return null;
  return { stepIndex: lastProcessedIdx, step: lastStep };
}

/** 判断指定待审节点最近一次由当前用户触发的动作是否为“撤销审批”（用于文案提示“重新审批”） */
function hasCurrentUserRevokedStep(
  p: ConfinedSpacePermit,
  roleName: string,
  identity: ResolvedSessionIdentity
): boolean {
  const history = getPermitApprovalHistory(p);
  for (let i = history.length - 1; i >= 0; i--) {
    const item = history[i];
    if (item.roleName !== roleName) continue;
    if (
      item.action === 'approval_revoked' &&
      matchesCurrentIdentity(identity, {
        userId: item.operatorUserId,
        username: item.operatorUsername,
        empId: item.operatorEmpId,
        empCode: item.operatorEmpCode,
        name: item.operatorName
      })
    ) {
      return true;
    }
    if (item.action === 'approved' || item.action === 'rejected') {
      return false;
    }
  }
  return false;
}

function isPermitMyApproved(p: ConfinedSpacePermit, identity: ResolvedSessionIdentity): boolean {
  if (p.status === 'draft') return false;

  const matchedStep = p.approvalSteps.some(
    s =>
      s.stepType !== 'cc' &&
      (s.status === 'approved' || s.status === 'rejected') &&
      matchesCurrentIdentity(identity, {
        userId: s.approverUserId,
        username: s.approverUsername,
        empId: s.approverEmpId,
        empCode: s.approverEmpCode,
        name: s.approverName
      })
  );
  if (matchedStep) return true;

  const approvalActions = new Set([
    'approved',
    'rejected',
    'approval_revoked',
    'refused',
    'transferred',
    'countersigned',
    'accepted',
    'acceptance_returned',
    'forced_stop'
  ]);
  const history = getPermitApprovalHistory(p);
  return history.some(
    item =>
      approvalActions.has(item.action) &&
      matchesCurrentIdentity(identity, {
        userId: item.operatorUserId,
        username: item.operatorUsername,
        empId: item.operatorEmpId,
        empCode: item.operatorEmpCode,
        name: item.operatorName
      })
  );
}

function isPermitCcToMe(p: ConfinedSpacePermit, identity: ResolvedSessionIdentity): boolean {
  if (p.status === 'draft' || p.status === 'withdrawn') return false;

  const deliveredCcSteps = p.approvalSteps.filter(s => s.stepType === 'cc' && s.status === 'approved');
  if (deliveredCcSteps.length === 0) return false;

  return deliveredCcSteps.some(ccStep => {
    if (Array.isArray(ccStep.ccRecipients) && ccStep.ccRecipients.length > 0) {
      return ccStep.ccRecipients.some(r =>
        matchesCurrentIdentity(identity, {
          userId: r.userId,
          username: r.userName,
          empId: r.empId,
          empCode: r.empCode,
          name: r.empName
        })
      );
    }

    if (
      ccStep.approverName &&
      ((identity.displayName && ccStep.approverName.includes(identity.displayName)) ||
        (identity.empCode && ccStep.approverName.includes(identity.empCode)))
    ) {
      return true;
    }

    if (
      ccStep.roleName === '安全环保部区域安全员' &&
      identity.user &&
      isUserAssignedRegionalSafetyForProject(identity.user, p.projectId)
    ) {
      return true;
    }

    return false;
  });
}

export function JobApprovalView({ currentUser, onNavigate, initialApprovalTab, targetPermitId }: JobApprovalViewProps) {
  const [permits, setPermits] = useState<ConfinedSpacePermit[]>(() => getStoredConfinedPermits());
  const [confinedWorkfaces, setConfinedWorkfaces] = useState<WorkfaceRecord[]>(() => getAvailableConfinedWorkfaces());
  const [projects, setProjects] = useState(() => getStoredProjects());
  const [systemUsers, setSystemUsers] = useState<SystemUser[]>(() => getReconciledSystemUsers());
  const [personnelList, setPersonnelList] = useState<DhrPersonnelItem[]>(() => getStoredPersonnelList());
  const [activeFilterTab, setActiveFilterTab] = useState<ApprovalFilterTab>(() => initialApprovalTab || 'pending');
  const [searchKeyword, setSearchKeyword] = useState<string>('');
  const [levelFilter, setLevelFilter] = useState<string>('all');
  const [projectFilter, setProjectFilter] = useState<string>('all');
  const [spaceFilter, setSpaceFilter] = useState<string>('all');
  const [departmentFilter, setDepartmentFilter] = useState<string>('all');
  const [approvalStageFilter, setApprovalStageFilter] = useState<'all' | ApprovalStage>('all');
  const [workStartDate, setWorkStartDate] = useState<string>('');
  const [workEndDate, setWorkEndDate] = useState<string>('');

  // 响应来自系统通知的审批页签与目标作业票定位
  useEffect(() => {
    if (initialApprovalTab) {
      setActiveFilterTab(initialApprovalTab);
    }
    if (targetPermitId) {
      const latestPermits = getStoredConfinedPermits();
      const matched = latestPermits.find(p => p.id === targetPermitId || p.permitNo === targetPermitId);
      if (matched) {
        setSearchKeyword(matched.permitNo);
      }
    }
  }, [initialApprovalTab, targetPermitId]);

  const currentIdentity = useMemo(
    () => resolveSessionIdentity(currentUser, systemUsers, personnelList),
    [currentUser, systemUsers, personnelList]
  );

  // 可用于快速切换审批视角的实名在职启用账号
  const switchableApproverUsers = useMemo(() => {
    const pMap = new Map<string, DhrPersonnelItem>(personnelList.map(p => [p.empID, p]));
    return systemUsers.filter(u => {
      if (!isSystemUserEnabled(u)) return false;
      if (u.accountType === 'public_terminal') return false;
      const p = u.empId ? pMap.get(u.empId) : undefined;
      return Boolean(p && isPersonnelActive(p));
    });
  }, [systemUsers, personnelList]);

  // 详情/会签弹窗状态
  const [selectedPermitForDetail, setSelectedPermitForDetail] = useState<ConfinedSpacePermit | null>(null);
  const [detailReadOnly, setDetailReadOnly] = useState<boolean>(false);
  const [detailInitialTab, setDetailInitialTab] = useState<'overview' | 'approval'>('overview');

  // 一键直达当前待审节点签署弹窗状态
  const [quickSignTarget, setQuickSignTarget] = useState<{
    permit: ConfinedSpacePermit;
    stepIndex: number;
  } | null>(null);

  // 撤销审批确认弹窗状态（用于“我的审批”中后续节点未通过时撤销并重新审批）
  const [revokeTarget, setRevokeTarget] = useState<{
    permit: ConfinedSpacePermit;
    stepIndex: number;
    step: ApprovalStepItem;
  } | null>(null);
  const [revokeReason, setRevokeReason] = useState<string>('');

  // 多作业区域浮层状态（fixed 定位避免被表格 overflow-x-auto 裁切）
  const [activeSpacePopover, setActiveSpacePopover] = useState<{
    permitId: string;
    top: number;
    left: number;
    pinned: boolean;
  } | null>(null);
  const spacePopoverTimerRef = useRef<number | null>(null);

  const clearSpacePopoverTimer = () => {
    if (spacePopoverTimerRef.current !== null) {
      window.clearTimeout(spacePopoverTimerRef.current);
      spacePopoverTimerRef.current = null;
    }
  };

  const getPermitSpaces = (p: ConfinedSpacePermit) => {
    const rawNames = (p.confinedSpaceName || '')
      .split(/[、,，]/)
      .map(s => s.trim())
      .filter(Boolean);
    const rawCodes = (p.confinedSpaceCode || '')
      .split(/\s*\/\s*/)
      .map(s => s.trim())
      .filter(Boolean);
    const ids = p.confinedSpaceIds && p.confinedSpaceIds.length > 0
      ? p.confinedSpaceIds
      : (p.confinedSpaceId ? [p.confinedSpaceId] : []);

    if (rawNames.length > 0) {
      return rawNames.map((name, idx) => {
        const wf = confinedWorkfaces.find(
          w => (ids[idx] && w.id === ids[idx]) || w.name === name || (rawCodes[idx] && w.code === rawCodes[idx])
        );
        return {
          name,
          code: wf?.code || rawCodes[idx] || '',
          level: wf?.modelLevelName || (rawNames.length === 1 ? p.modelLevelName : '')
        };
      });
    }
    return [{ name: p.confinedSpaceName || '-', code: p.confinedSpaceCode || '', level: p.modelLevelName || '' }];
  };

  const openSpacePopover = (permitId: string, anchorEl: HTMLElement, pinned: boolean) => {
    clearSpacePopoverTimer();
    const rect = anchorEl.getBoundingClientRect();
    const popoverWidth = 288;
    const estimatedHeight = 250;
    const left = Math.max(12, Math.min(rect.left, window.innerWidth - popoverWidth - 12));
    const openAbove = window.innerHeight - rect.bottom < estimatedHeight && rect.top > estimatedHeight;
    const top = openAbove ? Math.max(12, rect.top - estimatedHeight - 6) : rect.bottom + 6;

    setActiveSpacePopover(prev => {
      if (pinned && prev?.permitId === permitId && prev.pinned) {
        return null;
      }
      return {
        permitId,
        top,
        left,
        pinned: pinned || Boolean(prev?.permitId === permitId && prev.pinned)
      };
    });
  };

  const scheduleCloseSpacePopover = () => {
    clearSpacePopoverTimer();
    spacePopoverTimerRef.current = window.setTimeout(() => {
      setActiveSpacePopover(prev => (prev && !prev.pinned ? null : prev));
    }, 160);
  };

  useEffect(() => {
    const handleSync = () => {
      setPermits(getStoredConfinedPermits());
      setConfinedWorkfaces(getAvailableConfinedWorkfaces());
      setProjects(getStoredProjects());
      setSystemUsers(getReconciledSystemUsers());
      setPersonnelList(getStoredPersonnelList());
    };
    return onAppEvents(
      [
        APP_EVENTS.CONFINED_PERMIT_CHANGED,
        APP_EVENTS.WORKFACES_CHANGED,
        APP_EVENTS.SYSTEM_USERS_UPDATED,
        APP_EVENTS.PERSONNEL_UPDATED,
        APP_EVENTS.DEPARTMENTS_UPDATED,
        APP_EVENTS.SHIPYARD_PROJECTS_UPDATED
      ],
      handleSync
    );
  }, []);

  useEffect(() => {
    if (!activeSpacePopover) return;
    const handleOutsideClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-space-popover="true"]') || target?.closest('[data-space-trigger="true"]')) {
        return;
      }
      setActiveSpacePopover(null);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveSpacePopover(null);
    };
    const handleResize = () => setActiveSpacePopover(null);
    const handleScroll = (e: Event) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest?.('[data-space-popover="true"]')) {
        return;
      }
      setActiveSpacePopover(null);
    };

    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleResize);
    window.addEventListener('scroll', handleScroll, true);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('scroll', handleScroll, true);
    };
  }, [activeSpacePopover]);

  useEffect(() => {
    return () => clearSpacePopoverTimer();
  }, []);

  const handleUpdatePermit = (updatedPermit: ConfinedSpacePermit) => {
    const updated = permits.map(p => (p.id === updatedPermit.id ? updatedPermit : p));
    setPermits(updated);
    saveStoredConfinedPermits(updated);
    if (selectedPermitForDetail?.id === updatedPermit.id) {
      setSelectedPermitForDetail(updatedPermit);
    }
  };

  // 一键直达节点签批提交（强制落盘实名用户 + 关联人员档案审计信息，二级终审自动抄送实名安全员）
  const handleQuickStepApprovalSubmit = (
    stepIndex: number,
    decision: 'approved' | 'rejected',
    comment: string,
    checkedItems: string[],
    rejectReason?: string,
    signerName?: string,
    signerMeta?: SignerAuditMeta
  ) => {
    if (!quickSignTarget) return;
    const targetPermit = quickSignTarget.permit;
    const auth = evaluateUserStepApprovalAuth(targetPermit, stepIndex, currentUser, systemUsers, personnelList);
    if (decision === 'approved' && !auth.canApprove) {
      return;
    }
    if (decision === 'rejected' && !auth.canReject) {
      return;
    }

    const nowTimeStr = formatLocalDateTime(new Date());
    const targetStep = targetPermit.approvalSteps[stepIndex];
    const resolvedOperator = signerMeta?.approverName || signerName?.trim() || currentIdentity.signerLabel || '岗位授权人';

    let updatedSteps = targetPermit.approvalSteps.map((s, idx) => {
      if (idx === stepIndex) {
        return {
          ...s,
          approverName: resolvedOperator,
          approverUserId: signerMeta?.approverUserId ?? currentIdentity.user?.userId,
          approverUsername: signerMeta?.approverUsername ?? currentIdentity.username,
          approverEmpId: signerMeta?.approverEmpId ?? currentIdentity.empId,
          approverEmpCode: signerMeta?.approverEmpCode ?? currentIdentity.empCode,
          approverDeptName: signerMeta?.approverDeptName ?? currentIdentity.deptName,
          approverPostName: signerMeta?.approverPostName ?? currentIdentity.postName,
          status: decision,
          comment: comment || s.comment,
          checkedItems,
          rejectReason,
          time: nowTimeStr
        };
      }
      return s;
    });

    const prevHistory = getPermitApprovalHistory(targetPermit);
    const currentRound = prevHistory.reduce((max, item) => Math.max(max, item.round || 1), 1);
    const appendedHistory: ApprovalHistoryItem[] = [
      ...prevHistory,
      {
        id: `AH-${Date.now()}-${stepIndex}`,
        round: currentRound,
        action: decision,
        roleName: targetStep?.roleName || `第${stepIndex + 1}级审批`,
        operatorName: resolvedOperator,
        operatorUserId: signerMeta?.approverUserId ?? currentIdentity.user?.userId,
        operatorUsername: signerMeta?.approverUsername ?? currentIdentity.username,
        operatorEmpId: signerMeta?.approverEmpId ?? currentIdentity.empId,
        operatorEmpCode: signerMeta?.approverEmpCode ?? currentIdentity.empCode,
        operatorDeptName: signerMeta?.approverDeptName ?? currentIdentity.deptName,
        time: nowTimeStr,
        comment: comment || targetStep?.comment,
        rejectReason: decision === 'rejected' ? rejectReason : undefined
      }
    ];

    let newStatus = targetPermit.status;
    let isBoardHung = targetPermit.isBoardHung;
    let lastRoutineCheckTime = targetPermit.lastRoutineCheckTime;
    let countdownEndTime = targetPermit.countdownEndTime;
    if (decision === 'rejected') {
      newStatus = 'rejected';
    } else {
      const approvalOnly = updatedSteps.filter(st => st.stepType !== 'cc');
      const allApproved = approvalOnly.every(st => st.status === 'approved');
      if (allApproved) {
        newStatus = 'working';
        isBoardHung = true;
        lastRoutineCheckTime = nowTimeStr;
        countdownEndTime = formatLocalDateTime(new Date(Date.now() + 24 * 3600 * 1000));
        updatedSteps = updatedSteps.map(s => {
          if (s.stepType !== 'cc') return s;
          const recipients = resolveCcRecipientsForStep(targetPermit, s);
          const recipientSummary = recipients.length > 0
            ? recipients.map(r => `${r.empName}(${r.empCode})`).join('、')
            : s.roleName;
          return {
            ...s,
            status: 'approved' as const,
            approverName: recipientSummary,
            ccRecipients: recipients,
            comment: s.comment || `审批已通过，系统已自动抄送实名岗位人员：${recipientSummary}。`,
            time: s.time || nowTimeStr
          };
        });
        updatedSteps
          .filter(s => s.stepType === 'cc')
          .forEach((ccStep, ccIdx) => {
            appendedHistory.push({
              id: `AH-${Date.now()}-cc-${ccIdx}`,
              round: currentRound,
              action: 'cc',
              roleName: ccStep.roleName,
              operatorName: ccStep.approverName || ccStep.roleName,
              time: ccStep.time || nowTimeStr,
              comment: ccStep.comment || `审批已通过，系统已自动抄送${ccStep.roleName}知会。`
            });
          });
      } else {
        newStatus = 'pending_approval';
      }
    }

    const updatedPermit: ConfinedSpacePermit = {
      ...targetPermit,
      approvalSteps: updatedSteps,
      approvalHistory: appendedHistory,
      status: newStatus,
      isBoardHung,
      lastRoutineCheckTime,
      countdownEndTime,
      updatedAt: nowTimeStr + ':00'
    };

    handleUpdatePermit(updatedPermit);
    setQuickSignTarget(null);
  };

  // 撤销当前用户最近处理的审批节点（保留完整审批流转记录，退回至本节点可重新审批）
  const handleConfirmRevokeApproval = () => {
    if (!revokeTarget) return;
    const latestPermit = permits.find(item => item.id === revokeTarget.permit.id) || revokeTarget.permit;
    const verified = findRevocableApprovalStep(latestPermit, currentIdentity);
    if (!verified || verified.stepIndex !== revokeTarget.stepIndex) {
      setRevokeTarget(null);
      setRevokeReason('');
      return;
    }

    const { stepIndex, step } = verified;
    const nowTimeStr = formatLocalDateTime(new Date());
    const prevDecisionLabel = step.status === 'rejected' ? '已驳回' : '已通过';
    const trimmedReason = revokeReason.trim();
    const resolvedOperator = currentIdentity.signerLabel || currentIdentity.displayName || '岗位授权人';

    const updatedSteps = latestPermit.approvalSteps.map((s, idx) => {
      if (idx !== stepIndex) return s;
      return {
        ...s,
        approverName: '',
        approverUserId: undefined,
        approverUsername: undefined,
        approverEmpId: undefined,
        approverEmpCode: undefined,
        approverDeptName: undefined,
        approverPostName: undefined,
        status: 'pending' as const,
        comment: undefined,
        checkedItems: undefined,
        rejectReason: undefined,
        time: undefined
      };
    });

    const prevHistory = getPermitApprovalHistory(latestPermit);
    const currentRound = prevHistory.reduce((max, item) => Math.max(max, item.round || 1), 1);
    const revokeComment = trimmedReason
      ? `撤销【${step.roleName}】原审批意见（${prevDecisionLabel}），撤销原因：${trimmedReason}。本节点已退回待重新审批。`
      : `撤销【${step.roleName}】原审批意见（${prevDecisionLabel}），本节点已退回待重新审批。`;

    const appendedHistory: ApprovalHistoryItem[] = [
      ...prevHistory,
      {
        id: `AH-${Date.now()}-revoke-${stepIndex}`,
        round: currentRound,
        action: 'approval_revoked',
        roleName: step.roleName,
        operatorName: resolvedOperator,
        operatorUserId: currentIdentity.user?.userId,
        operatorUsername: currentIdentity.username,
        operatorEmpId: currentIdentity.empId,
        operatorEmpCode: currentIdentity.empCode,
        operatorDeptName: currentIdentity.deptName,
        time: nowTimeStr,
        comment: revokeComment
      }
    ];

    const updatedPermit: ConfinedSpacePermit = {
      ...latestPermit,
      approvalSteps: updatedSteps,
      approvalHistory: appendedHistory,
      status: 'pending_approval',
      updatedAt: nowTimeStr + ':00'
    };

    handleUpdatePermit(updatedPermit);
    setRevokeTarget(null);
    setRevokeReason('');
  };

  // 为每张作业票预计算当前登录用户的实时鉴权结果
  const permitAuthMap = useMemo(() => {
    const map = new Map<string, ReturnType<typeof evaluateUserStepApprovalAuth>>();
    permits.forEach(p => {
      if (p.status !== 'pending_approval') return;
      const firstPendingIdx = p.approvalSteps.findIndex(s => s.stepType !== 'cc' && s.status === 'pending');
      if (firstPendingIdx >= 0) {
        map.set(p.id, evaluateUserStepApprovalAuth(p, firstPendingIdx, currentUser, systemUsers, personnelList));
      }
    });
    return map;
  }, [permits, currentUser, systemUsers, personnelList]);

  // 统计口径：待审批（仅计入当前账号具备权限的记录）、我的审批、抄送我的
  const stats = useMemo(() => {
    let pendingCount = 0;
    let myApprovedCount = 0;
    let ccMeCount = 0;

    permits.forEach(p => {
      if (isPermitVisibleInPendingTab(p, permitAuthMap.get(p.id), currentIdentity)) pendingCount += 1;
      if (isPermitMyApproved(p, currentIdentity)) myApprovedCount += 1;
      if (isPermitCcToMe(p, currentIdentity)) ccMeCount += 1;
    });

    return {
      pendingCount,
      myApprovedCount,
      ccMeCount
    };
  }, [permits, permitAuthMap, currentIdentity]);

  // 过滤列表（多维度查询 + 作业时间段）
  const filteredPermits = useMemo(() => {
    const rangeStart = workStartDate && workEndDate && workStartDate > workEndDate ? workEndDate : workStartDate;
    const rangeEnd = workStartDate && workEndDate && workStartDate > workEndDate ? workStartDate : workEndDate;
    const selectedProj = projectFilter !== 'all' ? projects.find(pr => pr.id === projectFilter) : undefined;
    const equivalentProjIds = projectFilter !== 'all' ? getEquivalentProjectIds(projectFilter) : [];

    const matched = permits.filter(p => {
      if (activeFilterTab === 'pending') {
        if (!isPermitVisibleInPendingTab(p, permitAuthMap.get(p.id), currentIdentity)) return false;
      } else if (activeFilterTab === 'my_approved') {
        if (!isPermitMyApproved(p, currentIdentity)) return false;
      } else if (activeFilterTab === 'cc_me') {
        if (!isPermitCcToMe(p, currentIdentity)) return false;
      }

      if (levelFilter !== 'all' && p.level !== levelFilter) return false;

      if (projectFilter !== 'all') {
        const matchProject =
          equivalentProjIds.includes(p.projectId) ||
          (selectedProj ? p.projectName === selectedProj.name : false);
        if (!matchProject) return false;
      }

      if (spaceFilter !== 'all' && p.confinedSpaceId !== spaceFilter && !p.confinedSpaceIds?.includes(spaceFilter)) {
        return false;
      }

      if (departmentFilter !== 'all' && !doesDeptMatchPersonnel(departmentFilter, p.department)) return false;

      if (approvalStageFilter !== 'all' && getPermitApprovalStage(p) !== approvalStageFilter) {
        return false;
      }

      if (rangeStart || rangeEnd) {
        const pStart = (p.workStartTime || '').trim().slice(0, 10);
        const pEnd = (p.workEndTime || '').trim().slice(0, 10) || pStart;
        if (!pStart && !pEnd) return false;
        if (rangeStart && pEnd < rangeStart) return false;
        if (rangeEnd && pStart > rangeEnd) return false;
      }

      if (searchKeyword.trim()) {
        const q = searchKeyword.trim().toLowerCase();
        const match =
          p.permitNo.toLowerCase().includes(q) ||
          p.confinedSpaceName.toLowerCase().includes(q) ||
          (p.confinedSpaceCode || '').toLowerCase().includes(q) ||
          p.projectName.toLowerCase().includes(q) ||
          p.applicant.toLowerCase().includes(q) ||
          p.department.toLowerCase().includes(q) ||
          p.guardian.toLowerCase().includes(q) ||
          p.approvalSteps.some(s => (s.approverName || '').toLowerCase().includes(q));
        if (!match) return false;
      }

      return true;
    });

    if (activeFilterTab === 'pending') {
      return [...matched].sort((a, b) => {
        const aCan = permitAuthMap.get(a.id)?.canApprove ? 1 : 0;
        const bCan = permitAuthMap.get(b.id)?.canApprove ? 1 : 0;
        return bCan - aCan;
      });
    }

    return matched;
  }, [
    permits,
    projects,
    activeFilterTab,
    currentIdentity,
    levelFilter,
    projectFilter,
    spaceFilter,
    departmentFilter,
    approvalStageFilter,
    workStartDate,
    workEndDate,
    searchKeyword,
    permitAuthMap
  ]);

  const hasActiveFilters = Boolean(
    searchKeyword ||
      levelFilter !== 'all' ||
      projectFilter !== 'all' ||
      spaceFilter !== 'all' ||
      departmentFilter !== 'all' ||
      approvalStageFilter !== 'all' ||
      workStartDate ||
      workEndDate
  );

  return (
    <div className="space-y-4">
      {/* 主工作区：筛选栏 + 审批流程队列 */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-200 space-y-3 bg-white">
          {/* 顶部栏：页签筛选 + 当前签批人切换 */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* 页签筛选：待审批（默认）、我的审批、抄送我的 */}
            <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-lg text-xs">
              <button
                type="button"
                onClick={() => setActiveFilterTab('pending')}
                className={`px-3 py-1.5 rounded-md font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                  activeFilterTab === 'pending'
                    ? 'bg-white text-amber-700 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span>待审批</span>
                <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-amber-100 text-amber-800 font-mono">
                  {stats.pendingCount}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveFilterTab('my_approved')}
                className={`px-3 py-1.5 rounded-md font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                  activeFilterTab === 'my_approved'
                    ? 'bg-white text-blue-700 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span>我的审批</span>
                <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-blue-100 text-blue-800 font-mono">
                  {stats.myApprovedCount}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveFilterTab('cc_me')}
                className={`px-3 py-1.5 rounded-md font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                  activeFilterTab === 'cc_me'
                    ? 'bg-white text-cyan-700 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span>抄送我的</span>
                <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-cyan-100 text-cyan-800 font-mono">
                  {stats.ccMeCount}
                </span>
              </button>
            </div>

            <div className="flex items-center gap-3 shrink-0 flex-wrap">
              <div className="text-xs text-slate-500 font-medium hidden sm:block">
                共 <strong className="text-blue-600 font-bold">{filteredPermits.length}</strong> 份单据
              </div>

              <div className="text-[11px] text-slate-600 bg-slate-50 border border-slate-200 px-2.5 py-1.5 rounded-lg flex items-center gap-1.5">
                <UserCheck className={`w-3.5 h-3.5 shrink-0 ${currentIdentity.isLinked ? 'text-emerald-600' : 'text-amber-500'}`} />
                <span className="whitespace-nowrap">当前签批人：</span>
                <select
                  value={currentIdentity.username}
                  onChange={e => {
                    const chosen = switchableApproverUsers.find(u => u.userName === e.target.value);
                    if (chosen) switchActiveSessionUser(chosen);
                  }}
                  className="font-semibold text-slate-900 bg-transparent focus:outline-hidden cursor-pointer max-w-[210px]"
                  title="可切换实名账号体验对应独立审批权限"
                >
                  {switchableApproverUsers.map(u => {
                    const isRegional = isUserAssignedRegionalSafetyForProject(u);
                    const perms = (u.permitApprovalRoles || [])
                      .slice(0, 1)
                      .map(r => PERMIT_APPROVAL_ROLE_OPTIONS.find(o => o.id === r)?.shortLabel || r)
                      .join('');
                    const suffix = (u.permitApprovalRoles?.length || 0) >= 4
                      ? '全节点'
                      : isRegional && !perms
                        ? '区域安全员'
                        : isRegional && perms === '完工验收'
                          ? '区域安全员'
                          : perms || '无审批权';
                    return (
                      <option key={u.userName} value={u.userName}>
                        {u.nickName} ({suffix})
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>
          </div>

          {/* 第二行：多维度查询条件 + 作业时间段筛选 */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-60">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchKeyword}
                onChange={e => setSearchKeyword(e.target.value)}
                placeholder="搜单号/区域/项目/申请人/审批人..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-blue-500"
              />
            </div>

            <select
              value={levelFilter}
              onChange={e => setLevelFilter(e.target.value)}
              className="text-xs py-1.5 px-2.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-700 focus:outline-hidden focus:ring-1 focus:ring-blue-500"
            >
              <option value="all">全部作业等级</option>
              <option value="level_1">一级有限空间 (4级审批)</option>
              <option value="level_2">二级有限空间 (1级审批+抄送)</option>
            </select>

            <select
              value={projectFilter}
              onChange={e => setProjectFilter(e.target.value)}
              className="text-xs py-1.5 px-2.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-700 focus:outline-hidden focus:ring-1 focus:ring-blue-500 max-w-[185px] truncate"
            >
              <option value="all">全部造船项目</option>
              {projects.map(proj => (
                <option key={proj.id} value={proj.id}>{proj.name}</option>
              ))}
            </select>

            <select
              value={spaceFilter}
              onChange={e => setSpaceFilter(e.target.value)}
              className="text-xs py-1.5 px-2.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-700 focus:outline-hidden focus:ring-1 focus:ring-blue-500 max-w-[175px] truncate"
            >
              <option value="all">全部作业区域</option>
              {confinedWorkfaces.map(wf => (
                <option key={wf.id} value={wf.id}>{wf.name}</option>
              ))}
            </select>

            <TeamTreeSelect
              value={departmentFilter}
              mode="filter"
              allLabel="全部申请部门"
              onChange={deptId => setDepartmentFilter(deptId)}
              className="w-44"
            />

            <select
              value={approvalStageFilter}
              onChange={e => setApprovalStageFilter(e.target.value as 'all' | ApprovalStage)}
              className="text-xs py-1.5 px-2.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-700 focus:outline-hidden focus:ring-1 focus:ring-blue-500"
            >
              <option value="all">全部审批状态</option>
              <option value="pending">待审批</option>
              <option value="in_progress">审批中</option>
              <option value="approved">已通过</option>
              <option value="rejected">已驳回</option>
              <option value="cancelled">已作废</option>
            </select>

            {/* 作业时间段选择 */}
            <div className="flex items-center gap-1.5 px-2.5 py-1 bg-slate-50 border border-slate-200 rounded-lg text-xs">
              <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className="text-slate-500 whitespace-nowrap">作业时间</span>
              <input
                type="date"
                value={workStartDate}
                onChange={e => setWorkStartDate(e.target.value)}
                aria-label="作业开始日期"
                className="bg-transparent text-xs text-slate-700 focus:outline-hidden cursor-pointer"
              />
              <span className="text-slate-400">至</span>
              <input
                type="date"
                value={workEndDate}
                onChange={e => setWorkEndDate(e.target.value)}
                aria-label="作业结束日期"
                className="bg-transparent text-xs text-slate-700 focus:outline-hidden cursor-pointer"
              />
              {(workStartDate || workEndDate) && (
                <button
                  type="button"
                  onClick={() => {
                    setWorkStartDate('');
                    setWorkEndDate('');
                  }}
                  className="text-slate-400 hover:text-slate-600 cursor-pointer ml-0.5"
                  title="清除时间段"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearchKeyword('');
                  setLevelFilter('all');
                  setProjectFilter('all');
                  setSpaceFilter('all');
                  setDepartmentFilter('all');
                  setApprovalStageFilter('all');
                  setWorkStartDate('');
                  setWorkEndDate('');
                }}
                className="px-2.5 py-1.5 text-xs text-blue-600 hover:text-blue-800 hover:bg-blue-50 rounded-lg flex items-center gap-1 cursor-pointer font-medium transition-colors"
              >
                <RotateCcw className="w-3 h-3" />
                <span>重置筛选</span>
              </button>
            )}
          </div>
        </div>

        {/* 审批台账表格 */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50/90 text-slate-600 border-b border-slate-200 font-semibold select-none">
                <th className="py-3 px-3 whitespace-nowrap">审批单号</th>
                <th className="py-3 px-3 whitespace-nowrap">作业时间</th>
                <th className="py-3 px-3 whitespace-nowrap">等级</th>
                <th className="py-3 px-3 whitespace-nowrap">作业区域</th>
                <th className="py-3 px-3 whitespace-nowrap">造船项目</th>
                <th className="py-3 px-3 whitespace-nowrap">申请人</th>
                <th className="py-3 px-3 whitespace-nowrap">申请部门</th>
                <th className="py-3 px-3 whitespace-nowrap">当前节点</th>
                <th className="py-3 px-3 whitespace-nowrap">审批状态</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredPermits.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-14 text-center text-slate-400">
                    <FileSignature className="w-9 h-9 mx-auto mb-2 text-slate-300" />
                    <div className="text-xs font-semibold text-slate-500">
                      {activeFilterTab === 'pending'
                        ? '当前暂无待审批的作业票'
                        : activeFilterTab === 'my_approved'
                          ? '当前账号暂无已审批记录'
                          : '当前账号暂无抄送给我的作业票'}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-1">
                      {activeFilterTab === 'pending'
                        ? '仅展示当前账号具备审批节点权限（或所属项目区域安全员）的待审批作业票'
                        : activeFilterTab === 'my_approved'
                          ? '您参与同意、驳回、撤销等审批处理的作业票将自动归档展示在此处'
                          : '二级有限空间作业票审批通过后，系统将自动抄送项目区域安全员知会'}
                    </div>
                  </td>
                </tr>
              ) : (
                filteredPermits.map(p => {
                  const approvalOnlySteps = p.approvalSteps.filter(s => s.stepType !== 'cc');
                  const firstPendingIdx = p.approvalSteps.findIndex(s => s.stepType !== 'cc' && s.status === 'pending');
                  const currentPendingStep = firstPendingIdx >= 0 ? p.approvalSteps[firstPendingIdx] : null;
                  const rejectedStep = approvalOnlySteps.find(s => s.status === 'rejected');
                  const approvedCount = approvalOnlySteps.filter(s => s.status === 'approved').length;
                  const totalSteps = approvalOnlySteps.length || 1;
                  const progressPct = Math.round((approvedCount / totalSteps) * 100);
                  const gasGate = getPermitGasApprovalGate(p);
                  const stepGate =
                    p.status === 'pending_approval' && currentPendingStep
                      ? canApprovePermitStep(p, firstPendingIdx)
                      : { allowed: true, status: gasGate.status, shortLabel: gasGate.shortLabel };

                  const approvalStage = getPermitApprovalStage(p);
                  const stepAuth = permitAuthMap.get(p.id);
                  const revocableStep =
                    activeFilterTab === 'my_approved' ? findRevocableApprovalStep(p, currentIdentity) : null;
                  const isReapprovingRevokedStep = Boolean(
                    currentPendingStep && hasCurrentUserRevokedStep(p, currentPendingStep.roleName, currentIdentity)
                  );
                  const spaces = getPermitSpaces(p);
                  const primarySpace = spaces[0];
                  const extraSpaceCount = spaces.length - 1;
                  const isSpacePopoverOpen = activeSpacePopover?.permitId === p.id;

                  return (
                      <tr key={p.id} className={`transition-colors ${stepAuth?.canApprove ? 'bg-indigo-50/20 hover:bg-indigo-50/40' : 'hover:bg-blue-50/20'}`}>

                        {/* 审批单号 */}
                        <td className="py-3 px-3 font-mono font-bold text-slate-900 whitespace-nowrap">
                          {p.permitNo}
                        </td>

                        {/* 作业时间 */}
                        <td className="py-3 px-3 whitespace-nowrap">
                          <div className="text-[11px] text-slate-800 font-semibold flex items-center gap-1 font-mono">
                            <Clock className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                            <span>{p.workStartTime.substring(5, 16)} ~ {p.workEndTime.substring(5, 16)}</span>
                          </div>
                        </td>

                        {/* 等级 */}
                        <td className="py-3 px-3 whitespace-nowrap">
                          {p.level === 'level_1' ? (
                            <span className="px-2 py-0.5 rounded text-[10px] font-extrabold bg-red-100 text-red-700 border border-red-300 inline-block">
                              一级空间
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-blue-700 border border-blue-300 inline-block">
                              二级空间
                            </span>
                          )}
                        </td>

                        {/* 作业区域（多区域紧凑展示 + 悬浮/点击清单浮层） */}
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-1.5 min-w-0 max-w-[220px]">
                            <Layers className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                            <span
                              className="font-bold text-slate-800 truncate"
                              title={primarySpace.name}
                            >
                              {primarySpace.name}
                            </span>
                            {extraSpaceCount > 0 && (
                              <button
                                type="button"
                                data-space-trigger="true"
                                onMouseEnter={e => openSpacePopover(p.id, e.currentTarget, false)}
                                onMouseLeave={scheduleCloseSpacePopover}
                                onClick={e => {
                                  e.stopPropagation();
                                  openSpacePopover(p.id, e.currentTarget, true);
                                }}
                                className={`px-1.5 py-0.5 rounded text-[10px] font-bold font-mono shrink-0 border transition-colors cursor-pointer ${
                                  isSpacePopoverOpen
                                    ? 'bg-blue-600 text-white border-blue-600'
                                    : 'bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100'
                                }`}
                                title={`悬停或点击查看全部 ${spaces.length} 个作业区域`}
                              >
                                +{extraSpaceCount}
                              </button>
                            )}
                          </div>
                        </td>

                        {/* 造船项目 */}
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span className="text-slate-700 font-medium">{p.projectName}</span>
                        </td>

                        {/* 申请人 */}
                        <td className="py-3 px-3 whitespace-nowrap">
                          <div className="text-slate-900 font-semibold flex items-center gap-1.5">
                            <span>{p.applicant}</span>
                            {p.applicantPhone && (
                              <span className="text-[10px] text-slate-400 font-mono">({p.applicantPhone})</span>
                            )}
                          </div>
                        </td>

                        {/* 申请部门 */}
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span className="text-slate-700">{p.department}</span>
                        </td>

                        {/* 会签进度 / 当前节点 */}
                        <td className="py-3 px-3 min-w-[180px]">
                          <div className="space-y-1">
                            <div className="flex items-center justify-between gap-2 text-[11px]">
                              <span
                                className={`font-semibold truncate max-w-[140px] ${
                                  p.status === 'rejected'
                                    ? 'text-red-700'
                                    : currentPendingStep
                                      ? 'text-blue-700'
                                      : 'text-emerald-700'
                                }`}
                                title={
                                  rejectedStep
                                    ? `驳回节点：${rejectedStep.roleName}`
                                    : currentPendingStep
                                      ? `待审节点：${currentPendingStep.roleName}`
                                      : '全部会签节点已通过'
                                }
                              >
                                {p.status === 'rejected' && rejectedStep
                                  ? `驳回：${rejectedStep.roleName}`
                                  : currentPendingStep
                                    ? `待审：${currentPendingStep.roleName}`
                                    : '全部节点已通过'}
                              </span>
                              <span className="font-mono font-bold text-slate-600 shrink-0">
                                {approvedCount}/{totalSteps}
                              </span>
                            </div>
                            <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all ${
                                  p.status === 'rejected'
                                    ? 'bg-red-500'
                                    : approvedCount === totalSteps
                                      ? 'bg-emerald-500'
                                      : 'bg-blue-500'
                                }`}
                                style={{ width: `${progressPct}%` }}
                              />
                            </div>
                            {!stepGate.allowed && (
                              <div className="text-[10px] text-red-600 font-semibold flex items-center gap-1" title={stepGate.reason}>
                                <AlertTriangle className="w-3 h-3 shrink-0" />
                                <span className="truncate max-w-[165px]">
                                  {gasGate.status === 'missing'
                                    ? '先检测后审批：尚未检测无法通过'
                                    : '先检测后审批：超标未达标无法通过'}
                                </span>
                              </div>
                            )}
                          </div>
                        </td>

                        {/* 审批状态 */}
                        <td className="py-3 px-3 whitespace-nowrap">
                          {approvalStage === 'pending' && (
                            <span className="inline-flex items-center px-2 py-0.5 bg-amber-50 text-amber-700 border border-amber-300 rounded-md font-bold text-[11px]">
                              待审批
                            </span>
                          )}
                          {approvalStage === 'in_progress' && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-blue-50 text-blue-700 border border-blue-300 rounded-md font-bold text-[11px]">
                              <Clock className="w-3 h-3 text-blue-600" />
                              <span>审批中</span>
                            </span>
                          )}
                          {approvalStage === 'approved' && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-300 rounded-md font-bold text-[11px]">
                              <Check className="w-3 h-3 text-emerald-600" />
                              <span>已通过</span>
                            </span>
                          )}
                          {approvalStage === 'rejected' && (
                            <span
                              className="inline-flex items-center gap-1 px-2 py-0.5 bg-orange-50 text-orange-700 border border-orange-300 rounded-md font-bold text-[11px]"
                              title={rejectedStep?.rejectReason || '审核未通过，已被驳回整改'}
                            >
                              <RotateCcw className="w-3 h-3 text-orange-600" />
                              <span>已驳回</span>
                            </span>
                          )}
                          {approvalStage === 'cancelled' && (
                            <span className="inline-flex items-center px-2 py-0.5 bg-zinc-100 text-zinc-700 border border-zinc-300 rounded-md font-bold text-[11px]">
                              已作废
                            </span>
                          )}
                        </td>

                        {/* 操作（按当前页签与节点审批权限精准控制；我的审批支持后续节点未通过时撤销审批并重新审批） */}
                        <td className="py-3 px-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5 justify-end flex-nowrap whitespace-nowrap">
                            {activeFilterTab === 'pending' && p.status === 'pending_approval' && currentPendingStep && stepGate.allowed && (
                              stepAuth?.canApprove ? (
                                <button
                                  type="button"
                                  onClick={() => setQuickSignTarget({ permit: p, stepIndex: firstPendingIdx })}
                                  title={`打开【${currentPendingStep.roleName}】节点签批`}
                                  className="px-2.5 py-1 bg-amber-600 hover:bg-amber-500 text-white rounded font-bold text-xs shadow-2xs transition-colors cursor-pointer inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                                >
                                  <FileSignature className="w-3.5 h-3.5" />
                                  <span>{isReapprovingRevokedStep ? '重新审批' : '审批'}</span>
                                </button>
                              ) : (
                                <span
                                  title={stepAuth?.reason || '当前账号无权审批此节点'}
                                  className={`px-2 py-1 rounded font-semibold text-[11px] border inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-not-allowed ${
                                    stepAuth?.status === 'self_conflict' || stepAuth?.status === 'unlinked'
                                      ? 'bg-rose-50 text-rose-700 border-rose-200'
                                      : 'bg-slate-100 text-slate-500 border-slate-200'
                                  }`}
                                >
                                  <Lock className="w-3 h-3 shrink-0" />
                                  <span className="max-w-[110px] truncate">{stepAuth?.badgeLabel || '无权审批'}</span>
                                </span>
                              )
                            )}

                            {activeFilterTab === 'my_approved' && revocableStep && (
                              <button
                                type="button"
                                onClick={() => {
                                  setRevokeReason('');
                                  setRevokeTarget({
                                    permit: p,
                                    stepIndex: revocableStep.stepIndex,
                                    step: revocableStep.step
                                  });
                                }}
                                title={`撤销【${revocableStep.step.roleName}】的审批结果，退回本节点可重新审批`}
                                className="px-2.5 py-1 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 rounded font-bold text-xs transition-colors cursor-pointer inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                              >
                                <Undo2 className="w-3.5 h-3.5" />
                                <span>撤销审批</span>
                              </button>
                            )}

                            {activeFilterTab === 'my_approved' &&
                              p.status === 'pending_approval' &&
                              currentPendingStep &&
                              stepGate.allowed &&
                              stepAuth?.canApprove && (
                                <button
                                  type="button"
                                  onClick={() => setQuickSignTarget({ permit: p, stepIndex: firstPendingIdx })}
                                  title={`打开【${currentPendingStep.roleName}】节点重新审批`}
                                  className="px-2.5 py-1 bg-amber-600 hover:bg-amber-500 text-white rounded font-bold text-xs shadow-2xs transition-colors cursor-pointer inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                                >
                                  <FileSignature className="w-3.5 h-3.5" />
                                  <span>{isReapprovingRevokedStep ? '重新审批' : '审批'}</span>
                                </button>
                              )}

                            <button
                              type="button"
                              onClick={() => {
                                setDetailInitialTab('overview');
                                setDetailReadOnly(true);
                                setSelectedPermitForDetail(p);
                              }}
                              className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded font-semibold text-xs transition-colors cursor-pointer inline-flex items-center gap-1 border border-slate-300 whitespace-nowrap shrink-0"
                              title="查看作业票详细信息与各环节审批记录"
                            >
                              <Eye className="w-3.5 h-3.5 text-blue-600" />
                              <span>查看详情</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 弹窗 1：直接对当前节点进行合规核验与签批（支持同意/驳回/拒绝/转审/加签） */}
      {quickSignTarget && (
        <StepApprovalModal
          isOpen={Boolean(quickSignTarget)}
          permit={quickSignTarget.permit}
          stepIndex={quickSignTarget.stepIndex}
          currentUser={currentUser}
          onClose={() => setQuickSignTarget(null)}
          onSubmitApproval={handleQuickStepApprovalSubmit}
          onExtendedAction={(updated) => {
            handleUpdatePermit(updated);
            setQuickSignTarget(null);
          }}
        />
      )}

      {/* 弹窗 2：作业票完整详情与会签节点弹窗 */}
      {selectedPermitForDetail && (
        <ConfinedSpacePermitDetailModal
          isOpen={Boolean(selectedPermitForDetail)}
          permit={selectedPermitForDetail}
          currentUser={currentUser}
          onClose={() => setSelectedPermitForDetail(null)}
          onUpdatePermit={handleUpdatePermit}
          initialTab={detailInitialTab}
          isReadOnly={detailReadOnly}
          hideClosureTab={true}
          approvalTabLabel="审批流转"
          showApprovalHistoryMode={true}
        />
      )}

      {/* 弹窗 3：撤销审批确认弹窗 */}
      {revokeTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
          onClick={() => {
            setRevokeTarget(null);
            setRevokeReason('');
          }}
        >
          <div
            className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden"
            onClick={e => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 bg-gradient-to-r from-amber-700 to-orange-700 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Undo2 className="w-4 h-4 shrink-0" />
                <h3 className="text-sm font-bold">确认撤销审批</h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setRevokeTarget(null);
                  setRevokeReason('');
                }}
                className="p-1 text-white/80 hover:text-white rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">审批单号</span>
                  <span className="font-mono font-bold text-slate-900">{revokeTarget.permit.permitNo}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">造船项目</span>
                  <span className="font-semibold text-slate-800 truncate max-w-[240px]">
                    {revokeTarget.permit.projectName}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">撤销节点</span>
                  <span className="font-bold text-blue-700">{revokeTarget.step.roleName}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">原审批结果</span>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[11px] font-bold border ${
                      revokeTarget.step.status === 'rejected'
                        ? 'bg-orange-50 text-orange-700 border-orange-200'
                        : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    }`}
                  >
                    {revokeTarget.step.status === 'rejected' ? '已驳回' : '已通过'}
                  </span>
                </div>
                {revokeTarget.step.time && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">原审批时间</span>
                    <span className="font-mono text-slate-700">{revokeTarget.step.time}</span>
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="block font-semibold text-slate-700">撤销原因（选填）</label>
                <textarea
                  rows={3}
                  value={revokeReason}
                  onChange={e => setRevokeReason(e.target.value)}
                  placeholder="请输入撤销审批说明（如：需重新复核作业内容或补充安全措施意见）..."
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500 resize-none text-slate-800"
                />
              </div>

              <div className="p-2.5 bg-amber-50/80 border border-amber-200 rounded-lg text-[11px] text-amber-900 leading-relaxed flex items-start gap-2">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  撤销后该节点将退回待审批状态，您可重新进行审批；原审批意见与本次撤销操作将完整留存于「查看详情 → 审批流转」记录中。
                </span>
              </div>
            </div>

            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setRevokeTarget(null);
                  setRevokeReason('');
                }}
                className="px-3.5 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
              >
                取消
              </button>
              <button
                type="button"
                onClick={handleConfirmRevokeApproval}
                className="px-4 py-1.5 bg-amber-600 hover:bg-amber-500 text-white rounded-lg text-xs font-bold shadow-xs transition-colors cursor-pointer inline-flex items-center gap-1.5"
              >
                <Undo2 className="w-3.5 h-3.5" />
                <span>确认撤销审批</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 多作业区域悬浮/点击清单浮层 */}
      {activeSpacePopover && (() => {
        const targetPermit = permits.find(item => item.id === activeSpacePopover.permitId);
        if (!targetPermit) return null;
        const spaces = getPermitSpaces(targetPermit);
        return createPortal(
          <div
            data-space-popover="true"
            onMouseEnter={clearSpacePopoverTimer}
            onMouseLeave={scheduleCloseSpacePopover}
            style={{ top: activeSpacePopover.top, left: activeSpacePopover.left }}
            className="fixed z-50 w-72 bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden text-xs"
          >
            <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-bold text-slate-800">
                <Layers className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                <span>关联作业区域</span>
                <span className="px-1.5 py-0.2 rounded bg-blue-100 text-blue-700 font-mono text-[10px]">
                  共 {spaces.length} 个
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActiveSpacePopover(null)}
                className="p-0.5 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
                title="关闭"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="max-h-56 overflow-y-auto divide-y divide-slate-100">
              {spaces.map((space, idx) => (
                <div key={`${space.name}-${idx}`} className="px-3 py-2 flex items-start gap-2 hover:bg-slate-50/80">
                  <span className="font-mono text-[10px] text-slate-400 shrink-0 mt-0.5">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold text-slate-800 truncate" title={space.name}>
                      {space.name}
                    </div>
                    {(space.code || space.level) && (
                      <div className="text-[10px] text-slate-400 font-mono truncate mt-0.5">
                        {space.code && space.code !== '-' ? space.code : ''}
                        {space.code && space.code !== '-' && space.level ? ' · ' : ''}
                        {space.level || ''}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>,
          document.body
        );
      })()}
    </div>
  );
}
