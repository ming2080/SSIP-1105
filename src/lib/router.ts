/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * 轻量级 URL 路由与深链接同步工具：
 * 配合 netlify.toml 的 SPA 回退规则（/* -> /index.html 200），支持刷新保持当前视图、
 * 浏览器前进/后退导航以及携带业务参数的深链接直达，同时兼容现有 ViewType 体系与权限守卫。
 */

import { ViewType } from '@/src/types';

export interface RouteQueryExtras {
  personId?: string;
  autoPlay?: boolean;
  fromDashboard?: boolean;
  projectId?: string;
  viewScope?: 'yard' | 'project';
  filterType?: string;
}

export interface ParsedRoute {
  view: ViewType | null;
  extras: RouteQueryExtras;
}

const VIEW_TO_PATH: Record<ViewType, string> = {
  dashboard: '/dashboard',
  project_overview: '/project-overview',
  projects: '/projects',
  models: '/models',
  personnel: '/personnel',
  personnel_track: '/personnel-track',
  personnel_mgmt: '/personnel-mgmt',
  overtime: '/overtime',
  team_mgmt: '/team-mgmt',
  tags: '/tags',
  user_mgmt: '/user-mgmt',
  fence: '/fence',
  alarms: '/alarms',
  alarm_records: '/alarm-records',
  alarm_analysis: '/alarm-analysis',
  devices: '/devices',
  workface: '/workface',
  workface_monitor: '/workface-monitor',
  workface_config: '/workface-config',
  workface_screen: '/workface-screen',
  job_mgmt: '/job-mgmt',
  job_permits: '/job-permits',
  gas_detection: '/gas-detection',
  job_approval: '/job-approval',
  job_tasks: '/job-tasks',
  job_ledger: '/job-ledger',
  exhibition_dashboard: '/exhibition-dashboard',
  exhibition_workface: '/exhibition-workface',
};

const PATH_TO_VIEW: Record<string, ViewType> = Object.entries(VIEW_TO_PATH).reduce(
  (acc, [view, path]) => {
    acc[path] = view as ViewType;
    acc[`/${view}`] = view as ViewType;
    return acc;
  },
  {} as Record<string, ViewType>
);

export function getPathForView(view: ViewType): string {
  return VIEW_TO_PATH[view] || '/dashboard';
}

export function parseRouteFromLocation(loc: Location = window.location): ParsedRoute {
  try {
    const normalizedPath = loc.pathname.replace(/\/+$/, '') || '/';
    const params = new URLSearchParams(loc.search);

    let view: ViewType | null = PATH_TO_VIEW[normalizedPath] ?? null;
    if (!view) {
      const queryView = params.get('view');
      if (queryView && queryView in VIEW_TO_PATH) {
        view = queryView as ViewType;
      }
    }

    const viewScopeParam = params.get('viewScope');
    const extras: RouteQueryExtras = {
      personId: params.get('personId') || undefined,
      autoPlay: params.get('autoPlay') === '1' ? true : undefined,
      projectId: params.get('projectId') || undefined,
      viewScope: viewScopeParam === 'yard' || viewScopeParam === 'project' ? viewScopeParam : undefined,
      filterType: params.get('filterType') || undefined,
    };

    return { view, extras };
  } catch {
    return { view: null, extras: {} };
  }
}

export function syncViewToUrl(
  view: ViewType,
  extras?: RouteQueryExtras,
  options: { replace?: boolean } = {}
): void {
  try {
    if (typeof window === 'undefined') return;
    const targetPath = getPathForView(view);
    const params = new URLSearchParams();

    if (extras?.projectId && view === 'dashboard') params.set('projectId', extras.projectId);
    if (extras?.viewScope && view === 'dashboard') params.set('viewScope', extras.viewScope);
    if (extras?.personId && (view === 'personnel' || view === 'personnel_track')) {
      params.set('personId', extras.personId);
    }
    if (extras?.autoPlay && view === 'personnel_track') params.set('autoPlay', '1');
    if (extras?.filterType && view === 'alarm_records') params.set('filterType', extras.filterType);

    const searchStr = params.toString();
    const nextUrl = searchStr ? `${targetPath}?${searchStr}` : targetPath;
    const currentUrl = `${window.location.pathname}${window.location.search}`;

    if (nextUrl === currentUrl) return;
    if (options.replace) {
      window.history.replaceState({ view }, '', nextUrl);
    } else {
      window.history.pushState({ view }, '', nextUrl);
    }
  } catch {
    // ignore history API failures in restricted contexts
  }
}

export function subscribeRoutePopState(onChange: (parsed: ParsedRoute) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => {
    onChange(parseRouteFromLocation(window.location));
  };
  window.addEventListener('popstate', handler);
  return () => window.removeEventListener('popstate', handler);
}
