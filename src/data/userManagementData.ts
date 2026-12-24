/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * 智慧船厂系统用户账号管理与菜单权限配置数据模型
 */

import { ViewType } from '@/src/types';

export type SystemUserRole = 
  | '系统管理员'
  | '造船项目管理员'
  | '车间主任/班组长'
  | '安环巡检员'
  | '外协审核员'
  | '展厅展示员'
  | '普通作业员';

export interface MenuPermissionItem {
  id: ViewType;
  label: string;
  description?: string;
}

export interface MenuPermissionGroup {
  groupId: string;
  groupLabel: string;
  items: MenuPermissionItem[];
}

export const MENU_PERMISSION_GROUPS: MenuPermissionGroup[] = [
  {
    groupId: 'dashboard',
    groupLabel: '驾驶舱',
    items: [
      { id: 'dashboard', label: '驾驶舱（管理工作台）', description: '厂区与在建船舶数字孪生总览' }
    ]
  },
  {
    groupId: 'exhibition',
    groupLabel: '展厅展示',
    items: [
      { id: 'exhibition_dashboard', label: '驾驶舱（展示）', description: '展厅独立全屏驾驶舱，支持与作业面大屏触摸互切、5分钟无操作回厂区首页' },
      { id: 'exhibition_workface', label: '作业看板（展示）', description: '展厅独立大屏看板，默认仅播放部署码头的船舶项目并自动轮播' }
    ]
  },
  {
    groupId: 'shipbuilding',
    groupLabel: '船舶建造',
    items: [
      { id: 'project_overview', label: '建造总览' },
      { id: 'projects', label: '船舶项目' },
      { id: 'personnel_mgmt', label: '人员管理' },
      { id: 'models', label: '船模管理' }
    ]
  },
  {
    groupId: 'inspection',
    groupLabel: '定位巡检',
    items: [
      { id: 'personnel', label: '人员定位' },
      { id: 'personnel_track', label: '人员轨迹' }
    ]
  },
  {
    groupId: 'safety',
    groupLabel: '安全管控',
    items: [
      { id: 'alarm_analysis', label: '告警分析' },
      { id: 'alarms', label: '告警策略' },
      { id: 'alarm_records', label: '告警处置' }
    ]
  },
  {
    groupId: 'equipment',
    groupLabel: '设备管理',
    items: [
      { id: 'tags', label: '定位标签' },
      { id: 'devices', label: '物联设备' }
    ]
  },
  {
    groupId: 'job_group',
    groupLabel: '作业管理',
    items: [
      { id: 'job_permits', label: '作业票管理' },
      { id: 'gas_detection', label: '气体检测管理' },
      { id: 'job_approval', label: '作业票审批' }
    ]
  },
  {
    groupId: 'workface_menu',
    groupLabel: '作业区域',
    items: [
      { id: 'workface_screen', label: '作业看板' },
      { id: 'workface_config', label: '区域划分' },
      { id: 'fence', label: '电子围栏' }
    ]
  },
  {
    groupId: 'overtime_group',
    groupLabel: '加班管理',
    items: [
      { id: 'overtime', label: '加班管理' }
    ]
  },
  {
    groupId: 'system',
    groupLabel: '系统管理',
    items: [
      { id: 'team_mgmt', label: '组织管理' },
      { id: 'user_mgmt', label: '用户管理' },
      { id: 'system_notifications', label: '系统通知', description: '系统管理员全量站内通知监控、处理与管理中心' }
    ]
  }
];

export const ALL_MENU_PERMISSION_IDS: ViewType[] = MENU_PERMISSION_GROUPS.flatMap(g => g.items.map(i => i.id));

export type PermitApprovalRole =
  | '作业部门负责人'
  | '安全环保部区域安全员'
  | '安全环保部负责人'
  | '生产管理部项目经理'
  | '作业完工验收人';

export type ApprovalDeptScope = 'own_dept' | 'all_depts';

export interface PermitApprovalRoleMeta {
  id: PermitApprovalRole;
  label: string;
  shortLabel: string;
  description: string;
  badgeClass: string;
  defaultDeptScope: ApprovalDeptScope;
}

export const PERMIT_APPROVAL_ROLE_OPTIONS: PermitApprovalRoleMeta[] = [
  {
    id: '作业部门负责人',
    label: '作业部门负责人',
    shortLabel: '部门负责人',
    description: '一级第1级 / 二级主审节点，负责核验现场通风、交底与人员定员',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
    defaultDeptScope: 'own_dept'
  },
  {
    id: '安全环保部负责人',
    label: '安全环保部负责人',
    shortLabel: '安环负责人',
    description: '一级第3级审批节点，审查高危专项方案、应急救援与双重许可核验',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    defaultDeptScope: 'all_depts'
  },
  {
    id: '生产管理部项目经理',
    label: '生产管理部项目经理',
    shortLabel: '项目经理',
    description: '一级第4级终审签发节点，统筹船舶工序无交叉冲突与24小时有效窗口',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    defaultDeptScope: 'all_depts'
  },
  {
    id: '作业完工验收人',
    label: '作业完工验收人',
    shortLabel: '完工验收',
    description: '作业完工报验后执行现场清点核验、确认验收闭环或退回整改',
    badgeClass: 'bg-teal-50 text-teal-700 border-teal-200',
    defaultDeptScope: 'all_depts'
  }
];

export const ALL_PERMIT_APPROVAL_ROLES: PermitApprovalRole[] = PERMIT_APPROVAL_ROLE_OPTIONS.map(r => r.id);

export interface SystemUser {
  userId: number | string;
  userName: string;
  nickName: string;
  deptName: string;
  phonenumber: string;
  status: '0' | '1' | 'enabled' | 'disabled';
  createTime: string;

  id?: string;
  username?: string;
  name?: string;
  phone?: string;
  empId?: string;
  empCode?: string;
  empName?: string;
  empPostName?: string;
  deptId?: string;
  companyName?: string;
  accountType?: 'personal' | 'public_terminal';
  role?: SystemUserRole;
  roles?: SystemUserRole[];
  permitApprovalRoles?: PermitApprovalRole[];
  managedProjectIds?: string[];
  approvalDeptScope?: ApprovalDeptScope;
  password?: string;
  remarks?: string;
  createdAt?: string;
  lastLoginTime?: string;
  lastLoginIp?: string;
  permissions?: string[];
  menuPermissions?: ViewType[];
  defaultView?: ViewType;
}

export const ROLE_MENU_DEFAULTS: Record<SystemUserRole, { menuPermissions: ViewType[]; defaultView: ViewType }> = {
  '系统管理员': {
    menuPermissions: [...ALL_MENU_PERMISSION_IDS],
    defaultView: 'dashboard'
  },
  '造船项目管理员': {
    menuPermissions: [
      'dashboard', 'exhibition_dashboard', 'exhibition_workface',
      'project_overview', 'projects', 'personnel_mgmt', 'models',
      'job_permits', 'gas_detection', 'job_approval',
      'personnel', 'workface_screen', 'workface_config', 'fence'
    ],
    defaultView: 'dashboard'
  },
  '车间主任/班组长': {
    menuPermissions: [
      'dashboard', 'projects', 'personnel_mgmt',
      'job_permits', 'gas_detection', 'job_approval',
      'personnel', 'personnel_track',
      'tags', 'workface_screen', 'overtime'
    ],
    defaultView: 'dashboard'
  },
  '安环巡检员': {
    menuPermissions: [
      'dashboard', 'exhibition_dashboard', 'exhibition_workface',
      'job_permits', 'gas_detection', 'job_approval',
      'personnel', 'personnel_track', 'alarm_analysis', 'alarms', 'alarm_records',
      'workface_screen', 'workface_config', 'fence'
    ],
    defaultView: 'dashboard'
  },
  '外协审核员': {
    menuPermissions: ['dashboard', 'personnel_mgmt', 'personnel', 'tags'],
    defaultView: 'personnel_mgmt'
  },
  '展厅展示员': {
    menuPermissions: ['exhibition_dashboard', 'exhibition_workface'],
    defaultView: 'exhibition_dashboard'
  },
  '普通作业员': {
    menuPermissions: ['dashboard', 'personnel'],
    defaultView: 'dashboard'
  }
};

export const INITIAL_SYSTEM_USERS: SystemUser[] = [
  {
    userId: 1,
    userName: 'admin',
    nickName: '林建国',
    deptName: '东南船厂',
    phonenumber: '13905910001',
    status: '0',
    createTime: '2026-01-01 09:00:00',
    id: 'USR-001',
    username: 'admin',
    name: '林建国',
    phone: '13905910001',
    empId: 'EMP-1000',
    empCode: 'DN-8000',
    empName: '林建国',
    empPostName: '项目管理',
    deptId: 'DEPT-001',
    companyName: '东南船厂',
    accountType: 'personal',
    role: '系统管理员',
    permitApprovalRoles: [...ALL_PERMIT_APPROVAL_ROLES],
    approvalDeptScope: 'all_depts',
    createdAt: '2026-01-01 09:00:00',
    lastLoginTime: '2026-09-14 17:45:12',
    lastLoginIp: '192.168.10.125',
    remarks: '最高系统管理员（全厂作业票审批兜底授权）',
    menuPermissions: [...ALL_MENU_PERMISSION_IDS],
    defaultView: 'dashboard'
  },
  {
    userId: 145,
    userName: 'huangpz',
    nickName: '黄潘增',
    deptName: '安环部 / 船坞码头安全督查巡检组',
    phonenumber: '13705910045',
    status: '0',
    createTime: '2026-05-06 17:37:04',
    id: 'USR-145',
    username: 'huangpz',
    name: '黄潘增',
    phone: '13705910045',
    empId: 'EMP-1004',
    empCode: 'DN-8004',
    empName: '黄潘增',
    empPostName: '安全员',
    deptId: 'DEPT-0401',
    companyName: '东南船厂',
    accountType: 'personal',
    role: '安环巡检员',
    permitApprovalRoles: ['作业完工验收人'],
    approvalDeptScope: 'all_depts',
    createdAt: '2026-05-06 17:37:04',
    lastLoginTime: '2026-09-14 16:10:05',
    lastLoginIp: '192.168.10.142',
    remarks: '码头安全督查与区域安全员签批',
    menuPermissions: ROLE_MENU_DEFAULTS['安环巡检员'].menuPermissions,
    defaultView: 'dashboard'
  },
  {
    userId: 147,
    userName: 'lijf',
    nickName: '李建峰',
    deptName: '安环部',
    phonenumber: '13850020401',
    status: '0',
    createTime: '2026-02-18 09:15:00',
    id: 'USR-147',
    username: 'lijf',
    name: '李建峰',
    phone: '13850020401',
    empId: 'EMP-1016',
    empCode: 'DN-8016',
    empName: '李建峰',
    empPostName: '安全管理',
    deptId: 'DEPT-040',
    companyName: '东南船厂',
    accountType: 'personal',
    role: '安环巡检员',
    permitApprovalRoles: ['安全环保部负责人', '作业完工验收人'],
    approvalDeptScope: 'all_depts',
    createdAt: '2026-02-18 09:15:00',
    lastLoginTime: '2026-09-15 09:12:00',
    lastLoginIp: '192.168.10.118',
    remarks: '安环部负责人，负责一级有限空间第3级审批与安全把关',
    menuPermissions: ROLE_MENU_DEFAULTS['安环巡检员'].menuPermissions,
    defaultView: 'dashboard'
  },
  {
    userId: 102,
    userName: 'yangpl',
    nickName: '杨培林',
    deptName: '制造部 / 船体装配二班',
    phonenumber: '13799308821',
    status: '0',
    createTime: '2026-03-15 10:20:00',
    id: 'USR-002',
    username: 'yangpl',
    name: '杨培林',
    phone: '13799308821',
    empId: 'EMP-1011',
    empCode: 'DN-8011',
    empName: '杨培林',
    empPostName: '项目管理',
    deptId: 'DEPT-0102',
    companyName: '东南船厂',
    accountType: 'personal',
    role: '造船项目管理员',
    permitApprovalRoles: ['生产管理部项目经理', '作业完工验收人'],
    approvalDeptScope: 'all_depts',
    createdAt: '2026-03-15 10:20:00',
    lastLoginTime: '2026-09-14 15:30:20',
    lastLoginIp: '192.168.10.168',
    remarks: '造船项目经理，负责一级有限空间终审签发与完工验收',
    menuPermissions: ROLE_MENU_DEFAULTS['造船项目管理员'].menuPermissions,
    defaultView: 'dashboard'
  },
  {
    userId: 106,
    userName: 'zhangds',
    nickName: '张德胜',
    deptName: '制造部',
    phonenumber: '13850020101',
    status: '0',
    createTime: '2026-03-20 08:50:00',
    id: 'USR-006',
    username: 'zhangds',
    name: '张德胜',
    phone: '13850020101',
    empId: 'EMP-1017',
    empCode: 'DN-8017',
    empName: '张德胜',
    empPostName: '生产管理',
    deptId: 'DEPT-010',
    companyName: '东南船厂',
    accountType: 'personal',
    role: '车间主任/班组长',
    permitApprovalRoles: ['作业部门负责人'],
    approvalDeptScope: 'own_dept',
    createdAt: '2026-03-20 08:50:00',
    lastLoginTime: '2026-09-14 11:20:00',
    lastLoginIp: '192.168.12.66',
    remarks: '制造部负责人，受理制造部及下属班组作业票首级审批',
    menuPermissions: ROLE_MENU_DEFAULTS['车间主任/班组长'].menuPermissions,
    defaultView: 'dashboard'
  },
  {
    userId: 103,
    userName: 'zhangzq',
    nickName: '张志强',
    deptName: '制造部 / 船体装配二班',
    phonenumber: '13905918801',
    status: '0',
    createTime: '2026-04-10 14:00:00',
    id: 'USR-003',
    username: 'zhangzq',
    name: '张志强',
    phone: '13905918801',
    empId: 'EMP-1003',
    empCode: 'DN-8003',
    empName: '张志强',
    empPostName: '船舶装配工',
    deptId: 'DEPT-0102',
    companyName: '东南船厂',
    accountType: 'personal',
    role: '车间主任/班组长',
    permitApprovalRoles: ['作业部门负责人'],
    approvalDeptScope: 'own_dept',
    createdAt: '2026-04-10 14:00:00',
    lastLoginTime: '2026-09-13 18:22:45',
    lastLoginIp: '192.168.12.88',
    remarks: '装配班组长作业管理与部门负责人审批',
    menuPermissions: ROLE_MENU_DEFAULTS['车间主任/班组长'].menuPermissions,
    defaultView: 'dashboard'
  },
  {
    userId: 104,
    userName: 'chenjf',
    nickName: '陈建峰',
    deptName: '搭载部 / 大合拢搭载班',
    phonenumber: '13859012345',
    status: '0',
    createTime: '2026-04-20 11:15:30',
    id: 'USR-004',
    username: 'chenjf',
    name: '陈建峰',
    phone: '13859012345',
    empId: 'EMP-1015',
    empCode: 'DN-8015',
    empName: '陈建峰',
    empPostName: '建造管理',
    deptId: 'DEPT-0201',
    companyName: '东南船厂',
    accountType: 'personal',
    role: '车间主任/班组长',
    permitApprovalRoles: ['作业部门负责人'],
    approvalDeptScope: 'own_dept',
    createdAt: '2026-04-20 11:15:30',
    lastLoginTime: '2026-09-12 10:11:00',
    lastLoginIp: '192.168.12.92',
    remarks: '搭载部工段调度与作业部门负责人审批',
    menuPermissions: ROLE_MENU_DEFAULTS['车间主任/班组长'].menuPermissions,
    defaultView: 'dashboard'
  },
  {
    userId: 146,
    userName: 'exhibition',
    nickName: '主楼展厅大屏',
    deptName: '东南船厂',
    phonenumber: '13805910088',
    status: '0',
    createTime: '2026-06-01 09:30:00',
    id: 'USR-146',
    username: 'exhibition',
    name: '主楼展厅大屏',
    phone: '13805910088',
    empId: undefined,
    deptId: 'DEPT-001',
    companyName: '东南船厂',
    accountType: 'public_terminal',
    role: '展厅展示员',
    permitApprovalRoles: [],
    approvalDeptScope: 'own_dept',
    createdAt: '2026-06-01 09:30:00',
    lastLoginTime: '2026-09-15 08:30:00',
    lastLoginIp: '192.168.20.10',
    remarks: '展厅公共终端账号，不关联实名人员，不参与作业票审批',
    menuPermissions: ['exhibition_dashboard', 'exhibition_workface'],
    defaultView: 'exhibition_dashboard'
  },
  {
    userId: 105,
    userName: 'linwb',
    nickName: '林文标',
    deptName: '涂装防腐部 / 特种喷涂一组',
    phonenumber: '13600987654',
    status: '1',
    createTime: '2026-05-01 08:30:00',
    id: 'USR-005',
    username: 'linwb',
    name: '林文标',
    phone: '13600987654',
    empId: 'EMP-1018',
    empCode: 'DN-8018',
    empName: '林文标',
    empPostName: '油漆工',
    deptId: 'DEPT-0301',
    companyName: '东南船厂',
    accountType: 'personal',
    role: '普通作业员',
    permitApprovalRoles: [],
    approvalDeptScope: 'own_dept',
    createdAt: '2026-05-01 08:30:00',
    lastLoginTime: '2026-08-20 14:20:00',
    lastLoginIp: '192.168.11.35',
    remarks: '关联人员已离职，账号自动停用锁定',
    menuPermissions: ROLE_MENU_DEFAULTS['普通作业员'].menuPermissions,
    defaultView: 'dashboard'
  }
];

export const ROLE_CONFIGS: Record<SystemUserRole, { description: string; badgeColor: string; defaultPermissions: string[] }> = {
  '系统管理员': {
    description: '全系统功能完全控制权，含展厅展示、用户权限、DHR同步对接与系统参数配置',
    badgeColor: 'bg-purple-100 text-purple-700 border-purple-200',
    defaultPermissions: ['驾驶舱看板', '展厅展示大屏', '项目管理', '船模管理', '人员定位', '人员管理', '用户管理', '电子围栏', '告警配置', '设备管理']
  },
  '造船项目管理员': {
    description: '负责船舶建造项目立项、阶段推进、版本更迭与人员派工协同',
    badgeColor: 'bg-blue-100 text-blue-700 border-blue-200',
    defaultPermissions: ['驾驶舱看板', '展厅展示大屏', '项目管理', '船模管理', '人员管理(只读)', '电子围栏']
  },
  '车间主任/班组长': {
    description: '负责车间班组工人日常管理、在场签到、工时审核与定位标签收发',
    badgeColor: 'bg-emerald-100 text-emerald-700 border-emerald-200',
    defaultPermissions: ['人员管理(标签收发)', '人员定位', '班组排班']
  },
  '安环巡检员': {
    description: '负责船厂受限空间、电子围栏告警督查、越界处置与安全应急响应',
    badgeColor: 'bg-amber-100 text-amber-700 border-amber-200',
    defaultPermissions: ['人员定位', '电子围栏', '告警处置', '实时轨迹回放']
  },
  '外协审核员': {
    description: '负责审核外协工程队人员资质、安全培训证书与入场作业标签核发',
    badgeColor: 'bg-cyan-100 text-cyan-700 border-cyan-200',
    defaultPermissions: ['人员管理(外协审核)', '人员定位']
  },
  '展厅展示员': {
    description: '用于主楼展厅独立全屏交互展示，登录后直达驾驶舱（展示）与作业看板（展示）',
    badgeColor: 'bg-indigo-100 text-indigo-700 border-indigo-200',
    defaultPermissions: ['驾驶舱（展示）', '作业看板（展示）']
  },
  '普通作业员': {
    description: '普通操作权限，仅可查看个人派工项目及安全须知',
    badgeColor: 'bg-slate-100 text-slate-700 border-slate-200',
    defaultPermissions: ['基础查看']
  }
};

/** 首次初始化种子数据时读取预置审批权限（运行期审批权限完全独立维护，不与系统角色绑定） */
export function inferDefaultApprovalRoles(): { roles: PermitApprovalRole[]; deptScope: ApprovalDeptScope } {
  return {
    roles: [],
    deptScope: 'all_depts'
  };
}

const MENU_PERMISSIONS_SYNC_KEY = 'shipyard_menu_permissions_version';
const MENU_PERMISSIONS_SYNC_VERSION = 'v4';

function parseRoleNamesFromUser(user?: {
  role?: string;
  roles?: SystemUserRole[];
} | null): SystemUserRole[] {
  const result: SystemUserRole[] = [];
  if (Array.isArray(user?.roles)) {
    user.roles.forEach(r => {
      if (r && ROLE_MENU_DEFAULTS[r] && !result.includes(r)) {
        result.push(r);
      }
    });
  }
  if (typeof user?.role === 'string' && user.role.trim()) {
    user.role
      .split('/')
      .map(s => s.trim() as SystemUserRole)
      .forEach(r => {
        if (r && ROLE_MENU_DEFAULTS[r] && !result.includes(r)) {
          result.push(r);
        }
      });
  }
  return result;
}

export function getStoredSystemUsers(): SystemUser[] {
  try {
    const saved = localStorage.getItem('shipyard_system_users');
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const seedByUserName = new Map(INITIAL_SYSTEM_USERS.map(u => [u.userName, u]));
        const needsMenuSync = localStorage.getItem(MENU_PERMISSIONS_SYNC_KEY) !== MENU_PERMISSIONS_SYNC_VERSION;
        let normalized: SystemUser[] = parsed.map((u, idx) => {
          const uname = u.userName || u.username || `user_${idx}`;
          const seed = seedByUserName.get(uname);
          const hasExplicitRoleInfo = Array.isArray(u.roles) || Object.prototype.hasOwnProperty.call(u, 'role');
          const resolvedRoles: SystemUserRole[] = Array.isArray(u.roles)
            ? u.roles
            : u.role
              ? [u.role as SystemUserRole]
              : (!hasExplicitRoleInfo && seed?.role ? [seed.role] : []);
          const role = resolvedRoles[0] as SystemUserRole | undefined;
          const isAdminAccount = uname.toLowerCase() === 'admin' || resolvedRoles.includes('系统管理员');
          const mergedRoleMenus = Array.from(
            new Set(resolvedRoles.flatMap(r => ROLE_MENU_DEFAULTS[r]?.menuPermissions || []))
          );
          const roleDefault = role ? ROLE_MENU_DEFAULTS[role] : undefined;
          const isPublic = u.accountType === 'public_terminal' || uname === 'exhibition';

          let resolvedMenuPerms: ViewType[] = Array.isArray(u.menuPermissions)
            ? (u.menuPermissions.length > 0 ? u.menuPermissions : mergedRoleMenus)
            : mergedRoleMenus;

          if (isAdminAccount) {
            resolvedMenuPerms = Array.from(new Set([...ALL_MENU_PERMISSION_IDS, ...resolvedMenuPerms]));
          } else if (needsMenuSync && mergedRoleMenus.length > 0) {
            resolvedMenuPerms = Array.from(new Set([...resolvedMenuPerms, ...mergedRoleMenus]));
          }

          return {
            userId: u.userId ?? seed?.userId ?? (idx === 0 ? 145 : idx + 1),
            userName: uname,
            nickName: u.nickName || u.name || seed?.nickName || '系统用户',
            deptName: u.deptName || seed?.deptName || '安环部',
            phonenumber: u.phonenumber || u.phone || seed?.phonenumber || '',
            status: (u.status === '1' || u.status === 'disabled') ? '1' : '0',
            createTime: u.createTime || u.createdAt || '2026-05-06 17:37:04',
            ...u,
            role,
            roles: resolvedRoles,
            accountType: isPublic ? 'public_terminal' : (u.accountType || 'personal'),
            empId: isPublic ? undefined : (u.empId ?? seed?.empId),
            empCode: isPublic ? undefined : (u.empCode ?? seed?.empCode),
            empName: isPublic ? undefined : (u.empName ?? seed?.empName),
            empPostName: isPublic ? undefined : (u.empPostName ?? seed?.empPostName),
            deptId: u.deptId ?? seed?.deptId,
            permitApprovalRoles: (Array.isArray(u.permitApprovalRoles)
              ? u.permitApprovalRoles
              : (seed?.permitApprovalRoles ?? [])
            ).filter((r: PermitApprovalRole) => r !== '安全环保部区域安全员'),
            managedProjectIds: [],
            approvalDeptScope: 'all_depts',
            menuPermissions: resolvedMenuPerms,
            defaultView: u.defaultView || roleDefault?.defaultView || 'dashboard'
          };
        });

        // 首次升级迁移：补齐预置关键审批节点账号（lijf / zhangds）及修正历史错位绑定
        if (!localStorage.getItem('shipyard_user_personnel_link_v1')) {
          normalized = normalized.map(u => {
            const uname = u.userName || u.username || '';
            const seed = seedByUserName.get(uname);
            if (!seed) return u;
            // 修正旧版本里 admin->EMP-1001, chenjf->EMP-1025, linwb->EMP-1030, exhibition->EMP-1099 等错位数据
            const nextPerms = Array.from(new Set([...(u.menuPermissions || []), ...(seed.menuPermissions || [])]));
            return {
              ...u,
              empId: seed.empId,
              empCode: seed.empCode,
              empName: seed.empName,
              empPostName: seed.empPostName,
              deptId: seed.deptId,
              deptName: seed.deptName,
              phonenumber: u.phonenumber || seed.phonenumber,
              accountType: seed.accountType,
              permitApprovalRoles: seed.permitApprovalRoles,
              approvalDeptScope: seed.approvalDeptScope,
              menuPermissions: nextPerms
            };
          });
          // 补齐关键预置账号（如 lijf 安环部负责人、zhangds 制造部负责人、exhibition）
          for (const seedUser of INITIAL_SYSTEM_USERS) {
            if (!normalized.some(u => (u.userName || u.username) === seedUser.userName)) {
              normalized.push({ ...seedUser });
            }
          }
          localStorage.setItem('shipyard_system_users', JSON.stringify(normalized));
          localStorage.setItem('shipyard_user_personnel_link_v1', '1');
          localStorage.setItem(MENU_PERMISSIONS_SYNC_KEY, MENU_PERMISSIONS_SYNC_VERSION);
        } else {
          let changed = needsMenuSync;
          for (const seedUser of INITIAL_SYSTEM_USERS) {
            if (!normalized.some(u => (u.userName || u.username) === seedUser.userName)) {
              if (seedUser.userName === 'exhibition') {
                normalized.splice(1, 0, { ...seedUser });
              } else {
                normalized.push({ ...seedUser });
              }
              changed = true;
            }
          }
          if (changed) {
            localStorage.setItem('shipyard_system_users', JSON.stringify(normalized));
            localStorage.setItem(MENU_PERMISSIONS_SYNC_KEY, MENU_PERMISSIONS_SYNC_VERSION);
          }
        }
        return normalized;
      }
    }
  } catch {
    // ignore
  }
  return INITIAL_SYSTEM_USERS;
}

export function getEffectiveMenuPermissions(user?: {
  username?: string;
  role?: string;
  roles?: SystemUserRole[];
  menuPermissions?: ViewType[];
} | null): ViewType[] {
  if (!user) return [...ALL_MENU_PERMISSION_IDS];

  const resolvedRoles = parseRoleNamesFromUser(user);
  const isAdmin =
    (user.username || '').toLowerCase() === 'admin' ||
    resolvedRoles.includes('系统管理员');

  if (isAdmin) {
    return [...ALL_MENU_PERMISSION_IDS];
  }

  const roleMenus = Array.from(
    new Set(resolvedRoles.flatMap(r => ROLE_MENU_DEFAULTS[r]?.menuPermissions || []))
  );

  if (Array.isArray(user.menuPermissions) && user.menuPermissions.length > 0) {
    if (roleMenus.length > 0) {
      return Array.from(new Set([...user.menuPermissions, ...roleMenus]));
    }
    return user.menuPermissions;
  }

  if (roleMenus.length > 0) {
    return roleMenus;
  }

  if (Array.isArray(user.menuPermissions) && user.menuPermissions.length === 0 && !user.role) {
    return ['dashboard'];
  }
  return [...ALL_MENU_PERMISSION_IDS];
}

export function getEffectiveDefaultView(user?: {
  username?: string;
  defaultView?: ViewType;
  role?: string;
  roles?: SystemUserRole[];
  menuPermissions?: ViewType[];
} | null): ViewType {
  const perms = getEffectiveMenuPermissions(user);
  if (user?.defaultView && perms.includes(user.defaultView)) {
    return user.defaultView;
  }
  const primaryRole = parseRoleNamesFromUser(user)[0];
  const roleDefault = primaryRole && ROLE_MENU_DEFAULTS[primaryRole]?.defaultView;
  if (roleDefault && perms.includes(roleDefault)) {
    return roleDefault;
  }
  if (perms.includes('dashboard')) return 'dashboard';
  return perms[0] || 'dashboard';
}
