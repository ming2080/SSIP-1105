/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * 系统管理 -> 系统通知信息管理中心（仅系统管理员默认可见）
 * 集中管理全厂站内通知（告警配置通知人员全员通知、作业票审批节点到达通知、系统公告），
 * 支持多维筛选、一键跳转对应处理页、批量已读/闭环处理/删除、业务通知同步及站内派发。
 */

import React, { useState, useMemo, useEffect } from 'react';
import {
  Bell,
  AlertTriangle,
  FileSignature,
  Megaphone,
  Search,
  RotateCcw,
  RefreshCw,
  Send,
  CheckCheck,
  CheckCircle2,
  Eye,
  Trash2,
  ExternalLink,
  User,
  Clock,
  X,
  CheckSquare,
  Square,
  Inbox,
  ShieldCheck
} from 'lucide-react';
import {
  SystemNotificationItem,
  NotificationCategory,
  NotificationLevel,
  getStoredNotifications,
  syncAllSystemNotifications,
  markNotificationRead,
  updateNotificationHandleStatus,
  batchMarkNotificationsRead,
  batchMarkNotificationsHandled,
  batchDeleteNotifications,
  dispatchManualSystemNotification,
  openNotificationTarget
} from '@/src/data/notificationData';
import { getReconciledSystemUsers, isSystemUserEnabled, resolveSessionIdentity } from '@/src/data/userPersonnelLink';
import { APP_EVENTS, SessionUserDetail, onAppEvents } from '@/src/lib/eventBus';

interface SystemNotificationManagementProps {
  currentUser?: Partial<SessionUserDetail> | null;
}

const CATEGORY_META: Record<
  NotificationCategory,
  { label: string; badgeClass: string; icon: React.ElementType }
> = {
  alarm: {
    label: '告警类通知',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    icon: AlertTriangle
  },
  permit_approval: {
    label: '作业票审批',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
    icon: FileSignature
  },
  system_announcement: {
    label: '系统公告',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
    icon: Megaphone
  }
};

const LEVEL_META: Record<NotificationLevel, { label: string; badgeClass: string }> = {
  high: { label: '高紧急', badgeClass: 'bg-rose-100 text-rose-700' },
  medium: { label: '中级', badgeClass: 'bg-amber-100 text-amber-700' },
  low: { label: '低级', badgeClass: 'bg-sky-100 text-sky-700' },
  info: { label: '常规', badgeClass: 'bg-slate-100 text-slate-600' }
};

export function SystemNotificationManagement({ currentUser }: SystemNotificationManagementProps) {
  const identity = useMemo(() => resolveSessionIdentity(currentUser), [currentUser]);
  const operatorName = identity.displayName || currentUser?.name || '系统管理员';

  const [notifications, setNotifications] = useState<SystemNotificationItem[]>(() => {
    syncAllSystemNotifications();
    return getStoredNotifications();
  });
  const [systemUsers, setSystemUsers] = useState(() =>
    getReconciledSystemUsers().filter(u => isSystemUserEnabled(u) && u.accountType !== 'public_terminal')
  );

  // 筛选状态
  const [categoryTab, setCategoryTab] = useState<'all' | NotificationCategory>('all');
  const [readFilter, setReadFilter] = useState<'all' | 'unread' | 'read'>('all');
  const [handleFilter, setHandleFilter] = useState<'all' | 'pending' | 'handled'>('all');
  const [recipientFilter, setRecipientFilter] = useState<string>('all');
  const [keyword, setKeyword] = useState<string>('');

  // 多选状态
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // 详情/处理弹窗
  const [detailItem, setDetailItem] = useState<SystemNotificationItem | null>(null);
  const [handleNoteDraft, setHandleNoteDraft] = useState<string>('');

  // 管理员派发站内通知弹窗
  const [isDispatchModalOpen, setIsDispatchModalOpen] = useState(false);
  const [dispatchTitle, setDispatchTitle] = useState('');
  const [dispatchContent, setDispatchContent] = useState('');
  const [dispatchCategory, setDispatchCategory] = useState<NotificationCategory>('system_announcement');
  const [dispatchLevel, setDispatchLevel] = useState<NotificationLevel>('info');
  const [dispatchTargetMode, setDispatchTargetMode] = useState<'all' | 'selected'>('all');
  const [dispatchRecipientUsernames, setDispatchRecipientUsernames] = useState<string[]>([]);
  const [dispatchError, setDispatchError] = useState('');

  // 删除确认弹窗
  const [pendingDeleteIds, setPendingDeleteIds] = useState<string[] | null>(null);

  // 操作反馈提示
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg(prev => (prev === msg ? null : prev));
    }, 3200);
  };

  // 订阅通知与上游业务数据实时更新
  useEffect(() => {
    const refresh = () => {
      setNotifications(getStoredNotifications());
      setSystemUsers(
        getReconciledSystemUsers().filter(u => isSystemUserEnabled(u) && u.accountType !== 'public_terminal')
      );
    };
    return onAppEvents(
      [
        APP_EVENTS.NOTIFICATIONS_UPDATED,
        APP_EVENTS.ALARM_RECORDS_UPDATED,
        APP_EVENTS.ALARM_RULES_UPDATED,
        APP_EVENTS.CONFINED_PERMIT_CHANGED,
        APP_EVENTS.SYSTEM_USERS_UPDATED
      ],
      refresh
    );
  }, []);

  // 汇总统计指标
  const stats = useMemo(() => {
    const total = notifications.length;
    const unread = notifications.filter(n => !n.isRead).length;
    const pending = notifications.filter(n => n.handleStatus === 'pending').length;
    const alarmCount = notifications.filter(n => n.category === 'alarm').length;
    const permitCount = notifications.filter(n => n.category === 'permit_approval').length;
    return { total, unread, pending, alarmCount, permitCount };
  }, [notifications]);

  // 接收人下拉选项（合并现有通知接收人与系统用户）
  const recipientOptions = useMemo(() => {
    const map = new Map<string, string>();
    systemUsers.forEach(u => {
      map.set(u.nickName || u.name || u.userName, `${u.nickName || u.name || u.userName} (${u.role || u.userName})`);
    });
    notifications.forEach(n => {
      if (n.recipientName && !map.has(n.recipientName)) {
        map.set(n.recipientName, `${n.recipientName}${n.recipientRole ? ` (${n.recipientRole})` : ''}`);
      }
    });
    return Array.from(map.entries()).map(([value, label]) => ({ value, label }));
  }, [systemUsers, notifications]);

  // 过滤后的通知列表
  const filteredList = useMemo(() => {
    const kw = keyword.trim().toLowerCase();
    return notifications.filter(item => {
      if (categoryTab !== 'all' && item.category !== categoryTab) return false;
      if (readFilter === 'unread' && item.isRead) return false;
      if (readFilter === 'read' && !item.isRead) return false;
      if (handleFilter !== 'all' && item.handleStatus !== handleFilter) return false;
      if (recipientFilter !== 'all' && item.recipientName !== recipientFilter) return false;
      if (kw) {
        const hay = [
          item.title,
          item.content,
          item.sourceNo,
          item.recipientName,
          item.recipientUsername,
          item.recipientRole,
          item.nodeOrPolicyName,
          item.areaOrProject,
          item.configuredTargetLabel
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });
  }, [notifications, categoryTab, readFilter, handleFilter, recipientFilter, keyword]);

  const allFilteredSelected =
    filteredList.length > 0 && filteredList.every(item => selectedIds.includes(item.id));

  const toggleSelectAllFiltered = () => {
    if (allFilteredSelected) {
      const filteredSet = new Set(filteredList.map(i => i.id));
      setSelectedIds(prev => prev.filter(id => !filteredSet.has(id)));
    } else {
      setSelectedIds(Array.from(new Set([...selectedIds, ...filteredList.map(i => i.id)])));
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds(prev => (prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]));
  };

  const handleResetFilters = () => {
    setCategoryTab('all');
    setReadFilter('all');
    setHandleFilter('all');
    setRecipientFilter('all');
    setKeyword('');
    setSelectedIds([]);
  };

  const handleSyncBusinessNotifications = () => {
    const updated = syncAllSystemNotifications();
    setNotifications(updated);
    showToast(`已完成业务联动同步，当前共 ${updated.length} 条系统站内通知`);
  };

  const handleOpenDetail = (item: SystemNotificationItem) => {
    if (!item.isRead) {
      const next = markNotificationRead(item.id);
      const refreshed = next.find(n => n.id === item.id) || { ...item, isRead: true };
      setDetailItem(refreshed);
      setHandleNoteDraft(refreshed.handleNote || '');
    } else {
      setDetailItem(item);
      setHandleNoteDraft(item.handleNote || '');
    }
  };

  const handleToggleHandled = (item: SystemNotificationItem, note?: string) => {
    const nextStatus = item.handleStatus === 'handled' ? 'pending' : 'handled';
    const updated = updateNotificationHandleStatus(item.id, nextStatus, operatorName, note);
    setNotifications(updated);
    if (detailItem?.id === item.id) {
      const refreshed = updated.find(n => n.id === item.id) || null;
      setDetailItem(refreshed);
    }
    showToast(nextStatus === 'handled' ? '已标记该条通知为已处理' : '已将该条通知重新置为待处理');
  };

  const handleBatchRead = () => {
    if (selectedIds.length === 0) return;
    setNotifications(batchMarkNotificationsRead(selectedIds));
    showToast(`已将选中的 ${selectedIds.length} 条通知标记为已读`);
    setSelectedIds([]);
  };

  const handleBatchHandled = () => {
    if (selectedIds.length === 0) return;
    setNotifications(batchMarkNotificationsHandled(selectedIds, operatorName));
    showToast(`已将选中的 ${selectedIds.length} 条通知批量标记为已处理`);
    setSelectedIds([]);
  };

  const handleConfirmDelete = () => {
    if (!pendingDeleteIds || pendingDeleteIds.length === 0) return;
    setNotifications(batchDeleteNotifications(pendingDeleteIds));
    setSelectedIds(prev => prev.filter(id => !pendingDeleteIds.includes(id)));
    if (detailItem && pendingDeleteIds.includes(detailItem.id)) {
      setDetailItem(null);
    }
    showToast(`已删除 ${pendingDeleteIds.length} 条系统通知记录`);
    setPendingDeleteIds(null);
  };

  const handleSubmitDispatch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!dispatchTitle.trim()) {
      setDispatchError('请输入通知标题');
      return;
    }
    if (!dispatchContent.trim()) {
      setDispatchError('请输入通知正文内容');
      return;
    }
    if (dispatchTargetMode === 'selected' && dispatchRecipientUsernames.length === 0) {
      setDispatchError('请至少选择一名接收人员');
      return;
    }

    const updated = dispatchManualSystemNotification({
      title: dispatchTitle,
      content: dispatchContent,
      category: dispatchCategory,
      level: dispatchLevel,
      recipientUsernames: dispatchTargetMode === 'selected' ? dispatchRecipientUsernames : [],
      senderName: operatorName
    });
    setNotifications(updated);
    setIsDispatchModalOpen(false);
    setDispatchTitle('');
    setDispatchContent('');
    setDispatchCategory('system_announcement');
    setDispatchLevel('info');
    setDispatchTargetMode('all');
    setDispatchRecipientUsernames([]);
    setDispatchError('');
    showToast('站内通知已成功派发至目标人员');
  };

  return (
    <div className="h-full flex flex-col gap-3">
      {/* 操作反馈 Toast */}
      {toastMsg && (
        <div className="fixed top-16 right-6 z-50 bg-slate-900 text-white px-4 py-2.5 rounded-xl text-xs font-medium flex items-center gap-2 shadow-xl border border-slate-700 animate-fadeIn">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* 1. 顶部统计指标区 */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 shrink-0">
        <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-2xs flex items-center justify-between">
          <div>
            <div className="text-[11px] font-medium text-slate-500">全厂站内通知总数</div>
            <div className="text-2xl font-bold text-slate-900 mt-0.5 font-mono">{stats.total}</div>
          </div>
          <div className="w-9 h-9 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center">
            <Bell className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-2xs flex items-center justify-between">
          <div>
            <div className="text-[11px] font-medium text-slate-500">未读通知数</div>
            <div className="text-2xl font-bold text-rose-600 mt-0.5 font-mono">{stats.unread}</div>
          </div>
          <div className="w-9 h-9 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center">
            <Inbox className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-2xs flex items-center justify-between">
          <div>
            <div className="text-[11px] font-medium text-slate-500">待闭环处理</div>
            <div className="text-2xl font-bold text-amber-600 mt-0.5 font-mono">{stats.pending}</div>
          </div>
          <div className="w-9 h-9 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
            <Clock className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-2xs flex items-center justify-between">
          <div>
            <div className="text-[11px] font-medium text-slate-500">告警类通知</div>
            <div className="text-2xl font-bold text-rose-700 mt-0.5 font-mono">{stats.alarmCount}</div>
          </div>
          <div className="w-9 h-9 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center">
            <AlertTriangle className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-2xs flex items-center justify-between">
          <div>
            <div className="text-[11px] font-medium text-slate-500">作业票审批通知</div>
            <div className="text-2xl font-bold text-blue-600 mt-0.5 font-mono">{stats.permitCount}</div>
          </div>
          <div className="w-9 h-9 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
            <FileSignature className="w-4 h-4" />
          </div>
        </div>
      </div>

      {/* 2. 主管理卡片 */}
      <div className="flex-1 min-h-0 bg-white border border-slate-200 rounded-xl shadow-2xs flex flex-col overflow-hidden">
        {/* 分类页签与右侧管理操作 */}
        <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50/60 shrink-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            {(
              [
                { id: 'all', label: '全部通知', count: stats.total },
                { id: 'alarm', label: '告警类信息', count: stats.alarmCount },
                { id: 'permit_approval', label: '作业票审批节点', count: stats.permitCount },
                {
                  id: 'system_announcement',
                  label: '系统公告',
                  count: notifications.filter(n => n.category === 'system_announcement').length
                }
              ] as const
            ).map(tab => (
              <button
                key={tab.id}
                onClick={() => setCategoryTab(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
                  categoryTab === tab.id
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                    categoryTab === tab.id ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleSyncBusinessNotifications}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 hover:border-slate-300 transition-colors cursor-pointer"
              title="立即同步最新告警配置通知人与作业票审批流到达节点"
            >
              <RefreshCw className="w-3.5 h-3.5 text-blue-600" />
              <span>同步业务通知</span>
            </button>
            <button
              onClick={() => {
                setDispatchError('');
                setIsDispatchModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white shadow-xs transition-colors cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>派发站内通知</span>
            </button>
          </div>
        </div>

        {/* 多维筛选与批量处理条 */}
        <div className="px-4 py-2.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2.5 bg-white shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={keyword}
                onChange={e => setKeyword(e.target.value)}
                placeholder="搜索标题、内容、单号、告警策略或审批节点..."
                className="pl-8 pr-3 py-1.5 w-64 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              />
            </div>

            <select
              value={readFilter}
              onChange={e => setReadFilter(e.target.value as 'all' | 'unread' | 'read')}
              className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white text-slate-700 focus:outline-none focus:border-blue-500"
            >
              <option value="all">阅读状态：全部</option>
              <option value="unread">仅看未读</option>
              <option value="read">仅看已读</option>
            </select>

            <select
              value={handleFilter}
              onChange={e => setHandleFilter(e.target.value as 'all' | 'pending' | 'handled')}
              className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white text-slate-700 focus:outline-none focus:border-blue-500"
            >
              <option value="all">处理状态：全部</option>
              <option value="pending">待处理</option>
              <option value="handled">已处理</option>
            </select>

            <select
              value={recipientFilter}
              onChange={e => setRecipientFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white text-slate-700 focus:outline-none focus:border-blue-500 max-w-[190px]"
            >
              <option value="all">接收人员：全部</option>
              {recipientOptions.map(opt => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            <button
              onClick={handleResetFilters}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-slate-600 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>重置</span>
            </button>
          </div>

          {/* 批量操作按钮区 */}
          {selectedIds.length > 0 && (
            <div className="flex items-center gap-2 bg-blue-50/80 border border-blue-200/80 px-2.5 py-1 rounded-lg">
              <span className="text-[11px] font-semibold text-blue-700">已选 {selectedIds.length} 条</span>
              <button
                onClick={handleBatchRead}
                className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium bg-white text-slate-700 border border-slate-200 hover:bg-slate-50 cursor-pointer"
              >
                <CheckCheck className="w-3 h-3 text-blue-600" />
                批量已读
              </button>
              <button
                onClick={handleBatchHandled}
                className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
              >
                <CheckCircle2 className="w-3 h-3" />
                批量已处理
              </button>
              <button
                onClick={() => setPendingDeleteIds([...selectedIds])}
                className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium bg-rose-600 text-white hover:bg-rose-700 cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
                批量删除
              </button>
            </div>
          )}
        </div>

        {/* 3. 全量站内通知数据表格 */}
        <div className="flex-1 overflow-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 text-slate-600 font-semibold sticky top-0 z-10 border-b border-slate-200 select-none">
              <tr>
                <th className="py-2.5 px-3 w-10 text-center">
                  <button
                    onClick={toggleSelectAllFiltered}
                    className="text-slate-500 hover:text-blue-600 cursor-pointer"
                    title={allFilteredSelected ? '取消全选' : '全选当前列表'}
                  >
                    {allFilteredSelected ? (
                      <CheckSquare className="w-4 h-4 text-blue-600" />
                    ) : (
                      <Square className="w-4 h-4" />
                    )}
                  </button>
                </th>
                <th className="py-2.5 px-3 min-w-[115px] whitespace-nowrap">通知类型</th>
                <th className="py-2.5 px-3 min-w-[290px]">通知标题与内容摘要</th>
                <th className="py-2.5 px-3 min-w-[155px]">关联业务与状态</th>
                <th className="py-2.5 px-3 min-w-[135px]">接收人员</th>
                <th className="py-2.5 px-3 min-w-[115px] whitespace-nowrap text-center">阅读 / 处理状态</th>
                <th className="py-2.5 px-3 min-w-[130px] whitespace-nowrap">发送时间</th>
                <th className="py-2.5 px-3 min-w-[200px] text-center sticky right-0 bg-slate-50 shadow-[-4px_0_8px_rgba(0,0,0,0.03)]">
                  操作
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {filteredList.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-16 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <Inbox className="w-9 h-9 text-slate-300" />
                      <span>暂无符合筛选条件的系统站内通知</span>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredList.map(item => {
                  const cat = CATEGORY_META[item.category];
                  const CatIcon = cat.icon;
                  const lvl = LEVEL_META[item.level];
                  const isSelected = selectedIds.includes(item.id);

                  return (
                    <tr
                      key={item.id}
                      className={`hover:bg-slate-50/90 transition-colors ${
                        !item.isRead ? 'bg-blue-50/20' : ''
                      }`}
                    >
                      <td className="py-3 px-3 text-center">
                        <button
                          onClick={() => toggleSelectOne(item.id)}
                          className="text-slate-400 hover:text-blue-600 cursor-pointer"
                        >
                          {isSelected ? (
                            <CheckSquare className="w-4 h-4 text-blue-600" />
                          ) : (
                            <Square className="w-4 h-4" />
                          )}
                        </button>
                      </td>

                      {/* 通知类型与级别 */}
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="flex flex-col gap-1 items-start">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-semibold ${cat.badgeClass}`}
                          >
                            <CatIcon className="w-3 h-3 shrink-0" />
                            {cat.label}
                          </span>
                          <span className={`px-1.5 py-0.2 rounded text-[10px] font-medium ${lvl.badgeClass}`}>
                            {lvl.label}
                          </span>
                        </div>
                      </td>

                      {/* 通知标题与摘要 */}
                      <td className="py-3 px-3 max-w-[380px]">
                        <div className="flex items-center gap-1.5 mb-0.5">
                          {!item.isRead && (
                            <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0" title="未读" />
                          )}
                          <button
                            onClick={() => handleOpenDetail(item)}
                            className={`text-left font-semibold hover:text-blue-600 transition-colors cursor-pointer truncate ${
                              item.isRead ? 'text-slate-700' : 'text-slate-900'
                            }`}
                            title={item.title}
                          >
                            {item.title}
                          </button>
                        </div>
                        <p className="text-[11px] text-slate-500 line-clamp-2 leading-relaxed" title={item.content}>
                          {item.content}
                        </p>
                        {item.configuredTargetLabel && (
                          <div className="mt-1 text-[10px] text-slate-400 truncate" title={item.configuredTargetLabel}>
                            触发依据：{item.configuredTargetLabel}
                          </div>
                        )}
                      </td>

                      {/* 关联业务与状态 */}
                      <td className="py-3 px-3">
                        <div className="font-mono text-[11px] font-semibold text-slate-800">{item.sourceNo}</div>
                        {item.nodeOrPolicyName && (
                          <div className="text-[11px] text-slate-500 truncate max-w-[180px]" title={item.nodeOrPolicyName}>
                            {item.nodeOrPolicyName}
                          </div>
                        )}
                        <span className="mt-1 inline-flex items-center px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-medium">
                          业务状态：{item.sourceStatusLabel}
                        </span>
                      </td>

                      {/* 接收人 */}
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-1.5">
                          <div className="w-6 h-6 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                            <User className="w-3.5 h-3.5" />
                          </div>
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-800 truncate">{item.recipientName}</div>
                            <div className="text-[10px] text-slate-400 truncate">
                              {item.recipientRole || '系统用户'}
                              {item.recipientUsername ? ` · ${item.recipientUsername}` : ''}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* 阅读与处理状态 */}
                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        <div className="flex flex-col items-center gap-1">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                              item.isRead
                                ? 'bg-slate-100 text-slate-500'
                                : 'bg-blue-100 text-blue-700'
                            }`}
                          >
                            {item.isRead ? '已读' : '未读'}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                              item.handleStatus === 'handled'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-amber-50 text-amber-700 border border-amber-200'
                            }`}
                          >
                            {item.handleStatus === 'handled' ? '已处理' : '待处理'}
                          </span>
                        </div>
                      </td>

                      {/* 发送时间 */}
                      <td className="py-3 px-3 whitespace-nowrap font-mono text-[11px] text-slate-500">
                        {item.createdAt}
                      </td>

                      {/* 操作栏 */}
                      <td className="py-3 px-3 text-center sticky right-0 bg-white shadow-[-4px_0_8px_rgba(0,0,0,0.03)] whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            onClick={() => openNotificationTarget(item)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200/80 transition-colors cursor-pointer"
                            title={item.target.actionLabel}
                          >
                            <ExternalLink className="w-3 h-3" />
                            <span>前往处理</span>
                          </button>

                          <button
                            onClick={() => handleToggleHandled(item)}
                            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium border transition-colors cursor-pointer ${
                              item.handleStatus === 'handled'
                                ? 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                                : 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                            }`}
                            title={item.handleStatus === 'handled' ? '重开为待处理' : '标记为已处理'}
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            <span>{item.handleStatus === 'handled' ? '重开' : '已处理'}</span>
                          </button>

                          <button
                            onClick={() => handleOpenDetail(item)}
                            className="p-1.5 rounded-md text-slate-500 hover:text-blue-600 hover:bg-slate-100 transition-colors cursor-pointer"
                            title="查看通知详情"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>

                          <button
                            onClick={() => setPendingDeleteIds([item.id])}
                            className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                            title="删除通知"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 4. 通知详情与处理弹窗 */}
      {detailItem && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setDetailItem(null)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-xl overflow-hidden animate-fadeIn"
            onClick={e => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-slate-100 bg-slate-50 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-blue-600" />
                <h3 className="text-sm font-bold text-slate-800">站内通知详情与处置记录</h3>
              </div>
              <button
                onClick={() => setDetailItem(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200/70 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="flex items-center gap-2 flex-wrap">
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border font-semibold ${
                    CATEGORY_META[detailItem.category].badgeClass
                  }`}
                >
                  {CATEGORY_META[detailItem.category].label}
                </span>
                <span className={`px-2 py-0.5 rounded font-medium ${LEVEL_META[detailItem.level].badgeClass}`}>
                  {LEVEL_META[detailItem.level].label}
                </span>
                <span
                  className={`px-2 py-0.5 rounded font-semibold ${
                    detailItem.handleStatus === 'handled'
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-amber-50 text-amber-700 border border-amber-200'
                  }`}
                >
                  {detailItem.handleStatus === 'handled' ? '已闭环处理' : '待处理'}
                </span>
                <span className="ml-auto font-mono text-[11px] text-slate-400">{detailItem.createdAt}</span>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1.5">
                <div className="text-sm font-bold text-slate-900">{detailItem.title}</div>
                <p className="text-xs text-slate-600 leading-relaxed">{detailItem.content}</p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="p-2.5 rounded-lg bg-slate-50/70 border border-slate-100">
                  <div className="text-[10px] text-slate-400 mb-0.5">接收人</div>
                  <div className="font-semibold text-slate-800">
                    {detailItem.recipientName}
                    {detailItem.recipientUsername ? ` (${detailItem.recipientUsername})` : ''}
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5">{detailItem.recipientRole || '系统用户'}</div>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50/70 border border-slate-100">
                  <div className="text-[10px] text-slate-400 mb-0.5">关联单据 / 业务状态</div>
                  <div className="font-mono font-semibold text-slate-800">{detailItem.sourceNo}</div>
                  <div className="text-[10px] text-slate-500 mt-0.5">当前状态：{detailItem.sourceStatusLabel}</div>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50/70 border border-slate-100 col-span-2">
                  <div className="text-[10px] text-slate-400 mb-0.5">通知触发依据与关联区域</div>
                  <div className="text-slate-700 font-medium">
                    {detailItem.configuredTargetLabel || detailItem.nodeOrPolicyName || '-'}
                  </div>
                  {detailItem.areaOrProject && (
                    <div className="text-[10px] text-slate-500 mt-0.5">关联项目/区域：{detailItem.areaOrProject}</div>
                  )}
                </div>
              </div>

              {/* 管理员处理备注 */}
              <div className="space-y-1.5">
                <label className="block text-[11px] font-semibold text-slate-700">
                  管理员处理备注（可选）
                </label>
                <textarea
                  rows={2}
                  value={handleNoteDraft}
                  onChange={e => setHandleNoteDraft(e.target.value)}
                  placeholder="记录核查或督办说明，标记已处理时自动存档..."
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 resize-none"
                />
                {detailItem.handledAt && (
                  <div className="text-[11px] text-emerald-700">
                    最近处理：{detailItem.handledBy || '系统'} · {detailItem.handledAt}
                  </div>
                )}
              </div>
            </div>

            <div className="px-5 py-3 bg-slate-50 border-t border-slate-100 flex items-center justify-between">
              <button
                onClick={() => {
                  const target = detailItem;
                  setDetailItem(null);
                  openNotificationTarget(target);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>{detailItem.target.actionLabel}</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleToggleHandled(detailItem, handleNoteDraft.trim())}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{detailItem.handleStatus === 'handled' ? '重开待处理' : '标记为已处理'}</span>
                </button>
                <button
                  onClick={() => setDetailItem(null)}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  关闭
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 5. 管理员手动派发站内通知弹窗 */}
      {isDispatchModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setIsDispatchModalOpen(false)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden animate-fadeIn"
            onClick={e => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-slate-100 bg-slate-50 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Send className="w-4 h-4 text-blue-600" />
                <h3 className="text-sm font-bold text-slate-800">派发系统站内通知</h3>
              </div>
              <button
                onClick={() => setIsDispatchModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200/70 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitDispatch} className="p-5 space-y-3.5 text-xs">
              {dispatchError && (
                <div className="px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 font-medium">
                  {dispatchError}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">通知类型</label>
                  <select
                    value={dispatchCategory}
                    onChange={e => setDispatchCategory(e.target.value as NotificationCategory)}
                    className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white text-slate-700"
                  >
                    <option value="system_announcement">系统公告</option>
                    <option value="alarm">告警类通知（跳转告警待处理）</option>
                    <option value="permit_approval">作业票审批（跳转审批页）</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">紧急级别</label>
                  <select
                    value={dispatchLevel}
                    onChange={e => setDispatchLevel(e.target.value as NotificationLevel)}
                    className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white text-slate-700"
                  >
                    <option value="info">常规</option>
                    <option value="low">低级</option>
                    <option value="medium">中级</option>
                    <option value="high">高紧急</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  通知标题 <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={dispatchTitle}
                  onChange={e => {
                    setDispatchTitle(e.target.value);
                    setDispatchError('');
                  }}
                  placeholder="例如：关于加强密闭舱室气体检测复核的紧急安全提示"
                  className="w-full px-3 py-1.5 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  通知正文 <span className="text-rose-500">*</span>
                </label>
                <textarea
                  rows={3}
                  value={dispatchContent}
                  onChange={e => {
                    setDispatchContent(e.target.value);
                    setDispatchError('');
                  }}
                  placeholder="请输入需要送达接收人的具体站内通知内容..."
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500 resize-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1.5">接收范围</label>
                <div className="flex items-center gap-3 mb-2">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      checked={dispatchTargetMode === 'all'}
                      onChange={() => setDispatchTargetMode('all')}
                    />
                    <span>全部启用系统账号 ({systemUsers.length}人)</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      checked={dispatchTargetMode === 'selected'}
                      onChange={() => setDispatchTargetMode('selected')}
                    />
                    <span>指定接收人员</span>
                  </label>
                </div>

                {dispatchTargetMode === 'selected' && (
                  <div className="max-h-36 overflow-y-auto border border-slate-200 rounded-lg p-2 grid grid-cols-2 gap-1.5 bg-slate-50/50">
                    {systemUsers.map(u => {
                      const checked = dispatchRecipientUsernames.includes(u.userName);
                      return (
                        <label
                          key={u.userName}
                          className={`flex items-center gap-1.5 px-2 py-1 rounded border text-[11px] cursor-pointer ${
                            checked
                              ? 'bg-blue-50 border-blue-300 text-blue-800 font-semibold'
                              : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => {
                              setDispatchRecipientUsernames(prev =>
                                checked ? prev.filter(x => x !== u.userName) : [...prev, u.userName]
                              );
                              setDispatchError('');
                            }}
                          />
                          <span className="truncate">{u.nickName || u.name || u.userName}</span>
                          <span className="text-[10px] text-slate-400 truncate">({u.role})</span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsDispatchModalOpen(false)}
                  className="px-3.5 py-1.5 rounded-lg text-xs font-medium bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>确认派发</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 6. 删除确认弹窗 */}
      {pendingDeleteIds && pendingDeleteIds.length > 0 && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPendingDeleteIds(null)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-sm p-5 animate-fadeIn"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center gap-2.5 text-rose-600 mb-2">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h3 className="text-sm font-bold text-slate-900">确认删除系统通知</h3>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed mb-4">
              确定要删除选中的 <span className="font-bold text-rose-600">{pendingDeleteIds.length}</span> 条站内通知记录吗？删除后将从对应接收人的通知列表中移除。
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                onClick={() => setPendingDeleteIds(null)}
                className="px-3.5 py-1.5 rounded-lg text-xs font-medium bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                取消
              </button>
              <button
                onClick={handleConfirmDelete}
                className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white cursor-pointer"
              >
                确认删除
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
