import React, { useState, useRef, useEffect } from 'react';
import { 
  Bell, 
  Settings, 
  User, 
  ChevronDown, 
  LogOut, 
  ShieldCheck, 
  KeyRound, 
  FileText, 
  CheckCircle2, 
  HelpCircle,
  Sparkles,
  Layers,
  Smartphone,
  Tv,
  X,
  AlertTriangle,
  FileSignature,
  Megaphone,
  ArrowRight,
  CheckCheck,
  Inbox
} from 'lucide-react';
import { APP_EVENTS, SessionUserDetail, emitAppEvent, onAppEvents } from '@/src/lib/eventBus';
import { resolveSessionIdentity } from '@/src/data/userPersonnelLink';
import { PERMIT_APPROVAL_ROLE_OPTIONS, getEffectiveMenuPermissions } from '@/src/data/userManagementData';
import {
  SystemNotificationItem,
  NotificationCategory,
  getNotificationsForUser,
  markAllNotificationsReadForUser,
  openNotificationTarget
} from '@/src/data/notificationData';

interface HeaderProps {
  title: string;
  currentUser?: Partial<SessionUserDetail> | null;
  onLogout?: () => void;
}

export function Header({ title, currentUser, onLogout }: HeaderProps) {
  const identity = resolveSessionIdentity(currentUser);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [isNotificationOpen, setIsNotificationOpen] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [notifCategoryFilter, setNotifCategoryFilter] = useState<'all' | NotificationCategory>('all');
  const [notifications, setNotifications] = useState<SystemNotificationItem[]>(() =>
    getNotificationsForUser(currentUser)
  );
  
  const userMenuRef = useRef<HTMLDivElement>(null);
  const notifMenuRef = useRef<HTMLDivElement>(null);

  const canManageAllNotifications = getEffectiveMenuPermissions(currentUser).includes('system_notifications');

  // 实时订阅站内通知及上游业务事件变化
  useEffect(() => {
    const refresh = () => {
      setNotifications(getNotificationsForUser(currentUser));
    };
    refresh();
    return onAppEvents(
      [
        APP_EVENTS.NOTIFICATIONS_UPDATED,
        APP_EVENTS.ALARM_RECORDS_UPDATED,
        APP_EVENTS.ALARM_RULES_UPDATED,
        APP_EVENTS.CONFINED_PERMIT_CHANGED,
        APP_EVENTS.SESSION_PERMISSIONS_UPDATED
      ],
      refresh
    );
  }, [currentUser]);

  const unreadCount = notifications.filter(n => !n.isRead).length;
  const alarmUnreadCount = notifications.filter(n => !n.isRead && n.category === 'alarm').length;
  const permitUnreadCount = notifications.filter(n => !n.isRead && n.category === 'permit_approval').length;

  const visibleNotifications =
    notifCategoryFilter === 'all'
      ? notifications
      : notifications.filter(n => n.category === notifCategoryFilter);

  // 点击外部自动关闭下拉菜单
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(event.target as Node)) {
        setIsUserMenuOpen(false);
      }
      if (notifMenuRef.current && !notifMenuRef.current.contains(event.target as Node)) {
        setIsNotificationOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const triggerToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
    }, 3000);
  };

  return (
    <header className="h-14 border-b border-slate-200 flex items-center justify-between px-6 bg-white/95 backdrop-blur-md relative z-30 shrink-0 select-none shadow-2xs">
      
      {/* 操作提示 Toast */}
      {toastMessage && (
        <div className="absolute top-16 right-6 bg-slate-900 text-white px-4 py-2 rounded-xl text-xs flex items-center gap-2 shadow-xl border border-slate-700 z-50 animate-fadeIn">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* 左侧：页面标题与当前系统导航位置 */}
      <div className="flex items-center gap-3">
        <h2 className="text-sm font-bold text-slate-800 tracking-wide uppercase border-l-3 border-blue-600 pl-2.5 flex items-center gap-2">
          <span>{title}</span>
        </h2>
        <span className="text-[11px] text-slate-400 hidden md:inline-block">
          | 智慧船厂综合管控平台
        </span>
      </div>

      {/* 右侧：功能搜索、通知、设置及【账号登录信息】 */}
      <div className="flex items-center gap-3">
        


        {/* 移动端入口快捷按钮 */}
        <button
          onClick={() => {
            emitAppEvent(APP_EVENTS.NAVIGATE_MOBILE_ALARM, { alarmId: 'ALM-20260906-001' });
          }}
          className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-lg text-xs font-semibold border border-blue-200 transition-colors cursor-pointer"
          title="移动端"
        >
          <Smartphone className="w-3.5 h-3.5 text-blue-600" />
          <span>移动端</span>
        </button>

        {/* 隐藏顶部大屏监控按钮 (对应页面与功能保留以备后期使用) */}
        {/* 
        <button
          onClick={() => {
            window.dispatchEvent(new CustomEvent('navigate_view', { detail: { view: 'workface_screen' } }));
          }}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-gradient-to-r from-slate-900 via-indigo-950 to-blue-900 hover:from-slate-800 hover:to-blue-800 text-cyan-300 rounded-lg text-xs font-bold border border-cyan-800/80 shadow-sm transition-all cursor-pointer active:scale-95 group"
          title="进入作业面大屏安全监控系统 (public/yxkj-v8.html)"
        >
          <Tv className="w-3.5 h-3.5 text-cyan-400 group-hover:scale-110 transition-transform animate-pulse" />
          <span className="text-white">大屏监控</span>
          <span className="w-1.5 h-1.5 rounded-full bg-cyan-400"></span>
        </button>
        */}

        {/* 消息通知中心 */}
        <div className="relative" ref={notifMenuRef}>
          <button 
            onClick={() => {
              setIsNotificationOpen(!isNotificationOpen);
              setIsUserMenuOpen(false);
            }}
            className="relative p-2 text-slate-500 hover:text-blue-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
            title={`系统通知（${unreadCount}条未读）`}
          >
            <Bell className="w-4 h-4" />
            {unreadCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 bg-rose-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center ring-2 ring-white shadow-xs">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </button>

          {/* 通知弹层 */}
          {isNotificationOpen && (
            <div className="absolute right-0 top-full mt-2 w-[380px] bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden z-50 animate-fadeIn">
              {/* 顶部标题与全部已读 */}
              <div className="px-3.5 py-2.5 bg-slate-50/80 border-b border-slate-100 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-slate-800">站内系统通知</span>
                  <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full ${
                    unreadCount > 0 ? 'bg-rose-100 text-rose-700' : 'bg-slate-200 text-slate-600'
                  }`}>
                    {unreadCount} 条未读
                  </span>
                </div>
                <button 
                  onClick={() => {
                    if (unreadCount === 0) {
                      triggerToast('当前暂无未读通知');
                      return;
                    }
                    markAllNotificationsReadForUser(currentUser);
                    setNotifications(getNotificationsForUser(currentUser));
                    triggerToast('已将您的全部站内通知标记为已读');
                  }}
                  className="inline-flex items-center gap-1 text-[11px] text-blue-600 hover:text-blue-700 font-medium cursor-pointer disabled:opacity-40"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  全部已读
                </button>
              </div>

              {/* 分类快捷页签 */}
              <div className="px-3 py-2 border-b border-slate-100 flex items-center gap-1.5 bg-white">
                <button
                  onClick={() => setNotifCategoryFilter('all')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                    notifCategoryFilter === 'all'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  全部 ({notifications.length})
                </button>
                <button
                  onClick={() => setNotifCategoryFilter('alarm')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer flex items-center gap-1 ${
                    notifCategoryFilter === 'alarm'
                      ? 'bg-rose-600 text-white'
                      : 'text-slate-600 hover:bg-rose-50 hover:text-rose-700'
                  }`}
                >
                  <span>告警类</span>
                  {alarmUnreadCount > 0 && (
                    <span className={`px-1 rounded text-[10px] font-bold ${
                      notifCategoryFilter === 'alarm' ? 'bg-white/20 text-white' : 'bg-rose-100 text-rose-700'
                    }`}>
                      {alarmUnreadCount}
                    </span>
                  )}
                </button>
                <button
                  onClick={() => setNotifCategoryFilter('permit_approval')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer flex items-center gap-1 ${
                    notifCategoryFilter === 'permit_approval'
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-600 hover:bg-blue-50 hover:text-blue-700'
                  }`}
                >
                  <span>作业票审批</span>
                  {permitUnreadCount > 0 && (
                    <span className={`px-1 rounded text-[10px] font-bold ${
                      notifCategoryFilter === 'permit_approval' ? 'bg-white/20 text-white' : 'bg-blue-100 text-blue-700'
                    }`}>
                      {permitUnreadCount}
                    </span>
                  )}
                </button>
              </div>

              {/* 通知列表 */}
              <div className="p-2.5 space-y-2 max-h-80 overflow-y-auto">
                {visibleNotifications.length === 0 ? (
                  <div className="py-10 flex flex-col items-center justify-center text-slate-400 gap-1.5">
                    <Inbox className="w-7 h-7 text-slate-300" />
                    <span className="text-xs">暂无相关站内通知信息</span>
                  </div>
                ) : (
                  visibleNotifications.slice(0, 15).map(item => {
                    const isAlarm = item.category === 'alarm';
                    const isPermit = item.category === 'permit_approval';
                    return (
                      <div
                        key={item.id}
                        onClick={() => {
                          setIsNotificationOpen(false);
                          openNotificationTarget(item);
                        }}
                        className={`p-2.5 rounded-xl border text-xs transition-all cursor-pointer group ${
                          !item.isRead
                            ? isAlarm
                              ? 'bg-rose-50/70 border-rose-200/80 hover:border-rose-300'
                              : isPermit
                                ? 'bg-blue-50/70 border-blue-200/80 hover:border-blue-300'
                                : 'bg-amber-50/60 border-amber-200/80 hover:border-amber-300'
                            : 'bg-slate-50/60 border-slate-100 hover:bg-slate-100/70 hover:border-slate-200'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2 mb-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            {!item.isRead && (
                              <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                isAlarm ? 'bg-rose-500' : isPermit ? 'bg-blue-600' : 'bg-amber-500'
                              }`} />
                            )}
                            {isAlarm ? (
                              <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                            ) : isPermit ? (
                              <FileSignature className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                            ) : (
                              <Megaphone className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                            )}
                            <span className={`font-semibold truncate ${
                              item.isRead ? 'text-slate-700' : 'text-slate-900'
                            }`} title={item.title}>
                              {item.title}
                            </span>
                          </div>
                          <span className="text-[10px] text-slate-400 font-mono shrink-0">
                            {(item.createdAt || '').slice(5, 16)}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600 line-clamp-2 leading-relaxed pl-3">
                          {item.content}
                        </p>
                        <div className="mt-1.5 pl-3 flex items-center justify-between text-[10px]">
                          <span className={`px-1.5 py-0.5 rounded font-medium ${
                            item.handleStatus === 'handled'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/70'
                              : 'bg-amber-50 text-amber-700 border border-amber-200/70'
                          }`}>
                            {item.sourceStatusLabel} · {item.handleStatus === 'handled' ? '已闭环' : '待处理'}
                          </span>
                          <span className="text-blue-600 font-medium inline-flex items-center gap-0.5 group-hover:translate-x-0.5 transition-transform">
                            {item.target.actionLabel}
                            <ArrowRight className="w-3 h-3" />
                          </span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* 底部系统管理员通知管理快捷入口 */}
              {canManageAllNotifications && (
                <div className="px-3 py-2 bg-slate-50 border-t border-slate-100 flex items-center justify-between">
                  <span className="text-[10px] text-slate-500">系统管理员可统一管控全厂站内通知</span>
                  <button
                    onClick={() => {
                      setIsNotificationOpen(false);
                      emitAppEvent(APP_EVENTS.NAVIGATE_VIEW, { view: 'system_notifications' });
                    }}
                    className="text-[11px] font-semibold text-blue-600 hover:text-blue-700 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span>进入系统通知管理</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* 帮助中心按钮 */}
        <button 
          onClick={() => triggerToast('已打开智慧船厂操作指南与技术手册')}
          className="p-2 text-slate-500 hover:text-blue-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
          title="帮助手册"
        >
          <HelpCircle className="w-4 h-4" />
        </button>

        {/* 垂直分割线 */}
        <div className="h-5 w-px bg-slate-200 mx-1"></div>

        {/* 核心需求：右上角账号登录信息（头像与名称展示） */}
        <div className="relative" ref={userMenuRef}>
          <button 
            onClick={() => {
              setIsUserMenuOpen(!isUserMenuOpen);
              setIsNotificationOpen(false);
            }}
            className="flex items-center gap-2.5 pl-1.5 pr-2.5 py-1 rounded-xl hover:bg-slate-100/90 transition-all border border-transparent hover:border-slate-200 cursor-pointer group"
            title="点击查看账号信息"
          >
            {/* 头像区域（带在线状态绿点） */}
            <div className="relative shrink-0">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-blue-600 via-indigo-600 to-cyan-500 text-white font-bold text-xs flex items-center justify-center shadow-md shadow-blue-500/20 group-hover:scale-105 transition-transform">
                <span>{identity.displayName.slice(0, 1) || '管'}</span>
              </div>
              <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 bg-emerald-500 rounded-full border-2 border-white shadow-2xs"></span>
            </div>

            {/* 名称与角色展示 */}
            <div className="text-left hidden sm:block">
              <div className="text-xs font-bold text-slate-800 leading-tight group-hover:text-blue-600 transition-colors flex items-center gap-1">
                <span>{identity.displayName}</span>
                {identity.empCode && (
                  <span className="text-[10px] font-mono font-normal text-slate-400">
                    {identity.empCode}
                  </span>
                )}
              </div>
              <div className="text-[10px] text-slate-400 leading-tight font-medium">
                {identity.role}
              </div>
            </div>

            {/* 下拉小箭头 */}
            <ChevronDown className={`w-3.5 h-3.5 text-slate-400 group-hover:text-slate-600 transition-transform duration-200 ${isUserMenuOpen ? 'rotate-180 text-blue-600' : ''}`} />
          </button>

          {/* 用户信息与操作下拉菜单 */}
          {isUserMenuOpen && (
            <div className="absolute right-0 top-full mt-2 w-64 bg-white border border-slate-200 rounded-2xl shadow-2xl p-2 z-50 animate-fadeIn text-slate-700">
              
              {/* 用户信息卡片头部 */}
              <div className="p-3 bg-gradient-to-br from-slate-50 to-blue-50/40 rounded-xl border border-slate-100 mb-1.5">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-blue-600 to-cyan-500 text-white font-bold text-sm flex items-center justify-center shadow-sm">
                    <span>{currentUser?.role?.[0] || '管'}</span>
                  </div>
                  <div className="overflow-hidden">
                    <h4 className="text-xs font-bold text-slate-800 truncate">{currentUser?.name || '系统管理员'}</h4>
                    <p className="text-[11px] text-slate-500 font-mono truncate">{currentUser?.username || 'admin'}@shipyard.cn</p>
                    <div className="inline-flex items-center gap-1 mt-1 bg-blue-100/70 text-blue-700 text-[10px] px-1.5 py-0.2 rounded font-medium">
                      <ShieldCheck className="w-3 h-3 text-blue-600" />
                      <span>{currentUser?.role || '总控中心 · 最高权限'}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* 菜单列表 */}
              <div className="space-y-0.5 text-xs">
                <button 
                  onClick={() => {
                    setIsUserMenuOpen(false);
                    setShowProfileModal(true);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-slate-700 hover:text-blue-600 hover:bg-blue-50/60 rounded-xl transition-colors text-left"
                >
                  <User className="w-4 h-4 text-slate-400" />
                  <span>个人中心</span>
                </button>

                <button 
                  onClick={() => {
                    setIsUserMenuOpen(false);
                    triggerToast('已进入系统安全策略与鉴权配置');
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-slate-700 hover:text-blue-600 hover:bg-blue-50/60 rounded-xl transition-colors text-left"
                >
                  <KeyRound className="w-4 h-4 text-slate-400" />
                  <span>修改登录密码</span>
                </button>

                <button 
                  onClick={() => {
                    setIsUserMenuOpen(false);
                    triggerToast('已为您调取近期系统操作审计日志');
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-slate-700 hover:text-blue-600 hover:bg-blue-50/60 rounded-xl transition-colors text-left"
                >
                  <FileText className="w-4 h-4 text-slate-400" />
                  <span>操作日志与审计</span>
                </button>
              </div>

              {/* 分割线与退出登录 */}
              <div className="my-1 border-t border-slate-100"></div>

              <button 
                onClick={() => {
                  setIsUserMenuOpen(false);
                  if (onLogout) {
                    onLogout();
                  } else {
                    triggerToast('已安全退出当前会话');
                  }
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 text-rose-600 hover:bg-rose-50 rounded-xl transition-colors text-left text-xs font-semibold cursor-pointer"
              >
                <LogOut className="w-4 h-4 text-rose-500" />
                <span>退出登录</span>
              </button>
            </div>
          )}
        </div>

      </div>

      {/* 个人中心信息弹窗 */}
      {showProfileModal && (
        <div 
          onClick={() => setShowProfileModal(false)}
          className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-fadeIn"
        >
          <div 
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 border border-slate-200 text-slate-700"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600">
                  <User className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-800">账号登录信息详情</h3>
                  <p className="text-[11px] text-slate-400">查看当前登录操作员身份与权限</p>
                </div>
              </div>
              <button 
                onClick={() => setShowProfileModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs mb-5">
              <div className="flex justify-between py-2 border-b border-slate-100">
                <span className="text-slate-400">实名姓名 / 账号</span>
                <span className="font-bold text-slate-800">
                  {identity.displayName} <span className="font-mono font-normal text-slate-500">({identity.username})</span>
                </span>
              </div>
              <div className="flex justify-between py-2 border-b border-slate-100">
                <span className="text-slate-400">关联人员工号</span>
                <span className="font-mono text-slate-800 font-bold">
                  {identity.isLinked ? (identity.empCode || identity.empId) : '未关联人员档案'}
                </span>
              </div>
              <div className="flex justify-between py-2 border-b border-slate-100">
                <span className="text-slate-400">所属部门 / 岗位</span>
                <span className="text-slate-800 font-medium">
                  {identity.deptName || '未配置'}{identity.postName ? ` · ${identity.postName}` : ''}
                </span>
              </div>
              <div className="flex justify-between py-2 border-b border-slate-100">
                <span className="text-slate-400">系统角色</span>
                <span className="text-blue-600 font-semibold bg-blue-50 px-2 py-0.5 rounded-full border border-blue-100">
                  {identity.role}
                </span>
              </div>
              <div className="flex justify-between py-2 border-b border-slate-100">
                <span className="text-slate-400">审批权限</span>
                <span className="text-slate-700 font-medium text-right max-w-[230px]">
                  {!identity.isLinked
                    ? '未关联人员（暂不可审批）'
                    : identity.permitApprovalRoles.length > 0
                      ? identity.permitApprovalRoles
                          .map(r => PERMIT_APPROVAL_ROLE_OPTIONS.find(o => o.id === r)?.shortLabel || r)
                          .join('、')
                      : '未配置审批权限'}
                </span>
              </div>
            </div>

            <div className="flex justify-end">
              <button 
                onClick={() => setShowProfileModal(false)}
                className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-colors shadow-sm shadow-blue-500/20"
              >
                我知道了
              </button>
            </div>
          </div>
        </div>
      )}

    </header>
  );
}

