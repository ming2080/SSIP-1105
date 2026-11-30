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
  BookOpen, 
  Plus, 
  Search, 
  RotateCcw, 
  Download, 
  Eye, 
  Flame, 
  ShieldAlert, 
  ShieldCheck, 
  Clock, 
  Building2, 
  CheckCircle2, 
  AlertTriangle, 
  Wind, 
  Radio, 
  FileText,
  SlidersHorizontal,
  Info,
  Sparkles,
  ExternalLink,
  Phone,
  HardHat,
  FileSignature,
  Zap,
  Bot,
  Cpu,
  RefreshCw,
  Edit3,
  X
} from 'lucide-react';
import { 
  ConfinedSpacePermit, 
  ConfinedSpaceLevel, 
  ConfinedPermitStatus, 
  evaluateLatestGasChecks,
  getStoredConfinedPermits, 
  saveStoredConfinedPermits, 
  getAvailableConfinedWorkfaces
} from '@/src/data/confinedSpacePermitData';
import { WorkfaceRecord } from '@/src/data/workfaceData';
import { MOCK_PROJECTS } from '@/src/data/mockProjects';
import { ViewType } from '@/src/types';
import { ConfinedSpacePermitModal } from './ConfinedSpacePermitModal';
import { ConfinedSpacePermitDetailModal } from './ConfinedSpacePermitDetailModal';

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

  // 展开状态控制
  const [isRegulationsExpanded, setIsRegulationsExpanded] = useState<boolean>(false);
  const [isShowUnpermittedDrawer, setIsShowUnpermittedDrawer] = useState<boolean>(false);

  // 弹窗状态
  const [isCreateModalOpen, setIsCreateModalOpen] = useState<boolean>(false);
  const [selectedPermitForDetail, setSelectedPermitForDetail] = useState<ConfinedSpacePermit | null>(null);
  const [detailModalTab, setDetailModalTab] = useState<'overview' | 'gas' | 'approval' | 'closure'>('overview');
  const [detailModalReadOnly, setDetailModalReadOnly] = useState<boolean>(true);
  const [autoOpenCloseModal, setAutoOpenCloseModal] = useState<boolean>(false);
  const [preselectedWfIdForCreate, setPreselectedWfIdForCreate] = useState<string | undefined>(undefined);
  const [editingPermit, setEditingPermit] = useState<ConfinedSpacePermit | null>(null);

  // 打开纯预览 (查看详情，只读，不能操作)
  const handleViewDetail = (p: ConfinedSpacePermit) => {
    setDetailModalTab('overview');
    setDetailModalReadOnly(true);
    setAutoOpenCloseModal(false);
    setSelectedPermitForDetail(p);
  };

  // 打开完工确认验收入口（可操作模式并直接弹出验收弹窗）
  const handleOpenCloseAcceptance = (p: ConfinedSpacePermit) => {
    setDetailModalTab('closure');
    setDetailModalReadOnly(false);
    setAutoOpenCloseModal(true);
    setSelectedPermitForDetail(p);
  };

  // 自动化联动配置模式 ('full_auto': 感知+刷卡全自动, 'time_auto': 时间与检测到达自动, 'manual': 严格手动干预)
  const [autoEngineMode, setAutoEngineMode] = useState<'full_auto' | 'time_auto' | 'manual'>('full_auto');
  const [autoEngineLogs, setAutoEngineLogs] = useState<Array<{ id: string; time: string; text: string; type: 'start' | 'close' }>>([
    { id: '1', time: '10:15', text: '【全自动挂牌】[SE-2026-1108] 舱口RFID刷卡感应首批4名作业人员进舱，系统自动切换至【作业中 (已挂牌)】', type: 'start' },
    { id: '2', time: '09:30', text: '【无人撤场销号】[SE-2026-1104] 舱口智能网关侦测在舱人数归零持续10分钟，三联单自动安全归档销号', type: 'close' }
  ]);

  // 模拟物联网/感知系统自动触发开工或销号
  const handleSimulateAutoTrigger = (permitId: string, action: 'auto_start' | 'auto_close') => {
    const permit = permits.find(p => p.id === permitId);
    if (!permit) return;

    if (action === 'auto_start') {
      const updated: ConfinedSpacePermit = {
        ...permit,
        status: 'working',
        isBoardHung: true,
        enteredWorkerCount: permit.enteredWorkerCount || 0,
        lastRoutineCheckTime: new Date().toISOString().replace('T', ' ').substring(0, 16),
        updatedAt: new Date().toISOString().replace('T', ' ').substring(0, 19)
      };
      handleUpdatePermit(updated);
      setAutoEngineLogs(prev => [
        { id: String(Date.now()), time: new Date().toTimeString().substring(0, 5), text: `【感知自动挂牌】单号 ${permit.permitNo} (${permit.confinedSpaceName}) 舱口传感器感应首人刷卡，自动亮绿灯挂牌开工`, type: 'start' },
        ...prev.slice(0, 4)
      ]);
    } else {
      const updated: ConfinedSpacePermit = {
        ...permit,
        status: 'completed',
        enteredWorkerCount: 0,
        closeConfirmation: permit.closeConfirmation || {
          confirmerName: '舱口智能感知系统 (RFID无人撤场销号)',
          confirmTime: new Date().toISOString().replace('T', ' ').substring(0, 16),
          toolsCleared: true,
          cablesPipesRemoved: true,
          fireExtinguished: true,
          personnelCleared: true,
          boardRemoved: true,
          signatureText: '舱口物联网传感器侦测在舱全员撤离且零人在舱，自动三联归档销号',
          archiveType: '三联归档完成 (白:申请部门 / 红:安环部 / 蓝:劳务公司)'
        },
        updatedAt: new Date().toISOString().replace('T', ' ').substring(0, 19)
      };
      handleUpdatePermit(updated);
      setAutoEngineLogs(prev => [
        { id: String(Date.now()), time: new Date().toTimeString().substring(0, 5), text: `【无人撤场销号】单号 ${permit.permitNo} (${permit.confinedSpaceName}) 舱口无人感知监测在舱归零，自动完成销号与三联归档`, type: 'close' },
        ...prev.slice(0, 4)
      ]);
    }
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

  // 筛选后的作业票列表
  const filteredPermits = useMemo(() => {
    return permits.filter(p => {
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
  }, [permits, searchKeyword, levelFilter, projectFilter, spaceFilter]);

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
  };

  // 打开修改被驳回作业票弹窗
  const handleEditRejectedPermit = (p: ConfinedSpacePermit) => {
    setPreselectedWfIdForCreate(undefined);
    setEditingPermit(p);
    setIsCreateModalOpen(true);
  };

  // 提交新增或修改作业票
  const handlePermitModalSubmit = (submittedPermit: ConfinedSpacePermit) => {
    if (editingPermit) {
      handleUpdatePermit(submittedPermit);
    } else {
      handleAddPermit(submittedPermit);
    }
  };

  // 从关联空间快速办理审批表
  const handleFastApplyForWorkface = (wfId: string) => {
    setEditingPermit(null);
    setPreselectedWfIdForCreate(wfId);
    setIsCreateModalOpen(true);
  };

  // 导出审批台账 (三联归档汇总)
  const handleExportCsv = () => {
    const statusLabelMap: Record<ConfinedPermitStatus, string> = {
      draft: '未生效',
      pending_approval: '未生效',
      approved: '待开工',
      working: '作业中',
      suspended: '作业中',
      completed: '已完工',
      rejected: '待修改',
      cancelled: '已作废'
    };

    const headers = [
      '审批表单号', '作业等级', '项目编码', '工程船舶', '船厂区域', '作业区域', '分层舱位',
      '申请部门/班组', '申请人', '专职监护人', '入舱作业人员', '计划作业时间', '状态',
      '气体检测结论', '舱口挂牌', '在舱人数', '完工验收闭环'
    ];
    const rows = filteredPermits.map(p => {
      const evalResult = evaluateLatestGasChecks(p.gasChecks || []);
      const gasConclusion = !evalResult.hasChecks
        ? '待检测'
        : !evalResult.latestQualified
          ? '检测异常'
          : '已检测达标';

      return [
        p.permitNo,
        p.level === 'level_1' ? '一级' : '二级',
        p.projectId,
        `"${p.projectName}"`,
        `"${p.dockingArea}"`,
        `"${p.confinedSpaceName}"`,
        `"${p.modelLevelName}"`,
        `"${p.department}"`,
        p.applicant,
        p.guardian,
        `"${p.workers.join('、')}"`,
        `"${p.workStartTime} ~ ${p.workEndTime}"`,
        statusLabelMap[p.status] || p.status,
        gasConclusion,
        p.isBoardHung ? '已挂牌' : '未挂牌',
        p.status === 'working' ? (p.enteredWorkerCount ?? 0) : 0,
        p.closeConfirmation ? `已验收(${p.closeConfirmation.confirmerName})` : '未闭环'
      ];
    });
    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `福建东南造船_有限空间作业审批台账_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      {/* 主面板容器：有限空间作业审批表主表与内嵌多点气体检测台账 */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        {/* 顶部筛选与搜索工具栏 */}
        <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-white">
          <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[280px]">
            {/* 搜索 */}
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

            {/* 作业等级筛选 */}
            <select
              value={levelFilter}
              onChange={(e) => setLevelFilter(e.target.value)}
              className="text-xs py-1.5 px-2.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-700 focus:outline-hidden focus:ring-1 focus:ring-blue-500"
            >
              <option value="all">全部作业等级</option>
              <option value="level_1">一级有限空间 (特涂/狭小焊接)</option>
              <option value="level_2">二级有限空间 (普通受限)</option>
            </select>

            {/* 船舶工程筛选 */}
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

            {/* 关联舱室筛选 */}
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

            {(searchKeyword || levelFilter !== 'all' || projectFilter !== 'all' || spaceFilter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setSearchKeyword('');
                  setLevelFilter('all');
                  setProjectFilter('all');
                  setSpaceFilter('all');
                }}
                className="text-xs text-blue-600 hover:text-blue-800 flex items-center gap-1 cursor-pointer font-medium"
              >
                <RotateCcw className="w-3 h-3" />
                <span>重置</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="text-xs text-slate-500 font-medium hidden sm:block">
              共 <strong className="text-blue-600 font-bold">{filteredPermits.length}</strong> 份审批表
            </div>

            <button
              type="button"
              onClick={handleExportCsv}
              className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg border border-slate-300 flex items-center gap-1.5 transition-all cursor-pointer"
              title="导出审批台账与三联归档汇总"
            >
              <Download className="w-3.5 h-3.5 text-slate-600" />
              <span>导出台账</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setEditingPermit(null);
                setPreselectedWfIdForCreate(undefined);
                setIsCreateModalOpen(true);
              }}
              className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold rounded-lg shadow-2xs flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>作业票申请</span>
            </button>
          </div>
        </div>

        {/* 综合审批表列表 (集成关联作业面 + 气体检测台账 + 全生命周期核验) */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50/90 text-slate-600 border-b border-slate-200 font-semibold select-none">
                <th className="py-3 px-3 whitespace-nowrap">审批单号</th>
                <th className="py-3 px-3 whitespace-nowrap">申请人</th>
                <th className="py-3 px-3 whitespace-nowrap">申请部门</th>
                <th className="py-3 px-3 whitespace-nowrap">等级</th>
                <th className="py-3 px-3 whitespace-nowrap">作业区域</th>
                <th className="py-3 px-3 whitespace-nowrap">造船项目</th>
                <th className="py-3 px-3 whitespace-nowrap">作业时间</th>
                <th className="py-3 px-3 whitespace-nowrap">监护人/安全员</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredPermits.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-400">
                    <FileCheck2 className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                    <div>暂无符合筛选条件的有限空间作业审批表</div>
                  </td>
                </tr>
              ) : (
                filteredPermits.map((p) => {
                  return (
                      <tr key={p.id} className="hover:bg-blue-50/20 transition-colors">

                        {/* 审批单号 */}
                        <td className="py-3 px-3 font-mono font-bold text-slate-900 text-xs whitespace-nowrap">
                          {p.permitNo}
                        </td>

                        {/* 申请人 */}
                        <td className="py-3 px-3 whitespace-nowrap">
                          <div className="text-slate-900 font-semibold flex items-center gap-1.5">
                            <span>{p.applicant}</span>
                          </div>
                        </td>

                        {/* 申请部门 */}
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span className="text-slate-700">{p.department}</span>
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

                        {/* 作业区域 */}
                        <td className="py-3 px-3">
                          {(() => {
                            const spaces = getPermitSpaces(p);
                            const primary = spaces[0];
                            const extraCount = spaces.length - 1;
                            const isPopoverOpen = activeSpacePopover?.permitId === p.id;
                            return (
                              <div className="flex items-center gap-1.5 min-w-0 max-w-[230px]">
                                <Layers className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                                <span
                                  className="font-bold text-slate-800 truncate"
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
                                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold font-mono shrink-0 border transition-colors cursor-pointer ${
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
                        <td className="py-3 px-3">
                          <span className="text-slate-700 font-medium">{p.projectName}</span>
                        </td>

                        {/* 作业时间 */}
                        <td className="py-3 px-3 whitespace-nowrap">
                          <div className="text-[11px] text-slate-800 font-semibold flex items-center gap-1 font-mono">
                            <Clock className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                            <span>{p.workStartTime.substring(5, 16)} ~ {p.workEndTime.substring(5, 16)}</span>
                          </div>
                        </td>

                        {/* 专职监护 */}
                        <td className="py-3 px-3 whitespace-nowrap">
                          <div className="flex items-center gap-1 text-slate-800">
                            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            <span className="font-bold">{p.guardian}</span>
                            <span className="text-[10px] text-slate-400 font-mono">({p.guardianPhone})</span>
                          </div>
                        </td>

                        {/* 操作 */}
                        <td className="py-3 px-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5 justify-end flex-nowrap whitespace-nowrap">
                            {p.status === 'working' && (
                              <button
                                type="button"
                                onClick={() => handleOpenCloseAcceptance(p)}
                                className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-500 text-white rounded font-bold text-xs transition-colors cursor-pointer inline-flex items-center gap-1 shadow-2xs whitespace-nowrap shrink-0"
                                title="全员撤出清点与确认验收闭环销号"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>确认验收</span>
                              </button>
                            )}
                            {p.status === 'rejected' && (
                              <button
                                type="button"
                                onClick={() => handleEditRejectedPermit(p)}
                                className="px-2.5 py-1 bg-amber-600 hover:bg-amber-500 text-white rounded font-bold text-xs transition-colors cursor-pointer inline-flex items-center gap-1 shadow-2xs whitespace-nowrap shrink-0"
                                title="修改被驳回的作业票内容并重新提交审核"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                                <span>修改</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleViewDetail(p)}
                              className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded font-semibold text-xs transition-colors cursor-pointer inline-flex items-center gap-1 border border-slate-300 whitespace-nowrap shrink-0"
                              title="查看作业票只读全量详情"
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

      {/* 弹窗：办理 / 修改有限空间作业审批表 */}
      {isCreateModalOpen && (
        <ConfinedSpacePermitModal
          isOpen={isCreateModalOpen}
          onClose={() => {
            setIsCreateModalOpen(false);
            setEditingPermit(null);
          }}
          onSubmit={handlePermitModalSubmit}
          preselectedWorkfaceId={preselectedWfIdForCreate}
          editingPermit={editingPermit}
        />
      )}

      {/* 弹窗：审批表核验与全生命周期管控 (作业前/中/后闭环) */}
      {selectedPermitForDetail && (
        <ConfinedSpacePermitDetailModal
          isOpen={Boolean(selectedPermitForDetail)}
          permit={selectedPermitForDetail}
          currentUser={currentUser}
          onClose={() => {
            setSelectedPermitForDetail(null);
            setAutoOpenCloseModal(false);
          }}
          onUpdatePermit={handleUpdatePermit}
          initialTab={detailModalTab}
          isReadOnly={detailModalReadOnly}
          autoOpenCloseModal={autoOpenCloseModal}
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
