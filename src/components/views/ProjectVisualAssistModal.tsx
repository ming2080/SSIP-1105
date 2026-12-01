/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * 智慧船厂 - 船舶项目视觉辅助配置（独立视频辅助应用场景配置中心）
 */

import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Search,
  Trash2,
  Save,
  Video,
  Plus,
  CheckCircle2,
  Info,
  CheckSquare,
  Square,
  Ban,
  AlertCircle,
  ScanEye
} from 'lucide-react';
import { CreatedProjectData } from './CreateProjectModal';
import {
  BoardingCameraOption,
  getAllAvailableCameraDevices
} from '@/src/data/boardingPointData';
import {
  VISUAL_ASSIST_SCENARIO_OPTIONS,
  VisualAssistConfigItem,
  VisualAssistScenarioType,
  getStoredVisualAssists,
  getVisualAssistScenarioOption,
  saveStoredVisualAssists
} from '@/src/data/visualAssistData';

interface ProjectVisualAssistModalProps {
  isOpen: boolean;
  project: CreatedProjectData | null;
  onClose: () => void;
  onSuccess?: (msg: string) => void;
}

export function ProjectVisualAssistModal({
  isOpen,
  project,
  onClose,
  onSuccess
}: ProjectVisualAssistModalProps) {
  const [scenarios, setScenarios] = useState<VisualAssistConfigItem[]>([]);
  const [activeScenarioId, setActiveScenarioId] = useState<string | null>(null);
  const [availableCameras, setAvailableCameras] = useState<BoardingCameraOption[]>([]);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);

  // 关联摄像头多选弹窗状态
  const [isPickingCameras, setIsPickingCameras] = useState(false);
  const [selectedCameraIds, setSelectedCameraIds] = useState<string[]>([]);
  const [cameraSearch, setCameraSearch] = useState('');

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 2500);
  };

  useEffect(() => {
    if (!isOpen || !project) return;
    const loadedScenarios = getStoredVisualAssists(project.id);
    const cameras = getAllAvailableCameraDevices();
    setScenarios(loadedScenarios);
    setActiveScenarioId(loadedScenarios[0]?.id || null);
    setAvailableCameras(cameras);
    setValidationError(null);
    setIsPickingCameras(false);
    setSelectedCameraIds([]);
    setCameraSearch('');
  }, [isOpen, project]);

  const activeScenario = useMemo(() => {
    if (!scenarios.length) return null;
    return scenarios.find(s => s.id === activeScenarioId) || scenarios[0];
  }, [scenarios, activeScenarioId]);

  const cameraMap = useMemo(() => {
    const map = new Map<string, BoardingCameraOption>();
    availableCameras.forEach(c => map.set(c.id, c));
    return map;
  }, [availableCameras]);

  const enabledCount = useMemo(() => scenarios.filter(s => s.enabled).length, [scenarios]);

  const totalBoundCameras = useMemo(() => {
    const ids = new Set<string>();
    scenarios.forEach(s => s.cameraDeviceIds.forEach(id => ids.add(id)));
    return ids.size;
  }, [scenarios]);

  // 新增视频辅助应用场景
  const handleAddScenario = () => {
    if (!project) return;
    const nextNum = scenarios.length + 1;
    const newId = `VA-${project.id}-${Date.now().toString().slice(-4)}`;
    const defaultOpt = getVisualAssistScenarioOption('boarding_count');
    const newItem: VisualAssistConfigItem = {
      id: newId,
      projectId: project.id,
      code: `VA-${String(nextNum).padStart(2, '0')}`,
      name: `登船点辅助点人数 ${nextNum}`,
      scenarioType: defaultOpt.value,
      enabled: true,
      targetLocation: '',
      cameraDeviceIds: [],
      statMode: defaultOpt.defaultStatMode,
      confidenceThreshold: 85,
      remark: '',
      updatedAt: new Date().toISOString().replace('T', ' ').substring(0, 19)
    };
    setScenarios(prev => [...prev, newItem]);
    setActiveScenarioId(newId);
    setValidationError(null);
  };

  // 删除视频辅助场景
  const handleDeleteScenario = (scenarioId: string) => {
    const remaining = scenarios.filter(s => s.id !== scenarioId);
    setScenarios(remaining);
    if (activeScenarioId === scenarioId) {
      setActiveScenarioId(remaining[0]?.id || null);
    }
    setValidationError(null);
  };

  // 更新当前选中场景
  const updateActiveScenario = (updater: (prev: VisualAssistConfigItem) => VisualAssistConfigItem) => {
    if (!activeScenario) return;
    const targetId = activeScenario.id;
    const nowStr = new Date().toISOString().replace('T', ' ').substring(0, 19);
    setScenarios(prev =>
      prev.map(item => (item.id === targetId ? { ...updater(item), updatedAt: nowStr } : item))
    );
    setValidationError(null);
  };

  // 切换应用场景分类
  const handleChangeScenarioType = (newType: VisualAssistScenarioType) => {
    const opt = getVisualAssistScenarioOption(newType);
    updateActiveScenario(prev => ({
      ...prev,
      scenarioType: newType,
      statMode: opt.defaultStatMode
    }));
  };

  // 打开关联摄像头选择器
  const handleOpenCameraPicker = () => {
    setIsPickingCameras(true);
    setSelectedCameraIds([]);
    setCameraSearch('');
  };

  // 当前项目各场景的摄像头占用映射
  const cameraUsageMap = useMemo(() => {
    const usage = new Map<string, { scenarioId: string; scenarioName: string }>();
    scenarios.forEach(sc => {
      sc.cameraDeviceIds.forEach(camId => {
        usage.set(camId, { scenarioId: sc.id, scenarioName: sc.name });
      });
    });
    return usage;
  }, [scenarios]);

  const filteredCameraList = useMemo(() => {
    const kw = cameraSearch.toLowerCase().trim();
    const list = availableCameras.filter(cam => {
      if (!kw) return true;
      return (
        cam.name.toLowerCase().includes(kw) ||
        cam.code.toLowerCase().includes(kw) ||
        cam.location.toLowerCase().includes(kw) ||
        (cam.modelCategory || '').toLowerCase().includes(kw)
      );
    });

    return list.slice().sort((a, b) => {
      const aUsed = cameraUsageMap.has(a.id);
      const bUsed = cameraUsageMap.has(b.id);
      if (aUsed && !bUsed) return 1;
      if (!aUsed && bUsed) return -1;
      return 0;
    });
  }, [availableCameras, cameraSearch, cameraUsageMap]);

  const selectableCameras = useMemo(() => {
    return filteredCameraList.filter(cam => !cameraUsageMap.has(cam.id));
  }, [filteredCameraList, cameraUsageMap]);

  const isAllSelectableChecked = useMemo(() => {
    if (selectableCameras.length === 0) return false;
    return selectableCameras.every(cam => selectedCameraIds.includes(cam.id));
  }, [selectableCameras, selectedCameraIds]);

  const handleToggleSelectAll = () => {
    if (isAllSelectableChecked) {
      setSelectedCameraIds([]);
    } else {
      setSelectedCameraIds(selectableCameras.map(c => c.id));
    }
  };

  const handleToggleCameraSelect = (camId: string, isDisabled: boolean) => {
    if (isDisabled) return;
    setSelectedCameraIds(prev =>
      prev.includes(camId) ? prev.filter(id => id !== camId) : [...prev, camId]
    );
  };

  const handleConfirmBatchAdd = () => {
    if (!activeScenario || selectedCameraIds.length === 0) {
      setIsPickingCameras(false);
      return;
    }

    updateActiveScenario(prev => ({
      ...prev,
      cameraDeviceIds: Array.from(new Set([...prev.cameraDeviceIds, ...selectedCameraIds]))
    }));

    showToast(`已关联 ${selectedCameraIds.length} 台摄像头设备`);
    setIsPickingCameras(false);
    setSelectedCameraIds([]);
  };

  const handleRemoveCamera = (camId: string) => {
    updateActiveScenario(prev => ({
      ...prev,
      cameraDeviceIds: prev.cameraDeviceIds.filter(id => id !== camId)
    }));
  };

  // 保存配置
  const handleSaveConfigs = () => {
    if (!project) return;

    for (const sc of scenarios) {
      if (!sc.name.trim()) {
        setActiveScenarioId(sc.id);
        setValidationError(`场景【${sc.code}】名称不能为空`);
        return;
      }
      if (sc.enabled && sc.cameraDeviceIds.length === 0) {
        setActiveScenarioId(sc.id);
        setValidationError(`【${sc.name}】已启用视觉辅助，请关联至少一台摄像头设备`);
        return;
      }
    }

    saveStoredVisualAssists(project.id, scenarios);
    showToast('视觉辅助配置已保存');
    if (onSuccess) {
      onSuccess(
        `【${project.name}】视觉辅助配置已保存（共 ${scenarios.length} 个视频辅助应用场景，已启用 ${enabledCount} 个）`
      );
    }
    setTimeout(() => {
      onClose();
    }, 450);
  };

  if (!isOpen || !project) return null;

  const activeScenarioOption = activeScenario
    ? getVisualAssistScenarioOption(activeScenario.scenarioType)
    : null;

  const renderCameraCard = (camId: string) => {
    const cam = cameraMap.get(camId) || {
      id: camId,
      code: camId,
      name: `摄像头 ${camId}`,
      location: '视频辅助点位',
      modelCategory: '视觉识别流',
      status: '在线' as const
    };

    return (
      <div
        key={camId}
        className="p-2.5 rounded-xl border border-cyan-200/90 bg-cyan-50/40 hover:border-cyan-400 flex items-center justify-between gap-2 transition-all"
      >
        <div className="space-y-0.5 min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="font-mono text-[11px] font-bold px-1.5 py-0.2 rounded shrink-0 text-cyan-900 bg-cyan-100">
              {cam.code}
            </span>
            <span className="font-bold text-xs text-slate-900 truncate" title={cam.name}>
              {cam.name}
            </span>
            <span
              className={`text-[10px] font-semibold px-1.5 py-0.2 rounded shrink-0 ${
                cam.status === '在线'
                  ? 'bg-emerald-100 text-emerald-700'
                  : 'bg-slate-200 text-slate-600'
              }`}
            >
              {cam.status}
            </span>
          </div>
          <div className="text-[11px] text-slate-500 truncate" title={cam.location}>
            {cam.location}
          </div>
        </div>

        <button
          type="button"
          onClick={() => handleRemoveCamera(camId)}
          className="text-slate-400 hover:text-rose-600 p-1 rounded-lg hover:bg-rose-50 transition-colors cursor-pointer shrink-0"
          title="解除关联"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4 overflow-y-auto animate-in fade-in duration-200 select-none">
      <div
        className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-150"
        onClick={e => e.stopPropagation()}
      >
        {/* Toast */}
        {toastMessage && (
          <div className="fixed top-10 right-10 z-60 bg-slate-900 text-white text-xs px-4 py-2 rounded-lg shadow-xl flex items-center gap-2 border border-slate-700 animate-in fade-in duration-150">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{toastMessage}</span>
          </div>
        )}

        {/* 顶部 Header */}
        <div className="flex items-center justify-between px-6 py-3.5 border-b border-slate-200 bg-slate-50/90 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-cyan-600 text-white flex items-center justify-center shadow-xs">
              <ScanEye className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-slate-900">视觉辅助配置</h2>
                <span className="px-2 py-0.5 rounded-md bg-cyan-50 text-cyan-700 border border-cyan-200 text-[11px] font-semibold">
                  视频辅助独立应用场景
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 transition-colors cursor-pointer"
            title="关闭"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 项目名称与新增场景栏 */}
        <div className="px-6 py-3 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="text-xs font-bold px-2.5 py-0.5 rounded-md bg-blue-600 text-white shrink-0">
              项目名称
            </span>
            <h3 className="text-sm font-extrabold text-slate-900 truncate">{project.name}</h3>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-xs text-slate-500 font-mono">
              已启用 <strong className="text-cyan-700">{enabledCount}/{scenarios.length}</strong> 场景 ·{' '}
              关联 <strong className="text-slate-800">{totalBoundCameras}</strong> 路摄像头
            </span>

            <button
              type="button"
              onClick={handleAddScenario}
              className="px-3 py-1.5 bg-cyan-600 hover:bg-cyan-700 text-white rounded-lg text-xs font-semibold transition-colors flex items-center gap-1 shadow-2xs cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>新增视频辅助场景</span>
            </button>
          </div>
        </div>

        {/* 校验提示 */}
        {validationError && (
          <div className="px-6 py-2 bg-rose-50 border-b border-rose-200 flex items-center justify-between gap-3 text-xs text-rose-700 shrink-0">
            <div className="flex items-center gap-1.5 font-medium">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{validationError}</span>
            </div>
            <button
              type="button"
              onClick={() => setValidationError(null)}
              className="text-rose-400 hover:text-rose-600 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* 主体区域：左侧应用场景列表 + 右侧独立场景配置区 */}
        <div className="flex-1 flex flex-col md:flex-row overflow-hidden bg-slate-50/40 min-h-0">
          {/* 左侧：视频辅助应用场景列表 */}
          <div className="w-full md:w-72 border-b md:border-b-0 md:border-r border-slate-200 bg-slate-50/80 flex flex-col shrink-0 max-h-52 md:max-h-none">
            <div className="px-4 py-2.5 border-b border-slate-200/80 flex items-center justify-between shrink-0">
              <span className="text-xs font-bold text-slate-700">视频辅助场景列表</span>
              <span className="text-[11px] text-slate-500 font-mono">{scenarios.length}</span>
            </div>

            <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
              {scenarios.length === 0 ? (
                <div className="py-8 px-3 text-center border-2 border-dashed border-slate-200 rounded-xl bg-white text-xs text-slate-400">
                  暂无视频辅助场景
                </div>
              ) : (
                scenarios.map((sc, index) => {
                  const isActive = activeScenario?.id === sc.id;
                  const opt = getVisualAssistScenarioOption(sc.scenarioType);

                  return (
                    <div
                      key={sc.id}
                      onClick={() => setActiveScenarioId(sc.id)}
                      className={`p-2.5 rounded-xl border transition-all cursor-pointer group ${
                        isActive
                          ? 'bg-white border-cyan-500 ring-1 ring-cyan-500/30 shadow-xs'
                          : 'bg-white/80 border-slate-200 hover:border-slate-300 hover:bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${
                              !sc.enabled
                                ? 'bg-slate-300'
                                : sc.cameraDeviceIds.length > 0
                                  ? 'bg-emerald-500'
                                  : 'bg-amber-500'
                            }`}
                          />
                          <span className="font-mono text-[10px] font-bold text-slate-500 bg-slate-100 px-1.5 py-0.2 rounded shrink-0">
                            {sc.code || `VA-${String(index + 1).padStart(2, '0')}`}
                          </span>
                          <span
                            className={`px-1.5 py-0.2 rounded border text-[10px] font-semibold truncate ${opt.badgeColor}`}
                          >
                            {opt.shortLabel}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={e => {
                            e.stopPropagation();
                            handleDeleteScenario(sc.id);
                          }}
                          className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded opacity-70 group-hover:opacity-100 transition-colors cursor-pointer shrink-0"
                          title="删除场景"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="font-bold text-xs text-slate-900 mt-1.5 truncate" title={sc.name}>
                        {sc.name || '未命名视频辅助场景'}
                      </div>

                      <div className="mt-2 pt-1.5 border-t border-slate-100 flex items-center justify-between gap-1 text-[11px]">
                        <span className="px-1.5 py-0.2 rounded bg-cyan-50 text-cyan-700 font-semibold font-mono">
                          摄像头 {sc.cameraDeviceIds.length}
                        </span>
                        <span
                          className={`text-[10px] font-semibold shrink-0 ${
                            !sc.enabled
                              ? 'text-slate-400'
                              : sc.cameraDeviceIds.length > 0
                                ? 'text-emerald-600'
                                : 'text-amber-600'
                          }`}
                        >
                          {!sc.enabled
                            ? '已停用'
                            : sc.cameraDeviceIds.length > 0
                              ? '已就绪'
                              : '待配摄像头'}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* 右侧：视频辅助场景详情与摄像头配置 */}
          <div className="flex-1 overflow-y-auto p-5 bg-white">
            {activeScenario && activeScenarioOption ? (
              <div className="border border-slate-200 rounded-2xl bg-slate-50/40 overflow-hidden">
                {/* 头部：场景基本信息 */}
                <div className="p-4 bg-white border-b border-slate-200 space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-cyan-600 text-white">
                        {activeScenario.code}
                      </span>
                      <span className="font-bold text-sm text-slate-900">视频辅助应用场景配置</span>
                    </div>

                    <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={activeScenario.enabled}
                        onChange={e =>
                          updateActiveScenario(prev => ({ ...prev, enabled: e.target.checked }))
                        }
                        className="w-3.5 h-3.5 accent-cyan-600 rounded cursor-pointer"
                      />
                      <span>启用该场景</span>
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        场景名称 <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        value={activeScenario.name}
                        onChange={e =>
                          updateActiveScenario(prev => ({ ...prev, name: e.target.value }))
                        }
                        placeholder="如：1# 左舷主梯口辅助点人数"
                        className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-cyan-500 font-medium text-slate-900"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        应用场景分类
                      </label>
                      <select
                        value={activeScenarioOption.value}
                        onChange={e =>
                          handleChangeScenarioType(e.target.value as VisualAssistScenarioType)
                        }
                        className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-cyan-500 font-medium text-slate-900 cursor-pointer"
                      >
                        {VISUAL_ASSIST_SCENARIO_OPTIONS.map(opt => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* 场景定位说明条 */}
                  <div className="px-3 py-2 rounded-lg bg-cyan-50/70 border border-cyan-100 text-[11px] text-cyan-900 flex items-start gap-2">
                    <Info className="w-3.5 h-3.5 text-cyan-600 shrink-0 mt-0.5" />
                    <span>{activeScenarioOption.description}</span>
                  </div>
                </div>

                {/* 关联摄像头设备配置区 */}
                <div className="p-4">
                  <div
                    className={`border rounded-xl p-3.5 bg-white space-y-3 transition-colors ${
                      activeScenario.enabled ? 'border-cyan-200' : 'border-slate-200'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
                      <div className="flex items-center gap-1.5">
                        <Video className="w-4 h-4 text-cyan-600" />
                        <h5 className="font-bold text-xs text-slate-900">关联摄像头设备</h5>
                        <span className="px-1.5 py-0.2 rounded-full text-[11px] font-bold bg-cyan-100 text-cyan-800 font-mono">
                          {activeScenario.cameraDeviceIds.length}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={handleOpenCameraPicker}
                        className="px-2.5 py-1 text-xs bg-cyan-600 hover:bg-cyan-700 text-white rounded-lg transition-colors flex items-center gap-1 cursor-pointer font-semibold"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>关联摄像头</span>
                      </button>
                    </div>

                    {activeScenario.cameraDeviceIds.length > 0 ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {activeScenario.cameraDeviceIds.map(camId => renderCameraCard(camId))}
                      </div>
                    ) : (
                      <div className="py-7 text-center border-2 border-dashed border-cyan-200/70 rounded-xl text-slate-400 text-xs">
                        暂未关联摄像头设备，请点击右上角【关联摄像头】添加视频源
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="h-full min-h-[260px] flex flex-col items-center justify-center text-slate-400 space-y-2">
                <ScanEye className="w-8 h-8 text-slate-300" />
                <p className="text-xs">点击上方【新增视频辅助场景】开始配置</p>
              </div>
            )}
          </div>
        </div>

        {/* 底部操作栏 */}
        <div className="px-6 py-3 border-t border-slate-200 bg-slate-50/90 flex items-center justify-between shrink-0">
          <div className="text-xs text-slate-500 flex items-center gap-1.5">
            <Info className="w-4 h-4 text-cyan-600 shrink-0" />
            <span>保存后视频辅助应用场景与摄像头联动配置实时生效</span>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 border border-slate-200 text-slate-600 hover:bg-slate-100 rounded-xl text-xs font-medium transition-colors cursor-pointer"
            >
              取消
            </button>
            <button
              type="button"
              onClick={handleSaveConfigs}
              className="px-5 py-1.5 bg-cyan-600 hover:bg-cyan-700 text-white rounded-xl text-xs font-semibold transition-colors flex items-center gap-1.5 shadow-sm cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>保存配置</span>
            </button>
          </div>
        </div>
      </div>

      {/* 关联摄像头设备多选弹窗 */}
      {isPickingCameras && activeScenario && (
        <div
          className="fixed inset-0 z-60 flex items-center justify-center bg-slate-950/60 p-4"
          onClick={() => setIsPickingCameras(false)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-xl p-5 space-y-3.5 animate-in zoom-in-95 duration-150"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <div className="flex items-center gap-2 font-bold text-sm text-slate-900">
                <Video className="w-4 h-4 text-cyan-600" />
                <span>为【{activeScenario.name}】关联摄像头设备</span>
              </div>
              <button
                type="button"
                onClick={() => setIsPickingCameras(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-2.5">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="搜索摄像头名称、编号或安装位置"
                  value={cameraSearch}
                  onChange={e => setCameraSearch(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-cyan-500"
                />
              </div>

              {selectableCameras.length > 0 && (
                <button
                  type="button"
                  onClick={handleToggleSelectAll}
                  className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 transition-colors flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  {isAllSelectableChecked ? (
                    <>
                      <CheckSquare className="w-3.5 h-3.5 text-cyan-600" />
                      <span>取消全选</span>
                    </>
                  ) : (
                    <>
                      <Square className="w-3.5 h-3.5 text-slate-400" />
                      <span>全选</span>
                    </>
                  )}
                </button>
              )}
            </div>

            <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-xl">
              {filteredCameraList.map(cam => {
                const usage = cameraUsageMap.get(cam.id);
                const isDisabled = !!usage;
                const isChecked = selectedCameraIds.includes(cam.id);

                let disabledReason = '';
                if (usage) {
                  disabledReason =
                    usage.scenarioId === activeScenario.id
                      ? '当前已关联'
                      : `${usage.scenarioName}占用`;
                }

                return (
                  <div
                    key={cam.id}
                    onClick={() => handleToggleCameraSelect(cam.id, isDisabled)}
                    className={`p-2.5 flex items-center justify-between gap-2 transition-colors ${
                      isDisabled
                        ? 'bg-slate-50/80 cursor-not-allowed opacity-75'
                        : 'hover:bg-cyan-50/40 cursor-pointer'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="shrink-0">
                        {isDisabled ? (
                          <Ban className="w-4 h-4 text-slate-300" />
                        ) : isChecked ? (
                          <CheckSquare className="w-4 h-4 text-cyan-600" />
                        ) : (
                          <Square className="w-4 h-4 text-slate-300" />
                        )}
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold text-cyan-800 bg-cyan-50 px-1.5 py-0.2 rounded shrink-0">
                            {cam.code}
                          </span>
                          <span
                            className={`font-semibold text-xs truncate ${
                              isDisabled ? 'text-slate-400' : 'text-slate-900'
                            }`}
                          >
                            {cam.name}
                          </span>
                          <span
                            className={`text-[10px] font-semibold px-1.5 py-0.2 rounded shrink-0 ${
                              cam.status === '在线'
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-slate-100 text-slate-500'
                            }`}
                          >
                            {cam.status}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                          {cam.location}
                        </div>
                      </div>
                    </div>

                    <div className="shrink-0 pl-2">
                      {isDisabled ? (
                        <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-slate-100 text-slate-500">
                          {disabledReason}
                        </span>
                      ) : isChecked ? (
                        <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-cyan-100 text-cyan-800">
                          已选
                        </span>
                      ) : null}
                    </div>
                  </div>
                );
              })}

              {filteredCameraList.length === 0 && (
                <div className="py-10 text-center text-slate-400 text-xs">
                  未找到匹配摄像头设备
                </div>
              )}
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-slate-100">
              <span className="text-xs text-slate-500">
                已选 <b className="text-cyan-600 font-mono">{selectedCameraIds.length}</b> 台
              </span>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsPickingCameras(false)}
                  className="px-3.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="button"
                  disabled={selectedCameraIds.length === 0}
                  onClick={handleConfirmBatchAdd}
                  className={`px-4 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                    selectedCameraIds.length === 0
                      ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                      : 'bg-cyan-600 hover:bg-cyan-700 text-white shadow-xs'
                  }`}
                >
                  确认关联 ({selectedCameraIds.length})
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
