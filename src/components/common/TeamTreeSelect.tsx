/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * 统一组织部门树与树形下拉选择组件 (DepartmentTreePanel + TeamTreeSelect)
 * 严格关联【班组管理】组织架构主数据 (公司 -> 部门/车间 -> 作业班组 -> 施工作业队)
 * 支持模糊检索自动展开命中分支、节点人员统计、Portal 浮层防裁剪与过滤/表单双模式
 */

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronRight,
  ChevronDown,
  Search,
  Building2,
  Users,
  Layers,
  HardHat,
  Check,
  X,
  FolderTree,
  Info
} from 'lucide-react';
import {
  DepartmentNode,
  getStoredDepartments,
  getAllDescendantIds,
  flattenDepartments,
  getDepartmentFullPath,
  getGradeLabel
} from '@/src/data/departmentData';
import { DetailedPersonnel } from '@/src/data/mockPersonnel';

/**
 * 判断人员所属部门/班组是否匹配目标组织树节点（含子孙节点与历史简称兼容）
 */
export function doesDeptMatchPersonnel(
  deptId: string,
  personDept: string,
  personDeptId?: string,
  departments?: DepartmentNode[],
  flatDepartments?: DepartmentNode[]
): boolean {
  if (!deptId || deptId === 'ALL' || deptId === 'all') return true;
  const tree = departments || getStoredDepartments();
  const flat = flatDepartments || flattenDepartments(tree);
  const subIds = getAllDescendantIds(tree, deptId, true);
  if (personDeptId && subIds.includes(personDeptId)) return true;

  const trimmed = (personDept || '').trim();
  if (!trimmed) return false;

  const targetNodes = flat.filter(d => subIds.includes(d.deptid));
  return targetNodes.some(n => {
    const name = n.deptname;
    return (
      trimmed === name ||
      trimmed.includes(name) ||
      name.includes(trimmed) ||
      (name === '船体电焊一组' && trimmed.includes('电焊')) ||
      (name === '船体装配二班' && trimmed.includes('装配')) ||
      (name === '特种喷涂一组' && (trimmed.includes('喷涂') || trimmed.includes('涂装'))) ||
      (name === '大合拢搭载班' && (trimmed.includes('搭载') || trimmed.includes('船装'))) ||
      (name === '起重吊装组' && trimmed.includes('起重')) ||
      (name === '船坞码头安全督查巡检组' && (trimmed.includes('安全') || trimmed.includes('安环'))) ||
      (n.deptid === 'DEPT-030' && trimmed === '涂装部') ||
      (n.deptid === 'DEPT-010' && trimmed.includes('打磨'))
    );
  });
}

export function getDeptNodeIcon(grade: number) {
  switch (grade) {
    case 1:
      return <Building2 className="w-3.5 h-3.5 text-blue-600 shrink-0" />;
    case 2:
      return <Layers className="w-3.5 h-3.5 text-indigo-500 shrink-0" />;
    case 3:
      return <Users className="w-3.5 h-3.5 text-emerald-600 shrink-0" />;
    case 4:
      return <HardHat className="w-3.5 h-3.5 text-amber-600 shrink-0" />;
    default:
      return <FolderTree className="w-3.5 h-3.5 text-slate-500 shrink-0" />;
  }
}

export interface DepartmentTreePanelProps {
  departments?: DepartmentNode[];
  selectedDeptId: string; // 可传 deptid 或 'ALL' / 'all' / ''
  onSelectDept: (
    deptId: string,
    selectedNode: DepartmentNode | null,
    descendantIds: string[],
    matchedNames: string[]
  ) => void;
  showSearch?: boolean;
  searchPlaceholder?: string;
  autoFocusSearch?: boolean;
  allOptionLabel?: string | null;
  allOptionValue?: string;
  allCount?: number;
  countGetter?: (node: DepartmentNode, descendantIds: string[], matchedNames: string[]) => number | undefined;
  rootOption?: { value: string; label: string } | null;
  excludeIds?: string[];
  showGradeBadge?: boolean;
  showLeader?: boolean;
  compact?: boolean;
  bodyClassName?: string;
  className?: string;
}

/**
 * 可复用的组织部门树面板（带模糊搜索、自动展开匹配路径、数量统计）
 */
export function DepartmentTreePanel({
  departments: externalDepartments,
  selectedDeptId,
  onSelectDept,
  showSearch = true,
  searchPlaceholder = '搜索部门、车间或班组...',
  autoFocusSearch = false,
  allOptionLabel = '全部部门',
  allOptionValue = 'ALL',
  allCount,
  countGetter,
  rootOption = null,
  excludeIds = [],
  showGradeBadge = true,
  showLeader = false,
  compact = false,
  bodyClassName = 'flex-1 overflow-y-auto p-2 space-y-0.5',
  className = ''
}: DepartmentTreePanelProps) {
  const [internalDepartments, setInternalDepartments] = useState<DepartmentNode[]>(() => getStoredDepartments());
  const departmentTree = externalDepartments || internalDepartments;
  const [searchKeyword, setSearchKeyword] = useState<string>('');
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(() => {
    const flat = flattenDepartments(externalDepartments || getStoredDepartments());
    return new Set(flat.filter(d => (d.deptgrade || 1) <= 2).map(d => d.deptid));
  });

  useEffect(() => {
    if (externalDepartments) return;
    const loadDepts = () => {
      const depts = getStoredDepartments();
      setInternalDepartments(depts);
    };
    const handleUpdate = (e: Event) => {
      const custom = e as CustomEvent<DepartmentNode[]>;
      if (custom.detail) {
        setInternalDepartments(custom.detail);
      } else {
        loadDepts();
      }
    };
    window.addEventListener('departments_updated', handleUpdate);
    return () => window.removeEventListener('departments_updated', handleUpdate);
  }, [externalDepartments]);

  const excludeSet = useMemo(() => new Set(excludeIds), [excludeIds]);
  const flatDepartments = useMemo(() => flattenDepartments(departmentTree), [departmentTree]);
  const normalizedQuery = searchKeyword.trim().toLowerCase();

  const toggleExpand = (deptId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setExpandedKeys(prev => {
      const next = new Set(prev);
      if (next.has(deptId)) next.delete(deptId);
      else next.add(deptId);
      return next;
    });
  };

  const handleSelect = (node: DepartmentNode | null, customValue?: string) => {
    if (!node) {
      onSelectDept(customValue ?? allOptionValue, null, [], []);
      return;
    }
    const descendantIds = getAllDescendantIds(departmentTree, node.deptid, true);
    const matchedNames = flatDepartments
      .filter(d => descendantIds.includes(d.deptid))
      .map(d => d.deptname);
    onSelectDept(node.deptid, node, descendantIds, matchedNames);
  };

  const nodeMatchesQuery = useCallback(
    (n: DepartmentNode): boolean => {
      if (!normalizedQuery) return true;
      return (
        n.deptname.toLowerCase().includes(normalizedQuery) ||
        (n.deptcode || '').toLowerCase().includes(normalizedQuery) ||
        (n.leader || '').toLowerCase().includes(normalizedQuery) ||
        (n.workLocation || '').toLowerCase().includes(normalizedQuery)
      );
    },
    [normalizedQuery]
  );

  const hasMatchingDescendant = useCallback(
    (n: DepartmentNode): boolean => {
      if (!n.children || n.children.length === 0) return false;
      return n.children.some(
        child => !excludeSet.has(child.deptid) && (nodeMatchesQuery(child) || hasMatchingDescendant(child))
      );
    },
    [excludeSet, nodeMatchesQuery]
  );

  const renderTreeNode = (node: DepartmentNode, level = 0): React.ReactNode => {
    if (excludeSet.has(node.deptid)) return null;

    const visibleChildren = (node.children || []).filter(c => !excludeSet.has(c.deptid));
    const hasChildren = visibleChildren.length > 0;
    const isExpanded = expandedKeys.has(node.deptid) || normalizedQuery !== '';
    const isSelected = selectedDeptId === node.deptid;
    const isSelfMatch = nodeMatchesQuery(node);
    const hasChildMatch = hasMatchingDescendant(node);

    if (!isSelfMatch && !hasChildMatch) return null;

    const descendantIds = getAllDescendantIds(departmentTree, node.deptid, true);
    const matchedNames = flatDepartments
      .filter(d => descendantIds.includes(d.deptid))
      .map(d => d.deptname);
    const count = countGetter ? countGetter(node, descendantIds, matchedNames) : undefined;
    const gradeStyle = getGradeLabel(node.deptgrade);

    return (
      <div key={node.deptid} className="select-none">
        <div
          onClick={() => handleSelect(node)}
          style={{ paddingLeft: `${level * (compact ? 12 : 14) + 8}px` }}
          className={`group flex items-center justify-between py-1.5 pr-2 rounded-lg cursor-pointer transition-all text-xs ${
            isSelected
              ? 'bg-blue-50 text-blue-700 font-bold border border-blue-200/90 shadow-2xs'
              : 'text-slate-700 hover:bg-slate-100/80 border border-transparent'
          }`}
        >
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            {hasChildren ? (
              <button
                type="button"
                onClick={e => toggleExpand(node.deptid, e)}
                className="w-4 h-4 flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 rounded transition-colors shrink-0 cursor-pointer"
              >
                {isExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
              </button>
            ) : (
              <div className="w-4 shrink-0 flex items-center justify-center">
                <span className="w-1.5 h-1.5 rounded-full bg-slate-300" />
              </div>
            )}

            {getDeptNodeIcon(node.deptgrade)}

            <span className="truncate" title={node.deptname}>
              {node.deptname}
            </span>

            {showLeader && node.leader && (
              <span className="text-[10px] text-slate-400 font-normal truncate hidden sm:inline">
                ({node.leader})
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0 ml-1.5">
            {showGradeBadge && (
              <span
                className={`text-[9px] px-1.5 py-0.2 rounded border font-medium ${gradeStyle.bg} ${gradeStyle.text} ${gradeStyle.border}`}
              >
                {node.deptgrade === 1
                  ? '公司'
                  : node.deptgrade === 2
                  ? '车间/部'
                  : node.deptgrade === 3
                  ? '班组'
                  : '队'}
              </span>
            )}

            {typeof count === 'number' && (
              <span
                className={`text-[10px] font-mono px-1.5 py-0.2 rounded font-semibold ${
                  isSelected
                    ? 'bg-blue-200/80 text-blue-800'
                    : count > 0
                    ? 'bg-slate-200/70 text-slate-600'
                    : 'text-slate-300'
                }`}
              >
                {count}
              </span>
            )}

            {isSelected && <Check className="w-3.5 h-3.5 text-blue-600 shrink-0" />}
          </div>
        </div>

        {hasChildren && isExpanded && (
          <div className="relative border-l border-slate-200/70 ml-4 pl-0 space-y-0.5 mt-0.5">
            {visibleChildren.map(child => renderTreeNode(child, level + 1))}
          </div>
        )}
      </div>
    );
  };

  const renderedRoots = departmentTree.map(root => renderTreeNode(root, 0)).filter(Boolean);
  const isAllSelected =
    allOptionLabel !== null &&
    (selectedDeptId === allOptionValue || selectedDeptId === 'ALL' || selectedDeptId === 'all');

  return (
    <div className={`flex flex-col min-h-0 ${className}`}>
      {showSearch && (
        <div className="p-2 border-b border-slate-200/80 bg-slate-50/70 shrink-0">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchKeyword}
              onChange={e => setSearchKeyword(e.target.value)}
              placeholder={searchPlaceholder}
              autoFocus={autoFocusSearch}
              className="w-full pl-8 pr-7 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
            />
            {searchKeyword && (
              <button
                type="button"
                onClick={() => setSearchKeyword('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
                title="清空搜索"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>
      )}

      <div className={bodyClassName}>
        {rootOption && (
          <div
            onClick={() => handleSelect(null, rootOption.value)}
            className={`flex items-center justify-between py-1.5 px-2.5 rounded-lg cursor-pointer text-xs transition-colors mb-1 ${
              selectedDeptId === rootOption.value
                ? 'bg-blue-50 text-blue-700 font-bold border border-blue-200'
                : 'text-slate-700 hover:bg-slate-100 border border-transparent'
            }`}
          >
            <span className="flex items-center gap-1.5 truncate">
              <Building2 className="w-3.5 h-3.5 text-blue-600 shrink-0" />
              <span className="truncate">{rootOption.label}</span>
            </span>
            {selectedDeptId === rootOption.value && <Check className="w-3.5 h-3.5 text-blue-600 shrink-0" />}
          </div>
        )}

        {allOptionLabel !== null && !normalizedQuery && (
          <div
            onClick={() => handleSelect(null, allOptionValue)}
            className={`flex items-center justify-between py-1.5 px-2.5 rounded-lg cursor-pointer text-xs transition-colors mb-0.5 ${
              isAllSelected
                ? 'bg-blue-50 text-blue-700 font-bold border border-blue-200'
                : 'text-slate-700 hover:bg-slate-100 border border-transparent'
            }`}
          >
            <span className="flex items-center gap-1.5 truncate">
              <Building2 className="w-3.5 h-3.5 text-blue-600 shrink-0" />
              <span className="truncate">{allOptionLabel}</span>
            </span>
            <div className="flex items-center gap-1 shrink-0">
              {typeof allCount === 'number' && (
                <span
                  className={`text-[10px] px-1.5 py-0.2 rounded font-mono ${
                    isAllSelected ? 'bg-blue-200/70 text-blue-800 font-semibold' : 'bg-slate-200/60 text-slate-500'
                  }`}
                >
                  {allCount}
                </span>
              )}
              {isAllSelected && <Check className="w-3.5 h-3.5 text-blue-600" />}
            </div>
          </div>
        )}

        {renderedRoots.length > 0 ? (
          renderedRoots
        ) : (
          <div className="py-6 text-center text-xs text-slate-400">
            {normalizedQuery ? `未找到包含“${searchKeyword}”的组织部门` : '暂无组织架构信息，可在【班组管理】中配置'}
          </div>
        )}
      </div>
    </div>
  );
}

export interface TeamTreeSelectProps {
  value: string; // 选中的部门/班组 deptid 或 deptname 或 'all' / ''
  onChange: (
    value: string,
    selectedNode: DepartmentNode | null,
    descendantIds: string[],
    matchedNames: string[]
  ) => void;
  personnelList?: DetailedPersonnel[];
  mode?: 'filter' | 'select'; // filter: 列表筛选（含“全部”）; select: 表单单选
  valueKey?: 'id' | 'name'; // 返回与匹配 value 使用 deptid 还是 deptname
  allLabel?: string; // filter 模式下“全部”的文案
  rootOption?: { value: string; label: string } | null;
  excludeIds?: string[];
  showPersonnelCount?: boolean;
  disabled?: boolean;
  className?: string;
  placeholder?: string;
}

export function TeamTreeSelect({
  value,
  onChange,
  personnelList = [],
  mode = 'filter',
  valueKey = 'id',
  allLabel = '全部人员班组 (全厂架构)',
  rootOption = null,
  excludeIds = [],
  showPersonnelCount,
  disabled = false,
  className = '',
  placeholder
}: TeamTreeSelectProps) {
  const [departmentTree, setDepartmentTree] = useState<DepartmentNode[]>(() => getStoredDepartments());
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [dropdownStyle, setDropdownStyle] = useState<{
    top: number;
    left: number;
    width: number;
    maxHeight: number;
  } | null>(null);

  const triggerRef = useRef<HTMLDivElement>(null);
  const portalRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const loadDepts = () => setDepartmentTree(getStoredDepartments());
    const handleUpdate = (e: Event) => {
      const custom = e as CustomEvent<DepartmentNode[]>;
      if (custom.detail) setDepartmentTree(custom.detail);
      else loadDepts();
    };
    window.addEventListener('departments_updated', handleUpdate);
    return () => window.removeEventListener('departments_updated', handleUpdate);
  }, []);

  const flatDepartments = useMemo(() => flattenDepartments(departmentTree), [departmentTree]);

  const selectedNode = useMemo(() => {
    if (!value || value === 'all' || value === 'ALL') return null;
    if (rootOption && value === rootOption.value) return null;
    return (
      flatDepartments.find(d => (valueKey === 'name' ? d.deptname === value || d.deptid === value : d.deptid === value)) ||
      null
    );
  }, [value, valueKey, flatDepartments, rootOption]);

  const selectedFullPath = useMemo(() => {
    if (!selectedNode) return '';
    return getDepartmentFullPath(departmentTree, selectedNode.deptid);
  }, [selectedNode, departmentTree]);

  const shouldShowCount = showPersonnelCount ?? personnelList.length > 0;

  const nodePersonnelCountMap = useMemo(() => {
    const countMap = new Map<string, number>();
    if (!shouldShowCount) return countMap;
    flatDepartments.forEach(node => {
      const count = personnelList.filter(p =>
        doesDeptMatchPersonnel(node.deptid, p.department || '', undefined, departmentTree, flatDepartments)
      ).length;
      countMap.set(node.deptid, count);
    });
    return countMap;
  }, [shouldShowCount, departmentTree, flatDepartments, personnelList]);

  const updatePosition = useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const viewportW = window.innerWidth;
    const viewportH = window.innerHeight;
    const width = Math.min(Math.max(rect.width, 310), viewportW - 16);
    const left = Math.max(8, Math.min(rect.left, viewportW - width - 8));
    const spaceBelow = viewportH - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const estimatedPanelHeight = 360;

    let top = rect.bottom + 6;
    let maxHeight = Math.min(estimatedPanelHeight, Math.max(220, spaceBelow));

    if (spaceBelow < 250 && spaceAbove > spaceBelow) {
      maxHeight = Math.min(estimatedPanelHeight, Math.max(200, spaceAbove));
      top = Math.max(8, rect.top - Math.min(estimatedPanelHeight, maxHeight) - 6);
    }

    setDropdownStyle({ top, left, width, maxHeight });
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    updatePosition();
    const handleReposition = () => updatePosition();
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        triggerRef.current &&
        !triggerRef.current.contains(target) &&
        (!portalRef.current || !portalRef.current.contains(target))
      ) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };

    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, updatePosition]);

  const resolvedPlaceholder = placeholder || (mode === 'filter' ? allLabel : '请选择所属组织部门 / 班组');

  const handleTreeSelect = (
    deptId: string,
    node: DepartmentNode | null,
    descendantIds: string[],
    matchedNames: string[]
  ) => {
    if (!node) {
      const fallbackVal = rootOption ? rootOption.value : mode === 'filter' ? 'all' : '';
      onChange(fallbackVal, null, [], []);
      setIsOpen(false);
      return;
    }
    const emitVal = valueKey === 'name' ? node.deptname : node.deptid;
    onChange(emitVal, node, descendantIds, matchedNames);
    setIsOpen(false);
  };

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation();
    onChange(mode === 'filter' ? 'all' : '', null, [], []);
  };

  const isRootSelected = Boolean(rootOption && value === rootOption.value);
  const customUnmatchedText =
    !selectedNode && !isRootSelected && value && value !== 'all' && value !== 'ALL' ? value : '';
  const hasActiveDisplay = Boolean(selectedNode || isRootSelected || customUnmatchedText);

  return (
    <div className={`relative ${className}`} ref={triggerRef}>
      <div
        onClick={() => !disabled && setIsOpen(prev => !prev)}
        className={`w-full flex items-center justify-between px-2.5 py-1.5 text-xs rounded-lg border transition-all shadow-2xs select-none ${
          disabled
            ? 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed'
            : isOpen
            ? 'border-blue-500 ring-2 ring-blue-500/20 bg-white cursor-pointer'
            : hasActiveDisplay
            ? 'bg-blue-50/40 border-blue-400 text-blue-900 font-medium cursor-pointer'
            : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300 cursor-pointer'
        }`}
        title={selectedFullPath || customUnmatchedText || resolvedPlaceholder}
      >
        <div className="flex items-center gap-1.5 truncate flex-1 min-w-0 pr-1">
          {selectedNode ? (
            <>
              {getDeptNodeIcon(selectedNode.deptgrade)}
              <span className="font-semibold text-blue-950 truncate">{selectedNode.deptname}</span>
              <span className="text-[10px] bg-blue-100 text-blue-700 px-1 py-0.2 rounded border border-blue-200/70 font-medium shrink-0">
                {selectedNode.deptgrade === 1
                  ? '公司'
                  : selectedNode.deptgrade === 2
                  ? '部门车间'
                  : selectedNode.deptgrade === 3
                  ? '班组'
                  : '作业队'}
              </span>
            </>
          ) : isRootSelected && rootOption ? (
            <>
              <Building2 className="w-3.5 h-3.5 text-blue-600 shrink-0" />
              <span className="font-semibold text-blue-950 truncate">{rootOption.label}</span>
            </>
          ) : customUnmatchedText ? (
            <>
              <Building2 className="w-3.5 h-3.5 text-blue-600 shrink-0" />
              <span className="font-semibold text-slate-900 truncate">{customUnmatchedText}</span>
            </>
          ) : (
            <>
              <FolderTree className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className="text-slate-400 truncate">{resolvedPlaceholder}</span>
            </>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0 text-slate-400">
          {hasActiveDisplay && !disabled && !isRootSelected && (
            <button
              type="button"
              onClick={handleClear}
              className="p-0.5 hover:text-slate-600 hover:bg-slate-200/60 rounded transition-colors cursor-pointer"
              title={mode === 'filter' ? '清除筛选，查看全部' : '清空部门选择'}
            >
              <X className="w-3 h-3" />
            </button>
          )}
          <ChevronDown
            className={`w-3.5 h-3.5 transition-transform duration-200 ${isOpen ? 'rotate-180 text-blue-600' : ''}`}
          />
        </div>
      </div>

      {isOpen &&
        dropdownStyle &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={portalRef}
            style={{
              position: 'fixed',
              top: dropdownStyle.top,
              left: dropdownStyle.left,
              width: dropdownStyle.width,
              maxHeight: dropdownStyle.maxHeight
            }}
            className="z-[110] bg-white border border-slate-200 rounded-xl shadow-2xl flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150"
          >
            <DepartmentTreePanel
              departments={departmentTree}
              selectedDeptId={selectedNode ? selectedNode.deptid : isRootSelected && rootOption ? rootOption.value : 'all'}
              onSelectDept={handleTreeSelect}
              showSearch={true}
              autoFocusSearch={true}
              searchPlaceholder="输入部门、车间、班组或负责人模糊检索..."
              allOptionLabel={mode === 'filter' ? allLabel : null}
              allOptionValue="all"
              allCount={shouldShowCount ? personnelList.length : undefined}
              countGetter={
                shouldShowCount ? node => nodePersonnelCountMap.get(node.deptid) ?? 0 : undefined
              }
              rootOption={rootOption}
              excludeIds={excludeIds}
              showGradeBadge={true}
              showLeader={true}
              bodyClassName="flex-1 overflow-y-auto p-1.5 space-y-0.5 overscroll-contain min-h-0"
              className="flex-1 min-h-0"
            />

            <div className="px-2.5 py-1.5 border-t border-slate-100 bg-slate-50 text-[10px] text-slate-500 flex items-center justify-between shrink-0">
              <span className="flex items-center gap-1 truncate text-slate-400">
                <Info className="w-3 h-3 text-blue-500 shrink-0" />
                <span>数据实时关联【班组管理】组织树</span>
              </span>
              <span className="font-mono text-slate-400 shrink-0">共 {flatDepartments.length} 级节点</span>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
