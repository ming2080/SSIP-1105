/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * 用户分配角色弹窗
 * 独立维护系统用户的角色分配，保存后自动同步对应角色的菜单权限模板
 */

import React, { useState, useMemo, useEffect } from 'react';
import {
  X,
  UserCog,
  CheckCircle2,
  Shield,
  LayoutGrid,
  Sparkles
} from 'lucide-react';
import {
  SystemUser,
  SystemUserRole,
  ROLE_CONFIGS,
  ROLE_MENU_DEFAULTS,
  MENU_PERMISSION_GROUPS
} from '@/src/data/userManagementData';
import { ViewType } from '@/src/types';

interface UserRoleModalProps {
  isOpen: boolean;
  user: SystemUser | null;
  onClose: () => void;
  onSave: (userId: number | string, roles: SystemUserRole[]) => void;
}

const ALL_SYSTEM_ROLES = Object.keys(ROLE_CONFIGS) as SystemUserRole[];

export function UserRoleModal({
  isOpen,
  user,
  onClose,
  onSave
}: UserRoleModalProps) {
  const [selectedRoles, setSelectedRoles] = useState<SystemUserRole[]>([]);

  useEffect(() => {
    if (!isOpen || !user) return;
    if (Array.isArray(user.roles)) {
      setSelectedRoles(user.roles);
    } else if (user.role) {
      setSelectedRoles([user.role]);
    } else {
      setSelectedRoles([]);
    }
  }, [isOpen, user]);

  const menuLabelMap = useMemo(() => {
    const map = new Map<ViewType, string>();
    MENU_PERMISSION_GROUPS.forEach(group => {
      group.items.forEach(item => {
        map.set(item.id, item.label);
      });
    });
    return map;
  }, []);

  const mergedMenuIds = useMemo(() => {
    const set = new Set<ViewType>();
    selectedRoles.forEach(role => {
      const preset = ROLE_MENU_DEFAULTS[role];
      preset?.menuPermissions.forEach(id => set.add(id));
    });
    return Array.from(set);
  }, [selectedRoles]);

  if (!isOpen || !user) return null;

  const toggleRole = (role: SystemUserRole) => {
    setSelectedRoles(prev =>
      prev.includes(role) ? prev.filter(r => r !== role) : [...prev, role]
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(user.userId ?? user.userName, selectedRoles);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-fadeIn">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl overflow-hidden text-slate-800 flex flex-col max-h-[90vh]">
        {/* 头部 */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/80 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-xs">
              <UserCog className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-sm">
                分配角色 · {user.nickName || user.name}（{user.userName || user.username}）
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                为系统用户分配一个或多个角色，保存后自动生效对应菜单访问权限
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

        {/* 主体内容 */}
        <form id="assignRoleForm" onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto flex-1 text-xs">
          {/* 当前账号信息摘要 */}
          <div className="px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <Shield className="w-4 h-4 text-blue-600 shrink-0" />
              <span className="font-semibold text-slate-800">{user.nickName || user.name}</span>
              <span className="font-mono text-[11px] text-slate-500">{user.userName || user.username}</span>
              {user.deptName && (
                <span className="text-[11px] text-slate-500 bg-white border border-slate-200 px-2 py-0.5 rounded-md truncate max-w-[200px]">
                  {user.deptName}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-[11px] text-slate-500">
                已选 <span className="font-mono font-bold text-blue-600">{selectedRoles.length}</span> 个角色
              </span>
              {selectedRoles.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedRoles([])}
                  className="text-[11px] text-slate-400 hover:text-rose-600 cursor-pointer"
                >
                  清空
                </button>
              )}
            </div>
          </div>

          {/* 角色列表 */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-800">可选系统角色</span>
              <span className="text-[11px] text-slate-400">支持多选，菜单权限将自动合并取并集</span>
            </div>

            <div className="space-y-2">
              {ALL_SYSTEM_ROLES.map(roleName => {
                const checked = selectedRoles.includes(roleName);
                const cfg = ROLE_CONFIGS[roleName];
                const preset = ROLE_MENU_DEFAULTS[roleName];
                const menuIds = preset?.menuPermissions || [];

                return (
                  <label
                    key={roleName}
                    className={`flex items-start gap-3 p-3 rounded-xl border transition-all cursor-pointer ${
                      checked
                        ? 'bg-blue-50/60 border-blue-400 shadow-2xs'
                        : 'bg-white border-slate-200 hover:border-blue-200 hover:bg-slate-50/50'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleRole(roleName)}
                      className="mt-0.5 w-4 h-4 rounded text-blue-600 focus:ring-blue-500 cursor-pointer shrink-0"
                    />
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-900 text-xs">{roleName}</span>
                          <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${cfg.badgeColor}`}>
                            含 {menuIds.length} 项菜单
                          </span>
                        </div>
                        {checked && selectedRoles[0] === roleName && selectedRoles.length > 1 && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-100 text-blue-700 font-semibold">
                            主角色
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 leading-relaxed">
                        {cfg.description}
                      </p>
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {menuIds.slice(0, 6).map(id => (
                          <span
                            key={id}
                            className="px-1.5 py-0.5 rounded bg-slate-100/90 text-slate-600 text-[10px]"
                          >
                            {menuLabelMap.get(id) || id}
                          </span>
                        ))}
                        {menuIds.length > 6 && (
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 text-[10px] font-mono">
                            +{menuIds.length - 6}
                          </span>
                        )}
                      </div>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>

          {/* 权限生效预览 */}
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 font-semibold text-slate-700 text-[11px]">
                <LayoutGrid className="w-3.5 h-3.5 text-blue-600" />
                <span>合并生效菜单权限预览</span>
              </div>
              <span className="text-[11px] font-mono text-slate-500">
                共 {mergedMenuIds.length} 项
              </span>
            </div>
            {mergedMenuIds.length > 0 ? (
              <div className="flex flex-wrap gap-1">
                {mergedMenuIds.map(id => (
                  <span
                    key={id}
                    className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-slate-700 text-[10px]"
                  >
                    {menuLabelMap.get(id) || id}
                  </span>
                ))}
              </div>
            ) : (
              <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                <Sparkles className="w-3.5 h-3.5" />
                <span>暂未勾选任何角色，保存后该用户将处于“未分配角色”状态</span>
              </div>
            )}
          </div>
        </form>

        {/* 底部操作栏 */}
        <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-between text-xs shrink-0">
          <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            <span>角色分配独立于作业票审批权限，互不覆盖</span>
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
              form="assignRoleForm"
              className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-semibold shadow-xs transition-all cursor-pointer"
            >
              保存角色分配
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
