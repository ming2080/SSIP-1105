import React, { useMemo, useState } from 'react';
import { X, Users, UserPlus } from 'lucide-react';
import {
  UnifiedPersonnelPickerModal,
  UnifiedPickerPerson
} from '@/src/components/common/UnifiedPersonnelPickerModal';

export interface NotificationPersonOption {
  id: string;
  name: string;
  role: string;
  department: string;
  deptId?: string;
  phone?: string;
  empId?: string;
}

interface PersonnelMultiSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: NotificationPersonOption[];
  placeholder?: string;
  accentColor?: 'blue' | 'amber' | 'red';
  dropdownPlacement?: 'bottom' | 'top';
  isOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export function PersonnelMultiSelect({
  value,
  onChange,
  options,
  placeholder = '点击从组织人员库选择通知人员（支持多选）',
  accentColor = 'blue',
  isOpen: controlledOpen,
  onOpenChange
}: PersonnelMultiSelectProps) {
  const [internalOpen, setInternalOpen] = useState(false);

  const isOpen = controlledOpen !== undefined ? controlledOpen : internalOpen;

  const setOpen = (next: boolean) => {
    if (onOpenChange) {
      onOpenChange(next);
    } else {
      setInternalOpen(next);
    }
  };

  const selectedNames = useMemo(() => {
    if (!value || !value.trim()) return [];
    const parts = value
      .split(/[、,，]/)
      .map(s => s.trim())
      .filter(Boolean);
    return Array.from(new Set(parts));
  }, [value]);

  const pickerPool = useMemo<UnifiedPickerPerson[]>(() => {
    const avatarPalette = [
      'bg-blue-600',
      'bg-indigo-600',
      'bg-emerald-600',
      'bg-cyan-600',
      'bg-amber-600'
    ];
    return options.map((opt, idx) => ({
      id: opt.id,
      empId: opt.empId || opt.id,
      empCode: opt.empId || opt.id,
      name: opt.name,
      role: opt.role,
      department: opt.department || '未分配部门',
      deptId: opt.deptId,
      phone: opt.phone || '',
      avatarBg: avatarPalette[idx % avatarPalette.length],
      avatarText: opt.name.slice(0, 1)
    }));
  }, [options]);

  const removePerson = (personName: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const next = selectedNames.filter(n => n !== personName);
    onChange(next.join('、'));
  };

  const chipStyles = {
    blue: 'bg-blue-50 text-blue-800 border-blue-200',
    amber: 'bg-amber-50 text-amber-800 border-amber-200',
    red: 'bg-rose-50 text-rose-800 border-rose-200'
  }[accentColor];

  const chipRemoveStyles = {
    blue: 'text-blue-500 hover:text-blue-800 hover:bg-blue-100',
    amber: 'text-amber-500 hover:text-amber-800 hover:bg-amber-100',
    red: 'text-rose-500 hover:text-rose-800 hover:bg-rose-100'
  }[accentColor];

  return (
    <div className="relative w-full">
      <div
        onClick={() => setOpen(true)}
        className="min-h-[38px] w-full px-2.5 py-1.5 bg-white border border-slate-200 hover:border-blue-400 rounded-lg flex items-center justify-between gap-2 cursor-pointer transition-all"
      >
        <div className="flex-1 flex flex-wrap items-center gap-1.5 min-w-0">
          {selectedNames.length === 0 ? (
            <span className="text-slate-400 text-[12px] truncate pl-0.5 flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span>{placeholder}</span>
            </span>
          ) : (
            selectedNames.map(name => {
              const matched = options.find(o => o.name === name);
              return (
                <span
                  key={name}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[12px] font-medium ${chipStyles}`}
                  title={matched ? `${matched.name} · ${matched.role} (${matched.department})` : name}
                >
                  <span className="truncate max-w-[140px]">{name}</span>
                  <button
                    type="button"
                    onClick={e => removePerson(name, e)}
                    className={`rounded p-0.2 transition-colors cursor-pointer ${chipRemoveStyles}`}
                    title={`移除 ${name}`}
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              );
            })
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {selectedNames.length > 0 && (
            <span className="text-[10px] font-mono font-bold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
              {selectedNames.length}人
            </span>
          )}
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 text-[11px] font-semibold">
            <UserPlus className="w-3 h-3" />
            <span>选择人员</span>
          </span>
        </div>
      </div>

      <UnifiedPersonnelPickerModal
        isOpen={isOpen}
        onClose={() => setOpen(false)}
        mode="multiple"
        title="告警联动通知人员选派库"
        subtitle="左侧按组织部门筛选，中间勾选需要接收告警推送的责任人员，支持按姓名、部门或岗位检索"
        badgeLabel={`候选人员共 ${pickerPool.length} 人`}
        personnelPool={pickerPool}
        selectedValues={selectedNames}
        valueKey="name"
        confirmLabel="确认通知人员"
        selectionVerb="名通知人员"
        onConfirm={selected => onChange(selected.map(p => p.name).join('、'))}
      />
    </div>
  );
}
