/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * 用户管理 <-> 人员管理 1:0..1 关联与作业票审批衔接引擎
 *
 * 业务规则（简洁清晰）：
 * 1. 双向关联：一个人员最多绑定 1 个系统账号；基础信息（姓名/部门/手机号）双向同步。
 * 2. 审批权限独立维护：作业票审批权限（permitApprovalRoles）独立挂在用户账号上单独配置，
 *    与系统角色（菜单权限）完全解耦，互不覆盖。
 * 3. 两条核心风控：
 *    - 实名签批：参与作业票审批/验收的账号必须关联在职人员档案；
 *    - 同人回避：申请人不可审批本人发起的作业票。
 */

import {
  DhrPersonnelItem,
  INITIAL_PERSONNEL_ITEMS,
  DHR_PERSONNEL_STATUS
} from './dhrPersonnelData';
import {
  SystemUser,
  SystemUserRole,
  PermitApprovalRole,
  ApprovalDeptScope,
  ROLE_MENU_DEFAULTS,
  getStoredSystemUsers,
  getEffectiveMenuPermissions,
  getEffectiveDefaultView
} from './userManagementData';
import {
  ConfinedSpacePermit,
  ApprovalStepItem,
  canApprovePermitStep
} from './confinedSpacePermitData';
import { getEquivalentProjectIds, getStoredProjects } from './mockProjects';
import { APP_EVENTS, SessionUserDetail, emitAppEvent } from '@/src/lib/eventBus';
import { STORAGE_KEYS } from '@/src/lib/storage';

const PERSONNEL_LINK_MIGRATED_KEY = 'shipyard_personnel_link_v1';

/** 将 DHR 全路径（东南船厂//制造部//船体装配二班）格式化为简洁部门名 */
export function formatPersonnelShortDept(deptname?: string): string {
  if (!deptname) return '';
  const parts = deptname
    .replace(/\\/g, '/')
    .split(/\/\/|\//)
    .map(s => s.trim())
    .filter(Boolean);
  if (parts.length <= 1) return parts[0] || deptname;
  return parts.slice(-2).join(' / ');
}

/** 判断人员档案是否为在职有效状态 */
export function isPersonnelActive(person?: DhrPersonnelItem | null): boolean {
  if (!person) return false;
  if (person.deleted === 1) return false;
  return !['15', '18', '21', '27'].includes(String(person.potype || '1'));
}

/** 获取人员状态中文标签 */
export function getPersonnelStatusLabel(person?: DhrPersonnelItem | null): string {
  if (!person) return '未知';
  if (person.deleted === 1) return '已删除';
  return DHR_PERSONNEL_STATUS[String(person.potype || '1')] || '在职';
}

/** 判断系统用户是否启用 */
export function isSystemUserEnabled(user?: SystemUser | null): boolean {
  if (!user) return false;
  return user.status === '0' || user.status === 'enabled';
}

/** 读取用户独立维护的作业票审批权限列表（不依赖系统角色） */
export function getUserStandaloneApprovalRoles(user?: SystemUser | null): PermitApprovalRole[] {
  if (!user || !Array.isArray(user.permitApprovalRoles)) return [];
  return [...user.permitApprovalRoles];
}

/** 判断区域安全员分管船舶项目是否覆盖目标作业票项目（兼容旧调用） */
export function doesManagedProjectsCoverPermit(
  managedProjectIds: string[] | undefined,
  permitProjectId?: string
): boolean {
  if (!permitProjectId) return true;
  if (!Array.isArray(managedProjectIds) || managedProjectIds.length === 0) return false;
  const permitEquiv = getEquivalentProjectIds(permitProjectId);
  return managedProjectIds.some(pid => {
    const equiv = getEquivalentProjectIds(pid);
    return equiv.some(id => permitEquiv.includes(id));
  });
}

/** 根据「船舶项目」上配置的区域安全员判断该用户是否为目标项目的区域安全员 */
export function isUserAssignedRegionalSafetyForProject(
  user: Pick<SystemUser, 'userId' | 'userName' | 'username' | 'empId' | 'nickName' | 'name'>,
  permitProjectId?: string
): boolean {
  const projects = getStoredProjects();
  const targetProjects = permitProjectId
    ? projects.filter(p => {
        const permitEquiv = getEquivalentProjectIds(permitProjectId);
        const projEquiv = getEquivalentProjectIds(p.id);
        return projEquiv.some(id => permitEquiv.includes(id));
      })
    : projects;

  const userKeys = new Set(
    [
      user.userName,
      user.username,
      user.userId !== undefined ? String(user.userId) : undefined,
      user.empId
    ]
      .filter(Boolean)
      .map(v => String(v).toLowerCase())
  );
  const userNames = new Set(
    [user.nickName, user.name].filter(Boolean).map(v => String(v).trim())
  );

  return targetProjects.some(proj => {
    const idList = proj.regionalSafetyOfficerIds || [];
    if (idList.some(id => userKeys.has(String(id).toLowerCase()))) return true;
    const nameList = proj.regionalSafetyOfficerNames || [];
    if (nameList.some(n => userNames.has(String(n).trim()))) return true;
    return false;
  });
}

/**
 * 双向核对并同步用户列表与人员列表（保证 1:0..1 一致性，保留独立维护的审批权限）
 */
export function reconcileUsersAndPersonnel(
  users: SystemUser[],
  personnel: DhrPersonnelItem[]
): { users: SystemUser[]; personnel: DhrPersonnelItem[] } {
  const personById = new Map<string, DhrPersonnelItem>(personnel.map(p => [p.empID, p]));
  const boundEmpToUser = new Map<string, SystemUser>();

  const nextUsers: SystemUser[] = users.map(u => {
    const standaloneApprovalRoles = getUserStandaloneApprovalRoles(u);
    const empId = u.empId?.trim();
    const matchedPerson = empId ? personById.get(empId) : undefined;

    if (matchedPerson && !boundEmpToUser.has(matchedPerson.empID)) {
      const nextUser: SystemUser = {
        ...u,
        empId: matchedPerson.empID,
        empCode: matchedPerson.empcode || matchedPerson.empID,
        empName: matchedPerson.name,
        empPostName: matchedPerson.gwName || u.empPostName || '',
        deptId: matchedPerson.DEPT_CODE || u.deptId,
        deptName: formatPersonnelShortDept(matchedPerson.deptname) || u.deptName,
        phonenumber: u.phonenumber || matchedPerson.cellphone || '',
        phone: u.phonenumber || matchedPerson.cellphone || '',
        permitApprovalRoles: standaloneApprovalRoles,
        managedProjectIds: Array.isArray(u.managedProjectIds) ? [...u.managedProjectIds] : []
      };
      boundEmpToUser.set(matchedPerson.empID, nextUser);
      return nextUser;
    }

    return {
      ...u,
      empId: undefined,
      empCode: undefined,
      empName: undefined,
      empPostName: undefined,
      permitApprovalRoles: standaloneApprovalRoles,
      managedProjectIds: Array.isArray(u.managedProjectIds) ? [...u.managedProjectIds] : []
    };
  });

  const nextPersonnel: DhrPersonnelItem[] = personnel.map(p => {
    const linkedUser = boundEmpToUser.get(p.empID);
    if (linkedUser) {
      return {
        ...p,
        hasUserAccount: true,
        systemUserId: linkedUser.userId,
        systemUsername: linkedUser.userName || linkedUser.username,
        systemUserRole: linkedUser.role,
        systemUserStatus: isSystemUserEnabled(linkedUser) ? '0' : '1',
        permitApprovalRoles: linkedUser.permitApprovalRoles || []
      };
    }
    return {
      ...p,
      hasUserAccount: false,
      systemUserId: undefined,
      systemUsername: undefined,
      systemUserRole: undefined,
      systemUserStatus: undefined,
      permitApprovalRoles: undefined
    };
  });

  return { users: nextUsers, personnel: nextPersonnel };
}

/** 读取人员库列表 */
export function getStoredPersonnelList(): DhrPersonnelItem[] {
  let list: DhrPersonnelItem[] = INITIAL_PERSONNEL_ITEMS;
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.PERSONNEL_LIST);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) {
        list = parsed;
        if (!localStorage.getItem(PERSONNEL_LINK_MIGRATED_KEY)) {
          const seedMap = new Map(INITIAL_PERSONNEL_ITEMS.map(p => [p.empID, p]));
          list = list.map(p => {
            if (p.empID === 'EMP-1004' && p.name === '黄志明') {
              return { ...p, ...seedMap.get('EMP-1004')! };
            }
            if (p.empID === 'EMP-1011' && p.systemUsername === 'yangpl_pm') {
              return { ...p, systemUsername: 'yangpl' };
            }
            return p;
          });
          for (const seedPerson of INITIAL_PERSONNEL_ITEMS) {
            if (!list.some(p => p.empID === seedPerson.empID)) {
              list.push({ ...seedPerson });
            }
          }
          localStorage.setItem(STORAGE_KEYS.PERSONNEL_LIST, JSON.stringify(list));
          localStorage.setItem(PERSONNEL_LINK_MIGRATED_KEY, '1');
        }
      }
    }
  } catch {
    list = INITIAL_PERSONNEL_ITEMS;
  }

  const users = getStoredSystemUsers();
  return reconcileUsersAndPersonnel(users, list).personnel;
}

/** 读取已与人员库双向核对后的系统用户列表 */
export function getReconciledSystemUsers(): SystemUser[] {
  const users = getStoredSystemUsers();
  let rawPersonnel: DhrPersonnelItem[] = INITIAL_PERSONNEL_ITEMS;
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.PERSONNEL_LIST);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) {
        rawPersonnel = parsed;
      }
    }
  } catch {
    // ignore
  }
  return reconcileUsersAndPersonnel(users, rawPersonnel).users;
}

/** 同步更新当前登录会话信息 */
export function syncSessionWithSystemUsers(
  users: SystemUser[],
  personnel: DhrPersonnelItem[]
): void {
  try {
    const rawSession = localStorage.getItem(STORAGE_KEYS.SESSION_USER);
    if (!rawSession) return;
    const session = JSON.parse(rawSession);
    const matched = users.find(
      u => (u.userName || u.username || '').toLowerCase() === String(session.username || '').toLowerCase()
    );
    if (!matched) return;

    const nextSession = buildSessionFromSystemUser(matched, personnel);
    localStorage.setItem(STORAGE_KEYS.SESSION_USER, JSON.stringify(nextSession));
    emitAppEvent(APP_EVENTS.SESSION_PERMISSIONS_UPDATED, nextSession);
  } catch {
    // ignore
  }
}

/** 持久化保存系统用户列表，并自动双向同步人员库及当前会话 */
export function saveSystemUsersAndSyncPersonnel(nextUsersInput: SystemUser[]): {
  users: SystemUser[];
  personnel: DhrPersonnelItem[];
} {
  let currentPersonnel: DhrPersonnelItem[] = INITIAL_PERSONNEL_ITEMS;
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.PERSONNEL_LIST);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) {
        currentPersonnel = parsed;
      }
    }
  } catch {
    // ignore
  }

  const { users, personnel } = reconcileUsersAndPersonnel(nextUsersInput, currentPersonnel);
  try {
    localStorage.setItem(STORAGE_KEYS.SYSTEM_USERS, JSON.stringify(users));
    localStorage.setItem(STORAGE_KEYS.PERSONNEL_LIST, JSON.stringify(personnel));
  } catch {
    // ignore
  }
  emitAppEvent(APP_EVENTS.SYSTEM_USERS_UPDATED, users);
  emitAppEvent(APP_EVENTS.PERSONNEL_UPDATED, personnel);
  syncSessionWithSystemUsers(users, personnel);
  return { users, personnel };
}

/** 持久化保存人员库列表，并将人员属性变更同步至已关联的系统用户 */
export function savePersonnelAndSyncUsers(
  nextPersonnelInput: DhrPersonnelItem[]
): {
  users: SystemUser[];
  personnel: DhrPersonnelItem[];
} {
  const currentUsers = getStoredSystemUsers();
  const personMap = new Map(nextPersonnelInput.map(p => [p.empID, p]));

  const updatedUsers = currentUsers.map(u => {
    if (!u.empId) return u;
    const p = personMap.get(u.empId);
    if (!p) {
      return {
        ...u,
        empId: undefined,
        empCode: undefined,
        empName: undefined,
        empPostName: undefined
      };
    }
    return {
      ...u,
      nickName: p.name || u.nickName,
      name: p.name || u.name,
      empCode: p.empcode || p.empID,
      empName: p.name,
      empPostName: p.gwName || u.empPostName,
      deptId: p.DEPT_CODE || u.deptId,
      deptName: formatPersonnelShortDept(p.deptname) || u.deptName,
      phonenumber: p.cellphone || u.phonenumber,
      phone: p.cellphone || u.phone,
      status: !isPersonnelActive(p) ? ('1' as const) : u.status
    };
  });

  const { users, personnel } = reconcileUsersAndPersonnel(updatedUsers, nextPersonnelInput);
  try {
    localStorage.setItem(STORAGE_KEYS.PERSONNEL_LIST, JSON.stringify(personnel));
    localStorage.setItem(STORAGE_KEYS.SYSTEM_USERS, JSON.stringify(users));
  } catch {
    // ignore
  }
  emitAppEvent(APP_EVENTS.PERSONNEL_UPDATED, personnel);
  emitAppEvent(APP_EVENTS.SYSTEM_USERS_UPDATED, users);
  syncSessionWithSystemUsers(users, personnel);
  return { users, personnel };
}

/** 为指定人员档案一键创建并绑定系统用户账号（审批权限需在用户管理单独授予） */
export function createSystemUserForPersonnel(
  person: DhrPersonnelItem,
  options?: {
    userName?: string;
    password?: string;
    role?: SystemUserRole;
    permitApprovalRoles?: PermitApprovalRole[];
  }
): SystemUser {
  const currentUsers = getReconciledSystemUsers();
  const existing = currentUsers.find(u => u.empId === person.empID);
  if (existing) return existing;

  const maxId = currentUsers.reduce((max, u) => {
    const n = typeof u.userId === 'number' ? u.userId : parseInt(String(u.userId), 10);
    return !Number.isNaN(n) && n > max ? n : max;
  }, 150);

  const baseUserName = (
    options?.userName?.trim() ||
    (person.cellphone ? `u_${person.cellphone.slice(-6)}` : (person.empcode || person.empID).toLowerCase().replace(/[^a-z0-9_]/g, ''))
  );
  let uniqueUserName = baseUserName;
  let suffix = 1;
  while (currentUsers.some(u => (u.userName || u.username || '').toLowerCase() === uniqueUserName.toLowerCase())) {
    uniqueUserName = `${baseUserName}_${suffix++}`;
  }

  const role: SystemUserRole = options?.role || '普通作业员';
  const approvalRoles = options?.permitApprovalRoles ? [...options.permitApprovalRoles] : [];
  const menuPreset = ROLE_MENU_DEFAULTS[role] || ROLE_MENU_DEFAULTS['普通作业员'];
  const ensuredMenus = approvalRoles.length > 0
    ? Array.from(new Set([...menuPreset.menuPermissions, 'job_permits', 'job_approval']))
    : [...menuPreset.menuPermissions];

  const nowStr = new Date().toISOString().replace('T', ' ').substring(0, 19);
  const newUser: SystemUser = {
    userId: maxId + 1,
    id: `USR-${maxId + 1}`,
    userName: uniqueUserName,
    username: uniqueUserName,
    nickName: person.name,
    name: person.name,
    deptId: person.DEPT_CODE,
    deptName: formatPersonnelShortDept(person.deptname) || '东南船厂',
    phonenumber: person.cellphone || '',
    phone: person.cellphone || '',
    empId: person.empID,
    empCode: person.empcode || person.empID,
    empName: person.name,
    empPostName: person.gwName || '',
    status: isPersonnelActive(person) ? '0' : '1',
    password: options?.password || '123456',
    role,
    permitApprovalRoles: approvalRoles,
    menuPermissions: ensuredMenus as SystemUser['menuPermissions'],
    defaultView: menuPreset.defaultView,
    createTime: nowStr,
    createdAt: nowStr,
    remarks: `关联人员：${person.name} (${person.empcode || person.empID})`
  };

  saveSystemUsersAndSyncPersonnel([newUser, ...currentUsers]);
  return newUser;
}

/** 根据 SystemUser 与关联人员构造完整登录会话对象 */
export function buildSessionFromSystemUser(
  user: SystemUser,
  personnelList?: DhrPersonnelItem[]
): SessionUserDetail {
  const personnel = personnelList || getStoredPersonnelList();
  const linkedPerson = user.empId ? personnel.find(p => p.empID === user.empId) : undefined;
  const displayName = linkedPerson?.name || user.nickName || user.name || user.userName;
  const roleLabel = user.roles && user.roles.length > 0
    ? user.roles.join(' / ')
    : (user.role || '未分配角色');

  return {
    userId: user.userId,
    username: user.userName || user.username || '',
    role: roleLabel,
    name: `${displayName} (${roleLabel})`,
    empId: linkedPerson?.empID || user.empId,
    empCode: linkedPerson?.empcode || user.empCode,
    empName: linkedPerson?.name || user.empName,
    deptId: linkedPerson?.DEPT_CODE || user.deptId,
    deptName: linkedPerson ? formatPersonnelShortDept(linkedPerson.deptname) : user.deptName,
    postName: linkedPerson?.gwName || user.empPostName,
    phone: linkedPerson?.cellphone || user.phonenumber || user.phone,
    permitApprovalRoles: getUserStandaloneApprovalRoles(user),
    approvalDeptScope: 'all_depts',
    menuPermissions: getEffectiveMenuPermissions(user),
    defaultView: getEffectiveDefaultView(user)
  };
}

/** 快速切换当前登录系统用户 */
export function switchActiveSessionUser(targetUser: SystemUser): SessionUserDetail {
  const personnel = getStoredPersonnelList();
  const nextSession = buildSessionFromSystemUser(targetUser, personnel);
  try {
    localStorage.setItem(STORAGE_KEYS.SESSION_USER, JSON.stringify(nextSession));
  } catch {
    // ignore
  }
  emitAppEvent(APP_EVENTS.SESSION_PERMISSIONS_UPDATED, nextSession);
  return nextSession;
}

// ============================================================================
// 作业票审批流：实名身份解析与角色直驱鉴权
// ============================================================================

export interface ResolvedSessionIdentity {
  user: SystemUser | null;
  person: DhrPersonnelItem | null;
  isLinked: boolean;
  isAccountEnabled: boolean;
  isPersonnelActive: boolean;
  isSystemAdmin: boolean;
  username: string;
  displayName: string;
  role: string;
  empId?: string;
  empCode?: string;
  deptId?: string;
  deptName?: string;
  postName?: string;
  phone?: string;
  signerLabel: string;
  permitApprovalRoles: PermitApprovalRole[];
  managedProjectIds: string[];
  approvalDeptScope: ApprovalDeptScope;
}

export function resolveSessionIdentity(
  currentUser?: Partial<SessionUserDetail> | null,
  usersInput?: SystemUser[],
  personnelInput?: DhrPersonnelItem[]
): ResolvedSessionIdentity {
  let sessionUser = currentUser;
  if (!sessionUser?.username) {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.SESSION_USER);
      if (saved) sessionUser = JSON.parse(saved);
    } catch {
      // ignore
    }
  }

  const users = usersInput || getReconciledSystemUsers();
  const personnel = personnelInput || getStoredPersonnelList();
  const uname = (sessionUser?.username || 'admin').trim();

  const matchedUser =
    users.find(u => (u.userName || u.username || '').toLowerCase() === uname.toLowerCase()) ||
    null;

  const matchedPerson = matchedUser?.empId
    ? personnel.find(p => p.empID === matchedUser.empId) || null
    : sessionUser?.empId
      ? personnel.find(p => p.empID === sessionUser.empId) || null
      : null;

  const isLinked = Boolean(matchedPerson);
  const isAccountEnabled = matchedUser ? isSystemUserEnabled(matchedUser) : true;
  const activePerson = isPersonnelActive(matchedPerson);
  const role = matchedUser
    ? (matchedUser.role || '未分配角色')
    : (sessionUser?.role || '系统管理员');
  const isSystemAdmin = matchedUser
    ? (matchedUser.role === '系统管理员' || Boolean(matchedUser.roles?.includes('系统管理员')))
    : role.split('/').map(s => s.trim()).includes('系统管理员');

  const displayName =
    matchedPerson?.name ||
    matchedUser?.nickName ||
    matchedUser?.name ||
    (sessionUser?.name ? sessionUser.name.replace(/\s*\([^)]*\)\s*$/, '') : uname);

  const empCode = matchedPerson?.empcode || matchedUser?.empCode || sessionUser?.empCode;
  const deptId = matchedPerson?.DEPT_CODE || matchedUser?.deptId || sessionUser?.deptId;
  const deptName = matchedPerson
    ? formatPersonnelShortDept(matchedPerson.deptname)
    : matchedUser?.deptName || sessionUser?.deptName;
  const postName = matchedPerson?.gwName || matchedUser?.empPostName || sessionUser?.postName;
  const phone = matchedPerson?.cellphone || matchedUser?.phonenumber || sessionUser?.phone;

  const signerLabel = isLinked
    ? `${displayName}${empCode ? ` (${empCode})` : ''}`
    : `${displayName} (${role})`;

  return {
    user: matchedUser,
    person: matchedPerson,
    isLinked,
    isAccountEnabled,
    isPersonnelActive: activePerson,
    isSystemAdmin,
    username: matchedUser?.userName || uname,
    displayName,
    role,
    empId: matchedPerson?.empID,
    empCode,
    deptId,
    deptName,
    postName,
    phone,
    signerLabel,
    permitApprovalRoles: matchedUser
      ? getUserStandaloneApprovalRoles(matchedUser)
      : ((sessionUser?.permitApprovalRoles || []) as PermitApprovalRole[]),
    managedProjectIds: Array.isArray(matchedUser?.managedProjectIds)
      ? [...matchedUser!.managedProjectIds]
      : [],
    approvalDeptScope: 'all_depts'
  };
}

export interface ResolvedApproverCandidate {
  userId: number | string;
  userName: string;
  nickName: string;
  role: SystemUserRole;
  empId: string;
  empCode: string;
  empName: string;
  deptId: string;
  deptName: string;
  postName: string;
  phone: string;
  isAdminFallback?: boolean;
}

export interface StepApproverPool {
  roleName: string;
  authorized: ResolvedApproverCandidate[];
  excludedSelfConflict: ResolvedApproverCandidate[];
}

/** 申请人不可自审本人发起的作业票 */
export function detectSelfApprovalConflict(
  permit: Pick<ConfinedSpacePermit, 'applicant' | 'applicantEmpId' | 'applicantUsername'>,
  person: DhrPersonnelItem,
  user?: SystemUser | null
): { hasConflict: boolean; reason?: string } {
  if (permit.applicantEmpId && person.empID === permit.applicantEmpId) {
    return {
      hasConflict: true,
      reason: `不可自审：当前人员【${person.name}】是本作业票申请人`
    };
  }
  if (permit.applicantUsername && user && (user.userName || user.username) === permit.applicantUsername) {
    return {
      hasConflict: true,
      reason: `不可自审：当前账号【${user.userName}】是本作业票发起人`
    };
  }
  if (!permit.applicantEmpId && permit.applicant && person.name === permit.applicant.trim()) {
    return {
      hasConflict: true,
      reason: `不可自审：当前人员【${person.name}】是本作业票申请人`
    };
  }
  return { hasConflict: false };
}

/** 解析指定审批节点的实名可审批人列表 */
export function resolveStepApproverPool(
  permit: Pick<ConfinedSpacePermit, 'applicant' | 'applicantEmpId' | 'applicantUsername'> & { projectId?: string },
  step: Pick<ApprovalStepItem, 'roleName' | 'stepType'>,
  usersInput?: SystemUser[],
  personnelInput?: DhrPersonnelItem[]
): StepApproverPool {
  const users = usersInput || getReconciledSystemUsers();
  const personnel = personnelInput || getStoredPersonnelList();
  const personById = new Map(personnel.map(p => [p.empID, p]));

  const authorized: ResolvedApproverCandidate[] = [];
  const excludedSelfConflict: ResolvedApproverCandidate[] = [];
  const isCcStep = step.stepType === 'cc';
  const isRegionalSafetyStep = step.roleName === '安全环保部区域安全员';

  for (const user of users) {
    if (!isSystemUserEnabled(user) || !user.empId) continue;
    const person = personById.get(user.empId);
    if (!person || !isPersonnelActive(person)) continue;

    // 区域安全员由「船舶项目」直接关联配置；其他节点按用户管理独立维护的审批权限匹配
    const standaloneRoles = getUserStandaloneApprovalRoles(user);
    const isAdminFallback = user.userName === 'admin' && standaloneRoles.length >= 4;
    if (isRegionalSafetyStep) {
      const assignedOnProject = isUserAssignedRegionalSafetyForProject(user, permit.projectId);
      if (!assignedOnProject && !isAdminFallback) continue;
    } else {
      if (!standaloneRoles.includes(step.roleName as PermitApprovalRole)) continue;
    }

    const candidate: ResolvedApproverCandidate = {
      userId: user.userId,
      userName: user.userName,
      nickName: user.nickName,
      role: (user.role || '普通作业员') as SystemUserRole,
      empId: person.empID,
      empCode: person.empcode || person.empID,
      empName: person.name,
      deptId: person.DEPT_CODE,
      deptName: formatPersonnelShortDept(person.deptname) || user.deptName,
      postName: person.gwName || '',
      phone: person.cellphone || user.phonenumber || '',
      isAdminFallback: isRegionalSafetyStep
        ? !isUserAssignedRegionalSafetyForProject(user, permit.projectId) && isAdminFallback
        : isAdminFallback
    };

    if (!isCcStep && detectSelfApprovalConflict(permit, person, user).hasConflict) {
      excludedSelfConflict.push(candidate);
      continue;
    }

    authorized.push(candidate);
  }

  // 专岗审批人排前，全节点兜底账号排后
  authorized.sort((a, b) => Number(Boolean(a.isAdminFallback)) - Number(Boolean(b.isAdminFallback)));

  return {
    roleName: step.roleName,
    authorized,
    excludedSelfConflict
  };
}

export type StepApprovalAuthStatus =
  | 'authorized'
  | 'admin_override'
  | 'gas_blocked'
  | 'not_current_step'
  | 'unlinked'
  | 'account_disabled'
  | 'personnel_inactive'
  | 'self_conflict'
  | 'project_mismatch'
  | 'role_mismatch';

export interface StepApprovalAuthResult {
  canApprove: boolean;
  canReject: boolean;
  status: StepApprovalAuthStatus;
  badgeLabel: string;
  reason?: string;
  pool: StepApproverPool;
  identity: ResolvedSessionIdentity;
}

/** 评估当前登录用户对指定审批节点的权限（简洁 4 步校验） */
export function evaluateUserStepApprovalAuth(
  permit: ConfinedSpacePermit,
  stepIndex: number,
  currentUser?: Partial<SessionUserDetail> | null,
  usersInput?: SystemUser[],
  personnelInput?: DhrPersonnelItem[]
): StepApprovalAuthResult {
  const users = usersInput || getReconciledSystemUsers();
  const personnel = personnelInput || getStoredPersonnelList();
  const identity = resolveSessionIdentity(currentUser, users, personnel);
  const step = permit.approvalSteps[stepIndex];

  const pool = step
    ? resolveStepApproverPool(permit, step, users, personnel)
    : { roleName: '', authorized: [], excludedSelfConflict: [] };

  if (!step || step.stepType === 'cc' || step.status !== 'pending' || permit.status !== 'pending_approval') {
    return {
      canApprove: false,
      canReject: false,
      status: 'not_current_step',
      badgeLabel: '非待审节点',
      reason: '该节点当前不处于待审批状态',
      pool,
      identity
    };
  }

  const hasPrevUnapproved = permit.approvalSteps
    .slice(0, stepIndex)
    .some(s => s.stepType !== 'cc' && s.status !== 'approved');
  if (hasPrevUnapproved) {
    return {
      canApprove: false,
      canReject: false,
      status: 'not_current_step',
      badgeLabel: '等待前序节点',
      reason: '前序节点尚未审批通过',
      pool,
      identity
    };
  }

  // 1. 账号启用 & 关联在职人员校验
  if (!identity.isAccountEnabled) {
    return {
      canApprove: false,
      canReject: false,
      status: 'account_disabled',
      badgeLabel: '账号已停用',
      reason: `账号【${identity.username}】已停用，无法审批`,
      pool,
      identity
    };
  }
  if (!identity.isLinked || !identity.person) {
    return {
      canApprove: false,
      canReject: false,
      status: 'unlinked',
      badgeLabel: '未关联人员',
      reason: `账号【${identity.username}】尚未关联人员档案，请先在「用户管理」绑定人员`,
      pool,
      identity
    };
  }
  if (!identity.isPersonnelActive) {
    return {
      canApprove: false,
      canReject: false,
      status: 'personnel_inactive',
      badgeLabel: '人员非在职',
      reason: `关联人员【${identity.person.name}】当前非在职（${getPersonnelStatusLabel(identity.person)}），无法审批`,
      pool,
      identity
    };
  }

  // 2. 申请人不可自审
  const conflict = detectSelfApprovalConflict(permit, identity.person, identity.user);
  if (conflict.hasConflict) {
    return {
      canApprove: false,
      canReject: false,
      status: 'self_conflict',
      badgeLabel: '不可自审',
      reason: conflict.reason,
      pool,
      identity
    };
  }

  // 3. 检查用户独立维护的审批权限及分管船舶项目范围
  const isAuthorized = pool.authorized.some(c => c.empId === identity.empId);
  if (!isAuthorized) {
    const names = pool.authorized
      .filter(c => !c.isAdminFallback)
      .slice(0, 3)
      .map(c => c.empName)
      .join('、');

    // 区域安全员由「船舶建造 → 船舶项目」中关联配置
    if (step.roleName === '安全环保部区域安全员') {
      return {
        canApprove: false,
        canReject: false,
        status: 'project_mismatch',
        badgeLabel: '非本项目区域安全员',
        reason: `当前账号未关联为船舶项目「${permit.projectName}」的区域安全员${names ? `（本项目区域安全员：${names}）` : ''}，请在「船舶建造 → 船舶项目」编辑该项目关联配置`,
        pool,
        identity
      };
    }

    return {
      canApprove: false,
      canReject: false,
      status: 'role_mismatch',
      badgeLabel: '无该节点权限',
      reason: `当前账号未单独授予【${step.roleName}】审批权限${names ? `（已授权人员：${names}）` : ''}`,
      pool,
      identity
    };
  }

  // 4. 先检测后审批门禁
  const gasGate = canApprovePermitStep(permit, stepIndex);
  if (!gasGate.allowed) {
    return {
      canApprove: false,
      canReject: true,
      status: 'gas_blocked',
      badgeLabel: gasGate.shortLabel,
      reason: gasGate.reason,
      pool,
      identity
    };
  }

  return {
    canApprove: true,
    canReject: true,
    status: 'authorized',
    badgeLabel: '可审批',
    pool,
    identity
  };
}

/** 评估完工验收权限（仅按独立维护的「作业完工验收人」权限 + 实名在职人员 + 不可自审校验） */
export function evaluateUserAcceptanceAuth(
  permit: ConfinedSpacePermit,
  currentUser?: Partial<SessionUserDetail> | null
): { allowed: boolean; reason?: string; identity: ResolvedSessionIdentity } {
  const identity = resolveSessionIdentity(currentUser);
  if (!identity.isLinked || !identity.person || !identity.isPersonnelActive) {
    return {
      allowed: false,
      reason: `当前账号【${identity.username}】未关联在职人员档案，无法执行实名完工验收`,
      identity
    };
  }
  if (!identity.permitApprovalRoles.includes('作业完工验收人')) {
    return {
      allowed: false,
      reason: `当前账号未单独授予「作业完工验收人」权限`,
      identity
    };
  }
  const conflict = detectSelfApprovalConflict(permit, identity.person, identity.user);
  if (conflict.hasConflict) {
    return {
      allowed: false,
      reason: '申请人不可自行确认完工验收',
      identity
    };
  }
  return { allowed: true, identity };
}

/** 构造签批实名审计元数据 */
export function buildSignerAuditMeta(identity: ResolvedSessionIdentity) {
  return {
    approverName: identity.signerLabel,
    approverUserId: identity.user?.userId,
    approverUsername: identity.username,
    approverEmpId: identity.empId,
    approverEmpCode: identity.empCode,
    approverDeptName: identity.deptName,
    approverPostName: identity.postName
  };
}

/** 解析自动抄送实名人员列表 */
export function resolveCcRecipientsForStep(
  permit: ConfinedSpacePermit,
  ccStep: ApprovalStepItem
): NonNullable<ApprovalStepItem['ccRecipients']> {
  const pool = resolveStepApproverPool(permit, ccStep);
  const direct = pool.authorized.filter(c => !c.isAdminFallback);
  const target = direct.length > 0 ? direct : pool.authorized;
  return target.map(c => ({
    userId: c.userId,
    userName: c.userName,
    empId: c.empId,
    empCode: c.empCode,
    empName: c.empName,
    deptName: c.deptName
  }));
}
