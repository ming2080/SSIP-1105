import React from 'react';

// 圆角科技风格面板容器组件
export const SciFiPanel: React.FC<{
  title: string;
  icon?: React.ReactNode;
  extra?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
}> = ({ title, icon, extra, children, className = '', bodyClassName = '' }) => (
  <div
    onClick={(e) => e.stopPropagation()}
    className={`relative bg-[#061833]/85 border border-[#1f4a7c]/80 flex flex-col backdrop-blur-md shadow-[0_4px_24px_rgba(0,0,0,0.5),inset_0_0_20px_rgba(31,74,124,0.35)] rounded-2xl overflow-hidden shrink-0 transition-all duration-300 ${className}`}
  >
    {/* 四个圆角发光弧线微光装饰 */}
    <div className="absolute top-1.5 left-1.5 w-3 h-3 border-t-2 border-l-2 border-[#00d2ff]/80 rounded-tl-lg pointer-events-none z-20"></div>
    <div className="absolute top-1.5 right-1.5 w-3 h-3 border-t-2 border-r-2 border-[#00d2ff]/80 rounded-tr-lg pointer-events-none z-20"></div>
    <div className="absolute bottom-1.5 left-1.5 w-3 h-3 border-b-2 border-l-2 border-[#00d2ff]/80 rounded-bl-lg pointer-events-none z-20"></div>
    <div className="absolute bottom-1.5 right-1.5 w-3 h-3 border-b-2 border-r-2 border-[#00d2ff]/80 rounded-br-lg pointer-events-none z-20"></div>

    {/* 面板顶部标题栏 */}
    <div className="flex items-center justify-between px-[clamp(10px,0.9vw,16px)] py-[clamp(6px,0.65vh,10px)] border-b border-[#1f4a7c]/60 bg-gradient-to-r from-[#0c315e]/80 via-[#0a264a]/50 to-transparent relative z-10 whitespace-nowrap shrink-0">
      <div className="flex items-center gap-2 min-w-0">
        <div className="text-[#00d2ff] flex items-center justify-center shrink-0">
          {icon || <div className="w-2 h-2 bg-[#00d2ff] rounded-full"></div>}
        </div>
        <h3 className="text-[#e2f1ff] text-[clamp(12px,0.82vw,15px)] font-bold tracking-wider drop-shadow-[0_0_6px_rgba(0,210,255,0.4)] whitespace-nowrap truncate">
          {title}
        </h3>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {extra || null}
      </div>
    </div>

    {/* 面板内容区域 */}
    <div className={`flex-1 min-h-0 p-[clamp(8px,0.75vw,14px)] overflow-hidden flex flex-col relative z-10 ${bodyClassName}`}>
      {children}
    </div>
  </div>
);
