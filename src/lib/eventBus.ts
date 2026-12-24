/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * 全局强类型自定义事件总线：
 * 统一收敛跨模块 CustomEvent 名称与载荷类型，替代分散的裸字符串 dispatch/listen，
 * 同时保持与现有 window CustomEvent 机制 100% 向后兼容，便于后续平滑迁移至后端推送或状态库。
 */

import { ViewType } from '@/src/types';

export interface NavigateViewDetail {
  view: ViewType;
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

export interface NavigateMobileAlarmDetail {
  alarmId?: string;
}

export interface SessionUserDetail {
  userId?: number | string;
  username: string;
  role: string;
  name: string;
  empId?: string;
  empCode?: string;
  empName?: string;
  deptId?: string;
  deptName?: string;
  postName?: string;
  phone?: string;
  permitApprovalRoles?: string[];
  approvalDeptScope?: 'own_dept' | 'all_depts';
  menuPermissions?: ViewType[];
  defaultView?: ViewType;
}

export const APP_EVENTS = {
  APP_LOGOUT: 'app_logout',
  NAVIGATE_VIEW: 'navigate_view',
  NAVIGATE_MOBILE_ALARM: 'navigate_mobile_alarm',
  SESSION_PERMISSIONS_UPDATED: 'session_permissions_updated',
  SYSTEM_USERS_UPDATED: 'system_users_updated',
  TOGGLE_FULLSCREEN_MONITOR: 'toggle_fullscreen_monitor',
  ALARM_RULES_UPDATED: 'alarm_rules_updated',
  ALARM_RECORDS_UPDATED: 'alarm_records_updated',
  SHIPYARD_ALARM_UPDATED: 'shipyard_alarm_updated',
  SHIPYARD_SMS_UPDATED: 'shipyard_sms_updated',
  SHIPYARD_FENCES_UPDATED: 'shipyard_fences_updated',
  SHIPYARD_PROJECTS_UPDATED: 'shipyard_projects_updated',
  CONFINED_PERMIT_CHANGED: 'shipyard_confined_permit_changed',
  WORKFACES_CHANGED: 'shipyard_workfaces_changed',
  WORKFACES_UPDATED: 'workfaces_updated',
  DEPARTMENTS_UPDATED: 'departments_updated',
  TAGS_UPDATED: 'tags_updated',
  PERSONNEL_UPDATED: 'personnel_updated',
  CABIN_PERSONNEL_UPDATED: 'cabin_personnel_updated',
  CABIN_SCAN_UPDATED: 'cabin_scan_updated',
  OVERTIME_DATA_UPDATED: 'overtime_data_updated',
  OVERTIME_DAILY_UPDATED: 'overtime_daily_records_updated',
  OVERTIME_MONTHLY_UPDATED: 'overtime_monthly_records_updated',
  DEVICES_UPDATED: 'shipyard_devices_updated',
  NOTIFICATIONS_UPDATED: 'shipyard_notifications_updated',
} as const;

export interface AppEventPayloadMap {
  [APP_EVENTS.APP_LOGOUT]: undefined;
  [APP_EVENTS.NAVIGATE_VIEW]: NavigateViewDetail;
  [APP_EVENTS.NAVIGATE_MOBILE_ALARM]: NavigateMobileAlarmDetail;
  [APP_EVENTS.SESSION_PERMISSIONS_UPDATED]: SessionUserDetail;
  [APP_EVENTS.SYSTEM_USERS_UPDATED]: unknown;
  [APP_EVENTS.TOGGLE_FULLSCREEN_MONITOR]: undefined;
  [APP_EVENTS.ALARM_RULES_UPDATED]: { rules?: unknown } | unknown;
  [APP_EVENTS.ALARM_RECORDS_UPDATED]: { records?: unknown } | unknown;
  [APP_EVENTS.SHIPYARD_ALARM_UPDATED]: { records?: unknown } | unknown;
  [APP_EVENTS.SHIPYARD_SMS_UPDATED]: { sms?: unknown } | unknown;
  [APP_EVENTS.SHIPYARD_FENCES_UPDATED]: { fences?: unknown } | unknown;
  [APP_EVENTS.SHIPYARD_PROJECTS_UPDATED]: { projects?: unknown } | unknown;
  [APP_EVENTS.CONFINED_PERMIT_CHANGED]: unknown;
  [APP_EVENTS.WORKFACES_CHANGED]: unknown;
  [APP_EVENTS.WORKFACES_UPDATED]: unknown;
  [APP_EVENTS.DEPARTMENTS_UPDATED]: unknown;
  [APP_EVENTS.TAGS_UPDATED]: unknown;
  [APP_EVENTS.PERSONNEL_UPDATED]: unknown;
  [APP_EVENTS.CABIN_PERSONNEL_UPDATED]: unknown;
  [APP_EVENTS.CABIN_SCAN_UPDATED]: unknown;
  [APP_EVENTS.OVERTIME_DATA_UPDATED]: unknown;
  [APP_EVENTS.OVERTIME_DAILY_UPDATED]: unknown;
  [APP_EVENTS.OVERTIME_MONTHLY_UPDATED]: unknown;
  [APP_EVENTS.DEVICES_UPDATED]: unknown;
  [APP_EVENTS.NOTIFICATIONS_UPDATED]: { notifications?: unknown } | undefined;
}

export type AppEventName = keyof AppEventPayloadMap;

/** 派发全局强类型事件 */
export function emitAppEvent<K extends AppEventName>(
  eventName: K,
  ...args: AppEventPayloadMap[K] extends undefined ? [detail?: undefined] : [detail: AppEventPayloadMap[K]]
): void {
  if (typeof window === 'undefined') return;
  const detail = args[0];
  window.dispatchEvent(new CustomEvent(eventName, detail !== undefined ? { detail } : undefined));
}

/** 订阅单个全局事件，返回取消订阅函数 */
export function onAppEvent<K extends AppEventName>(
  eventName: K,
  handler: (detail: AppEventPayloadMap[K], rawEvent: CustomEvent<AppEventPayloadMap[K]>) => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  const listener: EventListener = (evt) => {
    const customEvt = evt as CustomEvent<AppEventPayloadMap[K]>;
    handler(customEvt.detail, customEvt);
  };
  window.addEventListener(eventName, listener);
  return () => window.removeEventListener(eventName, listener);
}

/** 批量订阅多个全局数据变更事件，返回统一清理函数 */
export function onAppEvents(eventNames: readonly AppEventName[], handler: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const listener: EventListener = () => handler();
  eventNames.forEach((name) => window.addEventListener(name, listener));
  return () => {
    eventNames.forEach((name) => window.removeEventListener(name, listener));
  };
}
