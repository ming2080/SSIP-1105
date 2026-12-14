/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * 福建东南造船有限公司 - 有限空间作业审批表详情与全流程核验弹窗
 * 支持：
 * 1. 专职气体检测人员出具作业前30min内多点检测报告
 * 2. 逐级审批与核验签发模态框 (合规要点勾选 + 意见填写/常用语 + 电子签名/驳回整改)
 * 3. 挂牌进舱开工与在舱人员全程专职监护跟踪
 * 4. 2小时动态复测
 * 5. 完工闭环三联归档销号
 */

import React, { useState, useMemo, useEffect } from 'react';
import { 
  X, 
  FileCheck2, 
  Flame, 
  ShieldCheck, 
  ShieldAlert, 
  Users, 
  Clock, 
  Activity, 
  Printer, 
  CheckCircle2, 
  AlertTriangle, 
  Play, 
  Check, 
  Ban, 
  Radio, 
  Layers, 
  Phone,
  FileSignature,
  RotateCcw,
  Sparkles,
  Info,
  HardHat,
  UserCheck,
  ChevronDown,
  ChevronUp,
  Send,
  XCircle,
  Forward,
  UserPlus,
  Copy,
  Undo2,
  ArrowLeftRight
} from 'lucide-react';
import { 
  ConfinedSpacePermit, 
  GasCheckRecordItem,
  ApprovalHistoryItem,
  ROLE_APPROVAL_CONFIGS,
  canApprovePermitStep,
  evaluateLatestGasChecks,
  getPermitApprovalHistory,
  formatLocalDateTime,
  validatePermitProjectAndSpace
} from '@/src/data/confinedSpacePermitData';
import {
  PermitRolePerspective,
  PERMIT_STATE_META,
  normalizePermitState,
  getPermitCountdownInfo,
  canExecutePermitAction,
  transitionWithdrawPending,
  transitionCancelPermit,
  transitionReturnAcceptance,
  transitionWithdrawAcceptance
} from '@/src/data/permitStateMachine';
import { getStoredWorkfaces, WorkfaceRecord, WorkfacePersonnel } from '@/src/data/workfaceData';
import { MOCK_PERSONNEL_LIST } from '@/src/data/mockPersonnel';
import { getStoredTags, LocationTagItem } from '@/src/data/tagData';
import { DhrPersonnelItem, INITIAL_PERSONNEL_ITEMS } from '@/src/data/dhrPersonnelData';
import {
  CabinConfigItem,
  CabinPersonnelItem,
  CabinTagScanRecord,
  getStoredCabinConfigs,
  getStoredCabinPersonnel,
  getStoredCabinScanLogs,
  isSameCabinRef
} from '@/src/data/cabinConfigData';
import { StepApprovalModal, SignerAuditMeta } from './StepApprovalModal';
import { GasTestingReportModal } from './GasTestingReportModal';
import { APP_EVENTS, SessionUserDetail, onAppEvents } from '@/src/lib/eventBus';
import {
  resolveSessionIdentity,
  resolveStepApproverPool,
  evaluateUserStepApprovalAuth,
  evaluateUserAcceptanceAuth,
  resolveCcRecipientsForStep
} from '@/src/data/userPersonnelLink';

export type ConfinedSpaceDetailTab = 'overview' | 'personnel' | 'gas' | 'approval' | 'closure';

interface ConfinedSpacePermitDetailModalProps {
  permit: ConfinedSpacePermit | null;
  isOpen: boolean;
  onClose: () => void;
  onUpdatePermit: (updated: ConfinedSpacePermit) => void;
  initialTab?: ConfinedSpaceDetailTab;
  isReadOnly?: boolean;
  autoOpenCloseModal?: boolean;
  initialCloseAction?: 'accept' | 'return';
  hideClosureTab?: boolean;
  approvalTabLabel?: string;
  showApprovalHistoryMode?: boolean;
  currentUser?: Partial<SessionUserDetail> | null;
  rolePerspective?: PermitRolePerspective;
  onCopyCreate?: (permit: ConfinedSpacePermit) => void;
  enableDetailLifecycleActions?: boolean;
}

export function ConfinedSpacePermitDetailModal({
  permit,
  isOpen,
  onClose,
  onUpdatePermit,
  initialTab = 'overview',
  isReadOnly = false,
  autoOpenCloseModal = false,
  initialCloseAction = 'accept',
  hideClosureTab = false,
  approvalTabLabel = '审批流转',
  showApprovalHistoryMode = true,
  currentUser,
  rolePerspective = 'approver',
  onCopyCreate,
  enableDetailLifecycleActions = false
}: ConfinedSpacePermitDetailModalProps) {
  const [activeTab, setActiveTab] = useState<ConfinedSpaceDetailTab>(initialTab || 'overview');
  const [isAllSpacesExpanded, setIsAllSpacesExpanded] = useState<boolean>(false);

  // 逐级审批签署弹窗状态 (选中的步骤索引)
  const [approvingStepIndex, setApprovingStepIndex] = useState<number | null>(null);

  // 专职气体检测出具多点报告弹窗状态
  const [showGasReportModal, setShowGasReportModal] = useState<boolean>(false);

  // 快捷录入过程复测弹窗 (2小时动态复测)
  const [showRoutineGasModal, setShowRoutineGasModal] = useState<boolean>(false);
  const [routineO2, setRoutineO2] = useState<number>(20.8);
  const [routineH2s, setRoutineH2s] = useState<number>(0);
  const [routineCo, setRoutineCo] = useState<number>(5);
  const [routineLel, setRoutineLel] = useState<number>(0.8);

  // 完工验收闭环表单（确认验收 / 验收退回互斥切换）
  const [showCloseModal, setShowCloseModal] = useState<boolean>(false);
  const [closeActionMode, setCloseActionMode] = useState<'accept' | 'return'>(initialCloseAction || 'accept');
  const [returnReason, setReturnReason] = useState<string>('');
  const [isCustomConfirmer, setIsCustomConfirmer] = useState<boolean>(false);
  const [closeError, setCloseError] = useState<string>('');
  const [closeChecks, setCloseChecks] = useState({
    toolsCleared: true,
    cablesPipesRemoved: true,
    fireExtinguished: true,
    personnelCleared: true,
    boardRemoved: true,
    confirmerName: ''
  });

  // 详情页状态流转弹窗（撤回 / 申请作废 / 作废 / 撤回验收）
  const [detailTransitionDialog, setDetailTransitionDialog] = useState<
    | { type: 'withdraw_pending' }
    | { type: 'withdraw_acceptance' }
    | { type: 'cancel_permit'; requireReason: boolean; title: string }
    | null
  >(null);
  const [detailTransitionInput, setDetailTransitionInput] = useState<string>('');
  const [detailTransitionError, setDetailTransitionError] = useState<string>('');
  const [detailActionError, setDetailActionError] = useState<string>('');

  // 读取当前登录用户身份（优先 props，其次本地会话）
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
    return null;
  }, [currentUser]);

  const currentIdentity = useMemo(
    () => resolveSessionIdentity(currentUser || activeUser),
    [currentUser, activeUser, isOpen]
  );

  const detailOperatorName = useMemo(() => {
    if (currentIdentity.isLinked) {
      return currentIdentity.signerLabel;
    }
    if (activeUser?.name) {
      return activeUser.role ? `${activeUser.name} (${activeUser.role})` : activeUser.name;
    }
    return rolePerspective === 'initiator' ? '作业方发起人' : '安全管理审核员';
  }, [currentIdentity, activeUser, rolePerspective]);

  const defaultConfirmerName = useMemo(() => {
    if (currentIdentity.isLinked) {
      return currentIdentity.signerLabel;
    }
    if (activeUser?.name) {
      return activeUser.role ? `${activeUser.name} (${activeUser.role})` : activeUser.name;
    }
    if (permit?.guardian) {
      return `${permit.guardian} (现场专职监护人)`;
    }
    return '';
  }, [currentIdentity, activeUser, permit?.guardian]);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab || 'overview');
      setIsAllSpacesExpanded(false);
      setIsCustomConfirmer(false);
      setCloseActionMode(initialCloseAction || 'accept');
      setReturnReason('');
      setCloseError('');
      setDetailTransitionDialog(null);
      setDetailTransitionInput('');
      setDetailTransitionError('');
      setDetailActionError('');
      setCloseChecks(prev => ({
        ...prev,
        confirmerName: defaultConfirmerName
      }));
      const canonical = permit ? normalizePermitState(permit.status) : null;
      if (
        autoOpenCloseModal &&
        (canonical === 'pending_acceptance' || canonical === 'working') &&
        !isReadOnly
      ) {
        setShowCloseModal(true);
      } else {
        setShowCloseModal(false);
      }
    } else {
      setShowCloseModal(false);
      setCloseError('');
      setReturnReason('');
      setDetailTransitionDialog(null);
      setDetailTransitionError('');
      setDetailActionError('');
    }
  }, [isOpen, initialTab, permit?.id, defaultConfirmerName, autoOpenCloseModal, initialCloseAction, permit?.status, isReadOnly]);

  // 监听定位标签、人员库、作业面及有限空间扫码流水变更，保证详情页在舱状态实时联动
  const [dataSyncTick, setDataSyncTick] = useState<number>(0);
  useEffect(() => {
    const bump = () => setDataSyncTick(t => t + 1);
    return onAppEvents(
      [
        APP_EVENTS.TAGS_UPDATED,
        APP_EVENTS.PERSONNEL_UPDATED,
        APP_EVENTS.SYSTEM_USERS_UPDATED,
        APP_EVENTS.WORKFACES_UPDATED,
        APP_EVENTS.CABIN_SCAN_UPDATED,
        APP_EVENTS.CABIN_PERSONNEL_UPDATED,
      ],
      bump
    );
  }, []);

  // 获取关联的所有数字底层作业面（支持多选 confinedSpaceIds 与主作业面）
  const linkedWorkfaces = useMemo<WorkfaceRecord[]>(() => {
    if (!permit) return [];
    const workfaces = getStoredWorkfaces();
    const targetIds = new Set(
      permit.confinedSpaceIds && permit.confinedSpaceIds.length > 0
        ? permit.confinedSpaceIds
        : [permit.confinedSpaceId]
    );
    const matched = workfaces.filter(
      wf =>
        targetIds.has(wf.id) ||
        wf.code === permit.confinedSpaceCode ||
        wf.name === permit.confinedSpaceName
    );
    return matched;
  }, [permit, dataSyncTick]);

  const linkedWorkface = linkedWorkfaces[0];

  const storedTags = useMemo<LocationTagItem[]>(() => {
    void dataSyncTick;
    return getStoredTags();
  }, [dataSyncTick, isOpen]);

  const dhrPersonnelList = useMemo<DhrPersonnelItem[]>(() => {
    void dataSyncTick;
    try {
      const saved = localStorage.getItem('shipyard_personnel_list');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return INITIAL_PERSONNEL_ITEMS;
  }, [dataSyncTick, isOpen]);

  const cabinScanLogs = useMemo<CabinTagScanRecord[]>(() => {
    void dataSyncTick;
    return getStoredCabinScanLogs();
  }, [dataSyncTick, isOpen]);

  const cabinPersonnelList = useMemo<CabinPersonnelItem[]>(() => {
    void dataSyncTick;
    return getStoredCabinPersonnel(permit?.projectId);
  }, [dataSyncTick, isOpen, permit?.projectId]);

  const cabinConfigs = useMemo<CabinConfigItem[]>(() => {
    void dataSyncTick;
    return permit?.projectId ? getStoredCabinConfigs(permit.projectId) : [];
  }, [dataSyncTick, isOpen, permit?.projectId]);

  interface PermitCabinItem {
    id: string;
    name: string;
    code: string;
    modelLevelName?: string;
    capacityLimit: number;
    livePersonnel: WorkfacePersonnel[];
  }

  // 解析作业票关联的多舱室清单（优先匹配底层作业面，同时兼容顿号分隔的多舱室名称）
  const permitCabins = useMemo<PermitCabinItem[]>(() => {
    if (!permit) return [];
    const workfaces = getStoredWorkfaces();
    const targetIds =
      permit.confinedSpaceIds && permit.confinedSpaceIds.length > 0
        ? permit.confinedSpaceIds
        : permit.confinedSpaceId
          ? [permit.confinedSpaceId]
          : [];
    const rawNames = (permit.confinedSpaceName || '')
      .split(/[、,，]/)
      .map(s => s.trim())
      .filter(Boolean);
    const rawCodes = (permit.confinedSpaceCode || '')
      .split(/\s*\/\s*/)
      .map(s => s.trim())
      .filter(Boolean);

    const items: PermitCabinItem[] = [];
    const seenKeys = new Set<string>();

    targetIds.forEach((wfId, idx) => {
      const codeAtIdx = rawCodes[idx];
      const nameAtIdx = rawNames[idx];
      const wf =
        (codeAtIdx ? workfaces.find(w => w.code === codeAtIdx) : undefined) ||
        (nameAtIdx ? workfaces.find(w => w.name === nameAtIdx) : undefined) ||
        workfaces.find(w => w.id === wfId && (!codeAtIdx || w.code === codeAtIdx));
      const resolvedId = wf?.id || (codeAtIdx && codeAtIdx !== '-' ? codeAtIdx : wfId) || `cabin-${idx}`;
      const key = resolvedId || nameAtIdx || `cabin-${idx}`;
      if (seenKeys.has(key)) return;
      seenKeys.add(key);
      items.push({
        id: resolvedId,
        name: wf?.name || nameAtIdx || permit.confinedSpaceName,
        code: wf?.code || codeAtIdx || permit.confinedSpaceCode,
        modelLevelName: wf?.modelLevelName || permit.modelLevelName,
        capacityLimit: wf?.capacityLimit || permit.capacityLimit,
        livePersonnel: wf?.currentPersonnel || []
      });
    });

    rawNames.forEach((name, idx) => {
      const alreadyExists = items.some(
        c => c.name === name || (rawCodes[idx] && c.code === rawCodes[idx])
      );
      if (!alreadyExists) {
        const wf = workfaces.find(
          w => w.name === name || (rawCodes[idx] && w.code === rawCodes[idx])
        );
        items.push({
          id: wf?.id || `cabin-extra-${idx}`,
          name: wf?.name || name,
          code: wf?.code || rawCodes[idx] || '-',
          modelLevelName: wf?.modelLevelName || permit.modelLevelName,
          capacityLimit: wf?.capacityLimit || permit.capacityLimit,
          livePersonnel: wf?.currentPersonnel || []
        });
      }
    });

    if (items.length === 0) {
      items.push({
        id: permit.confinedSpaceId || 'cabin-default',
        name: permit.confinedSpaceName || '默认作业舱室',
        code: permit.confinedSpaceCode || '-',
        modelLevelName: permit.modelLevelName,
        capacityLimit: permit.capacityLimit,
        livePersonnel: []
      });
    }

    return items;
  }, [permit, dataSyncTick]);

  // 根据有限空间进出舱标签扫码记录与在舱台账，逐人核验状态：
  // 1. 扫入进舱（且尚未扫出） -> 已进舱 (或完工后仍未扫出 -> 未出舱)
  // 2. 曾扫入且出去时再被扫到 -> 已出舱
  // 3. 一直未被扫到进舱 -> 未进舱（绝不因厂区通用标签在线而误判为已进舱）
  interface WorkerTagPresenceItem {
    slotIndex: number;
    name: string | null;
    role?: string;
    department: string;
    avatarBg: string;
    avatarText: string;
    tagId: string | null;
    isOnDuty: boolean;
    isTagOnline?: boolean;
    scanState?: 'entered' | 'exited' | 'never_entered';
    badgeText: string;
    badgeClass: string;
    dotClass: string;
    subStatusText: string;
    battery?: number;
    locatedCabinId: string | null;
    locatedCabinName: string | null;
    stayDuration?: string;
  }

  const evaluateWorkerPresence = (
    targetCabin?: PermitCabinItem
  ): WorkerTagPresenceItem[] => {
    if (!permit) return [];
    const appliedNames = Array.isArray(permit.workers) ? permit.workers : [];
    const totalSlots = Math.max(permit.workerCount || 0, appliedNames.length);
    const results: WorkerTagPresenceItem[] = [];

    for (let idx = 0; idx < totalSlots; idx++) {
      const name = idx < appliedNames.length ? appliedNames[idx] : null;
      if (!name) {
        results.push({
          slotIndex: idx,
          name: null,
          department: permit.department,
          avatarBg: 'bg-slate-700',
          avatarText: '?',
          tagId: null,
          isOnDuty: false,
          isTagOnline: false,
          scanState: 'never_entered',
          badgeText: permit.status === 'rejected' ? '禁止进舱' : '未进舱',
          badgeClass:
            permit.status === 'rejected'
              ? 'bg-red-500/20 text-red-300 border border-red-500/40 font-bold'
              : 'bg-slate-700/70 text-slate-300 border border-slate-600 font-bold',
          dotClass: 'bg-slate-400',
          subStatusText: '申请人数占位 · 尚未指派具体人员及标签',
          locatedCabinId: targetCabin?.id || (permitCabins.length === 1 ? permitCabins[0].id : null),
          locatedCabinName: targetCabin?.name || (permitCabins.length === 1 ? permitCabins[0].name : null)
        });
        continue;
      }

      const mockPerson = MOCK_PERSONNEL_LIST.find(item => item.name === name);
      const dhrPerson = dhrPersonnelList.find(item => item.name === name);
      const tagByName = storedTags.find(t => t.tagStatus === 'used' && t.personName === name);

      const preResolvedTagId =
        (dhrPerson?.tagStatus === 'bound' ? dhrPerson.tagCode : undefined) ||
        tagByName?.tagCode ||
        mockPerson?.locatorId;

      const getCabinScanStatus = (cabin: PermitCabinItem) => {
        const cabinRef = { cabinId: cabin.id, cabinCode: cabin.code, cabinName: cabin.name };

        const matchingLogs = cabinScanLogs.filter(
          log =>
            isSameCabinRef(
              { cabinId: log.cabinId, cabinCode: log.cabinCode, cabinName: log.cabinName },
              cabinRef
            ) &&
            (log.workerName === name || (preResolvedTagId && log.tagCode === preResolvedTagId))
        );
        const latestLog = matchingLogs.length > 0 ? matchingLogs[matchingLogs.length - 1] : undefined;

        const liveInWf = cabin.livePersonnel.find(
          cp =>
            cp.name === name ||
            (preResolvedTagId && cp.tagId === preResolvedTagId) ||
            (dhrPerson?.tagCode && cp.tagId === dhrPerson.tagCode) ||
            (mockPerson?.locatorId && cp.tagId === mockPerson.locatorId)
        );

        const matchedConfigIds = new Set(
          cabinConfigs
            .filter(c =>
              isSameCabinRef(
                { cabinId: c.cabinId, cabinCode: c.cabinCode, cabinName: c.cabinName },
                cabinRef
              )
            )
            .map(c => c.id)
        );
        const liveInCabinPersonnel = cabinPersonnelList.find(
          cp =>
            (cp.cabinId === cabin.id || matchedConfigIds.has(cp.cabinId) || cp.location === cabin.name) &&
            (cp.name === name || (preResolvedTagId && cp.tagCode === preResolvedTagId))
        );

        if (latestLog) {
          if (latestLog.direction === 'in') {
            return {
              state: 'entered' as const,
              scanLog: latestLog,
              liveWorker: liveInWf,
              cabinPerson: liveInCabinPersonnel
            };
          }
          return {
            state: 'exited' as const,
            scanLog: latestLog,
            liveWorker: undefined,
            cabinPerson: undefined
          };
        }

        if (liveInCabinPersonnel) {
          return {
            state: 'entered' as const,
            scanLog: undefined,
            liveWorker: liveInWf,
            cabinPerson: liveInCabinPersonnel
          };
        }

        return {
          state: 'never_entered' as const,
          scanLog: undefined,
          liveWorker: undefined,
          cabinPerson: undefined
        };
      };

      let matchedCabin: PermitCabinItem | undefined;
      let otherMatchedCabin: PermitCabinItem | undefined;
      let targetEvaluation: ReturnType<typeof getCabinScanStatus> | undefined;

      if (targetCabin) {
        const evalTarget = getCabinScanStatus(targetCabin);
        targetEvaluation = evalTarget;
        if (evalTarget.state === 'entered' || evalTarget.state === 'exited') {
          matchedCabin = targetCabin;
        }
        if (evalTarget.state !== 'entered') {
          for (const cabin of permitCabins) {
            if (cabin.id === targetCabin.id) continue;
            const evalOther = getCabinScanStatus(cabin);
            if (evalOther.state === 'entered') {
              otherMatchedCabin = cabin;
              break;
            }
          }
        }
      } else {
        for (const cabin of permitCabins) {
          const evalCabin = getCabinScanStatus(cabin);
          if (evalCabin.state === 'entered') {
            matchedCabin = cabin;
            targetEvaluation = evalCabin;
            break;
          }
        }
        if (!targetEvaluation) {
          for (const cabin of permitCabins) {
            const evalCabin = getCabinScanStatus(cabin);
            if (evalCabin.state === 'exited') {
              matchedCabin = cabin;
              targetEvaluation = evalCabin;
              break;
            }
          }
        }
      }

      const liveWorker = targetEvaluation?.liveWorker;
      const cabinPerson = targetEvaluation?.cabinPerson;
      const scanLog = targetEvaluation?.scanLog;
      const scanState = targetEvaluation?.state || 'never_entered';

      const tagRecord = storedTags.find(
        t =>
          (t.tagStatus === 'used' && t.personName === name) ||
          (dhrPerson?.tagCode && t.tagCode === dhrPerson.tagCode) ||
          (mockPerson?.locatorId && t.tagCode === mockPerson.locatorId) ||
          (liveWorker?.tagId && t.tagCode === liveWorker.tagId) ||
          (scanLog?.tagCode && t.tagCode === scanLog.tagCode)
      );

      const resolvedTagId =
        scanLog?.tagCode && scanLog.tagCode !== '未绑定标签'
          ? scanLog.tagCode
          : liveWorker?.tagId ||
            cabinPerson?.tagCode ||
            (dhrPerson?.tagStatus === 'bound' ? dhrPerson.tagCode : undefined) ||
            (tagRecord?.tagStatus === 'used' ? tagRecord.tagCode : undefined) ||
            mockPerson?.locatorId ||
            null;

      const battery =
        liveWorker?.battery ??
        dhrPerson?.tagBattery ??
        mockPerson?.battery ??
        (tagRecord?.batteryLevel === 'low' ? 15 : tagRecord?.batteryLevel === 'normal' ? 90 : undefined);

      const shortScanTime = scanLog?.scanTime
        ? (scanLog.scanTime.length >= 16 ? scanLog.scanTime.substring(5, 16) : scanLog.scanTime)
        : undefined;
      const entryTimeText = liveWorker?.entryTime || shortScanTime || (cabinPerson?.entryTime ? cabinPerson.entryTime.substring(5, 16) : '');
      const deviceHint = scanLog?.deviceName || scanLog?.deviceCode || cabinPerson?.triggeredExciterName || '';

      let isOnDuty = false;
      let isTagScannedIn = false;
      let badgeText = '未进舱';
      let badgeClass = 'bg-slate-100 text-slate-600 border border-slate-200 font-bold';
      let dotClass = 'bg-slate-400';
      let subStatusText = !resolvedTagId ? '未绑定定位标签 · 未进舱' : '未扫到进舱标签 · 一直未进舱';

      if (permit.status === 'rejected') {
        isOnDuty = false;
        isTagScannedIn = false;
        badgeText = '禁止进舱';
        badgeClass = 'bg-red-50 text-red-700 border border-red-200 font-bold';
        dotClass = 'bg-red-500';
        subStatusText = '已驳回整改 · 禁止进舱';
      } else if (scanState === 'entered') {
        isTagScannedIn = true;
        if (permit.status === 'completed') {
          isOnDuty = true;
          badgeText = '未出舱';
          badgeClass = 'bg-red-50 text-red-700 border border-red-200 font-bold';
          dotClass = 'bg-red-500 animate-pulse';
          subStatusText = `警告：${entryTimeText || '此前'}已扫入 · 尚未扫出舱`;
        } else {
          isOnDuty = true;
          badgeText = '已进舱';
          badgeClass = 'bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold';
          dotClass = 'bg-emerald-500 animate-pulse';
          subStatusText = `标签已扫入 · ${entryTimeText || '在舱作业中'}${deviceHint ? ` (${deviceHint})` : ''}`;
        }
      } else if (scanState === 'exited') {
        isOnDuty = false;
        isTagScannedIn = false;
        badgeText = '已出舱';
        badgeClass = 'bg-cyan-50 text-cyan-700 border border-cyan-200 font-bold';
        dotClass = 'bg-cyan-500';
        subStatusText = `标签已扫出 · ${shortScanTime || '已离舱'}${deviceHint ? ` (${deviceHint})` : ''}`;
      } else if (otherMatchedCabin) {
        isOnDuty = false;
        isTagScannedIn = false;
        badgeText = '未进舱';
        badgeClass = 'bg-amber-50 text-amber-700 border border-amber-200 font-bold';
        dotClass = 'bg-amber-500';
        subStatusText = `当前在「${otherMatchedCabin.name}」作业 · 本舱未扫入`;
      } else {
        isOnDuty = false;
        isTagScannedIn = false;
        badgeText = '未进舱';
        badgeClass =
          permit.status === 'working'
            ? 'bg-amber-50 text-amber-700 border border-amber-200 font-bold'
            : 'bg-slate-100 text-slate-600 border border-slate-200 font-bold';
        dotClass = permit.status === 'working' ? 'bg-amber-500' : 'bg-slate-400';
        subStatusText = !resolvedTagId
          ? '未绑定定位标签 · 未进舱'
          : permit.status === 'completed'
            ? '全程未扫到进舱标签 · 未进舱'
            : '未扫到进舱标签 · 一直未进舱';
      }

      results.push({
        slotIndex: idx,
        name,
        role: liveWorker?.role || cabinPerson?.trade || dhrPerson?.gwName || mockPerson?.role,
        department: mockPerson?.department || dhrPerson?.deptname?.split('//').pop() || permit.department,
        avatarBg: mockPerson?.avatarBg || 'bg-blue-600',
        avatarText: mockPerson?.avatarText || name[0],
        tagId: resolvedTagId,
        isOnDuty,
        isTagOnline: isTagScannedIn,
        scanState,
        badgeText,
        badgeClass,
        dotClass,
        subStatusText,
        battery,
        locatedCabinId: matchedCabin?.id || targetCabin?.id || (permitCabins.length === 1 ? permitCabins[0].id : null),
        locatedCabinName: matchedCabin?.name || targetCabin?.name || (permitCabins.length === 1 ? permitCabins[0].name : null),
        stayDuration: scanState === 'entered' ? (liveWorker?.stayDuration || cabinPerson?.duration) : undefined
      });
    }

    return results;
  };

  const workerPresenceList = useMemo<WorkerTagPresenceItem[]>(
    () => evaluateWorkerPresence(),
    [permit, permitCabins, storedTags, dhrPersonnelList, cabinScanLogs, cabinPersonnelList, cabinConfigs]
  );

  const cabinWorkerPresenceMap = useMemo<Record<string, WorkerTagPresenceItem[]>>(() => {
    const map: Record<string, WorkerTagPresenceItem[]> = {};
    permitCabins.forEach(cabin => {
      map[cabin.id] = evaluateWorkerPresence(cabin);
    });
    return map;
  }, [permit, permitCabins, storedTags, dhrPersonnelList, cabinScanLogs, cabinPersonnelList, cabinConfigs]);

  const requiredWorkerCount = workerPresenceList.length;
  const onDutyCount = useMemo(
    () => workerPresenceList.filter(w => w.isOnDuty).length,
    [workerPresenceList]
  );
  const exitedWorkerCount = useMemo(
    () => workerPresenceList.filter(w => !w.isOnDuty && w.scanState === 'exited').length,
    [workerPresenceList]
  );
  const tagOnlineCount = onDutyCount;
  const absentWorkerCount = Math.max(0, requiredWorkerCount - onDutyCount - exitedWorkerCount);

  const latestGasEval = evaluateLatestGasChecks(permit?.gasChecks || []);
  const hasGasChecks = latestGasEval.hasChecks;
  const isGasQualified = latestGasEval.latestQualified;
  const hasFixedGasDetector = Boolean(linkedWorkface?.boundGasDetectors && linkedWorkface.boundGasDetectors.length > 0);
  const routineChecksCount = permit?.gasChecks?.filter(g => g.checkType === 'routine').length || 0;

  // 人员名册与现场核验状态动态文案与样式配置
  const statusInfo = useMemo(() => {
    if (!permit) return {
      hatchBoard: '○ 标牌未悬挂',
      hatchBoardClass: 'text-slate-500',
      iotTitle: '【作业前现场核验】人员名册与安全条件预检',
      iotBadge: '○ 预检就绪',
      iotBadgeClass: 'bg-slate-500/20 text-slate-300 border border-slate-500/30',
      fanStatus: '已通风 20 分钟',
      fanSub: '满足进舱前通风要求',
      gasSub: '⏳ 待便携仪现场采样',
      vitalText: '未进舱 (0 人)',
      vitalSub: '等待审批核准',
      retestText: '开工后启用',
      retestSub: '已通过后每2小时按时复测',
      personnelTitle: '入舱作业人员名册 (会签审批中)'
    };

    const minVentMinutes = permit.level === 'level_1' ? 20 : 10;
    const ventQualified = permit.safetyMeasures.ventilationGood && permit.ventilationMinutes >= 10;
    const dynamicGasSub = !hasGasChecks
      ? (hasFixedGasDetector ? '● 固定探头在线 · 待录入初检单' : '未装固定4合1 · 待便携仪采样')
      : !isGasQualified
        ? '✕ 存在超标点位，严禁入舱'
        : (hasFixedGasDetector ? '● 固定探头与采样均合格' : '● 便携仪采样检测合格');

    const canonicalState = normalizePermitState(permit.status);

    switch (canonicalState) {
      case 'draft':
        return {
          hatchBoard: '○ 草稿暂存 (未提交审批)',
          hatchBoardClass: 'text-slate-500',
          iotTitle: '【草稿暂存】表单可自由修改 · 仅发起人可见，未进入审批队列',
          iotBadge: '✎ 草稿编辑中',
          iotBadgeClass: 'bg-slate-500/20 text-slate-300 border border-slate-400/30',
          fanStatus: ventQualified ? `预配置通风 ${permit.ventilationMinutes} 分钟` : '待落实通风措施',
          fanSub: '提交审批前可自由调整作业参数与入舱名单',
          gasSub: dynamicGasSub,
          vitalText: `未进舱 (草稿拟定 ${requiredWorkerCount} 人)`,
          vitalSub: '仅发起人可见 · 审批方不可见',
          retestText: '审批开工后启用',
          retestSub: '草稿可直接提交审批或物理删除',
          personnelTitle: '拟申请入舱作业人员名册 (草稿)'
        };
      case 'completed':
        return {
          hatchBoard: '✓ 标牌已安全收回 (闭环)',
          hatchBoardClass: 'text-slate-400',
          iotTitle: '【已验收（已关闭）】最终归档态 · 全员出舱销号、设施带出与安全台账永久留存',
          iotBadge: '✓ 已验收归档',
          iotBadgeClass: 'bg-teal-500/30 text-teal-200 border border-teal-400/40',
          fanStatus: `已完工撤除 (曾通风 ${permit.ventilationMinutes} 分钟)`,
          fanSub: '作业结束已停止通风并撤除设备',
          gasSub: hasGasChecks ? '✓ 完工终检合格 (无气体积聚)' : '✓ 施工已闭环归档',
          vitalText: '已全员撤出 (0 人在舱)',
          vitalSub: `清点 ${requiredWorkerCount} 人全部安全离舱`,
          retestText: `共复测 ${routineChecksCount} 次 (已归档)`,
          retestSub: '全字段只读 · 作为安全合规台账永久留存',
          personnelTitle: '作业人员离舱与完工清点名册 (已验收闭环归档)'
        };
      case 'pending_acceptance':
        return {
          hatchBoard: '● 报验核验中 (待现场确认验收)',
          hatchBoardClass: 'text-indigo-700',
          iotTitle: '【待验收核验】作业方已提交确认验收 · 请验收人核验现场后确认验收或退回整改',
          iotBadge: '⏳ 待现场验收',
          iotBadgeClass: 'bg-indigo-500/25 text-indigo-200 border border-indigo-400/40',
          fanStatus: `完工清场确认中 (通风 ${permit.ventilationMinutes} 分钟)`,
          fanSub: '表单只读 · 需核验人员撤离、工器具清理与标牌收回',
          gasSub: hasGasChecks ? '● 过程检测已记录 · 待现场验收确认' : '○ 待现场验收核查',
          vitalText: `待验收清点 (在舱 ${onDutyCount} / 申请 ${requiredWorkerCount} 人)`,
          vitalSub: onDutyCount > 0 ? '▲ 尚有定位标签显示在舱 · 请确认清场' : '定位监测在舱人数已归零',
          retestText: `共复测 ${routineChecksCount} 次`,
          retestSub: '若核验不合格可执行“验收退回”至已通过',
          personnelTitle: '确认验收离舱清点名册 (待验收)'
        };
      case 'working':
        return {
          hatchBoard: '● 悬挂“舱内有人施工”牌',
          hatchBoardClass: 'text-emerald-700',
          iotTitle: '【已通过】审批内容完全只读 · 作业票有效倒计时管控中',
          iotBadge: hasFixedGasDetector ? '● 已通过 · 固定探头+标签联锁' : '● 已通过 · 有效倒计时管控',
          iotBadgeClass: 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30',
          fanStatus: ventQualified ? `持续通风中 (预置换 ${permit.ventilationMinutes} 分钟)` : '通风措施未落实',
          fanSub: ventQualified ? `保持机械通风 (标准 ≥${minVentMinutes} 分钟)` : '请立即核查通风设备状态',
          gasSub: !hasGasChecks
            ? (hasFixedGasDetector ? '● 固定探头在线监测中' : '未装固定4合1 · 待录入采样单')
            : (!isGasQualified ? '✕ 检测超标预警' : (hasFixedGasDetector ? '● 在线监测+人工复核达标' : '● 便携仪人工检测达标')),
          vitalText: `已进舱 ${onDutyCount} / 需 ${requiredWorkerCount} 人`,
          vitalSub: onDutyCount > 9 ? '▲ 超出9人限额 · 需强化监护' : '定员核验合规 · 一舱一人监护',
          retestText: routineChecksCount > 0 ? `已复测 ${routineChecksCount} 次` : (permit.lastRoutineCheckTime ? '按时复测中' : '待首次过程复测'),
          retestSub: permit.lastRoutineCheckTime ? `最近复测: ${permit.lastRoutineCheckTime.substring(5)}` : '连续作业每2小时需按时复测',
          personnelTitle: '施工中在舱作业人员名册 (定位标签进出舱核验)'
        };
      case 'rejected':
        return {
          hatchBoard: '✕ 标牌未悬挂 (审批已驳回)',
          hatchBoardClass: 'text-orange-700',
          iotTitle: '【已驳回】禁止物理删除 · 发起人可编辑重提（保留驳回记录）或作废/复制新建',
          iotBadge: '✕ 已驳回整改',
          iotBadgeClass: 'bg-orange-500/20 text-orange-200 border border-orange-400/40',
          fanStatus: `曾通风 ${permit.ventilationMinutes} 分钟 (待整改复核)`,
          fanSub: '需整改并重新核查通风与气体条件',
          gasSub: '✕ 需按驳回意见核查后重新提交',
          vitalText: '禁止入舱 (0 人在舱)',
          vitalSub: `申请 ${requiredWorkerCount} 人 · 驳回期间严禁进舱`,
          retestText: '暂停复测 (驳回整改中)',
          retestSub: '重新提交审批需完整保留历史驳回记录',
          personnelTitle: '入舱作业人员名册 (已驳回 · 禁止入舱)'
        };
      case 'withdrawn':
        return {
          hatchBoard: '○ 标牌未悬挂 (发起人已撤回)',
          hatchBoardClass: 'text-sky-700',
          iotTitle: '【已撤回】发起人主动撤回 · 禁止物理删除，支持编辑重提、作废或复制新建',
          iotBadge: '↺ 发起人已撤回',
          iotBadgeClass: 'bg-sky-500/20 text-sky-200 border border-sky-400/40',
          fanStatus: `预置通风 ${permit.ventilationMinutes} 分钟`,
          fanSub: '撤回修改期间不得擅自入舱作业',
          gasSub: dynamicGasSub,
          vitalText: '未进舱 (0 人在舱)',
          vitalSub: `申请 ${requiredWorkerCount} 人 · 撤回待调整重提`,
          retestText: '暂停 (待重新送审)',
          retestSub: '逻辑同已驳回 · 审批方仅可查看历史记录',
          personnelTitle: '入舱作业人员名册 (已撤回 · 暂未生效)'
        };
      case 'cancelled':
        return {
          hatchBoard: '○ 标牌已作废回收',
          hatchBoardClass: 'text-zinc-600',
          iotTitle: '【已作废】终态归档，不可恢复 · 全字段只读，仅可查看或复制新建',
          iotBadge: '⊘ 已作废归档',
          iotBadgeClass: 'bg-zinc-500/25 text-zinc-200 border border-zinc-400/40',
          fanStatus: '单据已作废停止执行',
          fanSub: permit.cancellationInfo?.reason ? `作废原因：${permit.cancellationInfo.reason}` : '单据已作废归档',
          gasSub: '⊘ 作业取消/已中止',
          vitalText: '禁止入舱 (已作废)',
          vitalSub: '终态归档，不可恢复执行',
          retestText: '已停止',
          retestSub: '如需重新作业请使用“复制新建”',
          personnelTitle: '入舱作业人员名册 (已作废归档)'
        };
      default:
        return {
          hatchBoard: '○ 标牌未悬挂 (审批中)',
          hatchBoardClass: 'text-slate-500',
          iotTitle: '【审批中】表单已锁定不可编辑 · 若已有节点审理通过，禁止发起人撤回',
          iotBadge: '⏳ 审批流转中',
          iotBadgeClass: 'bg-amber-500/20 text-amber-300 border border-amber-400/30',
          fanStatus: ventQualified ? `预通风 ${permit.ventilationMinutes} 分钟` : '通风措施未落实',
          fanSub: ventQualified ? `已确认通风排气良好 (≥${minVentMinutes}分钟)` : '待落实进舱前机械强制通风',
          gasSub: dynamicGasSub,
          vitalText: `未进舱 (申请 ${requiredWorkerCount} 人)`,
          vitalSub: `核定上限 ${permit.capacityLimit} 人 · 审批中`,
          retestText: '审批通过生效后启用',
          retestSub: '支持审批人同意、驳回、转审、加签',
          personnelTitle: '入舱作业人员名册 (会签审批中)'
        };
    }
  }, [permit, requiredWorkerCount, onDutyCount, tagOnlineCount, hasGasChecks, isGasQualified, hasFixedGasDetector, routineChecksCount]);

  // 计算当前待审批的第一个步骤索引（排除抄送节点）
  const firstPendingStepIndex = useMemo(() => {
    if (!permit) return -1;
    return permit.approvalSteps.findIndex(s => s.stepType !== 'cc' && s.status === 'pending');
  }, [permit]);

  // 打开指定审批步骤模态框
  const handleOpenStepApproval = (index: number) => {
    setApprovingStepIndex(index);
  };

  // 处理逐级审批签署提交 (支持审核通过与驳回整改；落盘实名人员/账号信息；全部审批通过时自动抄送实名安全员)
  const handleStepApprovalSubmit = (
    stepIndex: number,
    decision: 'approved' | 'rejected',
    comment: string,
    checkedItems: string[],
    rejectReason?: string,
    signerName?: string,
    signerMeta?: SignerAuditMeta
  ) => {
    if (!permit) return;
    const auth = evaluateUserStepApprovalAuth(permit, stepIndex, currentUser || activeUser);
    if (decision === 'approved' && !auth.canApprove) {
      return;
    }
    if (decision === 'rejected' && !auth.canReject) {
      return;
    }

    const nowTimeStr = formatLocalDateTime(new Date());
    const targetStep = permit.approvalSteps[stepIndex];
    const resolvedOperator = signerMeta?.approverName || signerName?.trim() || currentIdentity.signerLabel || '岗位授权人';

    let updatedSteps = permit.approvalSteps.map((s, idx) => {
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

    const prevHistory = getPermitApprovalHistory(permit);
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

    let newStatus = permit.status;
    let countdownEndTime = permit.countdownEndTime;
    let isBoardHung = permit.isBoardHung;
    let lastRoutineCheckTime = permit.lastRoutineCheckTime;

    if (decision === 'rejected') {
      newStatus = 'rejected';
    } else {
      const approvalOnly = updatedSteps.filter(st => st.stepType !== 'cc');
      const allApproved = approvalOnly.every(st => st.status === 'approved');
      if (allApproved) {
        // 全部节点审批通过 -> 自动流转至【已通过】，开启 24 小时有效倒计时
        newStatus = 'working';
        isBoardHung = true;
        lastRoutineCheckTime = lastRoutineCheckTime || nowTimeStr;
        countdownEndTime =
          permit.workEndTime || formatLocalDateTime(new Date(Date.now() + 24 * 3600000));
        updatedSteps = updatedSteps.map(s => {
          if (s.stepType !== 'cc') return s;
          const recipients = resolveCcRecipientsForStep(permit, s);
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

    const updated: ConfinedSpacePermit = {
      ...permit,
      approvalSteps: updatedSteps,
      approvalHistory: appendedHistory,
      status: newStatus,
      isBoardHung,
      lastRoutineCheckTime,
      countdownEndTime,
      updatedAt: nowTimeStr + ':00'
    };
    onUpdatePermit(updated);
    setApprovingStepIndex(null);
  };

  // 处理专职检测员多点初始检测报告提交（保留已有的2小时复测记录）
  const handleGasReportSubmit = (newRecords: GasCheckRecordItem[]) => {
    if (!permit) return;
    const nonInitial = permit.gasChecks.filter(g => g.checkType !== 'initial');
    const updated: ConfinedSpacePermit = {
      ...permit,
      gasChecks: [...newRecords, ...nonInitial],
      updatedAt: formatLocalDateTime(new Date()) + ':00'
    };
    onUpdatePermit(updated);
    setShowGasReportModal(false);
  };

  // 挂牌开工动作
  const handleStartWork = () => {
    if (!permit) return;
    const updated: ConfinedSpacePermit = {
      ...permit,
      status: 'working',
      isBoardHung: true,
      enteredWorkerCount: onDutyCount,
      lastRoutineCheckTime: new Date().toISOString().replace('T', ' ').substring(0, 16),
      updatedAt: new Date().toISOString().replace('T', ' ').substring(0, 19)
    };
    onUpdatePermit(updated);
  };

  // 提交过程复测记录 (2小时定时检测)
  const handleAddRoutineGasCheck = (e: React.FormEvent) => {
    e.preventDefault();
    if (!permit) return;
    const newCheck: GasCheckRecordItem = {
      id: `GC-ROUTINE-${Date.now().toString().slice(-4)}`,
      cabinName: `${permit.confinedSpaceName}-过程动态巡检点`,
      combustibleGasLel: routineLel,
      o2Percent: routineO2,
      h2sPpm: routineH2s,
      coPpm: routineCo,
      testerName: permit.guardian || '周卫国 (监护员)',
      testTime: formatLocalDateTime(new Date()),
      conclusion: (routineO2 >= 19.5 && routineO2 <= 23.5 && routineH2s <= 6 && routineCo <= 15 && routineLel <= 5) ? 'qualified' : 'unqualified',
      instrumentNo: permit.gasChecks[0]?.instrumentNo || 'DET-GAS-4IN1-008',
      checkType: 'routine'
    };

    const updated: ConfinedSpacePermit = {
      ...permit,
      gasChecks: [...permit.gasChecks, newCheck],
      lastRoutineCheckTime: newCheck.testTime,
      updatedAt: formatLocalDateTime(new Date()) + ':00'
    };

    onUpdatePermit(updated);
    setShowRoutineGasModal(false);
  };

  // 提交现场验收处理（确认验收 / 验收退回互斥切换；校验实名人员关联与验收岗位授权）
  const handleConfirmClose = (e: React.FormEvent) => {
    e.preventDefault();
    if (!permit) return;

    const acceptanceAuth = evaluateUserAcceptanceAuth(permit, currentUser || activeUser);
    if (!acceptanceAuth.allowed) {
      setCloseError(acceptanceAuth.reason || '当前账号无权执行完工现场验收');
      return;
    }

    if (closeActionMode === 'return') {
      const trimmedReason = returnReason.trim();
      if (!trimmedReason) {
        setCloseError('执行“验收退回”至已通过，请填写具体的现场核验不合格整改原因');
        return;
      }
      setCloseError('');
      const updated = transitionReturnAcceptance(permit, detailOperatorName, trimmedReason);
      onUpdatePermit(updated);
      setShowCloseModal(false);
      if (autoOpenCloseModal) {
        onClose();
      }
      return;
    }

    if (
      !closeChecks.toolsCleared ||
      !closeChecks.cablesPipesRemoved ||
      !closeChecks.fireExtinguished ||
      !closeChecks.personnelCleared ||
      !closeChecks.boardRemoved
    ) {
      setCloseError('请验收人核验现场并全部勾选确认 5 项安全清场条件后，方可签署确认验收');
      return;
    }
    if (!closeChecks.confirmerName.trim()) {
      setCloseError('请选择或填写确认验收人姓名及岗位身份');
      return;
    }
    setCloseError('');

    const nowTimeStr = formatLocalDateTime(new Date());
    const prevHistory = getPermitApprovalHistory(permit);
    const maxRound = prevHistory.reduce((max, item) => Math.max(max, item.round || 1), 1);

    const updated: ConfinedSpacePermit = {
      ...permit,
      status: 'completed',
      isBoardHung: false,
      enteredWorkerCount: 0,
      closeConfirmation: {
        confirmerName: closeChecks.confirmerName,
        confirmTime: nowTimeStr,
        toolsCleared: closeChecks.toolsCleared,
        cablesPipesRemoved: closeChecks.cablesPipesRemoved,
        fireExtinguished: closeChecks.fireExtinguished,
        personnelCleared: closeChecks.personnelCleared,
        boardRemoved: closeChecks.boardRemoved,
        signatureText: `${closeChecks.confirmerName} (已全舱核验，无人员滞留，三联审批表分送完毕)`,
        archiveType: '三联归档完成 (白:申请部门 / 红:安环部 / 蓝:劳务公司)'
      },
      approvalHistory: [
        ...prevHistory,
        {
          id: `AH-${Date.now()}-accept`,
          round: maxRound,
          action: 'accepted',
          roleName: '现场核验确认验收（已关闭）',
          operatorName: closeChecks.confirmerName,
          time: nowTimeStr,
          comment: '已完成现场 5 项清场与人员撤离核验，确认验收并进入最终合规台账归档。'
        }
      ],
      updatedAt: `${nowTimeStr}:00`
    };

    onUpdatePermit(updated);
    setShowCloseModal(false);
    if (autoOpenCloseModal) {
      onClose();
    }
  };

  const handleDismissCloseModal = () => {
    setShowCloseModal(false);
    setCloseError('');
    if (autoOpenCloseModal) {
      onClose();
    }
  };

  // 打印审批表原件
  const handlePrint = () => {
    window.print();
  };

  // React 19: All hooks called unconditionally before early return
  if (!isOpen || !permit) return null;

  const canonicalState = normalizePermitState(permit.status);
  const stateMeta = PERMIT_STATE_META[canonicalState];
  const countdownInfo = getPermitCountdownInfo(permit);
  const allCloseChecked =
    closeChecks.toolsCleared &&
    closeChecks.cablesPipesRemoved &&
    closeChecks.fireExtinguished &&
    closeChecks.personnelCleared &&
    closeChecks.boardRemoved;

  const isStandaloneCloseMode = Boolean(autoOpenCloseModal && !isReadOnly);

  const renderCloseAcceptanceModal = () => (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-2xs p-4">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden animate-card-entrance">
        <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between">
          <span className="font-bold text-xs flex items-center gap-2">
            {closeActionMode === 'accept' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            ) : (
              <RotateCcw className="w-4 h-4 text-orange-400" />
            )}
            <span>
              {closeActionMode === 'accept'
                ? '有限空间作业结束现场核验与确认验收'
                : '现场核验不合格 · 验收退回至已通过'}
            </span>
          </span>
          <button 
            type="button" 
            onClick={handleDismissCloseModal}
            className="text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleConfirmClose} className="p-5 space-y-3.5 text-xs">
          {permit.completionReport && (
            <div className="p-2.5 bg-indigo-50 border border-indigo-200 rounded-lg text-[11px] text-indigo-900 space-y-1">
              <div className="font-bold flex items-center justify-between">
                <span>发起人确认验收信息</span>
                <span className="font-mono text-indigo-600">{permit.completionReport.reportTime}</span>
              </div>
              <div>报验人：{permit.completionReport.reporterName}</div>
              {permit.completionReport.note && (
                <div className="text-indigo-800">报验说明：{permit.completionReport.note}</div>
              )}
            </div>
          )}

          {/* 互斥切换操作：仅显示当前选中的一种操作，通过切换按钮在「确认验收」与「验收退回」间切换 */}
          <div className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-slate-200 bg-slate-50">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-semibold text-slate-500">当前验收操作：</span>
              {closeActionMode === 'accept' ? (
                <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold text-[11px] inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" />
                  <span>确认验收</span>
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded bg-orange-100 text-orange-800 border border-orange-200 font-bold text-[11px] inline-flex items-center gap-1">
                  <RotateCcw className="w-3 h-3" />
                  <span>验收退回</span>
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                setCloseActionMode(prev => (prev === 'accept' ? 'return' : 'accept'));
                setCloseError('');
              }}
              className="px-2.5 py-1 rounded-md border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold text-[11px] inline-flex items-center gap-1 shadow-2xs transition-colors cursor-pointer"
            >
              <ArrowLeftRight className="w-3 h-3 text-slate-500" />
              <span>{closeActionMode === 'accept' ? '切换为验收退回' : '切换为确认验收'}</span>
            </button>
          </div>

          {closeActionMode === 'return' ? (
            <div className="space-y-2.5">
              <div className="p-2.5 rounded-lg bg-orange-50 border border-orange-200 text-orange-900 text-[11px] leading-relaxed">
                现场核验若存在未清场、工器具遗留或安全隐患，执行「验收退回」后作业票将退回至「已通过」状态要求作业方整改。
              </div>
              <div className="space-y-1.5">
                <label className="block font-bold text-slate-700">
                  验收退回整改原因 <span className="text-red-500">*</span>
                </label>
                <textarea
                  rows={3}
                  value={returnReason}
                  onChange={e => {
                    setCloseError('');
                    setReturnReason(e.target.value);
                  }}
                  placeholder="请说明现场核验发现的未清场或安全隐患问题..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
              </div>
            </div>
          ) : (
            <>
              {/* 现场核验 5 项清场检查 */}
          <div className="space-y-1.5">
            <div className="text-[11px] font-bold text-slate-700 flex items-center justify-between">
              <span>现场核验清场清单（全部核验合格后方可确认验收）</span>
              <span className={`font-mono ${allCloseChecked ? 'text-emerald-600' : 'text-amber-600'}`}>
                {[closeChecks.toolsCleared, closeChecks.cablesPipesRemoved, closeChecks.fireExtinguished, closeChecks.personnelCleared, closeChecks.boardRemoved].filter(Boolean).length}/5 项
              </span>
            </div>
            <div className="grid grid-cols-1 gap-1.5 p-2.5 bg-slate-50 rounded-lg border border-slate-200">
              {[
                { key: 'personnelCleared' as const, label: '1. 作业人员已全部撤离出舱（在舱人数清零无滞留）' },
                { key: 'toolsCleared' as const, label: '2. 随身工器具、备品备件及剩余物料已全部带出' },
                { key: 'cablesPipesRemoved' as const, label: '3. 临时照明电缆、焊割皮带及通风管道已拆除整理' },
                { key: 'fireExtinguished' as const, label: '4. 动火余烬、焊渣已彻底熄灭清理，无复燃隐患' },
                { key: 'boardRemoved' as const, label: '5. 舱口“舱内有人施工”警示标牌已安全收回' }
              ].map(item => (
                <label
                  key={item.key}
                  className={`flex items-center gap-2 p-1.5 rounded border cursor-pointer transition-colors ${
                    closeChecks[item.key]
                      ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
                      : 'bg-white border-slate-200 text-slate-700'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={closeChecks[item.key]}
                    onChange={e => {
                      setCloseError('');
                      setCloseChecks(c => ({ ...c, [item.key]: e.target.checked }));
                    }}
                    className="rounded text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                  />
                  <span className="text-[11px] font-medium">{item.label}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="block text-[11px] text-slate-600 font-semibold">
                作业结束确认人姓名及身份 <span className="text-red-500">*</span>
              </label>
              <div className="flex items-center gap-1.5">
                {activeUser?.name && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsCustomConfirmer(false);
                      setCloseChecks(c => ({
                        ...c,
                        confirmerName: activeUser.role ? `${activeUser.name} (${activeUser.role})` : activeUser.name
                      }));
                    }}
                    className="px-2 py-0.5 text-[10px] font-semibold bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded transition-colors cursor-pointer"
                  >
                    读取当前登录人 ({activeUser.name})
                  </button>
                )}
                {permit.guardian && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsCustomConfirmer(false);
                      setCloseChecks(c => ({
                        ...c,
                        confirmerName: `${permit.guardian} (现场专职监护人)`
                      }));
                    }}
                    className="px-2 py-0.5 text-[10px] font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded transition-colors cursor-pointer"
                  >
                    读取专职监护人 ({permit.guardian})
                  </button>
                )}
              </div>
            </div>

            {!isCustomConfirmer ? (
              <select
                required
                value={closeChecks.confirmerName}
                onChange={e => {
                  if (e.target.value === '__CUSTOM__') {
                    setIsCustomConfirmer(true);
                    setCloseChecks(c => ({ ...c, confirmerName: '' }));
                  } else {
                    setCloseChecks(c => ({ ...c, confirmerName: e.target.value }));
                  }
                }}
                className="w-full text-xs px-2.5 py-2 bg-white border border-slate-300 rounded font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
              >
                <option value="">请选择作业结束确认验收人...</option>
                {activeUser?.name && (
                  <option value={activeUser.role ? `${activeUser.name} (${activeUser.role})` : activeUser.name}>
                    【当前登录人】{activeUser.name} ({activeUser.role || '操作员'})
                  </option>
                )}
                {permit.guardian && (
                  <option value={`${permit.guardian} (现场专职监护人)`}>
                    【本单专职监护人】{permit.guardian} (现场专职监护人)
                  </option>
                )}
                <optgroup label="全厂持证人员名册">
                  {MOCK_PERSONNEL_LIST.map(p => (
                    <option key={p.id} value={`${p.name} (${p.role} · ${p.department})`}>
                      {p.name} ({p.role} · {p.department})
                    </option>
                  ))}
                </optgroup>
                <option value="__CUSTOM__">手动输入其他确认验收人...</option>
              </select>
            ) : (
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  required
                  autoFocus
                  placeholder="请输入确认验收人姓名及岗位身份"
                  value={closeChecks.confirmerName}
                  onChange={e => setCloseChecks(c => ({ ...c, confirmerName: e.target.value }))}
                  className="flex-1 text-xs px-2.5 py-1.5 bg-white border border-slate-300 rounded font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                <button
                  type="button"
                  onClick={() => {
                    setIsCustomConfirmer(false);
                    setCloseChecks(c => ({ ...c, confirmerName: defaultConfirmerName }));
                  }}
                  className="px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded border border-slate-200 cursor-pointer shrink-0"
                >
                  返回列表选择
                </button>
              </div>
            )}
          </div>
            </>
          )}

          {closeError && (
            <div className="p-2 bg-red-50 border border-red-200 rounded text-[11px] font-semibold text-red-700 flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>{closeError}</span>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={handleDismissCloseModal}
              className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded cursor-pointer"
            >
              取消
            </button>
            {closeActionMode === 'return' ? (
              <button
                type="submit"
                className="px-4 py-1.5 text-xs font-bold text-white bg-orange-600 hover:bg-orange-700 rounded shadow-xs cursor-pointer"
              >
                确认验收退回
              </button>
            ) : (
              <button
                type="submit"
                disabled={!allCloseChecked}
                className="px-4 py-1.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 disabled:cursor-not-allowed rounded shadow-xs cursor-pointer"
              >
                确认验收并永久归档
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );

  if (isStandaloneCloseMode) {
    return renderCloseAcceptanceModal();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-4xl overflow-hidden animate-card-entrance my-6 max-h-[94vh] flex flex-col">
        {/* 顶部标题栏 */}
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-blue-600 flex items-center justify-center font-bold">
              <FileCheck2 className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-base font-bold tracking-tight">
                  作业票详情
                </span>
                <span className="font-mono text-cyan-300 text-xs px-2 py-0.5 rounded bg-slate-800 border border-slate-700">
                  {permit.permitNo}
                </span>
                <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${
                  permit.level === 'level_1' 
                    ? 'bg-red-500/20 text-red-300 border border-red-500/40' 
                    : 'bg-blue-500/20 text-blue-300 border border-blue-500/40'
                }`}>
                  {permit.level === 'level_1' ? '一级有限空间作业' : '二级有限空间作业'}
                </span>
                <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold border inline-flex items-center gap-1.5 ${stateMeta.badgeClass}`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${stateMeta.dotClass}`} />
                  <span>{stateMeta.label}</span>
                </span>
                {countdownInfo && (
                  <span className={`px-2 py-0.5 rounded-full text-[11px] font-mono font-bold border inline-flex items-center gap-1 ${
                    countdownInfo.isExpired
                      ? 'bg-red-500/20 text-red-200 border-red-400/50'
                      : 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40'
                  }`}>
                    <Clock className="w-3 h-3" />
                    <span>{countdownInfo.label}</span>
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                项目编码: <span className="font-mono text-slate-300">{permit.projectId}</span> · {permit.projectName}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="p-1.5 text-slate-400 hover:text-white rounded hover:bg-slate-800 transition-colors cursor-pointer"
              title="打印原版审批表"
            >
              <Printer className="w-4 h-4" />
            </button>
            <button 
              type="button" 
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-white rounded hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* 标签切换导航栏 */}
        <div className="px-6 bg-slate-50 border-b border-slate-200 flex items-center gap-1 overflow-x-auto shrink-0">
          {([
            {
              id: 'overview' as const,
              label: '基础信息',
              icon: Layers,
              badge: null
            },
            {
              id: 'personnel' as const,
              label: '操作人员',
              icon: HardHat,
              badge: `${requiredWorkerCount}人`
            },
            {
              id: 'gas' as const,
              label: '气体检测',
              icon: Activity,
              badge: `${permit.gasChecks.length}`
            },
            {
              id: 'approval' as const,
              label: approvalTabLabel,
              icon: Clock,
              badge: (() => {
                const approvalOnly = permit.approvalSteps.filter(s => s.stepType !== 'cc');
                return `${approvalOnly.filter(s => s.status === 'approved').length}/${approvalOnly.length}`;
              })()
            },
            ...(hideClosureTab
              ? []
              : [
                  {
                    id: 'closure' as const,
                    label: '完工验收',
                    icon: CheckCircle2,
                    badge: permit.closeConfirmation ? '已归档' : null
                  }
                ])
          ]).map(tab => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-2.5 text-xs font-bold flex items-center gap-1.5 border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'border-blue-600 text-blue-700 bg-white'
                    : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-blue-600' : 'text-slate-400'}`} />
                <span>{tab.label}</span>
                {tab.badge !== null && (
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                      isActive
                        ? 'bg-blue-100 text-blue-700'
                        : 'bg-slate-200/80 text-slate-600'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* 核心内容区 */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {activeTab === 'overview' && (() => {
            const primaryCabin = permitCabins[0];

            const hazardList = [
              { key: 'hypoxia', checked: permit.hazardIdentification.hypoxia, label: '缺氧 (<19.5%)' },
              { key: 'naturalGas', checked: permit.hazardIdentification.naturalGas, label: '天然气' },
              { key: 'coatingExhaust', checked: permit.hazardIdentification.coatingExhaust, label: '涂装废气' },
              { key: 'o2Abnormal', checked: permit.hazardIdentification.o2Abnormal, label: 'O₂ 异常' },
              { key: 'h2s', checked: permit.hazardIdentification.h2s, label: '硫化氢 (H₂S)' },
              { key: 'co', checked: permit.hazardIdentification.co, label: '一氧化碳 (CO)' },
              { key: 'co2', checked: permit.hazardIdentification.co2, label: '二氧化碳 (CO₂)' },
              { key: 'dust', checked: permit.hazardIdentification.dust, label: '粉尘' }
            ];
            const activeHazards = hazardList.filter(item => item.checked);

            return (
              <div className="space-y-4">
                {/* 单据状态机约束与流转轨迹提示横幅 */}
                <div className={`px-4 py-3 rounded-xl border text-xs flex flex-col gap-1.5 ${stateMeta.badgeClass}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-bold flex items-center gap-1.5">
                      <span className={`w-2 h-2 rounded-full ${stateMeta.dotClass}`} />
                      <span>当前状态：{stateMeta.label}</span>
                      {stateMeta.isFormLocked && (
                        <span className="px-1.5 py-0.2 rounded bg-white/70 border border-current/20 text-[10px] font-semibold">
                          表单锁定只读
                        </span>
                      )}
                      {stateMeta.isTerminal && (
                        <span className="px-1.5 py-0.2 rounded bg-white/70 border border-current/20 text-[10px] font-semibold">
                          终态归档
                        </span>
                      )}
                    </div>
                    {countdownInfo && (
                      <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-white/80 border border-emerald-300 text-emerald-800">
                        {countdownInfo.label} · {countdownInfo.remainingText}
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] opacity-90">{stateMeta.constraintText}</div>

                  {canonicalState === 'withdrawn' && permit.withdrawInfo && (
                    <div className="mt-1 px-3 py-1.5 rounded-lg bg-white/80 border border-sky-200 text-sky-900 text-[11px]">
                      <strong>撤回说明（{permit.withdrawInfo.operatorName} · {permit.withdrawInfo.time}）：</strong>
                      {permit.withdrawInfo.reason}
                    </div>
                  )}

                  {canonicalState === 'working' && permit.acceptanceReturnReason && (
                    <div className="mt-1 px-3 py-1.5 rounded-lg bg-orange-50 border border-orange-300 text-orange-900 text-[11px]">
                      <strong>验收退回整改要求：</strong>
                      {permit.acceptanceReturnReason}
                    </div>
                  )}

                  {canonicalState === 'pending_acceptance' && permit.completionReport && (
                    <div className="mt-1 px-3 py-1.5 rounded-lg bg-white/85 border border-indigo-200 text-indigo-900 text-[11px]">
                      <strong>确认验收（{permit.completionReport.reporterName} · {permit.completionReport.reportTime}）：</strong>
                      {permit.completionReport.note || '已完成现场施工清场，提请安全/验收方核验。'}
                    </div>
                  )}

                  {canonicalState === 'cancelled' && permit.cancellationInfo && (
                    <div className="mt-1 px-3 py-1.5 rounded-lg bg-white/90 border border-zinc-300 text-zinc-900 text-[11px]">
                      <strong>
                        {permit.cancellationInfo.isForced ? '中止原因' : '作废原因'}
                        （{permit.cancellationInfo.operatorName} · {permit.cancellationInfo.time}）：
                      </strong>
                      {permit.cancellationInfo.reason}
                    </div>
                  )}
                </div>

                {/* 卡片 1：关联项目与有限空间信息 */}
                <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
                  <div className="px-4 py-3 bg-slate-50/80 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Layers className="w-4 h-4 text-blue-600 shrink-0" />
                      <h4 className="text-xs font-bold text-slate-800">项目与有限空间信息</h4>
                    </div>
                  </div>

                  <div className="p-4 grid grid-cols-1 sm:grid-cols-3 gap-x-6 gap-y-4 text-xs">
                    <div className="sm:col-span-2 min-w-0">
                      <div className="text-[11px] text-slate-400 mb-1">作业有限空间 / 舱位</div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-slate-900">
                          {primaryCabin?.name || permit.confinedSpaceName}
                        </span>
                        {(primaryCabin?.modelLevelName || permit.modelLevelName) && (
                          <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200/80 text-[11px] font-semibold">
                            {primaryCabin?.modelLevelName || permit.modelLevelName}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="min-w-0">
                      <div className="text-[11px] text-slate-400 mb-1">有限空间编码</div>
                      <div className="font-mono font-bold text-indigo-700 text-xs">
                        {primaryCabin?.code || permit.confinedSpaceCode || '-'}
                      </div>
                    </div>

                    <div className="min-w-0">
                      <div className="text-[11px] text-slate-400 mb-1">造船项目</div>
                      <div className="font-semibold text-slate-800">{permit.projectName}</div>
                    </div>

                    <div className="min-w-0">
                      <div className="text-[11px] text-slate-400 mb-1">项目编码</div>
                      <div className="font-mono font-semibold text-slate-800">{permit.projectId}</div>
                    </div>

                    <div className="min-w-0">
                      <div className="text-[11px] text-slate-400 mb-1">船厂区域</div>
                      <div className="font-semibold text-slate-800">{permit.dockingArea}</div>
                    </div>

                    <div className="sm:col-span-2 pt-3 border-t border-slate-100 min-w-0">
                      <div className="text-[11px] text-slate-400 mb-1">计划作业有效时间（有效期 24 小时）</div>
                      <div className="inline-flex items-center gap-1.5 font-mono font-bold text-blue-700 bg-blue-50/70 border border-blue-200/80 px-2.5 py-1 rounded-lg">
                        <Clock className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                        <span>{permit.workStartTime} ~ {permit.workEndTime}</span>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-100 min-w-0">
                      <div className="text-[11px] text-slate-400 mb-1">申请日期</div>
                      <div className="font-mono font-semibold text-slate-700 py-1">{permit.applyDate || permit.createdAt?.slice(0, 10) || '-'}</div>
                    </div>
                  </div>
                </div>

                {/* 卡片 2：责任人员与定员管控 */}
                <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
                  <div className="px-4 py-3 bg-slate-50/80 border-b border-slate-200/80 flex items-center gap-2">
                    <Users className="w-4 h-4 text-indigo-600 shrink-0" />
                    <h4 className="text-xs font-bold text-slate-800">责任人员与现场定员</h4>
                  </div>

                  <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div className="p-3 rounded-lg bg-slate-50/80 border border-slate-200/80 min-w-0">
                      <div className="text-[11px] text-slate-400 mb-1">申请部门 / 班组</div>
                      <div className="text-xs font-bold text-slate-800 break-words">{permit.department}</div>
                    </div>

                    <div className="p-3 rounded-lg bg-slate-50/80 border border-slate-200/80 min-w-0">
                      <div className="text-[11px] text-slate-400 mb-1">作业申请人</div>
                      <div className="text-xs font-bold text-slate-900">{permit.applicant}</div>
                      <div className="text-[11px] font-mono text-slate-500 mt-1 flex items-center gap-1">
                        <Phone className="w-3 h-3 text-slate-400 shrink-0" />
                        <span>{permit.applicantPhone || '-'}</span>
                      </div>
                    </div>

                    <div className="p-3 rounded-lg bg-emerald-50/50 border border-emerald-200/80 min-w-0">
                      <div className="text-[11px] text-emerald-700/80 mb-1">专职监护人</div>
                      <div className="text-xs font-bold text-emerald-900">{permit.guardian}</div>
                      <div className="text-[11px] font-mono text-emerald-700/80 mt-1 flex items-center gap-1">
                        <Phone className="w-3 h-3 text-emerald-600 shrink-0" />
                        <span>{permit.guardianPhone || '-'}</span>
                      </div>
                    </div>

                    <div className="p-3 rounded-lg bg-slate-50/80 border border-slate-200/80 min-w-0">
                      <div className="text-[11px] text-slate-400 mb-1">作业人数</div>
                      <div className="text-xs font-bold text-slate-900">
                        申请 <span className="text-blue-700 font-mono">{requiredWorkerCount}</span> 人
                        <span className="text-slate-300 mx-1">/</span>
                        上限 <span className="text-red-600 font-mono">{permit.capacityLimit}</span> 人
                      </div>
                    </div>
                  </div>
                </div>

                {/* 卡片 3：作业内容与风险危害辨识 */}
                <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
                  <div className="px-4 py-3 bg-slate-50/80 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
                      <h4 className="text-xs font-bold text-slate-800">作业内容与危害辨识</h4>
                    </div>
                    <span className="text-[11px] text-slate-500">
                      已辨识 <strong className="text-amber-700 font-mono">{activeHazards.length}</strong> 项危险有害因素
                    </span>
                  </div>

                  <div className="p-4 space-y-4 text-xs">
                    {/* 作业具体内容 */}
                    <div>
                      <div className="text-[11px] font-semibold text-slate-500 mb-1.5">作业具体内容</div>
                      <p className="text-slate-800 px-3.5 py-2.5 bg-slate-50 rounded-lg border border-slate-200/90 leading-relaxed font-medium">
                        {permit.workContent}
                      </p>
                    </div>

                    {/* 伴随危险作业 */}
                    <div>
                      <div className="text-[11px] font-semibold text-slate-500 mb-1.5">存在以下伴随危险作业</div>
                      <div className="flex flex-wrap gap-2">
                        {permit.specialOperations.gasCutting && (
                          <span className="px-2.5 py-1 rounded-md bg-orange-50 text-orange-700 border border-orange-200 text-xs font-bold">
                            气割明火作业
                          </span>
                        )}
                        {permit.specialOperations.manualArcWelding && (
                          <span className="px-2.5 py-1 rounded-md bg-amber-50 text-amber-700 border border-amber-200 text-xs font-bold">
                            手工电弧焊
                          </span>
                        )}
                        {permit.specialOperations.co2Welding && (
                          <span className="px-2.5 py-1 rounded-md bg-blue-50 text-blue-700 border border-blue-200 text-xs font-bold">
                            CO₂气体保护焊
                          </span>
                        )}
                        {permit.specialOperations.argonArcWelding && (
                          <span className="px-2.5 py-1 rounded-md bg-cyan-50 text-cyan-700 border border-cyan-200 text-xs font-bold">
                            氩弧焊作业
                          </span>
                        )}
                        {permit.specialOperations.coating && (
                          <span className="px-2.5 py-1 rounded-md bg-purple-50 text-purple-700 border border-purple-200 text-xs font-bold">
                            涂装作业 (高危)
                          </span>
                        )}
                        {!Object.values(permit.specialOperations).some(Boolean) && (
                          <span className="px-2.5 py-1 rounded-md bg-slate-100 text-slate-600 border border-slate-200 text-xs">
                            无特定伴随危险作业（常规受限空间作业）
                          </span>
                        )}
                      </div>
                    </div>

                    {/* 危险有害因素辨识 */}
                    <div className="pt-3 border-t border-slate-100 space-y-2.5">
                      <div className="text-[11px] font-semibold text-slate-500">危险有害因素辨识</div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {hazardList.map(item => (
                          <div
                            key={item.key}
                            className={`px-2.5 py-1.5 rounded-lg border flex items-center gap-1.5 text-[11px] ${
                              item.checked
                                ? 'bg-amber-50/90 border-amber-300 text-amber-950 font-bold'
                                : 'bg-slate-50/60 border-slate-200/80 text-slate-400'
                            }`}
                          >
                            {item.checked ? (
                              <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                            ) : (
                              <span className="w-3.5 h-3.5 rounded-full border border-slate-300 shrink-0 inline-block" />
                            )}
                            <span className="truncate">{item.label}</span>
                          </div>
                        ))}
                      </div>
                      {permit.hazardIdentification.otherHazards && (
                        <div className="px-3 py-2 rounded-lg bg-amber-50/50 border border-amber-200/80 text-[11px] text-amber-950">
                          <span className="font-bold text-amber-800">其他危险因素：</span>
                          <span>{permit.hazardIdentification.otherHazards}</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* 独立标签：操作人员基本信息 */}
          {activeTab === 'personnel' && (
            <div className="space-y-4">
              <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
                <div className="px-4 py-3 bg-slate-50/80 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-slate-800 flex items-center gap-1.5">
                    <HardHat className="w-4 h-4 text-amber-500" />
                    <span>操作人员</span>
                  </span>
                  <span className="px-2 py-0.5 rounded bg-white text-slate-700 border border-slate-200 text-[11px] font-mono">
                    共 <strong className="text-slate-900">{workerPresenceList.length}</strong> 人
                  </span>
                </div>

                <div className="p-4">
                  {workerPresenceList.length === 0 ? (
                    <div className="py-4 px-3 text-center text-[11px] text-slate-400 bg-slate-50/50 rounded-lg border border-dashed border-slate-200">
                      暂无操作人员信息
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {workerPresenceList.map(worker => (
                        <div
                          key={(worker.name || 'slot') + worker.slotIndex}
                          className="rounded-lg p-3 border bg-white border-slate-200 hover:border-slate-300 transition-colors"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div
                              className={`w-8 h-8 rounded-full ${worker.avatarBg} text-white flex items-center justify-center text-xs font-bold shrink-0`}
                            >
                              {worker.avatarText}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span
                                  className={`text-xs font-bold truncate ${
                                    worker.name ? 'text-slate-900' : 'text-slate-400 italic'
                                  }`}
                                >
                                  {worker.name || '待登记人员'}
                                </span>
                                {worker.role && (
                                  <span className="text-[10px] px-1.5 py-0.2 bg-slate-100 text-slate-600 border border-slate-200 rounded font-medium shrink-0">
                                    {worker.role}
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-500 truncate mt-0.5">
                                {worker.department}
                              </div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* 模块 2: 专职气体多点检测台账 + 8项法定安全防护措施核验 */}
          {activeTab === 'gas' && (() => {
            const safetyItems = [
              { key: 'instrumentReliable' as const, label: '1. 测定用仪器准确可靠性' },
              { key: 'gasDustQualified' as const, label: '2. 气体及粉尘检测合格' },
              { key: 'ventilationGood' as const, label: '3. 通风设备、通风排气良好' },
              { key: 'hatchBoardHung' as const, label: '4. 施工舱口挂牌警示' },
              { key: 'lightingElectricityGood' as const, label: '5. 照明设施、用电完好 (36V)' },
              { key: 'ppeProvided' as const, label: '6. 配备个人防护及防毒用具' },
              { key: 'toolsIntact' as const, label: '7. 施工工具完好 (卡箍紧固)' },
              { key: 'guardianInPlace' as const, label: '8. 监护到位 (一舱一人专职)' }
            ];
            const passedSafetyCount = safetyItems.filter(item => permit.safetyMeasures[item.key]).length;
            const maxLelLimit = permit.specialOperations.coating
              ? 10.0
              : permit.specialOperations.gasCutting ||
                  permit.specialOperations.manualArcWelding ||
                  permit.specialOperations.argonArcWelding ||
                  permit.specialOperations.co2Welding
                ? 1.0
                : 5.0;

            return (
              <div className="space-y-4">
                <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
                  <div className="px-4 py-3 bg-slate-50/80 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Activity className="w-4 h-4 text-blue-600 shrink-0" />
                      <h4 className="text-xs font-bold text-slate-800">
                        【专职气体检测环节】多测点气体检测报告与2小时动态复测台账
                      </h4>
                    </div>
                  </div>

                  <div className="p-4">
                    <div className="overflow-x-auto rounded-lg border border-slate-200">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead>
                          <tr className="bg-slate-100/80 text-slate-600 border-b border-slate-200 text-[11px]">
                            <th className="py-2.5 px-2.5 w-9 text-center font-semibold">#</th>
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
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-[11px]">
                          {permit.gasChecks.length === 0 ? (
                            <tr>
                              <td colSpan={9} className="py-8 px-4 text-center text-amber-700 bg-amber-50/40">
                                当前为「委派专职检测员现场采样」待测状态，暂未录入初始多点检测数据。请前往「气体检测管理」完成检测录入。
                              </td>
                            </tr>
                          ) : (
                            permit.gasChecks.map((gc, idx) => {
                              const o2Bad = gc.o2Percent < 19.5 || gc.o2Percent > 23.5;
                              const lelBad = gc.combustibleGasLel > maxLelLimit;
                              const h2sBad = gc.h2sPpm > 6.0;
                              const coBad = gc.coPpm > 15.0;

                              return (
                                <tr
                                  key={gc.id}
                                  className={`transition-colors ${
                                    gc.conclusion === 'unqualified'
                                      ? 'bg-red-50/40 hover:bg-red-50/70'
                                      : 'hover:bg-slate-50/70'
                                  }`}
                                >
                                  <td className="py-2.5 px-2.5 text-center font-mono text-slate-400 font-semibold">
                                    {idx + 1}
                                  </td>
                                  <td className="py-2.5 px-2.5 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                                    {gc.testTime}
                                  </td>
                                  <td className="py-2.5 px-2.5 font-semibold text-slate-800 max-w-[200px]">
                                    <div className="truncate" title={gc.cabinName}>
                                      {gc.cabinName}
                                    </div>
                                  </td>
                                  <td className={`py-2.5 px-2 text-center font-mono tabular-nums font-bold bg-cyan-50/35 border-x border-cyan-100/80 whitespace-nowrap ${o2Bad ? 'text-red-600' : 'text-cyan-800'}`}>
                                    {gc.o2Percent}%
                                  </td>
                                  <td className={`py-2.5 px-2 text-center font-mono tabular-nums font-bold bg-blue-50/35 border-r border-blue-100/80 whitespace-nowrap ${lelBad ? 'text-red-600' : 'text-blue-800'}`}>
                                    {gc.combustibleGasLel}%
                                  </td>
                                  <td className={`py-2.5 px-2 text-center font-mono tabular-nums font-bold bg-emerald-50/35 border-r border-emerald-100/80 whitespace-nowrap ${h2sBad ? 'text-red-600' : 'text-emerald-800'}`}>
                                    {gc.h2sPpm}
                                  </td>
                                  <td className={`py-2.5 px-2 text-center font-mono tabular-nums font-bold bg-amber-50/35 border-r border-amber-100/80 whitespace-nowrap ${coBad ? 'text-red-600' : 'text-amber-800'}`}>
                                    {gc.coPpm}
                                  </td>
                                  <td className="py-2.5 px-2.5 text-center whitespace-nowrap">
                                    {gc.conclusion === 'qualified' ? (
                                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                        合格
                                      </span>
                                    ) : (
                                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-red-50 text-red-700 border border-red-200">
                                        不合格
                                      </span>
                                    )}
                                  </td>
                                  <td className="py-2.5 px-2.5 text-slate-700 font-medium whitespace-nowrap">
                                    {gc.testerName}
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

                {/* 8项法定安全防护措施核验状态 */}
                <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
                  <div className="px-4 py-3 bg-slate-50/80 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                      <h4 className="text-xs font-bold text-slate-800">8项法定安全防护措施核验状态</h4>
                    </div>
                    <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold font-mono border ${
                      passedSafetyCount === safetyItems.length
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-amber-50 text-amber-700 border-amber-200'
                    }`}>
                      已落实 {passedSafetyCount} / {safetyItems.length} 项
                    </span>
                  </div>

                  <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    {safetyItems.map(item => {
                      const isOk = permit.safetyMeasures[item.key];
                      return (
                        <div
                          key={item.key}
                          className={`px-3 py-2.5 rounded-lg border flex items-center justify-between gap-2 ${
                            isOk
                              ? 'bg-emerald-50/50 border-emerald-200/90 text-emerald-900'
                              : 'bg-red-50/60 border-red-200/90 text-red-800'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            {isOk ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                            ) : (
                              <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                            )}
                            <span className="font-medium truncate">{item.label}</span>
                          </div>
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold shrink-0 border ${
                            isOk
                              ? 'bg-emerald-100/80 text-emerald-700 border-emerald-200'
                              : 'bg-red-100 text-red-700 border-red-200'
                          }`}>
                            {isOk ? '已落实' : '未落实'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })()}

          {/* 模块 3: 逐级合规审批记录 / 审批历史记录 */}
          {activeTab === 'approval' &&
            (showApprovalHistoryMode || approvalTabLabel === '审批历史记录' ? (
              <div className="space-y-4 text-xs">
                {(() => {
                  const historyItems = getPermitApprovalHistory(permit);
                  const currentSteps = permit.approvalSteps || [];
                  const pendingSteps =
                    permit.status === 'pending_approval'
                      ? currentSteps.filter(s => s.status === 'pending')
                      : [];
                  const approvedCount = historyItems.filter(h => h.action === 'approved').length;
                  const rejectedCount = historyItems.filter(h => h.action === 'rejected').length;
                  const resubmitCount = historyItems.filter(h => h.action === 'resubmitted').length;
                  const pendingApprovalCount = pendingSteps.filter(s => s.stepType !== 'cc').length;
                  const hasMultiRounds = historyItems.some(h => (h.round || 1) > 1);

                  return (
                    <>
                      {/* 顶部审批汇总栏 */}
                      <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-slate-900">审批历史记录</span>
                          <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-600">
                            共 {historyItems.length} 条记录
                          </span>
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-700">
                            已通过 {approvedCount}
                          </span>
                          {rejectedCount > 0 && (
                            <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-red-50 border border-red-200 text-red-700">
                              已驳回 {rejectedCount}
                            </span>
                          )}
                          {resubmitCount > 0 && (
                            <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-700">
                              修改重提 {resubmitCount}
                            </span>
                          )}
                          {pendingApprovalCount > 0 && (
                            <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-600">
                              待审批 {pendingApprovalCount}
                            </span>
                          )}
                        </div>

                        <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-3">
                          <span>
                            申请人：<strong className="text-slate-800">{permit.applicant}</strong>
                          </span>
                          <span className="font-mono flex items-center gap-1">
                            <Clock className="w-3 h-3 text-slate-400" />
                            <span>首次提交：{(permit.createdAt || permit.applyDate).slice(0, 16)}</span>
                          </span>
                        </div>
                      </div>

                      {/* 审批往来全过程历史卡片列表（覆盖草稿、提交、同意、驳回、撤回、拒绝、转审、加签、报验、退回、验收、作废/中止） */}
                      <div className="space-y-3">
                        {historyItems.map((item, idx) => {
                          const actionType = item.action;
                          const actionBadgeMap: Record<string, { label: string; card: string; numBg: string; pill: string }> = {
                            draft_saved: {
                              label: '保存草稿',
                              card: 'bg-slate-50/70 border-slate-300',
                              numBg: 'w-5 bg-slate-500 text-white',
                              pill: 'bg-slate-100 text-slate-700 border-slate-300'
                            },
                            submitted: {
                              label: '已提交',
                              card: 'bg-white border-blue-200',
                              numBg: 'w-5 bg-blue-600 text-white',
                              pill: 'bg-blue-50 text-blue-700 border-blue-200'
                            },
                            resubmitted: {
                              label: '修改重提',
                              card: 'bg-amber-50/35 border-amber-300',
                              numBg: 'w-5 bg-amber-500 text-white',
                              pill: 'bg-amber-100 text-amber-800 border-amber-300'
                            },
                            approved: {
                              label: '已通过',
                              card: 'bg-white border-emerald-200',
                              numBg: 'w-5 bg-emerald-600 text-white',
                              pill: 'bg-emerald-100 text-emerald-700 border-emerald-300'
                            },
                            rejected: {
                              label: '已驳回',
                              card: 'bg-orange-50/70 border-orange-300 shadow-2xs',
                              numBg: 'w-5 bg-orange-600 text-white',
                              pill: 'bg-orange-100 text-orange-800 border-orange-300'
                            },
                            withdrawn: {
                              label: '已撤回',
                              card: 'bg-sky-50/60 border-sky-300',
                              numBg: 'w-5 bg-sky-600 text-white',
                              pill: 'bg-sky-100 text-sky-800 border-sky-300'
                            },
                            transferred: {
                              label: '已转审',
                              card: 'bg-indigo-50/50 border-indigo-200',
                              numBg: 'w-5 bg-indigo-600 text-white',
                              pill: 'bg-indigo-100 text-indigo-800 border-indigo-300'
                            },
                            countersigned: {
                              label: '已加签',
                              card: 'bg-violet-50/50 border-violet-200',
                              numBg: 'w-5 bg-violet-600 text-white',
                              pill: 'bg-violet-100 text-violet-800 border-violet-300'
                            },
                            refused: {
                              label: '已拒绝（终结）',
                              card: 'bg-red-50/80 border-red-300 shadow-2xs',
                              numBg: 'w-5 bg-red-600 text-white',
                              pill: 'bg-red-100 text-red-800 border-red-300'
                            },
                            reported_completion: {
                              label: '确认验收',
                              card: 'bg-indigo-50/40 border-indigo-200',
                              numBg: 'w-5 bg-indigo-600 text-white',
                              pill: 'bg-indigo-100 text-indigo-800 border-indigo-300'
                            },
                            withdrawn_acceptance: {
                              label: '撤回验收',
                              card: 'bg-sky-50/50 border-sky-200',
                              numBg: 'w-5 bg-sky-600 text-white',
                              pill: 'bg-sky-100 text-sky-800 border-sky-300'
                            },
                            acceptance_returned: {
                              label: '验收退回',
                              card: 'bg-amber-50/60 border-amber-300',
                              numBg: 'w-5 bg-amber-600 text-white',
                              pill: 'bg-amber-100 text-amber-800 border-amber-300'
                            },
                            accepted: {
                              label: '确认验收',
                              card: 'bg-teal-50/60 border-teal-300',
                              numBg: 'w-5 bg-teal-600 text-white',
                              pill: 'bg-teal-100 text-teal-800 border-teal-300'
                            },
                            cancelled: {
                              label: '已作废',
                              card: 'bg-zinc-100/80 border-zinc-300',
                              numBg: 'w-5 bg-zinc-600 text-white',
                              pill: 'bg-zinc-200 text-zinc-800 border-zinc-300'
                            },
                            forced_stop: {
                              label: '中止',
                              card: 'bg-red-50/75 border-red-300',
                              numBg: 'w-5 bg-red-700 text-white',
                              pill: 'bg-red-100 text-red-800 border-red-300'
                            },
                            cc: {
                              label: '已抄送',
                              card: 'bg-cyan-50/50 border-cyan-200',
                              numBg: 'px-1.5 bg-cyan-600 text-white text-[10px]',
                              pill: 'bg-cyan-100 text-cyan-800 border-cyan-300'
                            }
                          };
                          const styleCfg = actionBadgeMap[actionType] || actionBadgeMap.submitted;
                          const isCc = actionType === 'cc';
                          const isNegativeNotice =
                            actionType === 'rejected' ||
                            actionType === 'refused' ||
                            actionType === 'forced_stop' ||
                            actionType === 'cancelled' ||
                            actionType === 'acceptance_returned';

                          return (
                            <div
                              key={item.id || `${item.roleName}-${idx}`}
                              className={`p-4 rounded-xl border space-y-2.5 transition-colors ${styleCfg.card}`}
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200/70">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span
                                    className={`h-5 rounded-full text-[11px] font-bold font-mono flex items-center justify-center shrink-0 ${styleCfg.numBg}`}
                                  >
                                    {isCc ? '抄送' : idx + 1}
                                  </span>
                                  <span className="font-bold text-slate-900 text-xs">{item.roleName}</span>
                                  {hasMultiRounds && item.round && (
                                    <span className="px-1.5 py-0.2 rounded text-[10px] font-semibold bg-slate-100 text-slate-600 border border-slate-200">
                                      第{item.round}轮
                                    </span>
                                  )}
                                </div>

                                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold border ${styleCfg.pill}`}>
                                  {isNegativeNotice ? (
                                    <Ban className="w-3 h-3" />
                                  ) : actionType === 'approved' || actionType === 'accepted' || isCc ? (
                                    <Check className="w-3 h-3" />
                                  ) : actionType === 'resubmitted' || actionType === 'withdrawn' || actionType === 'withdrawn_acceptance' ? (
                                    <RotateCcw className="w-3 h-3" />
                                  ) : (
                                    <FileCheck2 className="w-3 h-3" />
                                  )}
                                  <span>{styleCfg.label}</span>
                                </span>
                              </div>

                              <div className="space-y-2">
                                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                                  <span className="flex items-center gap-1.5 flex-wrap">
                                    <span>操作人：<strong className="text-slate-900">{item.operatorName || permit.applicant}</strong></span>
                                    {item.operatorEmpCode && (
                                      <span className="font-mono text-[10px] px-1.5 py-0.2 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                                        {item.operatorEmpCode}
                                      </span>
                                    )}
                                    {item.operatorUsername && (
                                      <span className="font-mono text-[10px] text-slate-400">
                                        @{item.operatorUsername}
                                      </span>
                                    )}
                                  </span>
                                  <span className="font-mono text-slate-500 flex items-center gap-1">
                                    <Clock className="w-3 h-3" />
                                    记录时间：{item.time || '-'}
                                  </span>
                                </div>

                                {item.rejectReason ? (
                                  <div className="p-3 bg-white rounded-lg border border-red-200 space-y-1">
                                    <div className="text-[11px] font-bold text-red-700 flex items-center gap-1">
                                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                      <span>原因 / 整改与中止说明</span>
                                    </div>
                                    <p className="text-xs text-red-900 font-medium leading-relaxed whitespace-pre-wrap break-words">
                                      {item.rejectReason}
                                    </p>
                                    {item.comment && item.comment !== item.rejectReason && (
                                      <p className="text-[11px] text-red-700 pt-1 border-t border-red-100 whitespace-pre-wrap break-words">
                                        备注：{item.comment}
                                      </p>
                                    )}
                                  </div>
                                ) : (
                                  <div className="text-xs text-slate-700 leading-relaxed whitespace-pre-wrap break-words">
                                    说明：{item.comment || styleCfg.label}
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })}

                        {/* 若仍在审批流程中，补充展示后续尚未签批的节点及实名授权人池 */}
                        {pendingSteps.map((step, pIdx) => {
                          const isCc = step.stepType === 'cc';
                          const displayIndex = historyItems.length + pIdx + 1;
                          const pool = resolveStepApproverPool(permit, step);
                          const directList = pool.authorized.filter(c => !c.isAdminFallback);
                          const displayList = directList.length > 0 ? directList : pool.authorized;
                          return (
                            <div
                              key={`pending-${step.roleName}-${pIdx}`}
                              className={`p-4 rounded-xl border space-y-2.5 transition-colors ${
                                isCc
                                  ? 'bg-slate-50/70 border-dashed border-cyan-200'
                                  : 'bg-slate-50/70 border-slate-200'
                              }`}
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200/70">
                                <div className="flex items-center gap-2">
                                  <span
                                    className={`h-5 rounded-full text-[11px] font-bold font-mono flex items-center justify-center shrink-0 ${
                                      isCc
                                        ? 'px-1.5 bg-slate-300 text-slate-700 text-[10px]'
                                        : 'w-5 bg-slate-300 text-slate-700'
                                    }`}
                                  >
                                    {isCc ? '抄送' : displayIndex}
                                  </span>
                                  <span className="font-bold text-slate-900 text-xs">{step.roleName}</span>
                                </div>
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-slate-100 text-slate-600 border border-slate-300">
                                  <Clock className="w-3 h-3" />
                                  <span>{isCc ? '待抄送' : '未审批'}</span>
                                </span>
                              </div>
                              <div className="space-y-1.5 text-[11px] text-slate-500">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="flex items-center gap-1.5 flex-wrap">
                                    <span>{isCc ? '拟抄送实名人员：' : '本节点授权审批人：'}</span>
                                    {displayList.length > 0 ? (
                                      displayList.map(c => (
                                        <span
                                          key={c.empId}
                                          className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded bg-white border border-slate-200 text-slate-700 font-semibold text-[10px]"
                                          title={`账号 ${c.userName} · ${c.deptName}`}
                                        >
                                          <span>{c.empName}</span>
                                          <span className="font-mono text-slate-400 text-[9px]">{c.empCode}</span>
                                        </span>
                                      ))
                                    ) : (
                                      <span className="text-amber-700 font-medium">暂无可用实名授权人员</span>
                                    )}
                                  </span>
                                  <span className="font-mono">{isCc ? '抄送时间：-' : '审批时间：未审批'}</span>
                                </div>
                                {pool.excludedSelfConflict.length > 0 && (
                                  <div className="text-[10px] text-orange-700 font-medium">
                                    同人回避排除：{pool.excludedSelfConflict.map(c => `${c.empName}(${c.empCode})`).join('、')}
                                  </div>
                                )}
                                <div>
                                  {isCc
                                    ? '抄送说明：审批通过后系统将自动抄送以上实名人员知会，无需签批'
                                    : '审批意见：暂未审批，无审批意见'}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </>
                  );
                })()}
              </div>
            ) : (
              <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3 shadow-2xs">
                <h4 className="text-xs font-bold text-slate-800 flex items-center justify-between border-b border-slate-100 pb-2">
                  <div className="flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-indigo-600" />
                    <span>
                      审批表逐级会签流转记录 ({permit.level === 'level_1' ? '一级有限空间 4级审批' : '二级有限空间 1级审批 + 抄送第二审批人'})
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-500">
                    {permit.level === 'level_1'
                      ? '按岗位流转 · 签批时自动落人并记录实名签章'
                      : '首级审批通过后自动抄送知会，无需二次签批'}
                  </span>
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {permit.approvalSteps.map((step, idx) => {
                    const isCc = step.stepType === 'cc';
                    const isCurrentPending =
                      !isCc &&
                      step.status === 'pending' &&
                      (idx === 0 || permit.approvalSteps[idx - 1].status === 'approved');
                    const stepGate =
                      !isCc && step.status === 'pending'
                        ? canApprovePermitStep(permit, idx)
                        : {
                            allowed: true,
                            status: 'qualified' as const,
                            shortLabel: '检测达标 · 可审批',
                            reason: undefined
                          };

                    if (isCc) {
                      const isSent = step.status === 'approved';
                      return (
                        <div
                          key={idx}
                          className={`p-3 rounded-lg border text-xs space-y-2 transition-all ${
                            isSent
                              ? 'bg-cyan-50/60 border-cyan-300 shadow-2xs'
                              : 'bg-slate-50/80 border-dashed border-cyan-300/80'
                          }`}
                        >
                          <div className="flex justify-between items-start gap-1">
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="px-1.5 py-0.2 rounded text-[10px] font-bold bg-cyan-600 text-white shrink-0">
                                  抄送
                                </span>
                                <span className="font-bold text-slate-900 truncate">{step.roleName}</span>
                              </div>
                              {isSent && step.approverName && (
                                <div className="text-slate-700 text-[11px] font-semibold mt-1 flex items-center gap-1">
                                  <UserCheck className="w-3 h-3 text-cyan-600 shrink-0" />
                                  <span className="truncate">抄送对象：{step.approverName}</span>
                                </div>
                              )}
                            </div>
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0 border ${
                                isSent
                                  ? 'bg-cyan-100 text-cyan-800 border-cyan-300'
                                  : 'bg-slate-100 text-slate-600 border-slate-300'
                              }`}
                            >
                              {isSent ? '已抄送' : '待抄送'}
                            </span>
                          </div>

                          <div className="text-[11px] text-slate-600 bg-white/80 px-2.5 py-1.5 rounded border border-cyan-200/70">
                            {isSent
                              ? (step.comment || `审批已通过，系统已自动抄送${step.roleName}知会。`)
                              : '审批通过后自动抄送知会，无需签批'}
                          </div>

                          {step.time && (
                            <div className="text-[10px] text-slate-400 font-mono flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              <span>抄送时间：{step.time}</span>
                            </div>
                          )}
                        </div>
                      );
                    }

                    return (
                      <div 
                        key={idx}
                        className={`p-3 rounded-lg border text-xs space-y-2 transition-all ${
                          step.status === 'approved' 
                            ? 'bg-emerald-50/60 border-emerald-300 shadow-2xs' 
                            : step.status === 'rejected'
                              ? 'bg-red-50/80 border-red-300 shadow-2xs'
                              : !isReadOnly && isCurrentPending
                                ? 'bg-blue-50/70 border-blue-400 shadow-2xs ring-1 ring-blue-300'
                                : 'bg-slate-50 border-slate-200'
                        }`}
                      >
                        <div className="flex justify-between items-start gap-1">
                          <div className="min-w-0">
                            <span className="font-bold text-slate-900 block">{step.roleName}</span>
                            {(step.status === 'approved' || step.status === 'rejected') && (
                              <div className="text-slate-700 text-[11px] font-semibold mt-1 flex items-center gap-1">
                                <UserCheck className="w-3 h-3 text-emerald-600 shrink-0" />
                                <span className="truncate">实签：{step.approverName || '岗位授权人'}</span>
                              </div>
                            )}
                          </div>
                          <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                            step.status === 'approved' 
                              ? 'bg-emerald-100 text-emerald-800 border border-emerald-300' 
                              : step.status === 'rejected'
                                ? 'bg-red-100 text-red-800 border border-red-300'
                                : 'bg-amber-50 text-amber-700 border border-amber-200'
                          }`}>
                            {step.status === 'approved' ? '已核验同意' : step.status === 'rejected' ? '已驳回整改' : '未审批'}
                          </span>
                        </div>

                        {step.status === 'pending' && (
                          <div className="pt-2 border-t border-slate-200/80 space-y-1.5 text-[11px]">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-slate-400 shrink-0">审批人</span>
                              <span className="text-slate-500 font-medium truncate">
                                {step.approverName || '暂未签批'}
                              </span>
                            </div>
                            <div className="text-slate-400 bg-white/70 px-2 py-1.5 rounded border border-dashed border-slate-200">
                              暂未审批，无审批意见
                            </div>
                            <div className="text-[10px] text-slate-400 font-mono flex items-center gap-1">
                              <Clock className="w-3 h-3 shrink-0" />
                              <span>审批时间：未审批</span>
                            </div>
                          </div>
                        )}

                        {step.status === 'approved' && step.checkedItems && step.checkedItems.length > 0 && (
                          <div className="text-[10px] text-emerald-700 font-medium bg-emerald-100/60 px-1.5 py-0.5 rounded flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
                            <span>已核验勾选 {step.checkedItems.length} 项法定要点</span>
                          </div>
                        )}

                        {step.comment && (
                          <div className="text-[11px] text-slate-700 bg-white/80 p-1.5 rounded border border-slate-200/80 italic">
                            “{step.comment}”
                          </div>
                        )}

                        {step.rejectReason && (
                          <div className="text-[11px] text-red-700 bg-red-100/80 p-1.5 rounded border border-red-200">
                            整改原因：{step.rejectReason}
                          </div>
                        )}

                        {step.time && (
                          <div className="text-[10px] text-slate-400 font-mono flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            <span>{step.time}</span>
                          </div>
                        )}

                        {!isReadOnly && (step.status === 'pending' || step.status === 'rejected') && (() => {
                          const nodeAuth = evaluateUserStepApprovalAuth(permit, idx, currentUser || activeUser);
                          const canClick = stepGate.allowed && (step.status === 'rejected' || nodeAuth.canApprove);
                          return (
                            <div className="pt-1 border-t border-slate-200/60 flex justify-end">
                              <button
                                type="button"
                                disabled={!canClick}
                                onClick={() => {
                                  if (canClick) {
                                    handleOpenStepApproval(idx);
                                  }
                                }}
                                title={canClick ? undefined : (nodeAuth.reason || stepGate.reason)}
                                className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed text-white rounded font-bold text-[11px] transition-colors cursor-pointer flex items-center gap-1 shadow-2xs"
                              >
                                <FileSignature className="w-3 h-3" />
                                <span>
                                  {!stepGate.allowed
                                    ? stepGate.shortLabel
                                    : !nodeAuth.canApprove && step.status === 'pending'
                                      ? nodeAuth.badgeLabel
                                      : step.status === 'rejected'
                                        ? '重新审核'
                                        : '审核此节点'}
                                </span>
                              </button>
                            </div>
                          );
                        })()}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}

          {/* 模块 4: 完工验收 */}
          {activeTab === 'closure' && (
          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3 shadow-2xs">
              <div className="flex items-center justify-between text-xs font-bold text-slate-900 border-b border-slate-100 pb-2">
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>完工验收与闭环归档</span>
                </span>
                <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${stateMeta.badgeClass}`}>
                  {stateMeta.label}
                </span>
              </div>

              {permit.completionReport && (
                <div className="p-3 bg-indigo-50/70 border border-indigo-200 rounded-xl text-xs space-y-1">
                  <div className="flex items-center justify-between font-bold text-indigo-900">
                    <span>发起人确认验收记录</span>
                    <span className="font-mono text-[11px] text-indigo-700">{permit.completionReport.reportTime}</span>
                  </div>
                  <div className="text-indigo-800">报验提交人：{permit.completionReport.reporterName}</div>
                  {permit.completionReport.note && (
                    <div className="text-indigo-900 bg-white/70 px-2.5 py-1.5 rounded border border-indigo-200/70">
                      {permit.completionReport.note}
                    </div>
                  )}
                </div>
              )}

              {permit.acceptanceReturnReason && canonicalState === 'working' && (
                <div className="p-3 bg-orange-50 border border-orange-200 rounded-xl text-xs text-orange-900">
                  <span className="font-bold">最近一次验收退回说明：</span>
                  <span>{permit.acceptanceReturnReason}</span>
                </div>
              )}

              {permit.closeConfirmation ? (
                <div className="bg-teal-50/70 p-4 rounded-xl border border-teal-200 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div>
                    <span className="text-slate-500 block text-[11px] mb-1">验收时间</span>
                    <span className="font-mono font-bold text-slate-900 text-sm">
                      {permit.closeConfirmation.confirmTime}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[11px] mb-1">验收人</span>
                    <span className="font-bold text-slate-900 text-sm">
                      {permit.closeConfirmation.confirmerName}
                    </span>
                  </div>
                  <div className="sm:col-span-2 pt-2 border-t border-teal-200/70 text-[11px] text-teal-900 font-medium">
                    归档凭证：{permit.closeConfirmation.archiveType} · {permit.closeConfirmation.signatureText}
                  </div>
                </div>
              ) : canonicalState === 'cancelled' ? (
                <div className="p-6 text-center text-slate-500 bg-slate-50 rounded-xl border border-dashed border-slate-300 space-y-2">
                  <Ban className="w-7 h-7 text-slate-400 mx-auto" />
                  <div className="text-xs font-bold text-slate-700">
                    单据处于「{stateMeta.label}」终态，不进入完工验收闭环
                  </div>
                  {permit.cancellationInfo?.reason && (
                    <div className="text-[11px] text-slate-600 max-w-md mx-auto">
                      原因：{permit.cancellationInfo.reason}
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-6 text-center text-slate-500 bg-slate-50 rounded-xl border border-dashed border-slate-300 space-y-3">
                  <ShieldCheck className="w-7 h-7 text-slate-400 mx-auto" />
                  <div className="text-xs font-semibold text-slate-600">
                    {canonicalState === 'pending_acceptance'
                      ? '已提交确认验收，等待验收人核验现场后执行“确认验收”或“验收退回”'
                      : '暂未完成完工验收'}
                  </div>
                  {!isReadOnly && canExecutePermitAction(permit, 'confirm_acceptance', rolePerspective).allowed && (
                    <button
                      type="button"
                      onClick={() => {
                        setCloseActionMode('accept');
                        setCloseError('');
                        setShowCloseModal(true);
                      }}
                      className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-lg transition-colors cursor-pointer inline-flex items-center gap-1.5 shadow-2xs"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>确认验收</span>
                    </button>
                  )}
                </div>
              )}
          </div>
          )}
        </div>

        {/* 底部业务流转按钮 */}
        <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-col gap-2 shrink-0">
          {detailActionError && (
            <div className="px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs font-semibold flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 shrink-0 text-red-600" />
              <span>{detailActionError}</span>
            </div>
          )}

          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="text-[11px] text-slate-500 flex-1 min-w-[220px]">
              {isReadOnly ? (
                <span className="text-slate-600 font-semibold flex items-center gap-1">
                  <Info className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                  <span>
                    {enableDetailLifecycleActions
                      ? `${stateMeta.label}：${stateMeta.constraintText}`
                      : `当前为详情只读视图（${stateMeta.label}）：${stateMeta.constraintText}`}
                  </span>
                </span>
              ) : (
                <span>
                  {stateMeta.label}：{stateMeta.constraintText}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
              {!isReadOnly && (
                <>
                  {/* 审批中 -> 审批方签署 / 驳回 */}
                  {canonicalState === 'pending_approval' && canExecutePermitAction(permit, 'approve', rolePerspective).visible && (() => {
                    const targetIdx = firstPendingStepIndex >= 0 ? firstPendingStepIndex : 0;
                    const footerGate = canApprovePermitStep(permit, targetIdx);
                    return (
                      <button
                        type="button"
                        onClick={() => setApprovingStepIndex(targetIdx)}
                        title={footerGate.allowed ? '执行同意或驳回' : footerGate.reason}
                        className="px-4 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-xs transition-colors cursor-pointer flex items-center gap-1.5"
                      >
                        <FileSignature className="w-3.5 h-3.5" />
                        <span>
                          {firstPendingStepIndex >= 0
                            ? `审批处理：${permit.approvalSteps[firstPendingStepIndex]?.roleName}`
                            : '审批处理'}
                        </span>
                      </button>
                    );
                  })()}

                  {/* 待验收 -> 确认验收（单按钮，与已验收状态的撤回验收互换，无切换开关） */}
                  {canonicalState === 'pending_acceptance' && canExecutePermitAction(permit, 'confirm_acceptance', rolePerspective).allowed && (
                    <button
                      type="button"
                      onClick={() => {
                        setCloseActionMode('accept');
                        setCloseError('');
                        setShowCloseModal(true);
                      }}
                      className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 shadow-2xs"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>确认验收</span>
                    </button>
                  )}
                </>
              )}

              {/* 已验收 · 验收方：撤回验收（与待验收状态的确认验收互换显示） */}
              {(!isReadOnly || enableDetailLifecycleActions) &&
                canonicalState === 'completed' &&
                canExecutePermitAction(permit, 'withdraw_acceptance', rolePerspective).allowed && (
                <button
                  type="button"
                  onClick={() => {
                    setDetailActionError('');
                    setDetailTransitionInput('');
                    setDetailTransitionError('');
                    setDetailTransitionDialog({ type: 'withdraw_acceptance' });
                  }}
                  className="px-4 py-2 text-xs font-bold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-300 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>撤回验收</span>
                </button>
              )}

              {/* 详情页生命周期操作按钮：撤回 / 申请作废 / 作废 / 重新提交 */}
              {(!isReadOnly || enableDetailLifecycleActions) && (
                <>
                  {/* 审批中 · 发起人：撤回（有条件） */}
                  {canonicalState === 'pending_approval' &&
                    canExecutePermitAction(permit, 'withdraw', rolePerspective).visible && (() => {
                      const withdrawPerm = canExecutePermitAction(permit, 'withdraw', rolePerspective);
                      return (
                        <button
                          type="button"
                          disabled={!withdrawPerm.allowed}
                          onClick={() => {
                            if (withdrawPerm.allowed) {
                              setDetailActionError('');
                              setDetailTransitionInput('');
                              setDetailTransitionError('');
                              setDetailTransitionDialog({ type: 'withdraw_pending' });
                            }
                          }}
                          title={withdrawPerm.reason || '节点未审批前可主动撤回'}
                          className="px-4 py-2 text-xs font-bold text-sky-700 bg-sky-50 hover:bg-sky-100 disabled:bg-slate-100 disabled:text-slate-400 disabled:border-slate-200 disabled:cursor-not-allowed border border-sky-200 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5"
                        >
                          <Undo2 className="w-3.5 h-3.5" />
                          <span>{withdrawPerm.allowed ? '撤回' : '禁止撤回'}</span>
                        </button>
                      );
                    })()}

                  {/* 已通过 · 发起人：申请作废 */}
                  {canonicalState === 'working' &&
                    canExecutePermitAction(permit, 'apply_cancel', rolePerspective).allowed && (
                    <button
                      type="button"
                      onClick={() => {
                        setDetailActionError('');
                        setDetailTransitionInput('');
                        setDetailTransitionError('');
                        setDetailTransitionDialog({
                          type: 'cancel_permit',
                          requireReason: true,
                          title: '申请作废作业票'
                        });
                      }}
                      className="px-4 py-2 text-xs font-bold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5"
                      title="在已通过状态申请作废必须填写作废原因"
                    >
                      <Ban className="w-3.5 h-3.5" />
                      <span>申请作废</span>
                    </button>
                  )}

                  {/* 已驳回/已撤回 · 发起人：作废 */}
                  {(canonicalState === 'rejected' || canonicalState === 'withdrawn') &&
                    canExecutePermitAction(permit, 'cancel', rolePerspective).allowed && (
                    <button
                      type="button"
                      onClick={() => {
                        setDetailActionError('');
                        setDetailTransitionInput('');
                        setDetailTransitionError('');
                        setDetailTransitionDialog({
                          type: 'cancel_permit',
                          requireReason: false,
                          title: '单据作废确认'
                        });
                      }}
                      className="px-4 py-2 text-xs font-bold text-zinc-700 bg-zinc-100 hover:bg-zinc-200 border border-zinc-300 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5"
                    >
                      <Ban className="w-3.5 h-3.5" />
                      <span>作废</span>
                    </button>
                  )}

                  {/* 已驳回/已撤回 · 发起人：重新提交（保留历史记录） */}
                  {(canonicalState === 'rejected' || canonicalState === 'withdrawn') &&
                    canExecutePermitAction(permit, 'resubmit', rolePerspective).allowed && (
                    <button
                      type="button"
                      onClick={() => {
                        setDetailActionError('');
                        const check = validatePermitProjectAndSpace({
                          projectId: permit.projectId,
                          projectName: permit.projectName,
                          spaceId: permit.confinedSpaceId || permit.confinedSpaceIds?.[0],
                          spaceCode: permit.confinedSpaceCode,
                          spaceName: permit.confinedSpaceName
                        });
                        if (!check.valid) {
                          setDetailActionError(check.reason || '当前项目已竣工或有限空间已封舱，禁止重新提交审核！');
                          return;
                        }
                        const nowTimeStr = formatLocalDateTime(new Date());
                        const resetSteps = permit.approvalSteps.map(s =>
                          s.status === 'rejected' || s.status === 'skipped'
                            ? { ...s, status: 'pending' as const, rejectReason: undefined }
                            : s
                        );
                        const prevHistory = getPermitApprovalHistory(permit);
                        const maxRound = prevHistory.reduce((max, item) => Math.max(max, item.round || 1), 1);
                        const nextHistory: ApprovalHistoryItem[] = [
                          ...prevHistory,
                          {
                            id: `AH-${Date.now()}-resubmit`,
                            round: maxRound + 1,
                            action: 'resubmitted',
                            roleName: '修改后重新提交审批',
                            operatorName: currentUser?.name || permit.applicant,
                            time: nowTimeStr,
                            comment: '已核查整改要求并重新提交审批复核（完整保留历史记录）。'
                          }
                        ];
                        const updated: ConfinedSpacePermit = {
                          ...permit,
                          approvalSteps: resetSteps,
                          approvalHistory: nextHistory,
                          status: 'pending_approval',
                          updatedAt: nowTimeStr + ':00'
                        };
                        onUpdatePermit(updated);
                      }}
                      className="px-4 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-xs transition-colors cursor-pointer flex items-center gap-1.5"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>重新提交</span>
                    </button>
                  )}
                </>
              )}

              {onCopyCreate && canExecutePermitAction(permit, 'copy_create', rolePerspective).allowed && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onCopyCreate(permit);
                  }}
                  className="px-3.5 py-2 text-xs font-bold text-blue-700 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>复制新建</span>
                </button>
              )}

              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-bold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
              >
                {isReadOnly ? '关闭' : '取消'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 弹窗 A：逐级审批签署弹窗 (支持同意/驳回/拒绝/转审/加签) */}
      {approvingStepIndex !== null && permit.approvalSteps[approvingStepIndex] && (
        <StepApprovalModal
          isOpen={approvingStepIndex !== null}
          permit={permit}
          stepIndex={approvingStepIndex}
          currentUser={currentUser}
          onClose={() => setApprovingStepIndex(null)}
          onSubmitApproval={handleStepApprovalSubmit}
          onExtendedAction={(updatedPermit) => {
            onUpdatePermit(updatedPermit);
            setApprovingStepIndex(null);
          }}
        />
      )}

      {/* 弹窗 B：专职气体检测人出具/更新多测点报告弹窗 */}
      {showGasReportModal && (
        <GasTestingReportModal
          isOpen={showGasReportModal}
          permit={permit}
          onClose={() => setShowGasReportModal(false)}
          onSubmitGasReport={handleGasReportSubmit}
        />
      )}

      {/* 弹窗 C：2小时动态复测弹窗 */}
      {showRoutineGasModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-2xs p-4">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden animate-in zoom-in-95 duration-150">
            <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between">
              <span className="font-bold text-xs flex items-center gap-2">
                <Activity className="w-4 h-4 text-cyan-400" />
                <span>录入过程定时气体复测 (每2小时复测)</span>
              </span>
              <button 
                type="button" 
                onClick={() => setShowRoutineGasModal(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddRoutineGasCheck} className="p-5 space-y-3 text-xs">
              <div className="text-slate-600 text-[11px] bg-slate-50 p-2.5 rounded border border-slate-200">
                依据规定：连续作业<strong>每2小时必须进行气体复测并登记</strong>，确保舱内气体指标持续达标。
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-500 block mb-1">氧气 O₂ (19.5~23.5%)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={routineO2}
                    onChange={e => setRoutineO2(Number(e.target.value))}
                    className="w-full text-xs px-2.5 py-1.5 border border-slate-300 rounded font-bold font-mono"
                  />
                </div>
                <div>
                  <label className="text-slate-500 block mb-1">可燃气体 LEL (≦5%)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={routineLel}
                    onChange={e => setRoutineLel(Number(e.target.value))}
                    className="w-full text-xs px-2.5 py-1.5 border border-slate-300 rounded font-bold font-mono"
                  />
                </div>
                <div>
                  <label className="text-slate-500 block mb-1">硫化氢 H₂S (≦6ppm)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={routineH2s}
                    onChange={e => setRoutineH2s(Number(e.target.value))}
                    className="w-full text-xs px-2.5 py-1.5 border border-slate-300 rounded font-bold font-mono"
                  />
                </div>
                <div>
                  <label className="text-slate-500 block mb-1">一氧化碳 CO (≦15ppm)</label>
                  <input
                    type="number"
                    value={routineCo}
                    onChange={e => setRoutineCo(Number(e.target.value))}
                    className="w-full text-xs px-2.5 py-1.5 border border-slate-300 rounded font-bold font-mono"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowRoutineGasModal(false)}
                  className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded shadow-xs cursor-pointer"
                >
                  登记过程复测
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 弹窗 D：完工闭环验收核验弹窗 */}
      {showCloseModal && renderCloseAcceptanceModal()}

      {/* 弹窗 E：详情页状态流转操作（撤回 / 申请作废 / 作废） */}
      {detailTransitionDialog && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden animate-card-entrance">
            <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-bold">
                <AlertTriangle className="w-4 h-4 text-amber-400" />
                <span>
                  {detailTransitionDialog.type === 'withdraw_pending'
                    ? '发起人撤回审批申请'
                    : detailTransitionDialog.type === 'withdraw_acceptance'
                      ? '撤回验收确认'
                      : detailTransitionDialog.title}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setDetailTransitionDialog(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const trimmed = detailTransitionInput.trim();
                if (detailTransitionDialog.type === 'withdraw_pending') {
                  const updated = transitionWithdrawPending(permit, detailOperatorName, trimmed);
                  onUpdatePermit(updated);
                  setDetailTransitionDialog(null);
                  return;
                }
                if (detailTransitionDialog.type === 'withdraw_acceptance') {
                  const updated = transitionWithdrawAcceptance(permit, detailOperatorName, trimmed);
                  onUpdatePermit(updated);
                  setDetailTransitionDialog(null);
                  return;
                }
                if (detailTransitionDialog.type === 'cancel_permit') {
                  if (detailTransitionDialog.requireReason && !trimmed) {
                    setDetailTransitionError('处于“已通过”状态的单据申请作废，必须填写明确的作废原因');
                    return;
                  }
                  const updated = transitionCancelPermit(
                    permit,
                    detailOperatorName,
                    rolePerspective,
                    trimmed || '发起人主动取消作废单据',
                    false
                  );
                  onUpdatePermit(updated);
                  setDetailTransitionDialog(null);
                }
              }}
              className="p-5 space-y-3.5 text-xs"
            >
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
                <div className="font-mono font-bold text-slate-900">{permit.permitNo}</div>
                <div className="text-slate-600">{permit.confinedSpaceName} · {permit.projectName}</div>
              </div>

              <div className="space-y-1.5">
                <label className="block font-bold text-slate-700">
                  {detailTransitionDialog.type === 'withdraw_pending' ? (
                    '撤回原因（选填，将记录到流转历史）'
                  ) : detailTransitionDialog.type === 'withdraw_acceptance' ? (
                    '撤回验收原因（选填，提交后单据恢复为待验收）'
                  ) : (
                    <>
                      作废原因
                      {detailTransitionDialog.requireReason ? (
                        <span className="text-red-500"> *（已通过作废必填）</span>
                      ) : (
                        '（选填）'
                      )}
                    </>
                  )}
                </label>
                <textarea
                  rows={3}
                  value={detailTransitionInput}
                  onChange={(e) => {
                    setDetailTransitionError('');
                    setDetailTransitionInput(e.target.value);
                  }}
                  placeholder={
                    detailTransitionDialog.type === 'withdraw_pending'
                      ? '请输入撤回说明（选填）...'
                      : detailTransitionDialog.type === 'withdraw_acceptance'
                        ? '请输入撤回验收说明（选填）...'
                        : detailTransitionDialog.requireReason
                          ? '请必填已通过状态申请作废的具体原因...'
                          : '请输入作废说明（选填）...'
                  }
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              {detailTransitionError && (
                <div className="p-2 rounded bg-red-50 border border-red-200 text-red-700 text-[11px] font-semibold flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>{detailTransitionError}</span>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setDetailTransitionDialog(null)}
                  className="px-3.5 py-1.5 text-slate-600 hover:bg-slate-100 rounded-lg border border-slate-200 font-semibold cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className={`px-4 py-1.5 text-white rounded-lg font-bold shadow-2xs cursor-pointer ${
                    detailTransitionDialog.type === 'cancel_permit'
                      ? 'bg-red-600 hover:bg-red-700'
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
    </div>
  );
}
