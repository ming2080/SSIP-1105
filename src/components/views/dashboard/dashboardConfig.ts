import { Users, User, AlertTriangle, Cpu, Activity, Compass } from 'lucide-react';

// 设备细分类型定义 (对应设备管理列表4分类: 主基站、气体探测器、声光报警器、摄像头)
export type DeviceCategoryType = 'all' | 'main_station' | 'gas_detector' | 'alarm' | 'camera';

// 造船项目3D模型层次定义 (底舱、中舱、甲板、机舱区、驾驶台、全船透视)
export type ShipModelLevel = 'all' | 'deck' | 'middle' | 'bottom' | 'engine' | 'bridge';

export interface ShipModelLevelOption {
  id: ShipModelLevel;
  name: string;
  shortName: string;
  description: string;
  elevation: string;
  color: string;
}

export const SHIP_MODEL_LEVELS: ShipModelLevelOption[] = [
  { id: 'all', name: '全船透视 (全部层级)', shortName: '全船透视', description: '全船多层三维透视全览', elevation: '全标高', color: '#00d2ff' },
  { id: 'deck', name: '甲板层 (主甲板/露天区)', shortName: '甲板层', description: '主甲板、管系与露天舾装作业区', elevation: '+18.5m ~ +24.0m', color: '#00e676' },
  { id: 'middle', name: '中舱层 (货舱/中层平台)', shortName: '中舱层', description: '货舱上部、通道走廊与隔离空舱', elevation: '+8.0m ~ +18.5m', color: '#38bdf8' },
  { id: 'bottom', name: '底舱层 (双层底/压载舱)', shortName: '底舱层', description: '双层底、压载水舱与龙骨密闭区', elevation: '0.0m ~ +8.0m', color: '#d946ef' },
  { id: 'engine', name: '机舱动力区 (主机/发电机)', shortName: '机舱区', description: '主机动力舱、集控室与辅机平台', elevation: '-2.0m ~ +12.0m', color: '#f59e0b' },
  { id: 'bridge', name: '驾驶台 (上层建筑/生活区)', shortName: '驾驶台', description: '驾控室、罗经甲板与上层生活楼', elevation: '+24.0m ~ +36.0m', color: '#a855f7' },
];

// 空间电子围栏区域接口 (对应附图的多边形分区与状态浮标，并与电子围栏模块保持配置一致)
export interface SpatialElectronicFence {
  id: string;
  name: string;
  code: string;
  scopeType?: 'yard' | 'project';
  projectId?: string;
  projectName?: string;
  type?: string;
  dangerLevel?: 'high' | 'medium' | 'low';
  points: string; // SVG 0 0 100 100 坐标百分比多边形
  strokeColor: string;
  fillColor: string;
  labelX: number; // 标签百分比坐标
  labelY: number;
  statusBadge?: {
    x: number;
    y: number;
    title: string;
    subText: string;
    statusColor?: string;
  };
  details: {
    areaType: string;
    securityLevel: string;
    allowedRoles: string;
    maxCapacity: number;
    currentOccupancy: number;
  };
  devices?: { id: string; name: string; type: string; status: string }[];
  todayViolations?: number;
}

// 空间定位设备实体接口 (包含经纬度/坐标、信号覆盖半径与监测参数)
export interface SpatialDevice {
  id: string;
  name: string;
  category: 'main_station' | 'gas_detector' | 'alarm' | 'camera';
  categoryLabel: string;
  code: string;
  location: string;
  top: string;
  left: string;
  status: 'online' | 'warning' | 'offline';
  coverageRadius: number; // 像素覆盖半径
  coverageColor: string; // 覆盖波纹主色
  battery: string;
  frequency: string;
  valueText?: string;
  power?: string;
  worldPos3d?: [number, number, number];
}

// 空间定位人员实体接口 (包含人员基本定位信息与冒泡坐标)
export interface SpatialWorkerDetail {
  id: string;
  name: string;
  role: string;
  status: 'online' | 'offline' | 'alarm' | string;
  location: string;
  top?: string;
  left?: string;
  baseStation?: string;
  projectName?: string;
  time?: string;
  battery?: string;
  signalPower?: string;
  phone?: string;
  company?: string;
  wearables?: string[];
  area?: string;
  workerRef?: YardWorkerPoint;
}

// 紧急安全告警实体接口 (用于触发告警时的明显提示窗)
export interface ActiveAlarmData {
  id: string;
  time: string;
  name: string;
  workerId?: string;
  role?: string;
  reason: string;
  location: string;
  projectName: string;
  dangerLevel: 'high' | 'medium' | 'low';
  category?: 'person' | 'environment' | 'device';
  categoryLabel?: string;
  gasReading?: string;
  deviceLinked?: string;
  status: 'pending' | 'handling' | 'resolved';
}

// 驾驶舱实时告警信息数据接口 (涵盖人员行为违规与环境气体/温度检测异常)
export interface DashboardAlertItem {
  id?: string;
  time: string;
  name: string;
  workerId?: string;
  role?: string;
  category: 'person' | 'environment' | 'device';
  categoryLabel: string;
  reason: string;
  location: string;
  dangerLevel: 'high' | 'medium' | 'low';
  gasReading?: string;
  deviceLinked?: string;
  status?: 'pending' | 'handling' | 'resolved';
}

// 导入船模背景图
import lngModelBg from '@/src/assets/images/lng_ship_model_1787972569670.jpg';
import containerModelBg from '@/src/assets/images/container_ship_model_1787972581740.jpg';
import tankerModelBg from '@/src/assets/images/tanker_ship_model_1787972594875.jpg';
import bulkModelBg from '@/src/assets/images/bulk_ship_model_1787972609425.jpg';

// 造船项目配置接口
export interface ProjectDashboardConfig {
  id: string;
  name: string;
  shipType: string;
  shipCode: string;
  phase: string;
  progress: number;
  dockingArea: string;
  manager: string;
  version: string;
  bgImage: string;
  totalPersonnel: number;
  onDutyPersonnel: number;
  unknownPersonnel: number;
  offDutyPersonnel: number;
  alarmPersonnel: number;
  distributionData: { name: string; value: number; max: number }[];
  typeData: { name: string; value: number; color: string; count?: number }[];
  trendData: { time: string; 在岗人数: number; 报警人数: number }[];
  deviceSummary: { total: number; online: number; offline: number; fault: number };
  deviceList: { id: string; type: string; status: string; location: string; statusColor: string; dotColor: string }[];
  alerts: DashboardAlertItem[];
  featuredWorker: { name: string; id: string; role: string; location: string; time: string; status: string };
  markers: { id: string; role: string; name: string; type: 'online' | 'offline' | 'alarm'; top: string; left: string }[];
  fences: { label: string; location: string; top: string; left: string; width: string; height: string }[];
  kpis: { label: string; value: string; change: string; isUp: boolean; icon: any; iconBg: string }[];
}

// 4大造船项目详细孪生数据 (与电子围栏模块保持项目ID、围栏及设备关联严格一致)
export const projectListConfig: ProjectDashboardConfig[] = [
  {
    id: 'PRJ-2026-LNG01',
    name: '17.4万m³ 薄膜型大型LNG船',
    shipType: 'LNG船',
    shipCode: 'HULL-LNG-174',
    phase: '合拢焊接',
    progress: 45,
    dockingArea: '东南造船厂',
    manager: '王建国',
    version: 'V2.1 (合拢合口焊接)',
    bgImage: lngModelBg,
    totalPersonnel: 186,
    onDutyPersonnel: 178,
    unknownPersonnel: 6,
    offDutyPersonnel: 8,
    alarmPersonnel: 3,
    distributionData: [
      { name: '1#液货舱', value: 52, max: 60 },
      { name: '2#液货舱', value: 46, max: 60 },
      { name: '合拢分段区', value: 38, max: 60 },
      { name: '主甲板管系', value: 24, max: 60 },
      { name: '机舱底部', value: 16, max: 60 },
      { name: '艏楼甲板', value: 10, max: 60 },
    ],
    typeData: [
      { name: '焊工技师', value: 42.5, color: '#00d2ff' },
      { name: '装配钳工', value: 26.8, color: '#00e676' },
      { name: '探伤质检', value: 18.2, color: '#ffb300' },
      { name: '安全巡检', value: 12.5, color: '#f4511e' },
    ],
    trendData: [
      { time: '00:00', 在岗人数: 28, 报警人数: 1 },
      { time: '04:00', 在岗人数: 20, 报警人数: 0 },
      { time: '08:00', 在岗人数: 165, 报警人数: 12 },
      { time: '12:00', 在岗人数: 178, 报警人数: 18 },
      { time: '16:00', 在岗人数: 172, 报警人数: 14 },
      { time: '20:00', 在岗人数: 85, 报警人数: 4 },
      { time: '24:00', 在岗人数: 30, 报警人数: 1 },
    ],
    deviceSummary: { total: 52, online: 49, offline: 2, fault: 1 },
    deviceList: [
      { id: 'LNG-BS-M01', type: '主甲板网关主基站', status: '在线', location: '主甲板中控室顶', statusColor: 'text-[#00e676]', dotColor: 'bg-[#00e676]' },
      { id: 'LNG-BS-W01', type: '合拢作业面基站', status: '在线', location: '1#绝热箱合拢位', statusColor: 'text-[#00e676]', dotColor: 'bg-[#00e676]' },
      { id: 'LNG-GAS-01', type: '四合一气体检测仪', status: '在线', location: '2#密闭货舱通道', statusColor: 'text-[#00e676]', dotColor: 'bg-[#00e676]' },
      { id: 'LNG-ALM-01', type: '吊装防碰声光报警', status: '在线', location: '主甲板吊运口', statusColor: 'text-[#00e676]', dotColor: 'bg-[#00e676]' },
      { id: 'LNG-BS-W02', type: '机舱作业面基站', status: '在线', location: '艉部主推进机舱', statusColor: 'text-[#00e676]', dotColor: 'bg-[#00e676]' },
      { id: 'LNG-BS-W03', type: '艏楼作业面基站', status: '离线', location: '艏楼压载舱', statusColor: 'text-[#ffb300]', dotColor: 'bg-[#ffb300]' },
    ],
    alerts: [
      { id: 'ALT-LNG-01', time: '10:28', name: 'LNG-GAS-01(气体仪)', category: 'environment', categoryLabel: '环境气体', reason: '1#密闭液货舱氧含量不足(17.9%缺氧)', location: '1#液货舱绝热合拢段', dangerLevel: 'high', gasReading: 'O₂: 17.9% (下限19.5%)', deviceLinked: 'LNG-GAS-01 & 声光报警器', status: 'pending' },
      { id: 'ALT-LNG-02', time: '10:14', name: '王亮 (高级焊工)', role: '合拢焊工', workerId: 'LNG-W12', category: 'person', categoryLabel: '人员违规', reason: '动火作业未设专职看火人', location: '主甲板合拢段管架', dangerLevel: 'high', gasReading: '动火温度 280℃', deviceLinked: 'AI高清摄像头CAM-02', status: 'handling' },
      { id: 'ALT-LNG-03', time: '09:55', name: 'LNG-GAS-02(探头)', category: 'environment', categoryLabel: '环境气体', reason: '2#罐体通道可燃气浓度偏高(16%LEL)', location: '2#罐体密闭通道', dangerLevel: 'high', gasReading: 'LEL: 16% (偏高警告)', deviceLinked: 'LNG-GAS-02 固定探测器', status: 'pending' },
      { id: 'ALT-LNG-04', time: '09:42', name: '赵宏 (装配工)', role: '绝热装配工', workerId: 'LNG-W03', category: 'person', categoryLabel: '人员违规', reason: '未佩戴防爆定位手环', location: '2#罐体通道', dangerLevel: 'medium', gasReading: '定位手环离线脱落', deviceLinked: '合拢作业面基站', status: 'resolved' },
      { id: 'ALT-LNG-05', time: '09:30', name: '陈兵 (探伤员)', role: '探伤技师', workerId: 'LNG-W08', category: 'person', categoryLabel: '人员违规', reason: '超出受限空间许可作业时间', location: '主泵舱底部', dangerLevel: 'medium', gasReading: '连续在舱 185分钟', deviceLinked: '受限空间门禁系统', status: 'resolved' },
      { id: 'ALT-LNG-06', time: '09:15', name: 'LNG-GAS-03(探头)', category: 'environment', categoryLabel: '环境气体', reason: '双层底压载水舱硫化氢检出(8.5ppm)', location: '双层底压载水舱', dangerLevel: 'medium', gasReading: 'H₂S: 8.5ppm', deviceLinked: '双层底防爆检测仪', status: 'resolved' },
    ],
    featuredWorker: {
      name: '张三 (组长)',
      id: 'LNG20260421',
      role: '高级焊接技师',
      location: '1#液货舱绝热合拢段',
      time: '2026-08-28 10:30:30',
      status: '在岗施工'
    },
    markers: [
      { id: 'LNG-W1', role: '合拢焊工', name: '张三', type: 'online', top: '26%', left: '38%' },
      { id: 'LNG-W2', role: '探伤员', name: '李四', type: 'online', top: '35%', left: '28%' },
      { id: 'LNG-W3', role: '绝热装配工', name: '王五', type: 'online', top: '30%', left: '52%' },
      { id: 'LNG-W4', role: '安全巡检员', name: '赵六', type: 'online', top: '22%', left: '66%' },
      { id: 'LNG-W5', role: '打磨工', name: '钱七', type: 'alarm', top: '48%', left: '42%' },
      { id: 'LNG-W6', role: '机舱电工', name: '孙八', type: 'offline', top: '40%', left: '60%' },
      { id: 'LNG-W7', role: '起重指挥工', name: '周九', type: 'online', top: '18%', left: '48%' },
    ],
    fences: [
      { label: '1#液货舱绝热合拢受限空间', location: '1#液货舱/合拢口', top: '28%', left: '22%', width: '95px', height: '55px' },
      { label: '主甲板高压管路动火作业区', location: '主甲板管系区域', top: '24%', left: '50%', width: '105px', height: '55px' }
    ],
    kpis: [
      { label: '船上作业总数', value: '186', change: '+3.8%', isUp: true, icon: Users, iconBg: 'bg-blue-600/30 text-[#00d2ff] border-blue-500/40' },
      { label: '在岗施工人数', value: '178', change: '+4.2%', isUp: true, icon: User, iconBg: 'bg-blue-600/30 text-[#00d2ff] border-blue-500/40' },
      { label: '受限空间违规', value: '3', change: '-25.0%', isUp: false, icon: AlertTriangle, iconBg: 'bg-amber-500/30 text-[#ffb300] border-amber-500/40' },
      { label: '船载传感器数', value: '52', change: '+5.0%', isUp: true, icon: Cpu, iconBg: 'bg-cyan-500/30 text-[#00d2ff] border-cyan-500/40' },
      { label: '合拢焊接进度', value: '45.0%', change: '+1.5%', isUp: true, icon: Activity, iconBg: 'bg-emerald-500/30 text-[#00e676] border-emerald-500/40' },
      { label: '气体监测达标率', value: '99.8%', change: '+0.2%', isUp: true, icon: Compass, iconBg: 'bg-indigo-500/30 text-[#8ab4f8] border-indigo-500/40' },
    ]
  },
  {
    id: 'PRJ-2026-CTN02',
    name: '24000TEU 超大型集装箱船',
    shipType: '集装箱船',
    shipCode: 'HULL-CTN-240',
    phase: '系泊试验',
    progress: 85,
    dockingArea: '马尾造船厂',
    manager: '李海波',
    version: 'V3.0 (系泊电气调试)',
    bgImage: containerModelBg,
    totalPersonnel: 142,
    onDutyPersonnel: 136,
    unknownPersonnel: 4,
    offDutyPersonnel: 6,
    alarmPersonnel: 2,
    distributionData: [
      { name: '集装箱导轨架', value: 48, max: 55 },
      { name: '驾驶甲板楼', value: 34, max: 55 },
      { name: '主推进主机舱', value: 28, max: 55 },
      { name: '首侧推机舱', value: 16, max: 55 },
      { name: '系泊绞缆甲板', value: 16, max: 55 },
    ],
    typeData: [
      { name: '电气调试', value: 38.6, color: '#00d2ff' },
      { name: '轮机调试', value: 32.4, color: '#00e676' },
      { name: '涂装补漆', value: 16.5, color: '#ffb300' },
      { name: '船东代表', value: 12.5, color: '#f4511e' },
    ],
    trendData: [
      { time: '00:00', 在岗人数: 15, 报警人数: 0 },
      { time: '04:00', 在岗人数: 10, 报警人数: 0 },
      { time: '08:00', 在岗人数: 120, 报警人数: 4 },
      { time: '12:00', 在岗人数: 136, 报警人数: 8 },
      { time: '16:00', 在岗人数: 130, 报警人数: 5 },
      { time: '20:00', 在岗人数: 55, 报警人数: 1 },
      { time: '24:00', 在岗人数: 18, 报警人数: 0 },
    ],
    deviceSummary: { total: 60, online: 58, offline: 2, fault: 0 },
    deviceList: [
      { id: 'CTN-BS-M01', type: '驾驶室顶甲板主基站', status: '在线', location: '驾驶室顶甲板', statusColor: 'text-[#00e676]', dotColor: 'bg-[#00e676]' },
      { id: 'CTN-BS-W01', type: '导轨架作业面基站', status: '在线', location: '10#箱位导轨架', statusColor: 'text-[#00e676]', dotColor: 'bg-[#00e676]' },
      { id: 'CTN-ALM-01', type: '落水防溺报警器', status: '在线', location: '艏艉系泊舷梯', statusColor: 'text-[#00e676]', dotColor: 'bg-[#00e676]' },
      { id: 'CTN-BS-W02', type: '中控室作业基站', status: '在线', location: '电气中控室', statusColor: 'text-[#00e676]', dotColor: 'bg-[#00e676]' },
      { id: 'CTN-GAS-01', type: '通风气体检测仪', status: '在线', location: '主机舱集控室', statusColor: 'text-[#00e676]', dotColor: 'bg-[#00e676]' },
    ],
    alerts: [
      { id: 'ALT-CTN-01', time: '10:22', name: '刘东 (电气工)', role: '电气工', workerId: 'CTN-W05', category: 'person', categoryLabel: '人员违规', reason: '舷侧临水高空作业未挂安全绳', location: '右舷艉甲板临水区', dangerLevel: 'high', gasReading: '高空防坠钩未锁止', deviceLinked: 'CTN-ALM-01 落水报警', status: 'pending' },
      { id: 'ALT-CTN-02', time: '10:05', name: 'CTN-GAS-01(VOC仪)', category: 'environment', categoryLabel: '环境气体', reason: '主机舱封闭涂装VOC挥发物超标(78mg/m³)', location: '主机舱双层底涂装段', dangerLevel: 'high', gasReading: 'VOC: 78mg/m³ (限值50)', deviceLinked: 'CTN-GAS-01 气体仪', status: 'pending' },
      { id: 'ALT-CTN-03', time: '09:40', name: '郭凯 (调试主管)', role: '调试工程师', workerId: 'CTN-W02', category: 'person', categoryLabel: '人员违规', reason: '高压配电屏带电调试未设警示牌', location: '配电控制中心', dangerLevel: 'medium', gasReading: '安全警示隔离缺失', deviceLinked: '中控室作业基站', status: 'handling' },
      { id: 'ALT-CTN-04', time: '09:18', name: 'CTN-GAS-02(探头)', category: 'environment', categoryLabel: '环境气体', reason: '首侧推机舱密闭舱段含氧量偏低(18.5%)', location: '首侧推机舱底部', dangerLevel: 'high', gasReading: 'O₂: 18.5% (轻度缺氧)', deviceLinked: '通风气体检测仪', status: 'resolved' },
      { id: 'ALT-CTN-05', time: '08:52', name: '王敏 (导轨装配工)', role: '装配钳工', workerId: 'CTN-W04', category: 'person', categoryLabel: '人员违规', reason: '进入导轨架起吊垂直坠物禁区', location: '10#箱位导轨架下方', dangerLevel: 'high', gasReading: 'UWB越界 2.2m', deviceLinked: '导轨架作业面基站', status: 'resolved' },
    ],
    featuredWorker: {
      name: '李海波 (主管)',
      id: 'CTN20260901',
      role: '系泊调试总师',
      location: '集控室主配电盘区',
      time: '2026-08-28 10:15:20',
      status: '带电调试'
    },
    markers: [
      { id: 'CTN-W1', role: '调试总师', name: '李海波', type: 'online', top: '24%', left: '70%' },
      { id: 'CTN-W2', role: '轮机调试工', name: '郑华', type: 'online', top: '38%', left: '48%' },
      { id: 'CTN-W3', role: '系泊工', name: '吴磊', type: 'online', top: '48%', left: '20%' },
      { id: 'CTN-W4', role: '导轨装配工', name: '王敏', type: 'alarm', top: '34%', left: '32%' },
      { id: 'CTN-W5', role: '电气工', name: '杨光', type: 'online', top: '30%', left: '56%' },
      { id: 'CTN-W6', role: '防坠巡检员', name: '刘强', type: 'online', top: '44%', left: '74%' },
      { id: 'CTN-W7', role: '验船师', name: '陈思远', type: 'offline', top: '20%', left: '62%' },
    ],
    fences: [
      { label: '艏楼导轨架安装禁区', location: '艏楼导轨安装面', top: '30%', left: '26%', width: '100px', height: '50px' },
      { label: '舷侧临水高空防坠警戒区', location: '舷侧临水边缘', top: '32%', left: '55%', width: '105px', height: '48px' }
    ],
    kpis: [
      { label: '调试人员总数', value: '142', change: '+2.1%', isUp: true, icon: Users, iconBg: 'bg-blue-600/30 text-[#00d2ff] border-blue-500/40' },
      { label: '在岗调试人数', value: '136', change: '+3.0%', isUp: true, icon: User, iconBg: 'bg-blue-600/30 text-[#00d2ff] border-blue-500/40' },
      { label: '高空防坠预警', value: '2', change: '-50.0%', isUp: false, icon: AlertTriangle, iconBg: 'bg-amber-500/30 text-[#ffb300] border-amber-500/40' },
      { label: '调试传感器数', value: '60', change: '+4.0%', isUp: true, icon: Cpu, iconBg: 'bg-cyan-500/30 text-[#00d2ff] border-cyan-500/40' },
      { label: '系泊试验进度', value: '85.0%', change: '+0.5%', isUp: true, icon: Activity, iconBg: 'bg-emerald-500/30 text-[#00e676] border-emerald-500/40' },
      { label: '临水边缘安全率', value: '100%', change: '0.0%', isUp: true, icon: Compass, iconBg: 'bg-indigo-500/30 text-[#8ab4f8] border-indigo-500/40' },
    ]
  },
  {
    id: 'PRJ-2026-VLCC03',
    name: '30万吨级 超大型原油船(VLCC)',
    shipType: '原油船',
    shipCode: 'HULL-VLCC-300',
    phase: '密闭涂装',
    progress: 60,
    dockingArea: '冠海造船厂',
    manager: '张明',
    version: 'V4.0 (试航前管系试压)',
    bgImage: tankerModelBg,
    totalPersonnel: 98,
    onDutyPersonnel: 94,
    unknownPersonnel: 3,
    offDutyPersonnel: 4,
    alarmPersonnel: 1,
    distributionData: [
      { name: '货油管系总管', value: 36, max: 40 },
      { name: '主甲板阀门段', value: 25, max: 40 },
      { name: '惰性气体机舱', value: 18, max: 40 },
      { name: '居住楼生活区', value: 15, max: 40 },
    ],
    typeData: [
      { name: '管系技工', value: 45.0, color: '#00d2ff' },
      { name: '压力测试', value: 25.0, color: '#00e676' },
      { name: '油漆防腐', value: 18.0, color: '#ffb300' },
      { name: '验船师', value: 12.0, color: '#f4511e' },
    ],
    trendData: [
      { time: '00:00', 在岗人数: 12, 报警人数: 0 },
      { time: '04:00', 在岗人数: 8, 报警人数: 0 },
      { time: '08:00', 在岗人数: 88, 报警人数: 3 },
      { time: '12:00', 在岗人数: 94, 报警人数: 5 },
      { time: '16:00', 在岗人数: 90, 报警人数: 3 },
      { time: '20:00', 在岗人数: 40, 报警人数: 1 },
      { time: '24:00', 在岗人数: 15, 报警人数: 0 },
    ],
    deviceSummary: { total: 44, online: 42, offline: 2, fault: 0 },
    deviceList: [
      { id: 'VLCC-BS-M01', type: '货油中控主基站', status: '在线', location: '主甲板中控楼', statusColor: 'text-[#00e676]', dotColor: 'bg-[#00e676]' },
      { id: 'VLCC-GAS-01', type: '泵舱VOC气体分析仪', status: '在线', location: '货油泵舱底段', statusColor: 'text-[#00e676]', dotColor: 'bg-[#00e676]' },
      { id: 'VLCC-BS-W01', type: '隔舱防爆基站', status: '在线', location: '1号隔离舱段', statusColor: 'text-[#00e676]', dotColor: 'bg-[#00e676]' },
      { id: 'VLCC-ALM-01', type: '管汇高压报警器', status: '在线', location: '甲板货油管汇处', statusColor: 'text-[#00e676]', dotColor: 'bg-[#00e676]' },
    ],
    alerts: [
      { id: 'ALT-VLCC-01', time: '10:28', name: 'VLCC-GAS-01(VOC仪)', category: 'environment', categoryLabel: '环境气体', reason: '货油泵舱VOC易燃气体浓度超标(89mg/m³)', location: '货油泵舱底部受限区', dangerLevel: 'high', gasReading: 'VOC: 89mg/m³ | LEL: 12%', deviceLinked: 'VLCC-GAS-01 分析仪', status: 'pending' },
      { id: 'ALT-VLCC-02', time: '10:15', name: 'VLCC-GAS-02(硫化氢仪)', category: 'environment', categoryLabel: '环境气体', reason: '1号隔离舱H₂S硫化氢气体超标预警(15.2ppm)', location: '1号隔舱下部管廊', dangerLevel: 'high', gasReading: 'H₂S: 15.2ppm (阈值10ppm)', deviceLinked: '隔舱防爆基站联动', status: 'pending' },
      { id: 'ALT-VLCC-03', time: '10:05', name: '陈明 (管工技师)', role: '管系技工', workerId: 'VLCC-W03', category: 'person', categoryLabel: '人员违规', reason: '货油总管2.5MPa高压试压区违规逗留', location: '主甲板左舷管架段', dangerLevel: 'high', gasReading: '高压试压保压警戒中', deviceLinked: '管汇高压报警器', status: 'handling' },
      { id: 'ALT-VLCC-04', time: '09:35', name: '刘小军 (涂装工)', role: '油漆防腐工', workerId: 'VLCC-W04', category: 'person', categoryLabel: '人员违规', reason: '密闭双层底受限空间静止超时(12min)', location: '双层底防腐涂装区', dangerLevel: 'high', gasReading: '静止 12分40秒 (防昏迷跌落)', deviceLinked: '防爆定位手环', status: 'resolved' },
      { id: 'ALT-VLCC-05', time: '09:10', name: 'VLCC-GAS-03(氧气仪)', category: 'environment', categoryLabel: '环境气体', reason: '惰性气体机舱氧含量异常下降(18.1%)', location: '惰性气体机舱', dangerLevel: 'high', gasReading: 'O₂: 18.1%', deviceLinked: '货油中控主基站', status: 'resolved' },
    ],
    featuredWorker: {
      name: '张明 (项目经理)',
      id: 'VLCC20251110',
      role: 'VLCC建造总管',
      location: '主甲板货油管汇处',
      time: '2026-08-28 09:50:12',
      status: '现场核验'
    },
    markers: [
      { id: 'VLCC-W1', role: '建造总管', name: '张明', type: 'online', top: '28%', left: '60%' },
      { id: 'VLCC-W2', role: '试压工程师', name: '宋超', type: 'online', top: '38%', left: '76%' },
      { id: 'VLCC-W3', role: '泵舱管工', name: '周志强', type: 'online', top: '44%', left: '46%' },
      { id: 'VLCC-W4', role: '防腐涂装工', name: '刘小军', type: 'alarm', top: '32%', left: '34%' },
      { id: 'VLCC-W5', role: '双层底焊工', name: '吴峰', type: 'online', top: '46%', left: '26%' },
      { id: 'VLCC-W6', role: '外籍验船师', name: 'Hans', type: 'offline', top: '24%', left: '78%' },
    ],
    fences: [
      { label: '泵舱与货油舱受限空间', location: '机舱双层底及泵舱区', top: '28%', left: '46%', width: '95px', height: '55px' },
      { label: '主甲板货油总管高压试压区', location: '主甲板高压管段', top: '30%', left: '74%', width: '90px', height: '48px' }
    ],
    kpis: [
      { label: '涂装作业人数', value: '98', change: '+1.2%', isUp: true, icon: Users, iconBg: 'bg-blue-600/30 text-[#00d2ff] border-blue-500/40' },
      { label: '在岗施工人数', value: '94', change: '+2.0%', isUp: true, icon: User, iconBg: 'bg-blue-600/30 text-[#00d2ff] border-blue-500/40' },
      { label: '试压安全告警', value: '1', change: '-66.7%', isUp: false, icon: AlertTriangle, iconBg: 'bg-amber-500/30 text-[#ffb300] border-amber-500/40' },
      { label: '在线传感器', value: '42', change: '+2.4%', isUp: true, icon: Cpu, iconBg: 'bg-cyan-500/30 text-[#00d2ff] border-cyan-500/40' },
      { label: '密闭涂装进度', value: '60.0%', change: '+3.0%', isUp: true, icon: Activity, iconBg: 'bg-emerald-500/30 text-[#00e676] border-emerald-500/40' },
      { label: '管系试压合格率', value: '100%', change: '0.0%', isUp: true, icon: Compass, iconBg: 'bg-indigo-500/30 text-[#8ab4f8] border-indigo-500/40' },
    ]
  },
  {
    id: 'PRJ-2026-BULK04',
    name: '8.2万吨 卡姆萨尔型散货船',
    shipType: '散货船',
    shipCode: 'HULL-BULK-082',
    phase: '分段搭载',
    progress: 30,
    dockingArea: '东南造船厂',
    manager: '陈远',
    version: 'V1.3 (分段总组搭载)',
    bgImage: bulkModelBg,
    totalPersonnel: 76,
    onDutyPersonnel: 72,
    unknownPersonnel: 2,
    offDutyPersonnel: 4,
    alarmPersonnel: 2,
    distributionData: [
      { name: '1#大舱分段', value: 28, max: 35 },
      { name: '2#大舱分段', value: 24, max: 35 },
      { name: '艉部机舱总组', value: 12, max: 35 },
      { name: '双层底压载舱', value: 8, max: 35 },
    ],
    typeData: [
      { name: '船台铆焊', value: 50.0, color: '#00d2ff' },
      { name: '起重吊装', value: 25.0, color: '#00e676' },
      { name: '分段校正', value: 15.0, color: '#ffb300' },
      { name: '安全监督', value: 10.0, color: '#f4511e' },
    ],
    trendData: [
      { time: '00:00', 在岗人数: 8, 报警人数: 0 },
      { time: '04:00', 在岗人数: 5, 报警人数: 0 },
      { time: '08:00', 在岗人数: 68, 报警人数: 2 },
      { time: '12:00', 在岗人数: 72, 报警人数: 4 },
      { time: '16:00', 在岗人数: 70, 报警人数: 3 },
      { time: '20:00', 在岗人数: 30, 报警人数: 1 },
      { time: '24:00', 在岗人数: 10, 报警人数: 0 },
    ],
    deviceSummary: { total: 32, online: 30, offline: 2, fault: 0 },
    deviceList: [
      { id: 'BULK-BS-M01', type: '船台总组主基站', status: '在线', location: '2号船台搭载总控', statusColor: 'text-[#00e676]', dotColor: 'bg-[#00e676]' },
      { id: 'BULK-BS-W01', type: '大舱舷梯基站', status: '在线', location: '1#大舱舷梯口', statusColor: 'text-[#00e676]', dotColor: 'bg-[#00e676]' },
      { id: 'BULK-GAS-01', type: '压载舱气体检测仪', status: '在线', location: '双层底压载舱', statusColor: 'text-[#00e676]', dotColor: 'bg-[#00e676]' },
      { id: 'BULK-ALM-01', type: '大件吊装防碰警报', status: '在线', location: '总组吊装龙门架', statusColor: 'text-[#00e676]', dotColor: 'bg-[#00e676]' },
    ],
    alerts: [
      { id: 'ALT-BULK-01', time: '10:18', name: 'BULK-GAS-01(气体仪)', category: 'environment', categoryLabel: '环境气体', reason: '双层底压载舱含氧量严重不足(17.6%缺氧)', location: '双层底压载水舱狭小段', dangerLevel: 'high', gasReading: 'O₂: 17.6% (严重缺氧)', deviceLinked: 'BULK-GAS-01 气体仪', status: 'pending' },
      { id: 'ALT-BULK-02', time: '09:50', name: '孙强 (船台铆工)', role: '船台铆工', workerId: 'BULK-W06', category: 'person', categoryLabel: '人员违规', reason: '大件分段吊装回转半径内违规停留', location: '2#大舱总组搭载区', dangerLevel: 'high', gasReading: '吊运防碰传感器抓拍', deviceLinked: '总组吊装龙门架基站', status: 'handling' },
      { id: 'ALT-BULK-03', time: '09:22', name: '王利 (结构焊工)', role: '合拢焊工', workerId: 'BULK-W03', category: 'person', categoryLabel: '人员违规', reason: '船台高空搭载作业安全带未牢固锁止', location: '1#大舱舷梯登高位', dangerLevel: 'high', gasReading: '防坠手环状态异常', deviceLinked: '大舱舷梯基站', status: 'resolved' },
      { id: 'ALT-BULK-04', time: '08:45', name: 'BULK-GAS-02(探头)', category: 'environment', categoryLabel: '环境气体', reason: '艉部机舱总组焊接切割易燃气体微泄漏', location: '艉部机舱总组区', dangerLevel: 'medium', gasReading: 'LEL: 9%', deviceLinked: '船台总组主基站', status: 'resolved' },
    ],
    featuredWorker: {
      name: '陈远 (搭载长)',
      id: 'BULK20260115',
      role: '船台总搭载工程师',
      location: '1#货舱基座定位点',
      time: '2026-08-28 09:35:40',
      status: '吊装对位'
    },
    markers: [
      { id: 'BULK-W1', role: '总搭载工', name: '陈远', type: 'online', top: '24%', left: '40%' },
      { id: 'BULK-W2', role: '吊车指挥', name: '赵刚', type: 'online', top: '20%', left: '54%' },
      { id: 'BULK-W3', role: '结构焊接工', name: '王利', type: 'alarm', top: '34%', left: '26%' },
      { id: 'BULK-W4', role: '分段校正工', name: '钱大明', type: 'online', top: '44%', left: '62%' },
      { id: 'BULK-W5', role: '探伤质检员', name: '孙建军', type: 'online', top: '38%', left: '72%' },
      { id: 'BULK-W6', role: '船台铆工', name: '周成', type: 'offline', top: '48%', left: '36%' },
    ],
    fences: [
      { label: '船台大件总组吊装警戒', location: '2号船台搭载区', top: '24%', left: '38%', width: '105px', height: '55px' },
      { label: '双层底压载舱密闭作业区', location: '双层底压载舱', top: '30%', left: '70%', width: '95px', height: '50px' }
    ],
    kpis: [
      { label: '船台搭载人数', value: '76', change: '+2.7%', isUp: true, icon: Users, iconBg: 'bg-blue-600/30 text-[#00d2ff] border-blue-500/40' },
      { label: '在岗施工人数', value: '72', change: '+3.1%', isUp: true, icon: User, iconBg: 'bg-blue-600/30 text-[#00d2ff] border-blue-500/40' },
      { label: '吊装区域告警', value: '2', change: '0.0%', isUp: true, icon: AlertTriangle, iconBg: 'bg-amber-500/30 text-[#ffb300] border-amber-500/40' },
      { label: '在线定位设备', value: '30', change: '+3.4%', isUp: true, icon: Cpu, iconBg: 'bg-cyan-500/30 text-[#00d2ff] border-cyan-500/40' },
      { label: '分段总组进度', value: '30.0%', change: '+2.0%', isUp: true, icon: Activity, iconBg: 'bg-emerald-500/30 text-[#00e676] border-emerald-500/40' },
      { label: '高空防坠合格率', value: '99.5%', change: '+0.5%', isUp: true, icon: Compass, iconBg: 'bg-indigo-500/30 text-[#8ab4f8] border-indigo-500/40' },
    ]
  },
  {
    id: 'PRJ-2026-PCTC05',
    name: '17.5万吨 PCTC双燃料汽车运输船',
    shipType: '汽车运输船',
    shipCode: 'HULL-PCTC-175',
    phase: '舾装系统调试',
    progress: 72,
    dockingArea: '2号码头 (停放舾装)',
    manager: '吴强',
    version: 'V2.4 (滚装滚卸系统调试)',
    bgImage: containerModelBg,
    totalPersonnel: 115,
    onDutyPersonnel: 108,
    unknownPersonnel: 5,
    offDutyPersonnel: 7,
    alarmPersonnel: 1,
    distributionData: [
      { name: '甲板滚装区', value: 38, max: 45 },
      { name: 'LNG双燃料罐', value: 28, max: 45 },
      { name: '主推进主机舱', value: 24, max: 45 },
      { name: '驾驶甲板楼', value: 18, max: 45 },
    ],
    typeData: [
      { name: '舾装电工', value: 40.0, color: '#00d2ff' },
      { name: '液压调试', value: 30.0, color: '#00e676' },
      { name: '防腐涂装', value: 18.0, color: '#ffb300' },
      { name: '验船师', value: 12.0, color: '#f4511e' },
    ],
    trendData: [
      { time: '00:00', 在岗人数: 12, 报警人数: 0 },
      { time: '04:00', 在岗人数: 8, 报警人数: 0 },
      { time: '08:00', 在岗人数: 98, 报警人数: 2 },
      { time: '12:00', 在岗人数: 108, 报警人数: 3 },
      { time: '16:00', 在岗人数: 102, 报警人数: 1 },
      { time: '20:00', 在岗人数: 45, 报警人数: 0 },
      { time: '24:00', 在岗人数: 15, 报警人数: 0 },
    ],
    deviceSummary: { total: 48, online: 46, offline: 2, fault: 0 },
    deviceList: [
      { id: 'PCTC-BS-M01', type: '2号码头舾装主基站', status: '在线', location: '2号码头中控塔', statusColor: 'text-[#00e676]', dotColor: 'bg-[#00e676]' },
      { id: 'PCTC-BS-W01', type: '滚装跳板作业面基站', status: '在线', location: '艉部滚装跳板', statusColor: 'text-[#00e676]', dotColor: 'bg-[#00e676]' },
      { id: 'PCTC-GAS-01', type: '双燃料气体检测仪', status: '在线', location: 'LNG双燃料罐区', statusColor: 'text-[#00e676]', dotColor: 'bg-[#00e676]' },
      { id: 'PCTC-ALM-01', type: '液压坡道声光警报器', status: '在线', location: '甲板活动坡道', statusColor: 'text-[#00e676]', dotColor: 'bg-[#00e676]' },
    ],
    alerts: [
      { id: 'ALT-PCTC-01', time: '10:20', name: 'PCTC-GAS-01(双燃料仪)', category: 'environment', categoryLabel: '环境气体', reason: 'LNG双燃料储罐区可燃气微泄漏预警(14%LEL)', location: 'C型LNG双燃料储罐区', dangerLevel: 'high', gasReading: 'LEL: 14% (一级预警)', deviceLinked: 'PCTC-GAS-01 检测仪', status: 'pending' },
      { id: 'ALT-PCTC-02', time: '10:12', name: '周杰 (液压调试工)', role: '液压工', workerId: 'PCTC-W02', category: 'person', categoryLabel: '人员违规', reason: '液压跳板联动升降动作区未经许可进入', location: '3#滚装甲板跳板口', dangerLevel: 'high', gasReading: '防碰雷达持续触发', deviceLinked: '液压坡道声光警报器', status: 'handling' },
      { id: 'ALT-PCTC-03', time: '09:40', name: 'PCTC-GAS-02(尾气探头)', category: 'environment', categoryLabel: '环境气体', reason: '封闭滚装车库调试车辆尾气CO超标(58ppm)', location: '5#封闭滚装甲板', dangerLevel: 'medium', gasReading: 'CO: 58ppm (标准≤30ppm)', deviceLinked: '2号码头舾装主基站', status: 'resolved' },
      { id: 'ALT-PCTC-04', time: '09:05', name: '刘涛 (安全巡检)', role: '安全巡检员', workerId: 'PCTC-W04', category: 'person', categoryLabel: '人员违规', reason: '未按防爆要求佩戴防爆对讲机与工牌', location: '艉部跳板液压泵站', dangerLevel: 'medium', gasReading: '防爆合规性检查不合格', deviceLinked: '滚装跳板作业面基站', status: 'resolved' },
    ],
    featuredWorker: {
      name: '吴强 (调试组长)',
      id: 'PCTC20260308',
      role: '滚装系统调试总师',
      location: '艉部跳板液压泵站',
      time: '2026-08-28 10:05:18',
      status: '带压测试'
    },
    markers: [
      { id: 'PCTC-W1', role: '调试总师', name: '吴强', type: 'online', top: '26%', left: '72%' },
      { id: 'PCTC-W2', role: '液压工', name: '郑力', type: 'online', top: '38%', left: '48%' },
      { id: 'PCTC-W3', role: '舾装电工', name: '马超', type: 'online', top: '44%', left: '28%' },
      { id: 'PCTC-W4', role: '安全巡检员', name: '刘涛', type: 'alarm', top: '32%', left: '56%' },
    ],
    fences: [
      { label: '艉部滚装跳板液压测试警戒区', location: '艉部滚装跳板', top: '28%', left: '60%', width: '100px', height: '50px' },
      { label: 'LNG双燃料罐密闭管制区', location: 'C型LNG储罐区', top: '32%', left: '30%', width: '95px', height: '48px' }
    ],
    kpis: [
      { label: '舾装调试人数', value: '115', change: '+1.8%', isUp: true, icon: Users, iconBg: 'bg-blue-600/30 text-[#00d2ff] border-blue-500/40' },
      { label: '在岗施工人数', value: '108', change: '+2.5%', isUp: true, icon: User, iconBg: 'bg-blue-600/30 text-[#00d2ff] border-blue-500/40' },
      { label: '滚装测试告警', value: '1', change: '-50.0%', isUp: false, icon: AlertTriangle, iconBg: 'bg-amber-500/30 text-[#ffb300] border-amber-500/40' },
      { label: '在线定位设备', value: '46', change: '+4.2%', isUp: true, icon: Cpu, iconBg: 'bg-cyan-500/30 text-[#00d2ff] border-cyan-500/40' },
      { label: '舾装调试进度', value: '72.0%', change: '+1.0%', isUp: true, icon: Activity, iconBg: 'bg-emerald-500/30 text-[#00e676] border-emerald-500/40' },
      { label: '滚装跳板合格率', value: '100%', change: '0.0%', isUp: true, icon: Compass, iconBg: 'bg-indigo-500/30 text-[#8ab4f8] border-indigo-500/40' },
    ]
  },
  {
    id: 'PRJ-2026-WIND06',
    name: '1500吨 自升式海上风电安装船',
    shipType: '风电安装船',
    shipCode: 'HULL-WIND-1500',
    phase: '桩腿合拢搭设',
    progress: 52,
    dockingArea: '4号造船台 (停放搭载)',
    manager: '徐立',
    version: 'V1.8 (自升桩腿吊装合拢)',
    bgImage: lngModelBg,
    totalPersonnel: 88,
    onDutyPersonnel: 82,
    unknownPersonnel: 3,
    offDutyPersonnel: 6,
    alarmPersonnel: 2,
    distributionData: [
      { name: '4#自升桩腿区', value: 32, max: 40 },
      { name: '1200T绕桩起重机', value: 26, max: 40 },
      { name: 'DP2动力定位舱', value: 14, max: 40 },
      { name: '甲板风机堆存区', value: 10, max: 40 },
    ],
    typeData: [
      { name: '重型起重', value: 42.0, color: '#00d2ff' },
      { name: '高空合拢焊工', value: 32.0, color: '#00e676' },
      { name: '液压插桩调试', value: 16.0, color: '#ffb300' },
      { name: '质检安全', value: 10.0, color: '#f4511e' },
    ],
    trendData: [
      { time: '00:00', 在岗人数: 10, 报警人数: 0 },
      { time: '04:00', 在岗人数: 6, 报警人数: 0 },
      { time: '08:00', 在岗人数: 78, 报警人数: 2 },
      { time: '12:00', 在岗人数: 82, 报警人数: 4 },
      { time: '16:00', 在岗人数: 76, 报警人数: 2 },
      { time: '20:00', 在岗人数: 30, 报警人数: 1 },
      { time: '24:00', 在岗人数: 12, 报警人数: 0 },
    ],
    deviceSummary: { total: 38, online: 36, offline: 2, fault: 0 },
    deviceList: [
      { id: 'WIND-BS-M01', type: '4号船台风电搭载主基站', status: '在线', location: '4号船台塔吊顶', statusColor: 'text-[#00e676]', dotColor: 'bg-[#00e676]' },
      { id: 'WIND-BS-W01', type: '桩腿高空作业面基站', status: '在线', location: '3#桩腿50m平台', statusColor: 'text-[#00e676]', dotColor: 'bg-[#00e676]' },
      { id: 'WIND-GAS-01', type: '密闭管廊气体分析仪', status: '在线', location: '桩腿升降机构管廊', statusColor: 'text-[#00e676]', dotColor: 'bg-[#00e676]' },
      { id: 'WIND-ALM-01', type: '1200T绕桩吊防碰报警器', status: '在线', location: '绕桩起重机吊臂', statusColor: 'text-[#00e676]', dotColor: 'bg-[#00e676]' },
    ],
    alerts: [
      { id: 'ALT-WIND-01', time: '10:35', name: '黄伟 (高空焊工)', role: '高空合拢焊工', workerId: 'WIND-W02', category: 'person', categoryLabel: '人员违规', reason: '3#自升桩腿50m高空作业未双钩挂扣', location: '3#桩腿50m高空平台', dangerLevel: 'high', gasReading: '高空防坠传感器失联', deviceLinked: '桩腿高空作业面基站', status: 'pending' },
      { id: 'ALT-WIND-02', time: '10:18', name: 'WIND-GAS-01(分析仪)', category: 'environment', categoryLabel: '环境气体', reason: '桩腿升降机构密闭管廊含氧量不足(18.3%)', location: '桩腿升降机构密闭管廊', dangerLevel: 'high', gasReading: 'O₂: 18.3% (偏低警告)', deviceLinked: 'WIND-GAS-01 气体仪', status: 'handling' },
      { id: 'ALT-WIND-03', time: '09:45', name: '高飞 (起重工)', role: '起重工', workerId: 'WIND-W03', category: 'person', categoryLabel: '人员违规', reason: '1200T绕桩起重机旋转盲区违规穿越', location: '主绕桩起重机基座旋转带', dangerLevel: 'high', gasReading: '旋转雷达防碰抓拍', deviceLinked: '1200T绕桩吊防碰报警器', status: 'resolved' },
      { id: 'ALT-WIND-04', time: '09:10', name: 'WIND-GAS-02(探头)', category: 'environment', categoryLabel: '环境气体', reason: '4#桩腿高空合拢焊接燃气管压差偏高预警', location: '4#桩腿合拢作业面', dangerLevel: 'medium', gasReading: '燃气管压差 +15%', deviceLinked: '4号船台风电主基站', status: 'resolved' },
    ],
    featuredWorker: {
      name: '徐立 (总工程师)',
      id: 'WIND20260512',
      role: '桩腿合拢工程师',
      location: '1200T绕桩吊基座',
      time: '2026-08-28 10:20:45',
      status: '垂直测量'
    },
    markers: [
      { id: 'WIND-W1', role: '总工程师', name: '徐立', type: 'online', top: '24%', left: '50%' },
      { id: 'WIND-W2', role: '高空焊工', name: '高飞', type: 'alarm', top: '18%', left: '34%' },
      { id: 'WIND-W3', role: '起重指挥', name: '陈兵', type: 'online', top: '36%', left: '65%' },
      { id: 'WIND-W4', role: '升降机构调试', name: '孙跃', type: 'online', top: '46%', left: '40%' },
    ],
    fences: [
      { label: '自升桩腿50m高空合拢警戒区', location: '3#、4#自升桩腿', top: '22%', left: '32%', width: '105px', height: '52px' },
      { label: '1200T绕桩起重机旋转警戒区', location: '主绕桩起重机', top: '28%', left: '55%', width: '95px', height: '50px' }
    ],
    kpis: [
      { label: '桩腿搭设人数', value: '88', change: '+3.2%', isUp: true, icon: Users, iconBg: 'bg-blue-600/30 text-[#00d2ff] border-blue-500/40' },
      { label: '在岗施工人数', value: '82', change: '+3.8%', isUp: true, icon: User, iconBg: 'bg-blue-600/30 text-[#00d2ff] border-blue-500/40' },
      { label: '高空防坠告警', value: '2', change: '0.0%', isUp: true, icon: AlertTriangle, iconBg: 'bg-amber-500/30 text-[#ffb300] border-amber-500/40' },
      { label: '在线定位设备', value: '36', change: '+2.8%', isUp: true, icon: Cpu, iconBg: 'bg-cyan-500/30 text-[#00d2ff] border-cyan-500/40' },
      { label: '桩腿合拢进度', value: '52.0%', change: '+1.5%', isUp: true, icon: Activity, iconBg: 'bg-emerald-500/30 text-[#00e676] border-emerald-500/40' },
      { label: '垂直对位合格率', value: '100%', change: '0.0%', isUp: true, icon: Compass, iconBg: 'bg-indigo-500/30 text-[#8ab4f8] border-indigo-500/40' },
    ]
  }
];

// 6个停泊区域 (编号1~6) 移动码头与平船台配置 (只保留编号、名称与占用情况)
export const DOCK_ZONES_CONFIG = [
  {
    dockId: 'ZONE-01',
    zoneNumber: 1,
    dockName: '1号船台（2万吨船台）',
    maxCapacity: 2,
    currentCount: 1,
    top: '10%',
    left: '68%',
    borderColor: '#00d2ff',
    glowColor: 'rgba(0, 210, 255, 0.22)'
  },
  {
    dockId: 'ZONE-02',
    zoneNumber: 2,
    dockName: '2号码头',
    maxCapacity: 3,
    currentCount: 2,
    top: '23%',
    left: '68%',
    borderColor: '#ffb300',
    glowColor: 'rgba(255, 179, 0, 0.22)'
  },
  {
    dockId: 'ZONE-03',
    zoneNumber: 3,
    dockName: '3号码头',
    maxCapacity: 2,
    currentCount: 1,
    top: '43%',
    left: '68%',
    borderColor: '#38bdf8',
    glowColor: 'rgba(56, 189, 248, 0.22)'
  },
  {
    dockId: 'ZONE-04',
    zoneNumber: 4,
    dockName: '4号浮动码头',
    maxCapacity: 2,
    currentCount: 1,
    top: '56%',
    left: '68%',
    borderColor: '#a855f7',
    glowColor: 'rgba(168, 85, 247, 0.22)'
  },
  {
    dockId: 'ZONE-05',
    zoneNumber: 5,
    dockName: '5号码头',
    maxCapacity: 1,
    currentCount: 1,
    top: '69%',
    left: '68%',
    borderColor: '#00e676',
    glowColor: 'rgba(0, 230, 118, 0.22)'
  },
  {
    dockId: 'ZONE-06',
    zoneNumber: 6,
    dockName: '6号船台（平船台）',
    maxCapacity: 3,
    currentCount: 1,
    top: '82%',
    left: '68%',
    borderColor: '#f4511e',
    glowColor: 'rgba(244, 81, 30, 0.22)'
  }
];

// 6个区域下的在建造船项目与港作船只数据 (去掉了区域和码头信息)
export const IN_CONSTRUCTION_SHIP_PARKINGS = [
  {
    projectId: 'PRJ-2026-LNG01',
    name: '17.4万m³ 薄膜型大型LNG船',
    zoneNumber: 1,
    phase: '合拢焊接',
    progress: 45,
    badgeColor: '#00d2ff',
    workers: 186
  },
  {
    projectId: 'PRJ-2026-PCTC05',
    name: '17.5万吨 PCTC双燃料汽车船',
    zoneNumber: 2,
    phase: '舾装系统调试',
    progress: 72,
    badgeColor: '#ffb300',
    workers: 115
  },
  {
    projectId: 'PRJ-2026-BULK04',
    name: '8.2万吨 卡姆萨尔型散货船',
    zoneNumber: 2,
    phase: '分段搭载',
    progress: 30,
    badgeColor: '#00e676',
    workers: 76
  },
  {
    projectId: 'PRJ-2026-CTN02',
    name: '24000TEU 超大型集装箱船',
    zoneNumber: 3,
    phase: '系泊试验',
    progress: 85,
    badgeColor: '#38bdf8',
    workers: 142
  },
  {
    projectId: 'PRJ-2026-WIND06',
    name: '1500吨 自升式风电安装船',
    zoneNumber: 4,
    phase: '桩腿合拢搭设',
    progress: 52,
    badgeColor: '#a855f7',
    workers: 88
  },
  {
    projectId: 'TUG-2026-01',
    name: '5000马力 港作拖轮 (海工拖01)',
    zoneNumber: 5,
    phase: '驻泊护航巡备',
    progress: 100,
    badgeColor: '#00e676',
    workers: 12,
    isTugboat: true
  },
  {
    projectId: 'PRJ-2026-VLCC03',
    name: '30万吨级 超大型原油船(VLCC)',
    zoneNumber: 6,
    phase: '密闭涂装',
    progress: 60,
    badgeColor: '#f4511e',
    workers: 98
  }
];

// 厂区视图的数据 (当日累计班组分布)
export const yardDistributionData = [
  { name: '安全环保部', value: 48, max: 350 },
  { name: '搭载部', value: 286, max: 350 },
  { name: '船装部', value: 165, max: 350 },
  { name: '机电部', value: 142, max: 350 },
  { name: '船体电焊班组', value: 320, max: 350 },
  { name: '喷涂班组', value: 118, max: 350 },
  { name: '船体装配班组', value: 210, max: 350 },
  { name: '涂装部', value: 132, max: 350 },
  { name: '船体打磨班组', value: 95, max: 350 },
];

export const yardTypeData = [
  { name: '管理人员', value: 12.3, count: 158, color: '#00b4d8' },
  { name: '技术人员', value: 28.7, count: 368, color: '#00d26a' },
  { name: '作业人员', value: 45.6, count: 586, color: '#ffc107' },
  { name: '外包人员', value: 13.4, count: 172, color: '#ff7849' },
];

// 近7日告警趋势数据 (展示人员违规与环境气体事件合计数趋势)
export const yardAlarmTrendData = [
  { day: '08-29', 人员告警: 6, 环境告警: 4, 告警总数: 10 },
  { day: '08-30', 人员告警: 9, 环境告警: 5, 告警总数: 14 },
  { day: '08-31', 人员告警: 4, 环境告警: 3, 告警总数: 7 },
  { day: '09-01', 人员告警: 11, 环境告警: 7, 告警总数: 18 },
  { day: '09-02', 人员告警: 8, 环境告警: 4, 告警总数: 12 },
  { day: '09-03', 人员告警: 7, 环境告警: 5, 告警总数: 12 },
  { day: '09-04', 人员告警: 5, 环境告警: 3, 告警总数: 8 },
];

export const projectAlarmTrendMap: Record<string, { day: string; 人员告警: number; 环境告警: number; 告警总数: number }[]> = {
  'PRJ-2026-LNG01': [
    { day: '08-29', 人员告警: 2, 环境告警: 1, 告警总数: 3 },
    { day: '08-30', 人员告警: 4, 环境告警: 2, 告警总数: 6 },
    { day: '08-31', 人员告警: 1, 环境告警: 1, 告警总数: 2 },
    { day: '09-01', 人员告警: 5, 环境告警: 3, 告警总数: 8 },
    { day: '09-02', 人员告警: 3, 环境告警: 2, 告警总数: 5 },
    { day: '09-03', 人员告警: 4, 环境告警: 1, 告警总数: 5 },
    { day: '09-04', 人员告警: 2, 环境告警: 1, 告警总数: 3 },
  ],
  'PRJ-2026-BOX02': [
    { day: '08-29', 人员告警: 3, 环境告警: 2, 告警总数: 5 },
    { day: '08-30', 人员告警: 5, 环境告警: 3, 告警总数: 8 },
    { day: '08-31', 人员告警: 2, 环境告警: 1, 告警总数: 3 },
    { day: '09-01', 人员告警: 6, 环境告警: 4, 告警总数: 10 },
    { day: '09-02', 人员告警: 4, 环境告警: 2, 告警总数: 6 },
    { day: '09-03', 人员告警: 3, 环境告警: 3, 告警总数: 6 },
    { day: '09-04', 人员告警: 3, 环境告警: 1, 告警总数: 4 },
  ],
  'PRJ-2026-TANK03': [
    { day: '08-29', 人员告警: 1, 环境告警: 2, 告警总数: 3 },
    { day: '08-30', 人员告警: 3, 环境告警: 1, 告警总数: 4 },
    { day: '08-31', 人员告警: 2, 环境告警: 1, 告警总数: 3 },
    { day: '09-01', 人员告警: 4, 环境告警: 3, 告警总数: 7 },
    { day: '09-02', 人员告警: 2, 环境告警: 2, 告警总数: 4 },
    { day: '09-03', 人员告警: 3, 环境告警: 1, 告警总数: 4 },
    { day: '09-04', 人员告警: 1, 环境告警: 1, 告警总数: 2 },
  ],
  'PRJ-2026-BULK04': [
    { day: '08-29', 人员告警: 2, 环境告警: 1, 告警总数: 3 },
    { day: '08-30', 人员告警: 3, 环境告警: 2, 告警总数: 5 },
    { day: '08-31', 人员告警: 1, 环境告警: 1, 告警总数: 2 },
    { day: '09-01', 人员告警: 4, 环境告警: 2, 告警总数: 6 },
    { day: '09-02', 人员告警: 3, 环境告警: 1, 告警总数: 4 },
    { day: '09-03', 人员告警: 2, 环境告警: 2, 告警总数: 4 },
    { day: '09-04', 人员告警: 2, 环境告警: 1, 告警总数: 3 },
  ],
  'PRJ-2026-CAR05': [
    { day: '08-29', 人员告警: 1, 环境告警: 1, 告警总数: 2 },
    { day: '08-30', 人员告警: 2, 环境告警: 2, 告警总数: 4 },
    { day: '08-31', 人员告警: 1, 环境告警: 0, 告警总数: 1 },
    { day: '09-01', 人员告警: 3, 环境告警: 2, 告警总数: 5 },
    { day: '09-02', 人员告警: 2, 环境告警: 1, 告警总数: 3 },
    { day: '09-03', 人员告警: 2, 环境告警: 1, 告警总数: 3 },
    { day: '09-04', 人员告警: 1, 环境告警: 1, 告警总数: 2 },
  ],
  'PRJ-2026-WIND06': [
    { day: '08-29', 人员告警: 1, 环境告警: 1, 告警总数: 2 },
    { day: '08-30', 人员告警: 2, 环境告警: 1, 告警总数: 3 },
    { day: '08-31', 人员告警: 1, 环境告警: 1, 告警总数: 2 },
    { day: '09-01', 人员告警: 3, 环境告警: 2, 告警总数: 5 },
    { day: '09-02', 人员告警: 2, 环境告警: 1, 告警总数: 3 },
    { day: '09-03', 人员告警: 2, 环境告警: 1, 告警总数: 3 },
    { day: '09-04', 人员告警: 1, 环境告警: 1, 告警总数: 2 },
  ],
};

export const yardAlerts: DashboardAlertItem[] = [
  { id: 'ALT-YD-01', time: '10:25', name: 'GD-02(硫化氢探头)', category: 'environment', categoryLabel: '环境气体', reason: 'H₂S硫化氢浓度超标(18.5ppm)', location: '519-1机舱底', dangerLevel: 'high', gasReading: 'H₂S: 18.5ppm (超标85%)', deviceLinked: 'GD-02 固定式探测仪', status: 'pending' },
  { id: 'ALT-YD-02', time: '10:18', name: 'GD-01(四合一气体仪)', category: 'environment', categoryLabel: '环境气体', reason: '密闭液货舱氧含量不足(17.8%缺氧)', location: '2#液货舱下层', dangerLevel: 'high', gasReading: 'O₂: 17.8% (下限19.5%)', deviceLinked: 'GD-01 便携式气体仪', status: 'pending' },
  { id: 'ALT-YD-03', time: '10:15', name: '张三 (组长)', role: '高级焊接技师', workerId: 'YD-W01', category: 'person', categoryLabel: '人员违规', reason: '未佩戴安全帽进入作业区', location: '2#船台搭载区', dangerLevel: 'medium', gasReading: 'AI视觉抓拍识别', deviceLinked: 'CAM-02 安全帽抓拍相机', status: 'handling' },
  { id: 'ALT-YD-04', time: '09:58', name: 'GD-03(VOC分析仪)', category: 'environment', categoryLabel: '环境气体', reason: '涂装车间VOC有机挥发物超标(86mg/m³)', location: '涂装车间3区', dangerLevel: 'high', gasReading: 'VOC: 86mg/m³ (限值50)', deviceLinked: 'GD-03 气体分析仪', status: 'pending' },
  { id: 'ALT-YD-05', time: '09:45', name: '李四 (装配工)', role: '装配钳工', workerId: 'YD-W04', category: 'person', categoryLabel: '人员违规', reason: '进入龙门吊大件吊装禁区', location: '1号码头吊运口', dangerLevel: 'high', gasReading: 'UWB越界 1.8m', deviceLinked: 'DEV-ALM-01 防碰报警器', status: 'handling' },
  { id: 'ALT-YD-06', time: '09:32', name: '王五 (打磨工)', role: '打磨技工', workerId: 'YD-W09', category: 'person', categoryLabel: '人员违规', reason: '受限空间作业静止超时(15min)', location: '机舱双层底', dangerLevel: 'high', gasReading: '静止 15分20秒 (防跌落昏迷)', deviceLinked: '防爆定位手环', status: 'resolved' },
  { id: 'ALT-YD-07', time: '09:20', name: 'FT-01(可燃气探头)', category: 'environment', categoryLabel: '环境气体', reason: '主甲板管架LEL可燃气达22%', location: '主甲板高压管路', dangerLevel: 'high', gasReading: 'LEL: 22% (临界报警)', deviceLinked: 'FT-01 探头联动声光', status: 'resolved' },
  { id: 'ALT-YD-08', time: '09:05', name: '赵六 (起重指挥)', role: '起重指挥工', workerId: 'YD-W15', category: 'person', categoryLabel: '人员违规', reason: '超出规定活动警戒范围', location: '总装车间东跨', dangerLevel: 'medium', gasReading: '越界 3.5m', deviceLinked: 'BS-01 (11号主基站)', status: 'resolved' },
  { id: 'ALT-YD-09', time: '08:50', name: '钱七 (油漆工)', role: '油漆防腐工', workerId: 'YD-W18', category: 'person', categoryLabel: '人员违规', reason: '未佩戴防爆定位手环进入油漆舱', location: '145-3油漆舱', dangerLevel: 'medium', gasReading: '定位手环离线脱落', deviceLinked: 'AL-01 防爆声光警报', status: 'resolved' },
  { id: 'ALT-YD-10', time: '08:35', name: '孙八 (电工)', role: '电气技工', workerId: 'YD-W22', category: 'person', categoryLabel: '人员违规', reason: '高压配电调试未设安全防护栏', location: '集控配电室', dangerLevel: 'medium', gasReading: 'AI工况识别违章', deviceLinked: 'CAM-01 智能摄像头', status: 'resolved' },
  { id: 'ALT-YD-11', time: '08:15', name: 'TH-04(温感探头)', category: 'environment', categoryLabel: '环境气体', reason: '合拢段动火温度异常过高(320℃)', location: '1#船台合拢口', dangerLevel: 'high', gasReading: 'Temp: 320℃ (动火无看火人)', deviceLinked: 'DEV-ALM-02 防撞报警器', status: 'resolved' },
];

export const yardDeviceTypes = [
  { name: '主基站', value: 218, color: '#00d2ff' },
  { name: '气体探测器', value: 162, color: '#00e676' },
  { name: '声光报警器', value: 132, color: '#ff9800' },
];

export const yardDeviceList = [
  { id: 'BS-01 (11号主基站)', type: '主基站', status: '在线', location: '制造部边跨路口', statusColor: 'text-[#00e676]', dotColor: 'bg-[#00e676]' },
  { id: 'BS-02 (7号主基站)', type: '主基站', status: '在线', location: '2万吨船台尾段', statusColor: 'text-[#00e676]', dotColor: 'bg-[#00e676]' },
  { id: 'BS-03 (5号主基站)', type: '主基站', status: '在线', location: '1号龙门吊立柱', statusColor: 'text-[#00e676]', dotColor: 'bg-[#00e676]' },
  { id: 'BS-04 (12号主基站)', type: '主基站', status: '在线', location: '涂装车间3区入口', statusColor: 'text-[#00e676]', dotColor: 'bg-[#00e676]' },
  { id: 'BS-05 (3号主基站)', type: '主基站', status: '在线', location: '分段搭载平台东', statusColor: 'text-[#00e676]', dotColor: 'bg-[#00e676]' },
  { id: 'BS-06 (8号主基站)', type: '主基站', status: '离线', location: '机电仓库顶层', statusColor: 'text-[#ffb300]', dotColor: 'bg-[#ffb300]' },
  { id: 'BS-07 (2号主基站)', type: '主基站', status: '在线', location: '艏部合拢口高架', statusColor: 'text-[#00e676]', dotColor: 'bg-[#00e676]' },
  { id: 'BS-08 (15号主基站)', type: '主基站', status: '在线', location: '4号浮动码头路口', statusColor: 'text-[#00e676]', dotColor: 'bg-[#00e676]' }
];

// 厂区全景图空间电子围栏多边形定义 (尺寸缩减为原来的一半 50%，保持中心位置与高精度贴合)
export const YARD_ELECTRONIC_FENCES: SpatialElectronicFence[] = [
  // 1. 龙门吊作业区 (紫色霓虹发光多边形，紧凑贴合龙门吊主梁与分段搭载区)
  {
    id: 'FENCE-YARD-01',
    name: '龙门吊核心起重作业警戒区',
    code: 'EF-2026-001',
    scopeType: 'yard',
    type: 'crane',
    dangerLevel: 'high',
    points: '31.1,26.3 40,22.8 44.1,27.7 46.3,33.3 43.3,33.9 33.1,33.3 31.7,27.8',
    strokeColor: '#d946ef',
    fillColor: 'rgba(217, 70, 239, 0.28)',
    labelX: 38,
    labelY: 30,
    statusBadge: {
      x: 38,
      y: 20,
      title: '龙门吊G-01: 起重防碰警戒中',
      subText: '作业状态: 正常',
      statusColor: '#00e676'
    },
    details: {
      areaType: '大型起重重型作业警戒区',
      securityLevel: '一级严控警戒 (声光联动 + 防碰传感器)',
      allowedRoles: '起重指挥工、龙门吊司机、合拢焊工',
      maxCapacity: 50,
      currentOccupancy: 28
    },
    devices: [
      { id: 'DEV-BS-01', name: '龙门吊主梁中枢基站', type: '定位基站', status: 'online' },
      { id: 'DEV-ALM-01', name: '龙门吊吊运防碰声光报警器', type: '声光报警器', status: 'online' }
    ],
    todayViolations: 3
  },

  // 2. 钢材与预处理厂区 (暖金黄色霓虹发光多边形，紧凑贴合预处理下料切割区)
  {
    id: 'FENCE-YARD-02',
    name: '钢材下料与分段预处理区',
    code: 'EF-2026-002',
    scopeType: 'yard',
    type: 'assembly',
    dangerLevel: 'medium',
    points: '34,64 45.2,64.3 47.7,70 51,75.3 34.2,76.9 33.4,70.3',
    strokeColor: '#f59e0b',
    fillColor: 'rgba(245, 158, 11, 0.25)',
    labelX: 41,
    labelY: 71,
    statusBadge: {
      x: 41,
      y: 60,
      title: '预处理下料流水线',
      subText: '自动化切割开工率: 92%',
      statusColor: '#00e5ff'
    },
    details: {
      areaType: '钢材堆存与智能预处理车间',
      securityLevel: '二级管控区域 (红外+定位基站)',
      allowedRoles: '数控切割工、行车吊运工、质检员',
      maxCapacity: 80,
      currentOccupancy: 45
    },
    devices: [
      { id: 'DEV-BS-03', name: '预处理总厂区主基站', type: '定位基站', status: 'online' },
      { id: 'DEV-GAS-01', name: '钢材车间防爆气体监测仪', type: '气体检测仪', status: 'online' },
      { id: 'DEV-ALM-02', name: '钢材运输通道防撞报警器', type: '声光报警器', status: 'online' }
    ],
    todayViolations: 2
  },

  // 3. 3号码头舾装泊位 & S105轮 (青蓝色霓虹发光多边形，紧凑贴合右侧舾装船体泊位)
  {
    id: 'FENCE-YARD-03',
    name: '3号码头舾装泊位水域管制区',
    code: 'EF-2026-003',
    scopeType: 'yard',
    type: 'dock',
    dangerLevel: 'high',
    points: '74.3,28.9 80.1,26.4 82.6,36.8 76,40.6 73.5,34.6',
    strokeColor: '#06b6d4',
    fillColor: 'rgba(6, 182, 212, 0.26)',
    labelX: 77,
    labelY: 34,
    statusBadge: {
      x: 77,
      y: 22,
      title: 'S105轮: 设备维护完成 85%',
      subText: '作业状态: 正常',
      statusColor: '#00e676'
    },
    details: {
      areaType: '深水舾装码头及靠泊船体作业面',
      securityLevel: '特级防跌落/防溺水管控区',
      allowedRoles: '舾装管系工、电气调试工程师、登船检查员',
      maxCapacity: 60,
      currentOccupancy: 34
    },
    devices: [
      { id: 'DEV-BS-02', name: '3号码头枢纽主基站', type: '定位基站', status: 'online' },
      { id: 'DEV-BS-06', name: 'S105轮甲板舾装基站', type: '作业面基站', status: 'online' }
    ],
    todayViolations: 0
  },

  // 4. 1号船台分段合拢区 (翠绿色霓虹发光多边形，紧凑贴合左上方船台滑道搭载区)
  {
    id: 'FENCE-YARD-04',
    name: '1#船台分段合拢滑道作业区',
    code: 'EF-2026-004',
    scopeType: 'yard',
    type: 'hull',
    dangerLevel: 'medium',
    points: '10.2,8.5 17.3,8.5 18.9,14.3 12.3,14.8 10.2,12.9',
    strokeColor: '#10b981',
    fillColor: 'rgba(16, 185, 129, 0.24)',
    labelX: 14,
    labelY: 12,
    statusBadge: {
      x: 14,
      y: 6,
      title: '1#船台分段合拢区',
      subText: '精度偏差: ±2mm (优)',
      statusColor: '#10b981'
    },
    details: {
      areaType: '船体主干分段搭载合拢船台',
      securityLevel: '一级受限空间/高空防坠管控',
      allowedRoles: '船体装配工、合拢焊工、探伤工程师',
      maxCapacity: 40,
      currentOccupancy: 19
    },
    devices: [
      { id: 'DEV-BS-05', name: '1#船台合拢作业面基站', type: '作业面基站', status: 'online' },
      { id: 'DEV-GAS-02', name: '龙门吊合拢舱段气体仪', type: '气体检测仪', status: 'online' }
    ],
    todayViolations: 1
  }
];

// 单船/分段各项目的专属空间电子围栏定义 (尺寸缩减为原来的一半 50%)
export const PROJECT_ELECTRONIC_FENCES: Record<string, SpatialElectronicFence[]> = {
  'PRJ-2026-LNG01': [
    {
      id: 'FENCE-LNG-01',
      name: '1#液货舱绝热合拢受限空间',
      code: 'EF-LNG-001',
      scopeType: 'project',
      projectId: 'PRJ-2026-LNG01',
      projectName: '17.4万m³ 薄膜型大型LNG船',
      dangerLevel: 'high',
      points: '20.5,35 29.5,35 31.5,48 19.5,48',
      strokeColor: '#06b6d4',
      fillColor: 'rgba(6, 182, 212, 0.26)',
      labelX: 25,
      labelY: 42,
      statusBadge: {
        x: 25,
        y: 28,
        title: '1#货舱绝热箱合拢',
        subText: '含氧量 20.9% 正常',
        statusColor: '#00e676'
      },
      details: {
        areaType: 'LNG船液货舱受限密闭空间',
        securityLevel: '特级密闭空间/有毒有害气体持续监控',
        allowedRoles: '绝热层焊接技师、装配钳工、安全员',
        maxCapacity: 30,
        currentOccupancy: 12
      },
      devices: [
        { id: 'LNG-GAS-01', name: '2#液货舱受限空间气体仪', type: '气体检测仪', status: 'online' },
        { id: 'LNG-BS-W01', name: '1#液货舱合拢作业面基站', type: '定位基站', status: 'online' }
      ],
      todayViolations: 2
    },
    {
      id: 'FENCE-LNG-02',
      name: '主甲板高压管路动火作业区',
      code: 'EF-LNG-002',
      scopeType: 'project',
      projectId: 'PRJ-2026-LNG01',
      projectName: '17.4万m³ 薄膜型大型LNG船',
      dangerLevel: 'high',
      points: '46,31 58,31 60,45 44,45',
      strokeColor: '#ef4444',
      fillColor: 'rgba(239, 68, 68, 0.25)',
      labelX: 52,
      labelY: 38,
      statusBadge: {
        x: 52,
        y: 24,
        title: '主甲板动火监控',
        subText: '专职看火人: 在岗',
        statusColor: '#00e676'
      },
      details: {
        areaType: '主甲板高压LNG管路与合拢动火区',
        securityLevel: '一级动火严格管控区 (双人专岗)',
        allowedRoles: '持动火证焊工、专职看火人、安全监督',
        maxCapacity: 25,
        currentOccupancy: 14
      },
      devices: [
        { id: 'LNG-ALM-01', name: '甲板吊装防碰声光报警器', type: '声光报警器', status: 'online' },
        { id: 'LNG-BS-M01', name: 'LNG船主甲板网关主基站', type: '定位基站', status: 'online' }
      ],
      todayViolations: 1
    }
  ],
  'PRJ-2026-CTN02': [
    {
      id: 'FENCE-CTN-01',
      name: '艏楼导轨架安装禁区',
      code: 'EF-CTN-001',
      scopeType: 'project',
      projectId: 'PRJ-2026-CTN02',
      projectName: '24000TEU 超大型集装箱船',
      dangerLevel: 'medium',
      points: '23,37 33,37 35,51 21.5,51',
      strokeColor: '#f59e0b',
      fillColor: 'rgba(245, 158, 11, 0.25)',
      labelX: 28,
      labelY: 44,
      statusBadge: {
        x: 28,
        y: 30,
        title: '导轨垂直度校正',
        subText: '偏差: ±1.2mm 达标',
        statusColor: '#00e676'
      },
      details: {
        areaType: '超大型集装箱导轨架起吊与垂直安装禁区',
        securityLevel: '二级落物防砸严控区',
        allowedRoles: '导轨装配钳工、起重指挥工、质检员',
        maxCapacity: 20,
        currentOccupancy: 8
      },
      devices: [
        { id: 'CTN-BS-W01', name: '10#箱位导轨作业面基站', type: '定位基站', status: 'online' }
      ],
      todayViolations: 0
    },
    {
      id: 'FENCE-CTN-02',
      name: '舷侧临水高空防坠警戒区',
      code: 'EF-CTN-002',
      scopeType: 'project',
      projectId: 'PRJ-2026-CTN02',
      projectName: '24000TEU 超大型集装箱船',
      dangerLevel: 'high',
      points: '51,36 68,36 66,49 49,49',
      strokeColor: '#00e5ff',
      fillColor: 'rgba(0, 229, 255, 0.24)',
      labelX: 58,
      labelY: 44,
      statusBadge: {
        x: 58,
        y: 28,
        title: '舷侧临水边缘防坠',
        subText: '安全绳挂扣率: 100%',
        statusColor: '#00e676'
      },
      details: {
        areaType: '高空舷侧与落水防溺高危管制区',
        securityLevel: '特级防坠落/防溺水联动报警',
        allowedRoles: '舾装调试工、电气工、安全巡检员',
        maxCapacity: 35,
        currentOccupancy: 18
      },
      devices: [
        { id: 'CTN-ALM-01', name: '艏艉系泊舷梯落水报警器', type: '声光报警器', status: 'online' },
        { id: 'CTN-BS-M01', name: '驾驶室顶甲板主基站', type: '定位基站', status: 'online' }
      ],
      todayViolations: 2
    }
  ],
  'PRJ-2026-VLCC03': [
    {
      id: 'FENCE-VLCC-01',
      name: '泵舱与货油舱受限空间',
      code: 'EF-VLCC-001',
      scopeType: 'project',
      projectId: 'PRJ-2026-VLCC03',
      projectName: '30万吨级 超大型原油船(VLCC)',
      dangerLevel: 'high',
      points: '39.5,33.5 54.5,33.5 56,48.5 38.5,48.5',
      strokeColor: '#ef4444',
      fillColor: 'rgba(239, 68, 68, 0.25)',
      labelX: 47,
      labelY: 41,
      statusBadge: {
        x: 47,
        y: 26,
        title: '货油泵舱封闭涂装',
        subText: 'VOC气体浓度: 达标',
        statusColor: '#00e676'
      },
      details: {
        areaType: '货油泵舱及双层底防腐涂装受限空间',
        securityLevel: '特级受限空间 (VOC挥发物与易燃气体监测)',
        allowedRoles: '货油管系工、防腐涂装工、安全员',
        maxCapacity: 25,
        currentOccupancy: 11
      },
      devices: [
        { id: 'VLCC-GAS-01', name: '货油泵舱防爆气体检测仪', type: '气体检测仪', status: 'online' },
        { id: 'VLCC-BS-W01', name: '1号隔舱防爆定位基站', type: '定位基站', status: 'online' }
      ],
      todayViolations: 1
    },
    {
      id: 'FENCE-VLCC-02',
      name: '主甲板货油总管高压试压区',
      code: 'EF-VLCC-002',
      scopeType: 'project',
      projectId: 'PRJ-2026-VLCC03',
      projectName: '30万吨级 超大型原油船(VLCC)',
      dangerLevel: 'medium',
      points: '69.5,34 81.5,34 80.5,46 68.5,46',
      strokeColor: '#f59e0b',
      fillColor: 'rgba(245, 158, 11, 0.25)',
      labelX: 75,
      labelY: 40,
      statusBadge: {
        x: 75,
        y: 26,
        title: '总管水压试验 2.5MPa',
        subText: '保压中: 无泄漏',
        statusColor: '#00e676'
      },
      details: {
        areaType: '主甲板超高压货油管系水压气密试验区',
        securityLevel: '二级高压禁入警戒',
        allowedRoles: '试压工程师、管工主管、验船师',
        maxCapacity: 15,
        currentOccupancy: 5
      },
      devices: [
        { id: 'VLCC-ALM-01', name: '货油管汇试压声光报警器', type: '声光报警器', status: 'online' },
        { id: 'VLCC-BS-M01', name: '货油控制中心主基站', type: '定位基站', status: 'online' }
      ],
      todayViolations: 0
    }
  ],
  'PRJ-2026-BULK04': [
    {
      id: 'FENCE-BULK-01',
      name: '船台大件总组吊装警戒',
      code: 'EF-BULK-001',
      scopeType: 'project',
      projectId: 'PRJ-2026-BULK04',
      projectName: '8.2万吨 卡姆萨尔型散货船',
      dangerLevel: 'high',
      points: '31,32.5 49,32.5 51,47.5 30,47.5',
      strokeColor: '#d946ef',
      fillColor: 'rgba(217, 70, 239, 0.28)',
      labelX: 40,
      labelY: 40,
      statusBadge: {
        x: 40,
        y: 24,
        title: '大舱总组分段吊装',
        subText: '警戒半径: 30米',
        statusColor: '#00e676'
      },
      details: {
        areaType: '船台总组分段整体吊装与精准对位区',
        securityLevel: '一级吊装重型警戒',
        allowedRoles: '船台铆焊工、吊装总指挥、校正工',
        maxCapacity: 30,
        currentOccupancy: 15
      },
      devices: [
        { id: 'BULK-BS-M01', name: '2号船台大件总组主基站', type: '定位基站', status: 'online' },
        { id: 'BULK-ALM-01', name: '船台大件吊装防碰报警器', type: '声光报警器', status: 'online' }
      ],
      todayViolations: 2
    },
    {
      id: 'FENCE-BULK-02',
      name: '双层底压载舱密闭作业区',
      code: 'EF-BULK-002',
      scopeType: 'project',
      projectId: 'PRJ-2026-BULK04',
      projectName: '8.2万吨 卡姆萨尔型散货船',
      dangerLevel: 'medium',
      points: '65.5,34.5 77.5,34.5 76.5,47.5 64.5,47.5',
      strokeColor: '#10b981',
      fillColor: 'rgba(16, 185, 129, 0.24)',
      labelX: 71,
      labelY: 41,
      statusBadge: {
        x: 71,
        y: 26,
        title: '双层底焊缝探伤',
        subText: 'X射线探伤中',
        statusColor: '#00e676'
      },
      details: {
        areaType: '散货船狭小双层底压载水舱作业区',
        securityLevel: '一级受限空间管控',
        allowedRoles: '探伤员、合拢焊工、安全员',
        maxCapacity: 18,
        currentOccupancy: 7
      },
      devices: [
        { id: 'BULK-GAS-01', name: '双层底压载舱气体检测仪', type: '气体检测仪', status: 'online' },
        { id: 'BULK-BS-W01', name: '1#大舱舷梯口作业面基站', type: '定位基站', status: 'online' }
      ],
      todayViolations: 0
    }
  ],
  'PRJ-2026-PCTC05': [
    {
      id: 'FENCE-PCTC-01',
      name: '艉部滚装跳板液压测试警戒区',
      code: 'EF-PCTC-001',
      scopeType: 'project',
      projectId: 'PRJ-2026-PCTC05',
      projectName: '17.5万吨 PCTC双燃料汽车运输船',
      dangerLevel: 'high',
      points: '33.5,35 52.5,35 54.5,49 31.5,49',
      strokeColor: '#f59e0b',
      fillColor: 'rgba(245, 158, 11, 0.25)',
      labelX: 43,
      labelY: 42,
      statusBadge: {
        x: 43,
        y: 26,
        title: '跳板收放测试',
        subText: '液压 21MPa 正常',
        statusColor: '#00e676'
      },
      details: {
        areaType: '汽车运输船艉部重型滚装跳板调试区',
        securityLevel: '一级机械联动防碾压/防坠警戒',
        allowedRoles: '滚装调试工、液压钳工、安全员',
        maxCapacity: 25,
        currentOccupancy: 10
      },
      devices: [
        { id: 'PCTC-ALM-01', name: '液压坡道声光警报器', type: '声光报警器', status: 'online' },
        { id: 'PCTC-BS-W01', name: '滚装跳板作业面基站', type: '定位基站', status: 'online' }
      ],
      todayViolations: 1
    }
  ],
  'PRJ-2026-WIND06': [
    {
      id: 'FENCE-WIND-01',
      name: '自升桩腿50m高空合拢警戒区',
      code: 'EF-WIND-001',
      scopeType: 'project',
      projectId: 'PRJ-2026-WIND06',
      projectName: '1500吨 自升式海上风电安装船',
      dangerLevel: 'high',
      points: '29,29.5 46.5,29.5 48,44.5 28,44.5',
      strokeColor: '#a855f7',
      fillColor: 'rgba(168, 85, 247, 0.26)',
      labelX: 38,
      labelY: 37,
      statusBadge: {
        x: 38,
        y: 22,
        title: '3#桩腿高空搭设',
        subText: '双钩绳索安全率 100%',
        statusColor: '#00e676'
      },
      details: {
        areaType: '自升式风电安装船高空桁架桩腿合拢区',
        securityLevel: '特级高空防坠落管制区',
        allowedRoles: '高空合拢焊工、重型起重指挥、安全监督',
        maxCapacity: 20,
        currentOccupancy: 8
      },
      devices: [
        { id: 'WIND-ALM-01', name: '1200T绕桩吊防碰报警器', type: '声光报警器', status: 'online' },
        { id: 'WIND-BS-W01', name: '桩腿高空作业面基站', type: '定位基站', status: 'online' }
      ],
      todayViolations: 2
    }
  ]
};

// 厂区全景图空间人员定位点位 (对应绿色圆形小人徽标，支持同一工位重叠人员独立列表)
export interface YardWorkerPoint {
  id: string;
  name: string;
  role: string;
  area: string;
  top: string;
  left: string;
  status: '在岗' | '告警' | '离线';
  avatarBg?: string;
  personId?: string; // 关联 mockPersonnel EMP-xxx
  worldPos3d?: [number, number, number];
}

export const YARD_SPATIAL_WORKERS: YardWorkerPoint[] = [
  // 1. 码头与船台作业区 (1#、2#、3#、4#、6#码头与西北龙门吊)
  { id: 'W-01', name: '李强', role: '起重指挥', area: '西北龙门吊舾装区', top: '19%', left: '12.5%', status: '在岗', avatarBg: 'bg-emerald-500', personId: 'EMP-003', worldPos3d: [-52, 1.0, -32] },
  { id: 'W-02', name: '王伟', role: '龙门吊司机', area: '西北龙门吊舾装区', top: '16.5%', left: '23%', status: '在岗', avatarBg: 'bg-blue-600', personId: 'EMP-001', worldPos3d: [-32, 1.0, -40] },
  { id: 'W-05', name: '孙敏', role: '探伤工程师', area: '西北龙门吊舾装区', top: '30.5%', left: '23%', status: '在岗', avatarBg: 'bg-teal-600', personId: 'EMP-002', worldPos3d: [-22, 1.0, -24] },
  { id: 'W-17', name: '林涛', role: 'PCTC舾装员', area: '2号码头泊位', top: '20%', left: '10%', status: '在岗', avatarBg: 'bg-amber-600', personId: 'EMP-005', worldPos3d: [-78, 5.2, -66] },
  { id: 'W-12', name: '钱亮', role: '舾装管系工', area: '3号码头集装箱泊位', top: '27%', left: '72%', status: '在岗', avatarBg: 'bg-cyan-500', personId: 'EMP-005', worldPos3d: [12, 5.2, -66] },
  { id: 'W-13', name: '徐峰', role: '电气调试工', area: '3号码头集装箱泊位', top: '38%', left: '75%', status: '在岗', avatarBg: 'bg-blue-600', personId: 'EMP-005', worldPos3d: [24, 5.2, -66] },
  { id: 'W-14', name: '马涛', role: '船检工程师', area: '3号码头泊位', top: '45%', left: '79%', status: '在岗', avatarBg: 'bg-indigo-500', personId: 'EMP-002', worldPos3d: [-4, 2.0, -62] },
  { id: 'W-18', name: '许磊', role: '桩腿调试工程师', area: '4号浮动码头风电船', top: '14%', left: '66%', status: '在岗', avatarBg: 'bg-purple-600', personId: 'EMP-002', worldPos3d: [48, 5.4, -88] },
  { id: 'W-19', name: '宋杰', role: '密闭涂装检验员', area: '6号临水总装船台', top: '26%', left: '58%', status: '在岗', avatarBg: 'bg-orange-500', personId: 'EMP-004', worldPos3d: [49, 4.8, -32] },
  { id: 'W-15', name: '杨光', role: '船台装配工', area: '1号干船坞LNG船', top: '12%', left: '8%', status: '在岗', avatarBg: 'bg-emerald-500', personId: 'EMP-006', worldPos3d: [84, 4.8, -22] },
  { id: 'W-16', name: '方舟', role: '结构焊工', area: '1号干船坞LNG船', top: '22%', left: '16%', status: '在岗', avatarBg: 'bg-orange-600', personId: 'EMP-001', worldPos3d: [92, 4.8, -8] },

  // 2. 西侧户外分段建造区 & 涂装车间 & 西南中心仓库
  { id: 'W-20', name: '陈勇', role: '分段装焊组长', area: '户外分段建造区', top: '44%', left: '9%', status: '在岗', avatarBg: 'bg-emerald-600', personId: 'EMP-001', worldPos3d: [-122, 1.2, 4] },
  { id: 'W-21', name: '郭亮', role: '球鼻艏装配工', area: '户外分段建造区', top: '52%', left: '7%', status: '在岗', avatarBg: 'bg-rose-600', personId: 'EMP-006', worldPos3d: [-146, 1.2, 22] },
  { id: 'W-32', name: '唐伟', role: '上建舾装技工', area: '户外分段建造区', top: '60%', left: '10%', status: '在岗', avatarBg: 'bg-sky-600', personId: 'EMP-005', worldPos3d: [-124, 1.2, 44] },
  { id: 'W-22', name: '何超', role: '特种涂装技师', area: '涂装与特种车间', top: '28%', left: '14%', status: '在岗', avatarBg: 'bg-cyan-600', personId: 'EMP-004', worldPos3d: [-80, 1.2, -23] },
  { id: 'W-24', name: '高强', role: '仓储调度员', area: '船用材料中心仓库', top: '76%', left: '11%', status: '在岗', avatarBg: 'bg-amber-600', personId: 'EMP-003', worldPos3d: [-116, 1.2, 82] },

  // 3. 中区车间、分段通道与预处理区 (保留聚合点位 + 各车间补齐)
  { id: 'W-04A', name: '赵六', role: '装配钳工', area: '中区分段大组通道', top: '38.5%', left: '31%', status: '在岗', avatarBg: 'bg-amber-500', personId: 'EMP-006', worldPos3d: [-48, 1.0, 16] },
  { id: 'W-04B', name: '刘洋', role: '电焊工', area: '中区分段大组通道', top: '38.5%', left: '31%', status: '在岗', avatarBg: 'bg-indigo-600', personId: 'EMP-001', worldPos3d: [-48, 1.0, 16] },
  { id: 'W-04C', name: '王鹏', role: '起重辅助工', area: '中区分段大组通道', top: '38.5%', left: '31%', status: '在岗', avatarBg: 'bg-teal-600', personId: 'EMP-003', worldPos3d: [-48, 1.0, 16] },
  { id: 'W-07A', name: '周志强', role: '行车吊运工', area: '中区预处理胎架区', top: '58%', left: '38%', status: '在岗', avatarBg: 'bg-purple-600', personId: 'EMP-003', worldPos3d: [-64, 1.0, 42] },
  { id: 'W-07B', name: '郑浩', role: '钢板质检员', area: '中区预处理胎架区', top: '58%', left: '38%', status: '在岗', avatarBg: 'bg-sky-600', personId: 'EMP-002', worldPos3d: [-64, 1.0, 42] },
  { id: 'W-06', name: '陈建国', role: '数控切割工', area: '制造部内场车间', top: '58%', left: '22%', status: '在岗', avatarBg: 'bg-blue-500', personId: 'EMP-006', worldPos3d: [-58, 1.2, 60] },
  { id: 'W-08', name: '吴凯', role: '流水线操作工', area: '数控切割预处理车间', top: '63%', left: '48%', status: '在岗', avatarBg: 'bg-emerald-600', personId: 'EMP-006', worldPos3d: [-2, 1.2, 26] },
  { id: 'W-03', name: '张三', role: '合拢焊工', area: '总组装焊车间', top: '48%', left: '56%', status: '在岗', avatarBg: 'bg-cyan-600', personId: 'EMP-001', worldPos3d: [34, 1.2, 26] },
  { id: 'W-25', name: '韩博', role: '激光拼焊技师', area: '激光拼焊制造车间', top: '80%', left: '34%', status: '在岗', avatarBg: 'bg-blue-600', personId: 'EMP-001', worldPos3d: [-44, 1.2, 78] },

  // 4. 东侧车间仓库与办公保障/门岗区域
  { id: 'W-11', name: '周华', role: '物料转运工', area: '机电与舾装仓库', top: '74%', left: '60%', status: '在岗', avatarBg: 'bg-slate-600', personId: 'EMP-003', worldPos3d: [72, 1.2, 50] },
  { id: 'W-27', name: '范明', role: '管系预制技师', area: '舾装管系加工车间', top: '46%', left: '84%', status: '在岗', avatarBg: 'bg-teal-600', personId: 'EMP-005', worldPos3d: [118, 1.2, 16] },
  { id: 'W-28', name: '曹阳', role: '备件库管员', area: '钢材备件综合仓库', top: '68%', left: '84%', status: '在岗', avatarBg: 'bg-amber-600', personId: 'EMP-003', worldPos3d: [118, 1.2, 54] },
  { id: 'W-10', name: '黄海', role: '安全巡检专员', area: '综合办公大楼', top: '82%', left: '45%', status: '在岗', avatarBg: 'bg-amber-600', personId: 'EMP-002', worldPos3d: [-10, 1.2, 76] },
  { id: 'W-29', name: '罗军', role: '后勤保障安全员', area: '职工食堂与保障区', top: '81%', left: '62%', status: '在岗', avatarBg: 'bg-emerald-600', personId: 'EMP-004', worldPos3d: [40, 1.2, 79] },
  { id: 'W-30', name: '谢宇', role: '大门安保值班员', area: '船厂主大门', top: '92%', left: '56%', status: '在岗', avatarBg: 'bg-blue-700', personId: 'EMP-002', worldPos3d: [22, 1.2, 104] },
  { id: 'W-31', name: '邓刚', role: '物流门岗查验员', area: '重件物流西门', top: '92%', left: '26%', status: '在岗', avatarBg: 'bg-indigo-600', personId: 'EMP-003', worldPos3d: [-74, 1.2, 104] },
];

// 厂区全景图空间设备标定数据 (均衡覆盖各码头、船台、户外分段区、车间仓库与大门)
export const YARD_SPATIAL_DEVICES: SpatialDevice[] = [
  // 1. 主基站 (广域高功率骨干节点，均衡覆盖全厂区东中西与码头)
  {
    id: 'DEV-BS-MAIN-01',
    name: '西北龙门吊中枢主基站',
    category: 'main_station',
    categoryLabel: '主基站',
    code: 'BS-M-01',
    location: '西北龙门吊立柱与轨道中枢',
    top: '22%',
    left: '34%',
    status: 'online',
    coverageRadius: 100,
    coverageColor: '#00d2ff',
    battery: '外接供电 100%',
    frequency: '无线信道 CH2 (高精频段)',
    power: '28dBm (覆盖 R:150m)',
    valueText: '骨干同步中 · 信号优秀',
    worldPos3d: [-36, 1.0, -34],
  },
  {
    id: 'DEV-BS-MAIN-02',
    name: '3号码头枢纽主基站',
    category: 'main_station',
    categoryLabel: '主基站',
    code: 'BS-M-02',
    location: '3号码头舾装栈桥中枢',
    top: '38%',
    left: '70%',
    status: 'online',
    coverageRadius: 110,
    coverageColor: '#00d2ff',
    battery: '外接供电 100%',
    frequency: '无线信道 CH5 (高精频段)',
    power: '30dBm (覆盖 R:160m)',
    valueText: '骨干同步中 · 信号优秀',
    worldPos3d: [-4, 1.5, -72],
  },
  {
    id: 'DEV-BS-MAIN-03',
    name: '中区分段大组主基站',
    category: 'main_station',
    categoryLabel: '主基站',
    code: 'BS-M-03',
    location: '中区胎架通道中央立杆',
    top: '64%',
    left: '36%',
    status: 'online',
    coverageRadius: 105,
    coverageColor: '#00d2ff',
    battery: '外接供电 100%',
    frequency: '无线信道 CH2 (高精频段)',
    power: '28dBm (覆盖 R:140m)',
    valueText: '骨干同步中 · 信号优秀',
    worldPos3d: [-56, 1.0, 28],
  },
  {
    id: 'DEV-BS-WORK-01',
    name: '数控切割预处理车间主基站',
    category: 'main_station',
    categoryLabel: '主基站',
    code: 'BS-W-01',
    location: '数控切割预处理车间屋脊',
    top: '62%',
    left: '44%',
    status: 'online',
    coverageRadius: 75,
    coverageColor: '#00d2ff',
    battery: '市电+UPS 100%',
    frequency: '无线信道 CH5 (高精频段)',
    power: '24dBm (覆盖 R:110m)',
    valueText: '挂载终端: 18台 · 测距精度 ±10cm',
    worldPos3d: [-2, 9.2, 14],
  },
  {
    id: 'DEV-BS-WORK-02',
    name: '1#干船坞合拢作业主基站',
    category: 'main_station',
    categoryLabel: '主基站',
    code: 'BS-W-02',
    location: '1号船台西侧坞墙支架',
    top: '16%',
    left: '18%',
    status: 'online',
    coverageRadius: 75,
    coverageColor: '#00d2ff',
    battery: '94% (锂电备电)',
    frequency: '无线信道 CH2 (高精频段)',
    power: '22dBm (覆盖 R:95m)',
    valueText: '挂载终端: 22台 · 测距精度 ±10cm',
    worldPos3d: [70, 2.2, -26],
  },
  {
    id: 'DEV-BS-WORK-03',
    name: '西侧户外分段建造区主基站',
    category: 'main_station',
    categoryLabel: '主基站',
    code: 'BS-W-03',
    location: '户外分段建造区中央基站塔',
    top: '48%',
    left: '10%',
    status: 'online',
    coverageRadius: 90,
    coverageColor: '#00d2ff',
    battery: '外接供电 100%',
    frequency: '无线信道 CH3 (高精频段)',
    power: '26dBm (覆盖 R:120m)',
    valueText: '挂载终端: 15台 · 测距精度 ±10cm',
    worldPos3d: [-134, 1.0, 18],
  },
  {
    id: 'DEV-BS-EAST-01',
    name: '东区机电舾装仓库主基站',
    category: 'main_station',
    categoryLabel: '主基站',
    code: 'BS-E-01',
    location: '机电与舾装仓库屋脊天线塔',
    top: '68%',
    left: '74%',
    status: 'online',
    coverageRadius: 95,
    coverageColor: '#00d2ff',
    battery: '外接供电 100%',
    frequency: '无线信道 CH6 (高精频段)',
    power: '26dBm (覆盖 R:125m)',
    valueText: '骨干同步中 · 信号优秀',
    worldPos3d: [86, 9.0, 50],
  },

  // 2. 气体检测仪 (码头船舱、涂装车间、激光拼焊与东区加工车间全覆盖)
  {
    id: 'DEV-GAS-01',
    name: '钢材切割车间防爆气体探测器',
    category: 'gas_detector',
    categoryLabel: '气体探测器',
    code: 'GAS-01',
    location: '预处理胎架西侧下风口',
    top: '72%',
    left: '30%',
    status: 'online',
    coverageRadius: 55,
    coverageColor: '#00e676',
    battery: '98%',
    frequency: 'LoraWAN 470MHz',
    power: '检测半径 45m',
    valueText: '可燃气: 0%LEL | VOC: 正常 | 达标',
    worldPos3d: [-74, 1.0, 28],
  },
  {
    id: 'DEV-GAS-02',
    name: '2号码头散货船舱气体探测器',
    category: 'gas_detector',
    categoryLabel: '气体探测器',
    code: 'GAS-02',
    location: '2号码头东侧泊位舷梯口',
    top: '20%',
    left: '20%',
    status: 'online',
    coverageRadius: 55,
    coverageColor: '#00e676',
    battery: '91%',
    frequency: 'LoraWAN 470MHz',
    power: '检测半径 45m',
    valueText: 'O₂: 20.9% | CO: 0ppm | 达标',
    worldPos3d: [-40, 4.6, -66],
  },
  {
    id: 'DEV-GAS-03',
    name: '6号船台涂装气体探测器',
    category: 'gas_detector',
    categoryLabel: '气体探测器',
    code: 'GAS-03',
    location: '6号平船台VLCC左舷护壁',
    top: '30%',
    left: '58%',
    status: 'online',
    coverageRadius: 55,
    coverageColor: '#00e676',
    battery: '95%',
    frequency: 'LoraWAN 470MHz',
    power: '检测半径 45m',
    valueText: 'VOC: 2.1ppm | O₂: 20.8% | 达标',
    worldPos3d: [32, 2.2, -36],
  },
  {
    id: 'DEV-GAS-04',
    name: '涂装与特种车间VOC气体探测器',
    category: 'gas_detector',
    categoryLabel: '气体探测器',
    code: 'GAS-04',
    location: '涂装与特种车间排风口',
    top: '32%',
    left: '14%',
    status: 'online',
    coverageRadius: 55,
    coverageColor: '#00e676',
    battery: '96%',
    frequency: 'LoraWAN 470MHz',
    power: '检测半径 40m',
    valueText: '苯系物/VOC 0.8mg/m³ | 达标',
    worldPos3d: [-80, 9.0, -36],
  },
  {
    id: 'DEV-GAS-05',
    name: '激光拼焊车间保护气监测仪',
    category: 'gas_detector',
    categoryLabel: '气体探测器',
    code: 'GAS-05',
    location: '激光拼焊制造车间北门柱',
    top: '82%',
    left: '34%',
    status: 'online',
    coverageRadius: 50,
    coverageColor: '#00e676',
    battery: '100%',
    frequency: 'LoraWAN 470MHz',
    power: '检测半径 40m',
    valueText: '氩气/CO₂浓度正常 | 烟尘达标',
    worldPos3d: [-44, 8.8, 88],
  },
  {
    id: 'DEV-GAS-06',
    name: '舾装管系车间焊接气体探测器',
    category: 'gas_detector',
    categoryLabel: '气体探测器',
    code: 'GAS-06',
    location: '东侧舾装管系加工车间屋顶',
    top: '48%',
    left: '86%',
    status: 'online',
    coverageRadius: 55,
    coverageColor: '#00e676',
    battery: '97%',
    frequency: 'LoraWAN 470MHz',
    power: '检测半径 45m',
    valueText: '可燃气 0%LEL | 通风状态正常',
    worldPos3d: [134, 9.8, 16],
  },

  // 3. 声光报警器 (吊装、浮动码头、仓库与西大门防撞警示)
  {
    id: 'DEV-ALM-01',
    name: '龙门吊吊运防碰声光报警器',
    category: 'alarm',
    categoryLabel: '声光报警器',
    code: 'ALM-01',
    location: '西北龙门吊轨行区东侧',
    top: '17%',
    left: '46%',
    status: 'online',
    coverageRadius: 65,
    coverageColor: '#ff9800',
    battery: '100%',
    frequency: 'Zigbee 2.4GHz',
    power: '声光覆盖 80m',
    valueText: '吊装警戒中 · 状态正常',
    worldPos3d: [-20, 1.0, -42],
  },
  {
    id: 'DEV-ALM-02',
    name: '中区物流交叉口防撞报警器',
    category: 'alarm',
    categoryLabel: '声光报警器',
    code: 'ALM-02',
    location: '中区胎架与干道交叉口',
    top: '52%',
    left: '52%',
    status: 'online',
    coverageRadius: 60,
    coverageColor: '#ff9800',
    battery: '100%',
    frequency: 'Zigbee 2.4GHz',
    power: '声光覆盖 70m',
    valueText: 'SPMT平板车通行声光联动正常',
    worldPos3d: [-26, 1.0, 44],
  },
  {
    id: 'DEV-ALM-03',
    name: '4号浮动码头防风声光报警器',
    category: 'alarm',
    categoryLabel: '声光报警器',
    code: 'ALM-03',
    location: '4号浮动码头登船引桥端头',
    top: '14%',
    left: '64%',
    status: 'online',
    coverageRadius: 65,
    coverageColor: '#ff9800',
    battery: '100%',
    frequency: 'Zigbee 2.4GHz',
    power: '声光覆盖 85m',
    valueText: '水上桩腿吊装联锁正常',
    worldPos3d: [48, 1.5, -78],
  },
  {
    id: 'DEV-ALM-04',
    name: '船用材料中心仓库消防报警器',
    category: 'alarm',
    categoryLabel: '声光报警器',
    code: 'ALM-04',
    location: '西南材料中心仓库装卸顶棚',
    top: '76%',
    left: '14%',
    status: 'online',
    coverageRadius: 60,
    coverageColor: '#ff9800',
    battery: '100%',
    frequency: 'Zigbee 2.4GHz',
    power: '声光覆盖 75m',
    valueText: '仓库消防与叉车预警正常',
    worldPos3d: [-134, 8.8, 82],
  },
  {
    id: 'DEV-ALM-05',
    name: '重件物流西门道闸声光报警器',
    category: 'alarm',
    categoryLabel: '声光报警器',
    code: 'ALM-05',
    location: '西侧货运大门门框立柱',
    top: '90%',
    left: '26%',
    status: 'online',
    coverageRadius: 60,
    coverageColor: '#ff9800',
    battery: '100%',
    frequency: 'Zigbee 2.4GHz',
    power: '声光覆盖 70m',
    valueText: '重件出入限高声光警报正常',
    worldPos3d: [-74, 7.6, 109],
  },

  // 4. 摄像头 (AI智慧安防，覆盖码头、船坞、车间、户外分段区、仓库与南大门)
  {
    id: 'DEV-CAM-01',
    name: '3号码头登船天梯识别摄像头',
    category: 'camera',
    categoryLabel: '摄像头',
    code: 'CAM-01',
    location: '3号码头舾装泊位入口',
    top: '28%',
    left: '42%',
    status: 'online',
    coverageRadius: 55,
    coverageColor: '#a855f7',
    battery: '市电 100%',
    frequency: 'RTSP 4K/30fps',
    power: '视场角 110°',
    valueText: 'AI安全帽/救生衣识别使能 · 正常',
    worldPos3d: [2, 1.4, -56],
  },
  {
    id: 'DEV-CAM-02',
    name: '1#干船坞合拢安全AI摄像头',
    category: 'camera',
    categoryLabel: '摄像头',
    code: 'CAM-02',
    location: '1号干船坞东侧坞壁高杆',
    top: '15%',
    left: '24%',
    status: 'online',
    coverageRadius: 55,
    coverageColor: '#a855f7',
    battery: '市电 100%',
    frequency: 'RTSP 1080P',
    power: '视场角 90°',
    valueText: '坞内高空防坠与烟火AI监测正常',
    worldPos3d: [106, 2.2, -14],
  },
  {
    id: 'DEV-CAM-03',
    name: '户外分段建造区全景摄像头',
    category: 'camera',
    categoryLabel: '摄像头',
    code: 'CAM-03',
    location: '户外分段建造区东沿通道',
    top: '54%',
    left: '14%',
    status: 'online',
    coverageRadius: 60,
    coverageColor: '#a855f7',
    battery: '市电 100%',
    frequency: 'RTSP 4K/30fps',
    power: '视场角 120°',
    valueText: '分段吊装与人员边界入侵监测正常',
    worldPos3d: [-112, 1.0, 34],
  },
  {
    id: 'DEV-CAM-04',
    name: '制造部内场车间AI监控摄像头',
    category: 'camera',
    categoryLabel: '摄像头',
    code: 'CAM-04',
    location: '制造部内场车间东侧檐口',
    top: '62%',
    left: '22%',
    status: 'online',
    coverageRadius: 55,
    coverageColor: '#a855f7',
    battery: '市电 100%',
    frequency: 'RTSP 4K/30fps',
    power: '视场角 110°',
    valueText: '内场天车与烟火AI识别运行正常',
    worldPos3d: [-74, 10.0, 62],
  },
  {
    id: 'DEV-CAM-05',
    name: '总组装焊车间全景摄像头',
    category: 'camera',
    categoryLabel: '摄像头',
    code: 'CAM-05',
    location: '总组装焊车间天窗脊顶',
    top: '46%',
    left: '58%',
    status: 'online',
    coverageRadius: 60,
    coverageColor: '#a855f7',
    battery: '市电 100%',
    frequency: 'RTSP 4K/30fps',
    power: '视场角 120°',
    valueText: '总组焊接作业秩序监测正常',
    worldPos3d: [34, 10.6, 14],
  },
  {
    id: 'DEV-CAM-06',
    name: '东区钢材备件仓库监控摄像头',
    category: 'camera',
    categoryLabel: '摄像头',
    code: 'CAM-06',
    location: '钢材备件综合仓库西侧檐口',
    top: '66%',
    left: '86%',
    status: 'online',
    coverageRadius: 55,
    coverageColor: '#a855f7',
    battery: '市电 100%',
    frequency: 'RTSP 1080P',
    power: '视场角 105°',
    valueText: '物资进出与堆场AI巡检正常',
    worldPos3d: [134, 9.0, 54],
  },
  {
    id: 'DEV-CAM-07',
    name: '船厂主大门人车卡口摄像头',
    category: 'camera',
    categoryLabel: '摄像头',
    code: 'CAM-07',
    location: '船厂南主大门门楼LED横梁',
    top: '92%',
    left: '56%',
    status: 'online',
    coverageRadius: 60,
    coverageColor: '#a855f7',
    battery: '市电 100%',
    frequency: 'RTSP 4K/30fps',
    power: '视场角 120°',
    valueText: '车牌/安全帽入厂核验正常',
    worldPos3d: [22, 10.2, 109],
  },
];

// 造船项目船模内部空间定位设备标定数据 (各造船项目具备差异化的设备数量、安装物理点位及监测参数)
export const PROJECT_SPATIAL_DEVICES: Record<string, SpatialDevice[]> = {
  'PRJ-2026-LNG01': [
    {
      id: 'LNG-BS-M01',
      name: 'LNG船主甲板网关主基站',
      category: 'main_station',
      categoryLabel: '主基站',
      code: 'LNG-M01',
      location: 'LNG主甲板中央控制室顶',
      top: '24%',
      left: '48%',
      status: 'online',
      coverageRadius: 130,
      coverageColor: '#00d2ff',
      battery: '100%',
      frequency: '无线信道 CH2 (高精频段)',
      power: '覆盖全船中段',
      valueText: '船载主网关 · 信号强'
    },
    {
      id: 'LNG-BS-W01',
      name: '1#液货舱合拢主基站',
      category: 'main_station',
      categoryLabel: '主基站',
      code: 'LNG-W01',
      location: '1#绝热箱合拢施工位',
      top: '32%',
      left: '32%',
      status: 'online',
      coverageRadius: 85,
      coverageColor: '#00d2ff',
      battery: '92%',
      frequency: '无线信道 CH5',
      power: '覆盖 1#货舱全段',
      valueText: '人员精确定位中 ±10cm'
    },
    {
      id: 'LNG-BS-W02',
      name: '机舱管路主基站',
      category: 'main_station',
      categoryLabel: '主基站',
      code: 'LNG-W02',
      location: '艉部主推进机舱',
      top: '38%',
      left: '68%',
      status: 'online',
      coverageRadius: 80,
      coverageColor: '#00d2ff',
      battery: '90%',
      frequency: '无线信道 CH5',
      power: '覆盖机舱及泵舱',
      valueText: '人员精确定位中'
    },
    {
      id: 'LNG-GAS-01',
      name: '2#液货舱受限空间气体探测器',
      category: 'gas_detector',
      categoryLabel: '气体探测器',
      code: 'LNG-G01',
      location: '2#密闭货舱底部通道',
      top: '46%',
      left: '36%',
      status: 'online',
      coverageRadius: 65,
      coverageColor: '#10b981',
      battery: '88%',
      frequency: 'LoraWAN 470MHz',
      power: '监测半径 50m',
      valueText: 'O₂: 20.9% | CO: 0ppm | 达标'
    },
    {
      id: 'LNG-ALM-01',
      name: '甲板吊装防碰声光报警器',
      category: 'alarm',
      categoryLabel: '声光报警器',
      code: 'LNG-A01',
      location: '主甲板吊运口',
      top: '22%',
      left: '35%',
      status: 'online',
      coverageRadius: 75,
      coverageColor: '#f59e0b',
      battery: '100%',
      frequency: 'Zigbee',
      power: '声光覆盖 80m',
      valueText: '龙门吊防碰预警中'
    },
    {
      id: 'LNG-BS-W03',
      name: '艏楼压载舱主基站',
      category: 'main_station',
      categoryLabel: '主基站',
      code: 'LNG-W03',
      location: '艏楼压载水舱入孔',
      top: '30%',
      left: '20%',
      status: 'online',
      coverageRadius: 70,
      coverageColor: '#00d2ff',
      battery: '95%',
      frequency: '无线信道 CH3',
      power: '覆盖 艏楼隔离段',
      valueText: '通道人员出入计数'
    }
  ],
  'PRJ-2026-CTN02': [
    {
      id: 'CTN-BS-M01',
      name: '驾驶室顶甲板主基站',
      category: 'main_station',
      categoryLabel: '主基站',
      code: 'CTN-M01',
      location: '集装箱船驾驶甲板上层',
      top: '25%',
      left: '72%',
      status: 'online',
      coverageRadius: 135,
      coverageColor: '#00d2ff',
      battery: '100%',
      frequency: '无线信道 CH1 (骨干网)',
      power: '覆盖生活楼及艉甲板',
      valueText: '主干网络正常 · 信号满格'
    },
    {
      id: 'CTN-BS-W01',
      name: '10#箱位导轨主基站',
      category: 'main_station',
      categoryLabel: '主基站',
      code: 'CTN-W01',
      location: '10#贝位导轨架垂直面',
      top: '36%',
      left: '36%',
      status: 'online',
      coverageRadius: 85,
      coverageColor: '#00d2ff',
      battery: '94%',
      frequency: '无线信道 CH4',
      power: '覆盖 8#-12#箱位货舱',
      valueText: '导轨装配钳工高精度定位'
    },
    {
      id: 'CTN-BS-W02',
      name: '电气中控室主基站',
      category: 'main_station',
      categoryLabel: '主基站',
      code: 'CTN-W02',
      location: '主配电板与电气集控室',
      top: '32%',
      left: '54%',
      status: 'online',
      coverageRadius: 75,
      coverageColor: '#00d2ff',
      battery: '96%',
      frequency: '无线信道 CH4',
      power: '覆盖 配电控制室',
      valueText: '带电调试受控监管'
    },
    {
      id: 'CTN-ALM-01',
      name: '艏艉系泊舷梯落水报警器',
      category: 'alarm',
      categoryLabel: '声光报警器',
      code: 'CTN-A01',
      location: '右舷系泊甲板临水通道',
      top: '48%',
      left: '19%',
      status: 'online',
      coverageRadius: 70,
      coverageColor: '#00e5ff',
      battery: '100%',
      frequency: 'Zigbee 2.4G',
      power: '临水光栅警戒 35m',
      valueText: '临水防坠落监测中'
    },
    {
      id: 'CTN-GAS-01',
      name: '主机舱通风气体探测器',
      category: 'gas_detector',
      categoryLabel: '气体探测器',
      code: 'CTN-G01',
      location: '主推进主机舱底排风道',
      top: '42%',
      left: '46%',
      status: 'online',
      coverageRadius: 60,
      coverageColor: '#10b981',
      battery: '90%',
      frequency: 'LoraWAN 470MHz',
      power: '监测半径 40m',
      valueText: '可燃气 0% | 氧气 21.0%'
    }
  ],
  'PRJ-2026-VLCC03': [
    {
      id: 'VLCC-BS-M01',
      name: '货油控制中心主基站',
      category: 'main_station',
      categoryLabel: '主基站',
      code: 'VLCC-M01',
      location: '主甲板货油中控室',
      top: '28%',
      left: '62%',
      status: 'online',
      coverageRadius: 140,
      coverageColor: '#00d2ff',
      battery: '100%',
      frequency: '防爆本安信道 CH6',
      power: '覆盖中艉货油主甲板',
      valueText: '本安防爆主网关'
    },
    {
      id: 'VLCC-GAS-01',
      name: '货油泵舱防爆气体探测器',
      category: 'gas_detector',
      categoryLabel: '气体探测器',
      code: 'VLCC-G01',
      location: '货油泵舱封闭底层',
      top: '42%',
      left: '45%',
      status: 'online',
      coverageRadius: 70,
      coverageColor: '#10b981',
      battery: '85%',
      frequency: 'Lora 470MHz 防爆',
      power: '连续气体巡测 50m',
      valueText: 'VOC: 0.2ppm | 易燃气: 0%'
    },
    {
      id: 'VLCC-BS-W01',
      name: '1号隔舱防爆主基站',
      category: 'main_station',
      categoryLabel: '主基站',
      code: 'VLCC-W01',
      location: '1号隔离空舱顶板',
      top: '34%',
      left: '32%',
      status: 'online',
      coverageRadius: 80,
      coverageColor: '#00d2ff',
      battery: '91%',
      frequency: '无线信道 CH6',
      power: '覆盖 1#-2#隔舱',
      valueText: '密闭隔舱人员在岗'
    },
    {
      id: 'VLCC-ALM-01',
      name: '货油管汇试压声光报警器',
      category: 'alarm',
      categoryLabel: '声光报警器',
      code: 'VLCC-A01',
      location: '甲板货油高压管汇端部',
      top: '25%',
      left: '76%',
      status: 'online',
      coverageRadius: 65,
      coverageColor: '#f59e0b',
      battery: '100%',
      frequency: 'Zigbee 本安',
      power: '高压试压警戒 50m',
      valueText: '试压保压警戒状态'
    },
    {
      id: 'VLCC-BS-W02',
      name: '艉部双层底主基站',
      category: 'main_station',
      categoryLabel: '主基站',
      code: 'VLCC-W02',
      location: '艉部双层底压载通道',
      top: '48%',
      left: '26%',
      status: 'online',
      coverageRadius: 75,
      coverageColor: '#00d2ff',
      battery: '89%',
      frequency: '无线信道 CH6',
      power: '覆盖 双层底涂装区',
      valueText: '涂装施工人员核准中'
    }
  ],
  'PRJ-2026-BULK04': [
    {
      id: 'BULK-BS-M01',
      name: '2号船台大件总组主基站',
      category: 'main_station',
      categoryLabel: '主基站',
      code: 'BULK-M01',
      location: '2号船台搭载总控支架',
      top: '22%',
      left: '42%',
      status: 'online',
      coverageRadius: 125,
      coverageColor: '#00d2ff',
      battery: '100%',
      frequency: '无线信道 CH3',
      power: '覆盖 散货船搭载滑道',
      valueText: '总搭载骨干网'
    },
    {
      id: 'BULK-BS-W01',
      name: '1#大舱舷梯口主基站',
      category: 'main_station',
      categoryLabel: '主基站',
      code: 'BULK-W01',
      location: '1#大货舱舷梯口通道',
      top: '35%',
      left: '28%',
      status: 'online',
      coverageRadius: 80,
      coverageColor: '#00d2ff',
      battery: '93%',
      frequency: '无线信道 CH3',
      power: '覆盖 1#货舱内壁',
      valueText: '大舱结构焊接定位'
    },
    {
      id: 'BULK-GAS-01',
      name: '双层底压载舱气体探测器',
      category: 'gas_detector',
      categoryLabel: '气体探测器',
      code: 'BULK-G01',
      location: '散货船双层底压载舱',
      top: '46%',
      left: '64%',
      status: 'online',
      coverageRadius: 65,
      coverageColor: '#10b981',
      battery: '92%',
      frequency: 'LoraWAN 470MHz',
      power: '监测半径 45m',
      valueText: '含氧量 20.9% | 无有害气体'
    },
    {
      id: 'BULK-ALM-01',
      name: '船台大件吊装防碰报警器',
      category: 'alarm',
      categoryLabel: '声光报警器',
      code: 'BULK-A01',
      location: '总组吊装龙门吊主横梁',
      top: '20%',
      left: '52%',
      status: 'online',
      coverageRadius: 75,
      coverageColor: '#f59e0b',
      battery: '100%',
      frequency: 'Zigbee 2.4G',
      power: '吊运警戒 70m',
      valueText: '分段吊运对位预警'
    },
    {
      id: 'BULK-BS-W02',
      name: '艉部分段搭载主基站',
      category: 'main_station',
      categoryLabel: '主基站',
      code: 'BULK-W02',
      location: '艉部总组段合拢口',
      top: '38%',
      left: '74%',
      status: 'online',
      coverageRadius: 70,
      coverageColor: '#38bdf8',
      battery: '88%',
      frequency: '无线信道 CH3',
      power: '覆盖 艉段总组区',
      valueText: '探伤与合拢监控'
    }
  ]
};
