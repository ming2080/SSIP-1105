/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * 全系统统一人员选派 / 选择弹窗 (UnifiedPersonnelPickerModal)
 * 对齐【作业管理 -> 作业票管理 -> 作业票申请】树形选派交互规范：
 * - 顶部人员模糊搜索（支持姓名、工种/岗位、部门/班组、工号、手机号、定位卡号）
 * - 左侧组织部门树（支持模糊检索、层级折叠展开、节点人数实时统计）
 * - 中间部门人员列表（支持“全选本组/取消本组”、占用/禁选标识、自定义筛选开关）
 * - 多选模式右侧“已选派名册”（支持序号排序、移除、清空、名册上限校验）
 */

import React, { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Users,
  Search,
  Check,
  CheckCircle2,
  AlertTriangle,
  FolderTree
} from 'lucide-react';
import {
  DepartmentNode,
  getStoredDepartments,
  flattenDepartments
} from '@/src/data/departmentData';
import { MOCK_PERSONNEL_LIST } from '@/src/data/mockPersonnel';
import {
  getStoredPersonnelList,
  formatPersonnelShortDept,
  isPersonnelActive
} from '@/src/data/userPersonnelLink';
import { DepartmentTreePanel, doesDeptMatchPersonnel } from './TeamTreeSelect';

export interface UnifiedPickerPerson {
  id: string;
  empId?: string;
  empCode?: string;
  name: string;
  role: string;
  department: string;
  deptId?: string;
  phone?: string;
  tagCode?: string;
  avatarBg?: string;
  avatarText?: string;
  systemUsername?: string;
  statusBadge?: string;
  statusBadgeTone?: 'emerald' | 'amber' | 'slate' | 'blue' | 'red';
}

const AVATAR_COLORS = [
  'bg-blue-600',
  'bg-indigo-600',
  'bg-emerald-600',
  'bg-cyan-600',
  'bg-violet-600',
  'bg-amber-600'
];

/**
 * 获取全厂实时在岗人员名册池（优先使用【人员管理】主数据，并补齐实时定位人员）
 */
export function getDefaultUnifiedPersonnelPool(): UnifiedPickerPerson[] {
  const dhrList = getStoredPersonnelList().filter(p => isPersonnelActive(p));
  const map = new Map<string, UnifiedPickerPerson>();

  dhrList.forEach((p, idx) => {
    map.set(p.name, {
      id: p.empID,
      empId: p.empID,
      empCode: p.empcode || p.empID,
      name: p.name,
      role: p.gwName || '作业人员',
      department: formatPersonnelShortDept(p.deptname) || p.deptname || '未分配班组',
      deptId: p.DEPT_CODE,
      phone: p.cellphone || '',
      avatarBg: p.hasUserAccount ? 'bg-indigo-600' : AVATAR_COLORS[idx % AVATAR_COLORS.length],
      avatarText: p.name.slice(0, 1),
      systemUsername: p.systemUsername
    });
  });

  MOCK_PERSONNEL_LIST.forEach(p => {
    if (!map.has(p.name)) {
      map.set(p.name, {
        id: p.id,
        empId: p.id,
        empCode: p.id,
        name: p.name,
        role: p.role,
        department: p.department,
        phone: p.phone.replace(/\*/g, '8'),
        avatarBg: p.avatarBg,
        avatarText: p.avatarText
      });
    }
  });

  return Array.from(map.values());
}

export interface UnifiedPersonnelPickerPanelProps {
  mode: 'single' | 'multiple';
  personnelPool?: UnifiedPickerPerson[];
  selectedValues: string[];
  valueKey?: 'id' | 'name' | 'empId';
  onChange: (nextValues: string[], nextPeople: UnifiedPickerPerson[]) => void;
  onSingleSelect?: (person: UnifiedPickerPerson) => void;
  maxCount?: number;
  maxCountLabel?: string;
  disabledMap?: Map<string, string>;
  filterToggle?: {
    label: string;
    checked: boolean;
    onChange: (checked: boolean) => void;
  };
  emptyMiddleText?: string;
  disabled?: boolean;
  autoFocusSearch?: boolean;
  resetKey?: string | number | boolean;
  onFilteredCountChange?: (count: number) => void;
  className?: string;
}

export function UnifiedPersonnelPickerPanel({
  mode,
  personnelPool,
  selectedValues,
  valueKey = 'name',
  onChange,
  onSingleSelect,
  maxCount,
  maxCountLabel = '作业名册上限',
  disabledMap,
  filterToggle,
  emptyMiddleText = '当前部门下暂无匹配人员，请切换部门或更换关键词',
  disabled = false,
  autoFocusSearch = false,
  resetKey,
  onFilteredCountChange,
  className = ''
}: UnifiedPersonnelPickerPanelProps) {
  const [departments, setDepartments] = useState<DepartmentNode[]>(() => getStoredDepartments());
  const [searchKeyword, setSearchKeyword] = useState<string>('');
  const [selectedDeptId, setSelectedDeptId] = useState<string>('ALL');

  useEffect(() => {
    setDepartments(getStoredDepartments());
    setSearchKeyword('');
    setSelectedDeptId('ALL');
  }, [resetKey]);

  useEffect(() => {
    const handleDeptUpdated = () => setDepartments(getStoredDepartments());
    window.addEventListener('departments_updated', handleDeptUpdated);
    return () => window.removeEventListener('departments_updated', handleDeptUpdated);
  }, []);

  const resolvedPool = useMemo<UnifiedPickerPerson[]>(() => {
    if (personnelPool) return personnelPool;
    return getDefaultUnifiedPersonnelPool();
  }, [personnelPool]);

  const flatDepartments = useMemo(() => flattenDepartments(departments), [departments]);

  const getPersonKey = (person: UnifiedPickerPerson): string => {
    if (valueKey === 'id') return person.id;
    if (valueKey === 'empId') return person.empId || person.id;
    return person.name;
  };

  const deptMatchedLabel = useMemo(() => {
    if (selectedDeptId === 'ALL' || selectedDeptId === 'all') return '全部部门';
    return flatDepartments.find(d => d.deptid === selectedDeptId)?.deptname || '全部部门';
  }, [selectedDeptId, flatDepartments]);

  const filteredPersonnel = useMemo(() => {
    const q = searchKeyword.trim().toLowerCase();
    return resolvedPool.filter(p => {
      if (!doesDeptMatchPersonnel(selectedDeptId, p.department, p.deptId, departments, flatDepartments)) {
        return false;
      }
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.role || '').toLowerCase().includes(q) ||
        (p.department || '').toLowerCase().includes(q) ||
        (p.empCode || '').toLowerCase().includes(q) ||
        (p.phone || '').toLowerCase().includes(q) ||
        (p.tagCode || '').toLowerCase().includes(q)
      );
    });
  }, [resolvedPool, selectedDeptId, searchKeyword, departments, flatDepartments]);

  useEffect(() => {
    onFilteredCountChange?.(filteredPersonnel.length);
  }, [filteredPersonnel.length, onFilteredCountChange]);

  const personByKeyMap = useMemo(() => {
    const m = new Map<string, UnifiedPickerPerson>();
    resolvedPool.forEach(p => {
      m.set(getPersonKey(p), p);
    });
    return m;
  }, [resolvedPool, valueKey]);

  const emitChange = (nextValues: string[]) => {
    const nextPeople = nextValues
      .map(val => personByKeyMap.get(val))
      .filter((p): p is UnifiedPickerPerson => Boolean(p));
    onChange(nextValues, nextPeople);
  };

  const selectableFilteredKeys = filteredPersonnel
    .filter(p => !disabledMap?.get(getPersonKey(p)))
    .map(getPersonKey);
  const allVisibleSelected =
    selectableFilteredKeys.length > 0 &&
    selectableFilteredKeys.every(k => selectedValues.includes(k));

  const toggleMultipleKey = (key: string) => {
    if (disabled || disabledMap?.get(key)) return;
    const next = selectedValues.includes(key)
      ? selectedValues.filter(item => item !== key)
      : [...selectedValues, key];
    emitChange(next);
  };

  const handleToggleGroupAll = () => {
    if (disabled) return;
    if (allVisibleSelected) {
      emitChange(selectedValues.filter(k => !selectableFilteredKeys.includes(k)));
    } else {
      emitChange(Array.from(new Set([...selectedValues, ...selectableFilteredKeys])));
    }
  };

  const handleSingleClick = (person: UnifiedPickerPerson) => {
    const key = getPersonKey(person);
    if (disabled || disabledMap?.get(key)) return;
    if (onSingleSelect) {
      onSingleSelect(person);
    } else {
      emitChange([key]);
    }
  };

  const badgeToneClass = (tone?: UnifiedPickerPerson['statusBadgeTone']) => {
    switch (tone) {
      case 'emerald':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200';
      case 'amber':
        return 'bg-amber-50 text-amber-700 border-amber-200';
      case 'blue':
        return 'bg-blue-50 text-blue-700 border-blue-200';
      case 'red':
        return 'bg-red-50 text-red-700 border-red-200';
      default:
        return 'bg-slate-100 text-slate-600 border-slate-200';
    }
  };

  return (
    <div className={`flex flex-col flex-1 min-h-0 overflow-hidden ${className}`}>
      {/* 顶部人员模糊搜索条 */}
      <div className="p-3 bg-slate-50 border-b border-slate-200 shrink-0 flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            autoFocus={autoFocusSearch}
            placeholder="输入姓名、工种、部门/班组、工号或手机号快速搜索..."
            value={searchKeyword}
            onChange={e => setSearchKeyword(e.target.value)}
            className="w-full pl-9 pr-8 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium text-slate-900"
          />
          {searchKeyword && (
            <button
              type="button"
              onClick={() => setSearchKeyword('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        {filterToggle && (
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 font-medium bg-white border border-slate-200 px-3 py-1.5 rounded-lg cursor-pointer hover:border-blue-300 transition-colors shrink-0">
            <input
              type="checkbox"
              checked={filterToggle.checked}
              onChange={e => filterToggle.onChange(e.target.checked)}
              className="rounded text-blue-600 focus:ring-blue-500 cursor-pointer"
            />
            <span>{filterToggle.label}</span>
          </label>
        )}
      </div>

      {/* 主体区域：多选为三栏穿梭框，单选为双栏树+卡片 */}
      <div className="flex-1 overflow-hidden p-4 grid grid-cols-1 md:grid-cols-12 gap-3.5 min-h-[360px] bg-white">
        {/* 左栏：组织部门树 */}
        <div
          className={`${
            mode === 'multiple' ? 'md:col-span-4' : 'md:col-span-5'
          } border border-slate-200 rounded-xl overflow-hidden flex flex-col bg-slate-50/70 min-h-0`}
        >
          <div className="px-3 py-2 bg-slate-100 border-b border-slate-200 flex items-center justify-between text-xs font-bold text-slate-700 shrink-0">
            <span className="flex items-center gap-1.5">
              <FolderTree className="w-3.5 h-3.5 text-blue-600" />
              <span>组织部门树</span>
            </span>
            <span className="text-[10px] text-slate-500 font-normal">点击筛选</span>
          </div>

          <DepartmentTreePanel
            departments={departments}
            selectedDeptId={selectedDeptId}
            onSelectDept={deptId => setSelectedDeptId(deptId)}
            showSearch={true}
            searchPlaceholder="模糊搜索部门/班组..."
            allOptionLabel="全部部门"
            allOptionValue="ALL"
            allCount={resolvedPool.length}
            countGetter={node =>
              resolvedPool.filter(p =>
                doesDeptMatchPersonnel(node.deptid, p.department, p.deptId, departments, flatDepartments)
              ).length
            }
            showGradeBadge={false}
            compact={true}
            bodyClassName="flex-1 overflow-y-auto p-2 space-y-0.5 max-h-[310px]"
            className="flex-1 min-h-0"
          />
        </div>

        {/* 中栏：对应部门人员 */}
        <div
          className={`${
            mode === 'multiple' ? 'md:col-span-4' : 'md:col-span-7'
          } border border-slate-200 rounded-xl overflow-hidden flex flex-col bg-slate-50 min-h-0`}
        >
          <div className="px-3 py-2 bg-slate-100 border-b border-slate-200 flex items-center justify-between text-xs font-bold text-slate-700 shrink-0">
            <span className="truncate">
              {deptMatchedLabel} ({filteredPersonnel.length} 人)
            </span>
            {mode === 'multiple' && !disabled && selectableFilteredKeys.length > 0 && (
              <button
                type="button"
                onClick={handleToggleGroupAll}
                className="text-[11px] text-blue-600 hover:text-blue-800 font-semibold cursor-pointer shrink-0 ml-2"
              >
                {allVisibleSelected ? '取消本组' : '全选本组'}
              </button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto p-2 space-y-1.5 max-h-[350px]">
            {filteredPersonnel.map(p => {
              const key = getPersonKey(p);
              const isSelected = selectedValues.includes(key);
              const disabledReason = disabledMap?.get(key);
              const isItemDisabled = disabled || Boolean(disabledReason);

              return (
                <div
                  key={`${p.id}-${key}`}
                  onClick={() => {
                    if (isItemDisabled) return;
                    if (mode === 'multiple') {
                      toggleMultipleKey(key);
                    } else {
                      handleSingleClick(p);
                    }
                  }}
                  className={`p-2 rounded-lg border text-xs flex items-center justify-between gap-2 transition-all ${
                    disabledReason
                      ? 'bg-slate-100/80 border-slate-200 text-slate-400 cursor-not-allowed opacity-75'
                      : disabled
                      ? isSelected
                        ? 'bg-blue-50/70 border-blue-300 text-blue-950 font-bold cursor-not-allowed opacity-85'
                        : 'bg-white border-slate-200 text-slate-500 cursor-not-allowed opacity-75'
                      : isSelected
                      ? 'bg-blue-50/90 border-blue-400 text-blue-950 font-bold shadow-2xs cursor-pointer'
                      : 'bg-white border-slate-200 text-slate-700 hover:border-blue-300 hover:bg-blue-50/30 cursor-pointer'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <div
                      className={`w-7 h-7 rounded-full ${
                        p.avatarBg || 'bg-blue-600'
                      } text-white flex items-center justify-center text-xs font-bold shrink-0 shadow-2xs`}
                    >
                      {p.avatarText || p.name[0]}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-bold text-slate-900 text-xs truncate">{p.name}</span>
                        {p.role && (
                          <span className="text-[10px] px-1.5 py-0.2 bg-slate-100 border border-slate-200 text-slate-700 rounded font-semibold shrink-0">
                            {p.role}
                          </span>
                        )}
                        {p.statusBadge && (
                          <span
                            className={`text-[10px] px-1.5 py-0.2 border rounded font-medium shrink-0 ${badgeToneClass(
                              p.statusBadgeTone
                            )}`}
                          >
                            {p.statusBadge}
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-500 mt-0.5 truncate">
                        {p.department}
                        {mode === 'single' && p.phone ? ` · ${p.phone}` : ''}
                        {p.empCode && mode === 'single' ? ` · ${p.empCode}` : ''}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0 ml-1">
                    {disabledReason ? (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 font-medium">
                        {disabledReason}
                      </span>
                    ) : mode === 'multiple' ? (
                      <div
                        className={`w-4 h-4 rounded flex items-center justify-center border transition-all ${
                          isSelected
                            ? 'bg-blue-600 border-blue-600 text-white'
                            : 'border-slate-300 bg-white'
                        }`}
                      >
                        {isSelected && <Check className="w-3 h-3" />}
                      </div>
                    ) : isSelected ? (
                      <div className="w-5 h-5 rounded-full bg-blue-600 text-white flex items-center justify-center shrink-0">
                        <Check className="w-3.5 h-3.5" />
                      </div>
                    ) : null}
                  </div>
                </div>
              );
            })}

            {filteredPersonnel.length === 0 && (
              <div className="py-10 text-center text-xs text-slate-400">{emptyMiddleText}</div>
            )}
          </div>
        </div>

        {/* 右栏：已选派名册（仅多选模式显示） */}
        {mode === 'multiple' && (
          <div className="md:col-span-4 border border-blue-200 rounded-xl overflow-hidden flex flex-col bg-blue-50/30 min-h-0">
            <div className="px-3 py-2 bg-blue-100/70 border-b border-blue-200 flex items-center justify-between text-xs font-bold text-blue-950 shrink-0">
              <span className="flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5 text-blue-600" />
                <span>已选派名册 ({selectedValues.length} 人)</span>
              </span>
              {selectedValues.length > 0 && !disabled && (
                <button
                  type="button"
                  onClick={() => emitChange([])}
                  className="text-[11px] text-blue-600 hover:text-red-600 cursor-pointer font-bold"
                >
                  清空
                </button>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-2 space-y-1.5 max-h-[320px]">
              {selectedValues.map((val, index) => {
                const meta = personByKeyMap.get(val);
                return (
                  <div
                    key={val}
                    className="p-2 bg-white border border-blue-200 rounded-lg text-xs flex items-center justify-between shadow-2xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-4 h-4 rounded-full bg-blue-600 text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                        {index + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 truncate">{meta?.name || val}</div>
                        <div className="text-[10px] text-slate-500 truncate">
                          {meta ? `${meta.role} · ${meta.department}` : '作业人员名册'}
                        </div>
                      </div>
                    </div>

                    {!disabled && (
                      <button
                        type="button"
                        onClick={() => emitChange(selectedValues.filter(item => item !== val))}
                        className="text-slate-400 hover:text-red-600 p-1 rounded hover:bg-slate-100 cursor-pointer shrink-0"
                        title="移除人员"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}

              {selectedValues.length === 0 && (
                <div className="py-12 text-center text-xs text-slate-400 italic">
                  暂未勾选人员，请从左侧人员框勾选...
                </div>
              )}
            </div>

            {typeof maxCount === 'number' && (
              <div className="p-2.5 bg-white border-t border-blue-200 text-[11px] text-slate-600 flex items-center justify-between shrink-0">
                <span>
                  {maxCountLabel}: <strong className="font-bold text-slate-900">{maxCount} 人</strong>
                </span>
                {selectedValues.length > maxCount ? (
                  <span className="text-red-600 font-bold flex items-center gap-1">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    超出{maxCount}人规则
                  </span>
                ) : (
                  <span className="text-emerald-600 font-semibold">符合作业安全限制</span>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export interface UnifiedPersonnelPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  mode: 'single' | 'multiple';
  title?: string;
  subtitle?: string;
  badgeLabel?: string;
  personnelPool?: UnifiedPickerPerson[];
  selectedValues: string[];
  valueKey?: 'id' | 'name' | 'empId';
  onConfirm: (selectedPeople: UnifiedPickerPerson[]) => void;
  maxCount?: number;
  maxCountLabel?: string;
  disabledMap?: Map<string, string>;
  filterToggle?: {
    label: string;
    checked: boolean;
    onChange: (checked: boolean) => void;
  };
  confirmLabel?: string;
  selectionVerb?: string;
  instantConfirmSingle?: boolean;
  emptyMiddleText?: string;
}

export function UnifiedPersonnelPickerModal({
  isOpen,
  onClose,
  mode,
  title,
  subtitle,
  badgeLabel,
  personnelPool,
  selectedValues,
  valueKey = 'name',
  onConfirm,
  maxCount,
  maxCountLabel = '作业名册上限',
  disabledMap,
  filterToggle,
  confirmLabel,
  selectionVerb,
  instantConfirmSingle = true,
  emptyMiddleText = '当前部门下暂无匹配人员，请切换部门或更换关键词'
}: UnifiedPersonnelPickerModalProps) {
  const [draftValues, setDraftValues] = useState<string[]>(selectedValues);
  const [filteredCount, setFilteredCount] = useState<number>(0);

  useEffect(() => {
    if (!isOpen) return;
    setDraftValues(selectedValues);
  }, [isOpen, selectedValues]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const resolvedPool = useMemo<UnifiedPickerPerson[]>(() => {
    if (personnelPool) return personnelPool;
    return isOpen ? getDefaultUnifiedPersonnelPool() : [];
  }, [personnelPool, isOpen]);

  const getPersonKey = (person: UnifiedPickerPerson): string => {
    if (valueKey === 'id') return person.id;
    if (valueKey === 'empId') return person.empId || person.id;
    return person.name;
  };

  const personByKeyMap = useMemo(() => {
    const m = new Map<string, UnifiedPickerPerson>();
    resolvedPool.forEach(p => {
      m.set(getPersonKey(p), p);
    });
    return m;
  }, [resolvedPool, valueKey]);

  const selectedPeople = useMemo(() => {
    return draftValues
      .map(val => personByKeyMap.get(val))
      .filter((p): p is UnifiedPickerPerson => Boolean(p));
  }, [draftValues, personByKeyMap]);

  if (!isOpen || typeof document === 'undefined') return null;

  const resolvedTitle = title || (mode === 'multiple' ? '全厂作业人员选派名册库' : '选择人员');
  const resolvedSubtitle =
    subtitle ||
    (mode === 'multiple'
      ? '左侧选择组织部门或班组，中间勾选对应人员，支持按姓名、工种、工号或部门模糊检索'
      : '左侧选择组织部门或班组查看对应人员，支持按姓名、工种、工号或部门模糊检索');
  const resolvedBadge = badgeLabel || `共 ${resolvedPool.length} 名人员`;
  const resolvedConfirmLabel =
    confirmLabel || (mode === 'multiple' ? '确认完成选派' : '确认选择');

  const handleSingleClick = (person: UnifiedPickerPerson) => {
    const key = getPersonKey(person);
    if (disabledMap?.get(key)) return;
    if (instantConfirmSingle) {
      onConfirm([person]);
      onClose();
    } else {
      setDraftValues([key]);
    }
  };

  const handleConfirm = () => {
    onConfirm(selectedPeople);
    onClose();
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[95] bg-black/60 flex items-center justify-center p-4 backdrop-blur-xs"
      onClick={e => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`bg-white rounded-xl shadow-2xl border border-slate-200 w-full ${
          mode === 'multiple' ? 'max-w-5xl' : 'max-w-3xl'
        } overflow-hidden animate-card-entrance my-auto max-h-[90vh] flex flex-col`}
      >
        {/* 深色渐变头部 */}
        <div className="px-5 py-3.5 bg-gradient-to-r from-slate-900 to-blue-950 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center shadow-xs shrink-0">
              <Users className="w-4 h-4 text-white" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold flex items-center gap-2 flex-wrap">
                <span className="truncate">{resolvedTitle}</span>
                <span className="text-[10px] bg-blue-500/20 text-blue-200 border border-blue-400/40 px-2 py-0.5 rounded font-mono shrink-0">
                  {resolvedBadge}
                </span>
              </h3>
              <p className="text-[11px] text-slate-300 truncate">{resolvedSubtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 rounded-md hover:bg-white/10 cursor-pointer shrink-0"
            title="关闭"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 复用统一人员选择面板 */}
        <UnifiedPersonnelPickerPanel
          mode={mode}
          personnelPool={resolvedPool}
          selectedValues={draftValues}
          valueKey={valueKey}
          onChange={nextVals => setDraftValues(nextVals)}
          onSingleSelect={handleSingleClick}
          maxCount={maxCount}
          maxCountLabel={maxCountLabel}
          disabledMap={disabledMap}
          filterToggle={filterToggle}
          emptyMiddleText={emptyMiddleText}
          autoFocusSearch={true}
          resetKey={isOpen}
          onFilteredCountChange={setFilteredCount}
        />

        {/* 底部操作栏 */}
        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between shrink-0">
          {mode === 'multiple' ? (
            <>
              <div className="text-xs text-slate-600 font-semibold">
                已选择 <strong className="text-blue-700 font-bold">{draftValues.length}</strong>{' '}
                {selectionVerb || '人'}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="button"
                  onClick={handleConfirm}
                  className="px-4 py-1.5 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-xs transition-colors cursor-pointer flex items-center gap-1"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{resolvedConfirmLabel}</span>
                </button>
              </div>
            </>
          ) : (
            <>
              <span className="text-xs text-slate-500">
                当前显示：<strong className="text-slate-800">{filteredCount}</strong> 人
                {instantConfirmSingle ? '（点击人员卡片即可选中）' : '（选中后点击确认）'}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-100 cursor-pointer"
                >
                  {instantConfirmSingle ? '关闭' : '取消'}
                </button>
                {!instantConfirmSingle && (
                  <button
                    type="button"
                    disabled={selectedPeople.length === 0}
                    onClick={handleConfirm}
                    className={`px-4 py-1.5 text-xs font-bold rounded-lg transition-colors flex items-center gap-1 ${
                      selectedPeople.length > 0
                        ? 'bg-blue-600 hover:bg-blue-700 text-white cursor-pointer shadow-xs'
                        : 'bg-slate-200 text-slate-400 cursor-not-allowed'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>{resolvedConfirmLabel}</span>
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
