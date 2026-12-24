import React, { useState, useEffect, useCallback, Suspense, lazy } from 'react';
import { Sidebar } from './Sidebar';
import { Header } from './Header';
import { ViewType } from '@/src/types';
import { getEffectiveDefaultView, getEffectiveMenuPermissions } from '@/src/data/userManagementData';
import { APP_EVENTS, SessionUserDetail, onAppEvent } from '@/src/lib/eventBus';
import {
  parseRouteFromLocation,
  syncViewToUrl,
  subscribeRoutePopState,
  RouteQueryExtras,
} from '@/src/lib/router';
import { initNotificationSyncBridge } from '@/src/data/notificationData';

// 视图级路由按需懒加载，显著降低首屏主包体积
const Dashboard = lazy(() => import('../views/Dashboard').then((m) => ({ default: m.Dashboard })));
const ProjectOverviewDashboard = lazy(() =>
  import('../views/ProjectOverviewDashboard').then((m) => ({ default: m.ProjectOverviewDashboard }))
);
const ProjectManagement = lazy(() =>
  import('../views/ProjectManagement').then((m) => ({ default: m.ProjectManagement }))
);
const PersonnelTracking = lazy(() =>
  import('../views/PersonnelTracking').then((m) => ({ default: m.PersonnelTracking }))
);
const ElectronicFence = lazy(() =>
  import('../views/ElectronicFence').then((m) => ({ default: m.ElectronicFence }))
);
const AlarmConfig = lazy(() => import('../views/AlarmConfig').then((m) => ({ default: m.AlarmConfig })));
const AlarmDisposalView = lazy(() =>
  import('../views/AlarmDisposalView').then((m) => ({ default: m.AlarmDisposalView }))
);
const AlarmAnalyticsDashboard = lazy(() =>
  import('../views/alarm/AlarmAnalyticsDashboard').then((m) => ({ default: m.AlarmAnalyticsDashboard }))
);
const DeviceManagement = lazy(() =>
  import('../views/DeviceManagement').then((m) => ({ default: m.DeviceManagement }))
);
const ShipModelManagement = lazy(() =>
  import('../views/ShipModelManagement').then((m) => ({ default: m.ShipModelManagement }))
);
const PersonnelManagement = lazy(() =>
  import('../views/PersonnelManagement').then((m) => ({ default: m.PersonnelManagement }))
);
const UserManagement = lazy(() =>
  import('../views/UserManagement').then((m) => ({ default: m.UserManagement }))
);
const TeamManagement = lazy(() =>
  import('../views/TeamManagement').then((m) => ({ default: m.TeamManagement }))
);
const TagManagement = lazy(() =>
  import('../views/TagManagement').then((m) => ({ default: m.TagManagement }))
);
const OvertimeManagement = lazy(() =>
  import('../views/OvertimeManagement').then((m) => ({ default: m.OvertimeManagement }))
);
const WorkfaceManagement = lazy(() =>
  import('../views/workface/WorkfaceManagement').then((m) => ({ default: m.WorkfaceManagement }))
);
const WorkfaceMonitorAnalytics = lazy(() =>
  import('../views/workface/WorkfaceMonitorAnalytics').then((m) => ({ default: m.WorkfaceMonitorAnalytics }))
);
const WorkfaceScreenView = lazy(() =>
  import('../views/workface/WorkfaceScreenView').then((m) => ({ default: m.WorkfaceScreenView }))
);
const JobManagement = lazy(() =>
  import('../views/job/JobManagement').then((m) => ({ default: m.JobManagement }))
);
const JobApprovalView = lazy(() =>
  import('../views/job/JobApprovalView').then((m) => ({ default: m.JobApprovalView }))
);
const GasDetectionManagement = lazy(() =>
  import('../views/job/GasDetectionManagement').then((m) => ({ default: m.GasDetectionManagement }))
);
const ExhibitionDashboardView = lazy(() =>
  import('../views/exhibition/ExhibitionDashboardView').then((m) => ({ default: m.ExhibitionDashboardView }))
);
const FullScreenAlarmMonitor = lazy(() =>
  import('../views/fullscreen/FullScreenAlarmMonitor').then((m) => ({ default: m.FullScreenAlarmMonitor }))
);
const SystemNotificationManagement = lazy(() =>
  import('../views/SystemNotificationManagement').then((m) => ({ default: m.SystemNotificationManagement }))
);

function ViewLoadingFallback({ dark = false }: { dark?: boolean }) {
  return (
    <div
      className={
        dark
          ? 'w-screen h-screen bg-slate-950 text-slate-300 flex flex-col items-center justify-center gap-3'
          : 'w-full h-full min-h-[320px] flex flex-col items-center justify-center gap-3 text-slate-500'
      }
    >
      <div className="w-7 h-7 rounded-full border-2 border-blue-500/30 border-t-blue-600 animate-spin" />
      <span className="text-xs tracking-wide">正在加载模块...</span>
    </div>
  );
}

interface LayoutProps {
  currentUser?: SessionUserDetail;
  onLogout?: () => void;
}

export function Layout({ currentUser, onLogout }: LayoutProps = {}) {
  // 初始化时优先解析浏览器 URL 路径与查询参数（受当前用户菜单权限校验约束），实现刷新保持与深链接直达
  const initialRoute = parseRouteFromLocation();

  const [currentView, setCurrentView] = useState<ViewType>(() => {
    const allowed = getEffectiveMenuPermissions(currentUser);
    if (initialRoute.view && allowed.includes(initialRoute.view)) {
      return initialRoute.view;
    }
    return getEffectiveDefaultView(currentUser);
  });
  const [previousView, setPreviousView] = useState<ViewType>('dashboard');

  const [personnelNavState, setPersonnelNavState] = useState<{ personId?: string; autoPlay?: boolean; fromDashboard?: boolean } | null>(() =>
    initialRoute.extras.personId || initialRoute.extras.autoPlay
      ? {
          personId: initialRoute.extras.personId,
          autoPlay: initialRoute.extras.autoPlay,
          fromDashboard: false,
        }
      : null
  );
  const [dashboardNavState, setDashboardNavState] = useState<{ projectId?: string; viewScope?: 'yard' | 'project' } | null>(() =>
    initialRoute.extras.projectId || initialRoute.extras.viewScope
      ? {
          projectId: initialRoute.extras.projectId,
          viewScope: initialRoute.extras.viewScope || (initialRoute.extras.projectId ? 'project' : undefined),
        }
      : null
  );
  const [alarmNavState, setAlarmNavState] = useState<{ filterType?: string; alarmId?: string } | null>(() =>
    initialRoute.extras.filterType || initialRoute.extras.alarmId
      ? { filterType: initialRoute.extras.filterType, alarmId: initialRoute.extras.alarmId }
      : null
  );
  const [jobNavState, setJobNavState] = useState<{
    permitStatus?: string;
    permitId?: string;
    approvalTab?: 'pending' | 'my_approved' | 'cc_me';
  } | null>(() =>
    initialRoute.extras.permitStatus || initialRoute.extras.permitId || initialRoute.extras.approvalTab
      ? {
          permitStatus: initialRoute.extras.permitStatus,
          permitId: initialRoute.extras.permitId,
          approvalTab: initialRoute.extras.approvalTab,
        }
      : null
  );
  const [selectedEmpForUserCreation, setSelectedEmpForUserCreation] = useState<string | undefined>(undefined);
  const [targetDeptIdForPersonnel, setTargetDeptIdForPersonnel] = useState<string | undefined>(undefined);

  // 指挥中心大屏全屏监控模式状态
  const [isFullScreenMonitor, setIsFullScreenMonitor] = useState<boolean>(false);

  // 启动告警/作业票 -> 系统站内通知自动同步桥接
  useEffect(() => {
    initNotificationSyncBridge();
  }, []);

  // 权限守卫：当前用户权限变化时，若当前视图无权访问则回退至默认视图并替换 URL
  useEffect(() => {
    const allowed = getEffectiveMenuPermissions(currentUser);
    if (!allowed.includes(currentView)) {
      const fallback = getEffectiveDefaultView(currentUser);
      setCurrentView(fallback);
      syncViewToUrl(fallback, undefined, { replace: true });
    } else {
      syncViewToUrl(
        currentView,
        {
          projectId: dashboardNavState?.projectId,
          viewScope: dashboardNavState?.viewScope,
          personId: personnelNavState?.personId,
          autoPlay: personnelNavState?.autoPlay,
          filterType: alarmNavState?.filterType,
          alarmId: alarmNavState?.alarmId,
          permitStatus: jobNavState?.permitStatus,
          permitId: jobNavState?.permitId,
          approvalTab: jobNavState?.approvalTab,
        },
        { replace: true }
      );
    }
  }, [currentUser, currentView]);

  // 监听浏览器前进/后退（popstate），同步视图与 URL 查询参数
  useEffect(() => {
    return subscribeRoutePopState(({ view, extras }) => {
      if (!view) return;
      const allowed = getEffectiveMenuPermissions(currentUser);
      if (!allowed.includes(view)) return;
      if (view === 'personnel' || view === 'personnel_track') {
        setPersonnelNavState(
          extras.personId || extras.autoPlay
            ? { personId: extras.personId, autoPlay: extras.autoPlay, fromDashboard: false }
            : null
        );
      }
      if (view === 'dashboard') {
        setDashboardNavState(
          extras.projectId || extras.viewScope
            ? { projectId: extras.projectId, viewScope: extras.viewScope }
            : null
        );
      }
      if (view === 'alarm_records') {
        setAlarmNavState(
          extras.filterType || extras.alarmId
            ? { filterType: extras.filterType, alarmId: extras.alarmId }
            : null
        );
      }
      if (view === 'job_permits' || view === 'job_mgmt' || view === 'job_approval') {
        setJobNavState(
          extras.permitStatus || extras.permitId || extras.approvalTab
            ? {
                permitStatus: extras.permitStatus,
                permitId: extras.permitId,
                approvalTab: extras.approvalTab,
              }
            : null
        );
      }
      setCurrentView(view);
    });
  }, [currentUser]);

  useEffect(() => {
    return onAppEvent(APP_EVENTS.TOGGLE_FULLSCREEN_MONITOR, () => {
      setIsFullScreenMonitor((prev) => !prev);
    });
  }, []);

  const handleNavigate = useCallback(
    (view: ViewType, extra?: RouteQueryExtras) => {
      if (typeof view !== 'string') return;
      setCurrentView((prevView) => {
        if (view === 'workface_screen' && prevView !== 'workface_screen') {
          setPreviousView(prevView);
        }
        return view;
      });
      if ((view === 'personnel' || view === 'personnel_track') && extra) {
        setPersonnelNavState({
          personId: extra.personId,
          autoPlay: extra.autoPlay,
          fromDashboard: extra.fromDashboard ?? false,
        });
      }
      if (view === 'dashboard' && extra) {
        setDashboardNavState({
          projectId: extra.projectId,
          viewScope: extra.viewScope || (extra.projectId ? 'project' : undefined),
        });
      }
      if (view === 'alarm_records') {
        setAlarmNavState(
          extra?.filterType || extra?.alarmId
            ? { filterType: extra.filterType, alarmId: extra.alarmId }
            : null
        );
      }
      if (view === 'job_permits' || view === 'job_mgmt' || view === 'job_approval') {
        setJobNavState(
          extra?.permitStatus || extra?.permitId || extra?.approvalTab
            ? {
                permitStatus: extra.permitStatus,
                permitId: extra.permitId,
                approvalTab: extra.approvalTab,
              }
            : null
        );
      }
      syncViewToUrl(view, extra);
    },
    []
  );

  useEffect(() => {
    return onAppEvent(APP_EVENTS.NAVIGATE_VIEW, (detail) => {
      if (detail?.view) {
        handleNavigate(detail.view, {
          personId: detail.personId,
          autoPlay: detail.autoPlay,
          fromDashboard: detail.fromDashboard,
          projectId: detail.projectId,
          viewScope: detail.viewScope,
          filterType: detail.filterType,
          alarmId: detail.alarmId,
          permitStatus: detail.permitStatus,
          permitId: detail.permitId,
          approvalTab: detail.approvalTab,
        });
      }
    });
  }, [handleNavigate]);

  const handleSidebarChangeView = (view: ViewType) => {
    if (view === 'workface_screen' && currentView !== 'workface_screen') {
      setPreviousView(currentView);
    }
    if (view === 'personnel' || view === 'personnel_track') {
      setPersonnelNavState((prev) => (prev ? { ...prev, fromDashboard: false } : null));
    }
    if (view === 'alarm_records') {
      setAlarmNavState(null);
    }
    if (view === 'job_permits' || view === 'job_mgmt' || view === 'job_approval') {
      setJobNavState(null);
    }
    if (view === 'dashboard') {
      setDashboardNavState(null);
    }
    setCurrentView(view);
    syncViewToUrl(view);
  };

  const renderView = () => {
    switch (currentView) {
      case 'dashboard':
        return (
          <Dashboard
            onExit={() => handleNavigate('projects')}
            onNavigate={handleNavigate}
            initialProjectId={dashboardNavState?.projectId}
            initialViewScope={dashboardNavState?.viewScope}
            currentUser={currentUser}
            onLogout={onLogout}
          />
        );
      case 'project_overview':
        return <ProjectOverviewDashboard onNavigate={handleNavigate} />;
      case 'projects':
        return <ProjectManagement />;
      case 'models':
        return <ShipModelManagement />;
      case 'personnel':
        return (
          <PersonnelTracking
            initialMode="position"
            initialPersonId={personnelNavState?.personId}
            initialAutoPlay={false}
            focusOnlySelected={Boolean(personnelNavState?.fromDashboard)}
          />
        );
      case 'personnel_track':
        return (
          <PersonnelTracking
            initialMode="track"
            initialPersonId={personnelNavState?.personId}
            initialAutoPlay={personnelNavState?.autoPlay ?? false}
            focusOnlySelected={Boolean(personnelNavState?.fromDashboard)}
          />
        );
      case 'personnel_mgmt':
        return (
          <PersonnelManagement
            targetDeptId={targetDeptIdForPersonnel}
            onNavigateToTeams={() => handleNavigate('team_mgmt')}
          />
        );
      case 'overtime':
        return <OvertimeManagement onChangeView={(view) => handleNavigate(view)} />;
      case 'team_mgmt':
        return (
          <TeamManagement
            onNavigateToPersonnel={(deptId) => {
              setTargetDeptIdForPersonnel(deptId);
              handleNavigate('personnel_mgmt');
            }}
          />
        );
      case 'tags':
        return <TagManagement onNavigateToPersonnel={() => handleNavigate('personnel_mgmt')} />;
      case 'user_mgmt':
        return (
          <UserManagement
            onNavigateToPersonnel={() => handleNavigate('personnel_mgmt')}
            onNavigateToTeams={() => handleNavigate('team_mgmt')}
            targetEmpId={selectedEmpForUserCreation}
            onConsumeTargetEmpId={() => setSelectedEmpForUserCreation(undefined)}
          />
        );
      case 'fence':
        return <ElectronicFence />;
      case 'alarm_analysis':
        return (
          <AlarmAnalyticsDashboard
            onNavigateToRules={() => handleNavigate('alarms')}
            onNavigateToRecords={(filterType) => handleNavigate('alarm_records', { filterType })}
          />
        );
      case 'alarms':
        return <AlarmConfig initialTab="rules" />;
      case 'alarm_records':
        return (
          <AlarmDisposalView
            onNavigate={handleNavigate}
            initialFilterType={alarmNavState?.filterType}
            targetAlarmId={alarmNavState?.alarmId}
          />
        );
      case 'devices':
        return <DeviceManagement />;
      case 'workface_screen':
        return (
          <WorkfaceScreenView
            onNavigateToConfig={() => handleNavigate('workface_config')}
            onNavigateToMonitor={() => handleNavigate('workface_monitor')}
          />
        );
      case 'workface_monitor':
        return (
          <WorkfaceMonitorAnalytics
            onNavigateToTracking={(personId) => handleNavigate('personnel', { personId })}
            onNavigateToConfig={() => handleNavigate('workface_config')}
          />
        );
      case 'workface_config':
      case 'workface':
        return (
          <WorkfaceManagement
            onNavigateToTracking={(personId) => handleNavigate('personnel', { personId })}
            onNavigateToMonitor={() => handleNavigate('workface_monitor')}
            onNavigateToScreen={() => handleNavigate('workface_screen')}
          />
        );
      case 'job_mgmt':
      case 'job_permits':
      case 'job_tasks':
        return (
          <JobManagement
            initialTab={currentView === 'job_tasks' ? 'confined_spaces' : 'permits'}
            initialPermitStatus={jobNavState?.permitStatus}
            targetPermitId={jobNavState?.permitId}
            currentUser={currentUser}
            onNavigate={handleNavigate}
            onNavigateToTracking={(personId) => handleNavigate('personnel', { personId })}
            onNavigateToArea={() => handleNavigate('workface_config')}
          />
        );
      case 'gas_detection':
      case 'job_ledger':
        return <GasDetectionManagement currentUser={currentUser} onNavigate={handleNavigate} />;
      case 'job_approval':
        return (
          <JobApprovalView
            currentUser={currentUser}
            onNavigate={handleNavigate}
            initialApprovalTab={jobNavState?.approvalTab}
            targetPermitId={jobNavState?.permitId}
          />
        );
      case 'system_notifications':
        return <SystemNotificationManagement currentUser={currentUser} />;
      default:
        return <Dashboard currentUser={currentUser} onLogout={onLogout} />;
    }
  };

  const getViewTitle = () => {
    switch (currentView) {
      case 'dashboard': return '驾驶舱';
      case 'project_overview': return '建造总览';
      case 'projects': return '船舶项目';
      case 'job_mgmt': return '作业票管理';
      case 'job_permits': return '作业票管理';
      case 'gas_detection': return '气体检测管理';
      case 'job_approval': return '作业票审批';
      case 'job_tasks': return '关联有限空间作业面';
      case 'job_ledger': return '气体检测管理';
      case 'personnel_mgmt': return '人员管理';
      case 'models': return '船模管理';
      case 'personnel': return '人员定位';
      case 'personnel_track': return '人员轨迹';
      case 'alarm_analysis': return '告警分析';
      case 'alarms': return '告警策略';
      case 'alarm_records': return '告警处置';
      case 'fence': return '电子围栏';
      case 'tags': return '定位标签';
      case 'devices': return '物联设备';
      case 'workface_screen': return '作业看板';
      case 'exhibition_dashboard': return '驾驶舱（展示）';
      case 'exhibition_workface': return '作业看板（展示）';
      case 'workface_monitor': return '监控分析';
      case 'workface_config': return '区域划分';
      case 'workface': return '区域划分';
      case 'overtime': return '加班管理';
      case 'team_mgmt': return '组织管理';
      case 'user_mgmt': return '用户管理';
      case 'system_notifications': return '系统通知';
      default: return '智慧船厂';
    }
  };

  // 如果处于指挥中心大屏全屏监控模式，完全隐藏侧边栏与头部操作栏，仅渲染重点区域告警看板轮播
  if (isFullScreenMonitor) {
    return (
      <Suspense fallback={<ViewLoadingFallback dark />}>
        <FullScreenAlarmMonitor onExit={() => setIsFullScreenMonitor(false)} />
      </Suspense>
    );
  }

  // 展厅展示 - 驾驶舱（展示）：登录后独立全屏，无返回系统按钮，支持触摸互切作业面大屏与5分钟无操作回厂区首页
  if (currentView === 'exhibition_dashboard') {
    return (
      <Suspense fallback={<ViewLoadingFallback dark />}>
        <ExhibitionDashboardView currentUser={currentUser} onLogout={onLogout} />
      </Suspense>
    );
  }

  // 展厅展示 - 作业看板（展示）：默认大屏模式不退出，默认仅显示部署码头船舶项目并自动轮播切换
  if (currentView === 'exhibition_workface') {
    return (
      <Suspense fallback={<ViewLoadingFallback dark />}>
        <WorkfaceScreenView exhibitionMode={true} pierOnly={true} autoPlayShips={true} />
      </Suspense>
    );
  }

  // 需求：作业面大屏打开时默认为全屏显示 (脱离普通后台布局限制，100%全景沉浸式渲染，支持ESC与控制台双向联动)
  if (currentView === 'workface_screen') {
    return (
      <Suspense fallback={<ViewLoadingFallback dark />}>
        <WorkfaceScreenView
          onExit={() => handleNavigate(previousView || 'dashboard')}
          onNavigateToDashboard={() => handleNavigate('dashboard')}
          onNavigateToConfig={() => handleNavigate('workface_config')}
          onNavigateToMonitor={() => handleNavigate('workface_monitor')}
        />
      </Suspense>
    );
  }

  return (
    <div className="flex h-screen bg-slate-50 text-slate-800 overflow-hidden font-sans">
      <Sidebar
        currentView={currentView}
        onChangeView={handleSidebarChangeView}
        currentUser={currentUser}
        onLogout={onLogout}
      />
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {currentView !== 'dashboard' && (
          <Header
            title={getViewTitle()}
            currentUser={currentUser}
            onLogout={onLogout}
          />
        )}
        <main className="flex-1 overflow-auto p-3">
          <Suspense fallback={<ViewLoadingFallback />}>{renderView()}</Suspense>
        </main>
        <footer className="h-8 bg-white border-t border-slate-200 px-6 flex items-center justify-between text-[10px] text-slate-500 uppercase tracking-widest shrink-0 shadow-sm">
          <div>数据同步状态: 同步正常 (延时 24ms)</div>
          <div>© 2026 SHIPYARD CO., LTD. ALL RIGHTS RESERVED.</div>
        </footer>
      </div>
    </div>
  );
}
