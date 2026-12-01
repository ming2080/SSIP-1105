/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * 智慧船厂 - 船舶项目人员视觉辅助（视频辅助）独立应用场景配置数据模型
 * 业务定位：
 * 1. 将原本耦合在登船点配置中的摄像头辅助功能剥离，形成独立的视频辅助应用场景配置中心。
 * 2. 支持按船舶项目配置多个视频辅助应用场景（登船点辅助点人数、作业面人数核验、有限空间出入口监护、劳保穿戴识别、违章与烟火辅助）。
 * 3. 每个应用场景独立关联摄像头设备、设定识别/核验策略与置信度阈值，并可按需关联对应的登船梯口或作业区域。
 */

import { BOARDING_POINTS_STORAGE_KEY, getStoredBoardingPoints } from './boardingPointData';

export type VisualAssistScenarioType =
  | 'boarding_count'
  | 'cabin_occupancy'
  | 'confined_space_guard'
  | 'ppe_compliance'
  | 'behavior_safety';

export interface VisualAssistScenarioOption {
  value: VisualAssistScenarioType;
  label: string;
  shortLabel: string;
  badgeColor: string;
  defaultStatMode: string;
  statModes: string[];
  description: string;
}

export const VISUAL_ASSIST_SCENARIO_OPTIONS: VisualAssistScenarioOption[] = [
  {
    value: 'boarding_count',
    label: '登船点摄像头辅助点人数',
    shortLabel: '登船点人数',
    badgeColor: 'bg-cyan-50 text-cyan-700 border-cyan-200',
    defaultStatMode: '双向客流点人数校核',
    statModes: ['双向客流点人数校核', '仅上船客流复核', '仅下船客流复核', '未刷卡尾随辅助识别'],
    description: '在船舶登船梯口部署视频点人数摄像机，与低频激励器定位数据交叉核验上下船人数。'
  }
];

export const getVisualAssistScenarioOption = (type: VisualAssistScenarioType): VisualAssistScenarioOption => {
  return (
    VISUAL_ASSIST_SCENARIO_OPTIONS.find(opt => opt.value === type) ||
    VISUAL_ASSIST_SCENARIO_OPTIONS[0]
  );
};

export interface VisualAssistConfigItem {
  id: string;
  projectId: string;
  code: string;
  name: string;
  scenarioType: VisualAssistScenarioType;
  enabled: boolean;
  targetLocation: string;
  linkedBoardingPointId?: string;
  cameraDeviceIds: string[];
  statMode: string;
  confidenceThreshold: number;
  remark: string;
  updatedAt: string;
}

export const VISUAL_ASSIST_STORAGE_KEY = 'ship_visual_assist_scenarios_v1';

// 预置各船舶项目默认人员视觉辅助（视频辅助）应用场景配置
export const INITIAL_PROJECT_VISUAL_ASSISTS: Record<string, VisualAssistConfigItem[]> = {
  'PRJ-2026-LNG01': [
    {
      id: 'VA-LNG-01',
      projectId: 'PRJ-2026-LNG01',
      code: 'VA-01',
      name: '1# 左舷主梯口辅助点人数',
      scenarioType: 'boarding_count',
      enabled: true,
      targetLocation: '1号船台左舷主登船舷梯口',
      linkedBoardingPointId: 'BP-LNG-01',
      cameraDeviceIds: ['CAM-BP-01'],
      statMode: '双向客流点人数校核',
      confidenceThreshold: 88,
      remark: '',
      updatedAt: '2026-10-30 09:30:00'
    }
  ],
  'PRJ-2026-BOX12': [
    {
      id: 'VA-BOX-01',
      projectId: 'PRJ-2026-BOX12',
      code: 'VA-01',
      name: '2号码头主舷梯视频辅助点人数',
      scenarioType: 'boarding_count',
      enabled: true,
      targetLocation: '2号码头左舷舾装主舷梯口',
      linkedBoardingPointId: 'BP-BOX-01',
      cameraDeviceIds: ['CAM-BP-03'],
      statMode: '双向客流点人数校核',
      confidenceThreshold: 86,
      remark: '',
      updatedAt: '2026-10-30 09:20:00'
    }
  ],
  'PRJ-2026-TANK02': [
    {
      id: 'VA-TANK-01',
      projectId: 'PRJ-2026-TANK02',
      code: 'VA-01',
      name: '3号码头舾装梯口辅助点人数',
      scenarioType: 'boarding_count',
      enabled: true,
      targetLocation: '3号码头舾装登船主舷梯口',
      linkedBoardingPointId: 'BP-TANK-01',
      cameraDeviceIds: ['CAM-BP-04'],
      statMode: '双向客流点人数校核',
      confidenceThreshold: 85,
      remark: '辅助统计VLCC舾装阶段主登船梯口高峰时段上下船人数',
      updatedAt: '2026-10-30 09:10:00'
    }
  ]
};

const normalizeVisualAssistItem = (item: VisualAssistConfigItem): VisualAssistConfigItem => {
  const scenarioOption = getVisualAssistScenarioOption(item.scenarioType);
  return {
    ...item,
    scenarioType: scenarioOption.value,
    enabled: Boolean(item.enabled),
    targetLocation: item.targetLocation || '',
    cameraDeviceIds: Array.isArray(item.cameraDeviceIds) ? [...item.cameraDeviceIds] : [],
    statMode: item.statMode || scenarioOption.defaultStatMode,
    confidenceThreshold:
      typeof item.confidenceThreshold === 'number' && !Number.isNaN(item.confidenceThreshold)
        ? Math.min(99, Math.max(50, item.confidenceThreshold))
        : 85,
    remark: item.remark || ''
  };
};

// 兼容迁移：如果旧的登船点存储中保留了摄像头关联配置，自动迁入登船点辅助点人数场景
const buildMigratedBoardingCameraScenarios = (projectId: string): VisualAssistConfigItem[] => {
  try {
    const rawBoarding = localStorage.getItem(BOARDING_POINTS_STORAGE_KEY);
    if (!rawBoarding) return [];
    const parsedBoarding = JSON.parse(rawBoarding);
    const points = parsedBoarding?.[projectId];
    if (!Array.isArray(points)) return [];

    const migrated: VisualAssistConfigItem[] = [];
    points.forEach((pt: any, idx: number) => {
      const cams = Array.isArray(pt?.cameraDeviceIds) ? pt.cameraDeviceIds.filter(Boolean) : [];
      if (cams.length > 0 || pt?.cameraAssistEnabled) {
        migrated.push({
          id: `VA-MIG-${pt.id || idx + 1}`,
          projectId,
          code: `VA-${String(migrated.length + 1).padStart(2, '0')}`,
          name: `${pt.name || '登船点'}辅助点人数`,
          scenarioType: 'boarding_count',
          enabled: Boolean(pt.cameraAssistEnabled ?? true),
          targetLocation: pt.locationDesc || pt.name || '登船梯口通道',
          linkedBoardingPointId: pt.id,
          cameraDeviceIds: cams,
          statMode: '双向客流点人数校核',
          confidenceThreshold: 85,
          remark: '由登船点配置迁移至独立视频辅助应用场景',
          updatedAt: pt.updatedAt || new Date().toISOString().replace('T', ' ').substring(0, 19)
        });
      }
    });
    return migrated;
  } catch {
    return [];
  }
};

// 读取指定船舶项目的人员视觉辅助应用场景配置列表
export const getStoredVisualAssists = (projectId: string): VisualAssistConfigItem[] => {
  try {
    const raw = localStorage.getItem(VISUAL_ASSIST_STORAGE_KEY);
    if (raw) {
      const parsed: Record<string, VisualAssistConfigItem[]> = JSON.parse(raw);
      if (Array.isArray(parsed[projectId])) {
        return parsed[projectId].map(normalizeVisualAssistItem);
      }
    }
  } catch (err) {
    console.error('Failed to load stored visual assist scenarios', err);
  }

  const migrated = buildMigratedBoardingCameraScenarios(projectId);
  if (migrated.length > 0) {
    return migrated.map(normalizeVisualAssistItem);
  }

  if (INITIAL_PROJECT_VISUAL_ASSISTS[projectId]) {
    return INITIAL_PROJECT_VISUAL_ASSISTS[projectId].map(normalizeVisualAssistItem);
  }

  const firstBoardingPoint = getStoredBoardingPoints(projectId)[0];
  return [
    {
      id: `VA-${projectId}-01`,
      projectId,
      code: 'VA-01',
      name: `${firstBoardingPoint?.name || '1# 主登船梯口'}辅助点人数`,
      scenarioType: 'boarding_count',
      enabled: false,
      targetLocation: firstBoardingPoint?.locationDesc || '船舶主舷梯人员上下船登录口',
      linkedBoardingPointId: firstBoardingPoint?.id,
      cameraDeviceIds: [],
      statMode: '双向客流点人数校核',
      confidenceThreshold: 85,
      remark: '请关联登船口摄像头设备并启用该视频辅助场景',
      updatedAt: new Date().toISOString().replace('T', ' ').substring(0, 19)
    }
  ];
};

// 保存指定船舶项目的人员视觉辅助应用场景配置列表
export const saveStoredVisualAssists = (projectId: string, list: VisualAssistConfigItem[]) => {
  try {
    let all: Record<string, VisualAssistConfigItem[]> = {};
    const raw = localStorage.getItem(VISUAL_ASSIST_STORAGE_KEY);
    if (raw) {
      all = JSON.parse(raw);
    }
    all[projectId] = list.map(normalizeVisualAssistItem);
    localStorage.setItem(VISUAL_ASSIST_STORAGE_KEY, JSON.stringify(all));
  } catch (err) {
    console.error('Failed to save visual assist scenarios', err);
  }
};
