/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * 船舶建造项目 - 有限空间配置模态框
 * 业务定位：
 * 1. 按分层结构清晰列出有限空间舱位网格，支持“允许作业 / 封舱”两状态切换
 * 2. 安全员/监护人为同一人员设置，支持姓名、标签号、所在班组、手机号 4 项信息检索选择
 * 3. 支持统一批量设定状态与安全员/监护人，选择后直接变更，无需额外点击应用
 */

import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Search,
  Check,
  Trash2,
  Save,
  Box,
  Sparkles,
  Users,
  ShieldCheck,
  CheckSquare,
  Square
} from 'lucide-react';
import {
  WorkfaceRecord,
  getStoredWorkfaces,
  saveStoredWorkfaces,
  SHIPYARD_SAFETY_OFFICERS,
  SafetyOfficerItem
} from '@/src/data/workfaceData';
import {
  INITIAL_PERSONNEL_ITEMS,
  DhrPersonnelItem
} from '@/src/data/dhrPersonnelData';
import { CreatedProjectData } from './CreateProjectModal';

export interface PersonnelCandidate {
  id: string;
  name: string;        // 姓名
  tagCode: string;     // 标签号
  department: string;  // 所在班组
  phone: string;       // 手机号
}

interface ProjectConfinedSpaceModalProps {
  isOpen: boolean;
  project: CreatedProjectData;
  onClose: () => void;
  onSuccess?: (msg: string) => void;
}

type SpaceStatusValue = '允许作业' | '封舱';

export function ProjectConfinedSpaceModal({
  isOpen,
  project,
  onClose,
  onSuccess
}: ProjectConfinedSpaceModalProps) {
  const [allWorkfaces, setAllWorkfaces] = useState<WorkfaceRecord[]>(() => getStoredWorkfaces());
  const [projectWorkfaces, setProjectWorkfaces] = useState<WorkfaceRecord[]>([]);

  // 单卡片搜索与下拉浮层状态
  const [searchTerms, setSearchTerms] = useState<Record<string, string>>({});
  const [activeDropdownWfId, setActiveDropdownWfId] = useState<string | null>(null);

  // 统一批量设定状态
  const [selectedWfIds, setSelectedWfIds] = useState<string[]>([]);
  const [batchPersonnel, setBatchPersonnel] = useState<PersonnelCandidate[]>([]);
  const [batchSearch, setBatchSearch] = useState<string>('');
  const [isBatchDropdownOpen, setIsBatchDropdownOpen] = useState<boolean>(false);
  const [batchNotice, setBatchNotice] = useState<string | null>(null);

  // 构建精简人员候选库（仅包含：姓名、标签号、所在班组、手机号）
  const personnelPool = useMemo<PersonnelCandidate[]>(() => {
    const list: PersonnelCandidate[] = [];
    const addedKeys = new Set<string>();

    SHIPYARD_SAFETY_OFFICERS.forEach(so => {
      const key = `${so.name}_${so.tagCode || ''}`;
      if (!addedKeys.has(key)) {
        addedKeys.add(key);
        list.push({
          id: so.id,
          name: so.name,
          tagCode: so.tagCode || '未配卡',
          department: so.department || '安监部',
          phone: so.phone || '-'
        });
      }
    });

    let rawPersons: DhrPersonnelItem[] = INITIAL_PERSONNEL_ITEMS;
    try {
      const stored = localStorage.getItem('shipyard_personnel_list');
      if (stored) {
        rawPersons = JSON.parse(stored);
      }
    } catch {
      // ignore
    }

    rawPersons.forEach(p => {
      const key = `${p.name}_${p.tagCode || ''}`;
      if (!addedKeys.has(key)) {
        addedKeys.add(key);
        list.push({
          id: p.empID,
          name: p.name,
          tagCode: p.tagCode || '未配卡',
          department: p.deptname?.split('//').pop() || p.deptname || '造船作业组',
          phone: p.cellphone || '-'
        });
      }
    });

    return list;
  }, []);

  // 监听及初始化当前船舶项目的有限空间
  useEffect(() => {
    if (!isOpen || !project) return;

    const reloadWorkfaces = (all: WorkfaceRecord[]) => {
      setAllWorkfaces(all);
      const matched = all.filter(wf => {
        const isProjectBelonging = wf.belongingType === 'project';
        const isProjectIdMatch = wf.projectId === project.id;
        const isProjectNameMatch = wf.projectName === project.name;
        const isShipCodeMatch = !!(project.shipCode && wf.shipCode === project.shipCode);
        const isModelNameMatch = !!(project.name && (wf.shipModelName?.includes(project.name) || project.name.includes(wf.shipModelName || '')));
        const isLinkedMatch = !!(wf.linkedProjectIds && wf.linkedProjectIds.includes(project.id));

        return (isProjectBelonging && (isProjectIdMatch || isProjectNameMatch || isShipCodeMatch || isModelNameMatch)) || isLinkedMatch;
      });
      setProjectWorkfaces(matched);
    };

    reloadWorkfaces(getStoredWorkfaces());
    setSearchTerms({});
    setActiveDropdownWfId(null);
    setSelectedWfIds([]);
    setBatchPersonnel([]);
    setBatchSearch('');
    setIsBatchDropdownOpen(false);
    setBatchNotice(null);

    const handleUpdated = (e: CustomEvent<WorkfaceRecord[]>) => {
      const list = e.detail || getStoredWorkfaces();
      reloadWorkfaces(list);
    };

    window.addEventListener('workfaces_updated', handleUpdated as EventListener);
    return () => window.removeEventListener('workfaces_updated', handleUpdated as EventListener);
  }, [isOpen, project]);

  // 按分层结构聚合有限空间舱位
  const layerGroups = useMemo(() => {
    const groups: Record<string, WorkfaceRecord[]> = {};

    projectWorkfaces.forEach(wf => {
      const layer = wf.shipModelLayerName || wf.modelLevelName || '主甲板层';
      if (!groups[layer]) {
        groups[layer] = [];
      }
      groups[layer].push(wf);
    });

    return groups;
  }, [projectWorkfaces]);

  if (!isOpen || !project) return null;

  const toOfficerItems = (list: PersonnelCandidate[], roleLabel: string): SafetyOfficerItem[] =>
    list.map(item => ({
      id: item.id,
      name: item.name,
      phone: item.phone,
      department: item.department,
      role: roleLabel,
      certNumber: '',
      tagCode: item.tagCode
    }));

  // 统一写入安全员/监护人字段（两者对应同一批人）
  const applyPersonnelToWorkface = (
    wf: WorkfaceRecord,
    updated: PersonnelCandidate[]
  ): WorkfaceRecord => {
    const names = updated.map(item => item.name).join('、');
    const phone = updated[0]?.phone || '';
    const officerItems = toOfficerItems(updated, '安全员/监护人');
    return {
      ...wf,
      safetyOfficers: officerItems,
      safetyOfficer: names,
      safetyOfficerPhone: phone,
      guardians: officerItems,
      guardian: names,
      guardianPhone: phone
    };
  };

  // 自动填充该船型典型分层有限空间
  const handleAutoInitSpaces = () => {
    const prefix = project.shipCode ? project.shipCode.replace('HULL-', '') : 'PRJ';
    const presets: Array<{ name: string; layer: string; code: string }> = [
      { name: '1#液货舱密闭作业舱', layer: '货舱层 (中舱)', code: `WF-${prefix}-01` },
      { name: '2#主货舱双层隔舱', layer: '货舱层 (中舱)', code: `WF-${prefix}-02` },
      { name: '1#双层底压载水舱', layer: '双层底/底部舱区', code: `WF-${prefix}-03` },
      { name: '2#底部滑油深井舱', layer: '双层底/底部舱区', code: `WF-${prefix}-04` },
      { name: '主机机舱轴隧区', layer: '机舱区', code: `WF-${prefix}-05` },
      { name: '辅机与发电机隔舱', layer: '机舱区', code: `WF-${prefix}-06` },
      { name: '艏尖舱压载水柜', layer: '艏尖舱/艉尖舱', code: `WF-${prefix}-07` },
      { name: '甲板下电缆管隧', layer: '主甲板层', code: `WF-${prefix}-08` }
    ];

    const defaultPerson = personnelPool[0] || {
      id: 'SO-01',
      name: '周卫国',
      tagCode: 'TAG-SO-01',
      department: '安全环保班组',
      phone: '13812345601'
    };

    const nowStr = new Date().toISOString().replace('T', ' ').substring(0, 19);
    const defaultItems = toOfficerItems([defaultPerson], '安全员/监护人');

    const newWfs: WorkfaceRecord[] = presets.map((p, idx) => ({
      id: `WF-${project.id}-${Date.now()}-${idx}`,
      code: p.code,
      name: p.name,
      workfaceType: '有限空间',
      sortOrder: idx + 1,
      belongingType: 'project',
      projectId: project.id,
      projectName: project.name,
      shipCode: project.shipCode || '',
      dockingArea: project.dockingArea || '船台',
      shipModelLayerName: p.layer,
      modelLevelName: p.layer,
      workType: '密闭舱室作业',
      riskLevel: '重大风险(红)',
      status: '允许作业',
      safetyOfficer: defaultPerson.name,
      safetyOfficerPhone: defaultPerson.phone,
      safetyOfficers: defaultItems,
      guardian: defaultPerson.name,
      guardianPhone: defaultPerson.phone,
      guardians: defaultItems,
      teamName: '造船工程搭载队',
      teamLeader: '班组长',
      teamLeaderPhone: '',
      currentPersonnelCount: 0,
      currentPersonnel: [],
      boundBaseStations: [],
      boundGasDetectors: [],
      boundCameras: [],
      boundAlarms: [],
      safetyMeasures: ['强制通风', '气体检测'],
      description: '',
      createdAt: nowStr,
      updatedAt: nowStr
    }));

    setProjectWorkfaces(newWfs);
  };

  // 状态归一化解析函数 (两状态模型：允许作业 / 封舱)
  const normalizeSpaceStatus = (status: string): SpaceStatusValue => {
    if (
      status === '封舱' ||
      status === '已封舱' ||
      status === 'sealed' ||
      status === '禁止进入' ||
      status === 'forbidden' ||
      status === 'restricted' ||
      status === '禁入中' ||
      status === 'paused' ||
      status === '封锁' ||
      status === 'completed'
    ) {
      return '封舱';
    }
    return '允许作业';
  };

  // 修改单个有限空间的状态 (允许作业 / 封舱)
  const handleUpdateSpaceStatus = (wfId: string, newStatus: SpaceStatusValue) => {
    setProjectWorkfaces(prev =>
      prev.map(wf => {
        if (wf.id !== wfId) return wf;
        return {
          ...wf,
          status: newStatus,
          currentPersonnelCount: newStatus === '封舱' ? 0 : wf.currentPersonnelCount,
          currentPersonnel: newStatus === '封舱' ? [] : wf.currentPersonnel,
          updatedAt: new Date().toISOString().replace('T', ' ').substring(0, 19)
        };
      })
    );
  };

  // 删除单个舱位
  const handleRemoveSpace = (wfId: string) => {
    setProjectWorkfaces(prev => prev.filter(w => w.id !== wfId));
    setSelectedWfIds(prev => prev.filter(id => id !== wfId));
  };

  // 获取某个舱位已选安全员/监护人候选列表（安全员/监护人为同一人员字段）
  const getSelectedPersonnel = (wf: WorkfaceRecord): PersonnelCandidate[] => {
    const items =
      wf.safetyOfficers && wf.safetyOfficers.length > 0
        ? wf.safetyOfficers
        : wf.guardians && wf.guardians.length > 0
        ? wf.guardians
        : null;

    if (items) {
      return items.map(so => ({
        id: so.id,
        name: so.name,
        tagCode: so.tagCode || '未配卡',
        department: so.department || '安监部',
        phone: so.phone || '-'
      }));
    }

    const rawNames = wf.safetyOfficer || wf.guardian;
    const rawPhone = wf.safetyOfficerPhone || wf.guardianPhone;
    if (rawNames) {
      const names = rawNames.split(/[,，、]/).map(n => n.trim()).filter(Boolean);
      return names.map((name, idx) => {
        const matched = personnelPool.find(p => p.name === name);
        if (matched) return matched;
        return {
          id: `SO-${idx}-${name}`,
          name,
          tagCode: '未配卡',
          department: '安监部',
          phone: rawPhone || '-'
        };
      });
    }
    return [];
  };

  // 添加单个舱位的安全员/监护人
  const handleAddPerson = (wfId: string, candidate: PersonnelCandidate) => {
    setProjectWorkfaces(prev =>
      prev.map(wf => {
        if (wf.id !== wfId) return wf;
        const current = getSelectedPersonnel(wf);
        if (current.some(c => c.id === candidate.id || c.name === candidate.name)) {
          return wf;
        }
        return applyPersonnelToWorkface(wf, [...current, candidate]);
      })
    );
  };

  // 移除单个舱位的安全员/监护人
  const handleRemovePerson = (wfId: string, personId: string, personName: string) => {
    setProjectWorkfaces(prev =>
      prev.map(wf => {
        if (wf.id !== wfId) return wf;
        const current = getSelectedPersonnel(wf);
        const updated = current.filter(c => c.id !== personId && c.name !== personName);
        return applyPersonnelToWorkface(wf, updated);
      })
    );
  };

  // 全选 / 取消全选
  const allSelected = projectWorkfaces.length > 0 && selectedWfIds.length === projectWorkfaces.length;
  const handleToggleSelectAll = () => {
    if (allSelected) {
      setSelectedWfIds([]);
    } else {
      setSelectedWfIds(projectWorkfaces.map(w => w.id));
    }
  };

  const handleToggleCardSelect = (wfId: string) => {
    setSelectedWfIds(prev =>
      prev.includes(wfId) ? prev.filter(id => id !== wfId) : [...prev, wfId]
    );
  };

  // 确定当前批量操作生效的舱位集合（勾选了则仅对已选生效，未勾选则直接对全部生效）
  const getBatchTargetIds = () =>
    selectedWfIds.length > 0 ? new Set(selectedWfIds) : new Set(projectWorkfaces.map(w => w.id));

  // 批量直接切换状态（无需点击应用）
  const handleBatchStatusDirect = (newStatus: SpaceStatusValue) => {
    if (projectWorkfaces.length === 0) return;
    const targetIds = getBatchTargetIds();
    const nowStr = new Date().toISOString().replace('T', ' ').substring(0, 19);

    setProjectWorkfaces(prev =>
      prev.map(wf => {
        if (!targetIds.has(wf.id)) return wf;
        return {
          ...wf,
          status: newStatus,
          currentPersonnelCount: newStatus === '封舱' ? 0 : wf.currentPersonnelCount,
          currentPersonnel: newStatus === '封舱' ? [] : wf.currentPersonnel,
          updatedAt: nowStr
        };
      })
    );

    const scopeLabel = selectedWfIds.length > 0 ? `选中的 ${targetIds.size} 处` : `全部 ${targetIds.size} 处`;
    setBatchNotice(`已将${scopeLabel}舱位状态直接变更为【${newStatus}】`);
  };

  // 批量选择/移除安全员/监护人（选择后直接变更到目标舱位，无需点击应用）
  const handleToggleBatchPersonDirect = (candidate: PersonnelCandidate) => {
    const exists = batchPersonnel.some(c => c.id === candidate.id || c.name === candidate.name);
    const nextBatch = exists
      ? batchPersonnel.filter(c => c.id !== candidate.id && c.name !== candidate.name)
      : [...batchPersonnel, candidate];

    setBatchPersonnel(nextBatch);

    const targetIds = getBatchTargetIds();
    const nowStr = new Date().toISOString().replace('T', ' ').substring(0, 19);
    setProjectWorkfaces(prev =>
      prev.map(wf => {
        if (!targetIds.has(wf.id)) return wf;
        return {
          ...applyPersonnelToWorkface(wf, nextBatch),
          updatedAt: nowStr
        };
      })
    );

    const scopeLabel = selectedWfIds.length > 0 ? `选中的 ${targetIds.size} 处` : `全部 ${targetIds.size} 处`;
    if (nextBatch.length > 0) {
      setBatchNotice(`已将${scopeLabel}舱位安全员/监护人直接更新为【${nextBatch.map(p => p.name).join('、')}】`);
    } else {
      setBatchNotice(`已清空${scopeLabel}舱位安全员/监护人设置`);
    }
  };

  const handleClearBatchPersonnelDirect = () => {
    setBatchPersonnel([]);
    const targetIds = getBatchTargetIds();
    const nowStr = new Date().toISOString().replace('T', ' ').substring(0, 19);
    setProjectWorkfaces(prev =>
      prev.map(wf => {
        if (!targetIds.has(wf.id)) return wf;
        return {
          ...applyPersonnelToWorkface(wf, []),
          updatedAt: nowStr
        };
      })
    );
    const scopeLabel = selectedWfIds.length > 0 ? `选中的 ${targetIds.size} 处` : `全部 ${targetIds.size} 处`;
    setBatchNotice(`已清空${scopeLabel}舱位安全员/监护人`);
  };

  // 保存所有更改
  const handleSaveAll = () => {
    const currentProjectWfIds = new Set(projectWorkfaces.map(w => w.id));
    const previousProjectWfIds = new Set(
      allWorkfaces
        .filter(wf => {
          const isProjectBelonging = wf.belongingType === 'project';
          const isProjectIdMatch = wf.projectId === project.id;
          const isProjectNameMatch = wf.projectName === project.name;
          const isShipCodeMatch = !!(project.shipCode && wf.shipCode === project.shipCode);
          return isProjectBelonging && (isProjectIdMatch || isProjectNameMatch || isShipCodeMatch);
        })
        .map(w => w.id)
    );

    const retainedOthers = allWorkfaces.filter(
      wf => !previousProjectWfIds.has(wf.id) && !currentProjectWfIds.has(wf.id)
    );

    const nowStr = new Date().toISOString().replace('T', ' ').substring(0, 19);
    const finalizedCurrentWfs = projectWorkfaces.map(wf => {
      const isExternalLinked = wf.linkedProjectIds && wf.linkedProjectIds.includes(project.id) && wf.projectId !== project.id;
      const normalizedStatus = normalizeSpaceStatus(wf.status as string);
      const currentPersonnel = getSelectedPersonnel(wf);
      const synced = applyPersonnelToWorkface(wf, currentPersonnel);
      return {
        ...synced,
        status: normalizedStatus,
        belongingType: isExternalLinked ? wf.belongingType : ('project' as const),
        workfaceType: '有限空间' as const,
        projectId: isExternalLinked ? wf.projectId : project.id,
        projectName: isExternalLinked ? wf.projectName : project.name,
        shipCode: isExternalLinked ? wf.shipCode : (project.shipCode || wf.shipCode || ''),
        updatedAt: nowStr
      };
    });

    const completeWorkfaces = [...retainedOthers, ...finalizedCurrentWfs];

    saveStoredWorkfaces(completeWorkfaces);
    window.dispatchEvent(new CustomEvent('workfaces_updated', { detail: completeWorkfaces }));

    if (onSuccess) {
      onSuccess(`项目【${project.name}】有限空间状态及安全员/监护人配置已保存并同步作业看板！`);
    }

    onClose();
  };

  const filterPool = (keyword: string) => {
    const q = keyword.trim().toLowerCase();
    if (!q) return personnelPool;
    return personnelPool.filter(
      c =>
        c.name.toLowerCase().includes(q) ||
        c.tagCode.toLowerCase().includes(q) ||
        c.department.toLowerCase().includes(q) ||
        c.phone.includes(q)
    );
  };

  const batchMatchedCandidates = filterPool(batchSearch);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div
        className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden"
        onClick={() => {
          setActiveDropdownWfId(null);
          setIsBatchDropdownOpen(false);
        }}
      >
        {/* 顶部头部 */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 bg-slate-50">
          <div className="flex items-center gap-2.5">
            <h2 className="text-sm font-bold text-slate-800">有限空间配置</h2>
            <span className="text-xs text-blue-700 font-bold bg-blue-50 border border-blue-200 px-2 py-0.5 rounded">
              {project.name}
            </span>
            <span className="font-mono text-xs text-slate-500 bg-slate-200/60 px-1.5 py-0.5 rounded">
              {project.shipCode || project.id}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {projectWorkfaces.length === 0 && (
              <button
                type="button"
                onClick={handleAutoInitSpaces}
                className="px-2.5 py-1 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>初始化分层舱位</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1 text-slate-400 hover:text-slate-600 rounded-md transition-colors cursor-pointer ml-1"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* 统一批量设定工具栏（选择后直接变更生效，无需再点应用） */}
        {projectWorkfaces.length > 0 && (
          <div
            className="px-5 py-3 bg-blue-50/70 border-b border-blue-200/80 space-y-2.5"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="text-xs font-bold text-blue-950 flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-blue-600" />
                  <span>批量设定</span>
                </span>
                <button
                  type="button"
                  onClick={handleToggleSelectAll}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-blue-300 bg-white hover:bg-blue-50 text-xs font-medium text-blue-800 cursor-pointer transition-colors"
                >
                  {allSelected ? (
                    <CheckSquare className="w-3.5 h-3.5 text-blue-600" />
                  ) : (
                    <Square className="w-3.5 h-3.5 text-slate-400" />
                  )}
                  <span>{allSelected ? '取消全选' : '全选舱位'}</span>
                </button>
                <span className="text-[11px] text-blue-800 bg-blue-100/80 border border-blue-200 px-2 py-0.5 rounded font-medium">
                  {selectedWfIds.length > 0
                    ? `直接作用于已选 ${selectedWfIds.length} 处舱位`
                    : `未勾选，直接作用于全部 ${projectWorkfaces.length} 处舱位`}
                </span>
              </div>

              {/* 批量直接变更状态 */}
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-semibold text-slate-600">批量状态：</span>
                <button
                  type="button"
                  onClick={() => handleBatchStatusDirect('允许作业')}
                  className="px-2.5 py-1 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded-lg transition-colors cursor-pointer"
                >
                  允许作业
                </button>
                <button
                  type="button"
                  onClick={() => handleBatchStatusDirect('封舱')}
                  className="px-2.5 py-1 text-xs font-semibold text-orange-700 bg-orange-50 hover:bg-orange-100 border border-orange-300 rounded-lg transition-colors cursor-pointer"
                >
                  封舱
                </button>
              </div>
            </div>

            {/* 批量直接变更安全员/监护人 */}
            <div className="bg-white border border-blue-200/90 rounded-lg p-2.5 space-y-2 relative">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-blue-700 flex items-center gap-1 shrink-0">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>批量设定安全员/监护人（选择即生效）：</span>
                </span>

                <div className="flex flex-wrap items-center gap-1.5 flex-1">
                  {batchPersonnel.length === 0 ? (
                    <span className="text-[11px] text-slate-400">请在下方检索并点选人员，将直接同步到目标舱位</span>
                  ) : (
                    <>
                      {batchPersonnel.map(p => (
                        <span
                          key={`batch-${p.id}`}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] border bg-blue-50 border-blue-200 text-blue-900"
                        >
                          <span className="font-bold">{p.name}</span>
                          <span className="font-mono text-[10px] text-blue-600">{p.tagCode}</span>
                          <button
                            type="button"
                            onClick={() => handleToggleBatchPersonDirect(p)}
                            className="text-slate-400 hover:text-rose-600 cursor-pointer"
                            title="移除该人员"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                      <button
                        type="button"
                        onClick={handleClearBatchPersonnelDirect}
                        className="text-[11px] text-slate-500 hover:text-rose-600 ml-1 cursor-pointer"
                      >
                        清空人员
                      </button>
                    </>
                  )}
                </div>
              </div>

              <div className="relative">
                <div className="flex items-center border border-slate-200 rounded px-2.5 py-1.5 bg-slate-50 focus-within:bg-white focus-within:border-blue-500">
                  <Search className="w-3.5 h-3.5 text-slate-400 mr-1.5 shrink-0" />
                  <input
                    type="text"
                    value={batchSearch}
                    onChange={e => {
                      setBatchSearch(e.target.value);
                      setIsBatchDropdownOpen(true);
                    }}
                    onFocus={() => setIsBatchDropdownOpen(true)}
                    placeholder="查询姓名、标签号、班组或手机号，点选后直接变更..."
                    className="w-full text-xs bg-transparent focus:outline-none placeholder:text-slate-400 text-slate-800"
                  />
                  {batchSearch && (
                    <button
                      type="button"
                      onClick={() => setBatchSearch('')}
                      className="text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {isBatchDropdownOpen && (
                  <div className="absolute left-0 right-0 top-full mt-1 z-40 bg-white rounded-lg shadow-xl border border-slate-200 max-h-48 overflow-y-auto divide-y divide-slate-100">
                    <div className="px-2.5 py-1 bg-slate-50 text-[10px] font-bold text-slate-500 grid grid-cols-4 sticky top-0 border-b border-slate-200">
                      <span>姓名</span>
                      <span>标签号</span>
                      <span>所在班组</span>
                      <span>手机号</span>
                    </div>
                    {batchMatchedCandidates.length === 0 ? (
                      <div className="p-3 text-center text-xs text-slate-400">无匹配人员</div>
                    ) : (
                      batchMatchedCandidates.map(c => {
                        const isSelected = batchPersonnel.some(o => o.id === c.id || o.name === c.name);
                        return (
                          <div
                            key={c.id}
                            onClick={() => handleToggleBatchPersonDirect(c)}
                            className={`px-2.5 py-1.5 grid grid-cols-4 items-center text-xs cursor-pointer transition-colors ${
                              isSelected ? 'bg-blue-50 text-blue-900 font-semibold' : 'hover:bg-slate-50 text-slate-700'
                            }`}
                          >
                            <div className="flex items-center gap-1 truncate">
                              {isSelected && <Check className="w-3 h-3 text-blue-600 shrink-0" />}
                              <span className="truncate">{c.name}</span>
                            </div>
                            <span className="font-mono text-[11px] text-slate-600 truncate">{c.tagCode}</span>
                            <span className="text-[11px] text-slate-500 truncate">{c.department}</span>
                            <span className="font-mono text-[11px] text-slate-500 truncate">{c.phone}</span>
                          </div>
                        );
                      })
                    )}
                  </div>
                )}
              </div>
            </div>

            {batchNotice && (
              <div className="text-[11px] text-emerald-700 bg-emerald-50 border border-emerald-200 rounded px-2.5 py-1 font-medium flex items-center justify-between">
                <span>{batchNotice}</span>
                <button
                  type="button"
                  onClick={() => setBatchNotice(null)}
                  className="text-emerald-600 hover:text-emerald-900 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            )}
          </div>
        )}

        {/* 主体内容：按分层结构排列的有限空间舱位网格 */}
        <div className="flex-1 overflow-y-auto p-5">
          {projectWorkfaces.length === 0 ? (
            <div className="p-12 text-center text-slate-400">
              <Box className="w-8 h-8 mx-auto mb-2 text-slate-300" />
              <p className="text-xs mb-3">暂无关联的有限空间舱位</p>
              <button
                type="button"
                onClick={handleAutoInitSpaces}
                className="px-3 py-1.5 bg-blue-600 text-white rounded-lg text-xs font-semibold hover:bg-blue-700 cursor-pointer"
              >
                一键生成典型分层舱位
              </button>
            </div>
          ) : (
            <div className="space-y-6">
              {(Object.entries(layerGroups) as [string, WorkfaceRecord[]][]).map(([layerName, wfs]) => (
                <div key={layerName} className="space-y-2.5">
                  <div className="flex items-center gap-2 border-b border-slate-200 pb-1.5">
                    <span className="w-1.5 h-3.5 bg-blue-600 rounded-full" />
                    <h3 className="text-xs font-bold text-slate-800">{layerName}</h3>
                    <span className="text-[11px] text-slate-400 font-mono">({wfs.length} 处舱位)</span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {wfs.map(wf => {
                      const selectedPersonnel = getSelectedPersonnel(wf);
                      const currentSearch = searchTerms[wf.id] || '';
                      const isDropdownOpen = activeDropdownWfId === wf.id;
                      const matchedCandidates = filterPool(currentSearch);
                      const spaceStatus = normalizeSpaceStatus(wf.status as string);
                      const isCardSelected = selectedWfIds.includes(wf.id);
                      const spaceStatusCls =
                        spaceStatus === '允许作业'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                          : 'bg-orange-50 text-orange-700 border-orange-300';

                      return (
                        <div
                          key={wf.id}
                          className={`bg-white border rounded-lg p-3 transition-all flex flex-col justify-between shadow-2xs relative ${
                            isCardSelected
                              ? 'border-blue-500 ring-2 ring-blue-500/20'
                              : 'border-slate-200 hover:border-blue-400'
                          }`}
                          onClick={e => e.stopPropagation()}
                        >
                          <div>
                            {/* 勾选框、舱位名称、编号、状态变更与删除 */}
                            <div className="flex items-center justify-between gap-1.5 mb-2.5 pb-2 border-b border-slate-100">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <input
                                  type="checkbox"
                                  checked={isCardSelected}
                                  onChange={() => handleToggleCardSelect(wf.id)}
                                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer shrink-0"
                                  title="选中以进行批量设定"
                                />
                                <span className="font-bold text-xs text-slate-900 truncate" title={wf.name}>
                                  {wf.name}
                                </span>
                                <span className="font-mono text-[10px] font-semibold text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200 shrink-0">
                                  {wf.code}
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <select
                                  value={spaceStatus}
                                  onChange={e => handleUpdateSpaceStatus(wf.id, e.target.value as SpaceStatusValue)}
                                  className={`px-1.5 py-0.5 rounded text-[11px] font-semibold border cursor-pointer focus:outline-none transition-colors ${spaceStatusCls}`}
                                  title="修改有限空间状态"
                                >
                                  <option value="允许作业" className="text-emerald-700 bg-white font-semibold">
                                    允许作业
                                  </option>
                                  <option value="封舱" className="text-orange-700 bg-white font-semibold">
                                    封舱
                                  </option>
                                </select>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveSpace(wf.id)}
                                  className="text-slate-300 hover:text-rose-600 p-0.5 cursor-pointer transition-colors"
                                  title="移除舱位"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            </div>

                            {/* 单一项人员配置：安全员/监护人 */}
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between">
                                <span className="text-[11px] font-bold flex items-center gap-1 text-blue-700">
                                  <ShieldCheck className="w-3.5 h-3.5" />
                                  <span>安全员/监护人</span>
                                </span>
                              </div>

                              <div className="flex flex-wrap gap-1 min-h-[26px]">
                                {selectedPersonnel.length === 0 ? (
                                  <span className="text-[11px] text-slate-400 py-0.5">未配置安全员/监护人</span>
                                ) : (
                                  selectedPersonnel.map(person => (
                                    <span
                                      key={person.id || person.name}
                                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[11px] bg-blue-50 border-blue-200 text-blue-900"
                                    >
                                      <span className="font-bold">{person.name}</span>
                                      <span className="font-mono text-[10px] text-blue-600">{person.tagCode}</span>
                                      <span className="text-[10px] text-slate-500">· {person.department}</span>
                                      <span className="font-mono text-[10px] text-slate-500">· {person.phone}</span>
                                      <button
                                        type="button"
                                        onClick={() => handleRemovePerson(wf.id, person.id, person.name)}
                                        className="text-slate-400 hover:text-rose-600 ml-0.5 cursor-pointer"
                                      >
                                        <X className="w-3 h-3" />
                                      </button>
                                    </span>
                                  ))
                                )}
                              </div>
                            </div>
                          </div>

                          {/* 人员选择搜索输入框 */}
                          <div className="relative mt-2">
                            <div className="flex items-center border border-slate-200 rounded px-2 py-1 bg-slate-50 focus-within:bg-white focus-within:border-blue-500">
                              <Search className="w-3 h-3 text-slate-400 mr-1.5 shrink-0" />
                              <input
                                type="text"
                                value={currentSearch}
                                onChange={e => {
                                  const val = e.target.value;
                                  setSearchTerms(prev => ({ ...prev, [wf.id]: val }));
                                  setActiveDropdownWfId(wf.id);
                                }}
                                onFocus={() => setActiveDropdownWfId(wf.id)}
                                placeholder="查询姓名或标签号添加安全员/监护人..."
                                className="w-full text-xs bg-transparent focus:outline-none placeholder:text-slate-400 text-slate-800"
                              />
                              {currentSearch && (
                                <button
                                  type="button"
                                  onClick={() => setSearchTerms(prev => ({ ...prev, [wf.id]: '' }))}
                                  className="text-slate-400 hover:text-slate-600 cursor-pointer"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              )}
                            </div>

                            {isDropdownOpen && (
                              <div
                                className="absolute left-0 right-0 top-full mt-1 z-30 bg-white rounded-lg shadow-xl border border-slate-200 max-h-48 overflow-y-auto divide-y divide-slate-100"
                                onClick={e => e.stopPropagation()}
                              >
                                <div className="px-2.5 py-1 bg-slate-50 text-[10px] font-bold text-slate-500 grid grid-cols-4 sticky top-0 border-b border-slate-200">
                                  <span>姓名</span>
                                  <span>标签号</span>
                                  <span>所在班组</span>
                                  <span>手机号</span>
                                </div>

                                {matchedCandidates.length === 0 ? (
                                  <div className="p-3 text-center text-xs text-slate-400">无匹配人员</div>
                                ) : (
                                  matchedCandidates.map(c => {
                                    const isSelected = selectedPersonnel.some(o => o.id === c.id || o.name === c.name);
                                    return (
                                      <div
                                        key={c.id}
                                        onClick={() => {
                                          if (isSelected) {
                                            handleRemovePerson(wf.id, c.id, c.name);
                                          } else {
                                            handleAddPerson(wf.id, c);
                                          }
                                        }}
                                        className={`px-2.5 py-1.5 grid grid-cols-4 items-center text-xs cursor-pointer transition-colors ${
                                          isSelected ? 'bg-blue-50 text-blue-900 font-semibold' : 'hover:bg-slate-50 text-slate-700'
                                        }`}
                                      >
                                        <div className="flex items-center gap-1 truncate">
                                          {isSelected && <Check className="w-3 h-3 text-blue-600 shrink-0" />}
                                          <span className="truncate">{c.name}</span>
                                        </div>
                                        <span className="font-mono text-[11px] text-slate-600 truncate">{c.tagCode}</span>
                                        <span className="text-[11px] text-slate-500 truncate">{c.department}</span>
                                        <span className="font-mono text-[11px] text-slate-500 truncate">{c.phone}</span>
                                      </div>
                                    );
                                  })
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 底部保存与取消 */}
        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
          <span className="text-xs text-slate-500">
            共 {projectWorkfaces.length} 处舱位 · 已指定{' '}
            {projectWorkfaces.reduce((sum, wf) => sum + getSelectedPersonnel(wf).length, 0)} 人次安全员/监护人
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 text-xs font-semibold text-slate-600 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg cursor-pointer"
            >
              取消
            </button>
            <button
              type="button"
              onClick={handleSaveAll}
              className="px-4 py-1.5 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-sm cursor-pointer flex items-center gap-1"
            >
              <Save className="w-3.5 h-3.5" />
              <span>保存配置</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
