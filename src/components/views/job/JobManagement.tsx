/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * 福建东南造船有限公司 - 有限空间作业审批表管理系统 (Confined Space Operation Management)
 * 依据：《福建东南造船有限公司 有限空间作业安全管理规定》及《有限空间作业审批表》
 * 深度集成：将关联有限空间作业面底座、多点气体检测与动态监测记录、管理规定与7步审批流程
 * 完整统一融合在“有限空间作业审批表”主界面中，免去多Tab碎片化切换。
 */

import React, { useState, useMemo, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { 
  FileCheck2, 
  Layers, 
  Plus, 
  Search, 
  RotateCcw, 
  Eye, 
  ShieldCheck, 
  Clock, 
  CheckCircle2, 
  AlertTriangle, 
  FileSignature,
  Edit3,
  X,
  Trash2,
  Send,
  StopCircle,
  ClipboardCheck,
  Shield,
  Users,
  Table2,
  Lock,
  ArrowLeftRight
} from 'lucide-react';
import { 
  ConfinedSpacePermit, 
  ConfinedPermitStatus, 
  ApprovalHistoryItem,
  getStoredConfinedPermits, 
  saveStoredConfinedPermits, 
  getAvailableConfinedWorkfaces,
  getPermitApprovalHistory,
  formatLocalDateTime,
  validatePermitProjectAndSpace
} from '@/src/data/confinedSpacePermitData';
import {
  CanonicalPermitState,
  PermitRolePerspective,
  PERMIT_STATE_META,
  PERMIT_STATE_MACHINE_LIST,
  normalizePermitState,
  resolveDefaultPermitPerspective,
  isPermitVisibleToPerspective,
  canExecutePermitAction,
  transitionSubmitDraft,
  transitionCancelPermit,
  transitionReportCompletion,
  transitionReturnAcceptance
} from '@/src/data/permitStateMachine';
import { WorkfaceRecord } from '@/src/data/workfaceData';
import { MOCK_PROJECTS } from '@/src/data/mockProjects';
import { ViewType } from '@/src/types';
import { ConfinedSpacePermitModal } from './ConfinedSpacePermitModal';
import { ConfinedSpacePermitDetailModal } from './ConfinedSpacePermitDetailModal';
import { StepApprovalModal } from './StepApprovalModal';

interface JobManagementProps {
  initialTab?: string;
  currentUser?: { username: string; role: string; name: string };
  onNavigate?: (view: ViewType) => void;
  onNavigateToPermit?: (permitId: string) => void;
  onNavigateToTracking?: (personId?: string) => void;
  onNavigateToArea?: (areaId?: string) => void;
}

export function JobManagement({
  currentUser,
  onNavigate,
  onNavigateToTracking,
  onNavigateToArea
}: JobManagementProps) {
  // 1. 有限空间作业审批表数据集
  const [permits, setPermits] = useState<ConfinedSpacePermit[]>(() => getStoredConfinedPermits());

  // 2. 系统中所有已生成的有限空间作业面底座
  const [confinedWorkfaces, setConfinedWorkfaces] = useState<WorkfaceRecord[]>(() => getAvailableConfinedWorkfaces());

  // 监听数据变动事件同步
  useEffect(() => {
    const handleSync = () => {
      setPermits(getStoredConfinedPermits());
      setConfinedWorkfaces(getAvailableConfinedWorkfaces());
    };
    window.addEventListener('shipyard_confined_permit_changed', handleSync);
    window.addEventListener('shipyard_workfaces_changed', handleSync);
    return () => {
      window.removeEventListener('shipyard_confined_permit_changed', handleSync);
      window.removeEventListener('shipyard_workfaces_changed', handleSync);
    };
  }, []);

  // 角色操作视角：发起人（作业方） vs 审批 / 验收人（管理/安全方）
  const [rolePerspective, setRolePerspective] = useState<PermitRolePerspective>(() =>
    resolveDefaultPermitPerspective(currentUser)
  );
  const [stateFilter, setStateFilter] = useState<'all' | CanonicalPermitState>('all');
  const [isMatrixModalOpen, setIsMatrixModalOpen] = useState<boolean>(false);

  // 弹窗状态
  const [isCreateModalOpen, setIsCreateModalOpen] = useState<boolean>(false);
  const [selectedPermitForDetail, setSelectedPermitForDetail] = useState<ConfinedSpacePermit | null>(null);
  const [detailModalTab, setDetailModalTab] = useState<'overview' | 'gas' | 'approval' | 'closure'>('overview');
  const [detailModalReadOnly, setDetailModalReadOnly] = useState<boolean>(true);
  const [autoOpenCloseModal, setAutoOpenCloseModal] = useState<boolean>(false);
  const [closeModalInitialAction, setCloseModalInitialAction] = useState<'accept' | 'return'>('accept');
  const [acceptanceModeByPermit, setAcceptanceModeByPermit] = useState<Record<string, 'accept' | 'return'>>({});
  const [preselectedWfIdForCreate, setPreselectedWfIdForCreate] = useState<string | undefined>(undefined);
  const [editingPermit, setEditingPermit] = useState<ConfinedSpacePermit | null>(null);
  const [copyFromPermit, setCopyFromPermit] = useState<ConfinedSpacePermit | null>(null);

  // 审批处理弹窗（审批中：同意 / 驳回 / 拒绝 / 转审 / 加签）
  const [stepModalContext, setStepModalContext] = useState<{
    permit: ConfinedSpacePermit;
    stepIndex: number;
  } | null>(null);

  // 状态流转确认/原因输入弹窗
  type TransitionActionDialogState =
    | { type: 'physical_delete'; permit: ConfinedSpacePermit }
    | { type: 'cancel_permit'; permit: ConfinedSpacePermit; isForced: boolean; requireReason: boolean }
    | { type: 'report_completion'; permit: ConfinedSpacePermit }
    | { type: 'return_acceptance'; permit: ConfinedSpacePermit };

  const [transitionDialog, setTransitionDialog] = useState<TransitionActionDialogState | null>(null);
  const [transitionInput, setTransitionInput] = useState<string>('');
  const [transitionError, setTransitionError] = useState<string>('');
  const [actionBannerError, setActionBannerError] = useState<string>('');

  // 切换至审批视角时若选中了草稿筛选，自动重置为全部（草稿对审批方不可见）
  useEffect(() => {
    if (rolePerspective === 'approver' && stateFilter === 'draft') {
      setStateFilter('all');
    }
  }, [rolePerspective, stateFilter]);

  const operatorName = useMemo(() => {
    if (currentUser?.name) {
      return currentUser.role ? `${currentUser.name} (${currentUser.role})` : currentUser.name;
    }
    return rolePerspective === 'initiator' ? '作业方发起人' : '安全管理审核员';
  }, [currentUser, rolePerspective]);

  // 打开纯预览 (查看详情 / 查看历史)
  const handleViewDetail = (
    p: ConfinedSpacePermit,
    tab: 'overview' | 'gas' | 'approval' | 'closure' = 'overview',
    readOnly: boolean = true
  ) => {
    setDetailModalTab(tab);
    setDetailModalReadOnly(readOnly);
    setAutoOpenCloseModal(false);
    setSelectedPermitForDetail(p);
  };

  // 打开完工现场验收处理弹窗（待验收状态互斥切换：确认验收 / 验收退回）
  const handleOpenCloseAcceptance = (
    p: ConfinedSpacePermit,
    action: 'accept' | 'return' = 'accept'
  ) => {
    const actionKey = action === 'return' ? 'return_acceptance' : 'confirm_acceptance';
    if (!canExecutePermitAction(p, actionKey, rolePerspective).allowed) return;
    setAcceptanceModeByPermit(prev => ({ ...prev, [p.id]: action }));
    setCloseModalInitialAction(action);
    setDetailModalTab('closure');
    setDetailModalReadOnly(false);
    setAutoOpenCloseModal(true);
    setSelectedPermitForDetail(p);
  };

  // 打开审批处理弹窗（同意 / 驳回 / 拒绝 / 转审 / 加签）
  const handleOpenApprovalModal = (p: ConfinedSpacePermit) => {
    if (normalizePermitState(p.status) !== 'pending_approval' || rolePerspective !== 'approver') return;
    const firstPending = p.approvalSteps.findIndex(s => s.stepType !== 'cc' && s.status === 'pending');
    setStepModalContext({
      permit: p,
      stepIndex: firstPending >= 0 ? firstPending : 0
    });
  };

  // 筛选 - 作业票
  const [searchKeyword, setSearchKeyword] = useState<string>('');
  const [levelFilter, setLevelFilter] = useState<string>('all');
  const [projectFilter, setProjectFilter] = useState<string>('all');
  const [spaceFilter, setSpaceFilter] = useState<string>('all');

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

  // 按角色视角隔离可见单据（草稿对审批/验收人不可见）
  const visiblePermits = useMemo(() => {
    return permits.filter(p => isPermitVisibleToPerspective(p, rolePerspective));
  }, [permits, rolePerspective]);

  // 统计各单据状态数量
  const stateCounts = useMemo(() => {
    const counts: Record<CanonicalPermitState, number> = {
      draft: 0,
      pending_approval: 0,
      rejected: 0,
      withdrawn: 0,
      working: 0,
      pending_acceptance: 0,
      completed: 0,
      refused: 0,
      cancelled: 0
    };
    visiblePermits.forEach(p => {
      const s = normalizePermitState(p.status);
      counts[s] = (counts[s] || 0) + 1;
    });
    return counts;
  }, [visiblePermits]);

  // 筛选后的作业票列表
  const filteredPermits = useMemo(() => {
    return visiblePermits.filter(p => {
      if (stateFilter !== 'all' && normalizePermitState(p.status) !== stateFilter) {
        return false;
      }
      if (searchKeyword.trim()) {
        const q = searchKeyword.toLowerCase();
        const match = p.permitNo.toLowerCase().includes(q) ||
          p.confinedSpaceName.toLowerCase().includes(q) ||
          p.applicant.toLowerCase().includes(q) ||
          p.guardian.toLowerCase().includes(q) ||
          p.projectName.toLowerCase().includes(q);
        if (!match) return false;
      }
      if (levelFilter !== 'all' && p.level !== levelFilter) return false;
      if (projectFilter !== 'all' && p.projectId !== projectFilter) return false;
      if (spaceFilter !== 'all' && p.confinedSpaceId !== spaceFilter && !p.confinedSpaceIds?.includes(spaceFilter)) return false;
      return true;
    });
  }, [visiblePermits, stateFilter, searchKeyword, levelFilter, projectFilter, spaceFilter]);

  // 新增保存作业票
  const handleAddPermit = (newPermit: ConfinedSpacePermit) => {
    const updated = [newPermit, ...permits];
    setPermits(updated);
    saveStoredConfinedPermits(updated);
  };

  // 更新作业票
  const handleUpdatePermit = (updatedPermit: ConfinedSpacePermit) => {
    const updated = permits.map(p => p.id === updatedPermit.id ? updatedPermit : p);
    setPermits(updated);
    saveStoredConfinedPermits(updated);
    if (selectedPermitForDetail?.id === updatedPermit.id) {
      setSelectedPermitForDetail(updatedPermit);
    }
    if (stepModalContext?.permit.id === updatedPermit.id) {
      setStepModalContext(prev => (prev ? { ...prev, permit: updatedPermit } : null));
    }
  };

  // 物理删除（严格限制仅草稿状态可执行）
  const handlePhysicalDeletePermit = (p: ConfinedSpacePermit) => {
    if (!canExecutePermitAction(p, 'physical_delete', rolePerspective).allowed) return;
    const updated = permits.filter(item => item.id !== p.id);
    setPermits(updated);
    saveStoredConfinedPermits(updated);
  };

  // 打开编辑弹窗（草稿 / 已驳回 / 已撤回）
  const handleEditPermit = (p: ConfinedSpacePermit) => {
    if (!canExecutePermitAction(p, 'edit', rolePerspective).allowed) return;
    setCopyFromPermit(null);
    setPreselectedWfIdForCreate(undefined);
    setEditingPermit(p);
    setIsCreateModalOpen(true);
  };

  // 复制新建（已驳回 / 已撤回 / 已验收 / 已拒绝 / 已作废）
  const handleCopyCreatePermit = (p: ConfinedSpacePermit) => {
    if (!canExecutePermitAction(p, 'copy_create', rolePerspective).allowed) return;
    setEditingPermit(null);
    setPreselectedWfIdForCreate(undefined);
    setCopyFromPermit(p);
    setIsCreateModalOpen(true);
  };

  // 发起人直接提交草稿 -> 审批中
  const handleSubmitDraftPermit = (p: ConfinedSpacePermit) => {
    if (!canExecutePermitAction(p, 'submit', rolePerspective).allowed) return;
    setActionBannerError('');
    const check = validatePermitProjectAndSpace({
      projectId: p.projectId,
      projectName: p.projectName,
      spaceId: p.confinedSpaceId || p.confinedSpaceIds?.[0],
      spaceCode: p.confinedSpaceCode,
      spaceName: p.confinedSpaceName
    });
    if (!check.valid) {
      setActionBannerError(check.reason || '所选项目已竣工或有限空间已封舱，禁止提交审核！');
      return;
    }
    const nextPermit = transitionSubmitDraft(p, currentUser?.name || p.applicant);
    handleUpdatePermit(nextPermit);
  };

  // 打开流转确认/原因弹窗
  const openTransitionDialog = (dialog: TransitionActionDialogState) => {
    setActionBannerError('');
    setTransitionDialog(dialog);
    setTransitionInput('');
    setTransitionError('');
  };

  const handleConfirmTransitionDialog = (e: React.FormEvent) => {
    e.preventDefault();
    if (!transitionDialog) return;
    const trimmed = transitionInput.trim();

    if (transitionDialog.type === 'physical_delete') {
      handlePhysicalDeletePermit(transitionDialog.permit);
      setTransitionDialog(null);
      return;
    }

    if (transitionDialog.type === 'cancel_permit') {
      if (transitionDialog.requireReason && !trimmed) {
        setTransitionError('处于“作业中”的单据作废/中止，必须填写明确的作废/中止原因');
        return;
      }
      const updated = transitionCancelPermit(
        transitionDialog.permit,
        operatorName,
        rolePerspective,
        trimmed || '发起人主动取消作废单据',
        transitionDialog.isForced
      );
      handleUpdatePermit(updated);
      setTransitionDialog(null);
      return;
    }

    if (transitionDialog.type === 'report_completion') {
      const updated = transitionReportCompletion(transitionDialog.permit, operatorName, trimmed);
      handleUpdatePermit(updated);
      setTransitionDialog(null);
      return;
    }

    if (transitionDialog.type === 'return_acceptance') {
      if (!trimmed) {
        setTransitionError('执行“验收退回”至作业中，请填写具体的现场核验不合格整改原因');
        return;
      }
      const updated = transitionReturnAcceptance(transitionDialog.permit, operatorName, trimmed);
      handleUpdatePermit(updated);
      setTransitionDialog(null);
      return;
    }
  };

  // 审批中 -> StepApprovalModal 同意/驳回回调
  const handleStepApprovalSubmit = (
    stepIndex: number,
    decision: 'approved' | 'rejected',
    comment: string,
    checkedItems: string[],
    rejectReason?: string,
    signerName?: string
  ) => {
    const targetPermit = stepModalContext?.permit;
    if (!targetPermit) return;

    const nowTimeStr = formatLocalDateTime(new Date());
    const targetStep = targetPermit.approvalSteps[stepIndex];
    const resolvedOperator = signerName?.trim() || targetStep?.approverName || operatorName;

    let updatedSteps = targetPermit.approvalSteps.map((s, idx) => {
      if (idx === stepIndex) {
        return {
          ...s,
          approverName: resolvedOperator,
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
        time: nowTimeStr,
        comment: comment || targetStep?.comment,
        rejectReason: decision === 'rejected' ? rejectReason : undefined
      }
    ];

    let newStatus: ConfinedPermitStatus = targetPermit.status;
    let countdownEndTime = targetPermit.countdownEndTime;
    let isBoardHung = targetPermit.isBoardHung;
    let lastRoutineCheckTime = targetPermit.lastRoutineCheckTime;

    if (decision === 'rejected') {
      newStatus = 'rejected';
    } else {
      const approvalOnly = updatedSteps.filter(st => st.stepType !== 'cc');
      const allApproved = approvalOnly.every(st => st.status === 'approved');
      if (allApproved) {
        newStatus = 'working';
        isBoardHung = true;
        lastRoutineCheckTime = lastRoutineCheckTime || nowTimeStr;
        countdownEndTime =
          targetPermit.workEndTime || formatLocalDateTime(new Date(Date.now() + 24 * 3600000));
        updatedSteps = updatedSteps.map(s =>
          s.stepType === 'cc'
            ? {
                ...s,
                status: 'approved' as const,
                approverName: s.approverName || s.roleName,
                comment: s.comment || `审批已通过，系统已自动抄送${s.roleName}知会。`,
                time: s.time || nowTimeStr
              }
            : s
        );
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

    handleUpdatePermit({
      ...targetPermit,
      approvalSteps: updatedSteps,
      approvalHistory: appendedHistory,
      status: newStatus,
      isBoardHung,
      lastRoutineCheckTime,
      countdownEndTime,
      updatedAt: `${nowTimeStr}:00`
    });
    setStepModalContext(null);
  };

  // 提交新增或修改作业票
  const handlePermitModalSubmit = (submittedPermit: ConfinedSpacePermit) => {
    if (editingPermit) {
      handleUpdatePermit(submittedPermit);
    } else {
      handleAddPermit(submittedPermit);
    }
  };

  return (
    <div className="space-y-4">
      {/* 主面板容器：有限空间作业审批表主表与状态机权限管控 */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        {/* 顶部角色操作视角切换 + 筛选与操作工具栏 */}
        <div className="p-4 border-b border-slate-200 space-y-3 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* 双角色操作视角切换器 */}
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 border border-slate-200">
                <button
                  type="button"
                  onClick={() => setRolePerspective('initiator')}
                  className={`px-3 py-1.5 rounded-md text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                    rolePerspective === 'initiator'
                      ? 'bg-white text-blue-700 shadow-2xs border border-blue-200/80'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>发起人视角（作业方）</span>
                </button>
                <button
                  type="button"
                  onClick={() => setRolePerspective('approver')}
                  className={`px-3 py-1.5 rounded-md text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                    rolePerspective === 'approver'
                      ? 'bg-white text-indigo-700 shadow-2xs border border-indigo-200/80'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Shield className="w-3.5 h-3.5" />
                  <span>审批 / 验收人视角（管理/安全方）</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => setIsMatrixModalOpen(true)}
                className="px-2.5 py-1.5 bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                title="查看《二、单据状态与操作权限限制矩阵》"
              >
                <Table2 className="w-3.5 h-3.5 text-indigo-600" />
                <span>状态权限矩阵</span>
              </button>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <div className="text-xs text-slate-500 font-medium hidden sm:block">
                共 <strong className="text-blue-600 font-bold">{filteredPermits.length}</strong> 份单据
              </div>

              {rolePerspective === 'initiator' && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingPermit(null);
                    setCopyFromPermit(null);
                    setPreselectedWfIdForCreate(undefined);
                    setIsCreateModalOpen(true);
                  }}
                  className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold rounded-lg shadow-2xs flex items-center gap-1.5 transition-all cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>作业票申请</span>
                </button>
              )}
            </div>
          </div>

          {/* 9大单据状态过滤栏（草稿态对审批/验收人完全隐藏） */}
          <div className="flex flex-wrap items-center gap-1.5 p-1.5 bg-slate-50 rounded-xl border border-slate-200/80">
            <button
              type="button"
              onClick={() => setStateFilter('all')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                stateFilter === 'all'
                  ? 'bg-slate-900 text-white shadow-2xs'
                  : 'text-slate-600 hover:bg-white hover:text-slate-900'
              }`}
            >
              <span>全部状态</span>
              <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                stateFilter === 'all' ? 'bg-white/20 text-white' : 'bg-slate-200/80 text-slate-700'
              }`}>
                {visiblePermits.length}
              </span>
            </button>

            {PERMIT_STATE_MACHINE_LIST.filter(
              meta => !(meta.state === 'draft' && rolePerspective === 'approver')
            ).map(meta => {
              const count = stateCounts[meta.state] || 0;
              const isActive = stateFilter === meta.state;
              return (
                <button
                  key={meta.state}
                  type="button"
                  onClick={() => setStateFilter(meta.state)}
                  title={`${meta.label} · ${rolePerspective === 'initiator' ? `发起人：${meta.initiatorOpsText}` : `审批/验收人：${meta.approverOpsText}`}`}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 transition-all cursor-pointer border ${
                    isActive
                      ? `${meta.badgeClass} shadow-2xs font-bold`
                      : 'border-transparent text-slate-600 hover:bg-white hover:border-slate-200'
                  }`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${meta.dotClass}`} />
                  <span>{meta.shortLabel}</span>
                  <span className={`px-1 rounded text-[10px] font-mono ${
                    isActive ? 'bg-white/70 text-current' : 'bg-slate-200/70 text-slate-600'
                  }`}>
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* 搜索与多维属性筛选 */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative w-64">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="搜索审批单号/舱室/船舶/申请人..."
                value={searchKeyword}
                onChange={(e) => setSearchKeyword(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-blue-500"
              />
            </div>

            <select
              value={levelFilter}
              onChange={(e) => setLevelFilter(e.target.value)}
              className="text-xs py-1.5 px-2.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-700 focus:outline-hidden focus:ring-1 focus:ring-blue-500"
            >
              <option value="all">全部作业等级</option>
              <option value="level_1">一级 (特涂/狭小焊接)</option>
              <option value="level_2">二级 (普通受限)</option>
            </select>

            <select
              value={projectFilter}
              onChange={(e) => setProjectFilter(e.target.value)}
              className="text-xs py-1.5 px-2.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-700 focus:outline-hidden focus:ring-1 focus:ring-blue-500"
            >
              <option value="all">全部工程船舶</option>
              {MOCK_PROJECTS.map(proj => (
                <option key={proj.id} value={proj.id}>{proj.name}</option>
              ))}
            </select>

            <select
              value={spaceFilter}
              onChange={(e) => setSpaceFilter(e.target.value)}
              className="text-xs py-1.5 px-2.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-700 focus:outline-hidden focus:ring-1 focus:ring-blue-500 max-w-[180px] truncate"
            >
              <option value="all">全部关联有限空间</option>
              {confinedWorkfaces.map(wf => (
                <option key={wf.id} value={wf.id}>{wf.name}</option>
              ))}
            </select>

            {(searchKeyword || levelFilter !== 'all' || projectFilter !== 'all' || spaceFilter !== 'all' || stateFilter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setSearchKeyword('');
                  setLevelFilter('all');
                  setProjectFilter('all');
                  setSpaceFilter('all');
                  setStateFilter('all');
                }}
                className="text-xs text-blue-600 hover:text-blue-800 flex items-center gap-1 cursor-pointer font-medium"
              >
                <RotateCcw className="w-3 h-3" />
                <span>重置筛选</span>
              </button>
            )}

            <div className="ml-auto text-[11px] text-slate-500 hidden xl:flex items-center gap-1.5">
              <Lock className="w-3 h-3 text-slate-400" />
              <span>
                {rolePerspective === 'approver'
                  ? '审批/验收人视角：草稿单据已自动隔离不可见，终态单据严格只读'
                  : '发起人视角：仅草稿支持删除，审批中已有节点通过禁止撤回'}
              </span>
            </div>
          </div>

          {actionBannerError && (
            <div className="px-3.5 py-2 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs font-semibold flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 shrink-0 text-red-600" />
                <span>{actionBannerError}</span>
              </div>
              <button
                type="button"
                onClick={() => setActionBannerError('')}
                className="text-red-500 hover:text-red-700 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* 综合审批表列表 */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50/90 text-slate-600 border-b border-slate-200 text-[11px] font-semibold select-none">
                <th className="py-2.5 pl-2.5 pr-1.5 whitespace-nowrap">审批单号</th>
                <th className="py-2.5 px-1.5 whitespace-nowrap">申请人</th>
                <th className="py-2.5 px-1.5 whitespace-nowrap">申请部门</th>
                <th className="py-2.5 px-1.5 text-center whitespace-nowrap">等级</th>
                <th className="py-2.5 px-1.5 whitespace-nowrap">作业区域</th>
                <th className="py-2.5 px-1.5 whitespace-nowrap">造船项目</th>
                <th className="py-2.5 px-1.5 whitespace-nowrap">作业时间</th>
                <th className="py-2.5 px-1.5 whitespace-nowrap">监护人/安全员</th>
                <th className="py-2.5 px-1.5 text-center whitespace-nowrap">单据状态</th>
                <th className="py-2.5 pl-1.5 pr-2.5 text-center whitespace-nowrap">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredPermits.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-12 text-center text-slate-400">
                    <FileCheck2 className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                    <div>暂无符合筛选条件的有限空间作业审批表</div>
                  </td>
                </tr>
              ) : (
                filteredPermits.map((p) => {
                  const canonicalState = normalizePermitState(p.status);
                  const stateMeta = PERMIT_STATE_META[canonicalState];
                  const guardianDisplayName = (p.guardian || '')
                    .replace(/\s*[（(][^）)]*[）)]\s*$/, '')
                    .trim() || '-';

                  return (
                      <tr key={p.id} className="hover:bg-blue-50/20 transition-colors">

                        {/* 审批单号 */}
                        <td className="py-2 pl-2.5 pr-1.5 font-mono font-bold text-slate-900 text-[11px] whitespace-nowrap">
                          {p.permitNo}
                        </td>

                        {/* 申请人 */}
                        <td className="py-2 px-1.5 whitespace-nowrap">
                          <span className="text-slate-900 font-semibold">{p.applicant}</span>
                        </td>

                        {/* 申请部门 */}
                        <td className="py-2 px-1.5 max-w-[96px]">
                          <span className="block truncate text-slate-700" title={p.department}>
                            {p.department}
                          </span>
                        </td>

                        {/* 等级 */}
                        <td className="py-2 px-1.5 text-center whitespace-nowrap">
                          {p.level === 'level_1' ? (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-extrabold bg-red-100 text-red-700 border border-red-300 inline-block">
                              一级
                            </span>
                          ) : (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-blue-700 border border-blue-300 inline-block">
                              二级
                            </span>
                          )}
                        </td>

                        {/* 作业区域 */}
                        <td className="py-2 px-1.5 max-w-[132px]">
                          {(() => {
                            const spaces = getPermitSpaces(p);
                            const primary = spaces[0];
                            const extraCount = spaces.length - 1;
                            const isPopoverOpen = activeSpacePopover?.permitId === p.id;
                            return (
                              <div className="flex items-center gap-1 min-w-0 max-w-[128px]">
                                <Layers className="w-3 h-3 text-blue-600 shrink-0" />
                                <span
                                  className="font-semibold text-slate-800 truncate"
                                  title={primary.name}
                                >
                                  {primary.name}
                                </span>
                                {extraCount > 0 && (
                                  <button
                                    type="button"
                                    data-space-trigger="true"
                                    onMouseEnter={(e) => openSpacePopover(p.id, e.currentTarget, false)}
                                    onMouseLeave={scheduleCloseSpacePopover}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      openSpacePopover(p.id, e.currentTarget, true);
                                    }}
                                    className={`px-1 py-0.2 rounded text-[10px] font-bold font-mono shrink-0 border transition-colors cursor-pointer ${
                                      isPopoverOpen
                                        ? 'bg-blue-600 text-white border-blue-600'
                                        : 'bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100'
                                    }`}
                                    title={`悬停或点击查看全部 ${spaces.length} 个作业区域`}
                                  >
                                    +{extraCount}
                                  </button>
                                )}
                              </div>
                            );
                          })()}
                        </td>

                        {/* 造船项目 */}
                        <td className="py-2 px-1.5 max-w-[116px]">
                          <span className="block truncate text-slate-700 font-medium" title={p.projectName}>
                            {p.projectName}
                          </span>
                        </td>

                        {/* 作业时间（开始与结束分两行显示） */}
                        <td className="py-1.5 px-1.5 whitespace-nowrap">
                          <div className="text-[11px] leading-tight text-slate-800 font-mono tabular-nums space-y-0.5">
                            <div className="flex items-center gap-0.5">
                              <span className="text-[10px] text-slate-400 font-sans">起</span>
                              <span className="font-semibold">{p.workStartTime.substring(5, 16)}</span>
                            </div>
                            <div className="flex items-center gap-0.5 text-slate-600">
                              <span className="text-[10px] text-slate-400 font-sans">止</span>
                              <span>{p.workEndTime.substring(5, 16)}</span>
                            </div>
                          </div>
                        </td>

                        {/* 专职监护（仅显示人名） */}
                        <td className="py-2 px-1.5 whitespace-nowrap">
                          <div
                            className="flex items-center gap-1 text-slate-800"
                            title={p.guardianPhone ? `${p.guardian} (${p.guardianPhone})` : p.guardian}
                          >
                            <ShieldCheck className="w-3 h-3 text-emerald-600 shrink-0" />
                            <span className="font-semibold">{guardianDisplayName}</span>
                          </div>
                        </td>

                        {/* 单据状态 */}
                        <td className="py-2 px-1.5 text-center whitespace-nowrap">
                          <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold border inline-flex items-center gap-1 ${stateMeta.badgeClass}`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${stateMeta.dotClass}`} />
                            <span>{stateMeta.label}</span>
                          </span>
                        </td>

                        {/* 操作区 */}
                        <td className="py-2 pl-1.5 pr-2.5 text-center whitespace-nowrap">
                          <div className="inline-flex items-center gap-1 justify-center flex-nowrap whitespace-nowrap">
                            {/* 1. 提交（草稿 · 发起人） */}
                            {canonicalState === 'draft' && rolePerspective === 'initiator' && (
                              <button
                                type="button"
                                onClick={() => handleSubmitDraftPermit(p)}
                                className="px-1.5 py-1 bg-blue-600 hover:bg-blue-500 text-white rounded font-bold text-[11px] transition-colors cursor-pointer inline-flex items-center gap-0.5 shadow-2xs"
                              >
                                <Send className="w-3 h-3" />
                                <span>提交</span>
                              </button>
                            )}

                            {/* 审批处理（审批中 · 审批人） */}
                            {canonicalState === 'pending_approval' && rolePerspective === 'approver' && (
                              <button
                                type="button"
                                onClick={() => handleOpenApprovalModal(p)}
                                className="px-2 py-1 bg-blue-600 hover:bg-blue-500 text-white rounded font-bold text-[11px] transition-colors cursor-pointer inline-flex items-center gap-1 shadow-2xs"
                                title="支持：同意、驳回"
                              >
                                <FileSignature className="w-3 h-3" />
                                <span>审批处理</span>
                              </button>
                            )}

                            {/* 2. 确认验收（作业中 · 发起人 / 待验收 · 审批验收人互斥显示） */}
                            {canonicalState === 'working' && rolePerspective === 'initiator' && (
                              <button
                                type="button"
                                onClick={() => openTransitionDialog({ type: 'report_completion', permit: p })}
                                className="px-2 py-1 bg-indigo-600 hover:bg-indigo-500 text-white rounded font-bold text-[11px] transition-colors cursor-pointer inline-flex items-center gap-1 shadow-2xs"
                              >
                                <ClipboardCheck className="w-3 h-3" />
                                <span>确认验收</span>
                              </button>
                            )}

                            {canonicalState === 'pending_acceptance' && rolePerspective === 'approver' && (() => {
                              const activeAcceptanceMode = acceptanceModeByPermit[p.id] || 'accept';
                              return (
                                <div
                                  className="inline-flex items-center rounded-md border border-slate-200 bg-white overflow-hidden shadow-2xs"
                                  role="group"
                                  aria-label="验收互斥操作切换"
                                >
                                  {activeAcceptanceMode === 'accept' ? (
                                    <button
                                      type="button"
                                      onClick={() => handleOpenCloseAcceptance(p, 'accept')}
                                      className="px-2 py-1 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] transition-colors cursor-pointer inline-flex items-center gap-1"
                                      title="现场核验合格，点击执行确认验收"
                                    >
                                      <CheckCircle2 className="w-3 h-3" />
                                      <span>确认验收</span>
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => handleOpenCloseAcceptance(p, 'return')}
                                      className="px-2 py-1 bg-orange-600 hover:bg-orange-500 text-white font-bold text-[11px] transition-colors cursor-pointer inline-flex items-center gap-1"
                                      title="现场核验不合格，点击执行验收退回"
                                    >
                                      <RotateCcw className="w-3 h-3" />
                                      <span>验收退回</span>
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setAcceptanceModeByPermit(prev => ({
                                        ...prev,
                                        [p.id]: activeAcceptanceMode === 'accept' ? 'return' : 'accept'
                                      }))
                                    }
                                    className="px-1.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-600 border-l border-slate-200 transition-colors cursor-pointer inline-flex items-center"
                                    title={activeAcceptanceMode === 'accept' ? '切换显示：验收退回' : '切换显示：确认验收'}
                                  >
                                    <ArrowLeftRight className="w-3 h-3" />
                                  </button>
                                </div>
                              );
                            })()}

                            {/* 中止（作业中 · 审批/验收人） */}
                            {canonicalState === 'working' && rolePerspective === 'approver' && (
                              <button
                                type="button"
                                onClick={() =>
                                  openTransitionDialog({
                                    type: 'cancel_permit',
                                    permit: p,
                                    isForced: true,
                                    requireReason: true
                                  })
                                }
                                className="px-2 py-1 bg-red-600 hover:bg-red-500 text-white rounded font-bold text-[11px] transition-colors cursor-pointer inline-flex items-center gap-1 shadow-2xs"
                                title="异常情况中止作业并作废，必填中止原因"
                              >
                                <StopCircle className="w-3 h-3" />
                                <span>中止</span>
                              </button>
                            )}

                            {/* 3. 编辑（草稿 / 已驳回 / 已撤回 · 发起人） */}
                            {(canonicalState === 'draft' || canonicalState === 'rejected' || canonicalState === 'withdrawn') &&
                              rolePerspective === 'initiator' && (
                              <button
                                type="button"
                                onClick={() => handleEditPermit(p)}
                                className={
                                  canonicalState === 'draft'
                                    ? 'px-1.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded font-semibold text-[11px] transition-colors cursor-pointer inline-flex items-center gap-0.5 border border-slate-300'
                                    : 'px-2 py-1 bg-amber-600 hover:bg-amber-500 text-white rounded font-bold text-[11px] transition-colors cursor-pointer inline-flex items-center gap-1 shadow-2xs'
                                }
                              >
                                <Edit3 className={`w-3 h-3 ${canonicalState === 'draft' ? 'text-blue-600' : ''}`} />
                                <span>编辑</span>
                              </button>
                            )}

                            {/* 4. 查看 */}
                            <button
                              type="button"
                              onClick={() =>
                                handleViewDetail(
                                  p,
                                  (canonicalState === 'rejected' || canonicalState === 'withdrawn') && rolePerspective === 'approver'
                                    ? 'approval'
                                    : 'overview',
                                  true
                                )
                              }
                              className="px-1.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded font-semibold text-[11px] transition-colors cursor-pointer inline-flex items-center gap-0.5 border border-slate-300"
                            >
                              <Eye className="w-3 h-3 text-blue-600" />
                              <span>查看</span>
                            </button>

                            {/* 5. 删除（草稿 · 发起人） */}
                            {canonicalState === 'draft' && rolePerspective === 'initiator' && (
                              <button
                                type="button"
                                onClick={() => openTransitionDialog({ type: 'physical_delete', permit: p })}
                                className="px-1.5 py-1 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 rounded font-bold text-[11px] transition-colors cursor-pointer inline-flex items-center gap-0.5"
                                title="仅草稿状态支持删除，删除后数据直接清除"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>删除</span>
                              </button>
                            )}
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

      {/* 弹窗：办理 / 编辑 / 复制新建 有限空间作业审批表 */}
      {isCreateModalOpen && (
        <ConfinedSpacePermitModal
          isOpen={isCreateModalOpen}
          onClose={() => {
            setIsCreateModalOpen(false);
            setEditingPermit(null);
            setCopyFromPermit(null);
          }}
          onSubmit={handlePermitModalSubmit}
          preselectedWorkfaceId={preselectedWfIdForCreate}
          editingPermit={editingPermit}
          copyFromPermit={copyFromPermit}
        />
      )}

      {/* 弹窗：审批表核验详情 */}
      {selectedPermitForDetail && (
        <ConfinedSpacePermitDetailModal
          isOpen={Boolean(selectedPermitForDetail)}
          permit={selectedPermitForDetail}
          currentUser={currentUser}
          rolePerspective={rolePerspective}
          onCopyCreate={handleCopyCreatePermit}
          enableDetailLifecycleActions={true}
          onClose={() => {
            setSelectedPermitForDetail(null);
            setAutoOpenCloseModal(false);
          }}
          onUpdatePermit={handleUpdatePermit}
          initialTab={detailModalTab}
          isReadOnly={detailModalReadOnly}
          autoOpenCloseModal={autoOpenCloseModal}
          initialCloseAction={closeModalInitialAction}
        />
      )}

      {/* 弹窗：审批中 -> 审批人多模式处理（同意 / 驳回 / 拒绝 / 转审 / 加签） */}
      {stepModalContext && (
        <StepApprovalModal
          isOpen={Boolean(stepModalContext)}
          permit={stepModalContext.permit}
          stepIndex={stepModalContext.stepIndex}
          currentUser={currentUser}
          onClose={() => setStepModalContext(null)}
          onSubmitApproval={handleStepApprovalSubmit}
          onExtendedAction={(updatedPermit) => {
            handleUpdatePermit(updatedPermit);
            setStepModalContext(null);
          }}
        />
      )}

      {/* 弹窗：状态机流转操作确认与必填原因校验 */}
      {transitionDialog && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden">
            <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-bold">
                <AlertTriangle className="w-4 h-4 text-amber-400" />
                <span>
                  {transitionDialog.type === 'physical_delete' && '删除草稿作业票'}
                  {transitionDialog.type === 'cancel_permit' &&
                    (transitionDialog.isForced ? '中止作业并作废单据' : transitionDialog.requireReason ? '作业中申请作废' : '单据作废确认')}
                  {transitionDialog.type === 'report_completion' && '确认验收'}
                  {transitionDialog.type === 'return_acceptance' && '现场核验退回至作业中'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setTransitionDialog(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmTransitionDialog} className="p-5 space-y-3.5 text-xs">
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
                <div className="font-mono font-bold text-slate-900">{transitionDialog.permit.permitNo}</div>
                <div className="text-slate-600">{transitionDialog.permit.confinedSpaceName} · {transitionDialog.permit.projectName}</div>
              </div>

              {transitionDialog.type === 'physical_delete' ? (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-800 leading-relaxed">
                  该单据处于<strong>草稿</strong>状态，执行删除后数据将直接清除且不可恢复。是否确认删除？
                </div>
              ) : (
                <div className="space-y-1.5">
                  <label className="block font-bold text-slate-700">
                    {transitionDialog.type === 'cancel_permit' && (
                      <>
                        {transitionDialog.isForced ? '中止 / 作废原因' : '作废原因'}
                        {transitionDialog.requireReason ? <span className="text-red-500"> *（作业中作废必填）</span> : '（选填）'}
                      </>
                    )}
                    {transitionDialog.type === 'report_completion' && '完工清场与验收说明（选填）'}
                    {transitionDialog.type === 'return_acceptance' && (
                      <>
                        验收退回整改原因 <span className="text-red-500">*</span>
                      </>
                    )}
                  </label>
                  <textarea
                    rows={3}
                    value={transitionInput}
                    onChange={(e) => {
                      setTransitionError('');
                      setTransitionInput(e.target.value);
                    }}
                    placeholder={
                      transitionDialog.type === 'report_completion'
                        ? '例：全员与工器具已全部出舱，照明电缆已撤除，提请安全验收。'
                        : transitionDialog.type === 'return_acceptance'
                          ? '请说明现场核验发现的未清场或安全隐患问题...'
                          : transitionDialog.type === 'cancel_permit' && transitionDialog.requireReason
                            ? '请必填作业中作废或中止的具体原因...'
                            : '请输入说明...'
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              )}

              {transitionError && (
                <div className="p-2 rounded bg-red-50 border border-red-200 text-red-700 text-[11px] font-semibold flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>{transitionError}</span>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setTransitionDialog(null)}
                  className="px-3.5 py-1.5 text-slate-600 hover:bg-slate-100 rounded-lg border border-slate-200 font-semibold cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className={`px-4 py-1.5 text-white rounded-lg font-bold shadow-2xs cursor-pointer ${
                    transitionDialog.type === 'physical_delete' || transitionDialog.type === 'cancel_permit'
                      ? 'bg-red-600 hover:bg-red-700'
                      : transitionDialog.type === 'return_acceptance'
                        ? 'bg-orange-600 hover:bg-orange-700'
                        : 'bg-blue-600 hover:bg-blue-700'
                  }`}
                >
                  确认执行
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 弹窗：二、单据状态与操作权限限制矩阵 */}
      {isMatrixModalOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto"
          onClick={() => setIsMatrixModalOpen(false)}
        >
          <div
            className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-5xl overflow-hidden my-6 max-h-[90vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <Table2 className="w-4 h-4 text-cyan-400" />
                <span className="text-sm font-bold">二、单据状态与操作权限限制矩阵</span>
              </div>
              <button
                type="button"
                onClick={() => setIsMatrixModalOpen(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="overflow-auto p-5">
              <table className="w-full text-left border-collapse text-xs border border-slate-200">
                <thead>
                  <tr className="bg-slate-100 text-slate-700 border-b border-slate-200 font-bold">
                    <th className="py-2.5 px-3 w-36 border-r border-slate-200">单据状态</th>
                    <th className="py-2.5 px-3 w-52 border-r border-slate-200">发起人（作业方）可执行操作</th>
                    <th className="py-2.5 px-3 w-56 border-r border-slate-200">审批 / 验收人（管理/安全方）可执行操作</th>
                    <th className="py-2.5 px-3">核心限制与数据约束</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {PERMIT_STATE_MACHINE_LIST.map(meta => (
                    <tr key={meta.state} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3 border-r border-slate-200 font-bold text-slate-900">
                        <span className={`px-2 py-0.5 rounded-full text-[11px] border inline-flex items-center gap-1.5 ${meta.badgeClass}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${meta.dotClass}`} />
                          <span>{meta.label}</span>
                        </span>
                      </td>
                      <td className="py-2.5 px-3 border-r border-slate-200 text-slate-800 font-medium">
                        {meta.initiatorOpsText}
                      </td>
                      <td className="py-2.5 px-3 border-r border-slate-200 text-slate-800 font-medium">
                        {meta.approverOpsText}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 leading-relaxed">
                        {meta.constraintText}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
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
