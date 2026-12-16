/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * 新增 / 编辑系统用户弹窗（精简版）
 * 核心：账号基础信息 + 人员库 1:0..1 关联（角色与审批权限均在列表操作栏独立分配）
 */

import React, { useState, useMemo, useEffect } from 'react';
import {
  X,
  UserPlus,
  Link2,
  Unlink,
  AlertTriangle
} from 'lucide-react';
import { DhrPersonnelItem } from '@/src/data/dhrPersonnelData';
import { SystemUser } from '@/src/data/userManagementData';
import {
  getStoredPersonnelList,
  getReconciledSystemUsers,
  formatPersonnelShortDept,
  isPersonnelActive
} from '@/src/data/userPersonnelLink';
import { TeamTreeSelect } from '@/src/components/common/TeamTreeSelect';
import {
  UnifiedPersonnelPickerModal,
  UnifiedPickerPerson
} from '@/src/components/common/UnifiedPersonnelPickerModal';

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

  const [selectedEmpId, setSelectedEmpId] = useState<string>('');
  const [userName, setUserName] = useState('');
  const [nickName, setNickName] = useState('');
  const [deptId, setDeptId] = useState('');
  const [deptName, setDeptName] = useState('安环部');
  const [phonenumber, setPhonenumber] = useState('');
  const [password, setPassword] = useState('123456');
  const [status, setStatus] = useState<'0' | '1'>('0');
  const [formError, setFormError] = useState<string | null>(null);

  const [showPersonnelPicker, setShowPersonnelPicker] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const latestPersonnel = getStoredPersonnelList();
    const latestUsers = getReconciledSystemUsers();
    setPersonnelList(latestPersonnel);
    setExistingUsers(latestUsers);
    setFormError(null);

    if (editingUser) {
      setSelectedEmpId(editingUser.empId || '');
      setUserName(editingUser.userName || editingUser.username || '');
      setNickName(editingUser.nickName || editingUser.name || '');
      setDeptId(editingUser.deptId || '');
      setDeptName(editingUser.deptName || '安环部');
      setPhonenumber(editingUser.phonenumber || editingUser.phone || '');
      setPassword(editingUser.password || '123456');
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

  const pickerPersonnelPool = useMemo<UnifiedPickerPerson[]>(() => {
    return personnelList.map(p => ({
      id: p.empID,
      empId: p.empID,
      empCode: p.empcode || p.empID,
      name: p.name,
      role: p.gwName || '作业人员',
      department: formatPersonnelShortDept(p.deptname) || p.deptname || '未分配班组',
      deptId: p.DEPT_CODE,
      phone: p.cellphone || '',
      avatarBg: empBoundByOtherUser.has(p.empID) ? 'bg-slate-400' : 'bg-blue-600',
      avatarText: p.name.slice(0, 1)
    }));
  }, [personnelList, empBoundByOtherUser]);

  const pickerDisabledMap = useMemo(() => {
    const map = new Map<string, string>();
    empBoundByOtherUser.forEach((owner, empId) => {
      map.set(empId, `已绑 ${owner.userName}`);
    });
    return map;
  }, [empBoundByOtherUser]);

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
      // 系统角色与菜单权限仅在列表「分配角色」操作中维护；新增时不设定角色，编辑时保持原值
      role: editingUser ? editingUser.role : undefined,
      roles: editingUser ? (editingUser.roles ?? (editingUser.role ? [editingUser.role] : [])) : [],
      // 审批权限与分管船舶项目仅在「审批权限」弹窗维护，编辑用户时不改动
      permitApprovalRoles: editingUser?.permitApprovalRoles ?? [],
      managedProjectIds: editingUser?.managedProjectIds ?? [],
      menuPermissions: editingUser?.menuPermissions ?? [],
      defaultView: editingUser?.defaultView,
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
                维护账号基础信息与人员档案关联（角色与审批权限请在列表操作中单独配置）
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
                  onClick={() => setShowPersonnelPicker(true)}
                  className="px-2.5 py-1 bg-white hover:bg-blue-50 text-blue-600 border border-blue-200 rounded-md font-medium text-[11px] cursor-pointer"
                >
                  {boundPerson ? '更换人员' : '选择人员'}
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
              <TeamTreeSelect
                value={deptName}
                mode="select"
                valueKey="name"
                onChange={(val, node) => {
                  setDeptName(val);
                  if (node) setDeptId(node.deptid);
                }}
                placeholder="请选择所属组织部门"
              />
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

      {/* 统一人员树形选择弹窗 */}
      <UnifiedPersonnelPickerModal
        isOpen={showPersonnelPicker}
        onClose={() => setShowPersonnelPicker(false)}
        mode="single"
        title="关联人员档案名册库"
        subtitle="左侧选择组织部门或班组，右侧点击需要绑定的员工档案（维护 1:1 实名映射）"
        badgeLabel={`人员库共 ${pickerPersonnelPool.length} 人`}
        personnelPool={pickerPersonnelPool}
        selectedValues={selectedEmpId ? [selectedEmpId] : []}
        valueKey="id"
        disabledMap={pickerDisabledMap}
        onConfirm={selected => {
          const picked = selected[0];
          if (!picked) return;
          const personObj = personnelList.find(p => p.empID === picked.id);
          if (personObj) handleBindPersonnel(personObj);
        }}
      />
    </div>
  );
}
