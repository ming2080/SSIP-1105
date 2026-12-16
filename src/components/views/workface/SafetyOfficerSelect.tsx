/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * 智慧船厂 - 作业面管理：责任安全员多选组件（统一调用全厂树形选派弹窗）
 */

import React, { useMemo, useState } from 'react';
import { X, ShieldCheck, UserPlus } from 'lucide-react';
import { SafetyOfficerItem, SHIPYARD_SAFETY_OFFICERS } from '@/src/data/workfaceData';
import {
  UnifiedPersonnelPickerModal,
  UnifiedPickerPerson,
  getDefaultUnifiedPersonnelPool
} from '@/src/components/common/UnifiedPersonnelPickerModal';

interface SafetyOfficerSelectProps {
  selectedOfficers: SafetyOfficerItem[];
  onChange: (officers: SafetyOfficerItem[]) => void;
  required?: boolean;
}

export function SafetyOfficerSelect({
  selectedOfficers,
  onChange,
  required = true
}: SafetyOfficerSelectProps) {
  const [isPickerOpen, setIsPickerOpen] = useState(false);

  // 合并预置责任安全员库与全厂在岗人员名册
  const officerPool = useMemo<UnifiedPickerPerson[]>(() => {
    const map = new Map<string, UnifiedPickerPerson>();
    SHIPYARD_SAFETY_OFFICERS.forEach(o => {
      map.set(o.name, {
        id: o.id,
        empId: o.id,
        empCode: o.tagCode || o.id,
        name: o.name,
        role: o.role,
        department: o.department,
        phone: o.phone,
        tagCode: o.tagCode,
        avatarBg: 'bg-blue-600',
        avatarText: o.name.slice(0, 1),
        statusBadge: o.certNumber ? '持证安全员' : undefined,
        statusBadgeTone: 'emerald'
      });
    });
    getDefaultUnifiedPersonnelPool().forEach(p => {
      if (!map.has(p.name)) {
        map.set(p.name, p);
      }
    });
    return Array.from(map.values());
  }, [isPickerOpen]);

  const removeOfficer = (id: string, name: string) => {
    onChange(selectedOfficers.filter(item => item.id !== id && item.name !== name));
  };

  const selectedNames = useMemo(
    () => selectedOfficers.map(o => o.name),
    [selectedOfficers]
  );

  const handleConfirmOfficers = (selectedPeople: UnifiedPickerPerson[]) => {
    const mapped: SafetyOfficerItem[] = selectedPeople.map(p => {
      const existing = selectedOfficers.find(o => o.name === p.name || o.id === p.id);
      if (existing) return existing;
      const preset = SHIPYARD_SAFETY_OFFICERS.find(o => o.name === p.name || o.id === p.id);
      if (preset) return preset;
      return {
        id: p.empId || p.id,
        name: p.name,
        phone: p.phone || '13800000000',
        department: p.department,
        role: p.role || '专职安全监护员',
        certNumber: p.empCode || `SA-${p.id}`,
        tagCode: p.tagCode
      };
    });
    onChange(mapped);
  };

  return (
    <div className="relative">
      <label className="text-xs font-semibold text-slate-700 mb-1 flex items-center justify-between">
        <span className="flex items-center gap-1">
          <span>责任安全员 (支持设定多位安全员)</span>
          {required && <span className="text-red-500">*</span>}
        </span>
        <span className="text-[11px] text-slate-400 font-normal">
          已选 <strong className="text-blue-600 font-bold">{selectedOfficers.length}</strong> 位
        </span>
      </label>

      <div
        onClick={() => setIsPickerOpen(true)}
        className="min-h-[42px] p-1.5 border border-slate-300 hover:border-blue-400 rounded-lg bg-white flex flex-wrap items-center justify-between gap-1.5 cursor-pointer transition-all"
      >
        <div className="flex flex-wrap items-center gap-1.5 flex-1 min-w-0">
          {selectedOfficers.length > 0 ? (
            selectedOfficers.map(officer => (
              <span
                key={officer.id || officer.name}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-blue-50 text-blue-800 text-xs font-medium border border-blue-200 shadow-2xs"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                <span className="font-semibold">{officer.name}</span>
                <span className="text-[10px] text-blue-600 font-mono">
                  [{officer.tagCode || officer.id}]
                </span>
                <span className="text-[11px] text-blue-700">{officer.department}</span>
                <span className="text-[10px] text-blue-600 font-mono">{officer.phone}</span>
                <button
                  type="button"
                  onClick={e => {
                    e.stopPropagation();
                    removeOfficer(officer.id, officer.name);
                  }}
                  className="w-3.5 h-3.5 rounded-full hover:bg-blue-200/80 text-blue-600 flex items-center justify-center cursor-pointer transition-colors"
                >
                  <X className="w-2.5 h-2.5" />
                </button>
              </span>
            ))
          ) : (
            <span className="text-xs text-slate-400 px-1.5">
              点击从组织部门人员库选择责任安全员（支持多选）...
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={e => {
            e.stopPropagation();
            setIsPickerOpen(true);
          }}
          className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded-md text-xs font-semibold flex items-center gap-1 shrink-0 cursor-pointer transition-colors"
        >
          <UserPlus className="w-3.5 h-3.5" />
          <span>选择人员</span>
        </button>
      </div>

      <UnifiedPersonnelPickerModal
        isOpen={isPickerOpen}
        onClose={() => setIsPickerOpen(false)}
        mode="multiple"
        title="责任安全员选派库"
        subtitle="左侧按组织部门或班组筛选，中间勾选责任安全员，支持按姓名、工号或部门检索"
        badgeLabel={`候选人员共 ${officerPool.length} 人`}
        personnelPool={officerPool}
        selectedValues={selectedNames}
        valueKey="name"
        confirmLabel="确认选派安全员"
        selectionVerb="位安全员"
        onConfirm={handleConfirmOfficers}
      />
    </div>
  );
}
