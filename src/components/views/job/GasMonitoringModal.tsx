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
  FileSpreadsheet,
  BookOpen,
  AlertCircle
} from 'lucide-react';
import {
  ConfinedPermitStatus,
  ConfinedSafetyMeasures,
  ConfinedSpacePermit,
  GasCheckRecordItem,
  SAFETY_MEASURE_ITEMS,
  evaluateLatestGasChecks,
  formatLocalDateTime
} from '@/src/data/confinedSpacePermitData';
import { getStoredWorkfaces } from '@/src/data/workfaceData';
import { GasBatchImportModal } from './GasBatchImportModal';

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
  cabinName: string;
  o2Percent: string;
  combustibleGasLel: string;
  h2sPpm: string;
  coPpm: string;
  conclusion: 'qualified' | 'unqualified';
  testerName: string;
  testerRole: string;
  instrumentNo: string;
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

function toEditableRow(rec: GasCheckRecordItem): EditableGasRow {
  return {
    id: rec.id,
    cabinName: rec.cabinName,
    o2Percent: String(rec.o2Percent),
    combustibleGasLel: String(rec.combustibleGasLel),
    h2sPpm: String(rec.h2sPpm),
    coPpm: String(rec.coPpm),
    conclusion: rec.conclusion,
    testerName: normalizePersonName(rec.testerName),
    testerRole: rec.testerRole || '专职气体检测员',
    instrumentNo: rec.instrumentNo,
    testTime: rec.testTime,
    checkType: rec.checkType === 'after_interruption' ? 'routine' : rec.checkType
  };
}

function toRecordItem(row: EditableGasRow, fallbackCabin: string): GasCheckRecordItem {
  const parseNum = (val: string, fallback: number) => {
    const n = Number(val);
    return Number.isFinite(n) && val.trim() !== '' ? n : fallback;
  };
  return {
    id: row.id,
    cabinName: row.cabinName.trim() || fallbackCabin,
    o2Percent: parseNum(row.o2Percent, 0),
    combustibleGasLel: parseNum(row.combustibleGasLel, 0),
    h2sPpm: parseNum(row.h2sPpm, 0),
    coPpm: parseNum(row.coPpm, 0),
    conclusion: row.conclusion,
    testerName: normalizePersonName(row.testerName) || '检测人员',
    testerRole: row.testerRole || '专职气体检测员',
    instrumentNo: row.instrumentNo.trim() || 'DET-GAS-4IN1-008',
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
  const [showBatchModal, setShowBatchModal] = useState<boolean>(false);
  const [draftRows, setDraftRows] = useState<EditableGasRow[]>([]);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState<boolean>(false);

  const allSourcePermits = useMemo<ConfinedSpacePermit[]>(
    () => (permits && permits.length > 0 ? permits : permit ? [permit] : []),
    [permits, permit]
  );

  // 关联作业票字典列表（筛选待检测/需复测作业票，并始终保留当前已选中的作业票）
  const permitDictionary = useMemo<ConfinedSpacePermit[]>(() => {
    const pendingDetection = allSourcePermits.filter(p => {
      if (permit && p.id === permit.id) return true;
      if (selectedPermitId && p.id === selectedPermitId) return true;
      const isActive =
        p.status === 'draft' ||
        p.status === 'pending_approval' ||
        p.status === 'approved' ||
        p.status === 'working';
      if (!isActive) return false;
      const evalResult = evaluateLatestGasChecks(p.gasChecks || []);
      return !evalResult.hasChecks || !evalResult.latestQualified || p.status === 'working';
    });
    const rank = (s: ConfinedPermitStatus) =>
      s === 'pending_approval' ? 0 : s === 'approved' ? 1 : s === 'working' ? 2 : 3;
    return [...pendingDetection].sort((a, b) => rank(a.status) - rank(b.status));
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

  // 构建一条新的默认内联录入行
  const createDefaultRow = (
    target: ConfinedSpacePermit,
    existingRows: EditableGasRow[]
  ): EditableGasRow => {
    const areaOptions = getPermitAreaOptions(target);
    const defaultCabin = areaOptions[0]?.value || target.confinedSpaceName || '';
    const lastRow = existingRows[existingRows.length - 1];
    const defaultType: GasCheckType = target.status === 'working' ? 'routine' : 'initial';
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
      cabinName: defaultCabin,
      o2Percent: '20.8',
      combustibleGasLel: '0.2',
      h2sPpm: '0',
      coPpm: '3',
      conclusion: 'qualified',
      testerName: defaultTester,
      testerRole: defaultType === 'routine' ? '专职监护人' : '专职气体检测员',
      instrumentNo: lastRow?.instrumentNo || target.gasChecks?.[0]?.instrumentNo || 'DET-GAS-4IN1-008',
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
      setDraftRows(target.gasChecks.map(toEditableRow));
      setHasUnsavedChanges(false);
    } else {
      // 尚无检测记录时自动带出 1 条空白可编辑行，直接开始填写
      setDraftRows([createDefaultRow(target, [])]);
      setHasUnsavedChanges(true);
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

  const commitChecksToPermit = (target: ConfinedSpacePermit, rowsToSave: EditableGasRow[]) => {
    const areaOptions = getPermitAreaOptions(target);
    const fallbackCabin = areaOptions[0]?.value || target.confinedSpaceName;
    const nextChecks = rowsToSave.map(row => toRecordItem(row, fallbackCabin));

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
    // 切换作业票前自动保存当前作业票的已填修改
    if (activePermit && hasUnsavedChanges && nextPermitId !== activePermit.id) {
      commitChecksToPermit(activePermit, draftRows);
    }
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

  // 表格内更新单元格
  const handleUpdateRowField = <K extends keyof EditableGasRow>(
    rowId: string,
    field: K,
    value: EditableGasRow[K]
  ) => {
    setValidationError('');
    setDraftRows(prev => prev.map(row => (row.id === rowId ? { ...row, [field]: value } : row)));
    setHasUnsavedChanges(true);
  };

  // 表格内删除一行
  const handleDeleteRow = (rowId: string) => {
    setValidationError('');
    setDraftRows(prev => prev.filter(row => row.id !== rowId));
    setHasUnsavedChanges(true);
  };

  // 批量表格导入提交（同步更新表格内行并立即保存）
  const handleBatchImportSubmit = (importedRecords: GasCheckRecordItem[], modeImport: 'append' | 'replace') => {
    if (!activePermit) return;
    const importedEditable = importedRecords.map(toEditableRow);
    const nextRows = modeImport === 'replace' ? importedEditable : [...draftRows, ...importedEditable];
    setDraftRows(nextRows);
    commitChecksToPermit(activePermit, nextRows);
    setShowBatchModal(false);
  };

  const handleSaveAllAndClose = () => {
    if (!activePermit) {
      setPermitSelectError('请先在上方「关联作业票字典」中选择目标作业票');
      return;
    }
    const autoCabin = permitAreaOptions[0]?.value || activePermit.confinedSpaceName || '';
    const normalizedRows = draftRows.map(r => (r.cabinName.trim() ? r : { ...r, cabinName: autoCabin }));
    const missingCabinIdx = normalizedRows.findIndex(r => !r.cabinName.trim());
    if (missingCabinIdx >= 0) {
      setValidationError(`第 ${missingCabinIdx + 1} 行未关联到舱室名称，请确认作业票作业区域信息`);
      return;
    }
    commitChecksToPermit(activePermit, normalizedRows);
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
                    {p.permitNo} · {p.projectName}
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
                    支持直接在表格中录入、修改、新增与删除行（参考标准：O₂ 19.5~23.5% · LEL ≤{maxLelLimit}% · H₂S ≤6ppm · CO ≤15ppm）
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

                <button
                  type="button"
                  disabled={!activePermit}
                  onClick={() => setShowBatchModal(true)}
                  className="px-3 py-1.5 bg-cyan-600 hover:bg-cyan-500 disabled:bg-slate-300 disabled:cursor-not-allowed text-white rounded-lg font-bold text-xs flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>手工批量导入</span>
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
                    <th className="py-2.5 px-2 w-[132px] font-medium text-slate-500 whitespace-nowrap">仪器编号</th>
                    <th className="py-2.5 px-2 w-12 text-center font-semibold whitespace-nowrap">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/80">
                  {!activePermit ? (
                    <tr>
                      <td colSpan={11} className="py-10 px-4 text-center text-slate-400 bg-slate-50/50">
                        请先在上方「关联作业票字典」中选择关联作业票，选择后即可直接在表格中录入气体检测数据。
                      </td>
                    </tr>
                  ) : draftRows.length === 0 ? (
                    <tr>
                      <td colSpan={11} className="py-10 px-4 text-center text-slate-500 bg-slate-50/50">
                        <div className="space-y-2">
                          <div>当前作业票暂无气体检测记录</div>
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
                    draftRows.map((row, idx) => (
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

                        {/* 舱室名称（根据上方关联作业票自动带出，无需手动选择） */}
                        <td className="py-2 px-2">
                          {(() => {
                            const matchedOption =
                              permitAreaOptions.find(opt => opt.value === row.cabinName) || permitAreaOptions[0];
                            const displayCabin =
                              row.cabinName.trim() || matchedOption?.value || activePermit.confinedSpaceName || '-';
                            const displayTitle = matchedOption?.label || displayCabin;
                            return (
                              <div
                                className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-md text-xs font-semibold text-slate-700 truncate max-w-[210px]"
                                title={displayTitle}
                              >
                                {displayCabin}
                              </div>
                            );
                          })()}
                        </td>

                        {/* 核心气体值 1: O2 */}
                        <td className="py-2 px-1.5 bg-cyan-50/35 border-x border-cyan-100/80">
                          <input
                            type="number"
                            step="0.1"
                            value={row.o2Percent}
                            onChange={e => handleUpdateRowField(row.id, 'o2Percent', e.target.value)}
                            className="w-full px-1.5 py-1.5 bg-white border border-cyan-300 rounded-md font-mono tabular-nums text-sm font-extrabold text-cyan-800 text-center focus:outline-none focus:ring-2 focus:ring-cyan-500/30 focus:border-cyan-500"
                          />
                        </td>

                        {/* 核心气体值 2: LEL */}
                        <td className="py-2 px-1.5 bg-blue-50/35 border-r border-blue-100/80">
                          <input
                            type="number"
                            step="0.1"
                            value={row.combustibleGasLel}
                            onChange={e => handleUpdateRowField(row.id, 'combustibleGasLel', e.target.value)}
                            className="w-full px-1.5 py-1.5 bg-white border border-blue-300 rounded-md font-mono tabular-nums text-sm font-extrabold text-blue-800 text-center focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                          />
                        </td>

                        {/* 核心气体值 3: H2S */}
                        <td className="py-2 px-1.5 bg-emerald-50/35 border-r border-emerald-100/80">
                          <input
                            type="number"
                            step="0.1"
                            value={row.h2sPpm}
                            onChange={e => handleUpdateRowField(row.id, 'h2sPpm', e.target.value)}
                            className="w-full px-1.5 py-1.5 bg-white border border-emerald-300 rounded-md font-mono tabular-nums text-sm font-extrabold text-emerald-800 text-center focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
                          />
                        </td>

                        {/* 核心气体值 4: CO */}
                        <td className="py-2 px-1.5 bg-amber-50/35 border-r border-amber-100/80">
                          <input
                            type="number"
                            step="1"
                            value={row.coPpm}
                            onChange={e => handleUpdateRowField(row.id, 'coPpm', e.target.value)}
                            className="w-full px-1.5 py-1.5 bg-white border border-amber-300 rounded-md font-mono tabular-nums text-sm font-extrabold text-amber-800 text-center focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500"
                          />
                        </td>

                        {/* 是否合格（人工选择） */}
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

                        {/* 辅助字段：检测人（仅限当前作业票相关人员：申请人、监护人、审批人、入舱施工人员） */}
                        <td className="py-2 px-1.5">
                          {(() => {
                            const currentTester = normalizePersonName(row.testerName);
                            const isOutOfPermit = Boolean(
                              currentTester && !personnelNameOptions.includes(currentTester)
                            );
                            return (
                              <select
                                value={currentTester}
                                onChange={e => handleUpdateRowField(row.id, 'testerName', e.target.value)}
                                title="仅限选择当前作业票关联人员（申请人、监护人、审批人、入舱人员）"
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
                            );
                          })()}
                        </td>

                        {/* 辅助字段：仪器编号 */}
                        <td className="py-2 px-1.5">
                          <input
                            type="text"
                            value={row.instrumentNo}
                            onChange={e => handleUpdateRowField(row.id, 'instrumentNo', e.target.value)}
                            placeholder="仪器编号"
                            className="w-full px-2 py-1.5 bg-white border border-slate-200 rounded-md font-mono text-[11px] text-slate-700 focus:outline-none focus:border-blue-500"
                          />
                        </td>

                        {/* 删除行 */}
                        <td className="py-2 px-2 text-center">
                          <button
                            type="button"
                            onClick={() => handleDeleteRow(row.id)}
                            className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors cursor-pointer"
                            title="删除该行记录"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))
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
                    表格内容已修改，请点击下方“保存”按钮提交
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
            遵循“先检测后审批”原则：检测记录保存且达标后，作业票方可在「作业票审批」中审核通过。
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

      {/* 气体检测表格批量导入子弹窗 */}
      {showBatchModal && activePermit && (
        <GasBatchImportModal
          isOpen={showBatchModal}
          permit={activePermit}
          currentUser={currentUser}
          onClose={() => setShowBatchModal(false)}
          onImportRecords={handleBatchImportSubmit}
        />
      )}
    </div>
  );
}
