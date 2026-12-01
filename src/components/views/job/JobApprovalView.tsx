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
  Ban,
  Check,
  RotateCcw,
  Eye,
  X
} from 'lucide-react';
import {
  ConfinedSpacePermit,
  ApprovalHistoryItem,
  getStoredConfinedPermits,
  saveStoredConfinedPermits,
  getAvailableConfinedWorkfaces,
  canApprovePermitStep,
  getPermitGasApprovalGate,
  getPermitApprovalHistory,
  formatLocalDateTime
} from '@/src/data/confinedSpacePermitData';
import { WorkfaceRecord } from '@/src/data/workfaceData';
import { ViewType } from '@/src/types';
import { ConfinedSpacePermitDetailModal } from './ConfinedSpacePermitDetailModal';
import { StepApprovalModal } from './StepApprovalModal';

interface JobApprovalViewProps {
  currentUser?: { username: string; role: string; name: string };
  onNavigate?: (view: ViewType) => void;
}

type ApprovalStage = 'pending' | 'in_progress' | 'approved' | 'rejected' | 'refused';
type ApprovalFilterTab = 'all' | ApprovalStage;

function getPermitApprovalStage(p: ConfinedSpacePermit): ApprovalStage | null {
  if (p.status === 'draft' || p.status === 'withdrawn' || p.status === 'cancelled') return null;
  if (p.status === 'rejected') return 'rejected';
  if (p.status === 'refused') return 'refused';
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

export function JobApprovalView({ currentUser, onNavigate }: JobApprovalViewProps) {
  const [permits, setPermits] = useState<ConfinedSpacePermit[]>(() => getStoredConfinedPermits());
  const [confinedWorkfaces, setConfinedWorkfaces] = useState<WorkfaceRecord[]>(() => getAvailableConfinedWorkfaces());
  const [activeFilterTab, setActiveFilterTab] = useState<ApprovalFilterTab>('all');
  const [searchKeyword, setSearchKeyword] = useState<string>('');
  const [levelFilter, setLevelFilter] = useState<string>('all');

  // 详情/会签弹窗状态
  const [selectedPermitForDetail, setSelectedPermitForDetail] = useState<ConfinedSpacePermit | null>(null);
  const [detailReadOnly, setDetailReadOnly] = useState<boolean>(false);
  const [detailInitialTab, setDetailInitialTab] = useState<'overview' | 'approval'>('overview');

  // 一键直达当前待审节点签署弹窗状态
  const [quickSignTarget, setQuickSignTarget] = useState<{
    permit: ConfinedSpacePermit;
    stepIndex: number;
  } | null>(null);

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
    };
    window.addEventListener('shipyard_confined_permit_changed', handleSync);
    window.addEventListener('shipyard_workfaces_changed', handleSync);
    return () => {
      window.removeEventListener('shipyard_confined_permit_changed', handleSync);
      window.removeEventListener('shipyard_workfaces_changed', handleSync);
    };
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

  // 一键直达节点签批提交
  const handleQuickStepApprovalSubmit = (
    stepIndex: number,
    decision: 'approved' | 'rejected',
    comment: string,
    checkedItems: string[],
    rejectReason?: string,
    signerName?: string
  ) => {
    if (!quickSignTarget) return;
    const targetPermit = quickSignTarget.permit;
    if (decision === 'approved' && !canApprovePermitStep(targetPermit, stepIndex).allowed) {
      return;
    }

    const nowTimeStr = formatLocalDateTime(new Date());
    const targetStep = targetPermit.approvalSteps[stepIndex];
    const resolvedOperator = signerName?.trim() || targetStep?.approverName || '岗位授权人';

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

  // 统计口径（严格按“先检测后审批”顺序：待审批、审批中、已通过、已驳回、已拒绝）
  const stats = useMemo(() => {
    let pendingCount = 0;
    let inProgressCount = 0;
    let passedTotalCount = 0;
    let rejectedCount = 0;
    let refusedCount = 0;

    permits.forEach(p => {
      const stage = getPermitApprovalStage(p);
      if (stage === 'pending') pendingCount += 1;
      else if (stage === 'in_progress') inProgressCount += 1;
      else if (stage === 'approved') passedTotalCount += 1;
      else if (stage === 'rejected') rejectedCount += 1;
      else if (stage === 'refused') refusedCount += 1;
    });

    return {
      pendingCount,
      inProgressCount,
      passedTotalCount,
      rejectedCount,
      refusedCount,
      totalCount: pendingCount + inProgressCount + passedTotalCount + rejectedCount + refusedCount
    };
  }, [permits]);

  // 过滤列表（未完成气体检测或检测异常的作业票先留在「气体检测管理」，达标后自动进入审批队列）
  const filteredPermits = useMemo(() => {
    return permits.filter(p => {
      const stage = getPermitApprovalStage(p);
      if (!stage) return false;

      if (activeFilterTab !== 'all' && stage !== activeFilterTab) return false;

      if (levelFilter !== 'all' && p.level !== levelFilter) return false;

      if (searchKeyword.trim()) {
        const q = searchKeyword.toLowerCase();
        const match =
          p.permitNo.toLowerCase().includes(q) ||
          p.confinedSpaceName.toLowerCase().includes(q) ||
          p.projectName.toLowerCase().includes(q) ||
          p.applicant.toLowerCase().includes(q) ||
          p.department.toLowerCase().includes(q);
        if (!match) return false;
      }

      return true;
    });
  }, [permits, activeFilterTab, levelFilter, searchKeyword]);

  return (
    <div className="space-y-4">
      {/* 主工作区：筛选栏 + 审批流程队列 */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          {/* 页签筛选：全部置最前，依次为 待审批、审批中、已通过、已驳回 */}
          <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-lg text-xs">
            <button
              type="button"
              onClick={() => setActiveFilterTab('all')}
              className={`px-3 py-1.5 rounded-md font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                activeFilterTab === 'all'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span>全部</span>
              <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-slate-200 text-slate-700 font-mono">
                {stats.totalCount}
              </span>
            </button>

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
              onClick={() => setActiveFilterTab('in_progress')}
              className={`px-3 py-1.5 rounded-md font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                activeFilterTab === 'in_progress'
                  ? 'bg-white text-blue-700 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span>审批中</span>
              <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-blue-100 text-blue-800 font-mono">
                {stats.inProgressCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveFilterTab('approved')}
              className={`px-3 py-1.5 rounded-md font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                activeFilterTab === 'approved'
                  ? 'bg-white text-emerald-700 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span>已通过</span>
              <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-emerald-100 text-emerald-800 font-mono">
                {stats.passedTotalCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveFilterTab('rejected')}
              className={`px-3 py-1.5 rounded-md font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                activeFilterTab === 'rejected'
                  ? 'bg-white text-orange-700 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span>已驳回</span>
              <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-orange-100 text-orange-700 font-mono">
                {stats.rejectedCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveFilterTab('refused')}
              className={`px-3 py-1.5 rounded-md font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                activeFilterTab === 'refused'
                  ? 'bg-white text-red-700 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span>已拒绝</span>
              <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-red-100 text-red-700 font-mono">
                {stats.refusedCount}
              </span>
            </button>
          </div>

          {/* 搜索与等级过滤 */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative w-64">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchKeyword}
                onChange={e => setSearchKeyword(e.target.value)}
                placeholder="搜索单号、作业区域、项目或申请人..."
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

            {(searchKeyword || levelFilter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setSearchKeyword('');
                  setLevelFilter('all');
                }}
                className="text-xs text-blue-600 hover:text-blue-800 flex items-center gap-1 cursor-pointer font-medium"
              >
                <RotateCcw className="w-3 h-3" />
                <span>重置</span>
              </button>
            )}

            <div className="text-[11px] text-slate-500 bg-slate-50 border border-slate-200 px-2.5 py-1.5 rounded-lg hidden lg:flex items-center gap-1.5">
              <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
              <span>当前签批人：<strong className="text-slate-800">{currentUser?.name || '张工 (系统管理员)'}</strong></span>
            </div>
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
                    <div className="text-xs font-semibold text-slate-500">当前分类下暂无需要处理的作业票</div>
                    <div className="text-[11px] text-slate-400 mt-1">新建作业票需先在「气体检测管理」完成检测并达标后，自动流转进入待审批队列</div>
                  </td>
                </tr>
              ) : (
                filteredPermits.map(p => {
                  const approvalOnlySteps = p.approvalSteps.filter(s => s.stepType !== 'cc');
                  const ccStep = p.approvalSteps.find(s => s.stepType === 'cc');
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
                  const spaces = getPermitSpaces(p);
                  const primarySpace = spaces[0];
                  const extraSpaceCount = spaces.length - 1;
                  const isSpacePopoverOpen = activeSpacePopover?.permitId === p.id;

                  return (
                      <tr key={p.id} className="hover:bg-blue-50/20 transition-colors">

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
                        <td className="py-3 px-3 min-w-[170px]">
                          <div className="space-y-1">
                            <div className="flex items-center justify-between gap-2 text-[11px]">
                              <span
                                className={`font-semibold truncate max-w-[130px] ${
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
                            {ccStep && (
                              <div className="text-[10px] text-cyan-700 font-medium truncate">
                                {ccStep.status === 'approved' ? '已抄送' : '抄送'}：{ccStep.roleName}
                              </div>
                            )}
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
                          {approvalStage === 'refused' && (
                            <span
                              className="inline-flex items-center gap-1 px-2 py-0.5 bg-red-50 text-red-700 border border-red-300 rounded-md font-bold text-[11px]"
                              title={p.refusalInfo?.reason || rejectedStep?.rejectReason || '流程已拒绝终结'}
                            >
                              <Ban className="w-3 h-3 text-red-600" />
                              <span>已拒绝</span>
                            </span>
                          )}
                        </td>

                        {/* 操作 */}
                        <td className="py-3 px-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5 justify-end flex-nowrap whitespace-nowrap">
                            {p.status === 'pending_approval' && currentPendingStep && stepGate.allowed && (
                              <button
                                type="button"
                                onClick={() => setQuickSignTarget({ permit: p, stepIndex: firstPendingIdx })}
                                title={`打开【${currentPendingStep.roleName}】节点签批`}
                                className="px-2.5 py-1 bg-amber-600 hover:bg-amber-500 text-white rounded font-bold text-xs shadow-2xs transition-colors cursor-pointer inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                              >
                                <FileSignature className="w-3.5 h-3.5" />
                                <span>审批</span>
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
