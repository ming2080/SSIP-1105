/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * 福建东南造船有限公司 - 环境监测 · 气体检测维护表弹窗
 * 功能特性：
 * 1. 支持直接在表格内联新增、编辑、删除气体检测记录，免去单独录入弹窗切换
 * 2. 舱室名称下拉自动关联当前作业票所选的全部作业区域
 * 3. 突出四项核心气体实测数值（O₂ / LEL / H₂S / CO），并由现场人员手动选择合格/不合格
 * 4. 支持手工批量导入及8项法定安全措施同步核验
 */

import React, { useState, useMemo, useEffect } from 'react';
import {
  Activity,
  X,
  Plus,
  Trash2,
  Check,
  CheckCircle2,
  BookOpen,
  AlertCircle,
  Lock
} from 'lucide-react';
import {
  ConfinedSafetyMeasures,
  ConfinedSpacePermit,
  GasCheckRecordItem,
  SAFETY_MEASURE_ITEMS,
  evaluateLatestGasChecks,
  formatLocalDateTime
} from '@/src/data/confinedSpacePermitData';
import {
  CanonicalPermitState,
  PERMIT_STATE_META,
  normalizePermitState
} from '@/src/data/permitStateMachine';
import { getStoredWorkfaces } from '@/src/data/workfaceData';

interface GasMonitoringModalProps {
  isOpen: boolean;
  mode?: 'create' | 'maintain';
  permit: ConfinedSpacePermit | null;
  permits?: ConfinedSpacePermit[];
  currentUser?: { username: string; role: string; name: string };
  onClose: () => void;
  onUpdatePermit: (updated: ConfinedSpacePermit) => void;
}

type GasCheckType = GasCheckRecordItem['checkType'];

interface EditableGasRow {
  id: string;
  isSaved: boolean;
  cabinName: string;
  o2Percent: string;
  combustibleGasLel: string;
  h2sPpm: string;
  coPpm: string;
  conclusion: 'qualified' | 'unqualified' | '';
  testerName: string;
  testerRole: string;
  testTime: string;
  checkType: GasCheckType;
}

function normalizePersonName(rawName?: string): string {
  if (!rawName) return '';
  return rawName.replace(/\s*[（(][^）)]*[）)]\s*$/, '').trim();
}

function getPermitRelatedPersonnelNames(target: ConfinedSpacePermit | null): string[] {
  if (!target) return [];
  const names: string[] = [];
  const seen = new Set<string>();
  const addName = (raw?: string) => {
    const clean = normalizePersonName(raw);
    if (clean && clean !== '安全环保部区域安全员' && !seen.has(clean)) {
      seen.add(clean);
      names.push(clean);
    }
  };

  addName(target.guardian);
  addName(target.applicant);
  (target.approvalSteps || []).forEach(step => {
    if (step.approverName) {
      addName(step.approverName);
    }
  });
  (target.workers || []).forEach(worker => addName(worker));
  if (target.closeConfirmation?.confirmerName) {
    addName(target.closeConfirmation.confirmerName);
  }
  return names;
}

function toSavedRow(rec: GasCheckRecordItem): EditableGasRow {
  return {
    id: rec.id,
    isSaved: true,
    cabinName: rec.cabinName,
    o2Percent: String(rec.o2Percent),
    combustibleGasLel: String(rec.combustibleGasLel),
    h2sPpm: String(rec.h2sPpm),
    coPpm: String(rec.coPpm),
    conclusion: rec.conclusion,
    testerName: normalizePersonName(rec.testerName),
    testerRole: rec.testerRole || '专职气体检测员',
    testTime: rec.testTime,
    checkType: rec.checkType === 'after_interruption' ? 'routine' : rec.checkType
  };
}

function toRecordItem(row: EditableGasRow, fallbackCabin: string): GasCheckRecordItem {
  const parseNum = (val: string) => {
    const n = Number(val);
    return Number.isFinite(n) && val.trim() !== '' ? n : 0;
  };
  return {
    id: row.id,
    cabinName: row.cabinName.trim() || fallbackCabin,
    o2Percent: parseNum(row.o2Percent),
    combustibleGasLel: parseNum(row.combustibleGasLel),
    h2sPpm: parseNum(row.h2sPpm),
    coPpm: parseNum(row.coPpm),
    conclusion: row.conclusion === 'unqualified' ? 'unqualified' : 'qualified',
    testerName: normalizePersonName(row.testerName) || '检测人员',
    testerRole: row.testerRole || '专职气体检测员',
    instrumentNo: '',
    testTime: row.testTime.trim() || formatLocalDateTime(new Date()),
    checkType: row.checkType
  };
}

export function GasMonitoringModal({
  isOpen,
  mode = 'maintain',
  permit,
  permits,
  currentUser,
  onClose,
  onUpdatePermit
}: GasMonitoringModalProps) {
  const [selectedPermitId, setSelectedPermitId] = useState<string>(permit?.id || '');
  const [permitSelectError, setPermitSelectError] = useState<string>('');
  const [validationError, setValidationError] = useState<string>('');
  const [draftRows, setDraftRows] = useState<EditableGasRow[]>([]);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState<boolean>(false);

  const allSourcePermits = useMemo<ConfinedSpacePermit[]>(
    () => (permits && permits.length > 0 ? permits : permit ? [permit] : []),
    [permits, permit]
  );

  // 关联作业票字典列表（严格同步状态机：仅审批中 / 作业中（已通过）支持新增检测，同时保留当前传入作业票）
  const permitDictionary = useMemo<ConfinedSpacePermit[]>(() => {
    const pendingDetection = allSourcePermits.filter(p => {
      if (permit && p.id === permit.id) return true;
      if (selectedPermitId && p.id === selectedPermitId) return true;
      const canonical = normalizePermitState(p.status);
      return canonical === 'pending_approval' || canonical === 'working';
    });
    const rank = (s: CanonicalPermitState) =>
      s === 'pending_approval' ? 0 : s === 'working' ? 1 : 2;
    return [...pendingDetection].sort(
      (a, b) => rank(normalizePermitState(a.status)) - rank(normalizePermitState(b.status))
    );
  }, [allSourcePermits, permit, selectedPermitId]);

  const activePermit = useMemo<ConfinedSpacePermit | null>(
    () => allSourcePermits.find(p => p.id === selectedPermitId) || null,
    [allSourcePermits, selectedPermitId]
  );

  // 根据关联作业票解析出其所选的全部作业区域（舱室名称）
  const getPermitAreaOptions = (target: ConfinedSpacePermit | null): Array<{ value: string; label: string }> => {
    if (!target) return [];
    const workfaces = getStoredWorkfaces();
    const ids =
      target.confinedSpaceIds && target.confinedSpaceIds.length > 0
        ? target.confinedSpaceIds
        : target.confinedSpaceId
          ? [target.confinedSpaceId]
          : [];
    const rawNames = (target.confinedSpaceName || '')
      .split(/[、,，]/)
      .map(s => s.trim())
      .filter(Boolean);
    const rawCodes = (target.confinedSpaceCode || '')
      .split(/\s*\/\s*/)
      .map(s => s.trim())
      .filter(Boolean);

    const options: Array<{ value: string; label: string }> = [];
    const seen = new Set<string>();

    rawNames.forEach((name, idx) => {
      if (seen.has(name)) return;
      seen.add(name);
      const wf = workfaces.find(
        w => (ids[idx] && w.id === ids[idx]) || w.name === name || (rawCodes[idx] && w.code === rawCodes[idx])
      );
      const code = wf?.code || (rawCodes[idx] && rawCodes[idx] !== '-' ? rawCodes[idx] : '');
      const level = wf?.modelLevelName || (rawNames.length === 1 ? target.modelLevelName : '');
      const suffix = [code, level].filter(Boolean).join(' · ');
      options.push({
        value: name,
        label: suffix ? `${name}（${suffix}）` : name
      });
    });

    ids.forEach(id => {
      const wf = workfaces.find(w => w.id === id);
      if (wf && !seen.has(wf.name)) {
        seen.add(wf.name);
        const suffix = [wf.code, wf.modelLevelName].filter(Boolean).join(' · ');
        options.push({
          value: wf.name,
          label: suffix ? `${wf.name}（${suffix}）` : wf.name
        });
      }
    });

    return options;
  };

  const permitAreaOptions = useMemo(
    () => getPermitAreaOptions(activePermit),
    [activePermit]
  );

  const normalizedCurrentUserName = useMemo(
    () => normalizePersonName(currentUser?.name),
    [currentUser?.name]
  );

  const personnelNameOptions = useMemo(
    () => getPermitRelatedPersonnelNames(activePermit),
    [activePermit]
  );

  // 构建一条新的内联录入行：仅检测时间、舱室名称、检测人默认填写，其余字段全部为空
  const createDefaultRow = (
    target: ConfinedSpacePermit,
    existingRows: EditableGasRow[]
  ): EditableGasRow => {
    const areaOptions = getPermitAreaOptions(target);
    const defaultCabin = areaOptions[0]?.value || target.confinedSpaceName || '';
    const lastRow = existingRows[existingRows.length - 1];
    const defaultType: GasCheckType =
      normalizePermitState(target.status) === 'working' ? 'routine' : 'initial';
    const relatedNames = getPermitRelatedPersonnelNames(target);
    const lastTester = normalizePersonName(lastRow?.testerName);
    const defaultTester =
      (normalizedCurrentUserName && relatedNames.includes(normalizedCurrentUserName)
        ? normalizedCurrentUserName
        : '') ||
      (lastTester && relatedNames.includes(lastTester) ? lastTester : '') ||
      relatedNames[0] ||
      '';

    return {
      id: `GC-${Date.now().toString().slice(-6)}-${Math.floor(Math.random() * 1000)}`,
      isSaved: false,
      cabinName: defaultCabin,
      o2Percent: '',
      combustibleGasLel: '',
      h2sPpm: '',
      coPpm: '',
      conclusion: '',
      testerName: defaultTester,
      testerRole: defaultType === 'routine' ? '专职监护人' : '专职气体检测员',
      testTime: formatLocalDateTime(new Date()),
      checkType: defaultType
    };
  };

  const loadDraftForPermit = (target: ConfinedSpacePermit | null) => {
    setValidationError('');
    if (!target) {
      setDraftRows([]);
      setHasUnsavedChanges(false);
      return;
    }
    if (target.gasChecks && target.gasChecks.length > 0) {
      // 已保存的历史记录以只读锁定形式展示，不允许修改和删除
      setDraftRows(target.gasChecks.map(toSavedRow));
      setHasUnsavedChanges(false);
    } else {
      // 气体检测记录明细表默认不显示数据信息，需手动点击新增行录入
      setDraftRows([]);
      setHasUnsavedChanges(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      const initialId = permit?.id || '';
      setSelectedPermitId(initialId);
      setPermitSelectError('');
      const initialTarget = initialId ? allSourcePermits.find(p => p.id === initialId) || permit : null;
      loadDraftForPermit(initialTarget);
    }
  }, [isOpen, permit?.id, mode]);

  // 根据伴随危险作业确定可燃气体参考上限
  const maxLelLimit = useMemo(() => {
    if (!activePermit) return 5.0;
    if (activePermit.specialOperations.coating) return 10.0;
    if (
      activePermit.specialOperations.gasCutting ||
      activePermit.specialOperations.manualArcWelding ||
      activePermit.specialOperations.argonArcWelding ||
      activePermit.specialOperations.co2Welding
    ) {
      return 1.0;
    }
    return 5.0;
  }, [activePermit]);

  // 仅保存新增行，已保存的历史记录保持不可变（不允许修改和删除）
  const commitNewChecksToPermit = (target: ConfinedSpacePermit, newRows: EditableGasRow[]) => {
    if (newRows.length === 0) return;
    const areaOptions = getPermitAreaOptions(target);
    const fallbackCabin = areaOptions[0]?.value || target.confinedSpaceName;
    const existingSavedChecks = target.gasChecks || [];
    const addedCheckItems = newRows.map(row => toRecordItem(row, fallbackCabin));
    const nextChecks = [...existingSavedChecks, ...addedCheckItems];

    const routineRecords = nextChecks.filter(g => g.checkType === 'routine');
    const latestRoutine = routineRecords[routineRecords.length - 1];
    const latestAny = nextChecks[nextChecks.length - 1];
    const { latestQualified } = evaluateLatestGasChecks(nextChecks);

    const updated: ConfinedSpacePermit = {
      ...target,
      gasChecks: nextChecks,
      lastRoutineCheckTime: latestRoutine?.testTime || latestAny?.testTime || target.lastRoutineCheckTime,
      safetyMeasures: {
        ...target.safetyMeasures,
        gasDustQualified: latestQualified
      },
      updatedAt: formatLocalDateTime(new Date()) + ':00'
    };
    onUpdatePermit(updated);
    setHasUnsavedChanges(false);
  };

  const handleSelectPermitFromDictionary = (nextPermitId: string) => {
    setSelectedPermitId(nextPermitId);
    setPermitSelectError('');
    const nextPermit = allSourcePermits.find(p => p.id === nextPermitId) || null;
    loadDraftForPermit(nextPermit);
  };

  // 表格内新增一行
  const handleAddRow = () => {
    if (!activePermit) {
      setPermitSelectError('请先在上方「关联作业票字典」中选择关联作业票后再新增检测记录');
      return;
    }
    setValidationError('');
    setDraftRows(prev => [...prev, createDefaultRow(activePermit, prev)]);
    setHasUnsavedChanges(true);
  };

  // 表格内更新单元格（已保存记录禁止修改）
  const handleUpdateRowField = <K extends keyof EditableGasRow>(
    rowId: string,
    field: K,
    value: EditableGasRow[K]
  ) => {
    setValidationError('');
    setDraftRows(prev =>
      prev.map(row => (row.id === rowId && !row.isSaved ? { ...row, [field]: value } : row))
    );
    setHasUnsavedChanges(true);
  };

  // 表格内删除一行（仅未保存的新增行允许移除，已保存记录禁止删除）
  const handleDeleteRow = (rowId: string) => {
    setValidationError('');
    setDraftRows(prev => {
      const next = prev.filter(row => !(row.id === rowId && !row.isSaved));
      setHasUnsavedChanges(next.some(r => !r.isSaved));
      return next;
    });
  };

  const handleSaveAllAndClose = () => {
    if (!activePermit) {
      setPermitSelectError('请先在上方「关联作业票字典」中选择目标作业票');
      return;
    }
    const newRows = draftRows.filter(r => !r.isSaved);
    if (newRows.length === 0) {
      onClose();
      return;
    }

    const autoCabin = permitAreaOptions[0]?.value || activePermit.confinedSpaceName || '';
    const normalizedNewRows = newRows.map(r => (r.cabinName.trim() ? r : { ...r, cabinName: autoCabin }));

    for (let i = 0; i < normalizedNewRows.length; i++) {
      const r = normalizedNewRows[i];
      const displayRowNum = draftRows.findIndex(item => item.id === r.id) + 1;
      if (!r.testTime.trim()) {
        setValidationError(`第 ${displayRowNum} 行「检测时间」不能为空`);
        return;
      }
      if (!r.cabinName.trim()) {
        setValidationError(`第 ${displayRowNum} 行未关联到舱室名称，请确认作业票作业区域信息`);
        return;
      }
      const isValidNum = (v: string) => v.trim() !== '' && Number.isFinite(Number(v));
      if (
        !isValidNum(r.o2Percent) ||
        !isValidNum(r.combustibleGasLel) ||
        !isValidNum(r.h2sPpm) ||
        !isValidNum(r.coPpm)
      ) {
        setValidationError(`第 ${displayRowNum} 行请完整填写氧气 O₂、可燃气 LEL、H₂S、CO 数值`);
        return;
      }
      if (r.conclusion !== 'qualified' && r.conclusion !== 'unqualified') {
        setValidationError(`第 ${displayRowNum} 行请选择「是否合格」结论`);
        return;
      }
      if (!r.testerName.trim()) {
        setValidationError(`第 ${displayRowNum} 行请选择「检测人」`);
        return;
      }
    }

    commitNewChecksToPermit(activePermit, normalizedNewRows);
    onClose();
  };

  const handleToggleSafetyMeasure = (key: keyof ConfinedSafetyMeasures) => {
    if (!activePermit) {
      setPermitSelectError('请先在上方「关联作业票字典」中选择目标作业票');
      return;
    }
    const updated: ConfinedSpacePermit = {
      ...activePermit,
      safetyMeasures: {
        ...activePermit.safetyMeasures,
        [key]: !activePermit.safetyMeasures[key]
      },
      updatedAt: formatLocalDateTime(new Date()) + ':00'
    };
    onUpdatePermit(updated);
  };

  const handleCheckAllSafetyMeasures = () => {
    if (!activePermit) {
      setPermitSelectError('请先在上方「关联作业票字典」中选择目标作业票');
      return;
    }
    const allChecked = SAFETY_MEASURE_ITEMS.every(item => activePermit.safetyMeasures[item.key]);
    const nextValue = !allChecked;
    const updated: ConfinedSpacePermit = {
      ...activePermit,
      safetyMeasures: {
        instrumentReliable: nextValue,
        gasDustQualified: nextValue,
        ventilationGood: nextValue,
        hatchBoardHung: nextValue,
        lightingElectricityGood: nextValue,
        ppeProvided: nextValue,
        toolsIntact: nextValue,
        guardianInPlace: nextValue
      },
      updatedAt: formatLocalDateTime(new Date()) + ':00'
    };
    onUpdatePermit(updated);
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4 overflow-y-auto animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-6xl overflow-hidden my-6 max-h-[92vh] flex flex-col"
        onClick={e => e.stopPropagation()}
      >
        {/* 顶部标题栏 */}
        <div className="px-6 py-4 bg-gradient-to-r from-slate-900 via-slate-900 to-cyan-950 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-cyan-600 flex items-center justify-center shadow-xs">
              <Activity className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-bold tracking-tight">
                  {mode === 'create' ? '新增气体检测 · 气体检测维护表' : '环境监测 · 气体检测维护表'}
                </h3>
                {activePermit ? (
                  <>
                    <span className="font-mono text-cyan-300 text-xs px-2 py-0.5 rounded bg-slate-800 border border-slate-700">
                      {activePermit.permitNo}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                        activePermit.level === 'level_1'
                          ? 'bg-red-500/20 text-red-300 border border-red-500/40'
                          : 'bg-blue-500/20 text-blue-300 border border-blue-500/40'
                      }`}
                    >
                      {activePermit.level === 'level_1' ? '一级有限空间' : '二级有限空间'}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-800 text-cyan-200 border border-slate-700">
                      {PERMIT_STATE_META[normalizePermitState(activePermit.status)].label}
                    </span>
                  </>
                ) : (
                  <span className="text-[11px] px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40 font-semibold">
                    待选择关联作业票
                  </span>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 主体区 */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
          {/* 关联作业票字典选择区 */}
          <div
            className={`p-3.5 rounded-xl border transition-colors space-y-2.5 ${
              permitSelectError
                ? 'bg-red-50/70 border-red-300'
                : 'bg-blue-50/50 border-blue-200'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                <BookOpen className="w-4 h-4 text-blue-600" />
                <span>
                  关联作业票字典 <span className="text-red-500">*</span>
                </span>
                <span className="text-[10px] font-normal px-2 py-0.5 rounded bg-white border border-blue-200 text-blue-700 font-mono">
                  待检测 {permitDictionary.length} 份
                </span>
              </label>

              {activePermit && (
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
                  <span>
                    监护人：<strong className="text-slate-900">{activePermit.guardian}</strong>
                  </span>
                </div>
              )}
            </div>

            <div>
              <select
                value={selectedPermitId}
                onChange={e => handleSelectPermitFromDictionary(e.target.value)}
                className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-900 focus:outline-none focus:border-blue-500 cursor-pointer"
              >
                <option value="">-- 请从待检测作业票字典中选择作业票 --</option>
                {permitDictionary.map(p => (
                  <option key={p.id} value={p.id}>
                    {p.permitNo} · {p.projectName} [{PERMIT_STATE_META[normalizePermitState(p.status)].shortLabel}]
                  </option>
                ))}
              </select>
            </div>

            {permitSelectError && (
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-red-600">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{permitSelectError}</span>
              </div>
            )}
          </div>

          {/* 表格工具栏 + 直接内联录入明细表 */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div className="font-bold text-slate-800 flex items-center gap-2 flex-wrap">
                <Activity className="w-4 h-4 text-cyan-600" />
                <span>气体检测记录明细表</span>
                <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-600">
                  共 {draftRows.length} 条记录
                </span>
                {activePermit && (
                  <span className="text-[10px] font-normal text-slate-500">
                    仅支持新增检测记录，保存并关闭后数据锁定不可修改与删除（参考标准：O₂ 19.5~23.5% · LEL ≤{maxLelLimit}% · H₂S ≤6ppm · CO ≤15ppm）
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleAddRow}
                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-bold text-xs flex items-center gap-1 shadow-2xs transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>新增一行</span>
                </button>
              </div>
            </div>

            {validationError && (
              <div className="px-4 py-2 bg-red-50 border-b border-red-200 flex items-center gap-1.5 text-[11px] font-semibold text-red-700">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{validationError}</span>
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-100/80 text-slate-600 border-b border-slate-200 text-[11px]">
                    <th className="py-2.5 px-2.5 w-8 text-center font-semibold">#</th>
                    <th className="py-2.5 px-2 w-[136px] font-semibold whitespace-nowrap">检测时间</th>
                    <th className="py-2.5 px-2.5 min-w-[175px] font-semibold">
                      舱室名称
                    </th>
                    <th className="py-2.5 px-2 w-[92px] text-center bg-cyan-50/80 border-x border-cyan-100">
                      <div className="font-extrabold text-cyan-900">氧气 O₂</div>
                    </th>
                    <th className="py-2.5 px-2 w-[92px] text-center bg-blue-50/80 border-r border-blue-100">
                      <div className="font-extrabold text-blue-900">可燃气 LEL</div>
                    </th>
                    <th className="py-2.5 px-2 w-[92px] text-center bg-emerald-50/80 border-r border-emerald-100">
                      <div className="font-extrabold text-emerald-900">H₂S (ppm)</div>
                    </th>
                    <th className="py-2.5 px-2 w-[92px] text-center bg-amber-50/80 border-r border-amber-100">
                      <div className="font-extrabold text-amber-900">CO (ppm)</div>
                    </th>
                    <th className="py-2.5 px-2.5 w-[124px] text-center font-semibold whitespace-nowrap">
                      是否合格 <span className="text-red-500">*</span>
                    </th>
                    <th className="py-2.5 px-2 w-[96px] font-medium text-slate-500 whitespace-nowrap">检测人</th>
                    <th className="py-2.5 px-2 w-16 text-center font-semibold whitespace-nowrap">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/80">
                  {!activePermit ? (
                    <tr>
                      <td colSpan={10} className="py-10 px-4 text-center text-slate-400 bg-slate-50/50">
                        请先在上方「关联作业票字典」中选择关联作业票，选择后即可通过「新增一行」录入气体检测数据。
                      </td>
                    </tr>
                  ) : draftRows.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="py-10 px-4 text-center text-slate-500 bg-slate-50/50">
                        <div className="space-y-2">
                          <div>气体检测记录明细表默认暂无数据，请点击新增检测记录</div>
                          <button
                            type="button"
                            onClick={handleAddRow}
                            className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-bold text-xs inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>新增第一条检测记录</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    draftRows.map((row, idx) => {
                      const matchedOption =
                        permitAreaOptions.find(opt => opt.value === row.cabinName) || permitAreaOptions[0];
                      const displayCabin =
                        row.cabinName.trim() || matchedOption?.value || activePermit.confinedSpaceName || '-';
                      const displayTitle = matchedOption?.label || displayCabin;
                      const currentTester = normalizePersonName(row.testerName);
                      const isOutOfPermit = Boolean(
                        currentTester && !personnelNameOptions.includes(currentTester)
                      );

                      if (row.isSaved) {
                        return (
                          <tr key={row.id} className="bg-slate-50/70 text-slate-600">
                            <td className="py-2 px-2.5 text-center font-mono text-slate-400 font-semibold">
                              {idx + 1}
                            </td>
                            <td className="py-2 px-2 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                              {row.testTime}
                            </td>
                            <td className="py-2 px-2">
                              <div
                                className="w-full px-2.5 py-1.5 bg-slate-100/80 border border-slate-200 rounded-md text-xs font-semibold text-slate-600 truncate max-w-[210px]"
                                title={displayTitle}
                              >
                                {displayCabin}
                              </div>
                            </td>
                            <td className="py-2 px-2 text-center font-mono tabular-nums text-sm font-bold text-cyan-800 bg-cyan-50/25 border-x border-cyan-100/70">
                              {row.o2Percent}%
                            </td>
                            <td className="py-2 px-2 text-center font-mono tabular-nums text-sm font-bold text-blue-800 bg-blue-50/25 border-r border-blue-100/70">
                              {row.combustibleGasLel}%
                            </td>
                            <td className="py-2 px-2 text-center font-mono tabular-nums text-sm font-bold text-emerald-800 bg-emerald-50/25 border-r border-emerald-100/70">
                              {row.h2sPpm}
                            </td>
                            <td className="py-2 px-2 text-center font-mono tabular-nums text-sm font-bold text-amber-800 bg-amber-50/25 border-r border-amber-100/70">
                              {row.coPpm}
                            </td>
                            <td className="py-2 px-2 text-center whitespace-nowrap">
                              {row.conclusion === 'qualified' ? (
                                <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                  合格
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-red-50 text-red-700 border border-red-200">
                                  不合格
                                </span>
                              )}
                            </td>
                            <td className="py-2 px-2 whitespace-nowrap text-slate-700 font-medium">
                              {currentTester || '-'}
                            </td>
                            <td className="py-2 px-2 text-center whitespace-nowrap">
                              <span
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-500 text-[10px] font-semibold"
                                title="已保存的检测记录已锁定，不可修改或删除"
                              >
                                <Lock className="w-3 h-3" />
                                <span>已锁定</span>
                              </span>
                            </td>
                          </tr>
                        );
                      }

                      return (
                        <tr key={row.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-2 px-2.5 text-center font-mono text-slate-400 font-semibold">
                            {idx + 1}
                          </td>

                          {/* 检测时间 */}
                          <td className="py-2 px-1.5">
                            <input
                              type="text"
                              value={row.testTime}
                              onChange={e => handleUpdateRowField(row.id, 'testTime', e.target.value)}
                              placeholder="YYYY-MM-DD HH:mm"
                              className="w-full px-2 py-1.5 bg-white border border-slate-200 rounded-md font-mono text-[11px] text-slate-700 focus:outline-none focus:border-blue-500"
                            />
                          </td>

                          {/* 舱室名称（根据上方关联作业票自动带出） */}
                          <td className="py-2 px-2">
                            <div
                              className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-md text-xs font-semibold text-slate-700 truncate max-w-[210px]"
                              title={displayTitle}
                            >
                              {displayCabin}
                            </div>
                          </td>

                          {/* 核心气体值 1: O2 */}
                          <td className="py-2 px-1.5 bg-cyan-50/35 border-x border-cyan-100/80">
                            <input
                              type="number"
                              step="0.1"
                              placeholder="如 20.8"
                              value={row.o2Percent}
                              onChange={e => handleUpdateRowField(row.id, 'o2Percent', e.target.value)}
                              className="w-full px-1.5 py-1.5 bg-white border border-cyan-300 rounded-md font-mono tabular-nums text-sm font-extrabold text-cyan-800 text-center placeholder:text-[11px] placeholder:font-normal placeholder:text-slate-300 focus:outline-none focus:ring-2 focus:ring-cyan-500/30 focus:border-cyan-500"
                            />
                          </td>

                          {/* 核心气体值 2: LEL */}
                          <td className="py-2 px-1.5 bg-blue-50/35 border-r border-blue-100/80">
                            <input
                              type="number"
                              step="0.1"
                              placeholder="如 0.2"
                              value={row.combustibleGasLel}
                              onChange={e => handleUpdateRowField(row.id, 'combustibleGasLel', e.target.value)}
                              className="w-full px-1.5 py-1.5 bg-white border border-blue-300 rounded-md font-mono tabular-nums text-sm font-extrabold text-blue-800 text-center placeholder:text-[11px] placeholder:font-normal placeholder:text-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                            />
                          </td>

                          {/* 核心气体值 3: H2S */}
                          <td className="py-2 px-1.5 bg-emerald-50/35 border-r border-emerald-100/80">
                            <input
                              type="number"
                              step="0.1"
                              placeholder="如 0"
                              value={row.h2sPpm}
                              onChange={e => handleUpdateRowField(row.id, 'h2sPpm', e.target.value)}
                              className="w-full px-1.5 py-1.5 bg-white border border-emerald-300 rounded-md font-mono tabular-nums text-sm font-extrabold text-emerald-800 text-center placeholder:text-[11px] placeholder:font-normal placeholder:text-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
                            />
                          </td>

                          {/* 核心气体值 4: CO */}
                          <td className="py-2 px-1.5 bg-amber-50/35 border-r border-amber-100/80">
                            <input
                              type="number"
                              step="1"
                              placeholder="如 0"
                              value={row.coPpm}
                              onChange={e => handleUpdateRowField(row.id, 'coPpm', e.target.value)}
                              className="w-full px-1.5 py-1.5 bg-white border border-amber-300 rounded-md font-mono tabular-nums text-sm font-extrabold text-amber-800 text-center placeholder:text-[11px] placeholder:font-normal placeholder:text-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500"
                            />
                          </td>

                          {/* 是否合格（默认空，需人工选择） */}
                          <td className="py-2 px-2 text-center whitespace-nowrap">
                            <div className="inline-flex rounded-md border border-slate-200 bg-slate-100 p-0.5 gap-0.5">
                              <button
                                type="button"
                                onClick={() => handleUpdateRowField(row.id, 'conclusion', 'qualified')}
                                className={`px-2 py-1 rounded text-[11px] font-bold transition-colors cursor-pointer ${
                                  row.conclusion === 'qualified'
                                    ? 'bg-emerald-600 text-white shadow-2xs'
                                    : 'text-slate-500 hover:text-emerald-700'
                                }`}
                              >
                                合格
                              </button>
                              <button
                                type="button"
                                onClick={() => handleUpdateRowField(row.id, 'conclusion', 'unqualified')}
                                className={`px-2 py-1 rounded text-[11px] font-bold transition-colors cursor-pointer ${
                                  row.conclusion === 'unqualified'
                                    ? 'bg-red-600 text-white shadow-2xs'
                                    : 'text-slate-500 hover:text-red-700'
                                }`}
                              >
                                不合格
                              </button>
                            </div>
                          </td>

                          {/* 检测人 */}
                          <td className="py-2 px-1.5">
                            <select
                              value={currentTester}
                              onChange={e => handleUpdateRowField(row.id, 'testerName', e.target.value)}
                              title="仅限选择当前作业票关联人员（申请人、监护人、审批人、操作人员）"
                              className="w-full px-2 py-1.5 bg-white border border-slate-200 rounded-md text-xs text-slate-700 focus:outline-none focus:border-blue-500 cursor-pointer"
                            >
                              {!currentTester && <option value="">请选择</option>}
                              {isOutOfPermit && (
                                <option value={currentTester} disabled>
                                  {currentTester}
                                </option>
                              )}
                              {personnelNameOptions.map(name => (
                                <option key={name} value={name}>
                                  {name}
                                </option>
                              ))}
                            </select>
                          </td>

                          {/* 删除行（仅未保存的新增行允许移除） */}
                          <td className="py-2 px-2 text-center">
                            <button
                              type="button"
                              onClick={() => handleDeleteRow(row.id)}
                              className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors cursor-pointer"
                              title="移除该新增行"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {activePermit && (
              <div className="px-3.5 py-2 bg-slate-50/70 border-t border-dashed border-slate-200 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={handleAddRow}
                  className="text-xs font-bold text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>继续新增一行检测记录</span>
                </button>
                {hasUnsavedChanges && (
                  <span className="text-[11px] text-amber-600 font-medium">
                    有新增待保存检测记录，请点击下方“保存并关闭”提交（保存后不可修改或删除）
                  </span>
                )}
              </div>
            )}
          </div>

          {/* 主要安全措施是否到位 (对应原件8项安全确认条目) */}
          <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-2.5">
            {(() => {
              const checkedCount = activePermit
                ? SAFETY_MEASURE_ITEMS.filter(item => activePermit.safetyMeasures[item.key]).length
                : 0;
              const allChecked = Boolean(activePermit) && checkedCount === SAFETY_MEASURE_ITEMS.length;
              return (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
                    <label className="text-xs font-bold text-slate-800 flex items-center gap-2">
                      <CheckCircle2 className={`w-4 h-4 ${allChecked ? 'text-emerald-600' : 'text-amber-600'}`} />
                      <span>主要安全措施是否到位 (对应原件8项安全确认条目)</span>
                    </label>
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`text-[11px] font-semibold font-mono tabular-nums ${
                          !activePermit
                            ? 'text-slate-500'
                            : allChecked
                              ? 'text-emerald-600'
                              : 'text-amber-700'
                        }`}
                      >
                        {!activePermit
                          ? '请先选择关联作业票'
                          : allChecked
                            ? '8项已全部复核到位'
                            : `已核验 ${checkedCount} / 8 项`}
                      </span>
                      <button
                        type="button"
                        disabled={!activePermit}
                        onClick={handleCheckAllSafetyMeasures}
                        className="px-2.5 py-1 bg-white hover:bg-emerald-50 disabled:opacity-50 disabled:cursor-not-allowed text-emerald-700 border border-emerald-300 rounded-md text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap"
                      >
                        {allChecked ? '取消全选' : '全部确认到位'}
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    {SAFETY_MEASURE_ITEMS.map(m => {
                      const isChecked = activePermit ? activePermit.safetyMeasures[m.key] : false;
                      return (
                        <label
                          key={m.key}
                          className={`flex items-center gap-2 p-2 rounded-lg border transition-colors ${
                            !activePermit
                              ? 'bg-white/70 border-slate-200 opacity-70 cursor-not-allowed'
                              : isChecked
                                ? 'bg-emerald-50/50 border-emerald-200 cursor-pointer'
                                : 'bg-white border-slate-200 hover:bg-slate-50 cursor-pointer'
                          }`}
                        >
                          <input
                            type="checkbox"
                            disabled={!activePermit}
                            checked={isChecked}
                            onChange={() => handleToggleSafetyMeasure(m.key)}
                            className="rounded text-emerald-600 focus:ring-emerald-500 cursor-pointer disabled:cursor-not-allowed"
                          />
                          <span className="text-slate-800 font-medium">{m.label}</span>
                        </label>
                      );
                    })}
                  </div>
                </>
              );
            })()}
          </div>
        </div>

        {/* 底部栏 */}
        <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="text-[11px] text-slate-500">
            遵循“先检测后审批”原则：检测记录保存并关闭后自动锁定不可修改或删除，仅可继续新增。
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
            >
              取消
            </button>
            {activePermit && (
              <button
                type="button"
                onClick={handleSaveAllAndClose}
                className="px-5 py-1.5 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-2xs transition-colors cursor-pointer inline-flex items-center gap-1.5"
              >
                <Check className="w-3.5 h-3.5" />
                <span>保存并关闭</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
