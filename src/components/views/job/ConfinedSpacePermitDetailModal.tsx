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
  ChevronUp
} from 'lucide-react';
import { 
  ConfinedSpacePermit, 
  GasCheckRecordItem,
  ApprovalHistoryItem,
  ROLE_APPROVAL_CONFIGS,
  canApprovePermitStep,
  evaluateLatestGasChecks,
  getPermitApprovalHistory,
  formatLocalDateTime
} from '@/src/data/confinedSpacePermitData';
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
import { StepApprovalModal } from './StepApprovalModal';
import { GasTestingReportModal } from './GasTestingReportModal';

export type ConfinedSpaceDetailTab = 'overview' | 'personnel' | 'gas' | 'approval' | 'closure';

interface ConfinedSpacePermitDetailModalProps {
  permit: ConfinedSpacePermit | null;
  isOpen: boolean;
  onClose: () => void;
  onUpdatePermit: (updated: ConfinedSpacePermit) => void;
  initialTab?: ConfinedSpaceDetailTab;
  isReadOnly?: boolean;
  autoOpenCloseModal?: boolean;
  hideClosureTab?: boolean;
  approvalTabLabel?: string;
  showApprovalHistoryMode?: boolean;
  currentUser?: { username: string; role: string; name: string };
}

export function ConfinedSpacePermitDetailModal({
  permit,
  isOpen,
  onClose,
  onUpdatePermit,
  initialTab = 'overview',
  isReadOnly = false,
  autoOpenCloseModal = false,
  hideClosureTab = false,
  approvalTabLabel = '审批流转',
  showApprovalHistoryMode = true,
  currentUser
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

  // 完工验收闭环表单
  const [showCloseModal, setShowCloseModal] = useState<boolean>(false);
  const [isCustomConfirmer, setIsCustomConfirmer] = useState<boolean>(false);
  const [closeChecks, setCloseChecks] = useState({
    toolsCleared: true,
    cablesPipesRemoved: true,
    fireExtinguished: true,
    personnelCleared: true,
    boardRemoved: true,
    confirmerName: ''
  });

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

  const defaultConfirmerName = useMemo(() => {
    if (activeUser?.name) {
      return activeUser.role ? `${activeUser.name} (${activeUser.role})` : activeUser.name;
    }
    if (permit?.guardian) {
      return `${permit.guardian} (现场专职监护人)`;
    }
    return '';
  }, [activeUser, permit?.guardian]);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab || 'overview');
      setIsAllSpacesExpanded(false);
      setIsCustomConfirmer(false);
      setCloseChecks(prev => ({
        ...prev,
        confirmerName: defaultConfirmerName
      }));
      if (autoOpenCloseModal && permit?.status === 'working' && !isReadOnly) {
        setShowCloseModal(true);
      } else {
        setShowCloseModal(false);
      }
    } else {
      setShowCloseModal(false);
    }
  }, [isOpen, initialTab, permit?.id, defaultConfirmerName, autoOpenCloseModal, permit?.status, isReadOnly]);

  // 监听定位标签、人员库、作业面及有限空间扫码流水变更，保证详情页在舱状态实时联动
  const [dataSyncTick, setDataSyncTick] = useState<number>(0);
  useEffect(() => {
    const bump = () => setDataSyncTick(t => t + 1);
    window.addEventListener('tags_updated', bump);
    window.addEventListener('personnel_updated', bump);
    window.addEventListener('workfaces_updated', bump);
    window.addEventListener('cabin_scan_updated', bump);
    window.addEventListener('cabin_personnel_updated', bump);
    return () => {
      window.removeEventListener('tags_updated', bump);
      window.removeEventListener('personnel_updated', bump);
      window.removeEventListener('workfaces_updated', bump);
      window.removeEventListener('cabin_scan_updated', bump);
      window.removeEventListener('cabin_personnel_updated', bump);
    };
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
      retestSub: '作业中每2小时按时复测',
      personnelTitle: '入舱作业人员名册 (会签审批中)'
    };

    const minVentMinutes = permit.level === 'level_1' ? 20 : 10;
    const ventQualified = permit.safetyMeasures.ventilationGood && permit.ventilationMinutes >= 10;
    const dynamicGasSub = !hasGasChecks
      ? (hasFixedGasDetector ? '● 固定探头在线 · 待录入初检单' : '未装固定4合1 · 待便携仪采样')
      : !isGasQualified
        ? '✕ 存在超标点位，严禁入舱'
        : (hasFixedGasDetector ? '● 固定探头与采样均合格' : '● 便携仪采样检测合格');

    switch (permit.status) {
      case 'completed':
        return {
          hatchBoard: '✓ 标牌已安全收回 (闭环)',
          hatchBoardClass: 'text-slate-400',
          iotTitle: '【完工闭环与归档核验】全员出舱销号、设施带出与防爆清场',
          iotBadge: '✓ 完工撤离核销完成',
          iotBadgeClass: 'bg-slate-500/30 text-slate-300 border border-slate-500/40',
          fanStatus: `已完工撤除 (曾通风 ${permit.ventilationMinutes} 分钟)`,
          fanSub: '作业结束已停止通风并撤除设备',
          gasSub: hasGasChecks ? '✓ 完工终检合格 (无气体积聚)' : '✓ 施工已闭环归档',
          vitalText: '已全员撤出 (0 人在舱)',
          vitalSub: `清点 ${requiredWorkerCount} 人全部安全离舱`,
          retestText: `共复测 ${routineChecksCount} 次 (已归档)`,
          retestSub: '复测台账已随审批表归档',
          personnelTitle: '作业人员离舱与完工清点名册 (三联闭环销号归档)'
        };
      case 'working':
        return {
          hatchBoard: '● 悬挂“舱内有人施工”牌',
          hatchBoardClass: 'text-emerald-700',
          iotTitle: '【施工中现场安全核验】在舱人数、气体检测与通风监护状态',
          iotBadge: hasFixedGasDetector ? '● 固定探头+标签联锁' : '● 定位标签核验中',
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
      case 'approved':
        return {
          hatchBoard: '○ 标牌已就绪 (待开工挂牌)',
          hatchBoardClass: 'text-blue-700',
          iotTitle: '【开工准入前核验】舱口设施就绪、准入名册与通风气检核验',
          iotBadge: '○ 开工就绪待挂牌',
          iotBadgeClass: 'bg-blue-500/20 text-blue-300 border border-blue-400/30',
          fanStatus: ventQualified ? `已预通风 ${permit.ventilationMinutes} 分钟` : '通风措施未落实',
          fanSub: ventQualified ? `满足进舱前通风要求 (≥${minVentMinutes}分钟)` : '开工前必须完成机械强制通风',
          gasSub: hasGasChecks && isGasQualified ? (hasFixedGasDetector ? '● 固定探头+初检合格' : '● 便携仪初检合格 (具备准入)') : dynamicGasSub,
          vitalText: `未进舱 (0 / ${permit.capacityLimit} 人)`,
          vitalSub: `申请 ${requiredWorkerCount} 人 · 标签在线 ${tagOnlineCount} 人`,
          retestText: '开工后每2小时复测',
          retestSub: '作业中每2小时按时复测达标',
          personnelTitle: '核准准入作业人员名册 (具备入舱条件)'
        };
      case 'rejected':
        return {
          hatchBoard: '✕ 标牌被撤回 (被驳回整改)',
          hatchBoardClass: 'text-red-600',
          iotTitle: '【驳回整改中】现场隐患排查·禁止人员进舱',
          iotBadge: '✕ 审批被驳回',
          iotBadgeClass: 'bg-red-500/20 text-red-300 border border-red-400/30',
          fanStatus: `曾通风 ${permit.ventilationMinutes} 分钟 (未达标)`,
          fanSub: '需整改并重新强制通风置换',
          gasSub: '✕ 需整改后重新采样检测',
          vitalText: '禁止入舱 (0 人在舱)',
          vitalSub: `申请 ${requiredWorkerCount} 人 · 严禁人员进入`,
          retestText: '暂停复测 (整改中)',
          retestSub: '整改重新送审合格后恢复',
          personnelTitle: '入舱作业人员名册 (已驳回整改 · 禁止入舱)'
        };
      default:
        return {
          hatchBoard: '○ 标牌未悬挂',
          hatchBoardClass: 'text-slate-500',
          iotTitle: '【作业前安全核验与会签】申报人员名册与通风/气检条件预审',
          iotBadge: '⏳ 会签流转中',
          iotBadgeClass: 'bg-amber-500/20 text-amber-300 border border-amber-400/30',
          fanStatus: ventQualified ? `预通风 ${permit.ventilationMinutes} 分钟` : '通风措施未落实',
          fanSub: ventQualified ? `已确认通风排气良好 (≥${minVentMinutes}分钟)` : '待落实进舱前机械强制通风',
          gasSub: dynamicGasSub,
          vitalText: `未进舱 (申请 ${requiredWorkerCount} 人)`,
          vitalSub: `核定上限 ${permit.capacityLimit} 人 · 审批中`,
          retestText: '审批开工后启用',
          retestSub: '规程要求每2小时复测1次',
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

  // 处理逐级审批签署提交 (支持审核通过与驳回整改；全部审批通过时自动触发抄送节点)
  const handleStepApprovalSubmit = (
    stepIndex: number, 
    decision: 'approved' | 'rejected', 
    comment: string, 
    checkedItems: string[], 
    rejectReason?: string,
    signerName?: string
  ) => {
    if (!permit) return;
    if (decision === 'approved' && !canApprovePermitStep(permit, stepIndex).allowed) {
      return;
    }

    const nowTimeStr = formatLocalDateTime(new Date());
    const targetStep = permit.approvalSteps[stepIndex];
    const resolvedOperator = signerName?.trim() || targetStep?.approverName || '岗位授权人';

    let updatedSteps = permit.approvalSteps.map((s, idx) => {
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
        time: nowTimeStr,
        comment: comment || targetStep?.comment,
        rejectReason: decision === 'rejected' ? rejectReason : undefined
      }
    ];

    let newStatus = permit.status;
    if (decision === 'rejected') {
      newStatus = 'rejected';
    } else {
      const approvalOnly = updatedSteps.filter(st => st.stepType !== 'cc');
      const allApproved = approvalOnly.every(st => st.status === 'approved');
      if (allApproved) {
        newStatus = 'approved';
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

    const updated: ConfinedSpacePermit = {
      ...permit,
      approvalSteps: updatedSteps,
      approvalHistory: appendedHistory,
      status: newStatus,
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

  // 提交完工闭环验收
  const handleConfirmClose = (e: React.FormEvent) => {
    e.preventDefault();
    if (!permit) return;
    const updated: ConfinedSpacePermit = {
      ...permit,
      status: 'completed',
      isBoardHung: false,
      enteredWorkerCount: 0,
      closeConfirmation: {
        confirmerName: closeChecks.confirmerName,
        confirmTime: new Date().toISOString().replace('T', ' ').substring(0, 16),
        toolsCleared: closeChecks.toolsCleared,
        cablesPipesRemoved: closeChecks.cablesPipesRemoved,
        fireExtinguished: closeChecks.fireExtinguished,
        personnelCleared: closeChecks.personnelCleared,
        boardRemoved: closeChecks.boardRemoved,
        signatureText: `${closeChecks.confirmerName} (已全舱核验，无人员滞留，三联审批表分送完毕)`,
        archiveType: '三联归档完成 (白:申请部门 / 红:安环部 / 蓝:劳务公司)'
      },
      updatedAt: new Date().toISOString().replace('T', ' ').substring(0, 19)
    };

    onUpdatePermit(updated);
    setShowCloseModal(false);
    if (autoOpenCloseModal) {
      onClose();
    }
  };

  const handleDismissCloseModal = () => {
    setShowCloseModal(false);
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

  const isStandaloneCloseMode = Boolean(autoOpenCloseModal && !isReadOnly);

  const renderCloseAcceptanceModal = () => (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-2xs p-4">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden animate-card-entrance">
        <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between">
          <span className="font-bold text-xs flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            <span>有限空间作业结束确认验收与三联归档销号</span>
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

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={handleDismissCloseModal}
              className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded cursor-pointer"
            >
              取消
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded shadow-xs cursor-pointer"
            >
              签署确认并安全闭环
            </button>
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
              <div className="flex items-center gap-2">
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
              label: '入舱人员',
              icon: HardHat,
              badge:
                permit.status === 'working' || onDutyCount > 0
                  ? `${onDutyCount}/${requiredWorkerCount}人`
                  : `${requiredWorkerCount}人`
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

          {/* 独立标签：入舱人员名册与实时定位状态 */}
          {activeTab === 'personnel' && (() => {
            const isMultiCabin = permitCabins.length > 1;
            const activeSummaryWorkers = workerPresenceList;
            const summaryRequiredCount = activeSummaryWorkers.length;
            const summaryOnDutyCount = activeSummaryWorkers.filter(w => w.isOnDuty).length;
            const summaryExitedCount = activeSummaryWorkers.filter(
              w => !w.isOnDuty && w.scanState === 'exited'
            ).length;
            const summaryAbsentCount = Math.max(
              0,
              summaryRequiredCount - summaryOnDutyCount - summaryExitedCount
            );

            return (
            <div className="space-y-4">
              {/* 入舱作业人员列表（统一浅色卡片风格） */}
              <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
                <div className="px-4 py-3 bg-slate-50/80 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-slate-800 flex items-center gap-1.5">
                    <HardHat className="w-4 h-4 text-amber-500" />
                    <span>{statusInfo.personnelTitle}</span>
                    <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-mono">
                      {isMultiCabin ? `多舱室 (${permitCabins.length} 舱)` : '1 舱'}
                    </span>
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
                    <span className="px-2 py-0.5 rounded bg-white text-slate-700 border border-slate-200">
                      申请需要 <strong className="text-slate-900">{summaryRequiredCount}</strong> 人
                    </span>
                    {permit.status === 'rejected' ? (
                      <span className="px-2 py-0.5 rounded bg-red-50 text-red-700 border border-red-200">
                        禁止进舱 (0 人进舱)
                      </span>
                    ) : (
                      <>
                        <span className={`px-2 py-0.5 rounded border ${
                          summaryOnDutyCount > 0
                            ? permit.status === 'completed'
                              ? 'bg-red-50 text-red-700 border-red-200'
                              : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-slate-100 text-slate-500 border-slate-200'
                        }`}>
                          {permit.status === 'completed' ? '未出舱' : '已进舱'}{' '}
                          <strong className={summaryOnDutyCount > 0 ? (permit.status === 'completed' ? 'text-red-800' : 'text-emerald-800') : 'text-slate-700'}>
                            {summaryOnDutyCount}
                          </strong>{' '}
                          人
                        </span>
                        {summaryExitedCount > 0 && (
                          <span className="px-2 py-0.5 rounded border bg-cyan-50 text-cyan-700 border-cyan-200">
                            已出舱 <strong>{summaryExitedCount}</strong> 人
                          </span>
                        )}
                        <span className={`px-2 py-0.5 rounded border ${
                          summaryAbsentCount > 0
                            ? 'bg-amber-50 text-amber-700 border-amber-200'
                            : 'bg-slate-100 text-slate-500 border-slate-200'
                        }`}>
                          未进舱 <strong>{summaryAbsentCount}</strong> 人
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <div className="p-4">
                  {(() => {
                    const renderWorkerCard = (worker: WorkerTagPresenceItem) => (
                      <div
                        key={(worker.name || 'slot') + worker.slotIndex}
                        className={`rounded-lg p-2.5 border transition-colors ${
                          worker.badgeText === '未出舱'
                            ? 'bg-red-50/50 border-red-200'
                            : worker.isOnDuty
                              ? 'bg-emerald-50/40 border-emerald-200'
                              : permit.status === 'working' && worker.scanState !== 'exited'
                                ? 'bg-amber-50/40 border-amber-200'
                                : 'bg-white border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <div
                              className={`w-7 h-7 rounded-full ${worker.avatarBg} text-white flex items-center justify-center text-xs font-bold shrink-0`}
                            >
                              {worker.avatarText}
                            </div>
                            <div className="min-w-0">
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
                              <div className="text-[10px] text-slate-500 truncate mt-0.5">
                                {worker.department}
                              </div>
                            </div>
                          </div>

                          <span
                            className={`px-2 py-0.5 rounded text-[10px] inline-flex items-center gap-1 shrink-0 ${worker.badgeClass}`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${worker.dotClass}`} />
                            <span>{worker.badgeText}</span>
                          </span>
                        </div>

                        <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between gap-2 text-[11px] font-mono">
                          <span className={`truncate ${worker.tagId ? 'text-blue-700 font-medium' : 'text-slate-400'}`}>
                            {worker.tagId || '未绑定定位标签'}
                          </span>
                        </div>
                      </div>
                    );

                    const displayWorkers =
                      permitCabins.length === 1
                        ? (cabinWorkerPresenceMap[permitCabins[0].id] || workerPresenceList)
                        : workerPresenceList;

                    return displayWorkers.length === 0 ? (
                      <div className="py-4 px-3 text-center text-[11px] text-slate-400 bg-slate-50/50 rounded-lg border border-dashed border-slate-200">
                        暂无入舱作业人员名册记录
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                        {displayWorkers.map(worker => renderWorkerCard(worker))}
                      </div>
                    );
                  })()}
                </div>
              </div>
            </div>
            );
          })()}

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
                            <th className="py-2.5 px-2.5 font-medium text-slate-500 whitespace-nowrap">仪器编号</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-[11px]">
                          {permit.gasChecks.length === 0 ? (
                            <tr>
                              <td colSpan={10} className="py-8 px-4 text-center text-amber-700 bg-amber-50/40">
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
                                  <td className="py-2.5 px-2.5 font-mono text-slate-600 whitespace-nowrap">
                                    {gc.instrumentNo || '-'}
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

                      {/* 审批往来全过程历史卡片列表（含提交、审批通过、驳回、修改重提、再次审批） */}
                      <div className="space-y-3">
                        {historyItems.map((item, idx) => {
                          const isSubmitted = item.action === 'submitted';
                          const isResubmitted = item.action === 'resubmitted';
                          const isApproved = item.action === 'approved';
                          const isRejected = item.action === 'rejected';
                          const isCc = item.action === 'cc';

                          const cardStyle = isRejected
                            ? 'bg-red-50/70 border-red-300 shadow-2xs'
                            : isApproved
                              ? 'bg-white border-emerald-200'
                              : isResubmitted
                                ? 'bg-amber-50/35 border-amber-300'
                                : isSubmitted
                                  ? 'bg-white border-blue-200'
                                  : 'bg-cyan-50/50 border-cyan-200';

                          const badgeStyle = isCc
                            ? 'px-1.5 bg-cyan-600 text-white text-[10px]'
                            : isRejected
                              ? 'w-5 bg-red-600 text-white'
                              : isApproved
                                ? 'w-5 bg-emerald-600 text-white'
                                : isResubmitted
                                  ? 'w-5 bg-amber-500 text-white'
                                  : 'w-5 bg-blue-600 text-white';

                          return (
                            <div
                              key={item.id || `${item.roleName}-${idx}`}
                              className={`p-4 rounded-xl border space-y-2.5 transition-colors ${cardStyle}`}
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200/70">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span
                                    className={`h-5 rounded-full text-[11px] font-bold font-mono flex items-center justify-center shrink-0 ${badgeStyle}`}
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

                                {isCc ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-cyan-100 text-cyan-800 border border-cyan-300">
                                    <Check className="w-3 h-3" />
                                    <span>已抄送</span>
                                  </span>
                                ) : isRejected ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-red-100 text-red-700 border border-red-300">
                                    <Ban className="w-3 h-3" />
                                    <span>已驳回</span>
                                  </span>
                                ) : isApproved ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-emerald-100 text-emerald-700 border border-emerald-300">
                                    <Check className="w-3 h-3" />
                                    <span>已通过</span>
                                  </span>
                                ) : isResubmitted ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
                                    <RotateCcw className="w-3 h-3" />
                                    <span>修改重提</span>
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                                    <FileCheck2 className="w-3 h-3" />
                                    <span>已提交</span>
                                  </span>
                                )}
                              </div>

                              {isRejected ? (
                                <div className="space-y-2">
                                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                                    <span>
                                      驳回人：<strong className="text-slate-900">{item.operatorName || '岗位授权人'}</strong>
                                    </span>
                                    <span className="font-mono text-slate-500 flex items-center gap-1">
                                      <Clock className="w-3 h-3" />
                                      审批时间：{item.time || '-'}
                                    </span>
                                  </div>
                                  <div className="p-3 bg-white rounded-lg border border-red-200 space-y-1">
                                    <div className="text-[11px] font-bold text-red-700 flex items-center gap-1">
                                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                      <span>驳回理由与整改要求</span>
                                    </div>
                                    <p className="text-xs text-red-900 font-medium leading-relaxed whitespace-pre-wrap break-words">
                                      {item.rejectReason || item.comment || '审批未通过，请核查作业区域、安全措施及作业内容后重新提交。'}
                                    </p>
                                    {item.rejectReason && item.comment && item.comment !== item.rejectReason && (
                                      <p className="text-[11px] text-red-700 pt-1 border-t border-red-100 whitespace-pre-wrap break-words">
                                        审批备注：{item.comment}
                                      </p>
                                    )}
                                  </div>
                                </div>
                              ) : isApproved ? (
                                <div className="space-y-1.5">
                                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                                    <span>
                                      审批人：<strong className="text-slate-900">{item.operatorName || '岗位授权人'}</strong>
                                    </span>
                                    <span className="font-mono text-slate-500 flex items-center gap-1">
                                      <Clock className="w-3 h-3" />
                                      审批时间：{item.time || '-'}
                                    </span>
                                  </div>
                                  <div className="text-xs text-slate-700 leading-relaxed whitespace-pre-wrap break-words">
                                    审批意见：{item.comment || '同意'}
                                  </div>
                                </div>
                              ) : isCc ? (
                                <div className="space-y-1.5 text-[11px] text-slate-600">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span>
                                      抄送对象：<strong className="text-slate-900">{item.operatorName || item.roleName}</strong>
                                    </span>
                                    <span className="font-mono text-slate-500 flex items-center gap-1">
                                      <Clock className="w-3 h-3" />
                                      抄送时间：{item.time || '-'}
                                    </span>
                                  </div>
                                  <div className="text-xs text-slate-700 leading-relaxed">
                                    抄送说明：{item.comment || '审批已通过，系统已自动抄送知会。'}
                                  </div>
                                </div>
                              ) : (
                                <div className="space-y-1.5">
                                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                                    <span>
                                      {isResubmitted ? '修改提交人：' : '申请人：'}
                                      <strong className="text-slate-900">{item.operatorName || permit.applicant}</strong>
                                    </span>
                                    <span className="font-mono text-slate-500 flex items-center gap-1">
                                      <Clock className="w-3 h-3" />
                                      提交时间：{item.time || '-'}
                                    </span>
                                  </div>
                                  <div className="text-xs text-slate-700 leading-relaxed whitespace-pre-wrap break-words">
                                    {isResubmitted ? '整改修改说明：' : '申请说明：'}
                                    {item.comment || (isResubmitted ? '已按整改要求修改后重新提交审批。' : '提交有限空间作业审批申请。')}
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}

                        {/* 若仍在审批流程中，补充展示后续尚未签批的节点 */}
                        {pendingSteps.map((step, pIdx) => {
                          const isCc = step.stepType === 'cc';
                          const displayIndex = historyItems.length + pIdx + 1;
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
                              <div className="space-y-1 text-[11px] text-slate-500">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span>{isCc ? '抄送对象：待前序审批通过后触发' : '审批人：暂未签批'}</span>
                                  <span className="font-mono">{isCc ? '抄送时间：-' : '审批时间：未审批'}</span>
                                </div>
                                <div>
                                  {isCc
                                    ? '抄送说明：审批通过后系统将自动抄送该审批人知会，无需签批'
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

                        {!isReadOnly && (step.status === 'pending' || step.status === 'rejected') && (
                          <div className="pt-1 border-t border-slate-200/60 flex justify-end">
                            <button
                              type="button"
                              disabled={!stepGate.allowed}
                              onClick={() => {
                                if (stepGate.allowed) {
                                  handleOpenStepApproval(idx);
                                }
                              }}
                              title={stepGate.allowed ? undefined : stepGate.reason}
                              className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed text-white rounded font-bold text-[11px] transition-colors cursor-pointer flex items-center gap-1 shadow-2xs"
                            >
                              <FileSignature className="w-3 h-3" />
                              <span>
                                {!stepGate.allowed
                                  ? stepGate.shortLabel
                                  : step.status === 'rejected'
                                    ? '重新审核'
                                    : '审核此节点'}
                              </span>
                            </button>
                          </div>
                        )}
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
                  <span>完工验收</span>
                </span>
              </div>

              {permit.closeConfirmation ? (
                <div className="bg-emerald-50/70 p-4 rounded-xl border border-emerald-200 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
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
                </div>
              ) : (
                <div className="p-6 text-center text-slate-500 bg-slate-50 rounded-xl border border-dashed border-slate-300 space-y-3">
                  <ShieldCheck className="w-7 h-7 text-slate-400 mx-auto" />
                  <div className="text-xs font-semibold text-slate-600">暂未完成完工验收</div>
                  {!isReadOnly && permit.status === 'working' && (
                    <button
                      type="button"
                      onClick={() => setShowCloseModal(true)}
                      className="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-lg transition-colors cursor-pointer shadow-2xs inline-flex items-center gap-1.5"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>确认完工验收</span>
                    </button>
                  )}
                </div>
              )}
          </div>
          )}
        </div>

        {/* 底部业务流转按钮 */}
        <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between shrink-0">
          <div className="text-[11px] text-slate-500">
            {isReadOnly ? (
              <span className="text-slate-600 font-semibold flex items-center gap-1">
                <Info className="w-3.5 h-3.5 text-blue-600" />
                <span>当前为详情预览模式 · 遵循“先检测后审批”顺序：检测维护请前往【气体检测管理】，签批审核请前往【作业票审批】，完工验收请在列表点击【确认验收】</span>
              </span>
            ) : (
              <>
                {permit.status === 'pending_approval' && '请相关部门责任人签署审核意见'}
                {permit.status === 'rejected' && '已驳回整改，需整改落实并重新检测后再次送审'}
                {permit.status === 'approved' && '现场确认通风及防护后，进舱挂牌开工'}
                {permit.status === 'working' && '作业进行中，督促落实一舱一人专职监护与出入牌'}
                {permit.status === 'completed' && '本单已安全完工闭环归档'}
              </>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            {!isReadOnly && (
              <>
                {/* 1. 待审批状态：弹出当前待审节点审批窗口 */}
                {permit.status === 'pending_approval' && (() => {
                  const targetIdx = firstPendingStepIndex >= 0 ? firstPendingStepIndex : 0;
                  const footerGate = canApprovePermitStep(permit, targetIdx);
                  return (
                    <button
                      type="button"
                      disabled={!footerGate.allowed}
                      onClick={() => {
                        if (footerGate.allowed) {
                          setApprovingStepIndex(targetIdx);
                        }
                      }}
                      title={footerGate.allowed ? undefined : footerGate.reason}
                      className="px-4 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 disabled:text-slate-600 disabled:cursor-not-allowed rounded-lg shadow-xs transition-colors cursor-pointer flex items-center gap-1.5"
                    >
                      <FileSignature className="w-3.5 h-3.5" />
                      <span>
                        {!footerGate.allowed
                          ? footerGate.shortLabel
                          : firstPendingStepIndex >= 0
                            ? `签署审核：${permit.approvalSteps[firstPendingStepIndex]?.roleName}`
                            : '签署会审意见'}
                      </span>
                    </button>
                  );
                })()}

                {/* 2. 被驳回状态：整改完毕重新提交审查 */}
                {permit.status === 'rejected' && (
                  <button
                    type="button"
                    onClick={() => {
                      const nowTimeStr = formatLocalDateTime(new Date());
                      const resetSteps = permit.approvalSteps.map(s => 
                        s.status === 'rejected' ? { ...s, status: 'pending' as const, rejectReason: undefined } : s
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
                          comment: '整改措施已落实完毕，重新提交审批复核。'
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
                      const firstPending = resetSteps.findIndex(s => s.stepType !== 'cc' && s.status === 'pending');
                      setApprovingStepIndex(firstPending >= 0 ? firstPending : 0);
                    }}
                    className="px-4 py-2 text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 rounded-lg shadow-xs transition-colors cursor-pointer flex items-center gap-1.5"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>整改已落实 · 重新审查</span>
                  </button>
                )}

                {/* 3. 审批通过：挂牌开工 */}
                {permit.status === 'approved' && (
                  <button
                    type="button"
                    onClick={handleStartWork}
                    className="px-4 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-xs transition-colors cursor-pointer flex items-center gap-1.5"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>舱口挂牌 · 专人监护进舱开工</span>
                  </button>
                )}

                {/* 4. 作业中：完工闭环核验 */}
                {permit.status === 'working' && (
                  <button
                    type="button"
                    onClick={() => setShowCloseModal(true)}
                    className="px-4 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-xs transition-colors cursor-pointer flex items-center gap-1.5"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>作业结束 · 全员清点闭环验收</span>
                  </button>
                )}
              </>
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

      {/* 弹窗 A：逐级审批签署弹窗 (带有合规要点勾选 + 意见填写/常用语 + 电子签名/驳回) */}
      {approvingStepIndex !== null && permit.approvalSteps[approvingStepIndex] && (
        <StepApprovalModal
          isOpen={approvingStepIndex !== null}
          permit={permit}
          stepIndex={approvingStepIndex}
          currentUser={currentUser}
          onClose={() => setApprovingStepIndex(null)}
          onSubmitApproval={handleStepApprovalSubmit}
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
                <span>录入作业中过程定时气体复测 (每2小时复测)</span>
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
    </div>
  );
}
