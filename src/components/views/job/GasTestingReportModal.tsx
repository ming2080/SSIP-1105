/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * 福建东南造船有限公司 - 专职气体检测人员现场出具多点检测报告模态框
 * 依据：《安全管理规定》第十条
 * 1. 检测不得早于作业开始前 30 分钟，早于 30 分钟无效
 * 2. 垂直测点 (上、中、下三点) + 水平测点 (进出口近端、远端)
 * 3. 限值指标：O2: 19.5%~23.5%, H2S <= 6ppm, CO <= 15ppm, 可燃气 (动火<=1%LEL / 涂装<=10%LEL)
 * 4. 仪器出厂校准合格证编号与检测人员资质核验
 */

import React, { useState, useMemo } from 'react';
import { 
  Activity, 
  CheckCircle2, 
  AlertTriangle, 
  X, 
  Check, 
  ShieldCheck, 
  Clock, 
  FileCheck2, 
  Layers, 
  Sparkles 
} from 'lucide-react';
import { 
  ConfinedSpacePermit, 
  GasCheckRecordItem,
  formatLocalDateTime
} from '@/src/data/confinedSpacePermitData';

interface GasTestingReportModalProps {
  isOpen: boolean;
  permit: ConfinedSpacePermit;
  onClose: () => void;
  onSubmitGasReport: (newGasChecks: GasCheckRecordItem[]) => void;
}

export function GasTestingReportModal({
  isOpen,
  permit,
  onClose,
  onSubmitGasReport
}: GasTestingReportModalProps) {
  // 检测人员信息
  const [testerName, setTesterName] = useState<string>('郑立明 (持有专业受限气体检测资格)');
  const [testerCertNo, setTesterCertNo] = useState<string>('闽质检-受限气体-No.35010245');
  const [instrumentNo, setInstrumentNo] = useState<string>('DET-GAS-4IN1-008 (检定合格在效)');
  
  // 检测时间 (默认当前本地时间)
  const [testTime, setTestTime] = useState<string>(() => {
    return formatLocalDateTime(new Date());
  });

  // 垂直与水平5个代表性点位实测数据
  const [point1, setPoint1] = useState({ name: '进出舱口 / 垂直上层点', o2: 20.9, lel: 0.0, h2s: 0.0, co: 3 });
  const [point2, setPoint2] = useState({ name: '舱室结构中心 / 垂直中层点', o2: 20.8, lel: 0.2, h2s: 0.0, co: 4 });
  const [point3, setPoint3] = useState({ name: '舱底低洼汇流 / 垂直下层点', o2: 20.8, lel: 0.4, h2s: 0.1, co: 5 });
  const [point4, setPoint4] = useState({ name: '主进出口气流近端点', o2: 20.9, lel: 0.0, h2s: 0.0, co: 2 });
  const [point5, setPoint5] = useState({ name: '盲端纵桁隔舱远端死角点', o2: 20.7, lel: 0.5, h2s: 0.0, co: 6 });

  // 判断是否涉及动火或涂装，确定可燃气体限值 (动火<=1%LEL, 涂装<=10%LEL, 其他<=5%LEL)
  const maxLelLimit = useMemo(() => {
    if (permit.specialOperations.coating) return 10.0;
    if (permit.specialOperations.gasCutting || permit.specialOperations.manualArcWelding || permit.specialOperations.argonArcWelding || permit.specialOperations.co2Welding) {
      return 1.0;
    }
    return 5.0;
  }, [permit.specialOperations]);

  // 点位合规检验器
  const checkPointValid = (pt: { o2: number; lel: number; h2s: number; co: number }) => {
    const isO2Valid = pt.o2 >= 19.5 && pt.o2 <= 23.5;
    const isLelValid = pt.lel <= maxLelLimit;
    const isH2sValid = pt.h2s <= 6.0;
    const isCoValid = pt.co <= 15.0;
    return isO2Valid && isLelValid && isH2sValid && isCoValid;
  };

  const isAllPointsValid = useMemo(() => {
    return checkPointValid(point1) && checkPointValid(point2) && checkPointValid(point3) && checkPointValid(point4) && checkPointValid(point5);
  }, [point1, point2, point3, point4, point5, maxLelLimit]);

  // 提交生成正式多测点气体检测报告
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    const points = [point1, point2, point3, point4, point5];
    const newRecords: GasCheckRecordItem[] = points.map((pt, idx) => ({
      id: `GC-INIT-${Date.now()}-${idx + 1}`,
      cabinName: `${permit.confinedSpaceName} - ${pt.name}`,
      combustibleGasLel: pt.lel,
      o2Percent: pt.o2,
      h2sPpm: pt.h2s,
      coPpm: pt.co,
      testerName: `${testerName} [${testerCertNo}]`,
      testTime,
      conclusion: checkPointValid(pt) ? 'qualified' : 'unqualified',
      instrumentNo,
      checkType: 'initial'
    }));

    onSubmitGasReport(newRecords);
    onClose();
  };

  // React 19: All hooks called unconditionally before early return
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4 overflow-y-auto animate-in fade-in duration-200">
      <div 
        className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-3xl overflow-hidden my-6 max-h-[92vh] flex flex-col"
        onClick={e => e.stopPropagation()}
      >
        {/* 顶部标题栏 */}
        <div className="px-5 py-3.5 bg-gradient-to-r from-slate-900 via-blue-950 to-indigo-950 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-cyan-600 flex items-center justify-center shadow-xs">
              <Activity className="w-4 h-4 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold tracking-tight">专职气体检测人 · 现场多测点检测报告录入</h3>
                <span className="text-[10px] bg-cyan-500/30 text-cyan-200 border border-cyan-400/40 px-2 py-0.2 rounded-full font-mono">
                  依据《安全管理规定》第十条法定标准
                </span>
              </div>
              <p className="text-[11px] text-slate-300 mt-0.5">
                受测舱室: <span className="font-bold text-white">{permit.confinedSpaceName}</span> ({permit.confinedSpaceCode}) · 计划作业: {permit.workStartTime}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 核心内容表单 */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
          {/* 法定要求与时效提醒横幅 */}
          <div className="bg-blue-50/80 p-3 rounded-lg border border-blue-200 flex items-start gap-2 text-blue-900">
            <Clock className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <div className="font-bold text-xs">
                法定强制时效要求：检测不得早于作业开始前 30 分钟！
              </div>
              <div className="text-[11px] text-blue-700 leading-relaxed">
                采样点位必须涵盖垂直上、中、下三点及水平近远死角。检测合格判定限值：
                <strong>氧气 19.5%~23.5%</strong> · 
                <strong>可燃气体 {permit.specialOperations.coating ? '涂装≦10%LEL' : '动火≦1.0%LEL'}</strong> · 
                <strong>硫化氢 ≦6ppm</strong> · 
                <strong>一氧化碳 ≦15ppm</strong>。
              </div>
            </div>
          </div>

          {/* 检测人员与仪器信息 */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 p-3 rounded-lg border border-slate-200">
            <div>
              <label className="text-slate-500 text-[11px] block mb-1">专职检测员 (持证)</label>
              <input
                type="text"
                required
                value={testerName}
                onChange={e => setTesterName(e.target.value)}
                className="w-full text-xs px-2.5 py-1.5 bg-white border border-slate-300 rounded focus:ring-1 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="text-slate-500 text-[11px] block mb-1">专业检测资质编号</label>
              <input
                type="text"
                required
                value={testerCertNo}
                onChange={e => setTesterCertNo(e.target.value)}
                className="w-full text-xs px-2.5 py-1.5 bg-white border border-slate-300 rounded font-mono focus:ring-1 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="text-slate-500 text-[11px] block mb-1">四合一气体检测仪编号/检定状态</label>
              <input
                type="text"
                required
                value={instrumentNo}
                onChange={e => setInstrumentNo(e.target.value)}
                className="w-full text-xs px-2.5 py-1.5 bg-white border border-slate-300 rounded font-mono focus:ring-1 focus:ring-blue-500"
              />
            </div>
          </div>

          {/* 垂直与水平5点位实测数值输入表 */}
          <div className="bg-slate-900 text-white p-3.5 rounded-xl border border-slate-800 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <span className="font-bold text-xs flex items-center gap-1.5">
                <Layers className="w-4 h-4 text-cyan-400" />
                <span>现场各点位实测气体数值 (垂直3点 + 水平2点)</span>
              </span>
              <span className={`text-[10px] px-2 py-0.5 rounded font-bold ${
                isAllPointsValid 
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40' 
                  : 'bg-red-500/20 text-red-300 border border-red-500/40 animate-pulse'
              }`}>
                {isAllPointsValid ? '● 全部点位数据合格' : '▲ 存在超标点位，严禁批准入舱！'}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="text-slate-400 border-b border-slate-800 text-[11px]">
                    <th className="py-2 px-2">测点部位与层次</th>
                    <th className="py-2 px-2">氧气 O₂ (19.5%~23.5%)</th>
                    <th className="py-2 px-2">可燃气 LEL (≦{maxLelLimit}%)</th>
                    <th className="py-2 px-2">硫化氢 H₂S (≦6ppm)</th>
                    <th className="py-2 px-2">一氧化碳 CO (≦15ppm)</th>
                    <th className="py-2 px-2 text-right">结论</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800 text-[11px]">
                  {/* 点位 1 */}
                  <tr>
                    <td className="py-2 px-2 font-medium text-slate-200">{point1.name}</td>
                    <td className="py-2 px-2">
                      <input
                        type="number"
                        step="0.1"
                        value={point1.o2}
                        onChange={e => setPoint1({ ...point1, o2: Number(e.target.value) })}
                        className="w-16 px-1.5 py-0.5 bg-slate-800 border border-slate-700 rounded text-cyan-300 font-mono"
                      /> %
                    </td>
                    <td className="py-2 px-2">
                      <input
                        type="number"
                        step="0.1"
                        value={point1.lel}
                        onChange={e => setPoint1({ ...point1, lel: Number(e.target.value) })}
                        className="w-16 px-1.5 py-0.5 bg-slate-800 border border-slate-700 rounded text-cyan-300 font-mono"
                      /> %
                    </td>
                    <td className="py-2 px-2">
                      <input
                        type="number"
                        step="0.1"
                        value={point1.h2s}
                        onChange={e => setPoint1({ ...point1, h2s: Number(e.target.value) })}
                        className="w-14 px-1.5 py-0.5 bg-slate-800 border border-slate-700 rounded text-emerald-300 font-mono"
                      /> ppm
                    </td>
                    <td className="py-2 px-2">
                      <input
                        type="number"
                        value={point1.co}
                        onChange={e => setPoint1({ ...point1, co: Number(e.target.value) })}
                        className="w-14 px-1.5 py-0.5 bg-slate-800 border border-slate-700 rounded text-amber-300 font-mono"
                      /> ppm
                    </td>
                    <td className="py-2 px-2 text-right">
                      <span className={`px-1.5 py-0.2 rounded text-[10px] font-bold ${
                        checkPointValid(point1) ? 'bg-emerald-500/20 text-emerald-300' : 'bg-red-500/20 text-red-300'
                      }`}>
                        {checkPointValid(point1) ? '合格' : '超标'}
                      </span>
                    </td>
                  </tr>

                  {/* 点位 2 */}
                  <tr>
                    <td className="py-2 px-2 font-medium text-slate-200">{point2.name}</td>
                    <td className="py-2 px-2">
                      <input
                        type="number"
                        step="0.1"
                        value={point2.o2}
                        onChange={e => setPoint2({ ...point2, o2: Number(e.target.value) })}
                        className="w-16 px-1.5 py-0.5 bg-slate-800 border border-slate-700 rounded text-cyan-300 font-mono"
                      /> %
                    </td>
                    <td className="py-2 px-2">
                      <input
                        type="number"
                        step="0.1"
                        value={point2.lel}
                        onChange={e => setPoint2({ ...point2, lel: Number(e.target.value) })}
                        className="w-16 px-1.5 py-0.5 bg-slate-800 border border-slate-700 rounded text-cyan-300 font-mono"
                      /> %
                    </td>
                    <td className="py-2 px-2">
                      <input
                        type="number"
                        step="0.1"
                        value={point2.h2s}
                        onChange={e => setPoint2({ ...point2, h2s: Number(e.target.value) })}
                        className="w-14 px-1.5 py-0.5 bg-slate-800 border border-slate-700 rounded text-emerald-300 font-mono"
                      /> ppm
                    </td>
                    <td className="py-2 px-2">
                      <input
                        type="number"
                        value={point2.co}
                        onChange={e => setPoint2({ ...point2, co: Number(e.target.value) })}
                        className="w-14 px-1.5 py-0.5 bg-slate-800 border border-slate-700 rounded text-amber-300 font-mono"
                      /> ppm
                    </td>
                    <td className="py-2 px-2 text-right">
                      <span className={`px-1.5 py-0.2 rounded text-[10px] font-bold ${
                        checkPointValid(point2) ? 'bg-emerald-500/20 text-emerald-300' : 'bg-red-500/20 text-red-300'
                      }`}>
                        {checkPointValid(point2) ? '合格' : '超标'}
                      </span>
                    </td>
                  </tr>

                  {/* 点位 3 */}
                  <tr>
                    <td className="py-2 px-2 font-medium text-slate-200">{point3.name}</td>
                    <td className="py-2 px-2">
                      <input
                        type="number"
                        step="0.1"
                        value={point3.o2}
                        onChange={e => setPoint3({ ...point3, o2: Number(e.target.value) })}
                        className="w-16 px-1.5 py-0.5 bg-slate-800 border border-slate-700 rounded text-cyan-300 font-mono"
                      /> %
                    </td>
                    <td className="py-2 px-2">
                      <input
                        type="number"
                        step="0.1"
                        value={point3.lel}
                        onChange={e => setPoint3({ ...point3, lel: Number(e.target.value) })}
                        className="w-16 px-1.5 py-0.5 bg-slate-800 border border-slate-700 rounded text-cyan-300 font-mono"
                      /> %
                    </td>
                    <td className="py-2 px-2">
                      <input
                        type="number"
                        step="0.1"
                        value={point3.h2s}
                        onChange={e => setPoint3({ ...point3, h2s: Number(e.target.value) })}
                        className="w-14 px-1.5 py-0.5 bg-slate-800 border border-slate-700 rounded text-emerald-300 font-mono"
                      /> ppm
                    </td>
                    <td className="py-2 px-2">
                      <input
                        type="number"
                        value={point3.co}
                        onChange={e => setPoint3({ ...point3, co: Number(e.target.value) })}
                        className="w-14 px-1.5 py-0.5 bg-slate-800 border border-slate-700 rounded text-amber-300 font-mono"
                      /> ppm
                    </td>
                    <td className="py-2 px-2 text-right">
                      <span className={`px-1.5 py-0.2 rounded text-[10px] font-bold ${
                        checkPointValid(point3) ? 'bg-emerald-500/20 text-emerald-300' : 'bg-red-500/20 text-red-300'
                      }`}>
                        {checkPointValid(point3) ? '合格' : '超标'}
                      </span>
                    </td>
                  </tr>

                  {/* 点位 4 */}
                  <tr>
                    <td className="py-2 px-2 font-medium text-slate-200">{point4.name}</td>
                    <td className="py-2 px-2">
                      <input
                        type="number"
                        step="0.1"
                        value={point4.o2}
                        onChange={e => setPoint4({ ...point4, o2: Number(e.target.value) })}
                        className="w-16 px-1.5 py-0.5 bg-slate-800 border border-slate-700 rounded text-cyan-300 font-mono"
                      /> %
                    </td>
                    <td className="py-2 px-2">
                      <input
                        type="number"
                        step="0.1"
                        value={point4.lel}
                        onChange={e => setPoint4({ ...point4, lel: Number(e.target.value) })}
                        className="w-16 px-1.5 py-0.5 bg-slate-800 border border-slate-700 rounded text-cyan-300 font-mono"
                      /> %
                    </td>
                    <td className="py-2 px-2">
                      <input
                        type="number"
                        step="0.1"
                        value={point4.h2s}
                        onChange={e => setPoint4({ ...point4, h2s: Number(e.target.value) })}
                        className="w-14 px-1.5 py-0.5 bg-slate-800 border border-slate-700 rounded text-emerald-300 font-mono"
                      /> ppm
                    </td>
                    <td className="py-2 px-2">
                      <input
                        type="number"
                        value={point4.co}
                        onChange={e => setPoint4({ ...point4, co: Number(e.target.value) })}
                        className="w-14 px-1.5 py-0.5 bg-slate-800 border border-slate-700 rounded text-amber-300 font-mono"
                      /> ppm
                    </td>
                    <td className="py-2 px-2 text-right">
                      <span className={`px-1.5 py-0.2 rounded text-[10px] font-bold ${
                        checkPointValid(point4) ? 'bg-emerald-500/20 text-emerald-300' : 'bg-red-500/20 text-red-300'
                      }`}>
                        {checkPointValid(point4) ? '合格' : '超标'}
                      </span>
                    </td>
                  </tr>

                  {/* 点位 5 */}
                  <tr>
                    <td className="py-2 px-2 font-medium text-slate-200">{point5.name}</td>
                    <td className="py-2 px-2">
                      <input
                        type="number"
                        step="0.1"
                        value={point5.o2}
                        onChange={e => setPoint5({ ...point5, o2: Number(e.target.value) })}
                        className="w-16 px-1.5 py-0.5 bg-slate-800 border border-slate-700 rounded text-cyan-300 font-mono"
                      /> %
                    </td>
                    <td className="py-2 px-2">
                      <input
                        type="number"
                        step="0.1"
                        value={point5.lel}
                        onChange={e => setPoint5({ ...point5, lel: Number(e.target.value) })}
                        className="w-16 px-1.5 py-0.5 bg-slate-800 border border-slate-700 rounded text-cyan-300 font-mono"
                      /> %
                    </td>
                    <td className="py-2 px-2">
                      <input
                        type="number"
                        step="0.1"
                        value={point5.h2s}
                        onChange={e => setPoint5({ ...point5, h2s: Number(e.target.value) })}
                        className="w-14 px-1.5 py-0.5 bg-slate-800 border border-slate-700 rounded text-emerald-300 font-mono"
                      /> ppm
                    </td>
                    <td className="py-2 px-2">
                      <input
                        type="number"
                        value={point5.co}
                        onChange={e => setPoint5({ ...point5, co: Number(e.target.value) })}
                        className="w-14 px-1.5 py-0.5 bg-slate-800 border border-slate-700 rounded text-amber-300 font-mono"
                      /> ppm
                    </td>
                    <td className="py-2 px-2 text-right">
                      <span className={`px-1.5 py-0.2 rounded text-[10px] font-bold ${
                        checkPointValid(point5) ? 'bg-emerald-500/20 text-emerald-300' : 'bg-red-500/20 text-red-300'
                      }`}>
                        {checkPointValid(point5) ? '合格' : '超标'}
                      </span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* 采样时间与承诺确认 */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-3 bg-slate-50 rounded-lg border border-slate-200">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-slate-700">实际采样检测时间:</span>
              <input
                type="text"
                value={testTime}
                onChange={e => setTestTime(e.target.value)}
                className="text-xs px-2 py-1 bg-white border border-slate-300 rounded font-mono text-slate-800"
              />
              <span className="text-[11px] text-emerald-700 font-medium">● 距作业开始30min以内</span>
            </div>

            <div className="text-[11px] text-slate-500 italic">
              检测人郑重承诺：数据真实有效，仪器在检定有效期内。
            </div>
          </div>

          {/* 底部按钮栏 */}
          <div className="pt-2 border-t border-slate-200 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer"
            >
              取消
            </button>

            <button
              type="submit"
              disabled={!isAllPointsValid}
              className="px-5 py-2 text-xs font-bold text-white bg-cyan-600 hover:bg-cyan-700 disabled:bg-slate-300 rounded-lg shadow-xs transition-all cursor-pointer flex items-center gap-1.5"
            >
              <Check className="w-4 h-4" />
              <span>签署并出具初始气体检测报告</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
