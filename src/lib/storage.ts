/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * 统一浏览器持久化存储工具：
 * 集中管理 localStorage 键名并提供容错读写方法，避免各视图重复 try/catch 与键名拼写分散。
 */

export const STORAGE_KEYS = {
  SESSION_USER: 'shipyard_session_user',
  MOBILE_USER: 'shipyard_mobile_user',
  REMEMBERED_USER: 'shipyard_remembered_user',
  REDUCE_MOTION: 'shipyard_reduce_motion',
  SYSTEM_USERS: 'shipyard_system_users',
  PERSONNEL_LIST: 'shipyard_personnel_list',
  TAGS: 'shipyard_tags_v1',
  PROJECTS: 'shipyard_projects_v1',
  WORKFACES: 'smart_shipyard_workfaces_v3',
  CABIN_PERSONNEL: 'ship_cabin_personnel_v1',
  PERMIT_STATE_MACHINE: 'shipyard_permit_state_machine_v1',
  DHR_SYNC_LOGS: 'shipyard_dhr_sync_logs',
  JOB_MENU_MIGRATED: 'shipyard_job_menu_migrated_v1',
  SESSION_JOB_MIGRATED: 'shipyard_session_job_migrated_v1',
  USER_PERSONNEL_LINK_MIGRATED: 'shipyard_user_personnel_link_v1',
  SYSTEM_NOTIFICATIONS: 'shipyard_system_notifications_v1',
} as const;

export function readStorageJson<T>(key: string, fallback: T): T {
  try {
    if (typeof window === 'undefined') return fallback;
    const raw = window.localStorage.getItem(key);
    if (raw === null) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeStorageJson<T>(key: string, value: T): boolean {
  try {
    if (typeof window === 'undefined') return false;
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function removeStorageItem(key: string): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.removeItem(key);
  } catch {
    // ignore storage quota/privacy errors
  }
}
