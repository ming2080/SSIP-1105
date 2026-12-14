/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * 作业票审批权限配置弹窗
 * 1. 仅维护用户的有限空间作业票审批/验收权限（菜单等其他权限由角色管理单独配置）
 * 2. 当勾选「安全环保部区域安全员」时，必须关联分管区域的船舶项目
 */

import React, { useState, useMemo, useEffect } from 'react';
import {
  X,
  FileSignature,
  CheckCircle2,
  AlertTriangle,
  Link2,
  Ship
} from 'lucide-react';
import {
  SystemUser,
  PermitApprovalRole,
  PERMIT_APPROVAL_ROLE_OPTIONS,
  ALL_PERMIT_APPROVAL_ROLES
} from '@/src/data/userManagementData';
import {
  getStoredPersonnelList,
  isPersonnelActive,
  getPersonnelStatusLabel,
  formatPersonnelShortDept
} from '@/src/data/userPersonnelLink';
import { getStoredProjects } from '@/src/data/mockProjects';
import { CreatedProjectData } from './CreateProjectModal';

interface UserPermissionModalProps {
  isOpen: boolean;
  user: SystemUser | null;
  onClose: () => void;
  onSave: (
    userId: number | string,
    payload: {
      permitApprovalRoles: PermitApprovalRole[];
      managedProjectIds: string[];
    }
  ) => void;
}

const REGIONAL_SAFETY_ROLE: PermitApprovalRole = '安全环保部区域安全员';

export function UserPermissionModal({
  isOpen,
  user,
  onClose,
  onSave
}: UserPermissionModalProps) {
  const [permitApprovalRoles, setPermitApprovalRoles] = useState<PermitApprovalRole[]>(
    () => user?.permitApprovalRoles || []
  );
  const [managedProjectIds, setManagedProjectIds] = useState<string[]>(
    () => user?.managedProjectIds || []
  );
  const [projects, setProjects] = useState<CreatedProjectData[]>([]);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !user) return;
    setPermitApprovalRoles(user.permitApprovalRoles || []);
    setManagedProjectIds(user.managedProjectIds || []);
    setProjects(getStoredProjects());
    setFormError(null);
  }, [isOpen, user]);

  const linkedPerson = useMemo(() => {
    if (!isOpen || !user?.empId) return null;
    return getStoredPersonnelList().find(p => p.empID === user.empId) || null;
  }, [isOpen, user?.empId]);

  const activeProjects = useMemo(
    () => projects.filter(p => p.status !== 'completed'),
    [projects]
  );

  if (!isOpen || !user) return null;

  const hasRegionalSafety = permitApprovalRoles.includes(REGIONAL_SAFETY_ROLE);
  const allSelected = permitApprovalRoles.length === ALL_PERMIT_APPROVAL_ROLES.length;

  const toggleApprovalRole = (r: PermitApprovalRole) => {
    setFormError(null);
    setPermitApprovalRoles(prev => {
      const next = prev.includes(r) ? prev.filter(x => x !== r) : [...prev, r];
      if (r === REGIONAL_SAFETY_ROLE && !next.includes(REGIONAL_SAFETY_ROLE)) {
        setManagedProjectIds([]);
      }
      return next;
    });
  };

  const toggleProject = (projectId: string) => {
    setFormError(null);
    setManagedProjectIds(prev =>
      prev.includes(projectId) ? prev.filter(id => id !== projectId) : [...prev, projectId]
    );
  };

  const handleConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (hasRegionalSafety && managedProjectIds.length === 0) {
      setFormError('选择「安全环保部区域安全员」时，请至少选择 1 个分管区域船舶项目');
      return;
    }

    onSave(user.userId ?? user.userName, {
      permitApprovalRoles,
      managedProjectIds: hasRegionalSafety ? managedProjectIds : []
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-fadeIn">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-xl overflow-hidden text-slate-800 flex flex-col max-h-[90vh]">
        {/* 头部 */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/80 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-xs">
              <FileSignature className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-sm">
                作业票审批权限配置 · {user.nickName || user.name}（{user.userName || user.username}）
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                仅配置作业票审批与验收节点权限（菜单等功能权限由角色管理维护）
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 内容区 */}
        <form id="approvalPermissionForm" onSubmit={handleConfirm} className="p-6 space-y-4 overflow-y-auto flex-1 text-xs">
          {formError && (
            <div className="px-3.5 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 flex items-center gap-2 font-semibold">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          {/* 关联人员状态提示 */}
          {linkedPerson ? (
            <div className={`px-3.5 py-2.5 rounded-xl border flex items-center justify-between gap-2 ${
              isPersonnelActive(linkedPerson)
                ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                : 'bg-rose-50/80 border-rose-200 text-rose-800'
            }`}>
              <div className="flex items-center gap-2 min-w-0">
                <Link2 className="w-4 h-4 shrink-0" />
                <span className="font-semibold truncate">
                  关联人员：{linkedPerson.name}（{linkedPerson.empcode || linkedPerson.empID}）
                </span>
                <span className="text-[11px] opacity-80 truncate">
                  {formatPersonnelShortDept(linkedPerson.deptname)}
                </span>
              </div>
              <span className={`text-[10px] px-2 py-0.5 rounded-full font-semibold shrink-0 ${
                isPersonnelActive(linkedPerson)
                  ? 'bg-emerald-100 text-emerald-700'
                  : 'bg-rose-100 text-rose-700'
              }`}>
                {getPersonnelStatusLabel(linkedPerson)}
              </span>
            </div>
          ) : (
            <div className="px-3.5 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>该账号尚未关联人员档案，请先在「修改」中绑定在职人员后，所配审批权限方可生效。</span>
            </div>
          )}

          {/* 作业票审批节点列表 */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-800">
                可受理作业票审批 / 验收节点（已选 {permitApprovalRoles.length} / {ALL_PERMIT_APPROVAL_ROLES.length} 项）
              </span>
              <button
                type="button"
                onClick={() => {
                  setFormError(null);
                  if (allSelected) {
                    setPermitApprovalRoles([]);
                    setManagedProjectIds([]);
                  } else {
                    setPermitApprovalRoles([...ALL_PERMIT_APPROVAL_ROLES]);
                  }
                }}
                className="text-[11px] text-blue-600 hover:text-blue-800 font-semibold cursor-pointer"
              >
                {allSelected ? '清空全部' : '全选'}
              </button>
            </div>

            <div className="space-y-2">
              {PERMIT_APPROVAL_ROLE_OPTIONS.map(opt => {
                const checked = permitApprovalRoles.includes(opt.id);
                const isRegional = opt.id === REGIONAL_SAFETY_ROLE;

                return (
                  <div
                    key={opt.id}
                    className={`rounded-xl border transition-all ${
                      checked
                        ? 'bg-blue-50/60 border-blue-400 shadow-2xs'
                        : 'bg-white border-slate-200 hover:border-blue-200 hover:bg-slate-50/50'
                    }`}
                  >
                    <label className="flex items-start gap-3 p-3 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleApprovalRole(opt.id)}
                        className="mt-0.5 w-4 h-4 rounded text-blue-600 focus:ring-blue-500 cursor-pointer"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-slate-900 text-xs">{opt.label}</span>
                          <span className={`px-1.5 py-0.2 rounded text-[10px] font-semibold border ${opt.badgeClass}`}>
                            {opt.shortLabel}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                          {opt.description}
                        </p>
                      </div>
                    </label>

                    {/* 选中「安全环保部区域安全员」时展开：分管区域船舶项目关联 */}
                    {isRegional && checked && (
                      <div className="mx-3 mb-3 pt-2.5 border-t border-blue-200/80 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 font-bold text-slate-800 text-[11px]">
                            <Ship className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                            <span>
                              分管区域船舶项目关联 <span className="text-rose-500">*</span>
                            </span>
                            <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-white border border-amber-200 text-amber-700">
                              已选 {managedProjectIds.length} 项
                            </span>
                          </div>
                          <div className="flex items-center gap-2 text-[11px]">
                            <button
                              type="button"
                              onClick={() => {
                                setFormError(null);
                                setManagedProjectIds(activeProjects.map(p => p.id));
                              }}
                              className="text-blue-600 hover:text-blue-800 font-medium cursor-pointer"
                            >
                              全选在建项目
                            </button>
                            {managedProjectIds.length > 0 && (
                              <button
                                type="button"
                                onClick={() => setManagedProjectIds([])}
                                className="text-slate-400 hover:text-rose-600 cursor-pointer"
                              >
                                清空
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 gap-1.5 max-h-44 overflow-y-auto pr-0.5">
                          {projects.map(proj => {
                            const projChecked = managedProjectIds.includes(proj.id);
                            const isCompleted = proj.status === 'completed';
                            return (
                              <label
                                key={proj.id}
                                className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border text-[11px] cursor-pointer transition-colors ${
                                  projChecked
                                    ? 'bg-amber-50/80 border-amber-300 text-slate-900 font-semibold'
                                    : 'bg-white border-slate-200 text-slate-700 hover:border-amber-200'
                                }`}
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <input
                                    type="checkbox"
                                    checked={projChecked}
                                    onChange={() => toggleProject(proj.id)}
                                    className="w-3.5 h-3.5 rounded text-amber-600 focus:ring-amber-500 cursor-pointer shrink-0"
                                  />
                                  <span className="truncate" title={proj.name}>{proj.name}</span>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  {proj.dockingArea && (
                                    <span className="text-[10px] text-slate-500 bg-slate-100 px-1.5 py-0.2 rounded">
                                      {proj.dockingArea}
                                    </span>
                                  )}
                                  {isCompleted && (
                                    <span className="text-[10px] text-slate-400 bg-slate-100 px-1.5 py-0.2 rounded">
                                      已竣工
                                    </span>
                                  )}
                                </div>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </form>

        {/* 底部操作 */}
        <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-between text-xs shrink-0">
          <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            <span>保存后即时同步至作业票审批流程</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-300 rounded-lg text-slate-600 hover:bg-slate-100 transition-colors font-medium cursor-pointer"
            >
              取消
            </button>
            <button
              type="submit"
              form="approvalPermissionForm"
              className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-semibold shadow-xs transition-all cursor-pointer"
            >
              保存审批权限
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
