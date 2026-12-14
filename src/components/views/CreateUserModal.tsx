/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * 新增 / 编辑系统用户弹窗（精简版）
 * 核心：账号基础信息 + 人员库 1:0..1 关联 + 系统角色（自动对应作业票审批节点）
 */

import React, { useState, useMemo, useEffect } from 'react';
import {
  X,
  UserPlus,
  Search,
  Link2,
  Unlink,
  AlertTriangle
} from 'lucide-react';
import { DhrPersonnelItem } from '@/src/data/dhrPersonnelData';
import {
  SystemUser,
  SystemUserRole,
  ROLE_MENU_DEFAULTS
} from '@/src/data/userManagementData';
import {
  getStoredPersonnelList,
  getReconciledSystemUsers,
  formatPersonnelShortDept,
  isPersonnelActive
} from '@/src/data/userPersonnelLink';
import { getStoredDepartments, flattenDepartments } from '@/src/data/departmentData';
import { ViewType } from '@/src/types';

interface CreateUserModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (user: Partial<SystemUser>) => void;
  editingUser?: SystemUser | null;
  targetEmpId?: string;
}

export function CreateUserModal({
  isOpen,
  onClose,
  onSave,
  editingUser,
  targetEmpId
}: CreateUserModalProps) {
  const [personnelList, setPersonnelList] = useState<DhrPersonnelItem[]>([]);
  const [existingUsers, setExistingUsers] = useState<SystemUser[]>([]);

  const flatDepts = useMemo(() => {
    try {
      return flattenDepartments(getStoredDepartments());
    } catch {
      return [];
    }
  }, [isOpen]);

  const [selectedEmpId, setSelectedEmpId] = useState<string>('');
  const [userName, setUserName] = useState('');
  const [nickName, setNickName] = useState('');
  const [deptId, setDeptId] = useState('');
  const [deptName, setDeptName] = useState('安环部');
  const [phonenumber, setPhonenumber] = useState('');
  const [password, setPassword] = useState('123456');
  const [role, setRole] = useState<SystemUserRole>('车间主任/班组长');
  const [defaultView, setDefaultView] = useState<ViewType>('dashboard');
  const [status, setStatus] = useState<'0' | '1'>('0');
  const [formError, setFormError] = useState<string | null>(null);

  const [showPersonnelPicker, setShowPersonnelPicker] = useState(false);
  const [empSearch, setEmpSearch] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    const latestPersonnel = getStoredPersonnelList();
    const latestUsers = getReconciledSystemUsers();
    setPersonnelList(latestPersonnel);
    setExistingUsers(latestUsers);
    setFormError(null);
    setEmpSearch('');

    if (editingUser) {
      setSelectedEmpId(editingUser.empId || '');
      setUserName(editingUser.userName || editingUser.username || '');
      setNickName(editingUser.nickName || editingUser.name || '');
      setDeptId(editingUser.deptId || '');
      setDeptName(editingUser.deptName || '安环部');
      setPhonenumber(editingUser.phonenumber || editingUser.phone || '');
      setPassword(editingUser.password || '123456');
      setRole((editingUser.role || '造船项目管理员') as SystemUserRole);
      setDefaultView(editingUser.defaultView || 'dashboard');
      setStatus((editingUser.status === '1' || editingUser.status === 'disabled') ? '1' : '0');
      setShowPersonnelPicker(false);
      return;
    }

    const preTarget = targetEmpId ? latestPersonnel.find(p => p.empID === targetEmpId) : undefined;
    if (preTarget) {
      setSelectedEmpId(preTarget.empID);
      setUserName(
        preTarget.cellphone
          ? `u_${preTarget.cellphone.slice(-6)}`
          : (preTarget.empcode || preTarget.empID).toLowerCase().replace(/[^a-z0-9_]/g, '')
      );
      setNickName(preTarget.name);
      setDeptId(preTarget.DEPT_CODE || '');
      setDeptName(formatPersonnelShortDept(preTarget.deptname) || preTarget.deptname);
      setPhonenumber(preTarget.cellphone || '');
      setPassword('123456');
      setRole('普通作业员');
      setDefaultView('dashboard');
      setStatus(isPersonnelActive(preTarget) ? '0' : '1');
      setShowPersonnelPicker(false);
    } else {
      setSelectedEmpId('');
      setUserName('');
      setNickName('');
      setDeptId('');
      setDeptName('安环部');
      setPhonenumber('');
      setPassword('123456');
      setRole('普通作业员');
      setDefaultView('dashboard');
      setStatus('0');
      setShowPersonnelPicker(false);
    }
  }, [isOpen, editingUser, targetEmpId]);

  const boundPerson = useMemo(
    () => (selectedEmpId ? personnelList.find(p => p.empID === selectedEmpId) || null : null),
    [personnelList, selectedEmpId]
  );

  // 已被其他账号绑定的人员（维护 1:0..1）
  const empBoundByOtherUser = useMemo(() => {
    const map = new Map<string, SystemUser>();
    existingUsers.forEach(u => {
      if (!u.empId) return;
      const isSelf =
        editingUser &&
        ((u.userId !== undefined && u.userId === editingUser.userId) ||
          (u.userName && u.userName === editingUser.userName));
      if (!isSelf) map.set(u.empId, u);
    });
    return map;
  }, [existingUsers, editingUser]);

  const filteredPersonnelOptions = useMemo(() => {
    const q = empSearch.trim().toLowerCase();
    return personnelList.filter(p => {
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.empcode || '').toLowerCase().includes(q) ||
        (p.deptname || '').toLowerCase().includes(q) ||
        (p.cellphone || '').includes(q)
      );
    });
  }, [personnelList, empSearch]);

  if (!isOpen) return null;

  const handleBindPersonnel = (p: DhrPersonnelItem) => {
    if (empBoundByOtherUser.has(p.empID)) return;
    setSelectedEmpId(p.empID);
    setNickName(p.name);
    setDeptId(p.DEPT_CODE || '');
    setDeptName(formatPersonnelShortDept(p.deptname) || p.deptname);
    if (p.cellphone) setPhonenumber(p.cellphone);
    if (!editingUser && !userName.trim()) {
      setUserName(
        p.cellphone
          ? `u_${p.cellphone.slice(-6)}`
          : (p.empcode || p.empID).toLowerCase().replace(/[^a-z0-9_]/g, '')
      );
    }
    setShowPersonnelPicker(false);
    setFormError(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const trimmedUser = userName.trim();
    if (!trimmedUser) return setFormError('请输入用户名称（登录账号）');
    if (!nickName.trim()) return setFormError('请输入用户昵称（姓名）');
    if (!deptName.trim()) return setFormError('请选择或输入归属部门');
    if (!editingUser && !password.trim()) return setFormError('请输入初始密码');

    const duplicate = existingUsers.find(u => {
      const isSelf =
        editingUser &&
        ((u.userId !== undefined && u.userId === editingUser.userId) ||
          (u.userName && u.userName === editingUser.userName));
      return !isSelf && (u.userName || u.username || '').toLowerCase() === trimmedUser.toLowerCase();
    });
    if (duplicate) return setFormError(`登录账号【${trimmedUser}】已存在`);

    if (selectedEmpId && empBoundByOtherUser.has(selectedEmpId)) {
      const owner = empBoundByOtherUser.get(selectedEmpId);
      return setFormError(`该人员已绑定账号【${owner?.userName}】，不可重复绑定`);
    }

    const preset = ROLE_MENU_DEFAULTS[role] || ROLE_MENU_DEFAULTS['造船项目管理员'];
    const basePerms = editingUser?.menuPermissions?.length ? editingUser.menuPermissions : preset.menuPermissions;
    const ensuredPerms = basePerms.includes(defaultView)
      ? basePerms
      : Array.from(new Set([...basePerms, defaultView]));

    onSave({
      userName: trimmedUser,
      username: trimmedUser,
      nickName: nickName.trim(),
      name: nickName.trim(),
      deptId: deptId || boundPerson?.DEPT_CODE || editingUser?.deptId,
      deptName: deptName.trim(),
      phonenumber: phonenumber.trim(),
      phone: phonenumber.trim(),
      status,
      password: password.trim() || editingUser?.password || '123456',
      empId: selectedEmpId || undefined,
      empCode: boundPerson ? (boundPerson.empcode || boundPerson.empID) : undefined,
      empName: boundPerson ? boundPerson.name : undefined,
      empPostName: boundPerson ? boundPerson.gwName : undefined,
      role,
      // 审批权限与分管船舶项目仅在「审批权限」弹窗维护，编辑用户时不改动
      permitApprovalRoles: editingUser?.permitApprovalRoles ?? [],
      managedProjectIds: editingUser?.managedProjectIds ?? [],
      menuPermissions: ensuredPerms,
      defaultView,
      remarks: editingUser?.remarks || '平台登录账号'
    });

    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-fadeIn">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden text-slate-800 flex flex-col max-h-[92vh]">
        {/* 头部 */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/80 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center shadow-xs">
              <UserPlus className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-sm leading-tight">
                {editingUser ? `修改用户 (${editingUser.userName || editingUser.username})` : '新增系统用户'}
              </h3>
              <p className="text-[11px] text-slate-500">
                维护账号基础信息与人员档案关联（作业票审批权限请在列表「审批权限」中配置）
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

        {/* 表单内容 */}
        <form id="simpleUserForm" onSubmit={handleSubmit} className="p-6 space-y-3.5 overflow-y-auto flex-1 text-xs">
          {formError && (
            <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-lg text-rose-700 flex items-center gap-2 font-semibold">
              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{formError}</span>
            </div>
          )}

          {/* 关联人员档案（简洁单行 + 展开选择） */}
          <div className="space-y-1.5">
            <label className="block font-medium text-slate-700">
              关联人员档案 <span className="text-[10px] text-slate-400 font-normal">（1:1 实名绑定，绑定后支持作业票实名审批）</span>
            </label>
            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-slate-200 bg-slate-50/70">
              {boundPerson ? (
                <div className="flex items-center gap-2 min-w-0">
                  <Link2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span className="font-bold text-slate-900 truncate">{boundPerson.name}</span>
                  <span className="font-mono text-[11px] text-slate-500 shrink-0">{boundPerson.empcode || boundPerson.empID}</span>
                  <span className="text-[10px] text-slate-400 truncate">
                    {formatPersonnelShortDept(boundPerson.deptname)}
                  </span>
                </div>
              ) : (
                <span className="text-slate-400">未关联人员（点击右侧从人员库选择）</span>
              )}

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowPersonnelPicker(prev => !prev)}
                  className="px-2.5 py-1 bg-white hover:bg-blue-50 text-blue-600 border border-blue-200 rounded-md font-medium text-[11px] cursor-pointer"
                >
                  {showPersonnelPicker ? '收起' : boundPerson ? '更换' : '选择人员'}
                </button>
                {boundPerson && (
                  <button
                    type="button"
                    onClick={() => setSelectedEmpId('')}
                    className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md cursor-pointer"
                    title="解除关联"
                  >
                    <Unlink className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {showPersonnelPicker && (
              <div className="border border-blue-200 rounded-xl p-2.5 bg-white space-y-2 shadow-2xs">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={empSearch}
                    onChange={e => setEmpSearch(e.target.value)}
                    placeholder="搜索姓名、工号或部门..."
                    className="w-full text-xs pl-8 pr-3 py-1.5 border border-slate-200 rounded-lg bg-slate-50 focus:outline-hidden focus:border-blue-500"
                  />
                </div>
                <div className="max-h-36 overflow-y-auto divide-y divide-slate-100">
                  {filteredPersonnelOptions.map(p => {
                    const occupiedBy = empBoundByOtherUser.get(p.empID);
                    const isCurrent = selectedEmpId === p.empID;
                    return (
                      <button
                        key={p.empID}
                        type="button"
                        disabled={Boolean(occupiedBy)}
                        onClick={() => handleBindPersonnel(p)}
                        className={`w-full text-left px-2 py-1.5 flex items-center justify-between gap-2 text-xs transition-colors ${
                          occupiedBy
                            ? 'text-slate-400 bg-slate-50/70 cursor-not-allowed'
                            : isCurrent
                              ? 'bg-blue-50 text-blue-800 font-semibold cursor-pointer'
                              : 'hover:bg-blue-50/70 text-slate-800 cursor-pointer'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-semibold truncate">{p.name}</span>
                          <span className="font-mono text-[10px] text-slate-500 shrink-0">{p.empcode || p.empID}</span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-[10px] text-slate-400 truncate max-w-[130px]">
                            {formatPersonnelShortDept(p.deptname)}
                          </span>
                          {occupiedBy && (
                            <span className="text-[10px] text-slate-400 font-mono">已绑 {occupiedBy.userName}</span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3.5">
            <div className="space-y-1">
              <label className="block font-medium text-slate-700">
                用户名称 <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={userName}
                onChange={e => setUserName(e.target.value)}
                placeholder="例如: huangpz"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-hidden focus:border-blue-500 font-mono text-xs"
              />
            </div>

            <div className="space-y-1">
              <label className="block font-medium text-slate-700">
                用户昵称 <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={nickName}
                onChange={e => setNickName(e.target.value)}
                placeholder="例如: 黄潘增"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-hidden focus:border-blue-500 text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3.5">
            <div className="space-y-1">
              <label className="block font-medium text-slate-700">
                部门 <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={deptName}
                onChange={e => setDeptName(e.target.value)}
                placeholder="例如: 安环部"
                list="deptOptions"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-hidden focus:border-blue-500 text-xs"
              />
              <datalist id="deptOptions">
                {flatDepts.map(d => (
                  <option key={d.deptid} value={d.deptname} />
                ))}
              </datalist>
            </div>

            <div className="space-y-1">
              <label className="block font-medium text-slate-700">手机号码</label>
              <input
                type="tel"
                value={phonenumber}
                onChange={e => setPhonenumber(e.target.value)}
                placeholder="如: 13705910045"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-hidden focus:border-blue-500 font-mono text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3.5">
            {!editingUser ? (
              <div className="space-y-1">
                <label className="block font-medium text-slate-700">
                  初始密码 <span className="text-rose-500">*</span>
                </label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="默认: 123456"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-hidden focus:border-blue-500 font-mono text-xs"
                />
              </div>
            ) : (
              <div className="space-y-1">
                <label className="block font-medium text-slate-700">登录密码</label>
                <div className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-400 text-[11px]">
                  请在列表操作「重置密码」修改
                </div>
              </div>
            )}

            <div className="space-y-1">
              <label className="block font-medium text-slate-700">账号状态</label>
              <div className="flex items-center gap-4 pt-2">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name="status_radio"
                    checked={status === '0'}
                    onChange={() => setStatus('0')}
                    className="text-blue-600"
                  />
                  <span>正常</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name="status_radio"
                    checked={status === '1'}
                    onChange={() => setStatus('1')}
                    className="text-slate-500"
                  />
                  <span className="text-slate-500">停用</span>
                </label>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3.5 pt-1 border-t border-slate-100">
            <div className="space-y-1">
              <label className="block font-medium text-slate-700">系统角色（菜单模板）</label>
              <select
                value={role}
                onChange={e => {
                  const nextRole = e.target.value as SystemUserRole;
                  setRole(nextRole);
                  const preset = ROLE_MENU_DEFAULTS[nextRole];
                  if (preset) setDefaultView(preset.defaultView);
                }}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-hidden focus:border-blue-500 text-xs bg-white"
              >
                {(Object.keys(ROLE_MENU_DEFAULTS) as SystemUserRole[]).map(r => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="block font-medium text-slate-700">登录后默认进入</label>
              <select
                value={defaultView}
                onChange={e => setDefaultView(e.target.value as ViewType)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-hidden focus:border-blue-500 text-xs bg-white"
              >
                <option value="dashboard">驾驶舱（管理工作台）</option>
                <option value="job_approval">作业票审批</option>
                <option value="projects">船舶项目</option>
                <option value="personnel_mgmt">人员管理</option>
                <option value="exhibition_dashboard">驾驶舱（展示）· 默认全屏</option>
                <option value="exhibition_workface">作业看板（展示）· 默认全屏</option>
              </select>
            </div>
          </div>
        </form>

        {/* 底部 */}
        <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2 text-xs shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 border border-slate-300 rounded-lg text-slate-600 hover:bg-slate-100 transition-colors font-medium cursor-pointer"
          >
            取消
          </button>
          <button
            type="submit"
            form="simpleUserForm"
            className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-semibold shadow-xs transition-all cursor-pointer"
          >
            确定
          </button>
        </div>
      </div>
    </div>
  );
}
