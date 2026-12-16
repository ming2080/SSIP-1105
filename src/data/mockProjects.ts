import { CreatedProjectData } from '@/src/components/views/CreateProjectModal';
import { APP_EVENTS, emitAppEvent } from '@/src/lib/eventBus';

export const MOCK_PROJECTS: CreatedProjectData[] = [
  { 
    id: 'PRJ-2026-LNG01', 
    name: '17.4万m³ 薄膜型大型LNG船 1号舰', 
    shipType: '清洁能源运输', 
    status: 'in_progress', 
    progress: 45, 
    startDate: '2026-03-01', 
    endDate: '2027-08-30', 
    manager: '王建国',
    safetyOfficer: '黄潘增、李建峰',
    regionalSafetyOfficerIds: ['huangpz', 'lijf'],
    regionalSafetyOfficerNames: ['黄潘增', '李建峰'],
    shipCode: 'HULL-LNG-174',
    datum: 'Datum P0 (X:-120, Z:60)',
    dockingArea: '东南造船厂',
    phase: '合拢焊接',
    version: 'V2.1 (合拢合口焊接)',
    devices: '读卡(12) 激励(6) 四合一(8) 烟感(16)',
    fence: '1号龙门吊立体警戒区',
    personnel: 18,
    description: '采用 GTT NO96 薄膜型绝热系统，首批两座液化天然气运输船建造标段。',
    parameters: {
      loa: '295.0',
      beam: '45.0',
      depth: '26.25',
      draft: '11.5',
      displacement: '118,000 吨',
      speed: '19.5 节',
      power: '双燃料低速机+轴带发电机'
    }
  },
  { 
    id: 'PRJ-2026-BOX12', 
    name: '24,000 TEU 超大型集装箱船', 
    shipType: '集装箱班轮', 
    status: 'planning', 
    progress: 5, 
    startDate: '2026-09-01', 
    endDate: '2028-02-15', 
    manager: '李海波',
    safetyOfficer: '黄潘增、李建峰',
    regionalSafetyOfficerIds: ['huangpz', 'lijf'],
    regionalSafetyOfficerNames: ['黄潘增', '李建峰'],
    shipCode: 'HULL-BOX-240',
    datum: 'Datum P2 (X:-220, Z:-110)',
    dockingArea: '马尾造船厂',
    phase: '系泊试验',
    version: 'V3.0 (系泊电气调试)',
    devices: '读卡(18) 激励(8) 四合一(10) 烟感(24)',
    fence: '舾装防落水围栏',
    personnel: 14,
    description: '全球超大箱位双岛式货船，配装脱硫塔系统及节能减阻水动力套件。',
    parameters: {
      loa: '399.9',
      beam: '61.5',
      depth: '33.2',
      draft: '16.5',
      displacement: '240,000 吨',
      speed: '22.0 节',
      power: 'WinGD 11X92DF 双燃料主机'
    }
  },
  { 
    id: 'PRJ-2026-TANK02', 
    name: '30万吨 VLCC 超大型原油船', 
    shipType: '液体散货', 
    status: 'in_progress', 
    progress: 85, 
    startDate: '2025-11-10', 
    endDate: '2026-10-20', 
    manager: '张明',
    safetyOfficer: '李建峰',
    regionalSafetyOfficerIds: ['lijf'],
    regionalSafetyOfficerNames: ['李建峰'],
    shipCode: 'HULL-VLCC-300',
    datum: 'Datum P4 (X:240, Z:-80)',
    dockingArea: '冠海造船厂',
    phase: '水下舾装',
    version: 'V4.0 (试航前管系试压)',
    devices: '读卡(14) 激励(6) 四合一(6) 烟感(18)',
    fence: '密闭舱受限空间围栏',
    personnel: 9,
    description: '30万吨级原油运输船，主货舱及压载水舱全面应用防爆气体与密闭空间监测。',
    parameters: {
      loa: '333.0',
      beam: '60.0',
      depth: '30.0',
      draft: '20.5',
      displacement: '348,000 吨',
      speed: '15.5 节',
      power: '低速柴油机 + 脱硫塔系统'
    }
  },
  {
    id: 'PRJ-2026-BULK04',
    name: '82,000 DWT 卡姆萨尔型散货船',
    shipType: '干散货运输',
    status: 'in_progress',
    progress: 32,
    startDate: '2026-01-15',
    endDate: '2026-12-30',
    manager: '陈远',
    safetyOfficer: '黄潘增、李建峰',
    regionalSafetyOfficerIds: ['huangpz', 'lijf'],
    regionalSafetyOfficerNames: ['黄潘增', '李建峰'],
    shipCode: 'HULL-BULK-082',
    datum: 'Datum P1 (X:-30, Z:60)',
    dockingArea: '东南造船厂',
    phase: '船台搭载',
    version: 'V1.3 (分段总组搭载)',
    devices: '读卡(8) 激励(4) 四合一(4) 烟感(8)',
    fence: '船台边缘警戒',
    personnel: 7,
    description: '新一代绿色环保宽体浅吃水散货船，符合大开口快速装卸设计标准。',
    parameters: {
      loa: '229.0',
      beam: '32.26',
      depth: '20.35',
      draft: '14.45',
      displacement: '98,000 吨',
      speed: '14.2 节',
      power: 'MAN B&W 6S60ME 柴油机'
    }
  },
  {
    id: 'PRJ-2026-PSV01',
    name: '75M 动力定位平台供应船 (DP-2)',
    shipType: '海洋工程',
    status: 'completed',
    progress: 100,
    startDate: '2025-05-01',
    endDate: '2026-04-18',
    manager: '林峰',
    safetyOfficer: '黄潘增',
    regionalSafetyOfficerIds: ['huangpz'],
    regionalSafetyOfficerNames: ['黄潘增'],
    shipCode: 'HULL-PSV-075',
    datum: 'Datum P3 (X:10, Z:-40)',
    dockingArea: '冠海造船厂',
    phase: '交船交付',
    version: 'V5.0 (竣工交付归档)',
    devices: '读卡(6) 激励(4) 四合一(4) 烟感(8)',
    fence: '已解封交付',
    personnel: 0,
    description: '配备 DP-2 动力定位系统与高压泥浆输送舱，用于深海钻井平台作业支援。',
    parameters: {
      loa: '75.0',
      beam: '16.8',
      depth: '7.5',
      draft: '6.0',
      displacement: '4,200 吨',
      speed: '13.5 节',
      power: '柴电全回转电力推进系统'
    }
  }
];

const PROJECTS_STORAGE_KEY = 'shipyard_projects_v1';

const PROJECT_ID_ALIAS_MAP: Record<string, string> = {
  'PRJ-2026-CTN02': 'PRJ-2026-BOX12',
  'PRJ-2026-BOX02': 'PRJ-2026-BOX12',
  'PRJ-2026-VLCC03': 'PRJ-2026-TANK02',
  'PRJ-2026-TANK03': 'PRJ-2026-TANK02',
};

export function resolveCanonicalProjectId(projectId?: string): string {
  if (!projectId) return '';
  return PROJECT_ID_ALIAS_MAP[projectId] || projectId;
}

export function getEquivalentProjectIds(projectId?: string): string[] {
  if (!projectId) return [];
  const canonical = resolveCanonicalProjectId(projectId);
  const aliases = Object.entries(PROJECT_ID_ALIAS_MAP)
    .filter(([, target]) => target === canonical)
    .map(([alias]) => alias);
  return Array.from(new Set([projectId, canonical, ...aliases]));
}

export function getStoredProjects(): CreatedProjectData[] {
  try {
    const raw = localStorage.getItem(PROJECTS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const seedById = new Map(MOCK_PROJECTS.map(p => [p.id, p]));
        return parsed.map((p: CreatedProjectData) => {
          if (Object.prototype.hasOwnProperty.call(p, 'regionalSafetyOfficerIds')) {
            return p;
          }
          const seed = seedById.get(p.id);
          return {
            ...p,
            regionalSafetyOfficerIds: seed?.regionalSafetyOfficerIds ?? [],
            regionalSafetyOfficerNames: seed?.regionalSafetyOfficerNames ?? [],
            safetyOfficer: p.safetyOfficer || seed?.safetyOfficer || ''
          };
        });
      }
    }
  } catch (e) {
    console.warn('Failed to parse stored projects', e);
  }
  try {
    localStorage.setItem(PROJECTS_STORAGE_KEY, JSON.stringify(MOCK_PROJECTS));
  } catch {
    // ignore
  }
  return MOCK_PROJECTS;
}

export function saveStoredProjects(projects: CreatedProjectData[]): void {
  try {
    localStorage.setItem(PROJECTS_STORAGE_KEY, JSON.stringify(projects));
    emitAppEvent(APP_EVENTS.SHIPYARD_PROJECTS_UPDATED, { projects });
  } catch (e) {
    console.error('Failed to save stored projects', e);
  }
}
