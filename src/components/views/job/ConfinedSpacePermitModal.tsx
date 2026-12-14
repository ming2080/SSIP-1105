/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * 福建东南造船有限公司 - 办理有限空间作业审批表模态框
 * 严格遵照：《福建东南造船有限公司 有限空间作业安全管理规定》及附件审批表要求
 * 深度联动：前面系统已生成的【有限空间作业面】数据底座
 */

import React, { useState, useMemo, useEffect } from 'react';
import { 
  X, 
  FileCheck2, 
  Flame, 
  ShieldAlert, 
  ShieldCheck, 
  Users, 
  AlertTriangle, 
  Activity, 
  Clock, 
  Building2, 
  CheckCircle2, 
  Radio, 
  Sparkles,
  Info,
  Ship,
  Anchor,
  Search,
  UserPlus,
  Check,
  ChevronRight,
  ChevronDown,
  FolderTree,
  Edit3,
  Ban,
  FileSignature,
  Save,
  Copy,
  Lock
} from 'lucide-react';
import { 
  ConfinedSpacePermit, 
  ConfinedSpaceLevel, 
  SpecificOperationFlags, 
  HazardIdentification, 
  ConfinedSafetyMeasures, 
  ApprovalHistoryItem,
  buildApprovalStepsForLevel,
  getAvailableConfinedWorkfaces,
  getPermitApprovalHistory,
  formatLocalDateTime,
  isConfinedSpaceSealed,
  doesWorkfaceMatchProject,
  validatePermitProjectAndSpace
} from '@/src/data/confinedSpacePermitData';
import {
  normalizePermitState,
  PERMIT_STATE_META
} from '@/src/data/permitStateMachine';
import { WorkfaceRecord } from '@/src/data/workfaceData';
import { getStoredProjects, getEquivalentProjectIds } from '@/src/data/mockProjects';
import { CreatedProjectData } from '@/src/components/views/CreateProjectModal';
import { MOCK_PERSONNEL_LIST } from '@/src/data/mockPersonnel';
import {
  DepartmentNode,
  getStoredDepartments,
  getAllDescendantIds,
  flattenDepartments
} from '@/src/data/departmentData';
import {
  getStoredPersonnelList,
  resolveSessionIdentity,
  resolveStepApproverPool,
  formatPersonnelShortDept,
  isPersonnelActive
} from '@/src/data/userPersonnelLink';
import { SessionUserDetail } from '@/src/lib/eventBus';

interface UnifiedPickerPerson {
  id: string;
  empId?: string;
  empCode?: string;
  name: string;
  role: string;
  department: string;
  deptId?: string;
  phone: string;
  avatarBg: string;
  avatarText: string;
  systemUsername?: string;
}

interface ConfinedSpacePermitModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (permit: ConfinedSpacePermit) => void;
  preselectedWorkfaceId?: string; // 如果从某个有限空间作业面直接点击发起，可自动带入
  editingPermit?: ConfinedSpacePermit | null; // 如果从草稿/已驳回/已撤回作业票点击编辑，回填数据
  copyFromPermit?: ConfinedSpacePermit | null; // 复制新建来源单据
  currentUser?: Partial<SessionUserDetail> | null;
}

export function ConfinedSpacePermitModal({
  isOpen,
  onClose,
  onSubmit,
  preselectedWorkfaceId,
  editingPermit,
  copyFromPermit,
  currentUser
}: ConfinedSpacePermitModalProps) {
  const currentIdentity = useMemo(() => resolveSessionIdentity(currentUser), [currentUser, isOpen]);

  // 合并人员管理主库与实时定位人员池（优先人员管理真实档案，确保 empID 与部门准确）
  const unifiedPersonnelPool = useMemo<UnifiedPickerPerson[]>(() => {
    const dhrList = getStoredPersonnelList().filter(p => isPersonnelActive(p));
    const map = new Map<string, UnifiedPickerPerson>();
    dhrList.forEach(p => {
      map.set(p.name, {
        id: p.empID,
        empId: p.empID,
        empCode: p.empcode || p.empID,
        name: p.name,
        role: p.gwName || '作业人员',
        department: formatPersonnelShortDept(p.deptname) || p.deptname,
        deptId: p.DEPT_CODE,
        phone: p.cellphone || '',
        avatarBg: p.hasUserAccount ? 'bg-indigo-600' : 'bg-blue-600',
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
  }, [isOpen]);
  const isEditMode = Boolean(editingPermit);
  const isCopyMode = Boolean(!editingPermit && copyFromPermit);
  const templatePermit = editingPermit || copyFromPermit || null;
  const editCanonicalState = editingPermit ? normalizePermitState(editingPermit.status) : null;
  const isEditLocked = Boolean(editingPermit && PERMIT_STATE_META[normalizePermitState(editingPermit.status)].isFormLocked);
  // 1. 实时读取项目清单与有限空间作业面清单，并监听变更事件
  const [liveProjects, setLiveProjects] = useState<CreatedProjectData[]>(() => getStoredProjects());
  const [availableConfinedSpaces, setAvailableConfinedSpaces] = useState<WorkfaceRecord[]>(() =>
    getAvailableConfinedWorkfaces()
  );

  useEffect(() => {
    const syncLiveSources = () => {
      setLiveProjects(getStoredProjects());
      setAvailableConfinedSpaces(getAvailableConfinedWorkfaces());
    };
    if (isOpen) {
      syncLiveSources();
    }
    window.addEventListener('shipyard_projects_updated', syncLiveSources);
    window.addEventListener('workfaces_updated', syncLiveSources);
    window.addEventListener('shipyard_workfaces_changed', syncLiveSources);
    window.addEventListener('storage', syncLiveSources);
    return () => {
      window.removeEventListener('shipyard_projects_updated', syncLiveSources);
      window.removeEventListener('workfaces_updated', syncLiveSources);
      window.removeEventListener('shipyard_workfaces_changed', syncLiveSources);
      window.removeEventListener('storage', syncLiveSources);
    };
  }, [isOpen]);

  // 2. 选择项目下拉列表：仅保留非竣工状态（status !== 'completed'）的项目，并统计其下非封舱可选有限空间数量
  const selectableProjects = useMemo(() => {
    return liveProjects
      .filter(project => project.status !== 'completed')
      .map(project => {
        const openSpaceCount = availableConfinedSpaces.filter(
          wf => !isConfinedSpaceSealed(wf) && doesWorkfaceMatchProject(wf, project)
        ).length;
        return { project, openSpaceCount };
      });
  }, [liveProjects, availableConfinedSpaces]);

  // 3. 预选带入逻辑（一票一有限空间；仅自动带入非竣工项目与非封舱有限空间）
  const initialSelection = useMemo(() => {
    const findActiveProjectForPermit = (
      projectId?: string,
      projectName?: string,
      primaryWf?: WorkfaceRecord
    ): CreatedProjectData | undefined => {
      const equivIds = projectId ? getEquivalentProjectIds(projectId) : [];
      if (equivIds.length > 0) {
        const byId = selectableProjects.find(item => equivIds.includes(item.project.id));
        if (byId) return byId.project;
      }
      if (primaryWf) {
        const byWf = selectableProjects.find(item => doesWorkfaceMatchProject(primaryWf, item.project));
        if (byWf) return byWf.project;
      }
      if (projectName) {
        const byName = selectableProjects.find(
          item =>
            item.project.name === projectName ||
            item.project.name.includes(projectName) ||
            projectName.includes(item.project.name)
        );
        if (byName) return byName.project;
      }
      return undefined;
    };

    if (templatePermit) {
      const targetId = templatePermit.confinedSpaceId || templatePermit.confinedSpaceIds?.[0] || '';
      const primaryCode = (templatePermit.confinedSpaceCode || '').split(/\s*\/\s*/)[0]?.trim();
      const primaryWf = availableConfinedSpaces.find(
        w => (targetId && w.id === targetId) || (primaryCode && w.code === primaryCode)
      );
      const matchedProject = findActiveProjectForPermit(
        templatePermit.projectId,
        templatePermit.projectName,
        primaryWf
      );
      const canPreselectWf = Boolean(matchedProject && primaryWf && !isConfinedSpaceSealed(primaryWf));
      return {
        projectId: matchedProject?.id || '',
        wfId: canPreselectWf && primaryWf ? primaryWf.id : ''
      };
    }

    if (preselectedWorkfaceId) {
      const match = availableConfinedSpaces.find(w => w.id === preselectedWorkfaceId);
      if (match && !isConfinedSpaceSealed(match)) {
        const matchedProject = findActiveProjectForPermit(match.projectId, match.projectName, match);
        if (matchedProject) {
          return { projectId: matchedProject.id, wfId: match.id };
        }
      }
    }
    return { projectId: '', wfId: '' };
  }, [templatePermit, preselectedWorkfaceId, availableConfinedSpaces, selectableProjects]);

  const [selectedProjectId, setSelectedProjectId] = useState<string>(initialSelection.projectId);
  const [workfaceSearch, setWorkfaceSearch] = useState<string>('');
  const [selectedWfId, setSelectedWfId] = useState<string>(initialSelection.wfId);
  const [isSpaceDropdownOpen, setIsSpaceDropdownOpen] = useState<boolean>(false);
  const spaceDropdownRef = React.useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isSpaceDropdownOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (spaceDropdownRef.current && !spaceDropdownRef.current.contains(e.target as Node)) {
        setIsSpaceDropdownOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsSpaceDropdownOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isSpaceDropdownOpen]);

  // 当前选中的项目对象（从实时项目池查询，以便检测是否刚被设为竣工）
  const currentProject = useMemo(
    () => liveProjects.find(p => p.id === selectedProjectId),
    [liveProjects, selectedProjectId]
  );

  // 当前选中的唯一有限空间作业面实体
  const currentWorkface = useMemo(() => {
    if (!selectedWfId) return undefined;
    return availableConfinedSpaces.find(w => w.id === selectedWfId);
  }, [availableConfinedSpaces, selectedWfId]);

  // 第 2 步：当前项目下所有非封舱有限空间
  const spacesForSelectedProject = useMemo(() => {
    if (!currentProject || currentProject.status === 'completed') return [];
    return availableConfinedSpaces.filter(
      wf => !isConfinedSpaceSealed(wf) && doesWorkfaceMatchProject(wf, currentProject)
    );
  }, [availableConfinedSpaces, currentProject]);

  const filteredSpacesForProject = useMemo(() => {
    const q = workfaceSearch.trim().toLowerCase();
    if (!q) return spacesForSelectedProject;
    return spacesForSelectedProject.filter(wf =>
      wf.name.toLowerCase().includes(q) ||
      wf.code.toLowerCase().includes(q) ||
      (wf.modelLevelName && wf.modelLevelName.toLowerCase().includes(q)) ||
      (wf.safetyOfficer && wf.safetyOfficer.toLowerCase().includes(q))
    );
  }, [spacesForSelectedProject, workfaceSearch]);

  // 若外部 preselectedWorkfaceId 发生变化，自动同步非竣工项目与非封舱空间
  useEffect(() => {
    if (!preselectedWorkfaceId) return;
    const match = availableConfinedSpaces.find(w => w.id === preselectedWorkfaceId);
    if (!match || isConfinedSpaceSealed(match)) return;
    const matchedProject = selectableProjects.find(item => doesWorkfaceMatchProject(match, item.project))?.project;
    if (matchedProject) {
      setSelectedProjectId(matchedProject.id);
      setSelectedWfId(match.id);
    }
  }, [preselectedWorkfaceId, availableConfinedSpaces, selectableProjects]);

  // 切换【项目】时的联动处理：重置有限空间单选
  const handleProjectChange = (newProjectId: string) => {
    setSelectedProjectId(newProjectId);
    setSelectedWfId('');
    setWorkfaceSearch('');
    setIsSpaceDropdownOpen(false);
    setSubmitError(null);
  };

  // 单选有限空间（一票一有限空间）
  const handleSelectWorkface = (wfId: string) => {
    setSelectedWfId(wfId);
    setIsSpaceDropdownOpen(false);
    setWorkfaceSearch('');
    setSubmitError(null);
  };

  // 如果编辑/复制模板关联的项目已竣工或原有限空间已封舱，给出提示
  const templateRestrictionNotice = useMemo(() => {
    if (!templatePermit) return null;
    const equivIds = templatePermit.projectId ? getEquivalentProjectIds(templatePermit.projectId) : [];
    const origProj = liveProjects.find(
      p => equivIds.includes(p.id) || p.name === templatePermit.projectName
    );
    if (origProj?.status === 'completed' && !selectedProjectId) {
      return `原关联项目「${origProj.name}」已竣工，已从可选项目中过滤，请重新选择在建项目或取消申请。`;
    }
    const targetId = templatePermit.confinedSpaceId || templatePermit.confinedSpaceIds?.[0] || '';
    const primaryCode = (templatePermit.confinedSpaceCode || '').split(/\s*\/\s*/)[0]?.trim();
    const origWf = availableConfinedSpaces.find(
      w => (targetId && w.id === targetId) || (primaryCode && w.code === primaryCode)
    );
    if (origWf && isConfinedSpaceSealed(origWf) && !selectedWfId) {
      return `原有限空间「${origWf.name}」已封舱/禁止进入，已从可选列表中过滤，请重新选择可用有限空间。`;
    }
    return null;
  }, [templatePermit, liveProjects, availableConfinedSpaces, selectedProjectId, selectedWfId]);

  // 表单状态 - 基础信息（新建时优先自动实名带入当前登录用户关联的人员档案）
  const [applicant, setApplicant] = useState<string>(
    templatePermit?.applicant || (currentIdentity.isLinked ? currentIdentity.displayName : '周晓峰')
  );
  const [applicantPhone, setApplicantPhone] = useState<string>(
    templatePermit?.applicantPhone || (currentIdentity.isLinked ? (currentIdentity.phone || '13812345678') : '13812345678')
  );
  const [applicantEmpId, setApplicantEmpId] = useState<string | undefined>(
    templatePermit?.applicantEmpId || (currentIdentity.isLinked ? currentIdentity.empId : undefined)
  );
  const [applicantEmpCode, setApplicantEmpCode] = useState<string | undefined>(
    templatePermit?.applicantEmpCode || (currentIdentity.isLinked ? currentIdentity.empCode : undefined)
  );
  const [applicantDeptId, setApplicantDeptId] = useState<string | undefined>(
    templatePermit?.applicantDeptId || (currentIdentity.isLinked ? currentIdentity.deptId : undefined)
  );
  const [department, setDepartment] = useState<string>(
    templatePermit?.department ||
      (currentIdentity.isLinked && currentIdentity.deptName ? currentIdentity.deptName : currentWorkface?.teamName || '船体二分厂合拢班')
  );

  // 监护人 (默认空值，由用户手动从人员库选择)
  const [guardian, setGuardian] = useState<string>(templatePermit?.guardian || '');
  const [guardianPhone, setGuardianPhone] = useState<string>(templatePermit?.guardianPhone || '');
  const [guardianEmpId, setGuardianEmpId] = useState<string | undefined>(templatePermit?.guardianEmpId);

  // 格式化本地日期时间为 datetime-local 标准值 (YYYY-MM-DDTHH:mm)
  const formatLocalDatetimeValue = (date: Date) => {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
  };

  const toDatetimeLocalValue = (value?: string, fallbackDate?: Date) => {
    if (value && value.trim()) {
      const normalized = value.trim().replace(' ', 'T').slice(0, 16);
      if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(normalized)) {
        return normalized;
      }
    }
    return formatLocalDatetimeValue(fallbackDate || new Date());
  };

  // 作业起止时间 (复制新建模式默认重置为当前起 24 小时有效窗)
  const [workStartTime, setWorkStartTime] = useState<string>(() =>
    toDatetimeLocalValue(isCopyMode ? undefined : editingPermit?.workStartTime, new Date())
  );
  const [workEndTime, setWorkEndTime] = useState<string>(() =>
    toDatetimeLocalValue(isCopyMode ? undefined : editingPermit?.workEndTime, new Date(Date.now() + 24 * 3600 * 1000))
  );

  // 存在以下作业 (多选)
  const [specialOps, setSpecialOps] = useState<SpecificOperationFlags>(() =>
    templatePermit?.specialOperations
      ? { ...templatePermit.specialOperations }
      : {
          gasCutting: false,
          manualArcWelding: true,
          co2Welding: false,
          argonArcWelding: false,
          coating: false
        }
  );

  // 施工具体内容
  const [workContent, setWorkContent] = useState<string>(
    templatePermit?.workContent || '舱室内结构加强筋焊接定位及焊缝打磨除锈'
  );

  // 组织架构部门树数据（与组织管理/人员管理共享）
  const [departments, setDepartments] = useState<DepartmentNode[]>(() => getStoredDepartments());
  const [expandedDeptIds, setExpandedDeptIds] = useState<string[]>(() => {
    const flat = flattenDepartments(getStoredDepartments());
    return flat.filter(d => (d.deptgrade || 1) <= 2).map(d => d.deptid);
  });

  useEffect(() => {
    const handleDeptUpdated = () => {
      setDepartments(getStoredDepartments());
    };
    window.addEventListener('departments_updated', handleDeptUpdated);
    return () => window.removeEventListener('departments_updated', handleDeptUpdated);
  }, []);

  const flatDepartments = useMemo(() => flattenDepartments(departments), [departments]);

  const toggleDeptExpand = (deptId: string) => {
    setExpandedDeptIds(prev =>
      prev.includes(deptId) ? prev.filter(id => id !== deptId) : [...prev, deptId]
    );
  };

  // 判断人员所属部门/班组是否匹配选中的组织树节点（含子孙节点）
  const doesDeptMatchPersonnel = (deptId: string, personDept: string, personDeptId?: string): boolean => {
    if (deptId === 'ALL') return true;
    const subIds = getAllDescendantIds(departments, deptId, true);
    if (personDeptId && subIds.includes(personDeptId)) return true;
    const targetNodes = flatDepartments.filter(d => subIds.includes(d.deptid));
    if (targetNodes.some(n => personDept === n.deptname || personDept.includes(n.deptname) || n.deptname.includes(personDept))) {
      return true;
    }
    if (subIds.includes('DEPT-030') && personDept === '涂装部') return true;
    if (subIds.includes('DEPT-010') && personDept === '船体打磨班组') return true;
    return false;
  };

  const getDeptLabel = (deptId: string): string => {
    if (deptId === 'ALL') return '全部部门';
    return flatDepartments.find(d => d.deptid === deptId)?.deptname || '全部部门';
  };

  // 递归渲染左侧部门树
  const renderDeptTree = (
    nodes: DepartmentNode[],
    selectedDeptId: string,
    onSelectDept: (id: string) => void,
    level = 0
  ) => {
    return nodes.map(node => {
      const hasChildren = Boolean(node.children && node.children.length > 0);
      const isExpanded = expandedDeptIds.includes(node.deptid);
      const isSelected = selectedDeptId === node.deptid;
      const count = unifiedPersonnelPool.filter(p => doesDeptMatchPersonnel(node.deptid, p.department, p.deptId)).length;

      return (
        <div key={node.deptid} className="select-none">
          <div
            onClick={() => onSelectDept(node.deptid)}
            className={`flex items-center justify-between py-1.5 pr-2 rounded-lg cursor-pointer text-xs transition-colors ${
              isSelected
                ? 'bg-blue-50 text-blue-700 font-bold border border-blue-200'
                : 'text-slate-700 hover:bg-slate-100 border border-transparent'
            }`}
            style={{ paddingLeft: `${level * 12 + 8}px` }}
          >
            <div className="flex items-center gap-1 min-w-0">
              {hasChildren ? (
                <button
                  type="button"
                  onClick={e => {
                    e.stopPropagation();
                    toggleDeptExpand(node.deptid);
                  }}
                  className="p-0.5 hover:bg-slate-200/80 rounded text-slate-400 hover:text-slate-600 cursor-pointer shrink-0"
                >
                  {isExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                </button>
              ) : (
                <span className="w-4 shrink-0" />
              )}
              <span className="truncate">{node.deptname}</span>
            </div>
            <span
              className={`text-[10px] px-1.5 py-0.2 rounded font-mono shrink-0 ${
                isSelected ? 'bg-blue-200/70 text-blue-800 font-semibold' : 'bg-slate-200/60 text-slate-500'
              }`}
            >
              {count}
            </span>
          </div>

          {hasChildren && isExpanded && (
            <div className="space-y-0.5 mt-0.5">
              {renderDeptTree(node.children!, selectedDeptId, onSelectDept, level + 1)}
            </div>
          )}
        </div>
      );
    });
  };

  // 申请人 / 专职监护人单选搜索弹窗状态 (适配树形部门+人员库)
  const [singlePickerTarget, setSinglePickerTarget] = useState<'applicant' | 'guardian' | null>(null);
  const [singlePickerSearch, setSinglePickerSearch] = useState<string>('');
  const [singlePickerDeptId, setSinglePickerDeptId] = useState<string>('ALL');

  // 入舱作业人员 (调用全厂人员表树形多选)
  const initialWorkers = templatePermit?.workers?.length
    ? [...templatePermit.workers]
    : ['王建国', '赵国庆', '黄德胜', '吴建业'];
  const [selectedWorkerNames, setSelectedWorkerNames] = useState<string[]>(initialWorkers);
  const [isPersonnelPickerOpen, setIsPersonnelPickerOpen] = useState<boolean>(false);
  const [personnelSearch, setPersonnelSearch] = useState<string>('');
  const [personnelPickerDeptId, setPersonnelPickerDeptId] = useState<string>('ALL');
  const [workerCount, setWorkerCount] = useState<number>(templatePermit?.workerCount ?? initialWorkers.length);
  const [workersText, setWorkersText] = useState<string>(initialWorkers.join(', '));

  // 表单提交校验错误提示
  const [submitError, setSubmitError] = useState<string | null>(null);

  // 编辑模式双标签：作业票信息 / 审批节点信息
  const [editTab, setEditTab] = useState<'form' | 'approval'>('form');

  useEffect(() => {
    if (isOpen) {
      setEditTab('form');
    }
  }, [isOpen, editingPermit?.id]);

  useEffect(() => {
    setWorkerCount(selectedWorkerNames.length);
    setWorkersText(selectedWorkerNames.join(', '));
  }, [selectedWorkerNames]);

  // 当从人员库选择申请人时，自动补全手机号、所属部门与实名人员 empID
  const handleApplicantSelect = (name: string) => {
    setApplicant(name);
    const found = unifiedPersonnelPool.find(p => p.name === name);
    if (found) {
      setApplicantPhone(found.phone.replace(/\*/g, '8'));
      setApplicantEmpId(found.empId);
      setApplicantEmpCode(found.empCode);
      setApplicantDeptId(found.deptId);
      if (found.department) {
        setDepartment(found.department);
      }
    }
  };

  // 当从人员库选择监护人时，自动补全手机号与 empID
  const handleGuardianSelect = (name: string) => {
    setGuardian(name);
    const found = unifiedPersonnelPool.find(p => p.name === name);
    if (found) {
      setGuardianPhone(found.phone.replace(/\*/g, '8'));
      setGuardianEmpId(found.empId);
    }
  };

  // 过滤单选人员库列表 (部门树 + 关键词)
  const filteredSinglePersonnel = useMemo(() => {
    const q = singlePickerSearch.trim().toLowerCase();
    return unifiedPersonnelPool.filter(p => {
      if (!doesDeptMatchPersonnel(singlePickerDeptId, p.department, p.deptId)) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.role.toLowerCase().includes(q) ||
        p.department.toLowerCase().includes(q) ||
        p.phone.includes(q) ||
        (p.empCode || '').toLowerCase().includes(q)
      );
    });
  }, [unifiedPersonnelPool, singlePickerSearch, singlePickerDeptId, departments, flatDepartments]);

  // 过滤全厂人员列表 (部门树 + 关键词，用于入舱多选)
  const filteredPersonnel = useMemo(() => {
    const q = personnelSearch.trim().toLowerCase();
    return unifiedPersonnelPool.filter(p => {
      if (!doesDeptMatchPersonnel(personnelPickerDeptId, p.department, p.deptId)) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.role.toLowerCase().includes(q) ||
        p.department.toLowerCase().includes(q) ||
        (p.empCode || '').toLowerCase().includes(q)
      );
    });
  }, [unifiedPersonnelPool, personnelSearch, personnelPickerDeptId, departments, flatDepartments]);

  // 危险有害因素辨识
  const [hazards, setHazards] = useState<HazardIdentification>(() =>
    templatePermit?.hazardIdentification
      ? { ...templatePermit.hazardIdentification }
      : {
          hypoxia: true,
          gasAccumulation: true,
          naturalGas: false,
          coatingExhaust: false,
          o2Abnormal: false,
          h2s: false,
          co: true,
          co2: false,
          dust: true,
          otherHazards: ''
        }
  );

  // 8 项主要安全措施默认状态（编辑草稿/驳回保留，复制新建则重置为未核验）
  const defaultSafetyMeasures: ConfinedSafetyMeasures =
    editingPermit?.safetyMeasures && !isCopyMode
      ? { ...editingPermit.safetyMeasures }
      : {
          instrumentReliable: false,
          gasDustQualified: false,
          ventilationGood: false,
          hatchBoardHung: false,
          lightingElectricityGood: false,
          ppeProvided: false,
          toolsIntact: false,
          guardianInPlace: false
        };

  // 记录用户交互前后的区域与等级状态，避免编辑/复制模式下初始挂载覆盖原票内容
  const prevWfKeyRef = React.useRef<string>(initialSelection.wfId);
  useEffect(() => {
    if (selectedWfId === prevWfKeyRef.current) return;
    prevWfKeyRef.current = selectedWfId;

    if (currentWorkface) {
      if (currentWorkface.teamName) setDepartment(currentWorkface.teamName);
      setWorkContent(`${currentWorkface.name} 密闭工序施工与安全防护巡查`);
    }
  }, [selectedWfId, currentWorkface]);

  // 自动智能判定作业等级 (依据《管理规定》第七条：特涂、容积<60m³气保焊/狭小电焊、盛装过油料/化学品自动判定为一级有限空间)
  const autoDeterminedLevel = useMemo<ConfinedSpaceLevel>(() => {
    if (specialOps.coating) return 'level_1'; // 涂装特涂为一级
    if (specialOps.argonArcWelding || specialOps.co2Welding) return 'level_1'; // 气保焊/狭小电焊为一级
    if (currentWorkface && (currentWorkface.name.includes('特涂') || currentWorkface.name.includes('LNG') || currentWorkface.name.includes('深舱'))) {
      return 'level_1';
    }
    return 'level_2';
  }, [specialOps, currentWorkface]);

  const [level, setLevel] = useState<ConfinedSpaceLevel>(templatePermit?.level || autoDeterminedLevel);
  const prevAutoLevelRef = React.useRef<ConfinedSpaceLevel>(autoDeterminedLevel);

  useEffect(() => {
    if (prevAutoLevelRef.current !== autoDeterminedLevel) {
      prevAutoLevelRef.current = autoDeterminedLevel;
      setLevel(autoDeterminedLevel);
    }
  }, [autoDeterminedLevel]);

  // 提交生成审批表或保存草稿
  const submitPermitWithTarget = (targetMode: 'draft' | 'submit') => {
    setSubmitError(null);

    if (isEditLocked && editingPermit) {
      setSubmitError(`当前作业票处于「${PERMIT_STATE_META[normalizePermitState(editingPermit.status)].label}」状态，表单已锁定不可修改！`);
      return;
    }

    if (!selectedProjectId || !currentProject) {
      if (editingPermit) {
        const latestCheck = validatePermitProjectAndSpace({
          projectId: editingPermit.projectId,
          projectName: editingPermit.projectName,
          spaceId: editingPermit.confinedSpaceId,
          spaceCode: editingPermit.confinedSpaceCode,
          spaceName: editingPermit.confinedSpaceName
        });
        if (!latestCheck.valid) {
          setSubmitError(latestCheck.reason || '原关联项目已竣工或有限空间已封舱，无法提交审核！');
          setEditTab('form');
          return;
        }
      }
      setSubmitError('请先选择非竣工状态的关联项目！');
      setEditTab('form');
      return;
    }

    if (!currentWorkface) {
      setSubmitError('请选择 1 个非封舱状态的有限空间作业区域（一票一有限空间）！');
      setEditTab('form');
      return;
    }

    if (targetMode === 'submit') {
      // 提交审核前实时读取最新存储态，再次校验项目是否被竣工、有限空间是否被封舱
      const latestCheck = validatePermitProjectAndSpace({
        projectId: currentProject.id,
        projectName: currentProject.name,
        spaceId: currentWorkface.id,
        spaceCode: currentWorkface.code,
        spaceName: currentWorkface.name
      });
      if (!latestCheck.valid) {
        setLiveProjects(getStoredProjects());
        setAvailableConfinedSpaces(getAvailableConfinedWorkfaces());
        setSubmitError(latestCheck.reason || '所选项目已竣工或有限空间已封舱，无法提交审核！');
        setEditTab('form');
        return;
      }

      if (!guardian.trim()) {
        setSubmitError('请选择专职监护人！');
        setEditTab('form');
        return;
      }

      if (!workStartTime || !workEndTime || new Date(workEndTime) <= new Date(workStartTime)) {
        setSubmitError('请正确选择计划作业起止时间，结束时间必须晚于开始时间！');
        setEditTab('form');
        return;
      }

      if (workerCount <= 0) {
        setSubmitError('请填写有效的作业人数（至少 1 人）！');
        setEditTab('form');
        return;
      }

      if (selectedWorkerNames.length === 0) {
        setSubmitError('请至少选派 1 名入舱作业人员！');
        setEditTab('form');
        return;
      }
    }

    const randomSuffix = Math.floor(100 + Math.random() * 900);
    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const permitNo = editingPermit?.permitNo || `YXKJ-${dateStr}-${randomSuffix}`;
    const id = editingPermit?.id || `CSP-${Date.now().toString().slice(-8)}`;
    const nowTime = new Date().toISOString().replace('T', ' ').substring(0, 19);

    const workersArray = selectedWorkerNames.length > 0
      ? selectedWorkerNames
      : workersText.split(/[,，、\s]+/).filter(Boolean);

    // 审批节点设定：一级4级审批；二级1级审批后自动抄送第二审批人
    const approvalSteps = buildApprovalStepsForLevel(level);
    const resolvedWorkerEmpIds = workersArray
      .map(name => unifiedPersonnelPool.find(p => p.name === name)?.empId)
      .filter((v): v is string => Boolean(v));
    const resolvedApplicantPerson = unifiedPersonnelPool.find(p => p.name === applicant);
    const finalApplicantEmpId = applicantEmpId || resolvedApplicantPerson?.empId;
    const finalApplicantEmpCode = applicantEmpCode || resolvedApplicantPerson?.empCode;
    const finalApplicantDeptId = applicantDeptId || resolvedApplicantPerson?.deptId;

    const singleSpaceId = currentWorkface.id || templatePermit?.confinedSpaceId || 'WF-UNKNOWN';
    const singleSpaceName = currentWorkface.name || templatePermit?.confinedSpaceName || '有限空间作业面';
    const singleSpaceCode = currentWorkface.code || templatePermit?.confinedSpaceCode || 'WF-CONF-01';
    const singleModelLevel = currentWorkface.modelLevelName || templatePermit?.modelLevelName || '底舱/双层底';
    const actionTimeStr = formatLocalDateTime(new Date());

    let nextHistory: ApprovalHistoryItem[];
    if (targetMode === 'draft') {
      if (editingPermit) {
        const prev = getPermitApprovalHistory(editingPermit);
        nextHistory = [
          ...prev,
          {
            id: `AH-${Date.now()}`,
            round: 1,
            action: 'draft_saved',
            roleName: '更新草稿',
            operatorName: applicant,
            time: actionTimeStr,
            comment: '保存作业票草稿内容更新（未发起审批）。'
          }
        ];
      } else {
        nextHistory = [
          {
            id: `AH-${Date.now()}`,
            round: 1,
            action: 'draft_saved',
            roleName: '保存草稿',
            operatorName: applicant,
            time: actionTimeStr,
            comment: isCopyMode && copyFromPermit
              ? `由历史单据 ${copyFromPermit.permitNo} 复制新建并暂存为草稿。`
              : `新建${singleSpaceName}有限空间作业草稿。`
          }
        ];
      }
    } else if (editingPermit && (editCanonicalState === 'rejected' || editCanonicalState === 'withdrawn')) {
      const prev = getPermitApprovalHistory(editingPermit);
      const maxRound = prev.reduce((max, item) => Math.max(max, item.round || 1), 1);
      nextHistory = [
        ...prev,
        {
          id: `AH-${Date.now()}`,
          round: maxRound + 1,
          action: 'resubmitted',
          roleName: '修改后重新提交审批',
          operatorName: applicant,
          time: actionTimeStr,
          comment:
            editCanonicalState === 'rejected'
              ? '已按驳回整改意见修改作业票内容与安全措施，保留历史驳回记录并重新提交审批。'
              : '已修改撤回的作业票内容，重新提交审批。'
        }
      ];
    } else if (editingPermit && editCanonicalState === 'draft') {
      const prev = getPermitApprovalHistory(editingPermit);
      nextHistory = [
        ...prev,
        {
          id: `AH-${Date.now()}`,
          round: 1,
          action: 'submitted',
          roleName: '草稿提交审核',
          operatorName: applicant,
          time: actionTimeStr,
          comment: `草稿完善完毕，提交${singleSpaceName}有限空间作业审批申请。`
        }
      ];
    } else {
      nextHistory = [
        {
          id: `AH-${Date.now()}`,
          round: 1,
          action: 'submitted',
          roleName: '发起作业申请',
          operatorName: applicant,
          time: actionTimeStr,
          comment: isCopyMode && copyFromPermit
            ? `由历史单据 ${copyFromPermit.permitNo} 复制新建并提交${singleSpaceName}有限空间作业审批申请。`
            : `提交${singleSpaceName}有限空间作业审批申请。`
        }
      ];
    }

    const nextStatus = targetMode === 'draft' ? 'draft' : 'pending_approval';

    const basePermit: ConfinedSpacePermit = editingPermit
      ? { ...editingPermit }
      : ({} as ConfinedSpacePermit);

    const newPermit: ConfinedSpacePermit = {
      ...basePermit,
      id,
      permitNo,
      confinedSpaceId: singleSpaceId,
      confinedSpaceIds: [singleSpaceId],
      confinedSpaceName: singleSpaceName,
      confinedSpaceCode: singleSpaceCode,
      projectId: currentProject.id || currentWorkface.projectId || templatePermit?.projectId || 'PRJ-2026-LNG01',
      projectName: currentProject.name || currentWorkface.projectName || templatePermit?.projectName || '东南造船在建船舶',
      modelLevelName: singleModelLevel,
      dockingArea: currentWorkface.dockingArea || currentProject.dockingArea || templatePermit?.dockingArea || '东南造船厂',
      applicant,
      applicantPhone,
      applicantUserId: currentIdentity.user?.userId,
      applicantUsername: currentIdentity.username,
      applicantEmpId: finalApplicantEmpId,
      applicantEmpCode: finalApplicantEmpCode,
      applicantDeptId: finalApplicantDeptId,
      department,
      applyDate: editingPermit?.applyDate || new Date().toISOString().slice(0, 10),
      level,
      levelReason: level === 'level_1'
        ? '涉及动火/特涂/狭小舱室高风险作业，按规定属一级有限空间，需履行4级审批'
        : '常规舱室施工，按规定属二级有限空间，由作业部门负责人1级审批通过后自动抄送安全环保部区域安全员',
      guardian,
      guardianPhone,
      guardianEmpId,
      workStartTime: workStartTime.replace('T', ' '),
      workEndTime: workEndTime.replace('T', ' '),
      hasSpecialOperations: Object.values(specialOps).some(Boolean),
      specialOperations: specialOps,
      workContent,
      workers: workersArray,
      workerEmpIds: resolvedWorkerEmpIds,
      workerCount: workerCount > 0 ? workerCount : workersArray.length,
      capacityLimit: currentWorkface.capacityLimit || templatePermit?.capacityLimit || 9,
      hazardIdentification: hazards,
      safetyMeasures: defaultSafetyMeasures,
      ventilationMinutes: editingPermit?.ventilationMinutes ?? 20,
      ventilationStatus: editingPermit?.ventilationStatus ?? 'continuous_running',
      gasChecks: editingPermit?.gasChecks ?? [],
      approvalSteps,
      approvalHistory: nextHistory,
      status: nextStatus,
      isBoardHung: false,
      enteredWorkerCount: 0,
      interruptionMinutes: 0,
      closeConfirmation: undefined,
      cancellationInfo: undefined,
      refusalInfo: undefined,
      completionReport: undefined,
      acceptanceReturnReason: undefined,
      createdAt: editingPermit?.createdAt || nowTime,
      updatedAt: nowTime
    };

    onSubmit(newPermit);
    onClose();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submitPermitWithTarget('submit');
  };

  const approvalStepsSummary = useMemo(() => {
    const steps = editingPermit?.approvalSteps || [];
    const approvalOnly = steps.filter(s => s.stepType !== 'cc');
    const ccCount = steps.filter(s => s.stepType === 'cc').length;
    const approvedCount = approvalOnly.filter(s => s.status === 'approved').length;
    const rejectedCount = approvalOnly.filter(s => s.status === 'rejected').length;
    const pendingCount = approvalOnly.filter(s => s.status === 'pending').length;
    return {
      steps,
      total: approvalOnly.length,
      ccCount,
      approvedCount,
      rejectedCount,
      pendingCount
    };
  }, [editingPermit]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-4xl overflow-hidden animate-card-entrance my-6 max-h-[94vh] flex flex-col">
        {/* 顶部标题栏 (严格体现文件原名) */}
        <div className="px-6 py-4 bg-gradient-to-r from-slate-900 via-blue-950 to-indigo-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className={`w-9 h-9 rounded-lg flex items-center justify-center shadow-xs ${
              isEditMode
                ? editCanonicalState === 'draft' ? 'bg-slate-600' : 'bg-amber-600'
                : isCopyMode ? 'bg-cyan-600' : 'bg-blue-600'
            }`}>
              {isEditMode ? <Edit3 className="w-5 h-5 text-white" /> : isCopyMode ? <Copy className="w-5 h-5 text-white" /> : <FileCheck2 className="w-5 h-5 text-white" />}
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base font-bold tracking-tight">
                  {isEditMode && editingPermit
                    ? `${editCanonicalState === 'draft' ? '编辑草稿' : '修改作业票'} · ${editingPermit.permitNo}`
                    : isCopyMode && copyFromPermit
                      ? `复制新建作业票（基于 ${copyFromPermit.permitNo}）`
                      : '作业票申请'}
                </h2>
                {editCanonicalState === 'draft' && (
                  <span className="text-[10px] px-2 py-0.5 rounded bg-slate-500/30 text-slate-200 border border-slate-400/40 font-semibold">
                    草稿态 · 可自由修改或暂存
                  </span>
                )}
                {editCanonicalState === 'rejected' && (
                  <span className="text-[10px] px-2 py-0.5 rounded bg-red-500/20 text-red-200 border border-red-400/40 font-semibold">
                    已驳回修改重提 · 保留历史驳回记录
                  </span>
                )}
                {editCanonicalState === 'withdrawn' && (
                  <span className="text-[10px] px-2 py-0.5 rounded bg-sky-500/25 text-sky-200 border border-sky-400/40 font-semibold">
                    已撤回修改重提
                  </span>
                )}
                {isCopyMode && (
                  <span className="text-[10px] px-2 py-0.5 rounded bg-cyan-500/25 text-cyan-200 border border-cyan-400/40 font-semibold">
                    复制新建 · 将生成全新单号与审批流
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-300 mt-0.5">
                {isEditMode && (editCanonicalState === 'rejected' || editCanonicalState === 'withdrawn')
                  ? '修改整改完成后将重新进入「审批中」队列，并完整保留历史驳回/撤回留痕'
                  : '先通风、再检测、后作业 · 进舱挂牌、出舱取牌 · 一舱一人专职监护 · 有效期24小时'}
              </p>
            </div>
          </div>
          <button 
            type="button" 
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 rounded-md hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {isEditLocked && editingPermit && (
          <div className="px-6 py-3 bg-red-50 border-b border-red-200 text-xs text-red-800 flex items-center gap-2 shrink-0 font-semibold">
            <Lock className="w-4 h-4 text-red-600 shrink-0" />
            <span>
              当前单据处于「{PERMIT_STATE_META[normalizePermitState(editingPermit.status)].label}」状态，依据状态机权限限制矩阵，表单内容已锁定不可编辑。
            </span>
          </div>
        )}

        {/* 编辑模式双标签导航栏：作业票信息 / 审批节点信息 */}
        {editingPermit && (
          <div className="px-6 bg-slate-50 border-b border-slate-200 flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setEditTab('form')}
              className={`px-4 py-2.5 text-xs font-bold flex items-center gap-1.5 border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                editTab === 'form'
                  ? 'border-blue-600 text-blue-700 bg-white'
                  : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
              }`}
            >
              <FileCheck2 className={`w-3.5 h-3.5 ${editTab === 'form' ? 'text-blue-600' : 'text-slate-400'}`} />
              <span>作业票信息</span>
            </button>

            <button
              type="button"
              onClick={() => setEditTab('approval')}
              className={`px-4 py-2.5 text-xs font-bold flex items-center gap-1.5 border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                editTab === 'approval'
                  ? 'border-blue-600 text-blue-700 bg-white'
                  : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
              }`}
            >
              <FileSignature className={`w-3.5 h-3.5 ${editTab === 'approval' ? 'text-blue-600' : 'text-slate-400'}`} />
              <span>审批节点信息</span>
              {approvalStepsSummary.rejectedCount > 0 ? (
                <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-red-100 text-red-700 border border-red-200">
                  {approvalStepsSummary.rejectedCount} 处驳回
                </span>
              ) : (
                <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono bg-slate-200/80 text-slate-600">
                  {approvalStepsSummary.total} 级
                </span>
              )}
            </button>
          </div>
        )}

        {/* 核心表单区域 / 审批节点信息标签页 */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-5">
          {editingPermit && editTab === 'approval' ? (
            <div className="space-y-4 text-xs">
              {/* 顶部审批汇总栏 */}
              <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="font-bold text-slate-900">审批流转节点记录</span>
                  <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-600">
                    共 {approvalStepsSummary.total} 级审批{approvalStepsSummary.ccCount > 0 ? ` + ${approvalStepsSummary.ccCount} 抄送` : ''}
                  </span>
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-700">
                    已通过 {approvalStepsSummary.approvedCount}
                  </span>
                  {approvalStepsSummary.rejectedCount > 0 && (
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-red-50 border border-red-200 text-red-700">
                      已驳回 {approvalStepsSummary.rejectedCount}
                    </span>
                  )}
                  <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-600">
                    未审批 {approvalStepsSummary.pendingCount}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => setEditTab('form')}
                  className="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-lg text-xs font-bold inline-flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>前往修改作业票信息</span>
                </button>
              </div>

              {/* 各审批节点详情列表 */}
              <div className="space-y-3">
                {approvalStepsSummary.steps.map((step, idx) => {
                  const isCc = step.stepType === 'cc';
                  const isApproved = step.status === 'approved';
                  const isRejected = step.status === 'rejected';

                  return (
                    <div
                      key={`${step.roleName}-${idx}`}
                      className={`p-4 rounded-xl border space-y-2.5 transition-colors ${
                        isCc
                          ? isApproved
                            ? 'bg-cyan-50/50 border-cyan-200'
                            : 'bg-slate-50/70 border-dashed border-cyan-200'
                          : isRejected
                            ? 'bg-red-50/70 border-red-300 shadow-2xs'
                            : isApproved
                              ? 'bg-white border-emerald-200'
                              : 'bg-slate-50/70 border-slate-200'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200/70">
                        <div className="flex items-center gap-2">
                          <span
                            className={`h-5 rounded-full text-[11px] font-bold font-mono flex items-center justify-center shrink-0 ${
                              isCc
                                ? 'px-1.5 bg-cyan-600 text-white text-[10px]'
                                : isRejected
                                  ? 'w-5 bg-red-600 text-white'
                                  : isApproved
                                    ? 'w-5 bg-emerald-600 text-white'
                                    : 'w-5 bg-slate-300 text-slate-700'
                            }`}
                          >
                            {isCc ? '抄送' : idx + 1}
                          </span>
                          <span className="font-bold text-slate-900 text-xs">{step.roleName}</span>
                        </div>

                        {isCc ? (
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold border ${
                            isApproved
                              ? 'bg-cyan-100 text-cyan-800 border-cyan-300'
                              : 'bg-slate-100 text-slate-600 border-slate-300'
                          }`}>
                            {isApproved ? <Check className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                            <span>{isApproved ? '已抄送' : '待抄送'}</span>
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
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-slate-100 text-slate-600 border border-slate-300">
                            <Clock className="w-3 h-3" />
                            <span>未审批</span>
                          </span>
                        )}
                      </div>

                      {isCc ? (
                        <div className="space-y-1 text-[11px] text-slate-600">
                          <div>抄送说明：{isApproved ? (step.comment || '审批已通过，系统已自动抄送知会。') : '审批通过后系统将自动抄送该审批人知会，无需签批'}</div>
                          {step.time && (
                            <div className="font-mono text-slate-500 flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              抄送时间：{step.time}
                            </div>
                          )}
                        </div>
                      ) : isRejected ? (
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                            <span>
                              驳回人：<strong className="text-slate-900">{step.approverName || '岗位授权人'}</strong>
                            </span>
                            <span className="font-mono text-slate-500 flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              审批时间：{step.time || '-'}
                            </span>
                          </div>
                          <div className="p-3 bg-white rounded-lg border border-red-200 space-y-1">
                            <div className="text-[11px] font-bold text-red-700 flex items-center gap-1">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                              <span>驳回理由与整改要求</span>
                            </div>
                            <p className="text-xs text-red-900 font-medium leading-relaxed whitespace-pre-wrap break-words">
                              {step.rejectReason || step.comment || '审批未通过，请核查作业区域、安全措施及作业内容后重新提交。'}
                            </p>
                            {step.rejectReason && step.comment && step.comment !== step.rejectReason && (
                              <p className="text-[11px] text-red-700 pt-1 border-t border-red-100 whitespace-pre-wrap break-words">
                                审批备注：{step.comment}
                              </p>
                            )}
                          </div>
                        </div>
                      ) : isApproved ? (
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                            <span>
                              审批人：<strong className="text-slate-900">{step.approverName || '岗位授权人'}</strong>
                            </span>
                            <span className="font-mono text-slate-500 flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              审批时间：{step.time || '-'}
                            </span>
                          </div>
                          <div className="text-xs text-slate-700 leading-relaxed whitespace-pre-wrap break-words">
                            审批意见：{step.comment || '同意'}
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-1 text-[11px] text-slate-500">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span>审批人：暂未签批</span>
                            <span className="font-mono">审批时间：未审批</span>
                          </div>
                          <div>审批意见：暂未审批，无审批意见</div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <>
          {/* 1. 关联项目与有限空间（双列级联单选 + 空间档案摘要条；仅展示非竣工项目与非封舱空间） */}
          <div className="p-4 bg-gradient-to-br from-blue-50/85 via-slate-50 to-indigo-50/60 rounded-xl border border-blue-200/90 shadow-2xs space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {/* 左侧：选择项目（仅非竣工项目） */}
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5">
                  <span className="w-4.5 h-4.5 rounded bg-blue-600 text-white text-[10px] font-bold flex items-center justify-center shrink-0">1</span>
                  <Ship className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                  <label className="text-xs font-bold text-slate-800">
                    选择项目 <span className="text-red-500">*</span>
                  </label>
                  <span className="text-[10px] text-slate-500 ml-auto">仅显示非竣工项目</span>
                </div>

                <select
                  value={currentProject && currentProject.status !== 'completed' ? selectedProjectId : ''}
                  onChange={e => handleProjectChange(e.target.value)}
                  className="w-full h-9 text-xs font-bold px-3 bg-white hover:border-blue-400 border border-slate-300 rounded-lg focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none transition-colors text-slate-900 cursor-pointer"
                >
                  <option value="">请先选择项目...</option>
                  {selectableProjects.map(({ project, openSpaceCount }) => (
                    <option key={project.id} value={project.id}>
                      {project.name} · {project.shipType || '船舶工程'} ({openSpaceCount} 处可选有限空间)
                    </option>
                  ))}
                </select>
              </div>

              {/* 右侧：可搜索单选有限空间下拉框（仅非封舱空间） */}
              <div className="space-y-1.5" ref={spaceDropdownRef}>
                <div className="flex items-center gap-1.5">
                  <span className={`w-4.5 h-4.5 rounded text-white text-[10px] font-bold flex items-center justify-center shrink-0 ${
                    selectedProjectId ? 'bg-indigo-600' : 'bg-slate-400'
                  }`}>2</span>
                  <Anchor className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                  <label className="text-xs font-bold text-slate-800">
                    选择有限空间 <span className="text-red-500">*</span>
                  </label>
                  <span className="text-[10px] text-slate-500 ml-auto">仅显示非封舱有限空间</span>
                </div>

                <div className="relative">
                  <button
                    type="button"
                    disabled={!selectedProjectId || spacesForSelectedProject.length === 0}
                    onClick={() => setIsSpaceDropdownOpen(prev => !prev)}
                    className={`w-full h-9 px-3 rounded-lg border text-xs flex items-center justify-between gap-2 transition-all text-left ${
                      !selectedProjectId || spacesForSelectedProject.length === 0
                        ? 'bg-slate-100/90 border-slate-200 text-slate-400 cursor-not-allowed'
                        : isSpaceDropdownOpen
                          ? 'bg-white border-indigo-500 ring-2 ring-indigo-500/20 cursor-pointer'
                          : 'bg-white border-slate-300 hover:border-indigo-400 cursor-pointer'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      {currentWorkface ? (
                        <>
                          <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200/80 font-semibold shrink-0">
                            {currentWorkface.code}
                          </span>
                          <span className="font-bold text-slate-900 truncate">{currentWorkface.name}</span>
                        </>
                      ) : !selectedProjectId ? (
                        <span className="text-slate-400 truncate">请先选择左侧项目...</span>
                      ) : spacesForSelectedProject.length === 0 ? (
                        <span className="text-amber-700 font-medium truncate">当前项目暂无非封舱可用有限空间</span>
                      ) : (
                        <span className="text-slate-400 truncate">
                          请选择有限空间（共 {spacesForSelectedProject.length} 处可选）...
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {currentWorkface && (
                        <span
                          role="button"
                          tabIndex={-1}
                          onClick={e => {
                            e.stopPropagation();
                            setSelectedWfId('');
                          }}
                          className="p-0.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors cursor-pointer"
                          title="清空已选有限空间"
                        >
                          <X className="w-3.5 h-3.5" />
                        </span>
                      )}
                      <ChevronDown
                        className={`w-4 h-4 text-slate-400 transition-transform ${
                          isSpaceDropdownOpen ? 'rotate-180 text-indigo-600' : ''
                        }`}
                      />
                    </div>
                  </button>

                  {/* 下拉检索菜单 */}
                  {isSpaceDropdownOpen && selectedProjectId && spacesForSelectedProject.length > 0 && (
                    <div className="absolute left-0 right-0 top-full mt-1.5 z-30 bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden">
                      <div className="p-2 bg-slate-50/90 border-b border-slate-100">
                        <div className="relative">
                          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            type="text"
                            autoFocus
                            value={workfaceSearch}
                            onChange={e => setWorkfaceSearch(e.target.value)}
                            placeholder="搜索舱室名称、编码、层位或安全员..."
                            className="w-full pl-7 pr-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 text-slate-900"
                          />
                        </div>
                      </div>

                      <div className="max-h-60 overflow-y-auto divide-y divide-slate-100">
                        {filteredSpacesForProject.length === 0 ? (
                          <div className="py-5 px-3 text-center text-xs text-slate-400">
                            未找到匹配「{workfaceSearch}」的有限空间
                          </div>
                        ) : (
                          filteredSpacesForProject.map(wf => {
                            const isSelected = selectedWfId === wf.id;
                            return (
                              <button
                                key={wf.id}
                                type="button"
                                onClick={() => handleSelectWorkface(wf.id)}
                                className={`w-full px-3 py-2.5 text-left flex items-center justify-between gap-2.5 transition-colors cursor-pointer ${
                                  isSelected ? 'bg-indigo-50/85' : 'hover:bg-slate-50'
                                }`}
                              >
                                <div className="min-w-0 flex-1 space-y-0.5">
                                  <div className="flex items-center gap-1.5">
                                    <span className="font-mono text-[10px] px-1.5 py-0.2 rounded bg-slate-100 text-indigo-700 font-semibold shrink-0">
                                      {wf.code}
                                    </span>
                                    <span className={`text-xs font-bold truncate ${isSelected ? 'text-indigo-950' : 'text-slate-900'}`}>
                                      {wf.name}
                                    </span>
                                  </div>
                                  <div className="flex flex-wrap items-center gap-x-2 text-[10px] text-slate-500">
                                    <span>{wf.shipModelLayerName || wf.modelLevelName || '密闭舱室'}</span>
                                    <span className="text-slate-300">·</span>
                                    <span>定员上限 {wf.capacityLimit || 9} 人</span>
                                    <span className="text-slate-300">·</span>
                                    <span>安全员: {wf.safetyOfficer || '周卫国'}</span>
                                  </div>
                                </div>

                                {isSelected && (
                                  <span className="w-4.5 h-4.5 rounded-full bg-indigo-600 text-white flex items-center justify-center shrink-0">
                                    <Check className="w-3 h-3 stroke-[3]" />
                                  </span>
                                )}
                              </button>
                            );
                          })
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {templateRestrictionNotice && (
              <div className="w-full text-xs py-2 px-3 bg-red-50 border border-red-200 rounded-lg text-red-700 flex items-center gap-2 font-medium">
                <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                <span>{templateRestrictionNotice}</span>
              </div>
            )}

            {/* 关联项目 / 已选有限空间紧凑档案摘要条 */}
            {currentProject?.status === 'completed' ? (
              <div className="w-full text-xs py-2.5 px-3 bg-red-50 border border-red-200 rounded-lg text-red-800 flex items-center gap-2 font-semibold">
                <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                <span>所选项目「{currentProject.name}」已竣工，不可发起新的有限空间作业审核，请更换其他项目</span>
              </div>
            ) : currentWorkface && isConfinedSpaceSealed(currentWorkface) ? (
              <div className="w-full text-xs py-2.5 px-3 bg-red-50 border border-red-200 rounded-lg text-red-800 flex items-center gap-2 font-semibold">
                <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                <span>所选有限空间「{currentWorkface.name}」已被封舱/禁止进入，请重新选择可用的有限空间</span>
              </div>
            ) : selectedProjectId && spacesForSelectedProject.length === 0 ? (
              <div className="w-full text-xs py-2.5 px-3 bg-amber-50 border border-amber-200 rounded-lg text-amber-800 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>「{currentProject?.name}」下暂无非封舱可选有限空间，请切换其他项目或前往【作业面管理】检查舱室状态</span>
              </div>
            ) : currentWorkface ? (
              <div className="bg-white rounded-lg border border-indigo-200/80 px-3.5 py-2.5 grid grid-cols-2 sm:grid-cols-4 gap-3 text-[11px]">
                <div className="min-w-0">
                  <div className="text-[10px] text-slate-400">项目编号</div>
                  <div className="font-mono font-semibold text-slate-800 truncate mt-0.5">
                    {currentProject?.id || currentWorkface.projectId || editingPermit?.projectId || '-'}
                  </div>
                </div>
                <div className="min-w-0">
                  <div className="text-[10px] text-slate-400">船厂区域</div>
                  <div className="font-semibold text-slate-800 truncate mt-0.5">
                    {currentWorkface.dockingArea || currentProject?.dockingArea || editingPermit?.dockingArea || '-'}
                  </div>
                </div>
                <div className="min-w-0">
                  <div className="text-[10px] text-slate-400">所属层位</div>
                  <div className="font-semibold text-indigo-700 truncate mt-0.5">
                    {currentWorkface.shipModelLayerName || currentWorkface.modelLevelName || '密闭舱室'}
                  </div>
                </div>
                <div className="min-w-0">
                  <div className="text-[10px] text-slate-400">定员上限 / 责任安全员</div>
                  <div className="font-semibold text-slate-800 truncate mt-0.5">
                    <span className="font-mono font-bold text-slate-900">{currentWorkface.capacityLimit || 9} 人</span>
                    <span className="mx-1.5 text-slate-300">|</span>
                    <span>{currentWorkface.safetyOfficer || '周卫国'}</span>
                  </div>
                </div>
              </div>
            ) : selectedProjectId ? (
              <div className="bg-white/90 rounded-lg border border-blue-200/70 px-3.5 py-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[11px] text-slate-500">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <span>
                    项目编号: <strong className="font-mono font-semibold text-slate-800">{currentProject?.id || editingPermit?.projectId || '-'}</strong>
                  </span>
                  <span>
                    船厂区域: <strong className="font-semibold text-slate-800">{currentProject?.dockingArea || editingPermit?.dockingArea || '-'}</strong>
                  </span>
                </div>
                <span className="text-indigo-600 font-medium">请在右侧下拉选择 1 处非封舱有限空间</span>
              </div>
            ) : null}
          </div>

          {/* 2. 审批表基础栏 (申请人、部门、监护人) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
            <div>
              <label className="flex items-center justify-between text-[11px] font-semibold text-slate-600 mb-1">
                <span>申请人 (人员库检索) <span className="text-red-500">*</span></span>
                {applicantEmpCode && (
                  <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                    {applicantEmpCode}
                  </span>
                )}
              </label>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setSinglePickerSearch('');
                    setSinglePickerDeptId('ALL');
                    setSinglePickerTarget('applicant');
                  }}
                  className="w-1/2 text-xs font-bold px-2.5 py-1.5 bg-white hover:bg-blue-50/60 border border-slate-300 hover:border-blue-400 rounded-md focus:outline-none focus:ring-1 focus:ring-blue-500 text-slate-900 cursor-pointer flex items-center justify-between gap-1 transition-colors"
                  title="点击从全厂人员库搜索选择申请人"
                >
                  <span className="truncate">{applicant || '请选择'}</span>
                  <Search className="w-3 h-3 text-blue-600 shrink-0" />
                </button>
                <input
                  type="text"
                  required
                  value={applicantPhone}
                  onChange={e => setApplicantPhone(e.target.value)}
                  placeholder="电话"
                  className="w-1/2 text-xs px-2.5 py-1.5 bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-1 focus:ring-blue-500 font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                申请部门 / 施工班组 <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                value={department}
                onChange={e => setDepartment(e.target.value)}
                placeholder="部门/班组"
                className="w-full text-xs px-2.5 py-1.5 bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-1 focus:ring-blue-500 font-medium"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                监护人/安全员 <span className="text-red-500">*</span>
              </label>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setSinglePickerSearch('');
                    setSinglePickerDeptId('ALL');
                    setSinglePickerTarget('guardian');
                  }}
                  className="w-1/2 text-xs font-bold px-2.5 py-1.5 bg-white hover:bg-blue-50/60 border border-slate-300 hover:border-blue-400 rounded-md focus:outline-none focus:ring-1 focus:ring-blue-500 text-slate-900 cursor-pointer flex items-center justify-between gap-1 transition-colors"
                  title="点击从全厂人员库搜索选择专职监护人"
                >
                  <span className={`truncate ${guardian ? 'text-slate-900' : 'text-slate-400 font-normal'}`}>
                    {guardian || '请选择'}
                  </span>
                  <Search className="w-3 h-3 text-blue-600 shrink-0" />
                </button>
                <input
                  type="text"
                  required
                  value={guardianPhone}
                  onChange={e => setGuardianPhone(e.target.value)}
                  placeholder="电话"
                  className="w-1/2 text-xs px-2.5 py-1.5 bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-1 focus:ring-blue-500 font-mono"
                />
              </div>
            </div>
          </div>

          {/* 2.0 作业等级选择 (独立模块) */}
          <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-2.5">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-indigo-600 shrink-0" />
              <label className="text-xs font-bold text-slate-800">
                作业等级 (依据文件分级) <span className="text-red-500">*</span>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label
                className={`flex items-center gap-2.5 p-3 rounded-lg border cursor-pointer transition-all ${
                  level === 'level_1'
                    ? 'bg-red-50/80 border-red-400 ring-1 ring-red-400/25 shadow-2xs'
                    : 'bg-white border-slate-200 hover:border-red-300 hover:bg-red-50/20'
                }`}
              >
                <input
                  type="radio"
                  name="level"
                  value="level_1"
                  checked={level === 'level_1'}
                  onChange={() => setLevel('level_1')}
                  className="text-red-600 focus:ring-red-500 cursor-pointer"
                />
                <div className="min-w-0 flex-1 flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-red-700">一级有限空间</span>
                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-red-100 text-red-700 border border-red-200 shrink-0">
                    4级审批
                  </span>
                </div>
              </label>

              <label
                className={`flex items-center gap-2.5 p-3 rounded-lg border cursor-pointer transition-all ${
                  level === 'level_2'
                    ? 'bg-blue-50/80 border-blue-400 ring-1 ring-blue-400/25 shadow-2xs'
                    : 'bg-white border-slate-200 hover:border-blue-300 hover:bg-blue-50/20'
                }`}
              >
                <input
                  type="radio"
                  name="level"
                  value="level_2"
                  checked={level === 'level_2'}
                  onChange={() => setLevel('level_2')}
                  className="text-blue-600 focus:ring-blue-500 cursor-pointer"
                />
                <div className="min-w-0 flex-1 flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-blue-700">二级有限空间</span>
                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-blue-100 text-blue-700 border border-blue-200 shrink-0">
                    1级审批 + 抄送
                  </span>
                </div>
              </label>
            </div>
          </div>

          {/* 2.1 计划作业有效时间 */}
          <div className="p-3.5 bg-blue-50/70 rounded-xl border border-blue-200/90 space-y-2.5 shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-blue-200/60 pb-2">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-blue-600 shrink-0" />
                <label className="text-xs font-bold text-blue-950">
                  计划作业有效时间（作业许可时效） <span className="text-red-500">*</span>
                </label>
                <span className="text-[10px] bg-blue-100 text-blue-700 border border-blue-200 px-2 py-0.5 rounded font-mono font-medium">
                  管理规定：单张审批表有效期最长不超过24小时
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  计划作业开始时间 (点击选择日期与时间) <span className="text-red-500">*</span>
                </label>
                <input
                  type="datetime-local"
                  required
                  value={workStartTime}
                  onChange={e => {
                    const nextStart = e.target.value;
                    setWorkStartTime(nextStart);
                    if (nextStart && workEndTime && new Date(workEndTime) <= new Date(nextStart)) {
                      const nextEnd = new Date(new Date(nextStart).getTime() + 8 * 3600 * 1000);
                      setWorkEndTime(formatLocalDatetimeValue(nextEnd));
                    }
                  }}
                  className="w-full text-xs font-mono font-bold px-3 py-1.5 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-slate-900 cursor-pointer"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  计划作业结束时间 (点击选择日期与时间) <span className="text-red-500">*</span>
                </label>
                <input
                  type="datetime-local"
                  required
                  min={workStartTime}
                  value={workEndTime}
                  onChange={e => setWorkEndTime(e.target.value)}
                  className="w-full text-xs font-mono font-bold px-3 py-1.5 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-slate-900 cursor-pointer"
                />
              </div>
            </div>
          </div>

          {/* 3. 存在以下作业 (多选勾选，完全还原审批表原件) */}
          <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200">
            <label className="block text-xs font-bold text-slate-800 mb-2">
              存在以下作业：(根据文件要求，多部门协同或伴随明火涂装时必须重点监护)
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              {[
                { key: 'gasCutting' as const, label: '气割明火作业', icon: Flame },
                { key: 'manualArcWelding' as const, label: '手工电弧焊', icon: Radio },
                { key: 'co2Welding' as const, label: 'CO₂气体保护焊', icon: AlertTriangle },
                { key: 'argonArcWelding' as const, label: '氩弧焊作业', icon: Activity },
                { key: 'coating' as const, label: '涂装作业 (高危)', icon: ShieldAlert }
              ].map(op => (
                <label 
                  key={op.key}
                  className={`flex items-center gap-2 p-2 rounded-lg border cursor-pointer transition-all ${
                    specialOps[op.key]
                      ? 'bg-blue-50 border-blue-400 text-blue-900 font-bold shadow-2xs'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100/60'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={specialOps[op.key]}
                    onChange={() => setSpecialOps(prev => ({ ...prev, [op.key]: !prev[op.key] }))}
                    className="rounded text-blue-600 focus:ring-blue-500 cursor-pointer"
                  />
                  <span className="text-xs">{op.label}</span>
                </label>
              ))}
            </div>
          </div>

          {/* 4. 作业具体内容与入舱作业人员名册 */}
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                作业具体内容 <span className="text-red-500">*</span>
              </label>
              <textarea
                rows={2}
                required
                value={workContent}
                onChange={e => setWorkContent(e.target.value)}
                placeholder="详细说明施工工序、动火工艺、工件规格及防坠防触电措施..."
                className="w-full text-xs p-2.5 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>

            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
              {/* 名册标题与操作栏 */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 pb-2.5">
                <div className="flex items-center gap-2">
                  <div className="w-6 h-6 rounded-md bg-blue-100 text-blue-700 flex items-center justify-center">
                    <Users className="w-3.5 h-3.5" />
                  </div>
                  <label className="text-xs font-bold text-slate-800">
                    作业人数与入舱作业人员名册 <span className="text-red-500">*</span>
                  </label>
                </div>

                <div className="flex items-center gap-2">
                  {selectedWorkerNames.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedWorkerNames([])}
                      className="px-2.5 py-1 text-xs font-medium text-slate-600 hover:text-red-600 bg-white border border-slate-200 hover:border-red-200 rounded-lg transition-colors cursor-pointer"
                    >
                      清空名册
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setPersonnelSearch('');
                      setPersonnelPickerDeptId('ALL');
                      setIsPersonnelPickerOpen(true);
                    }}
                    className="px-3 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5 shadow-2xs"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>选择人员</span>
                  </button>
                </div>
              </div>

              {/* 作业人数输入行（与名册人数联动） */}
              <div className="flex flex-wrap items-center justify-between gap-3 p-2.5 bg-white border border-slate-200 rounded-lg">
                <div className="flex items-center gap-2.5">
                  <label className="text-xs font-bold text-slate-700 shrink-0">
                    作业人数 <span className="text-red-500">*</span>
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={0}
                      max={99}
                      required
                      value={workerCount}
                      onChange={e => {
                        const val = parseInt(e.target.value, 10);
                        setWorkerCount(Number.isNaN(val) ? 0 : Math.max(0, val));
                      }}
                      className="w-20 text-xs font-mono font-bold text-center px-2.5 py-1.5 bg-slate-50 focus:bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-slate-900"
                    />
                    <span className="text-xs font-semibold text-slate-600">人</span>
                  </div>
                  {workerCount > 9 && (
                    <span className="text-[11px] text-red-600 font-bold flex items-center gap-1">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      超出9人安全限制
                    </span>
                  )}
                </div>
                <span className="text-[11px] text-slate-500">
                  名册已选 <strong className="font-bold text-blue-700">{selectedWorkerNames.length}</strong> 人（选派人员后自动同步，支持手动调整）
                </span>
              </div>

              {/* 人员名片网格展示 */}
              {selectedWorkerNames.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                  {selectedWorkerNames.map((name, idx) => {
                    const person = unifiedPersonnelPool.find(p => p.name === name);
                    return (
                      <div
                        key={name}
                        className="group relative p-2 bg-white border border-slate-200 hover:border-blue-300 rounded-lg flex items-center justify-between gap-2 shadow-2xs transition-all"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <div className={`w-7 h-7 rounded-full ${person?.avatarBg || 'bg-blue-600'} text-white flex items-center justify-center text-xs font-bold shrink-0`}>
                            {person?.avatarText || name[0]}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1">
                              <span className="text-[10px] font-mono text-slate-400">{idx + 1}.</span>
                              <span className="text-xs font-bold text-slate-900 truncate">{name}</span>
                              {person?.role && (
                                <span className="text-[10px] px-1 py-0.2 bg-slate-100 text-slate-600 border border-slate-200 rounded font-medium shrink-0">
                                  {person.role}
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-slate-500 truncate mt-0.5">
                              {person?.department || '施工班组'}
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => setSelectedWorkerNames(prev => prev.filter(n => n !== name))}
                          className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors cursor-pointer shrink-0"
                          title={`移除 ${name}`}
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div
                  onClick={() => {
                    setPersonnelSearch('');
                    setPersonnelPickerDeptId('ALL');
                    setIsPersonnelPickerOpen(true);
                  }}
                  className="py-5 border border-dashed border-slate-300 rounded-lg bg-white/80 text-center text-xs text-slate-400 hover:border-blue-400 hover:text-blue-600 cursor-pointer transition-colors"
                >
                  暂未选派入舱作业人员，点击此处或右上角“选择人员”从全厂人员库选取
                </div>
              )}

              {/* 全厂人员库树形选派穿梭框 modal 弹窗 */}
              {isPersonnelPickerOpen && (
                <div className="fixed inset-0 z-[70] bg-black/60 flex items-center justify-center p-4 backdrop-blur-xs">
                  <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-5xl overflow-hidden animate-card-entrance my-auto max-h-[90vh] flex flex-col">
                    {/* 弹窗头部 */}
                    <div className="px-5 py-3.5 bg-gradient-to-r from-slate-900 to-blue-950 text-white flex items-center justify-between shrink-0">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center shadow-xs">
                          <Users className="w-4 h-4 text-white" />
                        </div>
                        <div>
                          <h3 className="text-sm font-bold flex items-center gap-2">
                            <span>全厂作业人员选派名册库</span>
                            <span className="text-[10px] bg-blue-500/20 text-blue-200 border border-blue-400/40 px-2 py-0.5 rounded font-mono">
                              共 {unifiedPersonnelPool.length} 名持证人员
                            </span>
                          </h3>
                          <p className="text-[11px] text-slate-300">
                            左侧选择组织部门或班组，中间勾选对应施工人员，支持按姓名、工种或部门搜索
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setIsPersonnelPickerOpen(false)}
                        className="text-slate-400 hover:text-white p-1 rounded-md hover:bg-white/10 cursor-pointer"
                      >
                        <X className="w-5 h-5" />
                      </button>
                    </div>

                    {/* 搜索过滤条 */}
                    <div className="p-3 bg-slate-50 border-b border-slate-200 shrink-0">
                      <div className="relative flex-1">
                        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input
                          type="text"
                          placeholder="输入姓名、工种、部门或班组快速搜索..."
                          value={personnelSearch}
                          onChange={e => setPersonnelSearch(e.target.value)}
                          className="w-full pl-9 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium text-slate-900"
                        />
                      </div>
                    </div>

                    {/* 三栏树形穿梭框主体：左部门树 + 中部门人员 + 右已选名册 */}
                    <div className="flex-1 overflow-hidden p-4 grid grid-cols-1 md:grid-cols-12 gap-3.5">
                      {/* 左栏：组织架构部门树 (4列) */}
                      <div className="md:col-span-4 border border-slate-200 rounded-xl overflow-hidden flex flex-col bg-slate-50/70">
                        <div className="px-3 py-2 bg-slate-100 border-b border-slate-200 flex items-center justify-between text-xs font-bold text-slate-700 shrink-0">
                          <span className="flex items-center gap-1.5">
                            <FolderTree className="w-3.5 h-3.5 text-blue-600" />
                            <span>组织部门树</span>
                          </span>
                          <span className="text-[10px] text-slate-500 font-normal">点击筛选</span>
                        </div>
                        <div className="flex-1 overflow-y-auto p-2 space-y-0.5 max-h-[340px]">
                          <div
                            onClick={() => setPersonnelPickerDeptId('ALL')}
                            className={`flex items-center justify-between py-1.5 px-2.5 rounded-lg cursor-pointer text-xs transition-colors ${
                              personnelPickerDeptId === 'ALL'
                                ? 'bg-blue-50 text-blue-700 font-bold border border-blue-200'
                                : 'text-slate-700 hover:bg-slate-100 border border-transparent'
                            }`}
                          >
                            <span className="flex items-center gap-1.5">
                              <Building2 className="w-3.5 h-3.5 text-blue-600" />
                              <span>全部部门</span>
                            </span>
                            <span className={`text-[10px] px-1.5 py-0.2 rounded font-mono ${
                              personnelPickerDeptId === 'ALL' ? 'bg-blue-200/70 text-blue-800 font-semibold' : 'bg-slate-200/60 text-slate-500'
                            }`}>
                              {unifiedPersonnelPool.length}
                            </span>
                          </div>
                          {renderDeptTree(departments, personnelPickerDeptId, setPersonnelPickerDeptId)}
                        </div>
                      </div>

                      {/* 中栏：对应部门待选人员列表 (4列) */}
                      <div className="md:col-span-4 border border-slate-200 rounded-xl overflow-hidden flex flex-col bg-slate-50">
                        <div className="px-3 py-2 bg-slate-100 border-b border-slate-200 flex items-center justify-between text-xs font-bold text-slate-700 shrink-0">
                          <span className="truncate">
                            {getDeptLabel(personnelPickerDeptId)} ({filteredPersonnel.length} 人)
                          </span>
                          {filteredPersonnel.length > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                const visibleNames = filteredPersonnel.map(p => p.name);
                                const allVisibleSelected = visibleNames.every(n => selectedWorkerNames.includes(n));
                                if (allVisibleSelected) {
                                  setSelectedWorkerNames(prev => prev.filter(n => !visibleNames.includes(n)));
                                } else {
                                  setSelectedWorkerNames(prev => Array.from(new Set([...prev, ...visibleNames])));
                                }
                              }}
                              className="text-[11px] text-blue-600 hover:text-blue-800 font-semibold cursor-pointer shrink-0 ml-2"
                            >
                              {filteredPersonnel.every(p => selectedWorkerNames.includes(p.name)) ? '取消本组' : '全选本组'}
                            </button>
                          )}
                        </div>

                        <div className="flex-1 overflow-y-auto p-2 space-y-1.5 max-h-[340px]">
                          {filteredPersonnel.map(p => {
                            const isSelected = selectedWorkerNames.includes(p.name);
                            return (
                              <div
                                key={p.id}
                                onClick={() => {
                                  if (isSelected) {
                                    setSelectedWorkerNames(prev => prev.filter(n => n !== p.name));
                                  } else {
                                    setSelectedWorkerNames(prev => [...prev, p.name]);
                                  }
                                }}
                                className={`p-2 rounded-lg border text-xs cursor-pointer flex items-center justify-between transition-all ${
                                  isSelected 
                                    ? 'bg-blue-50/90 border-blue-400 text-blue-950 font-bold shadow-2xs' 
                                    : 'bg-white border-slate-200 text-slate-700 hover:border-blue-300 hover:bg-blue-50/30'
                                }`}
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <div className={`w-7 h-7 rounded-full ${p.avatarBg || 'bg-blue-600'} text-white flex items-center justify-center text-xs font-bold shrink-0 shadow-2xs`}>
                                    {p.avatarText || p.name[0]}
                                  </div>
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5">
                                      <span className="font-bold text-slate-900 text-xs truncate">{p.name}</span>
                                      <span className="text-[10px] px-1.5 py-0.2 bg-slate-100 border border-slate-200 text-slate-700 rounded font-semibold shrink-0">
                                        {p.role}
                                      </span>
                                    </div>
                                    <div className="text-[10px] text-slate-500 mt-0.5 truncate">
                                      {p.department}
                                    </div>
                                  </div>
                                </div>

                                <div className="flex items-center gap-2 shrink-0 ml-1">
                                  <div className={`w-4 h-4 rounded flex items-center justify-center border transition-all ${
                                    isSelected 
                                      ? 'bg-blue-600 border-blue-600 text-white' 
                                      : 'border-slate-300 bg-white'
                                  }`}>
                                    {isSelected && <Check className="w-3 h-3" />}
                                  </div>
                                </div>
                              </div>
                            );
                          })}

                          {filteredPersonnel.length === 0 && (
                            <div className="py-10 text-center text-xs text-slate-400">
                              当前部门下暂无匹配人员
                            </div>
                          )}
                        </div>
                      </div>

                      {/* 右栏：已选派入舱人员清单 (4列) */}
                      <div className="md:col-span-4 border border-blue-200 rounded-xl overflow-hidden flex flex-col bg-blue-50/30">
                        <div className="px-3 py-2 bg-blue-100/70 border-b border-blue-200 flex items-center justify-between text-xs font-bold text-blue-950">
                          <span className="flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5 text-blue-600" />
                            <span>已选派名册 ({selectedWorkerNames.length} 人)</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => setSelectedWorkerNames([])}
                            className="text-[11px] text-blue-600 hover:text-red-600 cursor-pointer font-bold"
                          >
                            清空
                          </button>
                        </div>

                        <div className="flex-1 overflow-y-auto p-2 space-y-1.5 max-h-[320px]">
                          {selectedWorkerNames.map((name, index) => {
                            const personMeta = unifiedPersonnelPool.find(p => p.name === name);
                            return (
                              <div
                                key={name}
                                className="p-2 bg-white border border-blue-200 rounded-lg text-xs flex items-center justify-between shadow-2xs"
                              >
                                <div className="flex items-center gap-2">
                                  <span className="w-4 h-4 rounded-full bg-blue-600 text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                                    {index + 1}
                                  </span>
                                  <div>
                                    <div className="font-bold text-slate-900">{name}</div>
                                    <div className="text-[10px] text-slate-500">
                                      {personMeta ? `${personMeta.role} · ${personMeta.department}` : '作业工名册'}
                                    </div>
                                  </div>
                                </div>

                                <button
                                  type="button"
                                  onClick={() => setSelectedWorkerNames(prev => prev.filter(n => n !== name))}
                                  className="text-slate-400 hover:text-red-600 p-1 rounded hover:bg-slate-100 cursor-pointer"
                                  title="移除人员"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            );
                          })}

                          {selectedWorkerNames.length === 0 && (
                            <div className="py-12 text-center text-xs text-slate-400 italic">
                              暂未勾选人员，请从左侧人员框勾选...
                            </div>
                          )}
                        </div>

                        {/* 底部上限警示 */}
                        <div className="p-2.5 bg-white border-t border-blue-200 text-[11px] text-slate-600 flex items-center justify-between">
                          <span>作业名册上限: <strong className="font-bold text-slate-900">9 人</strong></span>
                          {selectedWorkerNames.length > 9 ? (
                            <span className="text-red-600 font-bold flex items-center gap-1">
                              <AlertTriangle className="w-3.5 h-3.5" />
                              超出9人规则
                            </span>
                          ) : (
                            <span className="text-emerald-600 font-semibold">符合作业安全限制</span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* 弹窗底栏 */}
                    <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between shrink-0">
                      <div className="text-xs text-slate-600 font-semibold">
                        已选择 <strong className="text-blue-700 font-bold">{selectedWorkerNames.length}</strong> 人派工入舱
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setIsPersonnelPickerOpen(false)}
                          className="px-4 py-1.5 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-xs transition-colors cursor-pointer flex items-center gap-1"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>确认完成选派</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* 5. 危险有害因素辨识 (严格按审批表原件结构展示) */}
          <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4 text-amber-600" />
                <span>危险有害因素辨识 (根据现场环境如实勾选)</span>
              </label>
              <span className="text-[11px] text-slate-500">进舱前必须排除或隔离</span>
            </div>

            <div className="p-3 bg-white rounded-lg border border-slate-200 flex flex-wrap items-center gap-x-2.5 gap-y-2 text-xs text-slate-800">
              {/* 缺氧 */}
              <label
                className={`inline-flex items-center gap-1.5 px-2 py-1 rounded border cursor-pointer transition-colors ${
                  hazards.hypoxia
                    ? 'bg-amber-50 border-amber-300 text-amber-900 font-bold'
                    : 'bg-slate-50/70 border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <span>缺氧</span>
                <input
                  type="checkbox"
                  checked={hazards.hypoxia}
                  onChange={() => setHazards(prev => ({ ...prev, hypoxia: !prev.hypoxia }))}
                  className="rounded text-amber-600 focus:ring-amber-500 cursor-pointer"
                />
              </label>

              {/* 气体聚集（天然气□ 涂装废气□ O₂□ H₂S□ CO□ CO₂□ 粉尘□） */}
              <div className="inline-flex flex-wrap items-center gap-1.5 px-2.5 py-1 bg-slate-50/80 border border-slate-200 rounded-lg">
                <span className="font-semibold text-slate-800">气体聚集（</span>
                {[
                  { key: 'naturalGas' as const, label: '天然气' },
                  { key: 'coatingExhaust' as const, label: '涂装废气' },
                  { key: 'o2Abnormal' as const, label: 'O₂' },
                  { key: 'h2s' as const, label: 'H₂S' },
                  { key: 'co' as const, label: 'CO' },
                  { key: 'co2' as const, label: 'CO₂' },
                  { key: 'dust' as const, label: '粉尘' }
                ].map(item => (
                  <label
                    key={item.key}
                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border cursor-pointer transition-colors ${
                      hazards[item.key]
                        ? 'bg-amber-50 border-amber-300 text-amber-900 font-bold'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <span>{item.label}</span>
                    <input
                      type="checkbox"
                      checked={hazards[item.key]}
                      onChange={() =>
                        setHazards(prev => {
                          const next = { ...prev, [item.key]: !prev[item.key] };
                          next.gasAccumulation = Boolean(
                            next.naturalGas ||
                            next.coatingExhaust ||
                            next.o2Abnormal ||
                            next.h2s ||
                            next.co ||
                            next.co2 ||
                            next.dust
                          );
                          return next;
                        })
                      }
                      className="rounded text-amber-600 focus:ring-amber-500 cursor-pointer"
                    />
                  </label>
                ))}
                <span className="font-semibold text-slate-800">）</span>
              </div>

              {/* 其他________ */}
              <div className="inline-flex items-center gap-1.5 flex-1 min-w-[180px]">
                <span className="font-medium text-slate-700 shrink-0">其他</span>
                <input
                  type="text"
                  value={hazards.otherHazards}
                  onChange={e => setHazards(prev => ({ ...prev, otherHazards: e.target.value }))}
                  placeholder="如有其他危险因素请填写"
                  className="flex-1 min-w-[120px] text-xs px-2 py-1 bg-transparent border-b border-slate-400 focus:border-blue-600 focus:outline-none text-slate-900"
                />
              </div>
            </div>
          </div>
          {/* 6. 审批链路紧凑提示条（自动关联人员库实名审批人） */}
          {(() => {
            const previewSteps = buildApprovalStepsForLevel(level);
            const previewPermitStub = {
              applicant,
              applicantEmpId,
              applicantUsername: currentIdentity.username,
              projectId: currentProject?.id || selectedProjectId || undefined
            };
            return (
              <div className="px-3.5 py-2.5 bg-slate-50 rounded-xl border border-slate-200 flex flex-wrap items-center gap-2 text-[11px]">
                <span className="font-bold text-slate-700 flex items-center gap-1 shrink-0">
                  <FileSignature className="w-3.5 h-3.5 text-blue-600" />
                  <span>审批链路：</span>
                </span>
                {previewSteps.map((step, idx) => {
                  const pool = resolveStepApproverPool(previewPermitStub, step);
                  const directList = pool.authorized.filter(c => !c.isAdminFallback);
                  const names = (directList.length > 0 ? directList : pool.authorized)
                    .slice(0, 2)
                    .map(c => c.empName)
                    .join('、');
                  const isCc = step.stepType === 'cc';
                  return (
                    <React.Fragment key={`${step.roleName}-${idx}`}>
                      {idx > 0 && <ChevronRight className="w-3 h-3 text-slate-400 shrink-0" />}
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border ${
                        isCc
                          ? 'bg-cyan-50/60 border-cyan-200 text-cyan-800'
                          : 'bg-white border-slate-200 text-slate-800'
                      }`}>
                        <span className="font-semibold">{isCc ? '抄送 ' : ''}{step.roleName}</span>
                        {names && <span className="text-slate-500">({names})</span>}
                      </span>
                    </React.Fragment>
                  );
                })}
              </div>
            );
          })()}
            </>
          )}
        </form>

        {/* 底部提交栏 */}
        <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex-1 min-w-0">
            {submitError && (
              <div className="text-xs font-bold text-red-600 flex items-center gap-1.5 bg-red-50 border border-red-200 px-3 py-1.5 rounded-lg">
                <AlertTriangle className="w-4 h-4 shrink-0 text-red-600" />
                <span>{submitError}</span>
              </div>
            )}
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              取消
            </button>
            {!isEditLocked && (!editingPermit || editCanonicalState === 'draft') && (
              <button
                type="button"
                onClick={() => submitPermitWithTarget('draft')}
                className="px-4 py-2 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5"
              >
                <Save className="w-3.5 h-3.5 text-slate-600" />
                <span>保存草稿</span>
              </button>
            )}
            {!isEditLocked && (
              <button
                type="button"
                onClick={handleSubmit}
                className="px-5 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-xs transition-colors cursor-pointer flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>
                  {editingPermit && (editCanonicalState === 'rejected' || editCanonicalState === 'withdrawn')
                    ? '保存修改并重提审核'
                    : '提交审核'}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 申请人 / 专职监护人 树形部门选择弹窗 */}
      {singlePickerTarget && (
        <div className="fixed inset-0 z-[75] bg-black/60 flex items-center justify-center p-4 backdrop-blur-xs">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-3xl overflow-hidden animate-card-entrance max-h-[85vh] flex flex-col">
            {/* 头部 */}
            <div className="px-5 py-3.5 bg-gradient-to-r from-slate-900 to-blue-950 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center shadow-xs">
                  <Users className="w-4 h-4 text-white" />
                </div>
                <div>
                  <h3 className="text-sm font-bold flex items-center gap-2">
                    <span>{singlePickerTarget === 'applicant' ? '选择申请人' : '选择专职监护人'}</span>
                    <span className="text-[10px] bg-blue-500/20 text-blue-200 border border-blue-400/40 px-2 py-0.5 rounded font-mono">
                      人员库共 {unifiedPersonnelPool.length} 人
                    </span>
                  </h3>
                  <p className="text-[11px] text-slate-300">
                    {singlePickerTarget === 'applicant'
                      ? '左侧选择组织部门查看对应人员，选中后自动带出联系电话及部门'
                      : '左侧选择组织部门查看对应人员，选中后自动带出联系电话'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSinglePickerTarget(null)}
                className="text-slate-400 hover:text-white p-1 rounded-md hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* 搜索栏 */}
            <div className="p-3 bg-slate-50 border-b border-slate-200 shrink-0">
              <div className="relative">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  autoFocus
                  placeholder="输入姓名、工种、部门/班组或手机号快速检索..."
                  value={singlePickerSearch}
                  onChange={e => setSinglePickerSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium text-slate-900"
                />
              </div>
            </div>

            {/* 双栏树形主体：左侧组织部门树 + 右侧对应人员 */}
            <div className="flex-1 overflow-hidden p-3.5 grid grid-cols-1 md:grid-cols-12 gap-3.5">
              {/* 左侧：组织部门树 (5列) */}
              <div className="md:col-span-5 border border-slate-200 rounded-xl overflow-hidden flex flex-col bg-slate-50/70">
                <div className="px-3 py-2 bg-slate-100 border-b border-slate-200 flex items-center justify-between text-xs font-bold text-slate-700 shrink-0">
                  <span className="flex items-center gap-1.5">
                    <FolderTree className="w-3.5 h-3.5 text-blue-600" />
                    <span>组织部门树</span>
                  </span>
                  <span className="text-[10px] text-slate-500 font-normal">选择部门</span>
                </div>
                <div className="flex-1 overflow-y-auto p-2 space-y-0.5 max-h-[340px]">
                  <div
                    onClick={() => setSinglePickerDeptId('ALL')}
                    className={`flex items-center justify-between py-1.5 px-2.5 rounded-lg cursor-pointer text-xs transition-colors ${
                      singlePickerDeptId === 'ALL'
                        ? 'bg-blue-50 text-blue-700 font-bold border border-blue-200'
                        : 'text-slate-700 hover:bg-slate-100 border border-transparent'
                    }`}
                  >
                    <span className="flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-blue-600" />
                      <span>全部部门</span>
                    </span>
                    <span className={`text-[10px] px-1.5 py-0.2 rounded font-mono ${
                      singlePickerDeptId === 'ALL' ? 'bg-blue-200/70 text-blue-800 font-semibold' : 'bg-slate-200/60 text-slate-500'
                    }`}>
                      {unifiedPersonnelPool.length}
                    </span>
                  </div>
                  {renderDeptTree(departments, singlePickerDeptId, setSinglePickerDeptId)}
                </div>
              </div>

              {/* 右侧：对应部门人员列表 (7列) */}
              <div className="md:col-span-7 border border-slate-200 rounded-xl overflow-hidden flex flex-col bg-white">
                <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs font-bold text-slate-700 shrink-0">
                  <span>{getDeptLabel(singlePickerDeptId)} 人员</span>
                  <span className="text-[11px] text-slate-500 font-normal">共 {filteredSinglePersonnel.length} 人</span>
                </div>
                <div className="flex-1 overflow-y-auto p-2.5 space-y-2 max-h-[340px]">
                  {filteredSinglePersonnel.map(p => {
                    const currentSelectedName = singlePickerTarget === 'applicant' ? applicant : guardian;
                    const isSelected = currentSelectedName === p.name;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          if (singlePickerTarget === 'applicant') {
                            handleApplicantSelect(p.name);
                          } else {
                            handleGuardianSelect(p.name);
                          }
                          setSinglePickerTarget(null);
                        }}
                        className={`w-full p-2.5 rounded-lg border text-left cursor-pointer flex items-center justify-between gap-2 transition-all ${
                          isSelected
                            ? 'bg-blue-50 border-blue-500 ring-1 ring-blue-500 shadow-2xs'
                            : 'bg-white border-slate-200 hover:border-blue-300 hover:bg-blue-50/30'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className={`w-8 h-8 rounded-full ${p.avatarBg || 'bg-blue-600'} text-white flex items-center justify-center text-xs font-bold shrink-0`}>
                            {p.avatarText || p.name[0]}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-bold text-slate-900 text-xs truncate">{p.name}</span>
                              <span className="text-[10px] px-1.5 py-0.5 bg-slate-100 border border-slate-200 text-slate-700 rounded font-semibold shrink-0">
                                {p.role}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500 truncate mt-0.5">
                              {p.department} · {p.phone.replace(/\*/g, '8')}
                            </div>
                          </div>
                        </div>
                        {isSelected && (
                          <div className="w-5 h-5 rounded-full bg-blue-600 text-white flex items-center justify-center shrink-0">
                            <Check className="w-3.5 h-3.5" />
                          </div>
                        )}
                      </button>
                    );
                  })}

                  {filteredSinglePersonnel.length === 0 && (
                    <div className="py-10 text-center text-xs text-slate-400">
                      当前部门下暂无匹配人员，请切换部门或更换关键词
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* 底部栏 */}
            <div className="px-5 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between shrink-0 text-xs text-slate-500">
              <span>当前显示：<strong className="text-slate-800">{filteredSinglePersonnel.length}</strong> 人（点击人员卡片即可选中）</span>
              <button
                type="button"
                onClick={() => setSinglePickerTarget(null)}
                className="px-3 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-100 cursor-pointer"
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
