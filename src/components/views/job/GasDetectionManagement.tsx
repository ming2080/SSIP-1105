/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * 福建东南造船有限公司 - 气体检测管理中心 (Gas Detection Management)
 * 提供全厂有限空间作业气体检测台账查询、超标预警、每2小时动态复测合规监测、
 * 单条/批量Excel导入及与作业票审批/现场作业实时双向联动功能。
 */

import React, { useState, useMemo, useEffect } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Eye,
  Plus,
  RotateCcw,
  Search,
  X,
  Calendar
} from 'lucide-react';
import {
  ConfinedSpacePermit,
  GasCheckRecordItem,
  SAFETY_MEASURE_ITEMS,
  evaluateLatestGasChecks,
  getGasRetestStatus,
  getStoredConfinedPermits,
  saveStoredConfinedPermits
} from '@/src/data/confinedSpacePermitData';
import {
  CanonicalPermitState,
  PERMIT_STATE_META,
  PERMIT_STATE_MACHINE_LIST,
  normalizePermitState
} from '@/src/data/permitStateMachine';
import { getStoredProjects, getEquivalentProjectIds } from '@/src/data/mockProjects';
import { APP_EVENTS, onAppEvents } from '@/src/lib/eventBus';
import { ViewType } from '@/src/types';
import { GasMonitoringModal } from './GasMonitoringModal';
import { ConfinedSpacePermitDetailModal } from './ConfinedSpacePermitDetailModal';

interface GasDetectionManagementProps {
  currentUser?: { username: string; role: string; name: string };
  onNavigate?: (view: ViewType) => void;
}

type GasDetectionStatus = 'pending' | 'detected' | 'retest_needed' | 'abnormal';

interface PermitGasRow {
  permit: ConfinedSpacePermit;
  canonicalState: CanonicalPermitState;
  detectionStatus: GasDetectionStatus;
  records: GasCheckRecordItem[];
  latestRecord: GasCheckRecordItem | null;
  qualifiedCount: number;
  unqualifiedCount: number;
  testers: string[];
}

function getPermitGasDetectionStatus(permit: ConfinedSpacePermit): GasDetectionStatus {
  const evalResult = evaluateLatestGasChecks(permit.gasChecks || []);
  if (!evalResult.hasChecks) {
    return 'pending';
  }
  if (!evalResult.latestQualified) {
    return 'abnormal';
  }
  if (normalizePermitState(permit.status) === 'working' && getGasRetestStatus(permit).isOverdue) {
    return 'retest_needed';
  }
  return 'detected';
}

function getPermitMaxLelLimit(permit: ConfinedSpacePermit): number {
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
}

function getOperationScenarioLabel(permit: ConfinedSpacePermit): string {
  if (permit.specialOperations.coating) return '涂装作业 (≤10%)';
  if (
    permit.specialOperations.gasCutting ||
    permit.specialOperations.manualArcWelding ||
    permit.specialOperations.argonArcWelding ||
    permit.specialOperations.co2Welding
  ) {
    return '动火作业 (≤1%)';
  }
  return '常规作业 (≤5%)';
}

export function GasDetectionManagement({ currentUser, onNavigate }: GasDetectionManagementProps) {
  const [permits, setPermits] = useState<ConfinedSpacePermit[]>(() => getStoredConfinedPermits());
  const [projects, setProjects] = useState(() => getStoredProjects());

  useEffect(() => {
    const handleSync = () => {
      setPermits(getStoredConfinedPermits());
      setProjects(getStoredProjects());
    };
    return onAppEvents(
      [APP_EVENTS.CONFINED_PERMIT_CHANGED, APP_EVENTS.SHIPYARD_PROJECTS_UPDATED],
      handleSync
    );
  }, []);

  // 筛选条件
  const [searchKeyword, setSearchKeyword] = useState<string>('');
  const [permitFilter, setPermitFilter] = useState<string>('all');
  const [levelFilter, setLevelFilter] = useState<string>('all');
  const [projectFilter, setProjectFilter] = useState<string>('all');
  const [detectionStatusFilter, setDetectionStatusFilter] = useState<'all' | GasDetectionStatus>('all');
  const [measureStatusFilter, setMeasureStatusFilter] = useState<'all' | 'all_ok' | 'pending'>('all');
  const [stateFilter, setStateFilter] = useState<'all' | CanonicalPermitState>('all');
  const [testStartDate, setTestStartDate] = useState<string>('');
  const [testEndDate, setTestEndDate] = useState<string>('');

  // 弹窗状态
  const [monitoringPermitId, setMonitoringPermitId] = useState<string | null>(null);
  const [isCreateMonitoringOpen, setIsCreateMonitoringOpen] = useState<boolean>(false);
  const [detailPermitId, setDetailPermitId] = useState<string | null>(null);
  const [detailGasKey, setDetailGasKey] = useState<{ permitId: string; recordId?: string } | null>(null);

  const monitoringPermit = useMemo(
    () => (monitoringPermitId ? permits.find(p => p.id === monitoringPermitId) || null : null),
    [permits, monitoringPermitId]
  );

  const detailPermit = useMemo(
    () => (detailPermitId ? permits.find(p => p.id === detailPermitId) || null : null),
    [permits, detailPermitId]
  );

  const detailGasPermitContext = useMemo(() => {
    if (!detailGasKey) return null;
    const permit = permits.find(p => p.id === detailGasKey.permitId);
    if (!permit) return null;
    const sortedChecks = [...(permit.gasChecks || [])].sort((a, b) =>
      (b.testTime || '').localeCompare(a.testTime || '')
    );
    if (sortedChecks.length === 0) return null;
    const activeRecord =
      (detailGasKey.recordId ? sortedChecks.find(g => g.id === detailGasKey.recordId) : undefined) ||
      sortedChecks.find(g => g.conclusion === 'unqualified') ||
      sortedChecks[0];
    return {
      permit,
      records: sortedChecks,
      record: activeRecord,
      maxLelLimit: getPermitMaxLelLimit(permit)
    };
  }, [permits, detailGasKey]);

  const handleUpdatePermit = (updatedPermit: ConfinedSpacePermit) => {
    const nextPermits = permits.map(p => (p.id === updatedPermit.id ? updatedPermit : p));
    setPermits(nextPermits);
    saveStoredConfinedPermits(nextPermits);
  };

  // 按作业票聚合气体检测数据（严格同步 8 状态机：草稿不纳入；已作废仅在存在历史检测记录时保留只读查看）
  const allPermitRows = useMemo<PermitGasRow[]>(() => {
    return permits
      .filter(permit => {
        const canonicalState = normalizePermitState(permit.status);
        if (canonicalState === 'draft') {
          return false;
        }
        return (
          canonicalState !== 'cancelled' ||
          Boolean(permit.gasChecks && permit.gasChecks.length > 0)
        );
      })
      .map(permit => {
        const canonicalState = normalizePermitState(permit.status);
        const sortedChecks = [...(permit.gasChecks || [])].sort((a, b) =>
          (b.testTime || '').localeCompare(a.testTime || '')
        );
        const testers: string[] = [];
        let qualifiedCount = 0;
        let unqualifiedCount = 0;

        for (const rec of sortedChecks) {
          if (rec.conclusion === 'qualified') {
            qualifiedCount += 1;
          } else {
            unqualifiedCount += 1;
          }
          if (rec.testerName && !testers.includes(rec.testerName)) {
            testers.push(rec.testerName);
          }
        }

        return {
          permit,
          canonicalState,
          detectionStatus: getPermitGasDetectionStatus(permit),
          records: sortedChecks,
          latestRecord: sortedChecks[0] || null,
          qualifiedCount,
          unqualifiedCount,
          testers
        };
      })
      .sort((a, b) => {
        const timeA = a.latestRecord?.testTime || a.permit.updatedAt || '';
        const timeB = b.latestRecord?.testTime || b.permit.updatedAt || '';
        return timeB.localeCompare(timeA);
      });
  }, [permits]);

  // 过滤主列表（多维度查询 + 最近检测时间段）
  const filteredRows = useMemo(() => {
    const rangeStart = testStartDate && testEndDate && testStartDate > testEndDate ? testEndDate : testStartDate;
    const rangeEnd = testStartDate && testEndDate && testStartDate > testEndDate ? testStartDate : testEndDate;
    const selectedProj = projectFilter !== 'all' ? projects.find(pr => pr.id === projectFilter) : undefined;
    const equivalentProjIds = projectFilter !== 'all' ? getEquivalentProjectIds(projectFilter) : [];

    return allPermitRows.filter(row => {
      const { permit, canonicalState, detectionStatus, records, latestRecord } = row;
      if (stateFilter !== 'all' && canonicalState !== stateFilter) return false;
      if (permitFilter !== 'all' && permit.id !== permitFilter) return false;
      if (levelFilter !== 'all' && permit.level !== levelFilter) return false;
      if (projectFilter !== 'all') {
        const matchProject =
          equivalentProjIds.includes(permit.projectId) ||
          (selectedProj ? permit.projectName === selectedProj.name : false);
        if (!matchProject) return false;
      }
      if (detectionStatusFilter !== 'all' && detectionStatus !== detectionStatusFilter) return false;
      if (measureStatusFilter !== 'all') {
        const allMeasuresOk = SAFETY_MEASURE_ITEMS.every(item => permit.safetyMeasures[item.key]);
        if (measureStatusFilter === 'all_ok' && !allMeasuresOk) return false;
        if (measureStatusFilter === 'pending' && allMeasuresOk) return false;
      }
      if (rangeStart || rangeEnd) {
        if (!latestRecord?.testTime) return false;
        const testDate = latestRecord.testTime.trim().slice(0, 10);
        if (!testDate) return false;
        if (rangeStart && testDate < rangeStart) return false;
        if (rangeEnd && testDate > rangeEnd) return false;
      }
      if (searchKeyword.trim()) {
        const q = searchKeyword.trim().toLowerCase();
        const matchPermit =
          permit.permitNo.toLowerCase().includes(q) ||
          permit.projectName.toLowerCase().includes(q) ||
          permit.department.toLowerCase().includes(q) ||
          permit.applicant.toLowerCase().includes(q) ||
          permit.guardian.toLowerCase().includes(q) ||
          permit.confinedSpaceName.toLowerCase().includes(q) ||
          (permit.confinedSpaceCode || '').toLowerCase().includes(q);
        const matchRecord = records.some(
          r =>
            r.cabinName.toLowerCase().includes(q) ||
            r.testerName.toLowerCase().includes(q) ||
            (r.instrumentNo || '').toLowerCase().includes(q)
        );
        if (!matchPermit && !matchRecord) return false;
      }
      return true;
    });
  }, [
    allPermitRows,
    projects,
    stateFilter,
    permitFilter,
    levelFilter,
    projectFilter,
    detectionStatusFilter,
    measureStatusFilter,
    testStartDate,
    testEndDate,
    searchKeyword
  ]);

  const filteredRecordCount = useMemo(
    () => filteredRows.reduce((sum, row) => sum + row.records.length, 0),
    [filteredRows]
  );

  const hasActiveFilters = Boolean(
    searchKeyword ||
      permitFilter !== 'all' ||
      levelFilter !== 'all' ||
      projectFilter !== 'all' ||
      detectionStatusFilter !== 'all' ||
      measureStatusFilter !== 'all' ||
      stateFilter !== 'all' ||
      testStartDate ||
      testEndDate
  );

  const handleResetFilters = () => {
    setSearchKeyword('');
    setPermitFilter('all');
    setLevelFilter('all');
    setProjectFilter('all');
    setDetectionStatusFilter('all');
    setMeasureStatusFilter('all');
    setStateFilter('all');
    setTestStartDate('');
    setTestEndDate('');
  };

  return (
    <div className="space-y-4">
      {/* 筛选栏 + 气体检测管理列表 */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="p-3.5 border-b border-slate-200 space-y-2.5 bg-white">
          {/* 第一行：主搜索 + 关键快捷下拉 + 汇总统计与操作按钮 */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[260px]">
              <div className="relative w-60">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchKeyword}
                  onChange={e => setSearchKeyword(e.target.value)}
                  placeholder="搜作业票/船舶/舱室/检测人/仪器..."
                  className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-hidden focus:ring-1 focus:ring-blue-500"
                />
              </div>

              <select
                value={permitFilter}
                onChange={e => setPermitFilter(e.target.value)}
                className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 focus:outline-hidden focus:ring-1 focus:ring-blue-500 max-w-[205px] truncate"
                title="关联作业票筛选"
              >
                <option value="all">关联作业票（全部）</option>
                {allPermitRows.map(({ permit: p, canonicalState }) => (
                  <option key={p.id} value={p.id}>
                    {p.permitNo} · {p.projectName} [{PERMIT_STATE_META[canonicalState].shortLabel}]
                  </option>
                ))}
              </select>

              <select
                value={levelFilter}
                onChange={e => setLevelFilter(e.target.value)}
                className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 focus:outline-hidden focus:ring-1 focus:ring-blue-500"
                title="按作业等级筛选"
              >
                <option value="all">全部作业等级</option>
                <option value="level_1">一级有限空间</option>
                <option value="level_2">二级有限空间</option>
              </select>

              <select
                value={projectFilter}
                onChange={e => setProjectFilter(e.target.value)}
                className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 focus:outline-hidden focus:ring-1 focus:ring-blue-500 max-w-[185px] truncate"
                title="按船舶项目筛选"
              >
                <option value="all">全部船舶项目</option>
                {projects.map(proj => (
                  <option key={proj.id} value={proj.id}>
                    {proj.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
              <span className="text-xs text-slate-500 font-medium hidden sm:inline whitespace-nowrap">
                共 <strong className="text-blue-600 font-bold">{filteredRows.length}</strong> 份作业票 ·{' '}
                <strong className="text-slate-700 font-bold">{filteredRecordCount}</strong> 条测点
              </span>

              <button
                type="button"
                onClick={() => {
                  setMonitoringPermitId(null);
                  setIsCreateMonitoringOpen(true);
                }}
                className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>新增气体检测</span>
              </button>
            </div>
          </div>

          {/* 第二行：检测结论、安全措施、单据状态与最近检测时间段筛选 */}
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={detectionStatusFilter}
              onChange={e => setDetectionStatusFilter(e.target.value as 'all' | GasDetectionStatus)}
              className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 focus:outline-hidden focus:ring-1 focus:ring-blue-500"
              title="按气体检测结论状态筛选"
            >
              <option value="all">全部检测结论</option>
              <option value="pending">待检测</option>
              <option value="detected">检测合格</option>
              <option value="retest_needed">待2h复测</option>
              <option value="abnormal">检测超标异常</option>
            </select>

            <select
              value={measureStatusFilter}
              onChange={e => setMeasureStatusFilter(e.target.value as 'all' | 'all_ok' | 'pending')}
              className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 focus:outline-hidden focus:ring-1 focus:ring-blue-500"
              title="按安全措施落实情况筛选"
            >
              <option value="all">全部安全措施</option>
              <option value="all_ok">8/8 全部到位</option>
              <option value="pending">存在待落实措施</option>
            </select>

            <select
              value={stateFilter}
              onChange={e => setStateFilter(e.target.value as 'all' | CanonicalPermitState)}
              className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 focus:outline-hidden focus:ring-1 focus:ring-blue-500"
              title="按作业票单据状态筛选"
            >
              <option value="all">全部单据状态</option>
              {PERMIT_STATE_MACHINE_LIST.filter(meta => meta.state !== 'draft').map(meta => (
                <option key={meta.state} value={meta.state}>
                  {meta.label}
                </option>
              ))}
            </select>

            {/* 最近检测时间段选择 */}
            <div className="flex items-center gap-1.5 px-2.5 py-1 bg-slate-50 border border-slate-200 rounded-lg text-xs">
              <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className="text-slate-500 whitespace-nowrap">检测时间</span>
              <input
                type="date"
                value={testStartDate}
                onChange={e => setTestStartDate(e.target.value)}
                aria-label="检测开始日期"
                className="bg-transparent text-xs text-slate-700 focus:outline-hidden cursor-pointer"
              />
              <span className="text-slate-400">至</span>
              <input
                type="date"
                value={testEndDate}
                onChange={e => setTestEndDate(e.target.value)}
                aria-label="检测结束日期"
                className="bg-transparent text-xs text-slate-700 focus:outline-hidden cursor-pointer"
              />
              {(testStartDate || testEndDate) && (
                <button
                  type="button"
                  onClick={() => {
                    setTestStartDate('');
                    setTestEndDate('');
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
                onClick={handleResetFilters}
                className="px-2.5 py-1.5 text-xs text-blue-600 hover:text-blue-800 hover:bg-blue-50 rounded-lg font-medium flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3 h-3" />
                <span>重置筛选</span>
              </button>
            )}
          </div>
        </div>

        {/* 气体检测管理主表（每列单一字段，默认直接展示待检测与已检测作业票） */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50/90 text-slate-500 border-b border-slate-200 text-[11px] font-semibold">
                <th className="py-2.5 px-4 whitespace-nowrap">关联作业票</th>
                <th className="py-2.5 px-3 text-center whitespace-nowrap">作业等级</th>
                <th className="py-2.5 px-3">船舶项目</th>
                <th className="py-2.5 px-3 whitespace-nowrap">最近检测时间</th>
                <th className="py-2.5 px-3 whitespace-nowrap">检测人</th>
                <th className="py-2.5 px-3 text-center whitespace-nowrap">安全措施</th>
                <th className="py-2.5 px-3 whitespace-nowrap">单据状态</th>
                <th className="py-2.5 px-4 text-right whitespace-nowrap">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    <Activity className="w-8 h-8 mx-auto mb-2 opacity-30" />
                    <p className="font-medium text-slate-500">暂无符合条件的气体检测记录</p>
                    <p className="text-[11px] mt-1">可调整筛选条件，或点击右上角“新增气体检测”录入采样数据</p>
                  </td>
                </tr>
              ) : (
                filteredRows.map(row => {
                  const { permit, canonicalState, detectionStatus, latestRecord, testers } = row;
                  const stateMeta = PERMIT_STATE_META[canonicalState];
                  const canMaintainGas = canonicalState === 'pending_approval' || canonicalState === 'working';
                  const checkedMeasuresCount = SAFETY_MEASURE_ITEMS.filter(
                    item => permit.safetyMeasures[item.key]
                  ).length;
                  const allMeasuresOk = checkedMeasuresCount === SAFETY_MEASURE_ITEMS.length;

                  return (
                    <tr
                      key={permit.id}
                      className={`hover:bg-slate-50/90 transition-colors ${
                        detectionStatus === 'abnormal'
                          ? 'bg-red-50/35 border-l-2 border-l-red-500'
                          : detectionStatus === 'pending'
                            ? 'bg-amber-50/25 border-l-2 border-l-amber-400'
                            : ''
                      }`}
                    >
                      {/* 1. 关联作业票 */}
                      <td className="py-3 px-4 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setDetailPermitId(permit.id)}
                          className="font-mono font-bold text-blue-600 hover:underline cursor-pointer whitespace-nowrap"
                          title="查看作业票详情"
                        >
                          {permit.permitNo}
                        </button>
                      </td>

                      {/* 2. 作业等级 */}
                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold whitespace-nowrap ${
                            permit.level === 'level_1'
                              ? 'bg-red-50 text-red-700 border border-red-200'
                              : 'bg-blue-50 text-blue-700 border border-blue-200'
                          }`}
                        >
                          {permit.level === 'level_1' ? '一级' : '二级'}
                        </span>
                      </td>

                      {/* 3. 船舶项目 */}
                      <td className="py-3 px-3 max-w-[200px]">
                        <div className="font-semibold text-slate-800 truncate" title={permit.projectName}>
                          {permit.projectName}
                        </div>
                      </td>

                      {/* 5. 最近检测时间 */}
                      <td className="py-3 px-3 whitespace-nowrap font-mono tabular-nums text-slate-700 font-medium">
                        {latestRecord ? latestRecord.testTime : <span className="text-slate-400">-</span>}
                      </td>

                      {/* 6. 检测人 */}
                      <td className="py-3 px-3 whitespace-nowrap text-slate-800 font-medium">
                        {testers.length > 0 ? testers.join('、') : <span className="text-slate-400">-</span>}
                      </td>

                      {/* 7. 安全措施 */}
                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-mono font-semibold border ${
                            allMeasuresOk
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-amber-50 text-amber-700 border-amber-200'
                          }`}
                        >
                          {checkedMeasuresCount}/{SAFETY_MEASURE_ITEMS.length} {allMeasuresOk ? '已到位' : '待落实'}
                        </span>
                      </td>

                      {/* 8. 单据状态（同步作业票状态机） */}
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${stateMeta.badgeClass}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${stateMeta.dotClass}`} />
                          <span>{stateMeta.label}</span>
                        </span>
                      </td>

                      {/* 9. 操作 */}
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {latestRecord ? (
                            <>
                              <button
                                type="button"
                                onClick={() => setDetailGasKey({ permitId: permit.id, recordId: latestRecord.id })}
                                className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 rounded text-[11px] font-semibold cursor-pointer transition-colors inline-flex items-center gap-1 whitespace-nowrap"
                                title="查看该作业票全部气体检测明细与安全措施"
                              >
                                <Eye className="w-3 h-3 text-blue-600" />
                                <span>详情</span>
                              </button>
                              {canMaintainGas && (
                                <button
                                  type="button"
                                  onClick={() => setMonitoringPermitId(permit.id)}
                                  className="px-2.5 py-1 bg-cyan-50 hover:bg-cyan-100 text-cyan-700 border border-cyan-200 rounded text-[11px] font-semibold cursor-pointer transition-colors whitespace-nowrap"
                                >
                                  维护检测
                                </button>
                              )}
                            </>
                          ) : canMaintainGas ? (
                            <button
                              type="button"
                              onClick={() => setMonitoringPermitId(permit.id)}
                              className="px-2.5 py-1 bg-cyan-600 hover:bg-cyan-700 text-white rounded text-[11px] font-bold cursor-pointer transition-colors inline-flex items-center gap-1 whitespace-nowrap"
                            >
                              <Activity className="w-3 h-3" />
                              <span>录入检测</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setDetailPermitId(permit.id)}
                              className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 rounded text-[11px] font-semibold cursor-pointer transition-colors inline-flex items-center gap-1 whitespace-nowrap"
                            >
                              <Eye className="w-3 h-3 text-blue-600" />
                              <span>详情</span>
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

        {/* 底部汇总与法定判定标准条 */}
        <div className="px-4 py-2.5 bg-slate-50/70 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
          <div className="font-mono tabular-nums">
            共展示 <strong className="text-slate-800">{filteredRows.length}</strong> 份作业票 · 合计{' '}
            <strong className="text-slate-800">{filteredRecordCount}</strong> 条采样测点记录
          </div>
          <div className="font-mono text-slate-400">
            合规限值：O₂ 19.5%~23.5% · 动火 LEL ≤1% / 涂装 ≤10% · H₂S ≤6ppm · CO ≤15ppm
          </div>
        </div>
      </div>

      {/* 弹窗：新增气体检测 / 气体检测维护表 (同一页面样式 + 关联作业票字典) */}
      {(monitoringPermit || isCreateMonitoringOpen) && (
        <GasMonitoringModal
          isOpen={Boolean(monitoringPermit) || isCreateMonitoringOpen}
          mode={isCreateMonitoringOpen && !monitoringPermit ? 'create' : 'maintain'}
          permit={monitoringPermit}
          permits={permits}
          currentUser={currentUser}
          onClose={() => {
            setMonitoringPermitId(null);
            setIsCreateMonitoringOpen(false);
          }}
          onUpdatePermit={handleUpdatePermit}
        />
      )}

      {/* 弹窗：气体检测记录详情（含该作业票全部采样测点明细与8项安全措施） */}
      {detailGasPermitContext && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto"
          onClick={() => {
            setDetailGasKey(null);
          }}
        >
          <div
            className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-5xl overflow-hidden my-6 max-h-[90vh] flex flex-col"
            onClick={e => e.stopPropagation()}
          >
            {(() => {
              const totalPoints = detailGasPermitContext.records.length;
              const latestEval = evaluateLatestGasChecks(detailGasPermitContext.records);
              return (
                <div className="px-6 py-4 bg-gradient-to-r from-slate-900 via-slate-900 to-cyan-950 text-white flex items-center justify-between shrink-0">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-lg bg-cyan-600 flex items-center justify-center shadow-xs">
                      <Activity className="w-5 h-5 text-white" />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-bold tracking-tight">气体检测详情</h3>
                        <span className="font-mono text-cyan-300 text-xs px-2 py-0.5 rounded bg-slate-800 border border-slate-700">
                          {detailGasPermitContext.permit.permitNo}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                            latestEval.latestQualified
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                              : 'bg-red-500/20 text-red-300 border border-red-500/40'
                          }`}
                        >
                          {latestEval.latestQualified
                            ? latestEval.totalUnqualifiedCount > 0
                              ? `复测已达标 (共${totalPoints}条)`
                              : totalPoints > 1
                                ? `已检测达标 (${totalPoints}点)`
                                : '已检测达标'
                            : `检测异常 (${latestEval.latestUnqualifiedCount}/${latestEval.latestRoundChecks.length}点超标)`}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300 mt-0.5">
                        {detailGasPermitContext.permit.confinedSpaceName} · {detailGasPermitContext.permit.projectName}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setDetailGasKey(null);
                    }}
                    className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              );
            })()}

            <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
              {/* 关联作业票基础信息 */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                <div>
                  <span className="text-[11px] text-slate-500 block">作业等级</span>
                  <span className="font-semibold text-slate-900 mt-0.5 block">
                    {detailGasPermitContext.permit.level === 'level_1' ? '一级有限空间' : '二级有限空间'}
                  </span>
                </div>
                <div>
                  <span className="text-[11px] text-slate-500 block">作业场景</span>
                  <span className="font-semibold text-slate-900 mt-0.5 block">
                    {getOperationScenarioLabel(detailGasPermitContext.permit)}
                  </span>
                </div>
                <div>
                  <span className="text-[11px] text-slate-500 block">关联监护人</span>
                  <span className="font-semibold text-slate-900 mt-0.5 block">
                    {detailGasPermitContext.permit.guardian || '-'}
                  </span>
                </div>
                <div>
                  <span className="text-[11px] text-slate-500 block">采样测点总数</span>
                  <span className="font-mono font-bold text-slate-900 mt-0.5 block">
                    共 {detailGasPermitContext.records.length} 条检测记录
                  </span>
                </div>
              </div>

              {/* 该作业票全部采样测点明细表 */}
              <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-2xs">
                <div className="px-4 py-2.5 bg-slate-50/80 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-2">
                  <div className="font-bold text-slate-800 flex items-center gap-1.5">
                    <Activity className="w-3.5 h-3.5 text-blue-600" />
                    <span>气体检测记录明细表</span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-600">
                      共 {detailGasPermitContext.records.length} 条记录
                    </span>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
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
                      {detailGasPermitContext.records.map((rec, idx) => {
                        const o2Bad = rec.o2Percent < 19.5 || rec.o2Percent > 23.5;
                        const lelBad = rec.combustibleGasLel > detailGasPermitContext.maxLelLimit;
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
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* 主要安全措施是否到位 (对应原件8项安全确认条目) */}
              <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-2.5">
                {(() => {
                  const checkedCount = SAFETY_MEASURE_ITEMS.filter(
                    item => detailGasPermitContext.permit.safetyMeasures[item.key]
                  ).length;
                  const allChecked = checkedCount === SAFETY_MEASURE_ITEMS.length;
                  return (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
                        <div className="text-xs font-bold text-slate-800 flex items-center gap-2">
                          <CheckCircle2
                            className={`w-4 h-4 ${allChecked ? 'text-emerald-600' : 'text-amber-600'}`}
                          />
                          <span>主要安全措施是否到位 (对应原件8项安全确认条目)</span>
                        </div>
                        <span
                          className={`text-[11px] font-semibold font-mono tabular-nums ${
                            allChecked ? 'text-emerald-600' : 'text-amber-700'
                          }`}
                        >
                          {allChecked ? '8项已全部复核到位' : `已核验 ${checkedCount} / 8 项`}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                        {SAFETY_MEASURE_ITEMS.map(item => {
                          const isOk = detailGasPermitContext.permit.safetyMeasures[item.key];
                          return (
                            <div
                              key={item.key}
                              className={`flex items-center justify-between gap-2 p-2.5 rounded-lg border ${
                                isOk
                                  ? 'bg-emerald-50/50 border-emerald-200 text-emerald-900'
                                  : 'bg-white border-red-200 text-red-700'
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                {isOk ? (
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                ) : (
                                  <AlertTriangle className="w-3.5 h-3.5 text-red-600 shrink-0" />
                                )}
                                <span className="font-medium truncate">{item.label}</span>
                              </div>
                              <span
                                className={`text-[10px] font-bold shrink-0 px-1.5 py-0.5 rounded ${
                                  isOk ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'
                                }`}
                              >
                                {isOk ? '到位' : '未落实'}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </>
                  );
                })()}
              </div>
            </div>

            <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end shrink-0">
              <button
                type="button"
                onClick={() => {
                  setDetailGasKey(null);
                }}
                className="px-5 py-1.5 text-xs font-bold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
              >
                关闭
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 弹窗：作业票只读详情 */}
      {detailPermit && (
        <ConfinedSpacePermitDetailModal
          isOpen={Boolean(detailPermit)}
          permit={detailPermit}
          currentUser={currentUser}
          onClose={() => setDetailPermitId(null)}
          onUpdatePermit={handleUpdatePermit}
          initialTab="gas"
          isReadOnly={true}
        />
      )}
    </div>
  );
}
