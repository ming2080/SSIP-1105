/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * 智慧船厂系统通知数据模型与自动化分发引擎
 * 核心能力：
 * 1. 告警类通知：解析告警策略配置的通知人员列表，确保列表中每位人员均收到独立站内通知，点击直达告警处置待处理页
 * 2. 作业票流程审批节点到达通知：基于作业票审批流实时解析当前待审节点授权审批人（及抄送人/状态变更申请人），点击直达对应状态票据处理页
 * 3. 管理员全量通知管理：支持按类型、阅读状态、处理状态、接收人筛选，批量已读/处理/删除、手动同步与公告派发
 */

import { ViewType } from '@/src/types';
import { AlarmEventRecord } from '@/src/types/alarmRecord';
import { AlarmRuleItem, getStoredAlarmRules } from './alarmData';
import { getStoredAlarmRecords } from './alarmRecordData';
import {
  ConfinedSpacePermit,
  getStoredConfinedPermits,
  getPermitGasApprovalGate,
  formatLocalDateTime
} from './confinedSpacePermitData';
import {
  CanonicalPermitState,
  PERMIT_STATE_META,
  normalizePermitState
} from './permitStateMachine';
import { SystemUser } from './userManagementData';
import {
  getReconciledSystemUsers,
  getStoredPersonnelList,
  resolveStepApproverPool,
  resolveCcRecipientsForStep,
  resolveSessionIdentity,
  isSystemUserEnabled
} from './userPersonnelLink';
import { APP_EVENTS, SessionUserDetail, emitAppEvent, onAppEvent } from '@/src/lib/eventBus';
import { STORAGE_KEYS, readStorageJson, writeStorageJson } from '@/src/lib/storage';
import { RouteQueryExtras } from '@/src/lib/router';

export type NotificationCategory = 'alarm' | 'permit_approval' | 'system_announcement';
export type NotificationLevel = 'high' | 'medium' | 'low' | 'info';
export type NotificationHandleStatus = 'pending' | 'handled';

export interface SystemNotificationTarget {
  view: ViewType;
  extras?: RouteQueryExtras;
  actionLabel: string;
}

export interface SystemNotificationItem {
  id: string;
  /** 用于业务幂等去重的唯一键，避免同一业务节点重复派发 */
  dedupeKey: string;
  category: NotificationCategory;
  subType:
    | 'alarm_triggered'
    | 'permit_step_arrived'
    | 'permit_cc_arrived'
    | 'permit_status_changed'
    | 'manual_broadcast';
  title: string;
  content: string;
  level: NotificationLevel;
  /** 接收人标识信息 */
  recipientUserId?: number | string;
  recipientUsername?: string;
  recipientName: string;
  recipientEmpId?: string;
  recipientRole?: string;
  /** 告警策略中配置的原始通知对象描述（便于管理员溯源核对） */
  configuredTargetLabel?: string;
  /** 来源业务实体元数据 */
  sourceId: string;
  sourceNo: string;
  sourceTitle: string;
  sourceStatus: string;
  sourceStatusLabel: string;
  /** 审批节点名或告警策略名称 */
  nodeOrPolicyName?: string;
  areaOrProject?: string;
  /** 点击后的目标跳转路由与上下文参数 */
  target: SystemNotificationTarget;
  /** 阅读状态 */
  isRead: boolean;
  readAt?: string;
  /** 处置/闭环状态 */
  handleStatus: NotificationHandleStatus;
  handledAt?: string;
  handledBy?: string;
  handleNote?: string;
  createdAt: string;
}

export interface ResolvedRecipient {
  key: string;
  userId?: number | string;
  username?: string;
  name: string;
  empId?: string;
  role?: string;
  configuredLabel?: string;
}

function nowFormatted(): string {
  return formatLocalDateTime(new Date());
}

function createNotificationId(prefix: string): string {
  const ts = Date.now().toString(36).toUpperCase();
  const rnd = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `${prefix}-${ts}-${rnd}`;
}

function normalizeText(value?: string): string {
  return (value || '').trim().toLowerCase();
}

/** 拆分告警配置中逗号/顿号/分号分隔的通知目标文本 */
function splitNotifyTargetTokens(raw?: string): string[] {
  if (!raw || !raw.trim()) return [];
  return raw
    .split(/[、,，;；|]+/)
    .map(s => s.trim())
    .filter(Boolean);
}

/** 从类似 "林峰 (车间安全主任)" 或 "安全员-陈建国" 中抽取核心人名 */
function extractCleanName(token: string): string {
  const withoutParens = token.replace(/[（(][^）)]*[）)]/g, '').trim();
  if (withoutParens.includes('-')) {
    const parts = withoutParens.split('-').map(p => p.trim()).filter(Boolean);
    if (parts.length >= 2) {
      return parts[parts.length - 1];
    }
  }
  return withoutParens;
}

/**
 * 将告警配置中的通知人员/角色条目解析为站内实名接收人列表
 * 保证告警配置通知人员列表中的每一位人员都能准确收到一条站内通知
 */
export function resolveAlarmNotifyRecipients(
  alarm: AlarmEventRecord,
  rules: AlarmRuleItem[],
  users: SystemUser[]
): ResolvedRecipient[] {
  const enabledUsers = users.filter(u => isSystemUserEnabled(u) && u.accountType !== 'public_terminal');
  const matchedRule = rules.find(
    r =>
      (alarm.policyId !== undefined && Number(r.id) === Number(alarm.policyId)) ||
      r.name === alarm.policyName
  );

  // 收集告警策略中配置的所有通知人员列表（按低/中/高级配置汇聚，确保通知名单内全员覆盖）
  const rawTargets: Array<{ token: string; sourceLabel: string }> = [];
  if (matchedRule?.notifyTargets) {
    const { low, mid, high } = matchedRule.notifyTargets;
    splitNotifyTargetTokens(low).forEach(token => rawTargets.push({ token, sourceLabel: `低级通知人: ${token}` }));
    splitNotifyTargetTokens(mid).forEach(token => rawTargets.push({ token, sourceLabel: `中级通知人: ${token}` }));
    splitNotifyTargetTokens(high).forEach(token => rawTargets.push({ token, sourceLabel: `高级通知人: ${token}` }));
  }

  // 补充告警记录自身的当前通知对象与升级计划中的通知人
  if (alarm.currentNotifyTarget) {
    splitNotifyTargetTokens(alarm.currentNotifyTarget).forEach(token =>
      rawTargets.push({ token, sourceLabel: `当前通知人: ${token}` })
    );
  }
  if (Array.isArray(alarm.upgradePlans)) {
    alarm.upgradePlans.forEach(plan => {
      if (plan.target) {
        splitNotifyTargetTokens(plan.target).forEach(token =>
          rawTargets.push({ token, sourceLabel: `${plan.level}级升级通知人: ${token}` })
        );
      }
    });
  }

  const recipientMap = new Map<string, ResolvedRecipient>();

  const addUserRecipient = (u: SystemUser, configuredLabel: string) => {
    const key = `usr:${u.userName}`;
    const existing = recipientMap.get(key);
    if (existing) {
      if (configuredLabel && existing.configuredLabel && !existing.configuredLabel.includes(configuredLabel)) {
        existing.configuredLabel = `${existing.configuredLabel} / ${configuredLabel}`;
      }
      return;
    }
    recipientMap.set(key, {
      key,
      userId: u.userId,
      username: u.userName,
      name: u.nickName || u.name || u.userName,
      empId: u.empId,
      role: u.role || u.empPostName || '系统用户',
      configuredLabel
    });
  };

  const addNamedRecipient = (name: string, roleLabel: string, configuredLabel: string) => {
    const clean = name.trim();
    if (!clean) return;
    const key = `name:${clean}`;
    if (recipientMap.has(key)) return;
    recipientMap.set(key, {
      key,
      name: clean,
      role: roleLabel,
      configuredLabel
    });
  };

  for (const { token, sourceLabel } of rawTargets) {
    const cleanName = extractCleanName(token);

    // 1. 精确匹配系统用户姓名 / 账号 / 工号
    const directUser = enabledUsers.find(
      u =>
        u.nickName === cleanName ||
        u.name === cleanName ||
        u.empName === cleanName ||
        u.userName.toLowerCase() === cleanName.toLowerCase() ||
        (cleanName.length >= 2 && (u.nickName?.includes(cleanName) || token.includes(u.nickName || '')))
    );

    if (directUser) {
      addUserRecipient(directUser, sourceLabel);
      continue;
    }

    // 2. 按造船厂标准岗位/角色关键词映射到对应在职系统用户，确保角色型通知配置也可落地到具体账号
    let roleMatched = false;

    if (token.includes('安全员') || token.includes('安环') || token.includes('巡检')) {
      const safetyUsers = enabledUsers.filter(
        u =>
          u.role === '安环巡检员' ||
          u.empPostName?.includes('安全') ||
          u.deptName?.includes('安环')
      );
      if (safetyUsers.length > 0) {
        safetyUsers.forEach(u => addUserRecipient(u, sourceLabel));
        roleMatched = true;
      }
    }

    if (token.includes('主任') || token.includes('班组长') || token.includes('施工')) {
      const workshopUsers = enabledUsers.filter(
        u =>
          u.role === '车间主任/班组长' ||
          u.permitApprovalRoles?.includes('作业部门负责人')
      );
      if (workshopUsers.length > 0) {
        workshopUsers.forEach(u => addUserRecipient(u, sourceLabel));
        roleMatched = true;
      }
    }

    if (token.includes('总监') || token.includes('指挥中心') || token.includes('厂级') || token.includes('项目经理')) {
      const leaderUsers = enabledUsers.filter(
        u =>
          u.role === '系统管理员' ||
          u.role === '造船项目管理员' ||
          u.permitApprovalRoles?.includes('安全环保部负责人')
      );
      if (leaderUsers.length > 0) {
        leaderUsers.forEach(u => addUserRecipient(u, sourceLabel));
        roleMatched = true;
      }
    }

    // 3. 若配置的是不在系统账号表中的具体人名/外协专员，仍保留一条定向通知记录供管理员追踪
    if (!roleMatched) {
      addNamedRecipient(cleanName, '告警配置通知人', sourceLabel);
    }
  }

  // 兜底：若告警未配置任何通知对象，至少通知系统管理员及安环巡检员
  if (recipientMap.size === 0) {
    const fallbackUsers = enabledUsers.filter(
      u => u.role === '系统管理员' || u.role === '安环巡检员'
    );
    fallbackUsers.forEach(u => addUserRecipient(u, '默认告警兜底通知'));
  }

  return Array.from(recipientMap.values());
}

/** 根据告警级别映射通知紧急度 */
function mapAlarmLevel(level: AlarmEventRecord['currentLevel']): NotificationLevel {
  if (level === '高') return 'high';
  if (level === '中') return 'medium';
  return 'low';
}

/** 根据作业票查找申请人对应的系统用户 */
function findApplicantRecipient(permit: ConfinedSpacePermit, users: SystemUser[]): ResolvedRecipient | null {
  const enabledUsers = users.filter(u => isSystemUserEnabled(u));
  const matched = enabledUsers.find(
    u =>
      (permit.applicantUsername && u.userName.toLowerCase() === permit.applicantUsername.toLowerCase()) ||
      (permit.applicantEmpId && u.empId === permit.applicantEmpId) ||
      (permit.applicant && (u.nickName === permit.applicant.trim() || u.empName === permit.applicant.trim()))
  );

  if (matched) {
    return {
      key: `usr:${matched.userName}`,
      userId: matched.userId,
      username: matched.userName,
      name: matched.nickName || matched.name || matched.userName,
      empId: matched.empId,
      role: matched.role || '作业票申请人'
    };
  }

  if (permit.applicant?.trim()) {
    return {
      key: `name:${permit.applicant.trim()}`,
      name: permit.applicant.trim(),
      role: '作业票申请人'
    };
  }

  return null;
}

/** 构造所有告警对应的预期通知（并同步处理状态） */
function buildAlarmNotificationSync(
  existingList: SystemNotificationItem[],
  alarms: AlarmEventRecord[],
  rules: AlarmRuleItem[],
  users: SystemUser[]
): { list: SystemNotificationItem[]; changed: boolean } {
  const byDedupe = new Map<string, SystemNotificationItem>(existingList.map(item => [item.dedupeKey, item]));
  let changed = false;
  const nowStr = nowFormatted();

  for (const alarm of alarms) {
    const isClosed = alarm.processStatus === 'closed' || alarm.processStatus === 'false_alarm';
    const statusLabel = isClosed ? (alarm.processStatus === 'false_alarm' ? '已核销误报' : '已处理') : '待处理';
    const recipients = resolveAlarmNotifyRecipients(alarm, rules, users);

    for (const rec of recipients) {
      const dedupeKey = `alarm:${alarm.id}:${rec.key}`;
      const existing = byDedupe.get(dedupeKey);

      if (existing) {
        // 如果告警状态已从待处理变为已处理，同步更新站内通知的处理闭环状态
        const nextHandleStatus: NotificationHandleStatus = isClosed ? 'handled' : existing.handleStatus;
        if (
          existing.sourceStatus !== alarm.processStatus ||
          existing.sourceStatusLabel !== statusLabel ||
          (isClosed && existing.handleStatus !== 'handled')
        ) {
          byDedupe.set(dedupeKey, {
            ...existing,
            sourceStatus: alarm.processStatus,
            sourceStatusLabel: statusLabel,
            handleStatus: nextHandleStatus,
            handledAt: isClosed ? existing.handledAt || alarm.closedTime || nowStr : existing.handledAt,
            handledBy: isClosed ? existing.handledBy || alarm.handler || '系统自动闭环' : existing.handledBy,
            configuredTargetLabel: rec.configuredLabel || existing.configuredTargetLabel
          });
          changed = true;
        }
        continue;
      }

      // 仅对当前待处理告警或实时告警派发新的站内告警通知（历史已归档的不再追溯刷屏）
      if (isClosed) continue;

      const areaDesc = [alarm.projectName && alarm.projectName !== '无项目关联' ? alarm.projectName : '', alarm.areaName]
        .filter(Boolean)
        .join(' · ');

      const newItem: SystemNotificationItem = {
        id: createNotificationId('NTF-ALM'),
        dedupeKey,
        category: 'alarm',
        subType: 'alarm_triggered',
        title: `【${alarm.currentLevel}级告警】${alarm.policyName}`,
        content: `${areaDesc || '厂区监控区域'}触发「${alarm.policyType}」告警（${alarm.currentValue || alarm.conditionDesc}），请立即前往告警处置待处理页面核查并闭环处置。`,
        level: mapAlarmLevel(alarm.currentLevel),
        recipientUserId: rec.userId,
        recipientUsername: rec.username,
        recipientName: rec.name,
        recipientEmpId: rec.empId,
        recipientRole: rec.role,
        configuredTargetLabel: rec.configuredLabel,
        sourceId: alarm.id,
        sourceNo: alarm.id,
        sourceTitle: alarm.policyName,
        sourceStatus: alarm.processStatus,
        sourceStatusLabel: statusLabel,
        nodeOrPolicyName: `${alarm.policyType} · ${alarm.policyName}`,
        areaOrProject: areaDesc || alarm.areaName,
        target: {
          view: 'alarm_records',
          extras: {
            filterType: 'pending',
            alarmId: alarm.id
          },
          actionLabel: '前往告警处置(待处理)'
        },
        isRead: false,
        handleStatus: 'pending',
        createdAt: alarm.triggerTime || nowStr
      };

      byDedupe.set(dedupeKey, newItem);
      changed = true;
    }
  }

  return {
    list: Array.from(byDedupe.values()),
    changed
  };
}

/** 构造所有作业票审批节点到达及状态变更通知 */
function buildPermitNotificationSync(
  existingList: SystemNotificationItem[],
  permits: ConfinedSpacePermit[],
  users: SystemUser[]
): { list: SystemNotificationItem[]; changed: boolean } {
  const personnel = getStoredPersonnelList();
  const byDedupe = new Map<string, SystemNotificationItem>(existingList.map(item => [item.dedupeKey, item]));
  let changed = false;
  const nowStr = nowFormatted();

  // 记录当前依然处于活跃待审的 (permitId:stepIndex) 集合，用于自动闭环已完成的历史节点通知
  const activePendingStepKeys = new Set<string>();

  for (const permit of permits) {
    const canonicalState: CanonicalPermitState = normalizePermitState(permit.status);
    const stateMeta = PERMIT_STATE_META[canonicalState];
    const spaceSummary = [permit.projectName, permit.confinedSpaceName].filter(Boolean).join(' · ');

    // 1. 审批中状态：检查是否通过气体审批前置门禁，向当前到达的待审节点全体授权审批人发送通知
    if (canonicalState === 'pending_approval' && getPermitGasApprovalGate(permit).allowed) {
      const currentPendingIdx = permit.approvalSteps.findIndex(
        s => s.stepType !== 'cc' && s.status === 'pending'
      );

      if (currentPendingIdx >= 0) {
        const currentStep = permit.approvalSteps[currentPendingIdx];
        activePendingStepKeys.add(`${permit.id}:${currentPendingIdx}`);

        const pool = resolveStepApproverPool(permit, currentStep, users, personnel);
        // 优先派发给直接授权人；若仅存在管理员兜底，则派发给兜底账号；同时保证配置了权限的人均收到通知
        const directApprovers = pool.authorized.filter(c => !c.isAdminFallback);
        const recipients = directApprovers.length > 0 ? pool.authorized : pool.authorized;

        // 计算到达时间：取上一个已通过节点的审批时间，或票据提交/更新时间
        let arrivedAt = permit.updatedAt || permit.createdAt || nowStr;
        if (currentPendingIdx > 0) {
          const prevStep = permit.approvalSteps[currentPendingIdx - 1];
          if (prevStep?.time) arrivedAt = prevStep.time;
        }

        const stepOrdinal = permit.approvalSteps
          .slice(0, currentPendingIdx + 1)
          .filter(s => s.stepType !== 'cc').length;
        const levelLabel = permit.level === 'level_1' ? '一级' : '二级';

        for (const candidate of recipients) {
          const dedupeKey = `permit:step:${permit.id}:${currentPendingIdx}:usr:${candidate.userName}`;
          const existing = byDedupe.get(dedupeKey);

          if (existing) {
            // 若该节点之前被撤销后重新回到待审，恢复为待处理
            if (existing.sourceStatus !== 'pending_approval') {
              byDedupe.set(dedupeKey, {
                ...existing,
                sourceStatus: 'pending_approval',
                sourceStatusLabel: '审批中',
                handleStatus: 'pending'
              });
              changed = true;
            }
            continue;
          }

          const newItem: SystemNotificationItem = {
            id: createNotificationId('NTF-PRM'),
            dedupeKey,
            category: 'permit_approval',
            subType: 'permit_step_arrived',
            title: `【审批节点到达】${permit.permitNo} · 待「${currentStep.roleName}」签批`,
            content: `${levelLabel}有限空间作业票「${permit.workContent}」（申请人：${permit.applicant}，${spaceSummary}）已流转至第${stepOrdinal}级「${currentStep.roleName}」节点，请及时进入审批处理。`,
            level: permit.level === 'level_1' ? 'high' : 'medium',
            recipientUserId: candidate.userId,
            recipientUsername: candidate.userName,
            recipientName: candidate.empName || candidate.nickName || candidate.userName,
            recipientEmpId: candidate.empId,
            recipientRole: currentStep.roleName,
            configuredTargetLabel: `审批节点：第${stepOrdinal}级 ${currentStep.roleName}`,
            sourceId: permit.id,
            sourceNo: permit.permitNo,
            sourceTitle: permit.workContent,
            sourceStatus: 'pending_approval',
            sourceStatusLabel: '审批中',
            nodeOrPolicyName: `第${stepOrdinal}级 · ${currentStep.roleName}`,
            areaOrProject: spaceSummary,
            target: {
              view: 'job_approval',
              extras: {
                approvalTab: 'pending',
                permitId: permit.id,
                permitStatus: 'pending_approval'
              },
              actionLabel: '前往作业票审批'
            },
            isRead: false,
            handleStatus: 'pending',
            createdAt: arrivedAt
          };

          byDedupe.set(dedupeKey, newItem);
          changed = true;
        }
      }
    }

    // 2. 抄送节点到达通知（如二级作业票终审自动抄送项目区域安全员）
    permit.approvalSteps.forEach((step, idx) => {
      if (step.stepType === 'cc' && step.status === 'approved') {
        const ccList =
          step.ccRecipients && step.ccRecipients.length > 0
            ? step.ccRecipients
            : resolveCcRecipientsForStep(permit, step);

        for (const cc of ccList) {
          const dedupeKey = `permit:cc:${permit.id}:${idx}:usr:${cc.userName}`;
          if (byDedupe.has(dedupeKey)) continue;

          byDedupe.set(dedupeKey, {
            id: createNotificationId('NTF-CC'),
            dedupeKey,
            category: 'permit_approval',
            subType: 'permit_cc_arrived',
            title: `【审批抄送】${permit.permitNo} · 已抄送「${step.roleName}」`,
            content: `${permit.level === 'level_1' ? '一级' : '二级'}有限空间作业票「${permit.workContent}」（${spaceSummary}）审批已完成并自动抄送给您，可点击查看票据详情与安全监护要求。`,
            level: 'info',
            recipientUserId: cc.userId,
            recipientUsername: cc.userName,
            recipientName: cc.empName || cc.userName,
            recipientEmpId: cc.empId,
            recipientRole: step.roleName,
            configuredTargetLabel: `抄送节点：${step.roleName}`,
            sourceId: permit.id,
            sourceNo: permit.permitNo,
            sourceTitle: permit.workContent,
            sourceStatus: canonicalState,
            sourceStatusLabel: stateMeta.label,
            nodeOrPolicyName: `抄送 · ${step.roleName}`,
            areaOrProject: spaceSummary,
            target: {
              view: 'job_approval',
              extras: {
                approvalTab: 'cc_me',
                permitId: permit.id,
                permitStatus: canonicalState
              },
              actionLabel: '查看抄送作业票'
            },
            isRead: false,
            handleStatus: 'pending',
            createdAt: step.time || permit.updatedAt || nowStr
          });
          changed = true;
        }
      }
    });

    // 3. 关键流程结果状态到达通知（已驳回 / 已通过 / 已作废），通知作业票申请人并跳转至对应状态页签
    if (canonicalState === 'rejected' || canonicalState === 'working' || canonicalState === 'cancelled') {
      const applicantRec = findApplicantRecipient(permit, users);
      if (applicantRec) {
        const dedupeKey = `permit:state:${permit.id}:${canonicalState}:${applicantRec.key}`;
        if (!byDedupe.has(dedupeKey)) {
          const levelLabel = permit.level === 'level_1' ? '一级' : '二级';
          const rejectedStep = permit.approvalSteps.find(s => s.status === 'rejected');
          const cancelHistory = [...(permit.approvalHistory || [])]
            .reverse()
            .find(h => h.action === 'cancelled' || h.action === 'forced_stop');
          const cancelReasonText = cancelHistory?.rejectReason || cancelHistory?.comment || '';

          const statusTitleMap: Record<'rejected' | 'working' | 'cancelled', string> = {
            rejected: `【审批已驳回】${permit.permitNo} · 请修改后重新提交`,
            working: `【审批已通过】${permit.permitNo} · 作业票已生效可开工`,
            cancelled: `【票据已作废】${permit.permitNo} · 对应作业时段已释放`
          };
          const statusContentMap: Record<'rejected' | 'working' | 'cancelled', string> = {
            rejected: `您申请的${levelLabel}作业票「${permit.workContent}」在「${rejectedStep?.roleName || '审批节点'}」被驳回${rejectedStep?.rejectReason ? `（原因：${rejectedStep.rejectReason}）` : ''}，点击跳转至已驳回票据页处理。`,
            working: `您申请的${levelLabel}作业票「${permit.workContent}」（${spaceSummary}）已完成全部审批节点并正式生效，点击跳转至已通过票据页查看或执行作业。`,
            cancelled: `作业票「${permit.workContent}」（${spaceSummary}）已执行作废处理${cancelReasonText ? `（原因：${cancelReasonText}）` : ''}，对应有限空间作业时间段已释放。`
          };

          byDedupe.set(dedupeKey, {
            id: createNotificationId('NTF-PST'),
            dedupeKey,
            category: 'permit_approval',
            subType: 'permit_status_changed',
            title: statusTitleMap[canonicalState],
            content: statusContentMap[canonicalState],
            level: canonicalState === 'rejected' ? 'high' : canonicalState === 'cancelled' ? 'medium' : 'info',
            recipientUserId: applicantRec.userId,
            recipientUsername: applicantRec.username,
            recipientName: applicantRec.name,
            recipientEmpId: applicantRec.empId,
            recipientRole: applicantRec.role,
            configuredTargetLabel: `作业票状态变更：${stateMeta.label}`,
            sourceId: permit.id,
            sourceNo: permit.permitNo,
            sourceTitle: permit.workContent,
            sourceStatus: canonicalState,
            sourceStatusLabel: stateMeta.label,
            nodeOrPolicyName: `状态流转 · ${stateMeta.label}`,
            areaOrProject: spaceSummary,
            target: {
              view: 'job_permits',
              extras: {
                permitStatus: canonicalState,
                permitId: permit.id
              },
              actionLabel: `前往${stateMeta.label}票据页`
            },
            isRead: false,
            handleStatus: canonicalState === 'cancelled' ? 'handled' : 'pending',
            createdAt: permit.updatedAt || permit.createdAt || nowStr
          });
          changed = true;
        }
      }
    }
  }

  // 4. 自动闭环已经审批完成或流转离开的历史审批节点通知
  const permitMap = new Map(permits.map(p => [p.id, p]));
  for (const [key, item] of byDedupe.entries()) {
    if (item.subType !== 'permit_step_arrived') continue;
    const match = key.match(/^permit:step:([^:]+):(\d+):/);
    if (!match) continue;
    const [, permitId, stepIdxStr] = match;
    const activeKey = `${permitId}:${stepIdxStr}`;
    if (!activePendingStepKeys.has(activeKey) && item.handleStatus !== 'handled') {
      const permit = permitMap.get(permitId);
      const nextState: CanonicalPermitState = permit ? normalizePermitState(permit.status) : 'completed';
      const nextMeta = PERMIT_STATE_META[nextState];
      byDedupe.set(key, {
        ...item,
        sourceStatus: nextState,
        sourceStatusLabel: nextMeta.label,
        handleStatus: 'handled',
        handledAt: item.handledAt || nowStr,
        handledBy: item.handledBy || '审批流转自动闭环',
        target:
          nextState === 'pending_approval'
            ? item.target
            : {
                view: 'job_permits',
                extras: {
                  permitStatus: nextState,
                  permitId
                },
                actionLabel: `查看${nextMeta.label}票据`
              }
      });
      changed = true;
    }
  }

  return {
    list: Array.from(byDedupe.values()),
    changed
  };
}

/** 按时间倒序排序通知（未处理优先同时间戳稳定排序） */
function sortNotifications(list: SystemNotificationItem[]): SystemNotificationItem[] {
  return [...list].sort((a, b) => {
    const timeDiff = (b.createdAt || '').localeCompare(a.createdAt || '');
    if (timeDiff !== 0) return timeDiff;
    return b.id.localeCompare(a.id);
  });
}

/** 读取本地持久化的全量系统通知（若首次为空则自动执行一次业务同步初始化） */
export function getStoredNotifications(): SystemNotificationItem[] {
  const saved = readStorageJson<SystemNotificationItem[] | null>(STORAGE_KEYS.SYSTEM_NOTIFICATIONS, null);
  if (Array.isArray(saved) && saved.length > 0) {
    return sortNotifications(saved);
  }
  return syncAllSystemNotifications();
}

/** 持久化全量系统通知并广播全局事件 */
export function saveStoredNotifications(list: SystemNotificationItem[]): void {
  const sorted = sortNotifications(list);
  writeStorageJson(STORAGE_KEYS.SYSTEM_NOTIFICATIONS, sorted);
  emitAppEvent(APP_EVENTS.NOTIFICATIONS_UPDATED, { notifications: sorted });
}

/**
 * 全量同步业务事件到系统站内通知（告警记录 + 告警策略通知人员列表 + 作业票审批节点）
 * 幂等执行：不会覆盖已读状态、管理员手工处置备注或自定义系统公告
 */
export function syncAllSystemNotifications(): SystemNotificationItem[] {
  const current = readStorageJson<SystemNotificationItem[]>(STORAGE_KEYS.SYSTEM_NOTIFICATIONS, []);
  const alarms = getStoredAlarmRecords();
  const rules = getStoredAlarmRules();
  const permits = getStoredConfinedPermits();
  const users = getReconciledSystemUsers();

  const afterAlarms = buildAlarmNotificationSync(current, alarms, rules, users);
  const afterPermits = buildPermitNotificationSync(afterAlarms.list, permits, users);
  const finalSorted = sortNotifications(afterPermits.list);

  if (afterAlarms.changed || afterPermits.changed || current.length === 0) {
    saveStoredNotifications(finalSorted);
  }
  return finalSorted;
}

/** 判断某条通知是否归属于当前登录用户 */
export function isNotificationForUser(
  item: SystemNotificationItem,
  currentUser?: Partial<SessionUserDetail> | null
): boolean {
  if (!currentUser) return true;
  const identity = resolveSessionIdentity(currentUser);

  if (
    identity.user?.userId !== undefined &&
    item.recipientUserId !== undefined &&
    String(identity.user.userId) === String(item.recipientUserId)
  ) {
    return true;
  }

  if (
    identity.username &&
    item.recipientUsername &&
    normalizeText(identity.username) === normalizeText(item.recipientUsername)
  ) {
    return true;
  }

  if (identity.empId && item.recipientEmpId && identity.empId === item.recipientEmpId) {
    return true;
  }

  if (identity.displayName && item.recipientName && identity.displayName.trim() === item.recipientName.trim()) {
    return true;
  }

  return false;
}

/** 获取指定登录用户的站内通知列表 */
export function getNotificationsForUser(
  currentUser?: Partial<SessionUserDetail> | null,
  allNotifications?: SystemNotificationItem[]
): SystemNotificationItem[] {
  const source = allNotifications ?? getStoredNotifications();
  if (!currentUser) return source;
  return source.filter(item => isNotificationForUser(item, currentUser));
}

/** 标记单条通知为已读 */
export function markNotificationRead(notificationId: string): SystemNotificationItem[] {
  const list = getStoredNotifications();
  const nowStr = nowFormatted();
  let changed = false;
  const updated = list.map(item => {
    if (item.id === notificationId && !item.isRead) {
      changed = true;
      return { ...item, isRead: true, readAt: nowStr };
    }
    return item;
  });
  if (changed) {
    saveStoredNotifications(updated);
  }
  return updated;
}

/** 将指定用户的全部未读通知标记为已读 */
export function markAllNotificationsReadForUser(
  currentUser?: Partial<SessionUserDetail> | null
): SystemNotificationItem[] {
  const list = getStoredNotifications();
  const nowStr = nowFormatted();
  let changed = false;
  const updated = list.map(item => {
    if (!item.isRead && isNotificationForUser(item, currentUser)) {
      changed = true;
      return { ...item, isRead: true, readAt: nowStr };
    }
    return item;
  });
  if (changed) {
    saveStoredNotifications(updated);
  }
  return updated;
}

/** 标记单条通知处理状态 */
export function updateNotificationHandleStatus(
  notificationId: string,
  handleStatus: NotificationHandleStatus,
  operatorName: string,
  handleNote?: string
): SystemNotificationItem[] {
  const list = getStoredNotifications();
  const nowStr = nowFormatted();
  const updated = list.map(item => {
    if (item.id !== notificationId) return item;
    return {
      ...item,
      isRead: true,
      readAt: item.readAt || nowStr,
      handleStatus,
      handledAt: handleStatus === 'handled' ? nowStr : undefined,
      handledBy: handleStatus === 'handled' ? operatorName : undefined,
      handleNote: handleNote !== undefined ? handleNote : item.handleNote
    };
  });
  saveStoredNotifications(updated);
  return updated;
}

/** 批量标记已读 */
export function batchMarkNotificationsRead(ids: string[]): SystemNotificationItem[] {
  if (ids.length === 0) return getStoredNotifications();
  const idSet = new Set(ids);
  const nowStr = nowFormatted();
  const updated = getStoredNotifications().map(item =>
    idSet.has(item.id)
      ? { ...item, isRead: true, readAt: item.readAt || nowStr }
      : item
  );
  saveStoredNotifications(updated);
  return updated;
}

/** 批量标记已处理 */
export function batchMarkNotificationsHandled(
  ids: string[],
  operatorName: string,
  handleNote?: string
): SystemNotificationItem[] {
  if (ids.length === 0) return getStoredNotifications();
  const idSet = new Set(ids);
  const nowStr = nowFormatted();
  const updated = getStoredNotifications().map(item =>
    idSet.has(item.id)
      ? {
          ...item,
          isRead: true,
          readAt: item.readAt || nowStr,
          handleStatus: 'handled' as const,
          handledAt: nowStr,
          handledBy: operatorName,
          handleNote: handleNote || item.handleNote || '管理员批量确认处理'
        }
      : item
  );
  saveStoredNotifications(updated);
  return updated;
}

/** 批量删除站内通知 */
export function batchDeleteNotifications(ids: string[]): SystemNotificationItem[] {
  if (ids.length === 0) return getStoredNotifications();
  const idSet = new Set(ids);
  const updated = getStoredNotifications().filter(item => !idSet.has(item.id));
  saveStoredNotifications(updated);
  return updated;
}

/** 管理员手动向指定人员列表发送站内通知 */
export function dispatchManualSystemNotification(params: {
  title: string;
  content: string;
  category: NotificationCategory;
  level: NotificationLevel;
  recipientUsernames: string[];
  senderName: string;
}): SystemNotificationItem[] {
  const users = getReconciledSystemUsers().filter(u => isSystemUserEnabled(u));
  const selectedUsers =
    params.recipientUsernames.length > 0
      ? users.filter(u => params.recipientUsernames.includes(u.userName))
      : users.filter(u => u.accountType !== 'public_terminal');

  const nowStr = nowFormatted();
  const batchNo = `SYS-${Date.now().toString().slice(-6)}`;
  const target: SystemNotificationTarget =
    params.category === 'alarm'
      ? {
          view: 'alarm_records',
          extras: { filterType: 'pending' },
          actionLabel: '前往告警处置(待处理)'
        }
      : params.category === 'permit_approval'
        ? {
            view: 'job_approval',
            extras: { approvalTab: 'pending' },
            actionLabel: '前往作业票审批'
          }
        : {
            view: 'dashboard',
            actionLabel: '查看管理工作台'
          };

  const createdItems: SystemNotificationItem[] = selectedUsers.map(u => ({
    id: createNotificationId('NTF-SYS'),
    dedupeKey: `manual:${batchNo}:${u.userName}`,
    category: params.category,
    subType: 'manual_broadcast',
    title: params.title.trim(),
    content: params.content.trim(),
    level: params.level,
    recipientUserId: u.userId,
    recipientUsername: u.userName,
    recipientName: u.nickName || u.name || u.userName,
    recipientEmpId: u.empId,
    recipientRole: u.role || '系统用户',
    configuredTargetLabel: `管理员(${params.senderName})定向派发`,
    sourceId: batchNo,
    sourceNo: batchNo,
    sourceTitle: params.title.trim(),
    sourceStatus: 'pending',
    sourceStatusLabel: '待确认',
    nodeOrPolicyName: '系统管理员站内派发',
    areaOrProject: '全厂站内通知中心',
    target,
    isRead: false,
    handleStatus: 'pending',
    createdAt: nowStr
  }));

  const updated = [...createdItems, ...getStoredNotifications()];
  saveStoredNotifications(updated);
  return updated;
}

/** 触发某条站内通知对应的页面跳转并自动标记已读 */
export function openNotificationTarget(item: SystemNotificationItem): void {
  markNotificationRead(item.id);
  emitAppEvent(APP_EVENTS.NAVIGATE_VIEW, {
    view: item.target.view,
    ...item.target.extras
  });
}

let bridgeInitialized = false;

/**
 * 启动全局业务事件 -> 系统通知自动同步桥接器（幂等初始化）
 * 监听告警记录变更、告警策略通知人变更、作业票状态/审批流转变更，自动实时生成和闭环站内通知
 */
export function initNotificationSyncBridge(): void {
  if (typeof window === 'undefined' || bridgeInitialized) return;
  bridgeInitialized = true;

  // 启动时执行一次初始同步
  syncAllSystemNotifications();

  onAppEvent(APP_EVENTS.ALARM_RECORDS_UPDATED, () => {
    syncAllSystemNotifications();
  });
  onAppEvent(APP_EVENTS.SHIPYARD_ALARM_UPDATED, () => {
    syncAllSystemNotifications();
  });
  onAppEvent(APP_EVENTS.ALARM_RULES_UPDATED, () => {
    syncAllSystemNotifications();
  });
  onAppEvent(APP_EVENTS.CONFINED_PERMIT_CHANGED, () => {
    syncAllSystemNotifications();
  });
}
