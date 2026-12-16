/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * 驾驶舱深色科技感 HUD 通用面板容器组件
 */

import React from 'react';

export interface SciFiPanelProps {
  title: string;
  icon?: React.ReactNode;
  extra?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}

export function SciFiPanel({ title, icon, extra, className = '', children }: SciFiPanelProps) {
  return (
    <section
      className={`relative flex flex-col min-h-0 overflow-hidden rounded-2xl bg-[#061833]/84 border border-[#1f4a7c]/85 shadow-[0_8px_28px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(0,210,255,0.18)] backdrop-blur-md ${className}`}
    >
      {/* 四角科技装饰折线 */}
      <span className="pointer-events-none absolute top-0 left-0 w-3 h-3 border-t-2 border-l-2 border-[#00d2ff]/80 rounded-tl-xl" />
      <span className="pointer-events-none absolute top-0 right-0 w-3 h-3 border-t-2 border-r-2 border-[#00d2ff]/80 rounded-tr-xl" />
      <span className="pointer-events-none absolute bottom-0 left-0 w-3 h-3 border-b-2 border-l-2 border-[#00d2ff]/60 rounded-bl-xl" />
      <span className="pointer-events-none absolute bottom-0 right-0 w-3 h-3 border-b-2 border-r-2 border-[#00d2ff]/60 rounded-br-xl" />

      {/* 面板标题栏 */}
      <header className="relative flex items-center justify-between gap-2 px-3 py-2 border-b border-[#1f4a7c]/70 bg-gradient-to-r from-[#0b2a54]/90 via-[#082042]/75 to-transparent shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-1 h-3.5 rounded-full bg-gradient-to-b from-[#00e5ff] to-[#0284c7] shadow-[0_0_8px_rgba(0,210,255,0.85)] shrink-0" />
          {icon && <span className="text-[#00d2ff] shrink-0 flex items-center">{icon}</span>}
          <h3 className="text-[clamp(11px,0.82vw,14px)] font-bold tracking-wide text-[#e8f4ff] truncate">
            {title}
          </h3>
        </div>
        {extra && <div className="shrink-0 flex items-center">{extra}</div>}
      </header>

      {/* 面板主体内容 */}
      <div className="flex-1 min-h-0 flex flex-col px-3 py-2 overflow-hidden">
        {children}
      </div>
    </section>
  );
}
