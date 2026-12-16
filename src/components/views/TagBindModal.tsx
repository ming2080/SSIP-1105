/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * 定位标签 - 绑定人员弹窗组件（统一调用树形部门人员选派弹窗）
 */

import React, { useState, useMemo } from 'react';
import { LocationTagItem } from '@/src/data/tagData';
import { DhrPersonnelItem } from '@/src/data/dhrPersonnelData';
import { formatPersonnelShortDept } from '@/src/data/userPersonnelLink';
import {
  UnifiedPersonnelPickerModal,
  UnifiedPickerPerson
} from '@/src/components/common/UnifiedPersonnelPickerModal';

interface TagBindModalProps {
  isOpen: boolean;
  tag: LocationTagItem | null;
  personnelList: DhrPersonnelItem[];
  onClose: () => void;
  onConfirmBind: (tag: LocationTagItem, selectedPerson: DhrPersonnelItem) => void;
}

export function TagBindModal({
  isOpen,
  tag,
  personnelList,
  onClose,
  onConfirmBind
}: TagBindModalProps) {
  const [onlyUnbound, setOnlyUnbound] = useState(true);

  const filteredPool = useMemo<UnifiedPickerPerson[]>(() => {
    return personnelList
      .filter(p => {
        if (!onlyUnbound) return true;
        return !(Boolean(p.tagCode) && p.tagStatus === 'bound');
      })
      .map(p => {
        const isBound = Boolean(p.tagCode) && p.tagStatus === 'bound';
        return {
          id: p.empID,
          empId: p.empID,
          empCode: p.empcode || p.empID,
          name: p.name,
          role: p.gwName || '作业人员',
          department: formatPersonnelShortDept(p.deptname) || p.deptname || '未分配班组',
          deptId: p.DEPT_CODE,
          phone: p.cellphone || '',
          tagCode: p.tagCode,
          avatarBg: isBound ? 'bg-amber-600' : 'bg-blue-600',
          avatarText: p.name.slice(0, 1),
          statusBadge: isBound ? `原绑: ${p.tagCode}` : '未绑卡',
          statusBadgeTone: isBound ? 'amber' : 'emerald'
        };
      });
  }, [personnelList, onlyUnbound]);

  if (!isOpen || !tag) return null;

  return (
    <UnifiedPersonnelPickerModal
      isOpen={isOpen}
      onClose={onClose}
      mode="single"
      instantConfirmSingle={false}
      title={`绑定定位标签 · ${tag.tagCode}`}
      subtitle={`将定位标签 ${tag.tagCode} 分配并绑定至现场作业人员（左侧按组织部门筛选，支持模糊搜索）`}
      badgeLabel={`可选人员 ${filteredPool.length} 人`}
      personnelPool={filteredPool}
      selectedValues={[]}
      valueKey="id"
      confirmLabel="确认绑定"
      filterToggle={{
        label: '仅显示未持卡人员',
        checked: onlyUnbound,
        onChange: setOnlyUnbound
      }}
      emptyMiddleText={
        onlyUnbound
          ? '当前部门暂无未持卡人员，可取消右上角“仅显示未持卡人员”过滤'
          : '当前部门下暂无匹配人员'
      }
      onConfirm={selected => {
        const picked = selected[0];
        if (!picked) return;
        const matched = personnelList.find(p => p.empID === picked.id);
        if (matched) onConfirmBind(tag, matched);
      }}
    />
  );
}
