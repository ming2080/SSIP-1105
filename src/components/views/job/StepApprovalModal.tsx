/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * 福建东南造船有限公司 - 作业票审批弹窗 (基本信息 + 审批通过/拒绝 + 理由意见一体表单)
 */

import React, { useState, useMemo } from 'react';
import {
  AlertTriangle,
  X,
  Check,
  Ban,
  UserCheck,
  FileSignature,
  Lock,
  Clock,
  Eye,
  Activity,
  Layers,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  XCircle,
  Forward,
  UserPlus
} from 'lucide-react';
import {
  ConfinedSpacePermit,
  ApprovalStepItem,
  ROLE_APPROVAL_CONFIGS,
  canApprovePermitStep
} from '@/src/data/confinedSpacePermitData';
import {
  transitionRefusePermit,
  transitionTransferApprovalStep,
  transitionCountersignApprovalStep
} from '@/src/data/permitStateMachine';
import { getStoredWorkfaces } from '@/src/data/workfaceData';

export type StepApprovalDecisionMode = 'approve' | 'reject' | 'refuse' | 'transfer' | 'countersign';

const APPROVER_CANDIDATES = [
  '陈志强 (安全总监)',
  '李伟 (当班安全员)',
  '林海波 (区域安全主管)',
  '张建国 (安环部部长)',
  '王建国 (生产管理部项目经理)',
  '赵工 (分厂主管)',
  '张大勇 (机装厂长)',
  '马建国 (涂装防腐工程长)'
];

const COUNTERSIGN_OPTIONS = [
  '安全环保部区域安全员',
  '安全环保部负责人',
  '生产管理部项目经理',
  '工艺技术室专工',
  '消防应急专员',
  '陈志强 (安全总监)',
  '林海波 (区域安全主管)'
];

interface StepApprovalModalProps {
  isOpen: boolean;
  permit: ConfinedSpacePermit;
  stepIndex: number;
  currentUser?: { username: string; role: string; name: string };
  initialMode?: StepApprovalDecisionMode;
  onClose: () => void;
  onSubmitApproval: (
    stepIndex: number,
    decision: 'approved' | 'rejected',
    comment: string,
    checkedItems: string[],
    rejectReason?: string,
    signerName?: string
  ) => void;
  onExtendedAction?: (updatedPermit: ConfinedSpacePermit) => void;
}

export function StepApprovalModal({
  isOpen,
  permit,
  stepIndex,
  currentUser,
  initialMode = 'approve',
  onClose,
  onSubmitApproval,
  onExtendedAction
}: StepApprovalModalProps) {
  const currentStep: ApprovalStepItem | undefined = permit.approvalSteps[stepIndex];

  // 获取当前已登录认证的操作员身份（严禁代签或自选他人姓名）
  const activeUser = useMemo(() => {
    if (currentUser?.name) return currentUser;
    try {
      const saved = localStorage.getItem('shipyard_session_user');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed?.name) return parsed as { username: string; role: string; name: string };
      }
    } catch {
      // ignore
    }
    return {
      username: 'admin',
      role: '系统管理员',
      name: '张工 (系统管理员)'
    };
  }, [currentUser]);

  const roleConfig = useMemo(() => {
    if (!currentStep) return null;
    return ROLE_APPROVAL_CONFIGS[currentStep.roleName] || null;
  }, [currentStep]);

  // 审批结果: 'approve' (同意) | 'reject' (驳回) | 'refuse' (拒绝) | 'transfer' (转审) | 'countersign' (加签)
  const [decisionMode, setDecisionMode] = useState<StepApprovalDecisionMode>(initialMode);

  // 同意意见（选填）
  const [comment, setComment] = useState<string>('同意');

  // 驳回 / 拒绝理由（必填）
  const [rejectReason, setRejectReason] = useState<string>('');

  // 转审参数
  const [transferTarget, setTransferTarget] = useState<string>(APPROVER_CANDIDATES[0]);
  const [transferReason, setTransferReason] = useState<string>('');

  // 加签参数
  const [countersignTarget, setCountersignTarget] = useState<string>(COUNTERSIGN_OPTIONS[0]);
  const [countersignPosition, setCountersignPosition] = useState<'before' | 'after'>('before');
  const [countersignNote, setCountersignNote] = useState<string>('');

  const [formError, setFormError] = useState<string | null>(null);
  const [showGasDetailModal, setShowGasDetailModal] = useState<boolean>(false);
  const [isSpacesExpanded, setIsSpacesExpanded] = useState<boolean>(false);

  const stepGate = useMemo(() => {
    return canApprovePermitStep(permit, stepIndex);
  }, [permit, stepIndex]);

  const permitSpaces = useMemo(() => {
    const workfaces = getStoredWorkfaces();
    const rawNames = (permit.confinedSpaceName || '')
      .split(/[、,，]/)
      .map(s => s.trim())
      .filter(Boolean);
    const rawCodes = (permit.confinedSpaceCode || '')
      .split(/\s*\/\s*/)
      .map(s => s.trim())
      .filter(Boolean);
    const ids =
      permit.confinedSpaceIds && permit.confinedSpaceIds.length > 0
        ? permit.confinedSpaceIds
        : permit.confinedSpaceId
          ? [permit.confinedSpaceId]
          : [];

    if (rawNames.length > 0) {
      return rawNames.map((name, idx) => {
        const wf = workfaces.find(
          w => (ids[idx] && w.id === ids[idx]) || w.name === name || (rawCodes[idx] && w.code === rawCodes[idx])
        );
        return {
          name,
          code: wf?.code || (rawCodes[idx] && rawCodes[idx] !== '-' ? rawCodes[idx] : ''),
          level: wf?.modelLevelName || (rawNames.length === 1 ? permit.modelLevelName : '')
        };
      });
    }
    return [{ name: permit.confinedSpaceName || '-', code: permit.confinedSpaceCode || '', level: permit.modelLevelName || '' }];
  }, [permit]);

  const sortedGasChecks = useMemo(() => {
    return [...(permit.gasChecks || [])].sort((a, b) => (b.testTime || '').localeCompare(a.testTime || ''));
  }, [permit.gasChecks]);

  const maxLelLimit = useMemo(() => {
    if (permit.specialOperations.coating) return 10.0;
    if (
      permit.specialOperations.gasCutting ||
      permit.specialOperations.manualArcWelding ||
      permit.specialOperations.argonArcWelding ||
      permit.specialOperations.co2Welding
    ) {
      return 1.0;
    }
    return 5.0;
  }, [permit.specialOperations]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (decisionMode === 'approve') {
      if (!stepGate.allowed) {
        setFormError(stepGate.reason || '遵循“先检测后审批”顺序：未检测或检测未达标时不可审批通过。');
        return;
      }
      const defaultChecked = roleConfig ? [...roleConfig.checklist] : [];
      const finalComment = comment.trim() || '同意';
      onSubmitApproval(
        stepIndex,
        'approved',
        finalComment,
        defaultChecked,
        undefined,
        activeUser.name
      );
      onClose();
      return;
    }

    if (decisionMode === 'reject') {
      if (!rejectReason.trim()) {
        setFormError('请填写驳回原因及整改要求！');
        return;
      }
      onSubmitApproval(
        stepIndex,
        'rejected',
        rejectReason.trim(),
        [],
        rejectReason.trim(),
        activeUser.name
      );
      onClose();
      return;
    }

    if (decisionMode === 'refuse') {
      if (!rejectReason.trim()) {
        setFormError('请填写拒绝理由（流程将彻底终结，不可编辑重提）！');
        return;
      }
      const updated = transitionRefusePermit(permit, stepIndex, activeUser.name, rejectReason.trim());
      if (onExtendedAction) {
        onExtendedAction(updated);
      } else {
        onSubmitApproval(stepIndex, 'rejected', rejectReason.trim(), [], rejectReason.trim(), activeUser.name);
      }
      onClose();
      return;
    }

    if (decisionMode === 'transfer') {
      if (!transferTarget.trim()) {
        setFormError('请选择或填写转审接收人！');
        return;
      }
      if (!transferReason.trim()) {
        setFormError('请填写转审原因说明！');
        return;
      }
      const updated = transitionTransferApprovalStep(
        permit,
        stepIndex,
        activeUser.name,
        transferTarget.trim(),
        transferReason.trim()
      );
      onExtendedAction?.(updated);
      onClose();
      return;
    }

    if (decisionMode === 'countersign') {
      if (!countersignTarget.trim()) {
        setFormError('请选择或填写加签岗位/人员！');
        return;
      }
      if (!countersignNote.trim()) {
        setFormError('请填写加签核查说明！');
        return;
      }
      const updated = transitionCountersignApprovalStep(
        permit,
        stepIndex,
        activeUser.name,
        countersignTarget.trim(),
        countersignPosition,
        countersignNote.trim()
      );
      onExtendedAction?.(updated);
      onClose();
    }
  };

  if (!isOpen || !currentStep) return null;

  const plannedWorkerCount = Math.max(permit.workerCount || 0, permit.workers?.length || 0);
  const approvalStepsOnly = permit.approvalSteps.filter(s => s.stepType !== 'cc');
  const ccStep = permit.approvalSteps.find(s => s.stepType === 'cc');
  const previousSteps = permit.approvalSteps.slice(0, stepIndex).filter(s => s.stepType !== 'cc');
  const visibleSpaces = isSpacesExpanded ? permitSpaces : permitSpaces.slice(0, 6);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4 overflow-y-auto animate-in fade-in duration-200">
      <div
        className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-2xl overflow-hidden my-6 max-h-[92vh] flex flex-col"
        onClick={e => e.stopPropagation()}
      >
        {/* 顶部标题栏 */}
        <div className="px-5 py-3.5 bg-gradient-to-r from-slate-900 via-blue-950 to-indigo-950 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center shadow-xs">
              <FileSignature className="w-4 h-4 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm font-bold tracking-tight">作业票审批</h3>
                <span className="text-[10px] bg-blue-500/30 text-blue-200 border border-blue-400/40 px-2 py-0.2 rounded-full">
                  第 {previousSteps.length + 1} / {approvalStepsOnly.length} 级 · {currentStep.roleName}
                </span>
                {ccStep && (
                  <span className="text-[10px] bg-cyan-500/25 text-cyan-200 border border-cyan-400/40 px-2 py-0.2 rounded-full">
                    通过后自动抄送：{ccStep.roleName}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-300 mt-0.5">
                审批单号: <span className="font-mono text-cyan-300">{permit.permitNo}</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 一体化表单：基本信息 + 通过/拒绝 + 拒绝理由/审批意见 */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
          {/* 一、作业票基本信息 */}
          <div className="bg-slate-50 rounded-xl border border-slate-200 p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-200/80 pb-2">
              <span className="font-bold text-slate-900 text-xs">作业票基本信息</span>
              <span
                className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                  permit.level === 'level_1'
                    ? 'bg-red-100 text-red-700 border-red-300'
                    : 'bg-blue-100 text-blue-700 border-blue-300'
                }`}
              >
                {permit.level === 'level_1' ? '一级有限空间' : '二级有限空间'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-2 text-xs">
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 shrink-0">审批单号：</span>
                <span className="font-mono font-bold text-slate-900 text-right">{permit.permitNo}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 shrink-0">造船项目：</span>
                <span className="font-semibold text-slate-800 text-right truncate">{permit.projectName}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 shrink-0">作业位置：</span>
                <span className="text-slate-800 text-right truncate">{permit.dockingArea} · {permit.modelLevelName}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 shrink-0">申请部门：</span>
                <span className="text-slate-800 text-right truncate">{permit.department}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 shrink-0">申请人：</span>
                <span className="font-semibold text-slate-900 text-right">
                  {permit.applicant}
                  {permit.applicantPhone ? ` (${permit.applicantPhone})` : ''}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 shrink-0">专职监护：</span>
                <span className="text-slate-800 text-right truncate">{permit.guardian}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 shrink-0">作业人数：</span>
                <span className="font-semibold text-slate-900 text-right">
                  {plannedWorkerCount} 人
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 shrink-0">作业时间：</span>
                <span className="font-mono font-semibold text-blue-700 text-right">
                  {permit.workStartTime.substring(5, 16)} ~ {permit.workEndTime.substring(5, 16)}
                </span>
              </div>
              <div className="sm:col-span-2 pt-1.5 border-t border-slate-200/70 flex items-center justify-between gap-2">
                <span className="text-slate-500 shrink-0">气体检测：</span>
                <button
                  type="button"
                  onClick={() => setShowGasDetailModal(true)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 font-bold text-xs transition-colors cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>查看明细</span>
                </button>
              </div>
              <div className="sm:col-span-2 pt-1.5 border-t border-slate-200/70 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="text-slate-500 shrink-0">作业区域：</span>
                    {permitSpaces.length > 1 && (
                      <span className="px-1.5 py-0.2 rounded bg-blue-100 text-blue-700 font-mono text-[10px] font-bold">
                        共 {permitSpaces.length} 个
                      </span>
                    )}
                  </div>
                  {permitSpaces.length > 6 && (
                    <button
                      type="button"
                      onClick={() => setIsSpacesExpanded(prev => !prev)}
                      className="text-[11px] font-semibold text-blue-600 hover:text-blue-800 inline-flex items-center gap-0.5 cursor-pointer"
                    >
                      <span>{isSpacesExpanded ? '收起' : `展开全部 (${permitSpaces.length})`}</span>
                      {isSpacesExpanded ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                  )}
                </div>
                {permitSpaces.length === 1 ? (
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-900 font-bold">
                    <Layers className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                    <span>{permitSpaces[0].name}</span>
                  </div>
                ) : (
                  <div
                    className={`grid grid-cols-1 sm:grid-cols-2 gap-1.5 ${
                      isSpacesExpanded && permitSpaces.length > 8 ? 'max-h-40 overflow-y-auto pr-1' : ''
                    }`}
                  >
                    {visibleSpaces.map((space, idx) => (
                      <div
                        key={`${space.name}-${idx}`}
                        className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 min-w-0"
                        title={space.name}
                      >
                        <span className="font-mono text-[10px] text-blue-600 font-bold shrink-0">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <span className="font-semibold text-slate-800 truncate flex-1">
                          {space.name}
                        </span>
                        {space.code && (
                          <span className="font-mono text-[10px] text-slate-400 shrink-0">
                            {space.code}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div className="sm:col-span-2 pt-1.5 border-t border-slate-200/70 flex gap-2">
                <span className="text-slate-500 shrink-0">作业人员：</span>
                <span className="text-slate-800">{permit.workers.join('、') || '暂无'}</span>
              </div>
              <div className="sm:col-span-2 flex gap-2">
                <span className="text-slate-500 shrink-0">作业内容：</span>
                <span className="text-slate-800 font-medium leading-relaxed">{permit.workContent}</span>
              </div>
            </div>
          </div>

          {previousSteps.length > 0 && (
            <div className="bg-slate-50 rounded-xl border border-slate-200 p-4 space-y-2.5">
              <div className="flex items-center justify-between border-b border-slate-200/80 pb-2">
                <span className="font-bold text-slate-900 text-xs">节点审批信息</span>
                <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                  前面已完成 {previousSteps.length} 级审批
                </span>
              </div>

              <div className="space-y-2">
                {previousSteps.map((prevStep, idx) => (
                  <div
                    key={idx}
                    className={`p-2.5 rounded-lg border text-xs space-y-1 ${
                      prevStep.status === 'rejected'
                        ? 'bg-red-50/70 border-red-200'
                        : 'bg-white border-slate-200'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900">
                          {idx + 1}. {prevStep.roleName}
                        </span>
                        {prevStep.status === 'rejected' ? (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded bg-red-100 text-red-700 border border-red-200 text-[10px] font-bold">
                            <Ban className="w-2.5 h-2.5" />
                            <span>拒绝</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded bg-emerald-100 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                            <Check className="w-2.5 h-2.5" />
                            <span>通过</span>
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-3 text-[11px] text-slate-600">
                        <span>
                          审批人：<strong className="text-slate-900">{prevStep.approverName || '岗位授权人'}</strong>
                        </span>
                        {prevStep.time && (
                          <span className="font-mono text-slate-400 flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {prevStep.time}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="text-[11px] text-slate-600 leading-relaxed">
                      {prevStep.status === 'rejected' ? (
                        <span className="text-red-700">
                          拒绝理由：{prevStep.rejectReason || prevStep.comment || '未填写'}
                        </span>
                      ) : (
                        <span>审批意见：{prevStep.comment || '同意'}</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {!stepGate.allowed && (
            <div className="bg-red-50 border border-red-300 rounded-xl p-3 text-red-900 flex items-start gap-2 shadow-2xs">
              <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <div className="text-[11px] text-red-700 leading-relaxed font-semibold">
                {stepGate.reason}
              </div>
            </div>
          )}

          {/* 二、审批操作区（突出重点：需填写审批结果与意见） */}
          <div className="bg-white rounded-xl border-2 border-blue-400/90 ring-2 ring-blue-100/80 overflow-hidden shadow-md">
            <div className="px-4 py-2.5 bg-blue-50/90 border-b border-blue-200/80 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FileSignature className="w-4 h-4 text-blue-600 shrink-0" />
                <span className="font-bold text-slate-900 text-xs">
                  审批处理（{currentStep.roleName}）
                </span>
                <span className="px-2 py-0.5 rounded bg-blue-600 text-white text-[10px] font-bold">
                  需填写
                </span>
              </div>
              <span className="text-[11px] text-slate-600 flex items-center gap-1">
                <Lock className="w-3 h-3 text-slate-400" />
                <span>审批人：</span>
                <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
                <strong className="text-emerald-700">{activeUser.name}</strong>
              </span>
            </div>

            <div className="p-4 space-y-3.5">
              {/* 审批操作选择：同意、驳回、拒绝、转审、加签 */}
              <div className="space-y-1.5">
                <label className="block text-[11px] font-bold text-slate-800">
                  可执行审批操作（审批中 · 管理/安全方权限） <span className="text-red-500">*</span>
                </label>
                <div className="grid grid-cols-5 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setDecisionMode('approve');
                      setFormError(null);
                    }}
                    className={`py-2 px-2 rounded-lg border font-bold flex flex-col sm:flex-row items-center justify-center gap-1 transition-all cursor-pointer text-[11px] ${
                      decisionMode === 'approve'
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-500 shadow-2xs ring-1 ring-emerald-400'
                        : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>同意</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setDecisionMode('reject');
                      setFormError(null);
                    }}
                    className={`py-2 px-2 rounded-lg border font-bold flex flex-col sm:flex-row items-center justify-center gap-1 transition-all cursor-pointer text-[11px] ${
                      decisionMode === 'reject'
                        ? 'bg-amber-50 text-amber-800 border-amber-500 shadow-2xs ring-1 ring-amber-400'
                        : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                    }`}
                    title="驳回给发起人修改后重新提交，保留历史驳回记录"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    <span>驳回</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setDecisionMode('refuse');
                      setFormError(null);
                    }}
                    className={`py-2 px-2 rounded-lg border font-bold flex flex-col sm:flex-row items-center justify-center gap-1 transition-all cursor-pointer text-[11px] ${
                      decisionMode === 'refuse'
                        ? 'bg-red-50 text-red-800 border-red-500 shadow-2xs ring-1 ring-red-400'
                        : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                    }`}
                    title="直接拒绝并彻底终结流程，不可编辑重提"
                  >
                    <XCircle className="w-3.5 h-3.5 text-red-600 shrink-0" />
                    <span>拒绝</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setDecisionMode('transfer');
                      setFormError(null);
                    }}
                    className={`py-2 px-2 rounded-lg border font-bold flex flex-col sm:flex-row items-center justify-center gap-1 transition-all cursor-pointer text-[11px] ${
                      decisionMode === 'transfer'
                        ? 'bg-blue-50 text-blue-800 border-blue-500 shadow-2xs ring-1 ring-blue-400'
                        : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                    }`}
                    title="将当前审批节点转交给其他授权人员处理"
                  >
                    <Forward className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                    <span>转审</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setDecisionMode('countersign');
                      setFormError(null);
                    }}
                    className={`py-2 px-2 rounded-lg border font-bold flex flex-col sm:flex-row items-center justify-center gap-1 transition-all cursor-pointer text-[11px] ${
                      decisionMode === 'countersign'
                        ? 'bg-indigo-50 text-indigo-800 border-indigo-500 shadow-2xs ring-1 ring-indigo-400'
                        : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                    }`}
                    title="在当前节点前或后追加一名会签/安全核查人"
                  >
                    <UserPlus className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                    <span>加签</span>
                  </button>
                </div>
              </div>

              {/* 模式 1：同意 */}
              {decisionMode === 'approve' && (
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-bold text-slate-800">
                    审批意见 <span className="text-slate-400 font-normal">(选填)</span>
                  </label>
                  <textarea
                    rows={2}
                    value={comment}
                    onChange={e => setComment(e.target.value)}
                    placeholder="请填写审批意见（默认：同意）..."
                    className="w-full text-xs p-2.5 bg-white border border-slate-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 text-slate-800"
                  />
                </div>
              )}

              {/* 模式 2：驳回（退回修改重提） */}
              {decisionMode === 'reject' && (
                <div className="space-y-2">
                  <div className="text-[11px] bg-amber-50 border border-amber-200 text-amber-800 px-3 py-2 rounded-lg">
                    <strong>驳回说明：</strong>单据将变更为「已驳回」，发起人可修改后重新提交，系统将完整保留本次历史驳回记录。
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-[11px] font-bold text-amber-800">
                      驳回原因与整改要求 <span className="text-red-600">*</span>
                    </label>
                    <textarea
                      rows={3}
                      required
                      value={rejectReason}
                      onChange={e => {
                        setRejectReason(e.target.value);
                        if (formError) setFormError(null);
                      }}
                      placeholder="请填写驳回整改要求，以便发起人修改后重提..."
                      className="w-full text-xs p-2.5 bg-amber-50/40 border border-amber-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500 text-slate-800"
                    />
                  </div>
                </div>
              )}

              {/* 模式 3：拒绝（彻底终结流程） */}
              {decisionMode === 'refuse' && (
                <div className="space-y-2">
                  <div className="text-[11px] bg-red-50 border border-red-200 text-red-800 px-3 py-2 rounded-lg flex items-start gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                    <span>
                      <strong>高危终态提醒：</strong>执行「拒绝」后单据状态变为「已拒绝」，流程彻底终结，不可编辑也不可重提，仅可复制内容新建单据。
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-[11px] font-bold text-red-800">
                      拒绝理由（终结原因） <span className="text-red-600">*</span>
                    </label>
                    <textarea
                      rows={3}
                      required
                      value={rejectReason}
                      onChange={e => {
                        setRejectReason(e.target.value);
                        if (formError) setFormError(null);
                      }}
                      placeholder="请明确说明不予批准并终止该作业票流程的安全或生产原因..."
                      className="w-full text-xs p-2.5 bg-red-50/40 border border-red-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-red-500/30 focus:border-red-500 text-slate-800"
                    />
                  </div>
                </div>
              )}

              {/* 模式 4：转审 */}
              {decisionMode === 'transfer' && (
                <div className="space-y-2.5 bg-blue-50/40 p-3 rounded-lg border border-blue-200">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-800 mb-1">
                      转审接收人 <span className="text-red-500">*</span>
                    </label>
                    <select
                      value={transferTarget}
                      onChange={e => setTransferTarget(e.target.value)}
                      className="w-full text-xs px-2.5 py-2 bg-white border border-slate-300 rounded-lg font-medium text-slate-800"
                    >
                      {APPROVER_CANDIDATES.map(name => (
                        <option key={name} value={name}>{name}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-800 mb-1">
                      转审说明 <span className="text-red-500">*</span>
                    </label>
                    <textarea
                      rows={2}
                      value={transferReason}
                      onChange={e => {
                        setTransferReason(e.target.value);
                        if (formError) setFormError(null);
                      }}
                      placeholder="请填写转交审批原因（如：不在当班区域/需专业主管复核）..."
                      className="w-full text-xs p-2.5 bg-white border border-slate-300 rounded-lg text-slate-800"
                    />
                  </div>
                </div>
              )}

              {/* 模式 5：加签 */}
              {decisionMode === 'countersign' && (
                <div className="space-y-2.5 bg-indigo-50/40 p-3 rounded-lg border border-indigo-200">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-800 mb-1">
                        加签审批角色 / 人员 <span className="text-red-500">*</span>
                      </label>
                      <select
                        value={countersignTarget}
                        onChange={e => setCountersignTarget(e.target.value)}
                        className="w-full text-xs px-2.5 py-2 bg-white border border-slate-300 rounded-lg font-medium text-slate-800"
                      >
                        {COUNTERSIGN_OPTIONS.map(opt => (
                          <option key={opt} value={opt}>{opt}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-800 mb-1">
                        加签顺序位置
                      </label>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => setCountersignPosition('before')}
                          className={`py-1.5 px-2 rounded-lg border text-[11px] font-bold cursor-pointer ${
                            countersignPosition === 'before'
                              ? 'bg-indigo-600 text-white border-indigo-600'
                              : 'bg-white text-slate-600 border-slate-300'
                          }`}
                        >
                          前加签（先审）
                        </button>
                        <button
                          type="button"
                          onClick={() => setCountersignPosition('after')}
                          className={`py-1.5 px-2 rounded-lg border text-[11px] font-bold cursor-pointer ${
                            countersignPosition === 'after'
                              ? 'bg-indigo-600 text-white border-indigo-600'
                              : 'bg-white text-slate-600 border-slate-300'
                          }`}
                        >
                          后加签（后续会签）
                        </button>
                      </div>
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-800 mb-1">
                      加签核查事项说明 <span className="text-red-500">*</span>
                    </label>
                    <textarea
                      rows={2}
                      value={countersignNote}
                      onChange={e => {
                        setCountersignNote(e.target.value);
                        if (formError) setFormError(null);
                      }}
                      placeholder="请填写加签会签原因与核查重点..."
                      className="w-full text-xs p-2.5 bg-white border border-slate-300 rounded-lg text-slate-800"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          {formError && (
            <div className="text-xs font-bold text-red-600 bg-red-50 border border-red-200 px-3 py-2 rounded-lg flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 shrink-0 text-red-600" />
              <span>{formError}</span>
            </div>
          )}

          {/* 底部按钮栏 */}
          <div className="pt-2 border-t border-slate-200 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer"
            >
              取消
            </button>

            {decisionMode === 'approve' && (
              <button
                type="submit"
                disabled={!stepGate.allowed}
                className="px-5 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 disabled:cursor-not-allowed rounded-lg shadow-xs transition-all cursor-pointer flex items-center gap-1.5"
              >
                <Check className="w-4 h-4" />
                <span>{stepGate.allowed ? '确认同意' : stepGate.shortLabel}</span>
              </button>
            )}

            {decisionMode === 'reject' && (
              <button
                type="submit"
                disabled={!rejectReason.trim()}
                className="px-5 py-2 text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 disabled:bg-slate-300 disabled:cursor-not-allowed rounded-lg shadow-xs transition-all cursor-pointer flex items-center gap-1.5"
              >
                <RotateCcw className="w-4 h-4" />
                <span>确认驳回修改</span>
              </button>
            )}

            {decisionMode === 'refuse' && (
              <button
                type="submit"
                disabled={!rejectReason.trim()}
                className="px-5 py-2 text-xs font-bold text-white bg-red-600 hover:bg-red-700 disabled:bg-slate-300 disabled:cursor-not-allowed rounded-lg shadow-xs transition-all cursor-pointer flex items-center gap-1.5"
              >
                <XCircle className="w-4 h-4" />
                <span>确认拒绝（终结流程）</span>
              </button>
            )}

            {decisionMode === 'transfer' && (
              <button
                type="submit"
                disabled={!transferTarget.trim() || !transferReason.trim()}
                className="px-5 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 disabled:cursor-not-allowed rounded-lg shadow-xs transition-all cursor-pointer flex items-center gap-1.5"
              >
                <Forward className="w-4 h-4" />
                <span>确认转审</span>
              </button>
            )}

            {decisionMode === 'countersign' && (
              <button
                type="submit"
                disabled={!countersignTarget.trim() || !countersignNote.trim()}
                className="px-5 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 disabled:cursor-not-allowed rounded-lg shadow-xs transition-all cursor-pointer flex items-center gap-1.5"
              >
                <UserPlus className="w-4 h-4" />
                <span>确认加签</span>
              </button>
            )}
          </div>
        </form>
      </div>

      {/* 气体检测明细列表子弹窗（只读查看） */}
      {showGasDetailModal && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto"
          onClick={() => setShowGasDetailModal(false)}
        >
          <div
            className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-5xl overflow-hidden my-6 max-h-[86vh] flex flex-col"
            onClick={e => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 bg-gradient-to-r from-slate-900 via-blue-950 to-indigo-950 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center shadow-xs">
                  <Activity className="w-4 h-4 text-white" />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <h4 className="text-sm font-bold tracking-tight">气体检测明细列表</h4>
                  <span className="font-mono text-cyan-300 text-xs px-2 py-0.5 rounded bg-slate-800 border border-slate-700">
                    {permit.permitNo}
                  </span>
                  <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-800/80 border border-slate-700 text-slate-300">
                    共 {sortedGasChecks.length} 条记录
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGasDetailModal(false)}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 text-xs bg-slate-50/40">
              <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-2xs">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-100/80 text-slate-600 border-b border-slate-200 text-[11px]">
                        <th className="py-2.5 px-2.5 w-10 text-center font-semibold">#</th>
                        <th className="py-2.5 px-2.5 font-semibold whitespace-nowrap">检测时间</th>
                        <th className="py-2.5 px-2.5 min-w-[140px] font-semibold">舱室名称</th>
                        <th className="py-2.5 px-2 text-center bg-cyan-50/80 border-x border-cyan-100 whitespace-nowrap">
                          <div className="font-extrabold text-cyan-900">氧气 O₂</div>
                        </th>
                        <th className="py-2.5 px-2 text-center bg-blue-50/80 border-r border-blue-100 whitespace-nowrap">
                          <div className="font-extrabold text-blue-900">可燃气 LEL</div>
                        </th>
                        <th className="py-2.5 px-2 text-center bg-emerald-50/80 border-r border-emerald-100 whitespace-nowrap">
                          <div className="font-extrabold text-emerald-900">H₂S (ppm)</div>
                        </th>
                        <th className="py-2.5 px-2 text-center bg-amber-50/80 border-r border-amber-100 whitespace-nowrap">
                          <div className="font-extrabold text-amber-900">CO (ppm)</div>
                        </th>
                        <th className="py-2.5 px-2.5 text-center font-semibold whitespace-nowrap">是否合格</th>
                        <th className="py-2.5 px-2.5 font-medium text-slate-500 whitespace-nowrap">检测人</th>
                        <th className="py-2.5 px-2.5 font-medium text-slate-500 whitespace-nowrap">仪器编号</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-[11px]">
                      {sortedGasChecks.length === 0 ? (
                        <tr>
                          <td colSpan={10} className="py-10 text-center text-slate-400">
                            暂无气体检测记录
                          </td>
                        </tr>
                      ) : (
                        sortedGasChecks.map((rec, idx) => {
                          const o2Bad = rec.o2Percent < 19.5 || rec.o2Percent > 23.5;
                          const lelBad = rec.combustibleGasLel > maxLelLimit;
                          const h2sBad = rec.h2sPpm > 6.0;
                          const coBad = rec.coPpm > 15.0;
                          return (
                            <tr
                              key={rec.id}
                              className={`transition-colors ${
                                rec.conclusion === 'unqualified'
                                  ? 'bg-red-50/40 hover:bg-red-50/70'
                                  : 'hover:bg-slate-50/70'
                              }`}
                            >
                              <td className="py-2.5 px-2.5 text-center font-mono text-slate-400 font-semibold">
                                {idx + 1}
                              </td>
                              <td className="py-2.5 px-2.5 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                                {rec.testTime}
                              </td>
                              <td className="py-2.5 px-2.5 font-semibold text-slate-800 max-w-[200px]">
                                <div className="truncate" title={rec.cabinName}>
                                  {rec.cabinName}
                                </div>
                              </td>
                              <td className={`py-2.5 px-2 text-center font-mono tabular-nums font-bold bg-cyan-50/35 border-x border-cyan-100/80 whitespace-nowrap ${o2Bad ? 'text-red-600' : 'text-cyan-800'}`}>
                                {rec.o2Percent}%
                              </td>
                              <td className={`py-2.5 px-2 text-center font-mono tabular-nums font-bold bg-blue-50/35 border-r border-blue-100/80 whitespace-nowrap ${lelBad ? 'text-red-600' : 'text-blue-800'}`}>
                                {rec.combustibleGasLel}%
                              </td>
                              <td className={`py-2.5 px-2 text-center font-mono tabular-nums font-bold bg-emerald-50/35 border-r border-emerald-100/80 whitespace-nowrap ${h2sBad ? 'text-red-600' : 'text-emerald-800'}`}>
                                {rec.h2sPpm}
                              </td>
                              <td className={`py-2.5 px-2 text-center font-mono tabular-nums font-bold bg-amber-50/35 border-r border-amber-100/80 whitespace-nowrap ${coBad ? 'text-red-600' : 'text-amber-800'}`}>
                                {rec.coPpm}
                              </td>
                              <td className="py-2.5 px-2.5 text-center whitespace-nowrap">
                                {rec.conclusion === 'qualified' ? (
                                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                    合格
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-red-50 text-red-700 border border-red-200">
                                    不合格
                                  </span>
                                )}
                              </td>
                              <td className="py-2.5 px-2.5 whitespace-nowrap text-slate-700 font-medium">
                                {rec.testerName}
                              </td>
                              <td className="py-2.5 px-2.5 whitespace-nowrap font-mono text-slate-600">
                                {rec.instrumentNo || '-'}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-end shrink-0">
              <button
                type="button"
                onClick={() => setShowGasDetailModal(false)}
                className="px-4 py-1.5 text-xs font-bold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
              >
                关闭
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
