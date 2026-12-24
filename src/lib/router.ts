/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * 轻量级 URL 路由同步工具：
 * 负责将视图状态（ViewType）及上下文查询参数双向同步到浏览器 URL，
 * 支持刷新保持、深链接直达与浏览器前进/后退（popstate）。
 */

import { ViewType } from '@/src/types';

export interface RouteQueryExtras {
  personId?: string;
  autoPlay?: boolean;
  fromDashboard?: boolean;
  projectId?: string;
  viewScope?: 'yard' | 'project';
  filterType?: string;
  alarmId?: string;
  permitStatus?: string;
  permitId?: string;
  approvalTab?: 'pending' | 'my_approved' | 'cc_me';
}

export interface ParsedRoute {
  view: ViewType | null;
  extras: RouteQueryExtras;
}

const VALID_VIEWS = new Set<ViewType>([
  'dashboard',
  'project_overview',
  'projects',
  'personnel',
  'personnel_track',
  'personnel_mgmt',
  'overtime',
  'team_mgmt',
  'tags',
  'user_mgmt',
  'fence',
  'alarms',
  'alarm_records',
  'alarm_analysis',
  'devices',
  'models',
  'workface',
  'workface_monitor',
  'workface_config',
  'workface_screen',
  'job_mgmt',
  'job_permits',
  'gas_detection',
  'job_approval',
  'job_tasks',
  'job_ledger',
  'exhibition_dashboard',
  'exhibition_workface',
  'system_notifications',
]);

function isValidViewType(value: string | null | undefined): value is ViewType {
  return Boolean(value && VALID_VIEWS.has(value as ViewType));
}

/**
 * 从当前浏览器 location 解析目标视图与附加查询参数
 */
export function parseRouteFromLocation(loc?: Location): ParsedRoute {
  if (typeof window === 'undefined' && !loc) {
    return { view: null, extras: {} };
  }

  try {
    const target = loc ?? window.location;
    const params = new URLSearchParams(target.search);

    let view: ViewType | null = null;
    const queryView = params.get('view');
    if (isValidViewType(queryView)) {
      view = queryView;
    } else {
      // 兼容路径段或 hash 形式的深链接（如 /projects 或 #/projects）
      const hashSegment = target.hash.replace(/^#\/?/, '').split('?')[0].trim();
      const pathSegment = target.pathname.replace(/^\/+|\/+$/g, '').split('/').pop() ?? '';
      if (isValidViewType(hashSegment)) {
        view = hashSegment;
      } else if (isValidViewType(pathSegment)) {
        view = pathSegment;
      }
    }

    const extras: RouteQueryExtras = {};
    const projectId = params.get('projectId');
    if (projectId) extras.projectId = projectId;

    const viewScope = params.get('viewScope');
    if (viewScope === 'yard' || viewScope === 'project') {
      extras.viewScope = viewScope;
    }

    const personId = params.get('personId');
    if (personId) extras.personId = personId;

    const autoPlay = params.get('autoPlay');
    if (autoPlay === '1' || autoPlay === 'true') {
      extras.autoPlay = true;
    }

    const filterType = params.get('filterType');
    if (filterType) extras.filterType = filterType;

    const alarmId = params.get('alarmId');
    if (alarmId) extras.alarmId = alarmId;

    const permitStatus = params.get('permitStatus');
    if (permitStatus) extras.permitStatus = permitStatus;

    const permitId = params.get('permitId');
    if (permitId) extras.permitId = permitId;

    const approvalTab = params.get('approvalTab');
    if (approvalTab === 'pending' || approvalTab === 'my_approved' || approvalTab === 'cc_me') {
      extras.approvalTab = approvalTab;
    }

    return { view, extras };
  } catch {
    return { view: null, extras: {} };
  }
}

/**
 * 将当前视图及上下文参数同步至浏览器地址栏
 */
export function syncViewToUrl(
  view: ViewType,
  extras?: RouteQueryExtras,
  options?: { replace?: boolean }
): void {
  if (typeof window === 'undefined') return;

  try {
    const url = new URL(window.location.href);
    url.searchParams.set('view', view);

    const setOrDelete = (key: string, value?: string) => {
      if (value) {
        url.searchParams.set(key, value);
      } else {
        url.searchParams.delete(key);
      }
    };

    setOrDelete('projectId', extras?.projectId);
    setOrDelete('viewScope', extras?.viewScope);
    setOrDelete('personId', extras?.personId);
    setOrDelete('autoPlay', extras?.autoPlay ? '1' : undefined);
    setOrDelete('filterType', extras?.filterType);
    setOrDelete('alarmId', extras?.alarmId);
    setOrDelete('permitStatus', extras?.permitStatus);
    setOrDelete('permitId', extras?.permitId);
    setOrDelete('approvalTab', extras?.approvalTab);

    const nextUrl = url.toString();
    if (nextUrl === window.location.href) return;

    if (options?.replace) {
      window.history.replaceState({ view, extras }, '', nextUrl);
    } else {
      window.history.pushState({ view, extras }, '', nextUrl);
    }
  } catch {
    // 忽略受限 iframe 环境下的 history API 异常
  }
}

/**
 * 订阅浏览器前进/后退事件，返回取消订阅函数
 */
export function subscribeRoutePopState(handler: (route: ParsedRoute) => void): () => void {
  if (typeof window === 'undefined') return () => {};

  const listener = () => {
    handler(parseRouteFromLocation());
  };

  window.addEventListener('popstate', listener);
  return () => window.removeEventListener('popstate', listener);
}
