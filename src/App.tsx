/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { Layout } from './components/layout/Layout';
import { Login } from './components/views/Login';
import { MobileAlarmApp } from './components/mobile/MobileAlarmApp';
import { ViewType } from './types';
import { APP_EVENTS, onAppEvent } from './lib/eventBus';
import { STORAGE_KEYS, readStorageJson, writeStorageJson, removeStorageItem } from './lib/storage';

export interface UserSession {
  username: string;
  role: string;
  name: string;
  menuPermissions?: ViewType[];
  defaultView?: ViewType;
}

export default function App() {
  const [currentUser, setCurrentUser] = useState<UserSession | null>(() =>
    readStorageJson<UserSession | null>(STORAGE_KEYS.SESSION_USER, null)
  );

  // 是否处于独立移动端 H5 模式 (通过URL参数 ?view=m_alarm 或事件切换)
  const [isMobileMode, setIsMobileMode] = useState<boolean>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      return params.get('mode') === 'mobile' || params.get('view') === 'm_alarm' || window.location.hash.includes('m_alarm');
    } catch {
      return false;
    }
  });

  const [mobileAlarmId, setMobileAlarmId] = useState<string>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      return params.get('id') || 'ALM-20260906-001';
    } catch {
      return 'ALM-20260906-001';
    }
  });

  // 全局移动端导航事件监听
  useEffect(() => {
    return onAppEvent(APP_EVENTS.NAVIGATE_MOBILE_ALARM, (detail) => {
      if (detail?.alarmId) {
        setMobileAlarmId(detail.alarmId);
      }
      setIsMobileMode(true);
    });
  }, []);

  // 全局退出登录事件监听，方便跨组件解耦通信
  useEffect(() => {
    return onAppEvent(APP_EVENTS.APP_LOGOUT, () => {
      handleLogout();
    });
  }, []);

  // 监听当前登录用户权限配置实时变更
  useEffect(() => {
    return onAppEvent(APP_EVENTS.SESSION_PERMISSIONS_UPDATED, (detail) => {
      if (detail && typeof detail.username === 'string') {
        setCurrentUser(detail);
      }
    });
  }, []);

  const handleLogin = (userInfo?: Partial<UserSession>) => {
    const user: UserSession = (userInfo && typeof userInfo.username === 'string')
      ? {
          username: userInfo.username,
          role: userInfo.role || '系统管理员',
          name: userInfo.name || '张工 (系统管理员)',
          menuPermissions: userInfo.menuPermissions,
          defaultView: userInfo.defaultView
        }
      : { 
          username: 'admin', 
          role: '系统管理员', 
          name: '张工 (系统管理员)' 
        };
    setCurrentUser(user);
    writeStorageJson(STORAGE_KEYS.SESSION_USER, user);
  };

  const handleLogout = () => {
    setCurrentUser(null);
    removeStorageItem(STORAGE_KEYS.SESSION_USER);
  };

  // 1. 如果处于独立移动端H5模式 (无论是手机浏览器打开还是PC端点击切换)
  if (isMobileMode) {
    return (
      <div className="w-screen h-screen overflow-hidden bg-slate-900">
        <MobileAlarmApp
          initialAlarmId={mobileAlarmId}
          onExitToPc={() => {
            setIsMobileMode(false);
            try {
              const url = new URL(window.location.href);
              url.searchParams.delete('mode');
              url.searchParams.delete('view');
              window.history.replaceState({}, '', url.toString());
            } catch {
              // ignore
            }
          }}
        />
      </div>
    );
  }

  // 2. PC端未登录时展示精美登录页
  if (!currentUser) {
    return <Login onLogin={handleLogin} />;
  }

  // 3. PC端已登录进入主系统
  return (
    <Layout 
      currentUser={currentUser} 
      onLogout={handleLogout} 
    />
  );
}

