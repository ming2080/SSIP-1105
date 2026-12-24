import React, { useState, useEffect, useRef, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell
} from 'recharts';
import {
  User,
  Users,
  AlertTriangle,
  Bell,
  Search,
  Maximize,
  Maximize2,
  Minimize2,
  MapPin,
  Cloud,
  Activity,
  Server,
  Radio,
  Crosshair,
  Layers,
  Cpu,
  Compass,
  LogOut,
  Eye,
  EyeOff,
  Ship,
  Building2,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  Anchor,
  CheckCircle2,
  ShieldAlert,
  Flame,
  Gauge,
  Wifi,
  Volume2,
  Wind,
  BatteryCharging,
  Zap,
  Info,
  Shield,
  Clock,
  Sparkles,
  Camera,
  TrendingUp,
  X,
  Tv,
  LayoutDashboard,
  Lock,
  RotateCcw,
  Compass as OrbitIcon,
  Waves,
  Image as ImageIcon,
  ZoomIn,
  Pin
} from 'lucide-react';
import { ViewType } from '@/src/types';
import { getStoredSystemUsers } from '@/src/data/userManagementData';
import { Shipyard3DScene, YardCameraPreset } from './Shipyard3DScene';
import { useShipyard3DQuality } from './shipyard3d/shipyardQuality';
import { getShipFloorsForProject } from './shipyard3d/shipyardVessels';
import { getStoredAlarmRecords, saveStoredAlarmRecords } from '@/src/data/alarmRecordData';
import { getStoredFences } from '@/src/data/fenceStorage';
import { getStoredProjects, getEquivalentProjectIds, resolveCanonicalProjectId } from '@/src/data/mockProjects';
import { APP_EVENTS, emitAppEvent, onAppEvents } from '@/src/lib/eventBus';
import { resolveSpatialPhysicalImageUrl } from './device/deviceConfig';

import { SciFiPanel } from './dashboard/SciFiPanel';
import {
  DeviceCategoryType,
  ShipModelLevel,
  SHIP_MODEL_LEVELS,
  SpatialElectronicFence,
  SpatialDevice,
  SpatialWorkerDetail,
  ActiveAlarmData,
  DashboardAlertItem,
  ProjectDashboardConfig,
  projectListConfig,
  DOCK_ZONES_CONFIG,
  IN_CONSTRUCTION_SHIP_PARKINGS,
  yardDistributionData,
  yardTypeData,
  yardAlarmTrendData,
  projectAlarmTrendMap,
  yardAlerts,
  yardDeviceTypes,
  yardDeviceList,
  YARD_ELECTRONIC_FENCES,
  PROJECT_ELECTRONIC_FENCES,
  YardWorkerPoint,
  YARD_SPATIAL_WORKERS,
  YARD_SPATIAL_DEVICES,
  PROJECT_SPATIAL_DEVICES,
} from './dashboard/dashboardConfig';
export * from './dashboard/dashboardConfig';

interface DashboardProps {
  onExit?: () => void;
  onNavigate?: (view: ViewType, extra?: { personId?: string; autoPlay?: boolean; fromDashboard?: boolean; projectId?: string; viewScope?: 'yard' | 'project'; filterType?: string }) => void;
  initialProjectId?: string;
  initialViewScope?: 'yard' | 'project';
  exhibitionMode?: boolean;
  resetHomeSignal?: number;
  onExhibitionSwitchWorkface?: () => void;
  currentUser?: { username: string; role: string; name: string };
  onExhibitionLogout?: () => void;
  onLogout?: () => void;
}

export function Dashboard({
  onExit,
  onNavigate,
  initialProjectId,
  initialViewScope,
  exhibitionMode = false,
  resetHomeSignal = 0,
  onExhibitionSwitchWorkface,
  currentUser,
  onExhibitionLogout,
  onLogout
}: DashboardProps) {
  // 核心视图切换状态：'yard' (厂区) | 'project' (造船项目)
  const [viewScope, setViewScope] = useState<'yard' | 'project'>(initialViewScope || (initialProjectId ? 'project' : 'yard'));

  // 选中的造船项目 (从项目管理列表中获取)
  const [selectedProjectId, setSelectedProjectId] = useState<string>(initialProjectId || 'PRJ-2026-LNG01');
  const [isProjectDropdownOpen, setIsProjectDropdownOpen] = useState(false);

  // 监听外部传入的项目切换 (如项目总览看板跳转)
  useEffect(() => {
    if (initialProjectId) {
      setSelectedProjectId(initialProjectId);
      setViewScope(initialViewScope || 'project');
    }
  }, [initialProjectId, initialViewScope]);

  // 选中的造船项目3D模型层次 (如底舱、中舱、甲板等轮船分层信息)
  const [selectedModelLevel, setSelectedModelLevel] = useState<ShipModelLevel>('all');
  const [showModelLevelMenu, setShowModelLevelMenu] = useState(false);
  const [selectedFloor, setSelectedFloor] = useState<number | 'all'>('all');
  const [isFloorDropdownOpen, setIsFloorDropdownOpen] = useState(false);

  // Three.js 3D 场景视角控制状态
  const [cameraPreset, setCameraPreset] = useState<YardCameraPreset>('overview');
  const [presetVersion, setPresetVersion] = useState<number>(0);
  const [isAutoOrbit, setIsAutoOrbit] = useState<boolean>(false);
  const [simulateTide, setSimulateTide] = useState<boolean>(false);
  const [qualityMode, setQualityMode] = useShipyard3DQuality();
  const [isViewControlExpanded, setIsViewControlExpanded] = useState<boolean>(false);

  useEffect(() => {
    setCameraPreset('overview');
    setSelectedFloor('all');
    setIsFloorDropdownOpen(false);
  }, [viewScope, selectedProjectId]);

  // 浏览器原生全屏状态感知与切换，驱动全屏/大屏下各数据块长宽自适应
  const dashboardRootRef = useRef<HTMLDivElement | null>(null);
  const [isBrowserFullscreen, setIsBrowserFullscreen] = useState<boolean>(() =>
    typeof document !== 'undefined' ? Boolean(document.fullscreenElement) : false
  );

  useEffect(() => {
    const onFullscreenChange = () => {
      setIsBrowserFullscreen(Boolean(document.fullscreenElement || (document as any).webkitFullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    document.addEventListener('webkitfullscreenchange', onFullscreenChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      document.removeEventListener('webkitfullscreenchange', onFullscreenChange);
    };
  }, []);

  const toggleBrowserFullscreen = async () => {
    try {
      if (!document.fullscreenElement && !(document as any).webkitFullscreenElement) {
        const targetEl = dashboardRootRef.current || document.documentElement;
        if (targetEl.requestFullscreen) {
          await targetEl.requestFullscreen();
        } else if ((targetEl as any).webkitRequestFullscreen) {
          await (targetEl as any).webkitRequestFullscreen();
        }
      } else if (document.exitFullscreen) {
        await document.exitFullscreen();
      } else if ((document as any).webkitExitFullscreen) {
        await (document as any).webkitExitFullscreen();
      }
    } catch {
      // ignore if browser blocks fullscreen gesture
    }
  };

  const [currentTime, setCurrentTime] = useState(new Date());
  const [searchKey, setSearchKey] = useState('');

  // 综合搜索类型定义 (仅保留人员与设备两种分类)
  type SearchTargetType = 'personnel' | 'device';
  const [searchTargetType, setSearchTargetType] = useState<SearchTargetType>('personnel');
  const [isSearchTypeDropdownOpen, setIsSearchTypeDropdownOpen] = useState(false);
  const [selectedShipDetail, setSelectedShipDetail] = useState<any | null>(null);

  // 面板显隐控制状态 (默认展示，点击背景滑动隐藏)
  const [isPanelsVisible, setIsPanelsVisible] = useState(true);

  // 图层显隐与细分控制状态 (人员分布默认开启，设备分布默认开启并显示全部设备，船只分布默认关闭)
  const [showPersonnelLayer, setShowPersonnelLayer] = useState<boolean>(true);
  const [showDeviceLayer, setShowDeviceLayer] = useState<boolean>(true);
  const [showFenceLayer, setShowFenceLayer] = useState<boolean>(true);
  const [showShipDistributionLayer, setShowShipDistributionLayer] = useState<boolean>(false);
  const [selectedDeviceCategories, setSelectedDeviceCategories] = useState<Exclude<DeviceCategoryType, 'all'>[]>([
    'main_station',
    'gas_detector',
    'alarm',
    'camera',
  ]);
  const [showDeviceCategoryMenu, setShowDeviceCategoryMenu] = useState<boolean>(false);
  const popupAnchorRef = useRef<HTMLDivElement | null>(null);
  const [selectedDeviceDetail, setSelectedDeviceDetail] = useState<SpatialDevice | null>(null);
  const [devicePhotoPreview, setDevicePhotoPreview] = useState<{
    src: string;
    name: string;
    code: string;
    categoryLabel: string;
    location: string;
    pinned: boolean;
  } | null>(null);

  // 设备信息卡片关闭或切换设备时，自动清除未固定的悬停放大图；已固定放大图仍需手动关闭
  useEffect(() => {
    setDevicePhotoPreview((prev) => (prev?.pinned ? prev : null));
  }, [selectedDeviceDetail?.id]);
  const [selectedFenceDetail, setSelectedFenceDetail] = useState<SpatialElectronicFence | null>(null);
  const [selectedWorkerDetail, setSelectedWorkerDetail] = useState<SpatialWorkerDetail | null>(null);
  const [selectedWorkerCluster, setSelectedWorkerCluster] = useState<{
    area: string;
    top: string;
    left: string;
    workers: YardWorkerPoint[];
  } | null>(null);
  const [activeAlarmModalData, setActiveAlarmModalData] = useState<ActiveAlarmData | null>(null);
  const [isAlarmListModalOpen, setIsAlarmListModalOpen] = useState(false);
  const [alarmCategoryFilter, setAlarmCategoryFilter] = useState<'all' | 'person' | 'environment'>('all');
  const [alarmNoticeToast, setAlarmNoticeToast] = useState<string | null>(null);

  // 轮播滚动 Refs
  const alertsScrollRef = useRef<HTMLDivElement>(null);
  const [isAlertsHovered, setIsAlertsHovered] = useState(false);

  // 展厅展示模式：右上角点用户名直接弹出退出大屏登录者密码验证小窗状态 & 右下角单独滑出式双屏切换状态
  const [isExitAuthOpen, setIsExitAuthOpen] = useState(false);
  const [exitPassword, setExitPassword] = useState('');
  const [showExitPassword, setShowExitPassword] = useState(false);
  const [exitAuthError, setExitAuthError] = useState<string | null>(null);
  const exhibitionUserMenuRef = useRef<HTMLDivElement>(null);

  // 普通模式（非展厅大屏）：右上角账号下拉注销菜单状态
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);

  const [isScreenSwitchOpen, setIsScreenSwitchOpen] = useState(false);
  const [screenSwitchLastInteractAt, setScreenSwitchLastInteractAt] = useState<number>(0);

  const touchScreenSwitch = () => {
    setScreenSwitchLastInteractAt(Date.now());
  };

  const [liveSyncTick, setLiveSyncTick] = useState(0);

  useEffect(() => {
    const bump = () => setLiveSyncTick(t => t + 1);
    return onAppEvents(
      [
        APP_EVENTS.ALARM_RECORDS_UPDATED,
        APP_EVENTS.SHIPYARD_ALARM_UPDATED,
        APP_EVENTS.SHIPYARD_FENCES_UPDATED,
        APP_EVENTS.SHIPYARD_PROJECTS_UPDATED,
        APP_EVENTS.DEVICES_UPDATED,
      ],
      bump
    );
  }, []);

  // 展厅右下角双屏切换栏：无操作 10 秒后自动滑回右下角收起
  useEffect(() => {
    if (!exhibitionMode || !isScreenSwitchOpen) return;
    const timer = window.setTimeout(() => {
      setIsScreenSwitchOpen(false);
    }, 10000);
    return () => window.clearTimeout(timer);
  }, [exhibitionMode, isScreenSwitchOpen, screenSwitchLastInteractAt]);

  // 点击外部或按 ESC 关闭右上角密码验证框
  useEffect(() => {
    if (!exhibitionMode || !isExitAuthOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (
        exhibitionUserMenuRef.current &&
        !exhibitionUserMenuRef.current.contains(e.target as Node)
      ) {
        setIsExitAuthOpen(false);
        setExitPassword('');
        setShowExitPassword(false);
        setExitAuthError(null);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsExitAuthOpen(false);
        setExitPassword('');
        setShowExitPassword(false);
        setExitAuthError(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [exhibitionMode, isExitAuthOpen]);

  // 普通模式：点击外部或按 ESC 关闭右上角账号下拉菜单
  useEffect(() => {
    if (exhibitionMode || !isUserMenuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setIsUserMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [exhibitionMode, isUserMenuOpen]);

  // 普通模式：注销退出登录至登录页
  const handleNormalLogout = () => {
    setIsUserMenuOpen(false);
    try {
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => { });
      }
    } catch {
      // ignore
    }
    if (onLogout) {
      onLogout();
    } else {
      emitAppEvent(APP_EVENTS.APP_LOGOUT);
    }
  };

  // 展厅展示模式：验证当前登录账号密码后退出至登录页
  const handleVerifyAndLogout = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmedPwd = exitPassword.trim();
    if (!trimmedPwd) {
      setExitAuthError('请输入当前登录账号密码');
      return;
    }

    const targetUsername = (currentUser?.username || 'admin').trim().toLowerCase();
    const storedUsers = getStoredSystemUsers();
    const matchedUser = storedUsers.find(
      u => (u.userName || u.username || '').trim().toLowerCase() === targetUsername
    );
    const expectedPwd = matchedUser?.password ? matchedUser.password : '123456';

    if (trimmedPwd !== expectedPwd) {
      setExitAuthError('密码错误，请输入正确的登录账号密码');
      return;
    }

    setIsExitAuthOpen(false);
    setExitPassword('');
    setShowExitPassword(false);
    setExitAuthError(null);

    try {
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => { });
      }
    } catch {
      // ignore
    }

    if (onExhibitionLogout) {
      onExhibitionLogout();
    } else {
      emitAppEvent(APP_EVENTS.APP_LOGOUT);
    }
  };

  // 获取当前选中的造船项目配置
  const currentProject = useMemo(() => {
    const equivIds = new Set(getEquivalentProjectIds(selectedProjectId));
    const base =
      projectListConfig.find(p => p.id === selectedProjectId || equivIds.has(p.id)) ||
      projectListConfig[0];
    const storedProj = getStoredProjects().find(
      sp => sp.id === base.id || equivIds.has(sp.id) || resolveCanonicalProjectId(sp.id) === resolveCanonicalProjectId(base.id)
    );
    if (!storedProj) return base;
    return {
      ...base,
      name: storedProj.name || base.name,
      phase: storedProj.phase || base.phase,
      progress: typeof storedProj.progress === 'number' ? storedProj.progress : base.progress,
      manager: storedProj.manager || base.manager,
      dockingArea: storedProj.dockingArea || base.dockingArea,
    };
  }, [selectedProjectId, liveSyncTick]);

  // 展厅展示模式：无操作超过 5 分钟自动回到厂区首页并复位所有弹窗状态
  useEffect(() => {
    if (!exhibitionMode || resetHomeSignal <= 0) return;
    setViewScope('yard');
    setIsPanelsVisible(true);
    setSearchKey('');
    setIsProjectDropdownOpen(false);
    setIsSearchTypeDropdownOpen(false);
    setShowModelLevelMenu(false);
    setSelectedDeviceDetail(null);
    setSelectedFenceDetail(null);
    setSelectedWorkerDetail(null);
    setSelectedShipDetail(null);
    setSelectedWorkerCluster(null);
    setActiveAlarmModalData(null);
    setIsAlarmListModalOpen(false);
    setIsExitAuthOpen(false);
    setExitPassword('');
    setShowExitPassword(false);
    setExitAuthError(null);
    setIsScreenSwitchOpen(false);
  }, [exhibitionMode, resetHomeSignal]);

  // 时钟更新定时器
  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // 1. 实时预警列表平滑自动轮播
  useEffect(() => {
    if (isAlertsHovered) return;
    const interval = setInterval(() => {
      const el = alertsScrollRef.current;
      if (!el) return;
      if (el.scrollTop + el.clientHeight >= el.scrollHeight - 4) {
        el.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        el.scrollBy({ top: 32, behavior: 'smooth' });
      }
    }, 2800);
    return () => clearInterval(interval);
  }, [isAlertsHovered]);

  const formatDate = (date: Date) => {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    const h = String(date.getHours()).padStart(2, '0');
    const min = String(date.getMinutes()).padStart(2, '0');
    const s = String(date.getSeconds()).padStart(2, '0');
    const weeks = ['日', '一', '二', '三', '四', '五', '六'];
    const week = weeks[date.getDay()];
    return `${y}-${m}-${d} ${h}:${min}:${s} 星期${week}`;
  };

  // 点击背景图：普通模式切换面板显隐；展厅模式下点击屏幕自动滑出/收起底部触控操作栏
  const handleBackgroundClick = (e?: React.MouseEvent) => {
    e?.stopPropagation?.();
    if (selectedDeviceDetail || selectedFenceDetail || selectedWorkerDetail || selectedShipDetail || selectedWorkerCluster || activeAlarmModalData || isAlarmListModalOpen || isProjectDropdownOpen || isFloorDropdownOpen || isSearchTypeDropdownOpen || isExitAuthOpen || showDeviceCategoryMenu) {
      setIsProjectDropdownOpen(false);
      setIsFloorDropdownOpen(false);
      setIsSearchTypeDropdownOpen(false);
      setShowDeviceCategoryMenu(false);
      setSelectedDeviceDetail(null);
      setSelectedFenceDetail(null);
      setSelectedWorkerDetail(null);
      setSelectedShipDetail(null);
      setSelectedWorkerCluster(null);
      setActiveAlarmModalData(null);
      setIsAlarmListModalOpen(false);
      setIsExitAuthOpen(false);
      setExitPassword('');
      setShowExitPassword(false);
      setExitAuthError(null);
      return;
    }
    if (exhibitionMode) {
      setIsPanelsVisible(true);
      setIsScreenSwitchOpen(prev => {
        const next = !prev;
        if (next) touchScreenSwitch();
        return next;
      });
      return;
    }
    setIsPanelsVisible(prev => !prev);
  };

  // 综合搜索并冒泡定位执行逻辑 (支持人员、设备、区域、船只)
  const handleSearch = () => {
    const kw = searchKey.trim().toLowerCase();
    if (!kw) {
      setAlarmNoticeToast('请输入搜索关键字');
      setTimeout(() => setAlarmNoticeToast(null), 3000);
      return;
    }

    // 关闭已有各类弹窗
    setIsSearchTypeDropdownOpen(false);
    setSelectedWorkerDetail(null);
    setSelectedDeviceDetail(null);
    setSelectedFenceDetail(null);
    setSelectedShipDetail(null);
    setSelectedWorkerCluster(null);

    if (searchTargetType === 'personnel') {
      // 1. 人员搜索：仅按姓名和工号条件匹配
      let foundWorker: any = null;
      let targetScope: 'yard' | 'project' = viewScope;
      let targetProj: any = null;

      // 厂区人员点位匹配 (姓名、工号/编号)
      const yardMatch = YARD_SPATIAL_WORKERS.find(w =>
        w.name.toLowerCase().includes(kw) ||
        (w.personId && w.personId.toLowerCase().includes(kw)) ||
        w.id.toLowerCase().includes(kw)
      );

      // 各造船项目人员点位匹配 (姓名、工号/编号)
      let projMatch: any = null;
      let projMatchOwner: any = null;
      for (const prj of projectListConfig) {
        const m = prj.markers.find(marker =>
          marker.name.toLowerCase().includes(kw) ||
          marker.id.toLowerCase().includes(kw) ||
          ((marker as any).personId && (marker as any).personId.toLowerCase().includes(kw))
        );
        if (m) {
          projMatch = m;
          projMatchOwner = prj;
          break;
        }
      }

      // 根据当前视图优先级确定目标
      if (viewScope === 'yard') {
        if (yardMatch) {
          foundWorker = yardMatch;
          targetScope = 'yard';
        } else if (projMatch) {
          foundWorker = projMatch;
          targetScope = 'project';
          targetProj = projMatchOwner;
        }
      } else {
        if (projMatch && projMatchOwner.id === selectedProjectId) {
          foundWorker = projMatch;
          targetScope = 'project';
          targetProj = projMatchOwner;
        } else if (projMatch) {
          foundWorker = projMatch;
          targetScope = 'project';
          targetProj = projMatchOwner;
        } else if (yardMatch) {
          foundWorker = yardMatch;
          targetScope = 'yard';
        }
      }

      if (foundWorker) {
        if (targetScope === 'project') {
          setViewScope('project');
          if (targetProj) setSelectedProjectId(targetProj.id);
          setShowPersonnelLayer(true);
          setSelectedWorkerDetail({
            id: foundWorker.id,
            name: foundWorker.name,
            role: foundWorker.role,
            company: '船体装配作业部',
            phone: '138-1234-5678',
            location: `${targetProj?.name || currentProject.name} - ${foundWorker.role}作业区`,
            baseStation: `${foundWorker.role}基站`,
            battery: '95%',
            signalPower: '-64 dBm',
            status: foundWorker.type === 'alarm' ? 'alarm' : 'online',
            top: foundWorker.top,
            left: foundWorker.left,
            workerRef: foundWorker
          });
          setAlarmNoticeToast(`已定位到人员：${foundWorker.name} (${foundWorker.role})`);
        } else {
          setViewScope('yard');
          setShowPersonnelLayer(true);
          setSelectedWorkerDetail({
            id: foundWorker.id,
            name: foundWorker.name,
            role: foundWorker.role,
            company: '造船工程一部',
            phone: '139-2345-6789',
            location: foundWorker.area,
            baseStation: '厂区主基站',
            battery: '98%',
            signalPower: '-62 dBm',
            status: foundWorker.status === '告警' ? 'alarm' : 'online',
            top: foundWorker.top,
            left: foundWorker.left,
            workerRef: foundWorker
          });
          setAlarmNoticeToast(`已定位到人员：${foundWorker.name} (${foundWorker.role})`);
        }
      } else {
        setAlarmNoticeToast(`未找到姓名或工号包含「${kw}」的人员`);
      }
    } else if (searchTargetType === 'device') {
      // 2. 设备搜索：按设备名称和编号匹配
      let matchedDev: SpatialDevice | null = null;
      let targetScope: 'yard' | 'project' = viewScope;
      let targetProj: any = null;

      const yardDevMatch = YARD_SPATIAL_DEVICES.find(d =>
        d.name.toLowerCase().includes(kw) ||
        d.code.toLowerCase().includes(kw) ||
        d.id.toLowerCase().includes(kw)
      );

      let projDevMatch: SpatialDevice | null = null;
      let projDevOwner: any = null;
      for (const prj of projectListConfig) {
        const devs = PROJECT_SPATIAL_DEVICES[prj.id] || [];
        const d = devs.find(item =>
          item.name.toLowerCase().includes(kw) ||
          item.code.toLowerCase().includes(kw) ||
          item.id.toLowerCase().includes(kw)
        );
        if (d) {
          projDevMatch = d;
          projDevOwner = prj;
          break;
        }
      }

      if (viewScope === 'yard') {
        if (yardDevMatch) {
          matchedDev = yardDevMatch;
          targetScope = 'yard';
        } else if (projDevMatch) {
          matchedDev = projDevMatch;
          targetScope = 'project';
          targetProj = projDevOwner;
        }
      } else {
        if (projDevMatch && projDevOwner.id === selectedProjectId) {
          matchedDev = projDevMatch;
          targetScope = 'project';
          targetProj = projDevOwner;
        } else if (projDevMatch) {
          matchedDev = projDevMatch;
          targetScope = 'project';
          targetProj = projDevOwner;
        } else if (yardDevMatch) {
          matchedDev = yardDevMatch;
          targetScope = 'yard';
        }
      }

      if (matchedDev) {
        if (targetScope === 'project') {
          setViewScope('project');
          if (targetProj) setSelectedProjectId(targetProj.id);
        } else {
          setViewScope('yard');
        }
        setShowDeviceLayer(true);
        setSelectedDeviceCategories((prev) =>
          prev.includes(matchedDev.category) ? prev : [...prev, matchedDev.category]
        );
        setSelectedDeviceDetail(matchedDev);
        setAlarmNoticeToast(`已定位到设备：${matchedDev.name} (${matchedDev.code})`);
      } else {
        setAlarmNoticeToast(`未找到名称或编号包含「${kw}」的设备`);
      }
    }
    setTimeout(() => setAlarmNoticeToast(null), 3500);
  };

  // 动态获取当前数据流
  const currentDistribution = viewScope === 'yard' ? yardDistributionData : currentProject.distributionData;
  const currentTypeData = viewScope === 'yard' ? yardTypeData : currentProject.typeData;
  const currentAlarmTrendData = viewScope === 'yard'
    ? yardAlarmTrendData
    : (projectAlarmTrendMap[currentProject.id] || yardAlarmTrendData);
  const currentAlerts = useMemo(() => {
    if (viewScope !== 'yard') return currentProject.alerts;
    const storedRecords = getStoredAlarmRecords();
    const mappedStored: ActiveAlarmData[] = storedRecords.slice(0, 8).map((rec) => ({
      id: rec.id,
      time: (rec.triggerTime || '').slice(11, 16) || '09:00',
      name: rec.targetPerson || rec.deviceName || rec.areaName,
      role: rec.personDept || rec.policyType,
      category: rec.policyType.includes('气') || rec.policyType.includes('烟') ? 'environment' : 'person',
      categoryLabel: rec.policyType,
      reason: rec.conditionDesc || rec.policyName,
      location: rec.areaName,
      dangerLevel: rec.currentLevel === '高' ? 'high' : rec.currentLevel === '中' ? 'medium' : 'low',
      deviceLinked: rec.deviceName || rec.deviceCode || '智慧安全感知平台',
      projectName: rec.projectName || '东南造船厂区全域',
      status: rec.processStatus === 'closed' || rec.processStatus === 'false_alarm' ? 'resolved' : 'pending',
    }));
    const seenIds = new Set(mappedStored.map((a) => a.id));
    return [...mappedStored, ...yardAlerts.filter((y) => !seenIds.has(y.id))];
  }, [viewScope, currentProject.alerts, liveSyncTick]);
  const currentDeviceSummary = viewScope === 'yard' ? { total: 512, online: 485, offline: 27, fault: 8 } : currentProject.deviceSummary;

  // 动态获取当前设备类型统计 (包含台数与占比)
  const currentDeviceTypes = useMemo(() => {
    if (viewScope === 'yard') {
      const total = 512;
      return yardDeviceTypes.map(d => ({
        ...d,
        percent: ((d.value / total) * 100).toFixed(1)
      }));
    }
    const total = currentDeviceSummary.total || 50;
    const bsCount = Math.round(total * 0.44);
    const gasCount = Math.round(total * 0.32);
    const alarmCount = Math.max(1, total - bsCount - gasCount);
    return [
      { name: '主基站', value: bsCount, color: '#00d2ff', percent: ((bsCount / total) * 100).toFixed(1) },
      { name: '气体探测器', value: gasCount, color: '#00e676', percent: ((gasCount / total) * 100).toFixed(1) },
      { name: '声光报警器', value: alarmCount, color: '#ff9800', percent: ((alarmCount / total) * 100).toFixed(1) },
    ];
  }, [viewScope, currentDeviceSummary.total]);

  const currentDeviceList = viewScope === 'yard' ? yardDeviceList : currentProject.deviceList;
  const currentTotal = viewScope === 'yard' ? 1284 : currentProject.totalPersonnel;
  const currentOnDuty = viewScope === 'yard' ? 1248 : currentProject.onDutyPersonnel;
  const currentOffDuty = viewScope === 'yard' ? 36 : currentProject.offDutyPersonnel;
  const currentAlarmCount = viewScope === 'yard'
    ? currentAlerts.filter(a => a.status !== 'resolved').length
    : currentProject.alarmPersonnel;

  // 实时告警信息三种数据统计：今日告警数、已处理数、未处理数
  const todayAlertCount = currentAlerts.length;
  const handledAlertCount = useMemo(() => currentAlerts.filter(a => a.status === 'resolved').length, [currentAlerts]);
  const unhandledAlertCount = todayAlertCount - handledAlertCount;

  // 告警信息排序：
  // 1. 未处理（status !== 'resolved'）固定排在前面，已处理（status === 'resolved'）排在后面
  // 2. 未处理告警中，按严重程度从高到低（high > medium > low）固定排序
  // 3. 严重程度相同时，按时间点先后排序（最新时间排前面）
  // 4. 已处理告警内部，同样按时间倒序排在末尾
  const sortedCurrentAlerts = useMemo(() => {
    const dangerPriority: Record<string, number> = {
      high: 3,
      medium: 2,
      low: 1
    };

    return [...currentAlerts].sort((a, b) => {
      const aResolved = a.status === 'resolved';
      const bResolved = b.status === 'resolved';

      // 未处理排前面，已处理排后面
      if (!aResolved && bResolved) return -1;
      if (aResolved && !bResolved) return 1;

      // 如果同为未处理：先比严重程度高低
      if (!aResolved && !bResolved) {
        const pA = dangerPriority[a.dangerLevel || 'medium'] || 2;
        const pB = dangerPriority[b.dangerLevel || 'medium'] || 2;
        if (pA !== pB) {
          return pB - pA;
        }
        // 严重程度相同，按时间降序（最新在上）
        return (b.time || '').localeCompare(a.time || '');
      }

      // 如果同为已处理：按时间倒序
      return (b.time || '').localeCompare(a.time || '');
    });
  }, [currentAlerts]);

  // 展厅展示（驾驶舱展示）模式：实时告警信息列表中不显示未处理状态的告警
  const displayedSortedAlerts = useMemo(() => {
    if (!exhibitionMode) return sortedCurrentAlerts;
    return sortedCurrentAlerts.filter(a => a.status === 'resolved');
  }, [exhibitionMode, sortedCurrentAlerts]);

  // 动态获取当前空间定位设备（实时同步设备管理中修改后的实物图）
  const allCurrentSpatialDevices = useMemo(() => {
    const rawList = viewScope === 'yard'
      ? YARD_SPATIAL_DEVICES
      : (PROJECT_SPATIAL_DEVICES[currentProject.id] || YARD_SPATIAL_DEVICES);
    return rawList.map((dev) => ({
      ...dev,
      imageUrl: resolveSpatialPhysicalImageUrl({
        category: dev.category,
        id: dev.id,
        code: dev.code,
        name: dev.name,
        imageUrl: dev.imageUrl,
      }),
    }));
  }, [viewScope, currentProject.id, liveSyncTick]);

  const selectedDeviceCategory: DeviceCategoryType =
    selectedDeviceCategories.length === 1 ? selectedDeviceCategories[0] : 'all';

  const activeFilteredDevices = allCurrentSpatialDevices.filter(dev =>
    selectedDeviceCategories.includes(dev.category)
  );

  const activePopupKey = selectedDeviceDetail
    ? `dev-${selectedDeviceDetail.id}`
    : selectedWorkerCluster
      ? `w-${selectedWorkerCluster.top}_${selectedWorkerCluster.left}`
      : selectedWorkerDetail
        ? `${viewScope === 'yard' ? 'w' : 'pm'}-${selectedWorkerDetail.top}_${selectedWorkerDetail.left}`
        : null;

  // 动态获取当前电子围栏 (同步电子围栏管理存储中的启用状态与最新限员/违章数据)
  const currentFences = useMemo(() => {
    const stored = getStoredFences();
    const storedById = new Map(stored.map(f => [f.id, f]));
    const baseList = viewScope === 'yard'
      ? YARD_ELECTRONIC_FENCES
      : (PROJECT_ELECTRONIC_FENCES[currentProject.id] || []);

    return baseList
      .filter((f) => {
        const match = storedById.get(f.id);
        return !match || match.status === 'active';
      })
      .map((f) => {
        const match = storedById.get(f.id);
        if (!match) return f;
        return {
          ...f,
          name: match.name || f.name,
          dangerLevel: match.dangerLevel || f.dangerLevel,
          todayViolations: typeof match.todayViolations === 'number' ? match.todayViolations : f.todayViolations,
        };
      });
  }, [viewScope, currentProject.id, liveSyncTick]);

  const isFullscreenLayout = isBrowserFullscreen || exhibitionMode;

  return (
    <div
      ref={dashboardRootRef}
      className="fixed inset-0 z-50 bg-[#020b14] text-[#e2f1ff] overflow-hidden flex flex-col font-sans select-none"
      style={{
        ['--hud-col-w' as string]: isFullscreenLayout
          ? 'clamp(288px, 22.5vw, 468px)'
          : 'clamp(272px, 21vw, 420px)',
      }}
    >

      {/* 1. Three.js 智慧船厂三维数字孪生实时场景背景 (替换原静态背景图，支持全厂区鸟瞰与单船分层透视) */}
      <div
        className="absolute inset-0 z-0 overflow-hidden bg-[#020b14] pointer-events-auto"
      >
        <Shipyard3DScene
          viewScope={viewScope}
          projectId={currentProject.id}
          selectedModelLevel={selectedModelLevel}
          selectedFloor={selectedFloor}
          isPanelsVisible={isPanelsVisible}
          cameraPreset={cameraPreset}
          presetVersion={presetVersion}
          autoRotate={isAutoOrbit}
          simulateTide={simulateTide}
          qualityMode={qualityMode}
          showLabels={!showShipDistributionLayer}
          showPersonnelLayer={showPersonnelLayer}
          showDeviceLayer={showDeviceLayer}
          showFenceLayer={showFenceLayer}
          showShipDistributionLayer={showShipDistributionLayer}
          selectedDeviceCategory={selectedDeviceCategory}
          selectedDeviceCategories={selectedDeviceCategories}
          activePopupKey={activePopupKey}
          popupAnchorRef={popupAnchorRef}
          spatialDevices={allCurrentSpatialDevices}
          yardWorkers={YARD_SPATIAL_WORKERS}
          projectMarkers={currentProject.markers}
          onBackgroundClick={handleBackgroundClick}
          onSelectProject={(pid) => {
            const exists = projectListConfig.some((p) => p.id === pid);
            if (exists) {
              setSelectedDeviceDetail(null);
              setSelectedWorkerDetail(null);
              setSelectedWorkerCluster(null);
              setSelectedFenceDetail(null);
              setSelectedProjectId(pid);
              setViewScope('project');
              setShowModelLevelMenu(false);
            }
          }}
          onSelectFenceId={(fenceId) => {
            const found =
              currentFences.find((f) => f.id === fenceId) ||
              (fenceId.endsWith('-FENCE-1') ? currentFences[0] : currentFences[1]);
            if (found) {
              setSelectedDeviceDetail(null);
              setSelectedWorkerDetail(null);
              setSelectedWorkerCluster(null);
              setSelectedFenceDetail((prev) => (prev?.id === found.id ? null : found));
            }
          }}
          onSelectDevice={(dev) => {
            setSelectedFenceDetail(null);
            setSelectedWorkerDetail(null);
            setSelectedWorkerCluster(null);
            setSelectedDeviceDetail((prev) => (prev?.id === dev.id ? null : dev));
          }}
          onSelectYardWorkerGroup={(workers) => {
            setSelectedDeviceDetail(null);
            setSelectedFenceDetail(null);
            if (workers.length > 1) {
              const first = workers[0];
              setSelectedWorkerDetail(null);
              setSelectedWorkerCluster((prev) =>
                prev?.top === first.top && prev?.left === first.left
                  ? null
                  : {
                    area: first.area,
                    top: first.top,
                    left: first.left,
                    workers,
                  }
              );
            } else if (workers.length === 1) {
              const firstWorker = workers[0];
              setSelectedWorkerCluster(null);
              const targetId = `W-2026-${firstWorker.id}`;
              setSelectedWorkerDetail((prev) =>
                prev?.id === targetId
                  ? null
                  : {
                    id: targetId,
                    name: firstWorker.name,
                    role: firstWorker.role,
                    status: firstWorker.status === '在岗' ? 'online' : 'alarm',
                    location: firstWorker.area,
                    projectName: '厂区全景作业区',
                    time: formatDate(currentTime),
                    battery: '95%',
                    signalPower: '-64 dBm (优秀)',
                    phone: '138-1234-5678',
                    company: '江南造船总装一厂',
                    wearables: ['防爆UWB定位手环 #HB-092', '智能安全帽传感器'],
                    top: firstWorker.top,
                    left: firstWorker.left,
                    workerRef: firstWorker,
                  }
              );
            }
          }}
          onSelectProjectWorker={(marker) => {
            setSelectedDeviceDetail(null);
            setSelectedFenceDetail(null);
            setSelectedWorkerCluster(null);
            if (marker.type === 'alarm') {
              setActiveAlarmModalData({
                id: `ALERT-${marker.id}`,
                time: formatDate(currentTime).split(' ')[1],
                name: marker.name,
                workerId: marker.id,
                role: marker.role,
                reason: `${marker.role}作业面未佩戴防护且触及禁入警戒线`,
                location: `${currentProject.name} - ${marker.role}作业区`,
                projectName: currentProject.name,
                dangerLevel: 'high',
                gasReading: '氧气 18.2% (偏低警告) | 可燃气 0%LEL',
                deviceLinked: 'LNG-GAS-01 气体检测仪 & 龙门吊防碰声光报警器',
                status: 'pending',
              });
            }
            setSelectedWorkerDetail((prev) =>
              prev?.id === marker.id
                ? null
                : {
                  id: marker.id,
                  name: marker.name,
                  role: marker.role,
                  status: marker.type,
                  location: `${currentProject.name} - ${marker.role}作业面`,
                  projectName: currentProject.name,
                  time: formatDate(currentTime),
                  battery: marker.type === 'offline' ? '12% (低电)' : '88%',
                  signalPower: '-68 dBm (良好)',
                  phone: '139-8765-4321',
                  company: `${currentProject.shipType}建造工程部`,
                  wearables: ['防爆定位手环', '气密作业感知徽章'],
                  top: marker.top,
                  left: marker.left,
                }
            );
          }}
          className="w-full h-full"
        />
        {/* 边缘轻量渐晕遮罩：保留晴朗蓝天白云与海天一色视觉通透感，同时兼顾外围 HUD 面板对比度 */}
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_58%,rgba(9,20,38,0.42)_100%)] pointer-events-none" />
      </div>

      {/* ===================== 全画幅空间矢量标定图层 (全屏百分比对齐背景图) ===================== */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none z-20">


        {/* 电子围栏、设备与人员定位已全面集成至 Three.js 3D 实时场景与镜头同步投影层中 */}

        {/* 4. 6个停泊区域 (编号1~6) 精简图层 (仅在全景模式 viewScope === 'yard' 下显示，自适应避让右侧数据面板) */}
        {viewScope === 'yard' && showShipDistributionLayer && (
          <div
            className={`absolute top-[128px] z-30 pointer-events-auto flex flex-col gap-2 overflow-y-auto pr-1 transition-all duration-500 ${isPanelsVisible
              ? 'right-[356px] max-h-[calc(100vh-280px)]'
              : 'right-5 max-h-[calc(100vh-160px)]'
              }`}
          >
            {DOCK_ZONES_CONFIG.map((dock) => {
              const zoneShips = IN_CONSTRUCTION_SHIP_PARKINGS.filter((s) => s.zoneNumber === dock.zoneNumber);
              return (
                <div
                  key={dock.dockId}
                  className="flex flex-col items-start select-none transition-all duration-300"
                >
                  {/* 1) 码头精简主体条：只留编号、名称和当前占用情况 */}
                  <div
                    className="rounded-full bg-[#061833]/95 border px-3 py-1 text-xs flex items-center gap-2 shadow-[0_4px_16px_rgba(0,0,0,0.85)] backdrop-blur-md"
                    style={{
                      borderColor: dock.borderColor,
                      boxShadow: `0 0 14px ${dock.glowColor}`
                    }}
                  >
                    {/* 编号 */}
                    <span
                      className="w-5 h-5 rounded-full flex items-center justify-center font-bold font-mono text-[11px] text-white shrink-0 shadow"
                      style={{ backgroundColor: dock.borderColor }}
                    >
                      {dock.zoneNumber}
                    </span>

                    {/* 名称 */}
                    <span className="font-bold text-white text-xs">{dock.dockName}</span>

                    {/* 当前占用情况 */}
                    <span className="bg-[#00e676]/20 text-[#00e676] text-[10px] px-2 py-0.5 rounded-full border border-[#00e676]/40 font-bold font-mono">
                      {dock.currentCount}/{dock.maxCapacity}艘
                    </span>
                  </div>

                  {/* 2) 造船项目与码头信息条缩进跟进显示 */}
                  {zoneShips.length > 0 && (
                    <div className="ml-3.5 pl-2.5 border-l-2 border-dashed border-[#8ab4f8]/40 mt-1 flex flex-col gap-1.5">
                      {zoneShips.map((ship) => {
                        const isSelected = viewScope === 'project' && currentProject.id === ship.projectId;
                        return (
                          <div
                            key={ship.projectId}
                            className={`bg-[#061833]/92 border hover:border-[#00d2ff] rounded-xl px-2.5 py-1.5 text-xs backdrop-blur-md shadow-[0_4px_16px_rgba(0,0,0,0.7)] flex items-center gap-2 cursor-pointer transition-all hover:scale-[1.02] ${isSelected ? 'ring-2 ring-[#00d2ff] bg-[#0c2e5a]' : ''
                              }`}
                            style={{ borderColor: isSelected ? '#00d2ff' : `${ship.badgeColor}88` }}
                            onClick={(e) => {
                              e.stopPropagation();
                              if (ship.isTugboat) {
                                const targetProj = projectListConfig.find(p => p.id === 'PRJ-2026-PCTC05');
                                if (targetProj) {
                                  setSelectedProjectId(targetProj.id);
                                  setViewScope('project');
                                }
                                return;
                              }
                              const existProj = projectListConfig.find(p => p.id === ship.projectId);
                              if (existProj) {
                                setSelectedProjectId(ship.projectId);
                                setViewScope('project');
                              }
                            }}
                            title="点击查看项目详情"
                          >
                            <Ship className="w-3.5 h-3.5 text-[#00e5ff] shrink-0" />
                            <span className="font-bold text-white text-xs truncate max-w-[165px]">{ship.name}</span>
                            <span className="text-[#00e676] font-mono font-bold text-[10px] whitespace-nowrap">
                              {ship.progress}% ({ship.phase})
                            </span>
                            <span className="text-gray-300 font-mono text-[10px] whitespace-nowrap">
                              {ship.workers}人在岗
                            </span>
                            {isSelected && (
                              <span className="text-[9px] px-1.5 py-0.2 rounded bg-[#00d2ff]/20 text-[#00d2ff] border border-[#00d2ff]/40 font-medium">
                                当前孪生
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* 📋 4. 点击电子围栏弹出的详情卡片 (避让顶部 3D视角切换栏 与 左侧图层面板，置于右侧安全空域) */}
        {selectedFenceDetail && (
          <div
            onClick={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
            className="fixed top-[clamp(148px,18vh,188px)] w-[min(336px,calc(100vw-48px))] max-h-[calc(100vh-310px)] overflow-y-auto bg-[#061833]/96 border backdrop-blur-xl rounded-2xl p-4 shadow-[0_8px_32px_rgba(0,0,0,0.85)] z-[65] animate-fadeIn pointer-events-auto transition-all duration-300"
            style={{
              right: isPanelsVisible ? 'calc(var(--hud-col-w, 330px) + clamp(20px, 2vw, 34px))' : '24px',
              borderColor: selectedFenceDetail.strokeColor,
              boxShadow: `0 0 28px ${selectedFenceDetail.strokeColor}55`,
            }}
          >
            {/* 标题栏 (名称标题) */}
            <div className="flex items-center justify-between border-b border-[#1f4a7c]/80 pb-2.5 mb-3">
              <div className="flex items-center gap-2.5">
                <div
                  className="w-8 h-8 rounded-xl flex items-center justify-center border shrink-0"
                  style={{
                    backgroundColor: `${selectedFenceDetail.strokeColor}22`,
                    borderColor: selectedFenceDetail.strokeColor,
                    color: selectedFenceDetail.strokeColor
                  }}
                >
                  <Shield className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h4 className="text-sm font-bold text-white leading-tight truncate">{selectedFenceDetail.name}</h4>
                  <span className="text-[10px] text-[#8ab4f8] font-mono">{selectedFenceDetail.code}</span>
                </div>
              </div>
              <button
                onClick={() => setSelectedFenceDetail(null)}
                className="text-[#8ab4f8] hover:text-white p-1 rounded-full hover:bg-white/10 cursor-pointer shrink-0 ml-1"
                title="关闭"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* 精简详情主体 */}
            <div className="space-y-2 text-xs">
              {/* 所属项目 */}
              <div className="flex justify-between items-center bg-[#092244]/60 px-3 py-2 rounded-xl border border-[#19426f]/60">
                <span className="text-[#8ab4f8] shrink-0 mr-2">所属项目</span>
                <span className="font-semibold text-white truncate max-w-[180px]">
                  {selectedFenceDetail.scopeType === 'yard' ? '全域厂区综合项目' : (selectedFenceDetail.projectName || '造船项目专属区')}
                </span>
              </div>

              {/* 围栏类型 */}
              <div className="flex justify-between items-center bg-[#092244]/60 px-3 py-2 rounded-xl border border-[#19426f]/60">
                <span className="text-[#8ab4f8] shrink-0 mr-2">围栏类型</span>
                <span className="font-medium text-[#00e5ff] truncate max-w-[180px]">
                  {selectedFenceDetail.type === 'dock' ? '深水舾装码头水域围栏' :
                    selectedFenceDetail.type === 'crane' ? '起重吊装防碰警戒围栏' :
                      selectedFenceDetail.type === 'assembly' ? '钢材切割下料作业围栏' :
                        selectedFenceDetail.type === 'hull' ? '船台分段合拢警戒围栏' :
                          selectedFenceDetail.name.includes('受限') || selectedFenceDetail.name.includes('密闭') ? '受限空间安全管控围栏' :
                            selectedFenceDetail.name.includes('动火') ? '特级动火作业监控围栏' :
                              selectedFenceDetail.name.includes('高空') || selectedFenceDetail.name.includes('防坠') ? '高空防坠安全管控围栏' :
                                '生产安全立体电子围栏'}
                </span>
              </div>

              {/* 创建时间 */}
              <div className="flex justify-between items-center bg-[#092244]/60 px-3 py-2 rounded-xl border border-[#19426f]/60">
                <span className="text-[#8ab4f8] shrink-0 mr-2">创建时间</span>
                <span className="font-mono text-[#e2f1ff] text-[11px]">
                  2026-03-12 09:00:00
                </span>
              </div>

              {/* 电子围栏关联布设设备 (保留) */}
              {selectedFenceDetail.devices && selectedFenceDetail.devices.length > 0 && (
                <div className="mt-3 pt-2.5 border-t border-[#1f4a7c]/60">
                  <div className="flex items-center justify-between text-[11px] text-[#8ab4f8] mb-2">
                    <span className="font-medium">电子围栏关联布设设备 ({selectedFenceDetail.devices.length}):</span>
                    <span className="text-[#00e676] text-[10px] bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/30">在线运行中</span>
                  </div>
                  <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                    {selectedFenceDetail.devices.map((dev) => (
                      <div key={dev.id} className="flex items-center justify-between bg-[#092244]/90 px-3 py-2 rounded-xl border border-[#19426f] text-xs">
                        <div className="flex items-center gap-1.5 truncate mr-2">
                          <Radio className="w-3 h-3 text-[#00e5ff] shrink-0" />
                          <span className="text-white font-mono truncate">{dev.name}</span>
                        </div>
                        <span className="text-[#00e5ff] text-[10px] shrink-0 px-2 py-0.5 rounded bg-[#00e5ff]/10 border border-[#00e5ff]/30 font-medium">
                          {dev.type}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* 📱👤👥 5-7. 实时跟随 3D 人员/设备锚点的冒泡信息卡片容器 (60fps 投影跟随) */}
        <div
          ref={popupAnchorRef}
          onClick={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
          className="fixed left-0 top-0 z-[70] select-none will-change-transform"
          style={{ opacity: 0, pointerEvents: 'none' }}
        >
          {/* 📱 5. 点击空间设备弹出的冒泡参数卡片 (靠近元件位置显示，点击实现开关) */}
          {selectedDeviceDetail && (() => {
            const resolvedDevicePhoto = resolveSpatialPhysicalImageUrl({
              category: selectedDeviceDetail.category,
              id: selectedDeviceDetail.id,
              code: selectedDeviceDetail.code,
              name: selectedDeviceDetail.name,
              imageUrl: selectedDeviceDetail.imageUrl,
            });

            return (
            <div className="animate-fadeIn pointer-events-auto">
              <div className={`${resolvedDevicePhoto ? 'w-[420px] max-w-[92vw]' : 'w-80'} bg-[#061833]/95 border border-[#00e5ff] backdrop-blur-xl rounded-2xl p-3.5 shadow-[0_8px_32px_rgba(0,0,0,0.85),0_0_24px_rgba(0,229,255,0.35)] relative text-[#e2f1ff]`}>
                {/* 向下指向的冒泡小小三角 */}
                <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 w-3.5 h-3.5 bg-[#061833] border-r border-b border-[#00e5ff] rotate-45"></div>

                <div className="flex items-center justify-between border-b border-[#1f4a7c]/80 pb-2 mb-2.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <div
                      className="w-7 h-7 rounded-lg flex items-center justify-center border shrink-0"
                      style={{
                        backgroundColor: `${selectedDeviceDetail.coverageColor}22`,
                        borderColor: selectedDeviceDetail.coverageColor,
                        color: selectedDeviceDetail.coverageColor
                      }}
                    >
                      {selectedDeviceDetail.category === 'main_station' && <Radio className="w-4 h-4" />}
                      {selectedDeviceDetail.category === 'gas_detector' && <Wind className="w-4 h-4" />}
                      {selectedDeviceDetail.category === 'alarm' && <Volume2 className="w-4 h-4" />}
                      {selectedDeviceDetail.category === 'camera' && <Camera className="w-4 h-4" />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <h4 className="text-xs font-bold text-white leading-none truncate">{selectedDeviceDetail.name}</h4>
                        <span className="text-[9px] px-1.5 py-0.2 rounded-full font-bold bg-[#00e676]/15 text-[#00e676] border border-[#00e676]/40 flex items-center gap-1 shrink-0">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#00e676] animate-pulse"></span>
                          在线
                        </span>
                      </div>
                      <span className="text-[10px] text-[#8ab4f8] font-mono block mt-0.5">{selectedDeviceDetail.code} · {selectedDeviceDetail.categoryLabel}</span>
                    </div>
                  </div>
                  <button
                    onClick={() => setSelectedDeviceDetail(null)}
                    className="text-[#8ab4f8] hover:text-white p-1 rounded-full hover:bg-white/10 cursor-pointer shrink-0 ml-1"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className={resolvedDevicePhoto ? 'flex items-stretch gap-3' : ''}>
                  <div className="flex-1 min-w-0 flex flex-col justify-between gap-2 text-[11px]">
                    <div className="space-y-1.5">
                      <div className="flex justify-between items-center gap-2">
                        <span className="text-[#8ab4f8] shrink-0">安装物理位置:</span>
                        <span className="text-white font-medium truncate text-right" title={selectedDeviceDetail.location}>{selectedDeviceDetail.location}</span>
                      </div>
                      <div className="flex justify-between items-center gap-2">
                        <span className="text-[#8ab4f8] shrink-0">覆盖指标:</span>
                        <span className="font-mono text-[#00e5ff] font-bold truncate text-right">{selectedDeviceDetail.power || `R: ${selectedDeviceDetail.coverageRadius}m 范围`}</span>
                      </div>
                      <div className="flex justify-between items-center gap-2">
                        <span className="text-[#8ab4f8] shrink-0">电池/供电:</span>
                        <span className="font-mono text-[#00e676] truncate text-right">{selectedDeviceDetail.battery}</span>
                      </div>
                    </div>
                    {selectedDeviceDetail.valueText && (
                      <div className="pt-1.5 border-t border-[#1f4a7c]/60 bg-[#092244]/70 p-2 rounded-lg">
                        <div className="text-[10px] text-[#8ab4f8]">实时监测/负载信息:</div>
                        <div className="text-xs font-mono font-bold text-white mt-0.5 leading-snug">{selectedDeviceDetail.valueText}</div>
                      </div>
                    )}
                  </div>

                  {/* 右侧设备实物图片展示区（悬停显示/隐藏放大图，点击固定显示且需手动关闭） */}
                  {resolvedDevicePhoto && (
                    <div className="w-32 shrink-0 rounded-xl bg-[#092244]/85 border border-[#1f4a7c] p-1.5 flex flex-col">
                      <div className="flex items-center justify-between text-[10px] text-[#00e5ff] mb-1 px-0.5 shrink-0">
                        <span className="flex items-center gap-1 font-medium">
                          <ImageIcon className="w-3 h-3" />
                          <span>设备实物图</span>
                        </span>
                        <ZoomIn className="w-3 h-3 text-[#8ab4f8]" />
                      </div>
                      <div
                        role="button"
                        tabIndex={0}
                        title="悬停预览放大图，点击固定显示"
                        onMouseEnter={() => {
                          setDevicePhotoPreview((prev) => {
                            if (prev?.pinned) return prev;
                            return {
                              src: resolvedDevicePhoto,
                              name: selectedDeviceDetail.name,
                              code: selectedDeviceDetail.code,
                              categoryLabel: selectedDeviceDetail.categoryLabel,
                              location: selectedDeviceDetail.location,
                              pinned: false,
                            };
                          });
                        }}
                        onMouseLeave={() => {
                          setDevicePhotoPreview((prev) => (prev?.pinned ? prev : null));
                        }}
                        onClick={(e) => {
                          e.stopPropagation();
                          setDevicePhotoPreview({
                            src: resolvedDevicePhoto,
                            name: selectedDeviceDetail.name,
                            code: selectedDeviceDetail.code,
                            categoryLabel: selectedDeviceDetail.categoryLabel,
                            location: selectedDeviceDetail.location,
                            pinned: true,
                          });
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            e.stopPropagation();
                            setDevicePhotoPreview({
                              src: resolvedDevicePhoto,
                              name: selectedDeviceDetail.name,
                              code: selectedDeviceDetail.code,
                              categoryLabel: selectedDeviceDetail.categoryLabel,
                              location: selectedDeviceDetail.location,
                              pinned: true,
                            });
                          }
                        }}
                        className={`relative group/photo flex-1 min-h-[116px] w-full rounded-lg bg-white/95 border p-1.5 flex items-center justify-center overflow-hidden shadow-inner cursor-zoom-in transition-all ${
                          devicePhotoPreview?.pinned && devicePhotoPreview.src === resolvedDevicePhoto
                            ? 'border-[#00e5ff] ring-2 ring-[#00e5ff]/60 shadow-[0_0_12px_rgba(0,229,255,0.45)]'
                            : 'border-[#00e5ff]/25 hover:border-[#00e5ff] hover:shadow-[0_0_10px_rgba(0,229,255,0.35)]'
                        }`}
                      >
                        <img
                          src={resolvedDevicePhoto}
                          alt={selectedDeviceDetail.name}
                          className="max-h-full max-w-full object-contain transition-transform duration-200 group-hover/photo:scale-105"
                        />
                        <div className="absolute inset-x-0 bottom-0 bg-[#061833]/80 text-[#00e5ff] text-[9px] text-center py-0.5 opacity-0 group-hover/photo:opacity-100 transition-opacity pointer-events-none">
                          {devicePhotoPreview?.pinned && devicePhotoPreview.src === resolvedDevicePhoto
                            ? '已固定放大'
                            : '点击固定大图'}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
            );
          })()}

          {/* 👤 6. 点击人员头像弹出的冒泡定位卡片 (靠近元件位置显示，无蒙层，点击实现开关) */}
          {selectedWorkerDetail && (
            <div className="animate-fadeIn pointer-events-auto">
              <div className="w-80 bg-[#061833]/95 border-2 border-[#00e676] rounded-2xl p-3.5 shadow-[0_8px_32px_rgba(0,0,0,0.85),0_0_24px_rgba(0,230,118,0.35)] backdrop-blur-xl relative text-[#e2f1ff]">
                {/* 向下指向的冒泡小三角 */}
                <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 w-3.5 h-3.5 bg-[#061833] border-r border-b border-[#00e676] rotate-45"></div>

                {/* 标题栏 */}
                <div className="flex items-center justify-between border-b border-[#1f4a7c] pb-2 mb-2.5">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg bg-[#00e676]/20 border border-[#00e676] flex items-center justify-center text-[#00e676] shrink-0">
                      <User className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-xs font-bold text-white leading-none flex items-center gap-1.5">
                        <span>{selectedWorkerDetail.name}</span>
                        <span className={`text-[9px] px-1.5 py-0.2 rounded font-bold border ${selectedWorkerDetail.status === 'alarm' || selectedWorkerDetail.status === '告警'
                          ? 'bg-red-500/20 text-red-400 border-red-500/40 animate-pulse'
                          : 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40'
                          }`}>
                          {selectedWorkerDetail.status === 'alarm' || selectedWorkerDetail.status === '告警' ? '🔴 告警' : '🟢 在岗'}
                        </span>
                      </h3>
                      <p className="text-[10px] text-[#8ab4f8] mt-0.5 font-mono">
                        工号: {selectedWorkerDetail.id} · {selectedWorkerDetail.role}
                      </p>
                    </div>
                  </div>

                  <button
                    onClick={() => setSelectedWorkerDetail(null)}
                    className="text-[#8ab4f8] hover:text-white p-1 rounded-full hover:bg-white/10 transition-colors cursor-pointer shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* 内容 */}
                <div className="space-y-1.5 text-[11px]">
                  <div className="flex justify-between items-center">
                    <span className="text-[#8ab4f8]">班组组织:</span>
                    <span className="text-white font-medium">{selectedWorkerDetail.company || '造船施工一部'}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-[#8ab4f8]">联系电话:</span>
                    <span className="text-white font-mono">{selectedWorkerDetail.phone || '138-1234-5678'}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-[#8ab4f8] flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-[#00e5ff]" />
                      当前位置:
                    </span>
                    <span className="font-bold text-[#00e5ff] truncate max-w-[170px]">{selectedWorkerDetail.location}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-[#8ab4f8]">关联基站:</span>
                    <span className="text-white font-mono text-[10px]">{selectedWorkerDetail.baseStation || `${selectedWorkerDetail.location.split(' ')[0] || '厂区'}主基站`}</span>
                  </div>
                  <div className="flex justify-between items-center pt-1 border-t border-[#1f4a7c]/60 text-[10px]">
                    <span className="text-[#8ab4f8]">终端电量: <strong className="text-[#00e676] font-mono">{selectedWorkerDetail.battery || '95%'}</strong></span>
                    <span className="text-[#8ab4f8] flex items-center gap-1">
                      <Wifi className="w-3 h-3 text-[#00e5ff]" />
                      <strong className="text-[#00e5ff] font-mono">{selectedWorkerDetail.signalPower || '-64 dBm'}</strong>
                    </span>
                  </div>
                </div>

                {/* 轨迹回放（展厅展示模式下不提供跳离驾驶舱入口） */}
                {!exhibitionMode && (
                  <div className="mt-2.5 pt-2 border-t border-[#1f4a7c]">
                    <button
                      onClick={() => {
                        const personId = selectedWorkerDetail.workerRef?.personId || 'EMP-001';
                        if (onNavigate) {
                          onNavigate('personnel_track', { personId, autoPlay: true, fromDashboard: true });
                        } else {
                          setAlarmNoticeToast(`已调取【${selectedWorkerDetail.name}】今日作业行动轨迹`);
                          setTimeout(() => setAlarmNoticeToast(null), 3000);
                        }
                      }}
                      className="w-full py-1.5 rounded-xl bg-cyan-600/30 hover:bg-cyan-600/50 border border-cyan-400 text-xs font-bold text-[#00e5ff] transition-all cursor-pointer flex items-center justify-center gap-1.5 shadow-[0_0_12px_rgba(0,229,255,0.2)]"
                    >
                      <Crosshair className="w-3.5 h-3.5 text-[#00e5ff]" />
                      <span>查看轨迹回放</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 👥 7. 点击重叠人员聚焦位弹出的重叠人员列表浮窗 */}
          {selectedWorkerCluster && (
            <div className="animate-fadeIn pointer-events-auto">
              <div className="w-88 bg-[#061833]/95 border-2 border-cyan-400 rounded-2xl p-4 shadow-[0_8px_32px_rgba(0,0,0,0.85),0_0_24px_rgba(0,210,255,0.35)] backdrop-blur-xl relative text-[#e2f1ff]">
                {/* 向下指向的冒泡小三角 */}
                <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 w-3.5 h-3.5 bg-[#061833] border-r border-b border-cyan-400 rotate-45"></div>

                {/* 标题栏 */}
                <div className="flex items-center justify-between border-b border-[#1f4a7c] pb-2.5 mb-3">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg bg-cyan-500/20 border border-cyan-400 flex items-center justify-center text-cyan-400 shrink-0">
                      <Users className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-xs font-bold text-white leading-none flex items-center gap-1.5">
                        <span>同位聚焦人员列表</span>
                        <span className="text-[10px] bg-cyan-950 text-cyan-300 border border-cyan-700/60 px-1.5 py-0.2 rounded-full font-mono font-bold">
                          {selectedWorkerCluster.workers.length} 人
                        </span>
                      </h3>
                      <p className="text-[10px] text-cyan-300/80 mt-0.5 flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-cyan-400" />
                        <span>{selectedWorkerCluster.area}</span>
                      </p>
                    </div>
                  </div>

                  <button
                    onClick={() => setSelectedWorkerCluster(null)}
                    className="text-slate-400 hover:text-white p-1 rounded-full hover:bg-white/10 transition-colors cursor-pointer shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* 重叠人员列表卡片 */}
                <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                  {selectedWorkerCluster.workers.map((worker) => (
                    <div
                      key={worker.id}
                      className="p-2.5 rounded-xl bg-[#0a2347]/70 border border-cyan-500/30 hover:border-cyan-400 hover:bg-[#0e2f5e]/90 transition-all flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {/* 头像 */}
                        <div className={`w-8 h-8 rounded-full ${worker.avatarBg || 'bg-blue-600'} text-white font-bold text-xs flex items-center justify-center shrink-0 border border-white/40 shadow-sm`}>
                          {worker.name.slice(0, 1)}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-bold text-white truncate">{worker.name}</span>
                            <span className="text-[10px] font-mono text-cyan-300 bg-cyan-950/60 px-1.5 py-0.2 rounded border border-cyan-800/40">
                              {worker.role}
                            </span>
                          </div>
                          <p className="text-[10px] text-slate-400 font-mono mt-0.5 truncate">
                            状态: <span className="text-emerald-400 font-semibold">{worker.status}</span> · 工号: {worker.id}
                          </p>
                        </div>
                      </div>

                      {/* 点击查看轨迹跳转按钮（展厅模式下隐藏） */}
                      {!exhibitionMode && (
                        <button
                          onClick={() => {
                            const personId = worker.personId || 'EMP-001';
                            if (onNavigate) {
                              onNavigate('personnel_track', { personId, autoPlay: true, fromDashboard: true });
                            } else {
                              setAlarmNoticeToast(`跳转查看【${worker.name}】定位轨迹`);
                              setTimeout(() => setAlarmNoticeToast(null), 3000);
                            }
                          }}
                          className="px-2.5 py-1 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/40 border border-cyan-400 text-[11px] font-bold text-cyan-300 transition-all cursor-pointer flex items-center gap-1 shrink-0 whitespace-nowrap hover:shadow-[0_0_10px_rgba(0,210,255,0.4)]"
                          title="点击跳转到人员定位页面并自动播放历史轨迹"
                        >
                          <Crosshair className="w-3 h-3 text-cyan-300" />
                          <span>查看轨迹</span>
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* 🚢 8. 搜索船只或选中船只弹出的冒泡定位详情卡片 */}
        {selectedShipDetail && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute z-50 animate-fadeIn pointer-events-auto transition-all duration-200 select-none"
            style={{
              top: selectedShipDetail.top || '38%',
              left: selectedShipDetail.left || '50%',
              transform: 'translate(-50%, -100%)',
              marginTop: '-18px'
            }}
          >
            <div className="w-80 bg-[#061833]/95 border border-[#00e5ff] backdrop-blur-xl rounded-2xl p-3.5 shadow-[0_8px_32px_rgba(0,0,0,0.85),0_0_24px_rgba(0,229,255,0.35)] relative text-[#e2f1ff]">
              {/* 向下指向的冒泡小三角 */}
              <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 w-3.5 h-3.5 bg-[#061833] border-r border-b border-[#00e5ff] rotate-45"></div>

              {/* 标题栏 */}
              <div className="flex items-center justify-between border-b border-[#1f4a7c]/80 pb-2 mb-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-7 h-7 rounded-lg bg-[#00e5ff]/20 border border-[#00e5ff] flex items-center justify-center text-[#00e5ff] shrink-0">
                    <Ship className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <h4 className="text-xs font-bold text-white leading-none truncate">{selectedShipDetail.name}</h4>
                      <span className="text-[9px] px-1.5 py-0.2 rounded-full font-bold bg-[#00e676]/15 text-[#00e676] border border-[#00e676]/40 flex items-center gap-1 shrink-0">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#00e676] animate-pulse"></span>
                        在建
                      </span>
                    </div>
                    <span className="text-[10px] text-[#8ab4f8] font-mono block mt-0.5">
                      {selectedShipDetail.shipType} · {selectedShipDetail.hullNumber || selectedShipDetail.id}
                    </span>
                  </div>
                </div>
                <button
                  onClick={() => setSelectedShipDetail(null)}
                  className="text-[#8ab4f8] hover:text-white p-1 rounded-full hover:bg-white/10 cursor-pointer shrink-0 ml-1"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* 船只建造与状态概览 */}
              <div className="space-y-1.5 text-[11px]">
                <div className="flex justify-between items-center bg-[#092244]/70 px-2.5 py-1.5 rounded-lg border border-[#19426f]/60">
                  <span className="text-[#8ab4f8]">建造阶段 / 进度:</span>
                  <div className="flex items-center gap-2">
                    <span className="text-[#00e676] font-bold">{selectedShipDetail.phase}</span>
                    <span className="text-[#00e5ff] font-mono font-bold">{selectedShipDetail.progress}%</span>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-1.5 pt-1">
                  <div className="bg-[#092244]/60 rounded-lg p-1.5 border border-[#19426f]/40 text-center">
                    <div className="text-[10px] text-[#8ab4f8]">在岗工人</div>
                    <div className="text-xs font-mono font-bold text-[#00d2ff] mt-0.5">{selectedShipDetail.totalPersonnel}人</div>
                  </div>
                  <div className="bg-[#092244]/60 rounded-lg p-1.5 border border-[#19426f]/40 text-center">
                    <div className="text-[10px] text-[#8ab4f8]">在线设备</div>
                    <div className="text-xs font-mono font-bold text-[#00e676] mt-0.5">{selectedShipDetail.deviceCount || 48}台</div>
                  </div>
                  <div className="bg-[#092244]/60 rounded-lg p-1.5 border border-[#19426f]/40 text-center">
                    <div className="text-[10px] text-[#8ab4f8]">告警事件</div>
                    <div className="text-xs font-mono font-bold text-[#ff1744] mt-0.5">{selectedShipDetail.alarmCount || 0}起</div>
                  </div>
                </div>

                {selectedShipDetail.client && (
                  <div className="flex justify-between items-center text-[10px] pt-1">
                    <span className="text-[#8ab4f8]">委托客户:</span>
                    <span className="text-white font-medium truncate max-w-[170px]">{selectedShipDetail.client}</span>
                  </div>
                )}
              </div>

              {/* 底部操作栏 */}
              <div className="mt-2.5 pt-2 border-t border-[#1f4a7c]/60 flex items-center justify-between">
                <span className="text-[10px] text-[#8ab4f8]">
                  {viewScope === 'yard' ? '全景锚定泊位' : '当前全船3D孪生'}
                </span>
                <button
                  onClick={() => {
                    setSelectedProjectId(selectedShipDetail.id);
                    setViewScope('project');
                    setSelectedShipDetail(null);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-500 hover:to-cyan-500 text-white font-bold text-xs shadow-[0_0_10px_rgba(0,210,255,0.4)] cursor-pointer"
                >
                  进入该船3D孪生
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 🚨 告警明显提示窗 (触发告警时弹出) */}
        {activeAlarmModalData && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-lg flex items-center justify-center p-4 animate-fadeIn pointer-events-auto select-none"
          >
            <div className="w-full max-w-lg bg-[#0b121e]/95 border-2 border-red-500 rounded-3xl p-6 shadow-[0_0_60px_rgba(239,68,68,0.7)] relative backdrop-blur-2xl text-white overflow-hidden">

              {/* 警示斜纹装饰 */}
              <div className="absolute top-0 left-0 right-0 h-2 bg.repeating-linear-gradient(45deg,#ef4444,#ef4444_12px,#1e293b_12px,#1e293b_24px)]"></div>
              <div className="absolute -top-20 -right-20 w-56 h-56 bg-red-600/20 rounded-full blur-3xl pointer-events-none animate-pulse"></div>

              {/* 标题 */}
              <div className="flex items-start justify-between border-b border-red-500/40 pb-4 mb-4 mt-1">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-red-500/20 border-2 border-red-500 flex items-center justify-center text-red-500 shadow-[0_0_20px_rgba(239,68,68,0.8)] animate-bounce shrink-0">
                    <ShieldAlert className="w-7 h-7" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-lg font-extrabold tracking-wider text-red-400 drop-shadow-[0_0_10px_rgba(239,68,68,0.8)]">
                        紧急安全告警提示
                      </h2>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-500 text-white animate-pulse">
                        HIGH-RISK ALARM
                      </span>
                    </div>
                    <p className="text-xs text-red-300/80 mt-0.5">
                      感知网络检测到现场触发重大安防风险，请立即进行处置与对讲！
                    </p>
                  </div>
                </div>

                <button
                  onClick={() => setActiveAlarmModalData(null)}
                  className="text-slate-400 hover:text-white p-1.5 rounded-full hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* 内容详情 */}
              <div className="space-y-3">

                {/* 告警事件 */}
                <div className="bg-red-950/40 border border-red-500/50 p-3.5 rounded-2xl">
                  <div className="text-xs text-red-300 font-medium">违规告警原因:</div>
                  <div className="text-base font-bold text-white mt-1 flex items-center gap-2">
                    <Flame className="w-5 h-5 text-amber-400 shrink-0 animate-pulse" />
                    <span className="text-amber-300">{activeAlarmModalData.reason}</span>
                  </div>
                </div>

                {/* 信息网格 */}
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="bg-[#09182d] p-3 rounded-xl border border-[#173863]">
                    <div className="text-slate-400 text-[11px]">告警人员</div>
                    <div className="text-white font-bold text-sm mt-0.5 flex items-center gap-1.5">
                      <User className="w-4 h-4 text-[#00d2ff]" />
                      <span>{activeAlarmModalData.name}</span>
                      <span className="text-[10px] text-slate-400 font-normal">({activeAlarmModalData.role})</span>
                    </div>
                  </div>

                  <div className="bg-[#09182d] p-3 rounded-xl border border-[#173863]">
                    <div className="text-slate-400 text-[11px]">触发时间</div>
                    <div className="text-[#00e5ff] font-mono font-bold text-sm mt-0.5 flex items-center gap-1.5">
                      <Clock className="w-4 h-4 text-[#00e5ff]" />
                      <span>{activeAlarmModalData.time}</span>
                    </div>
                  </div>

                  <div className="bg-[#09182d] p-3 rounded-xl border border-[#173863]">
                    <div className="text-slate-400 text-[11px]">触发位置舱段</div>
                    <div className="text-amber-200 font-bold mt-0.5 flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span className="truncate">{activeAlarmModalData.location}</span>
                    </div>
                  </div>

                  <div className="bg-[#09182d] p-3 rounded-xl border border-[#173863]">
                    <div className="text-slate-400 text-[11px]">所属造船项目</div>
                    <div className="text-white font-medium mt-0.5 truncate">
                      {activeAlarmModalData.projectName || currentProject.name}
                    </div>
                  </div>
                </div>

                {/* 传感器环境与设备 */}
                <div className="bg-[#09182d] p-3 rounded-xl border border-[#173863] space-y-1.5 text-xs">
                  <div className="flex justify-between items-center">
                    <span className="text-slate-400">气体监测传感器读数:</span>
                    <span className="font-mono font-bold text-red-400">
                      {activeAlarmModalData.gasReading || '氧气 18.2% (偏低警告) | 可燃气 0%'}
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-400">现场联动设备:</span>
                    <span className="text-[#00e5ff] font-medium">
                      {activeAlarmModalData.deviceLinked || 'LNG-GAS-01 气体检测仪 & 声光报警器'}
                    </span>
                  </div>
                </div>

              </div>

              {/* 处置按钮 */}
              <div className="flex items-center gap-2 mt-5 pt-4 border-t border-slate-700/80">
                <button
                  onClick={() => {
                    setAlarmNoticeToast(`已对区域【${activeAlarmModalData.location}】发出高音广播避险对讲！`);
                    setTimeout(() => setAlarmNoticeToast(null), 3500);
                  }}
                  className="flex-1 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500 text-xs font-bold text-amber-300 transition-all cursor-pointer flex items-center justify-center gap-1.5 shadow-[0_0_15px_rgba(245,158,11,0.2)]"
                >
                  <Volume2 className="w-4 h-4" />
                  <span>现场紧急广播</span>
                </button>

                <button
                  onClick={() => {
                    const stored = getStoredAlarmRecords();
                    const matched = stored.some(r => r.id === activeAlarmModalData.id);
                    if (matched) {
                      const nowStr = new Date().toISOString().replace('T', ' ').substring(0, 19);
                      const updated = stored.map(r =>
                        r.id === activeAlarmModalData.id
                          ? { ...r, processStatus: 'closed' as const, isRealtime: false, handler: '驾驶舱值班指挥员', correctiveActions: '已在三维驾驶舱确认处置并归档解除', closedTime: r.closedTime || nowStr }
                          : r
                      );
                      saveStoredAlarmRecords(updated);
                    }
                    setAlarmNoticeToast(`告警【${activeAlarmModalData.reason}】已确认处置并同步归档。`);
                    setActiveAlarmModalData(null);
                    setTimeout(() => setAlarmNoticeToast(null), 3500);
                  }}
                  className="flex-1 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-xs font-bold text-white transition-all cursor-pointer flex items-center justify-center gap-1.5 shadow-[0_0_20px_rgba(239,68,68,0.5)]"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>确认并清除告警</span>
                </button>

                {!exhibitionMode && onNavigate && (
                  <button
                    onClick={() => {
                      const stored = getStoredAlarmRecords();
                      const cleanName = activeAlarmModalData.name || '';
                      const matchedRec = stored.find(
                        (r) =>
                          r.id === activeAlarmModalData.id ||
                          r.targetPerson === cleanName ||
                          r.deviceName === cleanName ||
                          r.deviceCode === cleanName ||
                          r.policyName === activeAlarmModalData.reason
                      );
                      const targetFilterId = matchedRec ? matchedRec.id : activeAlarmModalData.id;
                      if (!matchedRec) {
                        const now = new Date();
                        const dateStr = now.toISOString().slice(0, 10);
                        const triggerTime = `${dateStr} ${activeAlarmModalData.time || '10:00'}:00`;
                        const mappedLevel = (activeAlarmModalData.dangerLevel === 'high' ? '高' : activeAlarmModalData.dangerLevel === 'medium' ? '中' : '低') as '高' | '中' | '低';
                        const syncedRecord = {
                          id: activeAlarmModalData.id,
                          policyId: 9001,
                          policyName: activeAlarmModalData.reason,
                          policyType: activeAlarmModalData.categoryLabel || (activeAlarmModalData.category === 'environment' ? '气体告警' : '人员违规'),
                          policyVersion: 'V1',
                          projectName: activeAlarmModalData.projectName || (viewScope === 'yard' ? '厂区范围内' : currentProject.name),
                          projectType: viewScope === 'yard' ? ('none' as const) : ('shipbuilding' as const),
                          areaType: '作业面',
                          areaName: activeAlarmModalData.location,
                          areaConditions: [{ type: '作业面', relation: '包含', target: activeAlarmModalData.location }],
                          targetPerson: activeAlarmModalData.category === 'person' ? cleanName : '-',
                          personId: activeAlarmModalData.workerId || 'DASH-SYS',
                          personRole: activeAlarmModalData.role || '现场作业人员',
                          personDept: activeAlarmModalData.role || '现场作业组',
                          personConditions: [{ scope: '全部人员', relation: '属于', target: '全厂人员' }],
                          deviceName: activeAlarmModalData.deviceLinked || cleanName,
                          deviceCode: activeAlarmModalData.category === 'environment' ? cleanName : undefined,
                          deviceType: activeAlarmModalData.category === 'environment' ? '在线物联网传感探头' : '智能安全定位终端',
                          conditionDesc: activeAlarmModalData.gasReading || activeAlarmModalData.reason,
                          currentValue: activeAlarmModalData.gasReading || '超限告警',
                          thresholdValue: '安全基准上限',
                          initialLevel: mappedLevel,
                          currentLevel: mappedLevel,
                          currentNotifyTarget: '车间安全主任-林峰',
                          upgradeStatus: 'normal' as const,
                          upgradeCountdownSeconds: 300,
                          upgradePlans: [
                            { level: mappedLevel, target: '当班安全员', countdown: '5分钟', status: 'active' as const, triggeredAt: triggerTime },
                          ],
                          notifyWays: ['声光报警通知', '发送短信通知'],
                          soundLightStatus: 'active' as const,
                          smsNoticeCount: 1,
                          repeatInterval: '重复告警' as const,
                          effectivePeriod: '永久' as const,
                          triggerTime,
                          durationStr: '刚刚触发',
                          processStatus: activeAlarmModalData.status === 'resolved' ? ('closed' as const) : ('pending' as const),
                          isRealtime: activeAlarmModalData.status !== 'resolved',
                          handler: activeAlarmModalData.status === 'resolved' ? '驾驶舱已归档' : '待安全员接单签收',
                          workflowLogs: [
                            {
                              id: 'step-dash-1',
                              stepName: '驾驶舱实时监测同步',
                              operator: '智慧船厂三维监控平台',
                              role: '自动监测联动',
                              department: '安全监测中心',
                              time: triggerTime,
                              action: activeAlarmModalData.reason,
                              comment: activeAlarmModalData.gasReading || '由三维驾驶舱同步至告警处置台账',
                              status: 'completed' as const,
                            },
                          ],
                        };
                        saveStoredAlarmRecords([syncedRecord, ...stored]);
                      }
                      setActiveAlarmModalData(null);
                      onNavigate('alarm_records', { filterType: targetFilterId || 'pending' });
                    }}
                    className="px-3 py-2 rounded-xl bg-blue-600/30 hover:bg-blue-600/50 border border-blue-400 text-xs font-bold text-blue-200 transition-all cursor-pointer flex items-center justify-center gap-1 shrink-0"
                    title="跳转到告警处置台账查看完整工单详情"
                  >
                    <span>处置详情</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

            </div>
          </div>
        )}

        {/* 📋 当天实时告警信息全量列表弹窗 (点击更多时打开) */}
        {isAlarmListModalOpen && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xl flex items-center justify-center p-4 md:p-6 animate-fadeIn pointer-events-auto select-none"
          >
            <div className="w-full max-w-5xl h-[84vh] bg-[#071326]/98 border-2 border-red-500/70 rounded-3xl p-6 shadow-[0_0_70px_rgba(239,68,68,0.45)] relative backdrop-blur-2xl text-white flex flex-col overflow-hidden">

              {/* 顶部警示发光饰条 */}
              <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-transparent via-red-500 to-transparent"></div>
              <div className="absolute -top-24 -right-24 w-72 h-72 bg-red-600/15 rounded-full blur-3xl pointer-events-none"></div>

              {/* 1. 弹窗头部 */}
              <div className="flex items-start justify-between border-b border-[#1f4a7c]/80 pb-4 mb-4 shrink-0">
                <div className="flex items-center gap-3.5">
                  <div className="w-12 h-12 rounded-2xl bg-red-500/20 border-2 border-red-500 flex items-center justify-center text-red-400 shadow-[0_0_20px_rgba(239,68,68,0.5)] shrink-0">
                    <ShieldAlert className="w-6 h-6" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2.5">
                      <h2 className="text-xl font-black tracking-wide text-white flex items-center gap-2">
                        <span>今日实时告警信息台账</span>
                        <span className="text-xs px-2.5 py-0.5 rounded-full bg-red-500/30 border border-red-500/60 text-red-300 font-mono font-bold">
                          {viewScope === 'yard' ? '厂区全域综合感知' : `${currentProject.name} 专属告警`}
                        </span>
                      </h2>
                    </div>
                    <p className="text-xs text-[#8ab4f8] mt-1">
                      全天候汇聚人员不安全行为违章、密闭受限空间有害气体异常超标、高危防坠/防撞联动告警数据
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {!exhibitionMode && onNavigate && (
                    <button
                      onClick={() => {
                        setIsAlarmListModalOpen(false);
                        onNavigate('alarm_records', { filterType: 'pending' });
                      }}
                      className="px-3.5 py-1.5 rounded-xl bg-blue-600/30 hover:bg-blue-600/50 border border-blue-400 text-xs font-bold text-blue-100 transition-all cursor-pointer flex items-center gap-1.5"
                    >
                      <span>前往告警处置中心</span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    onClick={() => setIsAlarmListModalOpen(false)}
                    className="text-slate-400 hover:text-white p-2 rounded-full hover:bg-white/10 transition-colors cursor-pointer shrink-0"
                    title="关闭弹窗"
                  >
                    <X className="w-6 h-6" />
                  </button>
                </div>
              </div>

              {/* 2. 统计卡片条 */}
              <div className={`grid gap-2.5 mb-4 shrink-0 ${exhibitionMode ? 'grid-cols-2 md:grid-cols-4' : 'grid-cols-2 md:grid-cols-6'}`}>
                <div className="bg-[#0b2447]/80 border border-[#1f4a7c] p-2.5 rounded-2xl flex flex-col justify-between">
                  <div className="text-[11px] text-[#8ab4f8]">今日告警总量</div>
                  <div className="text-xl font-bold font-mono text-white mt-1">{todayAlertCount} <span className="text-xs text-[#8ab4f8] font-normal">起</span></div>
                </div>
                {!exhibitionMode && (
                  <div className="bg-red-950/40 border border-red-500/50 p-2.5 rounded-2xl flex flex-col justify-between">
                    <div className="text-[11px] text-red-300 flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-ping"></span>
                      <span>未处理告警数</span>
                    </div>
                    <div className="text-xl font-bold font-mono text-red-400 mt-1">
                      {unhandledAlertCount} <span className="text-xs text-red-300/80 font-normal">起</span>
                    </div>
                  </div>
                )}
                <div className="bg-emerald-950/30 border border-emerald-500/40 p-2.5 rounded-2xl flex flex-col justify-between">
                  <div className="text-[11px] text-emerald-300 flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                    <span>已处理告警数</span>
                  </div>
                  <div className="text-xl font-bold font-mono text-emerald-400 mt-1">
                    {handledAlertCount} <span className="text-xs text-emerald-300/80 font-normal">起</span>
                  </div>
                </div>
                {!exhibitionMode && (
                  <div className="bg-amber-950/30 border border-amber-500/40 p-2.5 rounded-2xl flex flex-col justify-between">
                    <div className="text-[11px] text-amber-300">处置响应中</div>
                    <div className="text-xl font-bold font-mono text-amber-400 mt-1">
                      {currentAlerts.filter(a => a.status === 'handling').length} <span className="text-xs text-amber-300/80 font-normal">起</span>
                    </div>
                  </div>
                )}
                <div className="bg-[#0b2447]/80 border border-cyan-500/40 p-2.5 rounded-2xl flex flex-col justify-between">
                  <div className="text-[11px] text-cyan-300 flex items-center gap-1">
                    <Wind className="w-3 h-3 text-cyan-400" />
                    <span>有害气体/环境</span>
                  </div>
                  <div className="text-xl font-bold font-mono text-cyan-400 mt-1">
                    {displayedSortedAlerts.filter(a => a.category === 'environment').length} <span className="text-xs text-cyan-300/80 font-normal">起</span>
                  </div>
                </div>
                <div className="bg-[#0b2447]/80 border border-indigo-500/40 p-2.5 rounded-2xl flex flex-col justify-between">
                  <div className="text-[11px] text-indigo-300 flex items-center gap-1">
                    <User className="w-3 h-3 text-indigo-400" />
                    <span>人员违规行为</span>
                  </div>
                  <div className="text-xl font-bold font-mono text-indigo-400 mt-1">
                    {displayedSortedAlerts.filter(a => a.category === 'person').length} <span className="text-xs text-indigo-300/80 font-normal">起</span>
                  </div>
                </div>
              </div>

              {/* 3. 告警分类筛选器 */}
              <div className="flex flex-wrap items-center justify-between gap-3 mb-3 shrink-0 bg-[#091b35]/70 p-2 rounded-2xl border border-[#1f4a7c]/60">
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setAlarmCategoryFilter('all')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${alarmCategoryFilter === 'all'
                      ? 'bg-gradient-to-r from-red-600 to-rose-600 text-white shadow-[0_0_12px_rgba(239,68,68,0.5)]'
                      : 'bg-[#0f2d57]/60 text-[#8ab4f8] hover:text-white hover:bg-[#153a6e]'
                      }`}
                  >
                    <Bell className="w-3.5 h-3.5" />
                    <span>全部告警 ({displayedSortedAlerts.length})</span>
                  </button>

                  <button
                    onClick={() => setAlarmCategoryFilter('environment')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${alarmCategoryFilter === 'environment'
                      ? 'bg-cyan-600 text-white shadow-[0_0_12px_rgba(6,182,212,0.5)] border border-cyan-400'
                      : 'bg-[#0f2d57]/60 text-[#8ab4f8] hover:text-white hover:bg-[#153a6e]'
                      }`}
                  >
                    <Wind className="w-3.5 h-3.5 text-cyan-300" />
                    <span>环境与有害气体 ({displayedSortedAlerts.filter(a => a.category === 'environment').length})</span>
                  </button>

                  <button
                    onClick={() => setAlarmCategoryFilter('person')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${alarmCategoryFilter === 'person'
                      ? 'bg-indigo-600 text-white shadow-[0_0_12px_rgba(99,102,241,0.5)] border border-indigo-400'
                      : 'bg-[#0f2d57]/60 text-[#8ab4f8] hover:text-white hover:bg-[#153a6e]'
                      }`}
                  >
                    <User className="w-3.5 h-3.5 text-indigo-300" />
                    <span>人员违规行为 ({displayedSortedAlerts.filter(a => a.category === 'person').length})</span>
                  </button>
                </div>

                <div className="text-xs text-[#8ab4f8] font-mono">
                  数据更新时间: <span className="text-[#00e5ff] font-bold">{formatDate(currentTime).split(' ')[1]}</span>
                </div>
              </div>

              {/* 4. 全天告警信息表格列表 (未处理告警排在前面，已处理排在后面) */}
              <div className="flex-1 overflow-y-auto pr-1 space-y-2 scrollbar-thin scrollbar-thumb-[#1f4a7c]">
                {displayedSortedAlerts
                  .filter(alert => {
                    if (alarmCategoryFilter === 'all') return true;
                    return alert.category === alarmCategoryFilter;
                  })
                  .map((alert, idx) => {
                    const isEnv = alert.category === 'environment';
                    const isPending = alert.status === 'pending';
                    const isHandling = alert.status === 'handling';
                    return (
                      <div
                        key={alert.id || idx}
                        className={`p-3.5 rounded-2xl border transition-all flex flex-col md:flex-row md:items-center justify-between gap-3 ${isPending
                          ? 'bg-gradient-to-r from-red-950/40 via-[#0b2447]/90 to-[#071a35] border-red-500/60 shadow-[0_0_16px_rgba(239,68,68,0.15)]'
                          : isHandling
                            ? 'bg-[#0b2447]/80 border-amber-500/40'
                            : 'bg-[#081d3a]/60 border-[#1f4a7c]/60 opacity-90'
                          }`}
                      >
                        {/* 左侧主体信息 */}
                        <div className="flex items-start gap-3 min-w-0 flex-1">
                          {/* 图标 */}
                          <div className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 border ${isEnv
                            ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300 shadow-[0_0_12px_rgba(6,182,212,0.3)]'
                            : 'bg-rose-500/20 border-rose-500 text-rose-400 shadow-[0_0_12px_rgba(244,63,94,0.3)]'
                            }`}>
                            {isEnv ? <Wind className="w-5 h-5" /> : <User className="w-5 h-5" />}
                          </div>

                          <div className="min-w-0 flex-1">
                            {/* 顶部标头 */}
                            <div className="flex flex-wrap items-center gap-2">
                              {/* 时间 */}
                              <span className="font-mono text-xs text-[#00e5ff] font-bold bg-[#00e5ff]/10 px-2 py-0.5 rounded-md border border-[#00e5ff]/30 flex items-center gap-1">
                                <Clock className="w-3 h-3" />
                                <span>{alert.time}</span>
                              </span>

                              {/* 类别标签 */}
                              <span className={`text-[10px] px-2 py-0.5 rounded-md font-bold border ${isEnv
                                ? 'bg-cyan-950 text-cyan-300 border-cyan-600'
                                : 'bg-indigo-950 text-indigo-300 border-indigo-600'
                                }`}>
                                {isEnv ? '环境气体异常' : '人员违规告警'}
                              </span>

                              {/* 等级标签 */}
                              <span className={`text-[10px] px-2 py-0.5 rounded-md font-bold ${alert.dangerLevel === 'high'
                                ? 'bg-red-500/30 text-red-300 border border-red-500'
                                : 'bg-amber-500/30 text-amber-300 border border-amber-500'
                                }`}>
                                {alert.dangerLevel === 'high' ? '特级高危' : '中危警戒'}
                              </span>

                              {/* 主体名称 */}
                              <span className="text-xs font-bold text-white">
                                {alert.name} {alert.role ? `(${alert.role})` : ''}
                              </span>
                            </div>

                            {/* 告警内容 */}
                            <div className="text-sm font-bold text-[#ffd54f] mt-1.5 flex items-center gap-1.5 flex-wrap">
                              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                              <span>{alert.reason}</span>
                            </div>

                            {/* 详细指标与关联设备 */}
                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#8ab4f8] mt-1.5">
                              <span className="flex items-center gap-1">
                                <MapPin className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                                <span>位置: <strong className="text-slate-200">{alert.location}</strong></span>
                              </span>

                              {alert.gasReading && (
                                <span className="flex items-center gap-1">
                                  <Activity className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                                  <span>监测读数: <strong className="text-red-400 font-mono">{alert.gasReading}</strong></span>
                                </span>
                              )}

                              {alert.deviceLinked && (
                                <span className="flex items-center gap-1">
                                  <Radio className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                                  <span>联动设备: <strong className="text-[#00e5ff]">{alert.deviceLinked}</strong></span>
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* 右侧处置状态与操作按钮 */}
                        <div className="flex md:flex-col items-end justify-between gap-2 shrink-0 pt-2 md:pt-0 border-t md:border-t-0 border-[#1f4a7c]/60">
                          {/* 状态徽章 */}
                          <div className={`px-2.5 py-1 rounded-full text-xs font-bold flex items-center gap-1.5 ${isPending
                            ? 'bg-red-500/20 text-red-400 border border-red-500 shadow-[0_0_10px_rgba(239,68,68,0.4)] animate-pulse'
                            : isHandling
                              ? 'bg-amber-500/20 text-amber-300 border border-amber-500'
                              : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500'
                            }`}>
                            <div className={`w-2 h-2 rounded-full ${isPending ? 'bg-red-500' : isHandling ? 'bg-amber-500' : 'bg-emerald-500'
                              }`}></div>
                            <span>{isPending ? '待处置' : isHandling ? '处置中' : '已解除'}</span>
                          </div>

                          {/* 联动操作按钮 */}
                          <div className="flex items-center gap-1.5">
                            <button
                              onClick={() => {
                                setActiveAlarmModalData({
                                  id: alert.id || `ALERT-${idx + 1}`,
                                  time: alert.time,
                                  name: alert.name,
                                  workerId: alert.workerId || `W-${idx + 1}`,
                                  role: alert.role || (isEnv ? '环境传感器' : '施工人员'),
                                  reason: alert.reason,
                                  location: alert.location,
                                  projectName: viewScope === 'yard' ? '江南造船厂区' : currentProject.name,
                                  dangerLevel: alert.dangerLevel || 'high',
                                  gasReading: alert.gasReading || '监测异常超标',
                                  deviceLinked: alert.deviceLinked || '现场声光报警仪与中枢系统',
                                  status: alert.status || 'pending'
                                });
                              }}
                              className="px-3 py-1 rounded-xl bg-red-600/30 hover:bg-red-600/50 border border-red-500 text-xs font-bold text-red-300 transition-all cursor-pointer flex items-center gap-1 hover:shadow-[0_0_12px_rgba(239,68,68,0.4)]"
                            >
                              <ShieldAlert className="w-3.5 h-3.5" />
                              <span>处置详情</span>
                            </button>

                            <button
                              onClick={() => {
                                setAlarmNoticeToast(`已对【${alert.location}】发出应急广播并通知安全员进行处置！`);
                                setTimeout(() => setAlarmNoticeToast(null), 3500);
                              }}
                              className="px-2.5 py-1 rounded-xl bg-amber-500/20 hover:bg-amber-500/40 border border-amber-500 text-xs font-bold text-amber-300 transition-all cursor-pointer flex items-center gap-1"
                              title="现场紧急广播对讲"
                            >
                              <Volume2 className="w-3.5 h-3.5" />
                              <span>广播</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
              </div>

              {/* 5. 底部栏 */}
              <div className="mt-4 pt-3 border-t border-[#1f4a7c]/80 flex items-center justify-between text-xs text-[#8ab4f8] shrink-0">
                <div className="flex items-center gap-2">
                  <Info className="w-4 h-4 text-[#00e5ff]" />
                  <span>告警闭环规则：环境监测指标恢复正常范围或安全监督员现场复核后，告警将自动归档解除。</span>
                </div>

                <button
                  onClick={() => setIsAlarmListModalOpen(false)}
                  className="px-5 py-1.5 rounded-xl bg-slate-700 hover:bg-slate-600 text-white font-bold text-xs transition-all cursor-pointer"
                >
                  关闭列表
                </button>
              </div>

            </div>
          </div>
        )}

        {/* 📢 顶部 Toast 操作提示 */}
        {alarmNoticeToast && (
          <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 bg-[#00d2ff] text-[#031326] px-5 py-2 rounded-full font-bold text-xs shadow-[0_0_25px_rgba(0,210,255,0.8)] border border-white animate-fadeIn flex items-center gap-2 pointer-events-none">
            <Sparkles className="w-4 h-4 text-blue-900 animate-spin" />
            <span>{alarmNoticeToast}</span>
          </div>
        )}
      </div>

      {/* 2. 顶部 Header 栏 */}
      <header
        onClick={(e) => e.stopPropagation()}
        className={`relative z-40 h-[clamp(78px,7.8vh,88px)] flex items-start justify-between pt-[clamp(4px,0.6vh,8px)] bg-gradient-to-b from-[#031326]/95 via-[#031326]/60 to-transparent shrink-0 cursor-default gap-2 ${exhibitionMode ? 'pl-5 pr-4' : 'px-[clamp(10px,1vw,20px)]'
          }`}
      >

        {/* 左侧：「返回系统」按钮（普通模式） + 搜索框 */}
        <div className="flex items-center gap-2 pt-2 whitespace-nowrap shrink-0">
          {!exhibitionMode && (
            <button
              onClick={() => {
                if (onExit) {
                  onExit();
                } else if (onNavigate) {
                  onNavigate('projects');
                }
              }}
              className="flex items-center gap-1.5 text-xs text-white bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-500 hover:to-cyan-500 border border-[#00d2ff]/80 px-3.5 py-1.5 rounded-full transition-all duration-200 shadow-[0_0_14px_rgba(0,210,255,0.4)] hover:shadow-[0_0_20px_rgba(0,210,255,0.7)] whitespace-nowrap shrink-0 cursor-pointer"
              title="返回系统主菜单"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="font-medium whitespace-nowrap">返回系统</span>
            </button>
          )}

          {/* 综合类型搜索框：仅保留人员与设备两种分类 */}
          <div className="relative flex items-center bg-[#071d3d]/90 border border-[#1f4a7c] focus-within:border-[#00d2ff] rounded-full p-0.5 shadow-[inset_0_0_8px_rgba(0,0,0,0.4),0_0_10px_rgba(0,210,255,0.15)] transition-all">
            {/* 搜索类型下拉选择器 */}
            <div className="relative">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setIsSearchTypeDropdownOpen(prev => !prev);
                }}
                className="flex items-center gap-1 bg-[#0b2b52] hover:bg-[#0f386b] text-[#00d2ff] px-2.5 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer select-none"
                title="切换搜索目标分类"
              >
                {searchTargetType === 'personnel' ? <Users className="w-3 h-3" /> : <Cpu className="w-3 h-3" />}
                <span>
                  {searchTargetType === 'personnel' ? '人员' : '设备'}
                </span>
                <ChevronDown className={`w-3 h-3 transition-transform duration-200 ${isSearchTypeDropdownOpen ? 'rotate-180' : ''}`} />
              </button>

              {/* 下拉菜单 (仅保留 人员 与 设备) */}
              {isSearchTypeDropdownOpen && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="absolute top-full mt-1.5 left-0 w-28 bg-[#061833]/98 border border-[#00d2ff] rounded-xl shadow-[0_8px_24px_rgba(0,0,0,0.85),0_0_16px_rgba(0,210,255,0.3)] py-1 z-50 animate-fadeIn backdrop-blur-xl select-none"
                >
                  {[
                    { type: 'personnel' as SearchTargetType, label: '人员', icon: Users },
                    { type: 'device' as SearchTargetType, label: '设备', icon: Cpu },
                  ].map((opt) => (
                    <button
                      key={opt.type}
                      type="button"
                      onClick={() => {
                        setSearchTargetType(opt.type);
                        setIsSearchTypeDropdownOpen(false);
                      }}
                      className={`w-full text-left px-2.5 py-1.5 text-xs flex items-center justify-between hover:bg-[#0f386b] cursor-pointer transition-colors ${searchTargetType === opt.type ? 'text-[#00e5ff] font-bold bg-[#00e5ff]/15' : 'text-[#8ab4f8]'
                        }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <opt.icon className="w-3 h-3 text-[#00d2ff]" />
                        <span>{opt.label}</span>
                      </div>
                      {searchTargetType === opt.type && (
                        <div className="w-1.5 h-1.5 rounded-full bg-[#00e5ff]"></div>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* 输入框：人员按姓名/工号搜索，设备按名称/编号搜索 */}
            <input
              id="dashboard-spatial-search"
              name="dashboard-spatial-search"
              type="text"
              value={searchKey}
              onChange={(e) => setSearchKey(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  handleSearch();
                }
              }}
              placeholder={
                searchTargetType === 'personnel'
                  ? '按姓名/工号搜索...'
                  : '按名称/编号搜索...'
              }
              className="bg-transparent border-none pl-2 pr-1 py-1 text-xs text-[#e2f1ff] focus:outline-none w-28 focus:w-36 transition-all placeholder-[#476582]"
            />

            {/* 搜索/回车按钮 */}
            <button
              type="button"
              onClick={handleSearch}
              className="w-6 h-6 rounded-full bg-[#00d2ff]/15 hover:bg-[#00d2ff] text-[#00d2ff] hover:text-[#061833] flex items-center justify-center transition-all mr-0.5 cursor-pointer shrink-0"
              title="按回车或点击定位搜索"
            >
              <Search className="w-3 h-3" />
            </button>
          </div>
        </div>

        {/* 中间：标题与“厂区/造船项目”双视图切换栏 */}
        <div className="flex-1 min-w-0 flex flex-col items-center px-1">

          {/* 主标题底座 */}
          <div className="relative px-10 py-1 flex items-center justify-center whitespace-nowrap">
            {/* 科技梯形光效底框 */}
            <div className="absolute inset-0 bg-gradient-to-r from-transparent via-[#0d3b6f]/85 to-transparent [clip-path:polygon(0_0,100%_0,85%_100%,15%_100%)] border-b-2 border-[#00d2ff]"></div>
            <div className="absolute -top-1 left-1/2 -translate-x-1/2 w-48 h-[2px] bg-gradient-to-r from-transparent via-[#00d2ff] to-transparent"></div>

            <h1 className="relative z-10 text-[25px] font-extrabold tracking-[0.25em] text-transparent bg-clip-text bg-gradient-to-b from-white via-[#dbeafe] to-[#38bdf8] drop-shadow-[0_0_12px_rgba(56,189,248,0.85)] whitespace-nowrap">
              智慧船厂驾驶舱
            </h1>
          </div>

          {/* “厂区” 与 “造船项目” 视图切换 & 项目下拉选择器（普通模式位于顶部；展厅模式下移至厂区今日数据概览上方正中间常驻显示） */}
          {!exhibitionMode && (
            <div className="flex items-center gap-3 mt-1.5 whitespace-nowrap relative">

              {/* 视图双切换胶囊按钮 */}
              <div className="flex items-center bg-[#071d3d]/90 p-0.5 rounded-full border border-[#1f4a7c] shadow-[0_0_16px_rgba(0,210,255,0.25)]">
                {/* 厂区视图按钮 */}
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setViewScope('yard');
                    setIsProjectDropdownOpen(false);
                  }}
                  className={`px-4 py-1 text-[12px] font-bold tracking-wider transition-all duration-300 rounded-full flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${viewScope === 'yard'
                    ? 'text-white bg-gradient-to-r from-blue-600 to-cyan-500 shadow-[0_0_14px_rgba(0,210,255,0.7)]'
                    : 'text-[#8ab4f8] hover:text-white hover:bg-[#0c315e]/50'
                    }`}
                >
                  <Building2 className="w-3.5 h-3.5" />
                  <span>厂区全景</span>
                </button>

                {/* 造船项目视图按钮 */}
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setViewScope('project');
                    setShowModelLevelMenu(false);
                  }}
                  className={`px-3.5 py-1 text-[12px] font-bold tracking-wider transition-all duration-300 rounded-full flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${viewScope === 'project'
                    ? 'text-white bg-gradient-to-r from-blue-600 to-cyan-500 shadow-[0_0_14px_rgba(0,210,255,0.7)]'
                    : 'text-[#8ab4f8] hover:text-white hover:bg-[#0c315e]/50'
                    }`}
                >
                  <Ship className="w-3.5 h-3.5" />
                  <span>造船项目</span>
                </button>
              </div>

              {/* 当处于“造船项目”视图时，调取项目管理中的项目名称列表供实时切换 (模型分层选择已移至图层控制) */}
              {viewScope === 'project' && (
                <div className="flex items-center gap-1.5 min-w-0">
                  {/* 1. 项目选择器 */}
                  <div className="relative">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setIsFloorDropdownOpen(false);
                        setIsProjectDropdownOpen(!isProjectDropdownOpen);
                      }}
                      className="flex items-center gap-1.5 bg-[#0a264a]/90 hover:bg-[#0f3466] border border-[#00d2ff]/80 px-3 py-1 rounded-full text-xs text-[#e2f1ff] shadow-[0_0_14px_rgba(0,210,255,0.35)] transition-all duration-200 cursor-pointer"
                    >
                      <Anchor className="w-3 h-3 text-[#00d2ff] shrink-0" />
                      <span className="font-bold text-[#00d2ff] max-w-[135px] xl:max-w-[180px] truncate">{currentProject.name}</span>
                      <ChevronDown className={`w-3.5 h-3.5 text-[#00d2ff] shrink-0 transition-transform duration-200 ${isProjectDropdownOpen ? 'rotate-180' : ''}`} />
                    </button>

                    {/* 项目下拉选择弹窗菜单 */}
                    {isProjectDropdownOpen && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="absolute top-full mt-1.5 left-0 w-80 bg-[#061833]/95 border border-[#00d2ff] rounded-2xl shadow-[0_8px_32px_rgba(0,0,0,0.8),0_0_20px_rgba(0,210,255,0.4)] backdrop-blur-xl p-2 z-50 animate-fadeIn"
                      >
                        <div className="text-[10px] font-bold text-[#8ab4f8] px-2.5 py-1 uppercase tracking-wider border-b border-[#1f4a7c]/60 mb-1 flex items-center justify-between">
                          <span>选择造船项目模型</span>
                          <span className="text-[#00d2ff]">共 {projectListConfig.length} 个在建项目</span>
                        </div>

                        <div className="space-y-1 max-h-64 overflow-y-auto pr-1">
                          {projectListConfig.map((prj) => {
                            const isSelected = prj.id === selectedProjectId;
                            return (
                              <div
                                key={prj.id}
                                onClick={() => {
                                  setSelectedProjectId(prj.id);
                                  setIsProjectDropdownOpen(false);
                                }}
                                className={`p-2 rounded-xl cursor-pointer transition-all flex items-center justify-between ${isSelected
                                  ? 'bg-gradient-to-r from-[#19528f]/90 to-[#0c315e]/90 border border-[#00d2ff] shadow-[0_0_12px_rgba(0,210,255,0.4)]'
                                  : 'hover:bg-[#0b2447] border border-transparent hover:border-[#1f4a7c]'
                                  }`}
                              >
                                <div className="flex flex-col min-w-0 pr-2">
                                  <div className="flex items-center gap-1.5">
                                    <Ship className={`w-3.5 h-3.5 shrink-0 ${isSelected ? 'text-[#00d2ff]' : 'text-[#8ab4f8]'}`} />
                                    <span className={`text-xs font-bold truncate ${isSelected ? 'text-white' : 'text-[#e2f1ff]'}`}>
                                      {prj.name}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-2 text-[10px] text-[#8ab4f8] mt-1">
                                    <span>{prj.shipCode}</span>
                                    <span>·</span>
                                    <span className="text-[#00d2ff]">{prj.dockingArea}</span>
                                  </div>
                                </div>

                                <div className="text-right shrink-0">
                                  <div className="text-[11px] font-mono font-bold text-[#00e676]">{prj.progress}%</div>
                                  <span className="text-[9px] text-[#557696]">{prj.phase}</span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* 2. 楼层分层选择器 (复刻参考页面「全部楼层」下拉切层能力) */}
                  <div className="relative">
                    {(() => {
                      const floors = getShipFloorsForProject(currentProject.id);
                      const activeFloorLabel =
                        selectedFloor === 'all'
                          ? '全部楼层'
                          : floors.find((f) => f.floor === selectedFloor)?.label || `${selectedFloor}F`;
                      return (
                        <>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setIsProjectDropdownOpen(false);
                              setIsFloorDropdownOpen((prev) => !prev);
                            }}
                            className="flex items-center gap-1.5 bg-[#0a264a]/90 hover:bg-[#0f3466] border border-[#00d2ff]/70 px-3 py-1 rounded-full text-xs text-[#e2f1ff] shadow-[0_0_12px_rgba(0,210,255,0.28)] transition-all duration-200 cursor-pointer"
                          >
                            <Layers className="w-3 h-3 text-[#00e5ff]" />
                            <span className="font-bold text-[#e2f1ff] max-w-[120px] truncate">{activeFloorLabel}</span>
                            <ChevronDown className={`w-3.5 h-3.5 text-[#00d2ff] transition-transform duration-200 ${isFloorDropdownOpen ? 'rotate-180' : ''}`} />
                          </button>

                          {isFloorDropdownOpen && (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className="absolute top-full mt-1.5 left-0 w-52 bg-[#061833]/95 border border-[#00d2ff] rounded-2xl shadow-[0_8px_32px_rgba(0,0,0,0.85),0_0_20px_rgba(0,210,255,0.4)] backdrop-blur-xl p-1.5 z-50 animate-fadeIn"
                            >
                              <div className="text-[10px] font-bold text-[#8ab4f8] px-2 py-1 border-b border-[#1f4a7c]/60 mb-1 flex items-center justify-between">
                                <span>船舶楼层切层</span>
                                <span className="text-[#00d2ff]">{floors.length}层</span>
                              </div>
                              <div className="space-y-0.5 max-h-60 overflow-y-auto pr-0.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedFloor('all');
                                    setSelectedModelLevel('all');
                                    setIsFloorDropdownOpen(false);
                                  }}
                                  className={`w-full text-left px-2.5 py-1.5 rounded-xl text-xs transition-all cursor-pointer flex items-center justify-between ${selectedFloor === 'all'
                                    ? 'bg-gradient-to-r from-[#19528f]/90 to-[#0c315e]/90 border border-[#00d2ff] text-white font-bold'
                                    : 'text-[#8ab4f8] hover:text-white hover:bg-[#0b2447]'
                                    }`}
                                >
                                  <span>全部楼层</span>
                                  {selectedFloor === 'all' && <span className="w-1.5 h-1.5 rounded-full bg-[#00e676]" />}
                                </button>
                                {floors.map((fl) => (
                                  <button
                                    key={fl.floor}
                                    type="button"
                                    onClick={() => {
                                      setSelectedFloor(fl.floor);
                                      setSelectedModelLevel('all');
                                      setIsFloorDropdownOpen(false);
                                    }}
                                    className={`w-full text-left px-2.5 py-1.5 rounded-xl text-xs transition-all cursor-pointer flex items-center justify-between ${selectedFloor === fl.floor
                                      ? 'bg-gradient-to-r from-[#19528f]/90 to-[#0c315e]/90 border border-[#00d2ff] text-white font-bold'
                                      : 'text-[#8ab4f8] hover:text-white hover:bg-[#0b2447]'
                                      }`}
                                  >
                                    <span className="truncate">{fl.label}</span>
                                    {selectedFloor === fl.floor && <span className="w-1.5 h-1.5 rounded-full bg-[#00e676]" />}
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}
                        </>
                      );
                    })()}
                  </div>
                </div>
              )}

            </div>
          )}
        </div>

        {/* 右侧：普通模式保留全量控制按钮；展厅模式下右上角保留时间日期天气，并将登录人员信息保留在最右边（移除全屏与触发告警按钮） */}
        <div className={`flex justify-end items-center whitespace-nowrap shrink-0 ${exhibitionMode ? 'gap-2 pt-2.5 pr-1' : 'gap-2 pt-2'
          }`}>

          {/* 时间、日期与天气 */}
          <div className="hidden xl:flex items-center text-[11px] text-[#8ab4f8] font-mono tracking-tight whitespace-nowrap">
            <span className="whitespace-nowrap">{formatDate(currentTime)}</span>
            <span className="ml-2 hidden 2xl:flex items-center text-[#00d2ff] whitespace-nowrap">
              <Cloud className="w-3.5 h-3.5 mr-1 text-[#00d2ff] shrink-0" /> 25°C 晴
            </span>
          </div>

          {exhibitionMode && (
            <div className="relative shrink-0" ref={exhibitionUserMenuRef}>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setIsProjectDropdownOpen(false);
                  setIsFloorDropdownOpen(false);
                  setIsExitAuthOpen(prev => {
                    const next = !prev;
                    setExitPassword('');
                    setShowExitPassword(false);
                    setExitAuthError(null);
                    return next;
                  });
                }}
                className={`flex items-center gap-1.5 text-xs text-[#e2f1ff] border px-2.5 py-1 rounded-full whitespace-nowrap shrink-0 cursor-pointer transition-all active:scale-95 ${isExitAuthOpen
                  ? 'border-[#00d2ff] bg-[#103a68] shadow-[0_0_14px_rgba(0,210,255,0.45)]'
                  : 'border-[#1f4a7c] bg-[#0b2447]/75 hover:border-[#00d2ff]/80 hover:bg-[#0f3466]/90'
                  }`}
                title="点击输入登录者密码验证退出大屏"
              >
                <div className="w-4 h-4 rounded-full bg-[#103a68] flex items-center justify-center border border-[#00d2ff] shrink-0">
                  <User className="w-2.5 h-2.5 text-[#00d2ff]" />
                </div>
                <span className="tracking-wide whitespace-nowrap font-medium">
                  {currentUser?.name?.split(' ')[0] || currentUser?.username || '管理员'}
                </span>
                <ChevronDown
                  className={`w-3 h-3 text-[#00d2ff]/80 transition-transform duration-200 ${isExitAuthOpen ? 'rotate-180' : ''
                    }`}
                />
              </button>

              {/* 右上角紧凑「退出大屏安全验证」悬浮卡片（点用户名直接出现，无全屏遮罩） */}
              {isExitAuthOpen && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="absolute right-0 top-full mt-2 w-72 z-50 bg-[#061833]/96 backdrop-blur-xl border border-[#00d2ff]/70 rounded-2xl shadow-[0_14px_36px_rgba(0,0,0,0.88),0_0_24px_rgba(0,210,255,0.28)] p-3.5 text-left animate-fadeIn"
                >
                  <div className="flex items-center justify-between pb-2 mb-2.5 border-b border-[#1f4a7c]/65">
                    <div className="flex items-center gap-1.5">
                      <div className="w-6 h-6 rounded-lg bg-[#0d3b6f] border border-[#00d2ff]/55 flex items-center justify-center shrink-0">
                        <Lock className="w-3.5 h-3.5 text-[#00d2ff]" />
                      </div>
                      <span className="text-xs font-bold text-white tracking-wide">退出大屏安全验证</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setIsExitAuthOpen(false);
                        setExitPassword('');
                        setShowExitPassword(false);
                        setExitAuthError(null);
                      }}
                      className="text-[#8ab4f8] hover:text-white p-0.5 rounded cursor-pointer"
                      title="关闭"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="mb-2.5 px-2.5 py-1.5 rounded-lg bg-[#0b2447]/80 border border-[#1f4a7c]/70 flex items-center justify-between text-[11px]">
                    <span className="text-[#8ab4f8]">当前账号</span>
                    <span className="font-mono font-bold text-[#00e5ff] truncate max-w-[165px]">
                      {currentUser?.name?.split(' ')[0] || currentUser?.username || 'admin'} ({currentUser?.username || 'admin'})
                    </span>
                  </div>

                  <form onSubmit={handleVerifyAndLogout} className="space-y-2.5">
                    <div>
                      <label className="block text-[11px] font-medium text-[#b6d4fb] mb-1">
                        请输入登录者密码后退出至登录页面
                      </label>
                      <div className="relative flex items-center">
                        <input
                          type={showExitPassword ? 'text' : 'password'}
                          value={exitPassword}
                          autoFocus
                          onChange={(e) => {
                            setExitPassword(e.target.value);
                            if (exitAuthError) setExitAuthError(null);
                          }}
                          placeholder="请输入当前账号密码"
                          className={`w-full pl-3 pr-8 py-1.5 text-xs rounded-lg bg-[#041226] text-white placeholder-[#557696] border focus:outline-none transition-colors ${exitAuthError
                            ? 'border-rose-500/80 focus:border-rose-400'
                            : 'border-[#1f4a7c] focus:border-[#00d2ff]'
                            }`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowExitPassword(prev => !prev)}
                          className="absolute right-2 text-[#8ab4f8] hover:text-white p-0.5 cursor-pointer"
                          title={showExitPassword ? '隐藏密码' : '显示密码'}
                        >
                          {showExitPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                      {exitAuthError && (
                        <div className="mt-1.5 flex items-center gap-1 text-[11px] text-rose-400">
                          <AlertTriangle className="w-3 h-3 shrink-0" />
                          <span>{exitAuthError}</span>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setIsExitAuthOpen(false);
                          setExitPassword('');
                          setShowExitPassword(false);
                          setExitAuthError(null);
                        }}
                        className="px-3 py-1.5 text-[11px] font-medium text-[#8ab4f8] hover:text-white bg-[#0b2447] hover:bg-[#123564] border border-[#1f4a7c] rounded-lg transition-colors cursor-pointer"
                      >
                        取消
                      </button>
                      <button
                        type="submit"
                        className="px-3.5 py-1.5 text-[11px] font-bold text-white bg-gradient-to-r from-rose-600 to-red-500 hover:from-rose-500 hover:to-red-400 rounded-lg shadow-[0_0_12px_rgba(239,68,68,0.45)] flex items-center gap-1 transition-all cursor-pointer active:scale-95"
                      >
                        <LogOut className="w-3 h-3" />
                        <span>验证并退出大屏</span>
                      </button>
                    </div>
                  </form>
                </div>
              )}
            </div>
          )}

          {!exhibitionMode && (
            <>
              {/* 📺 作业看板链接按钮（仅普通模式显示） */}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (onNavigate) {
                    onNavigate('workface_screen');
                  } else {
                    emitAppEvent(APP_EVENTS.NAVIGATE_VIEW, { view: 'workface_screen' });
                  }
                }}
                className="border border-[#00d2ff]/80 bg-gradient-to-r from-[#06244d] via-[#0d3b6f] to-[#082046] text-[#00d2ff] hover:text-white hover:border-[#00e676] hover:shadow-[0_0_14px_rgba(0,230,118,0.5)] rounded-full transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer shadow-[0_0_12px_rgba(0,210,255,0.4)] active:scale-95 group px-3 py-1 text-xs font-bold"
                title="进入作业看板安全监控系统"
              >
                <Tv className="w-3.5 h-3.5 text-[#00d2ff] group-hover:scale-110 group-hover:text-[#00e676] transition-transform animate-pulse" />
                <span>作业看板</span>
                <span className="w-1.5 h-1.5 rounded-full bg-[#00d2ff] group-hover:bg-[#00e676] shadow-[0_0_6px_#00d2ff]"></span>
              </button>

              {/* 🚨 触发告警信息按钮 */}
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveAlarmModalData({
                    id: `ALERT-EMERGENCY-${Date.now()}`,
                    time: formatDate(currentTime).split(' ')[1],
                    name: '李强 (组长)',
                    workerId: 'LNG20260421',
                    role: '高级焊接技师',
                    reason: '1#液货舱绝热合拢受限空间气体指标异常',
                    location: '1#液货舱绝热合拢受限空间底部',
                    projectName: currentProject.name,
                    dangerLevel: 'high',
                    gasReading: '氧气 17.8% (严重偏低) | 可燃气 0%LEL',
                    deviceLinked: 'LNG-GAS-01 气体检测仪 & 龙门吊防碰报警器',
                    status: 'pending'
                  });
                }}
                className="px-3 py-1 text-xs border border-red-500 bg-red-600/30 text-red-300 hover:bg-red-600 hover:text-white rounded-full transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer shadow-[0_0_12px_rgba(239,68,68,0.5)] animate-pulse"
                title="触发紧急告警明显提示窗"
              >
                <ShieldAlert className="w-3.5 h-3.5 text-red-400" />
                <span className="font-bold">触发告警信息</span>
              </button>

              <div className="h-4 w-px bg-[#1f4a7c]/60"></div>

              {/* 全屏模式切换按钮 */}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  toggleBrowserFullscreen();
                }}
                className={`w-7 h-7 flex items-center justify-center border rounded-full transition-all whitespace-nowrap shrink-0 cursor-pointer ${isBrowserFullscreen
                  ? 'border-[#00e5ff] bg-[#00e5ff]/20 text-[#00e5ff] shadow-[0_0_10px_rgba(0,229,255,0.4)]'
                  : 'border-[#1f4a7c] bg-[#0b2447]/70 text-[#8ab4f8] hover:text-white hover:border-[#00d2ff]'
                  }`}
                title={isBrowserFullscreen ? "退出全屏模式" : "进入全屏模式 (自适应大屏比例)"}
              >
                {isBrowserFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              </button>

              {/* 全景模式按钮 */}
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setIsPanelsVisible(!isPanelsVisible);
                }}
                className={`w-7 h-7 flex items-center justify-center border rounded-full transition-all whitespace-nowrap shrink-0 cursor-pointer ${isPanelsVisible
                  ? 'border-[#1f4a7c] bg-[#0b2447]/70 text-[#8ab4f8] hover:text-white hover:border-[#00d2ff]'
                  : 'border-[#00d2ff] bg-[#00d2ff]/20 text-[#00d2ff] animate-pulse shadow-[0_0_10px_rgba(0,210,255,0.4)]'
                  }`}
                title={isPanelsVisible ? "全景模式 (隐藏全部数据面板)" : "显示全部数据面板"}
              >
                {isPanelsVisible ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>

              {/* 管理员账号与注销菜单 */}
              <div className="relative shrink-0" ref={userMenuRef}>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsProjectDropdownOpen(false);
                    setIsFloorDropdownOpen(false);
                    setIsUserMenuOpen(prev => !prev);
                  }}
                  className={`flex items-center gap-1.5 text-xs text-[#e2f1ff] border px-2.5 py-1 rounded-full whitespace-nowrap shrink-0 cursor-pointer transition-all active:scale-95 ${isUserMenuOpen
                    ? 'border-[#00d2ff] bg-[#103a68] shadow-[0_0_14px_rgba(0,210,255,0.45)]'
                    : 'border-[#1f4a7c] bg-[#0b2447]/70 hover:border-[#00d2ff]/80 hover:bg-[#0f3466]/90'
                    }`}
                  title="点击查看当前账号或注销退出"
                >
                  <div className="w-4 h-4 rounded-full bg-[#103a68] flex items-center justify-center border border-[#00d2ff] shrink-0">
                    <User className="w-2.5 h-2.5 text-[#00d2ff]" />
                  </div>
                  <span className="tracking-wide whitespace-nowrap font-medium">
                    {currentUser?.name?.split(' ')[0] || currentUser?.username || '管理员'}
                  </span>
                  <ChevronDown
                    className={`w-3 h-3 text-[#00d2ff]/80 transition-transform duration-200 ${isUserMenuOpen ? 'rotate-180' : ''
                      }`}
                  />
                </button>

                {isUserMenuOpen && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="absolute right-0 top-full mt-2 w-56 z-50 bg-[#061833]/96 backdrop-blur-xl border border-[#00d2ff]/70 rounded-2xl shadow-[0_14px_36px_rgba(0,0,0,0.88),0_0_24px_rgba(0,210,255,0.28)] p-2.5 text-left animate-fadeIn"
                  >
                    <div className="px-2.5 py-2 rounded-xl bg-[#0b2447]/80 border border-[#1f4a7c]/70 mb-2">
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-lg bg-[#0d3b6f] border border-[#00d2ff]/55 flex items-center justify-center shrink-0">
                          <User className="w-3.5 h-3.5 text-[#00d2ff]" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white truncate">
                            {currentUser?.name || currentUser?.username || '系统管理员'}
                          </div>
                          <div className="text-[10px] text-[#8ab4f8] truncate font-mono">
                            {currentUser?.username || 'admin'} · {currentUser?.role || '系统管理员'}
                          </div>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleNormalLogout}
                      className="w-full flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold text-white bg-gradient-to-r from-rose-600 to-red-500 hover:from-rose-500 hover:to-red-400 rounded-xl shadow-[0_0_12px_rgba(239,68,68,0.4)] transition-all cursor-pointer active:scale-95"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>注销退出登录</span>
                    </button>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </header>

      {/* 3. 核心大屏布局（带平滑滑动隐藏/展开动效与动态数据联动，全屏自适应长宽比） */}
      <div className="relative z-30 flex-1 min-h-0 flex gap-[clamp(8px,0.9vw,16px)] px-[clamp(10px,1vw,20px)] pb-[clamp(8px,1vh,16px)] overflow-hidden pointer-events-none">

        {/* 🎯 人员分布 / 设备分布 浮动图层控制工具面板 (随左侧面板自适应宽度同步偏移) */}
        <div
          onClick={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
          className="absolute top-[clamp(96px,13vh,175px)] z-40 flex items-start gap-2 select-none pointer-events-auto transition-all duration-500 ease-in-out"
          style={{
            left: isPanelsVisible ? 'calc(var(--hud-col-w, 330px) + clamp(20px, 2vw, 34px))' : '16px',
          }}
        >
          {/* 左侧垂直功能列：图层控制核心面板 + 下方独立可收放 3D视角 切换按钮 */}
          <div className="flex flex-col gap-2 w-[130px] shrink-0">
            {/* 图层控制核心面板 */}
            <div className="bg-[#061833]/92 border border-[#00d2ff]/40 rounded-2xl p-2 shadow-[0_12px_32px_rgba(0,0,0,0.7),0_0_20px_rgba(0,210,255,0.15)] backdrop-blur-xl flex flex-col gap-1.5 w-full">
            {/* 面板头部 */}
            <div className="flex items-center justify-between pb-1 border-b border-[#1f4a7c]/60 px-1 mb-0.5">
              <div className="flex items-center gap-1 text-[10px] font-bold text-[#e2f1ff] tracking-wider">
                <Layers className="w-3 h-3 text-[#00d2ff]" />
                <span>图层</span>
              </div>
              <span className="text-[8px] font-mono text-[#00e5ff] bg-[#00e5ff]/10 px-1 py-0.2 rounded border border-[#00e5ff]/30">
                {viewScope === 'yard' ? '全景' : '造船'}
              </span>
            </div>

            {/* 0. 3D 模型分层 (仅在造船项目视角 viewScope === 'project' 时显示) */}
            {viewScope === 'project' && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowDeviceCategoryMenu(false);
                  setShowModelLevelMenu(prev => !prev);
                }}
                className={`w-full px-2 py-1.5 rounded-xl border text-xs flex items-center justify-between gap-1 cursor-pointer transition-all duration-200 ${showModelLevelMenu || selectedModelLevel !== 'all' || selectedFloor !== 'all'
                  ? 'bg-gradient-to-r from-[#00d2ff]/25 to-[#0b2447]/90 border-[#00d2ff] text-white shadow-[0_0_12px_rgba(0,210,255,0.25)]'
                  : 'bg-[#0b2447]/40 border-[#1f4a7c]/60 text-[#8ab4f8] hover:border-[#00d2ff]/60 hover:text-white'
                  }`}
                title="点击展开/切换造船项目3D模型分层"
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <Layers className={`w-3.5 h-3.5 shrink-0 ${showModelLevelMenu || selectedModelLevel !== 'all' || selectedFloor !== 'all' ? 'text-[#00e5ff]' : 'text-[#8ab4f8]'}`} />
                  <div className="flex flex-col text-left min-w-0">
                    <span className="font-medium whitespace-nowrap text-[11px] leading-tight">模型分层</span>
                    <span className="text-[9px] text-[#00e5ff] font-bold truncate max-w-[54px]">
                      {selectedFloor !== 'all'
                        ? `${selectedFloor}F切层`
                        : SHIP_MODEL_LEVELS.find(l => l.id === selectedModelLevel)?.shortName || '全船透视'}
                    </span>
                  </div>
                </div>
                <div className={`w-2 h-2 rounded-full shrink-0 ${selectedModelLevel !== 'all' || selectedFloor !== 'all' ? 'bg-[#00e676] shadow-[0_0_6px_#00e676]' : 'bg-[#00e5ff]'}`} />
              </button>
            )}

            {/* 1. 人员 */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setShowPersonnelLayer(prev => !prev);
              }}
              className={`w-full px-2 py-1.5 rounded-xl border text-xs flex items-center justify-between gap-1.5 cursor-pointer transition-all duration-200 ${showPersonnelLayer
                ? 'bg-gradient-to-r from-[#00d2ff]/25 to-[#0b2447]/90 border-[#00d2ff] text-white shadow-[0_0_12px_rgba(0,210,255,0.25)]'
                : 'bg-[#0b2447]/40 border-[#1f4a7c]/60 text-[#8ab4f8] hover:border-[#00d2ff]/60 hover:text-white'
                }`}
              title={showPersonnelLayer ? "点击隐藏人员分布" : "点击显示人员分布"}
            >
              <div className="flex items-center gap-1.5">
                <Users className={`w-3.5 h-3.5 ${showPersonnelLayer ? 'text-[#00e5ff]' : 'text-[#8ab4f8]'}`} />
                <span className="font-medium whitespace-nowrap">人员</span>
              </div>
              {/* 科技平滑开关 */}
              <div className={`w-6 h-3.5 rounded-full p-0.5 transition-colors relative flex items-center shrink-0 ${showPersonnelLayer ? 'bg-[#00e5ff] shadow-[0_0_8px_#00e5ff]' : 'bg-[#1b2b36]'
                }`}>
                <div className={`w-2.5 h-2.5 rounded-full bg-[#061833] shadow transform transition-transform duration-200 ${showPersonnelLayer ? 'translate-x-2.5' : 'translate-x-0'
                  }`} />
              </div>
            </button>

            {/* 2. 设备 */}
            <div className="flex flex-col gap-1">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowDeviceLayer(prev => {
                    const next = !prev;
                    if (!next) {
                      setShowDeviceCategoryMenu(false);
                      setSelectedDeviceDetail(null);
                    }
                    return next;
                  });
                }}
                className={`w-full px-2 py-1.5 rounded-xl border text-xs flex items-center justify-between gap-1.5 cursor-pointer transition-all duration-200 ${showDeviceLayer
                  ? 'bg-gradient-to-r from-[#00d2ff]/25 to-[#0b2447]/90 border-[#00d2ff] text-white shadow-[0_0_12px_rgba(0,210,255,0.25)]'
                  : 'bg-[#0b2447]/40 border-[#1f4a7c]/60 text-[#8ab4f8] hover:border-[#00d2ff]/60 hover:text-white'
                  }`}
                title={showDeviceLayer ? "点击隐藏设备分布" : "点击开启设备分布"}
              >
                <div className="flex items-center gap-1.5">
                  <Cpu className={`w-3.5 h-3.5 ${showDeviceLayer ? 'text-[#00e5ff]' : 'text-[#8ab4f8]'}`} />
                  <span className="font-medium whitespace-nowrap">设备</span>
                </div>
                <div className={`w-6 h-3.5 rounded-full p-0.5 transition-colors relative flex items-center shrink-0 ${showDeviceLayer ? 'bg-[#00e5ff] shadow-[0_0_8px_#00e5ff]' : 'bg-[#1b2b36]'
                  }`}>
                  <div className={`w-2.5 h-2.5 rounded-full bg-[#061833] shadow transform transition-transform duration-200 ${showDeviceLayer ? 'translate-x-2.5' : 'translate-x-0'
                    }`} />
                </div>
              </button>

              {/* 设备开启时：按需弹出二级分类筛选，并直接展示当前已选设备类型 */}
              {showDeviceLayer && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowModelLevelMenu(false);
                    setShowDeviceCategoryMenu(prev => !prev);
                  }}
                  className={`w-full px-1.5 py-1 rounded-lg border text-left transition-all cursor-pointer flex flex-col gap-1 ${showDeviceCategoryMenu
                    ? 'bg-[#00e5ff]/20 border-[#00e5ff] text-white shadow-[0_0_10px_rgba(0,229,255,0.28)]'
                    : 'bg-[#071c3a]/85 border-[#1f4a7c]/80 text-[#a8ceff] hover:border-[#00e5ff]/70 hover:text-white'
                    }`}
                  title={`当前显示设备类型：${selectedDeviceCategories.length === 0
                    ? '未选择任何类型'
                    : selectedDeviceCategories
                      .map((c) =>
                        c === 'main_station'
                          ? '主基站'
                          : c === 'gas_detector'
                            ? '气体探测器'
                            : c === 'alarm'
                              ? '声光报警器'
                              : '摄像头'
                      )
                      .join('、')
                    }（点击弹出筛选）`}
                >
                  <div className="flex items-center justify-between w-full gap-1">
                    <span className="text-[9px] text-[#7fc8ff] font-medium whitespace-nowrap">
                      {showDeviceCategoryMenu ? '收起筛选' : '类型筛选'}
                    </span>
                    <ChevronRight className={`w-3 h-3 text-[#00e5ff] transition-transform duration-200 ${showDeviceCategoryMenu ? 'rotate-180' : ''}`} />
                  </div>
                  <div className="flex flex-wrap gap-0.5 w-full">
                    {selectedDeviceCategories.length === 0 ? (
                      <span className="text-[9px] text-amber-300/90 leading-tight">未选类型</span>
                    ) : selectedDeviceCategories.length === 4 ? (
                      <span className="text-[9px] px-1 py-0.5 rounded bg-[#00e5ff]/15 text-[#00e5ff] border border-[#00e5ff]/35 font-semibold leading-none">
                        全部(4类)
                      </span>
                    ) : (
                      selectedDeviceCategories.map((cat) => (
                        <span
                          key={cat}
                          className="text-[9px] px-1 py-0.5 rounded bg-[#00e5ff]/15 text-[#00e5ff] border border-[#00e5ff]/35 font-semibold leading-none"
                        >
                          {cat === 'main_station'
                            ? '主基站'
                            : cat === 'gas_detector'
                              ? '气体'
                              : cat === 'alarm'
                                ? '报警器'
                                : '摄像头'}
                        </span>
                      ))
                    )}
                  </div>
                </button>
              )}
            </div>

            {/* 3. 区域 */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setShowFenceLayer(prev => !prev);
              }}
              className={`w-full px-2 py-1.5 rounded-xl border text-xs flex items-center justify-between gap-1.5 cursor-pointer transition-all duration-200 ${showFenceLayer
                ? 'bg-gradient-to-r from-[#00d2ff]/25 to-[#0b2447]/90 border-[#00d2ff] text-white shadow-[0_0_12px_rgba(0,210,255,0.25)]'
                : 'bg-[#0b2447]/40 border-[#1f4a7c]/60 text-[#8ab4f8] hover:border-[#00d2ff]/60 hover:text-white'
                }`}
              title={showFenceLayer ? "点击隐藏区域划分" : "点击显示区域划分"}
            >
              <div className="flex items-center gap-1.5">
                <Layers className={`w-3.5 h-3.5 ${showFenceLayer ? 'text-[#00e5ff]' : 'text-[#8ab4f8]'}`} />
                <span className="font-medium whitespace-nowrap">区域</span>
              </div>
              <div className={`w-6 h-3.5 rounded-full p-0.5 transition-colors relative flex items-center shrink-0 ${showFenceLayer ? 'bg-[#00e5ff] shadow-[0_0_8px_#00e5ff]' : 'bg-[#1b2b36]'
                }`}>
                <div className={`w-2.5 h-2.5 rounded-full bg-[#061833] shadow transform transition-transform duration-200 ${showFenceLayer ? 'translate-x-2.5' : 'translate-x-0'
                  }`} />
              </div>
            </button>

            {/* 4. 船只 (仅在全景视角 viewScope === 'yard' 时显示) */}
            {viewScope === 'yard' && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowShipDistributionLayer(prev => !prev);
                }}
                className={`w-full px-2 py-1.5 rounded-xl border text-xs flex items-center justify-between gap-1.5 cursor-pointer transition-all duration-200 ${showShipDistributionLayer
                  ? 'bg-gradient-to-r from-[#00d2ff]/25 to-[#0b2447]/90 border-[#00d2ff] text-white shadow-[0_0_12px_rgba(0,210,255,0.25)]'
                  : 'bg-[#0b2447]/40 border-[#1f4a7c]/60 text-[#8ab4f8] hover:border-[#00d2ff]/60 hover:text-white'
                  }`}
                title={showShipDistributionLayer ? "点击隐藏6个在建项目船只停放分布" : "点击显示6个在建项目船只停放分布"}
              >
                <div className="flex items-center gap-1.5">
                  <Ship className={`w-3.5 h-3.5 ${showShipDistributionLayer ? 'text-[#00e5ff]' : 'text-[#8ab4f8]'}`} />
                  <span className="font-medium whitespace-nowrap">船只</span>
                </div>
                <div className={`w-6 h-3.5 rounded-full p-0.5 transition-colors relative flex items-center shrink-0 ${showShipDistributionLayer ? 'bg-[#00e5ff] shadow-[0_0_8px_#00e5ff]' : 'bg-[#1b2b36]'
                  }`}>
                  <div className={`w-2.5 h-2.5 rounded-full bg-[#061833] shadow transform transition-transform duration-200 ${showShipDistributionLayer ? 'translate-x-2.5' : 'translate-x-0'
                    }`} />
                </div>
              </button>
            )}
            </div>

            {/* 🧭 可收放 3D视角 控制区（置于图层面板下方，不占用主屏顶部位置） */}
            <div className="bg-[#061833]/92 border border-[#00d2ff]/40 rounded-2xl p-1.5 shadow-[0_12px_32px_rgba(0,0,0,0.7),0_0_20px_rgba(0,210,255,0.15)] backdrop-blur-xl flex flex-col gap-1.5 w-full">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setIsViewControlExpanded((prev) => !prev);
                }}
                className={`w-full px-1.5 py-1 rounded-xl flex items-center justify-between gap-1 text-left cursor-pointer transition-all ${
                  isViewControlExpanded
                    ? 'bg-[#00d2ff]/18 text-white'
                    : 'hover:bg-white/5 text-[#e2f1ff]'
                }`}
                title={isViewControlExpanded ? '收起 3D视角 切换面板' : '展开 3D视角 切换与性能控制'}
              >
                <div className="flex items-center gap-1 min-w-0">
                  <OrbitIcon className="w-3.5 h-3.5 text-[#00e5ff] shrink-0" />
                  <span className="text-[10px] font-bold tracking-wider whitespace-nowrap">3D视角</span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {!isViewControlExpanded && (
                    <span className="text-[8px] font-mono text-[#00e5ff] bg-[#00e5ff]/10 px-1 py-0.2 rounded border border-[#00e5ff]/30">
                      {(viewScope === 'yard'
                        ? ({ overview: '鸟瞰', slipway: '船台', pier: '码头', top: '俯视' } as Record<string, string>)
                        : ({ overview: '轴测', side: '左舷', top: '甲板', stern: '艉部' } as Record<string, string>)
                      )[cameraPreset] || '视角'}
                    </span>
                  )}
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-[#00d2ff] transition-transform duration-200 ${
                      isViewControlExpanded ? 'rotate-180' : ''
                    }`}
                  />
                </div>
              </button>

              {isViewControlExpanded && (
                <div className="flex flex-col gap-1.5 pt-1 border-t border-[#1f4a7c]/60 animate-fadeIn">
                  <div className="grid grid-cols-2 gap-1">
                    {(viewScope === 'yard'
                      ? ([
                        { id: 'overview', label: '全景鸟瞰' },
                        { id: 'slipway', label: '船台重吊' },
                        { id: 'pier', label: '舾装码头' },
                        { id: 'top', label: '正顶俯视' },
                      ] as { id: YardCameraPreset; label: string }[])
                      : ([
                        { id: 'overview', label: '标准轴测' },
                        { id: 'side', label: '左舷平视' },
                        { id: 'top', label: '俯视甲板' },
                        { id: 'stern', label: '机舱艉部' },
                      ] as { id: YardCameraPreset; label: string }[])
                    ).map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setCameraPreset(item.id);
                          setPresetVersion((v) => v + 1);
                        }}
                        className={`px-1 py-1 rounded-lg text-[10px] font-medium transition-all cursor-pointer text-center whitespace-nowrap ${cameraPreset === item.id
                          ? 'bg-[#00d2ff]/25 text-white border border-[#00d2ff]/70 shadow-[0_0_8px_rgba(0,210,255,0.35)]'
                          : 'bg-[#0b2447]/45 text-[#8ab4f8] hover:text-white hover:bg-white/10 border border-[#1f4a7c]/50'
                          }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>

                  <div className="h-px bg-[#1f4a7c]/50" />

                  <div className="flex flex-col gap-1">
                    <button
                      type="button"
                      onClick={() => setIsAutoOrbit((prev) => !prev)}
                      className={`w-full px-2 py-1 rounded-lg text-[10px] font-medium transition-all cursor-pointer flex items-center justify-between ${isAutoOrbit
                        ? 'bg-[#00e676]/20 text-[#00e676] border border-[#00e676]/60'
                        : 'bg-[#0b2447]/45 text-[#8ab4f8] hover:text-white hover:bg-white/10 border border-[#1f4a7c]/50'
                        }`}
                      title="开启或关闭三维场景自动慢速巡航"
                    >
                      <span className="flex items-center gap-1.5">
                        <span className={`w-1.5 h-1.5 rounded-full ${isAutoOrbit ? 'bg-[#00e676] animate-pulse' : 'bg-[#8ab4f8]/60'}`} />
                        <span>自动巡航</span>
                      </span>
                      <span className="text-[9px] font-mono opacity-80">{isAutoOrbit ? 'ON' : 'OFF'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSimulateTide((prev) => !prev)}
                      className={`w-full px-2 py-1 rounded-lg text-[10px] font-medium transition-all cursor-pointer flex items-center justify-between ${simulateTide
                        ? 'bg-[#38bdf8]/25 text-[#38bdf8] border border-[#38bdf8]/70'
                        : 'bg-[#0b2447]/45 text-[#8ab4f8] hover:text-white hover:bg-white/10 border border-[#1f4a7c]/50'
                        }`}
                      title="开启或关闭潮汐水位涨落与船舶随波浮沉模拟"
                    >
                      <span className="flex items-center gap-1.5">
                        <Waves className="w-3 h-3" />
                        <span>模拟潮汐</span>
                      </span>
                      <span className="text-[9px] font-mono opacity-80">{simulateTide ? 'ON' : 'OFF'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setQualityMode(qualityMode === 'low' ? 'standard' : 'low')}
                      className={`w-full px-2 py-1 rounded-lg text-[10px] font-medium transition-all cursor-pointer flex items-center justify-between ${qualityMode === 'low'
                        ? 'bg-[#00e676]/20 text-[#00e676] border border-[#00e676]/70 shadow-[0_0_8px_rgba(0,230,118,0.28)]'
                        : 'bg-[#0b2447]/45 text-[#8ab4f8] hover:text-white hover:bg-white/10 border border-[#1f4a7c]/50'
                        }`}
                      title={
                        qualityMode === 'low'
                          ? '已开启低配流畅模式（关闭实时阴影与高精度水天特效，大幅降低内存和显卡占用），点击切回标准画质'
                          : '当前为标准画质，如电脑配置较低或觉得卡顿可点击切换至低配流畅模式'
                      }
                    >
                      <span className="flex items-center gap-1.5">
                        {qualityMode === 'low' ? <Zap className="w-3 h-3" /> : <Gauge className="w-3 h-3" />}
                        <span>{qualityMode === 'low' ? '低配流畅' : '低配模式'}</span>
                      </span>
                      <span className="text-[9px] font-mono opacity-80">{qualityMode === 'low' ? 'ON' : 'OFF'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setCameraPreset('overview');
                        setPresetVersion((v) => v + 1);
                      }}
                      className="w-full px-2 py-1 rounded-lg text-[10px] font-medium bg-[#0b2447]/45 text-[#8ab4f8] hover:text-[#00e5ff] hover:bg-white/10 border border-[#1f4a7c]/50 transition-colors cursor-pointer flex items-center justify-center gap-1"
                      title="重置默认视角 (支持左键旋转 / 右键平移 / 滚轮缩放)"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>重置默认视角</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* 🎯 仅当用户主动点击设备类型筛选时弹出二级多选菜单，选择后可收起 */}
          {showDeviceLayer && showDeviceCategoryMenu && (
            <div
              onClick={(e) => e.stopPropagation()}
              onMouseDown={(e) => e.stopPropagation()}
              className="bg-[#061833]/95 border border-[#00e5ff]/70 rounded-2xl p-2.5 min-w-[172px] shadow-[0_12px_32px_rgba(0,0,0,0.75),0_0_20px_rgba(0,229,255,0.28)] backdrop-blur-xl flex flex-col gap-1.5 animate-fadeIn transition-all duration-200 z-50"
            >
              <div className="text-[11px] text-[#8ab4f8] px-1.5 pb-1.5 font-bold border-b border-[#1f4a7c]/60 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Radio className="w-3.5 h-3.5 text-[#00e5ff]" />
                  <span className="text-white">设备分类筛选</span>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowDeviceCategoryMenu(false);
                  }}
                  className="text-[#8ab4f8] hover:text-white p-0.5 rounded hover:bg-white/10 transition-colors cursor-pointer"
                  title="收起筛选面板"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* 全部 */}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedDeviceCategories(
                    selectedDeviceCategories.length === 4
                      ? []
                      : ['main_station', 'gas_detector', 'alarm', 'camera']
                  );
                }}
                className={`px-2.5 py-1.5 rounded-lg text-xs text-left font-medium transition-all flex items-center justify-between gap-2 cursor-pointer ${selectedDeviceCategories.length === 4
                  ? 'text-[#00e5ff] font-bold bg-[#00e5ff]/20 border border-[#00e5ff]/50 shadow-[0_0_10px_rgba(0,229,255,0.25)]'
                  : 'text-[#d0e5ea] border border-transparent hover:text-white hover:bg-white/10'
                  }`}
              >
                <span>全部类型 ({allCurrentSpatialDevices.length})</span>
                {selectedDeviceCategories.length === 4 && (
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#00e5ff] shrink-0" />
                )}
              </button>

              {([
                { key: 'main_station', label: '主基站', color: '#00e5ff' },
                { key: 'gas_detector', label: '气体探测器', color: '#f59e0b' },
                { key: 'alarm', label: '声光报警器', color: '#ff3d00' },
                { key: 'camera', label: '摄像头', color: '#00e676' },
              ] as const).map((item) => {
                const isActive = selectedDeviceCategories.includes(item.key);
                const count = allCurrentSpatialDevices.filter((d) => d.category === item.key).length;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedDeviceCategories((prev) =>
                        prev.includes(item.key)
                          ? prev.filter((c) => c !== item.key)
                          : [...prev, item.key]
                      );
                    }}
                    className={`px-2.5 py-1.5 rounded-lg text-xs text-left font-medium transition-all flex items-center justify-between gap-2 cursor-pointer ${isActive
                      ? 'text-[#00e5ff] font-bold bg-[#00e5ff]/18 border border-[#00e5ff]/50 shadow-[0_0_10px_rgba(0,229,255,0.2)]'
                      : 'text-[#d0e5ea] border border-transparent hover:text-white hover:bg-white/10'
                      }`}
                  >
                    <span className="flex items-center gap-1.5 whitespace-nowrap">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: item.color }}
                      />
                      <span>{item.label}</span>
                      <span className="text-[10px] text-[#8ab4f8]/80 font-mono">({count})</span>
                    </span>
                    {isActive && (
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#00e5ff] shrink-0" />
                    )}
                  </button>
                );
              })}

              <div className="pt-1 mt-0.5 border-t border-[#1f4a7c]/50 flex items-center justify-between gap-1.5">
                <span className="text-[10px] text-[#8ab4f8] px-1">
                  已选 {selectedDeviceCategories.length} 类
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowDeviceCategoryMenu(false);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-[#00e5ff]/20 hover:bg-[#00e5ff]/35 border border-[#00e5ff]/60 text-[11px] font-bold text-[#00e5ff] cursor-pointer transition-all"
                >
                  确认并收起
                </button>
              </div>
            </div>
          )}

          {/* 🎯 当处于造船项目且展开模型分层时，在图层控制面板右侧弹出模型分层切换选择面板 */}
          {isPanelsVisible && viewScope === 'project' && showModelLevelMenu && (
            <div
              onClick={(e) => e.stopPropagation()}
              onMouseDown={(e) => e.stopPropagation()}
              className="bg-[#061833]/95 border border-[#00e5ff] rounded-2xl p-2 min-w-[235px] max-h-[340px] overflow-y-auto shadow-[0_12px_36px_rgba(0,0,0,0.85),0_0_20px_rgba(0,229,255,0.35)] backdrop-blur-xl flex flex-col gap-1 animate-fadeIn z-50 whitespace-nowrap"
            >
              <div className="text-[11px] font-bold text-[#8ab4f8] px-2 py-1 border-b border-[#1f4a7c]/60 mb-1 flex items-center justify-between gap-3">
                <div className="flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-[#00e5ff]" />
                  <span className="text-white font-bold">造船项目模型分层</span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowModelLevelMenu(false)}
                  className="text-[#8ab4f8] hover:text-white p-0.5 rounded hover:bg-white/10 transition-colors cursor-pointer"
                  title="收起分层面板"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="space-y-1">
                {SHIP_MODEL_LEVELS.map((lvl) => {
                  const isSelected = lvl.id === selectedModelLevel;
                  return (
                    <div
                      key={lvl.id}
                      onClick={() => {
                        setSelectedModelLevel(lvl.id);
                        setSelectedFloor('all');
                        setShowModelLevelMenu(false);
                      }}
                      className={`p-2 rounded-xl cursor-pointer transition-all flex items-center justify-between gap-3 ${isSelected
                        ? 'bg-gradient-to-r from-[#00d2ff]/25 to-[#0c315e]/90 border border-[#00e5ff] shadow-[0_0_12px_rgba(0,229,255,0.3)] text-white'
                        : 'hover:bg-[#0b2447] border border-transparent hover:border-[#1f4a7c] text-[#8ab4f8]'
                        }`}
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0 shadow-[0_0_8px_currentColor]"
                          style={{ backgroundColor: lvl.color, color: lvl.color }}
                        ></span>
                        <div className="flex flex-col">
                          <span className={`text-xs font-bold ${isSelected ? 'text-[#00e5ff]' : 'text-[#e2f1ff]'}`}>
                            {lvl.name}
                          </span>
                          <span className="text-[10px] text-[#8ab4f8]/80 mt-0.5">
                            {lvl.elevation} · {lvl.description}
                          </span>
                        </div>
                      </div>

                      {isSelected && (
                        <CheckCircle2 className="w-4 h-4 text-[#00e5ff] shrink-0" />
                      )}
                    </div>
                  );
                })}
              </div>

              {/* 快捷重置按钮 */}
              {selectedModelLevel !== 'all' && (
                <div className="pt-1 mt-1 border-t border-[#1f4a7c]/40 flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedModelLevel('all');
                      setShowModelLevelMenu(false);
                    }}
                    className="text-[10px] text-[#00e5ff] hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <span>恢复全船透视</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* ===================== 左侧面板 (向左滑入/滑出，全屏下按视口长宽自适应比例) ===================== */}
        <div
          className={`w-[var(--hud-col-w,330px)] h-full min-h-0 flex flex-col gap-[clamp(6px,0.85vh,14px)] shrink-0 transition-all duration-500 ease-in-out relative pointer-events-auto ${isPanelsVisible ? 'translate-x-0 opacity-100' : '-translate-x-[120%] opacity-0 pointer-events-none'
            }`}
        >

          {/* 左1: 人员到岗概览 */}
          <SciFiPanel
            title={viewScope === 'yard' ? "人员到岗概览" : `${currentProject.shipType}人员到岗概览`}
            icon={<Crosshair className="w-3.5 h-3.5" />}
            className="flex-[21_21_0%] min-h-[122px] max-h-[235px]"
          >
            <div className="flex items-center h-full gap-[clamp(8px,0.9vw,16px)]">
              {/* 左侧人员大头像光环 */}
              <div className="flex flex-col items-center justify-center pl-1 shrink-0">
                <div className="w-[clamp(48px,4.8vh,74px)] h-[clamp(48px,4.8vh,74px)] rounded-full border-2 border-[#00d2ff] shadow-[0_0_16px_rgba(0,210,255,0.45)] flex items-center justify-center bg-[#071d3d] relative">
                  <div className="absolute inset-1 rounded-full border border-dashed border-[#00d2ff]/50 animate-spin" style={{ animationDuration: '12s' }}></div>
                  <User className="w-[clamp(22px,2.4vh,34px)] h-[clamp(22px,2.4vh,34px)] text-[#00d2ff]" />
                </div>
                <div className="mt-1 text-[clamp(10px,0.7vw,12px)] text-[#8ab4f8] whitespace-nowrap">
                  人员总数 <span className="text-[#00d2ff] font-bold font-mono text-[clamp(13px,0.95vw,16px)] ml-0.5">{currentTotal}</span>
                </div>
              </div>

              {/* 右侧2行状态卡片 */}
              <div className="flex-1 flex flex-col justify-center gap-[clamp(6px,0.75vh,12px)] min-w-0">
                <div className="flex items-center justify-between bg-[#0b2447]/90 border border-[#1e4976]/80 px-[clamp(8px,0.8vw,14px)] py-[clamp(5px,0.75vh,10px)] rounded-xl whitespace-nowrap">
                  <div className="flex items-center gap-1.5 text-[clamp(11px,0.75vw,13px)] text-[#8ab4f8] whitespace-nowrap">
                    <div className="w-4 h-4 rounded-full bg-blue-600/30 flex items-center justify-center shrink-0">
                      <Users className="w-2.5 h-2.5 text-[#00d2ff]" />
                    </div>
                    <span className="whitespace-nowrap">实到人数</span>
                  </div>
                  <span className="font-mono text-[#00d2ff] font-bold text-[clamp(13px,0.98vw,18px)] whitespace-nowrap ml-1">{currentOnDuty}</span>
                </div>

                <div className="flex items-center justify-between bg-[#0b2447]/90 border border-[#1e4976]/80 px-[clamp(8px,0.8vw,14px)] py-[clamp(5px,0.75vh,10px)] rounded-xl whitespace-nowrap">
                  <div className="flex items-center gap-1.5 text-[clamp(11px,0.75vw,13px)] text-[#8ab4f8] whitespace-nowrap">
                    <div className="w-4 h-4 rounded-full bg-amber-500/30 flex items-center justify-center shrink-0">
                      <User className="w-2.5 h-2.5 text-[#ffb300]" />
                    </div>
                    <span className="whitespace-nowrap">未到人数</span>
                  </div>
                  <span className="font-mono text-[#ffb300] font-bold text-[clamp(13px,0.98vw,18px)] whitespace-nowrap ml-1">{currentOffDuty}</span>
                </div>
              </div>
            </div>
          </SciFiPanel>

          {/* 左2: 部门/班组分布 (流动条与数据区科技蓝风格统一) */}
          <SciFiPanel
            title="部门/班组分布"
            icon={<Layers className="w-3.5 h-3.5" />}
            className="flex-[49_49_0%] min-h-[168px]"
          >
            <div className="flex flex-col gap-[clamp(6px,0.75vh,11px)] h-full min-h-0 overflow-y-auto pr-1 custom-scrollbar justify-start pt-0.5">
              {currentDistribution.map((item, index) => {
                const percent = Math.min(100, Math.max(6, (item.value / item.max) * 100));
                return (
                  <div key={index} className="flex items-center text-[clamp(10px,0.72vw,13px)] whitespace-nowrap bg-[#0b2447]/60 hover:bg-[#0f3466]/80 rounded-xl px-[clamp(8px,0.7vw,12px)] py-[clamp(5px,0.65vh,9px)] border border-[#1e4976]/60 transition-all group shrink-0">
                    <div className="flex items-center gap-1.5 w-[clamp(76px,6.5vw,116px)] shrink-0 whitespace-nowrap truncate">
                      <div className="w-1.5 h-1.5 rounded-full bg-[#00d2ff] shadow-[0_0_6px_#00d2ff] group-hover:scale-125 transition-transform shrink-0"></div>
                      <span className="text-[#8ab4f8] group-hover:text-white truncate font-medium">{item.name}</span>
                    </div>

                    {/* 流动条样式与数据区统一 */}
                    <div className="flex-1 h-[clamp(8px,0.85vh,12px)] bg-[#061833] mx-2 rounded-full overflow-hidden border border-[#19426f] shadow-[inset_0_1px_3px_rgba(0,0,0,0.8)] relative p-[1px]">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#0284c7] via-[#00a8e8] to-[#00d2ff] relative transition-all duration-500 shadow-[0_0_8px_rgba(0,210,255,0.7)]"
                        style={{ width: `${percent}%` }}
                      >
                        {/* 流动微光脉冲 */}
                        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/30 to-transparent animate-pulse"></div>
                        {/* 流光端部发光球 */}
                        <div className="absolute right-0 top-0 bottom-0 w-2 bg-white rounded-full shadow-[0_0_8px_#ffffff,0_0_12px_#00d2ff]"></div>
                      </div>
                    </div>

                    {/* 人数数据 */}
                    <div className="w-[clamp(42px,3.2vw,58px)] text-right font-mono text-[#00d2ff] group-hover:text-white shrink-0 font-bold whitespace-nowrap">
                      {item.value}<span className="text-[10px] text-[#8ab4f8] ml-0.5 font-normal">人</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </SciFiPanel>

          {/* 左3: 人员结构分布 */}
          <SciFiPanel
            title="人员结构分布"
            icon={<Users className="w-3.5 h-3.5" />}
            className="flex-[30_30_0%] min-h-[148px] max-h-[280px] shrink-0"
          >
            <div className="flex items-center h-full min-h-0 gap-[clamp(4px,0.6vw,12px)]">
              {/* 环形图 */}
              <div className="w-[clamp(98px,38%,170px)] h-full min-h-[104px] relative shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={currentTypeData}
                      innerRadius="54%"
                      outerRadius="82%"
                      paddingAngle={4}
                      dataKey="value"
                      stroke="none"
                    >
                      {currentTypeData.map((entry, index) => (
                        <Cell key={`cell-type-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none whitespace-nowrap">
                  <span className="text-[clamp(14px,1.05vw,21px)] font-bold font-mono text-white leading-none">{currentTotal}</span>
                  <span className="text-[clamp(9px,0.62vw,11px)] text-[#8ab4f8] mt-0.5">总人数</span>
                </div>
              </div>

              {/* 图例 */}
              <div className="flex-1 flex flex-col gap-[clamp(4px,0.65vh,10px)] justify-center pl-1 min-w-0">
                {currentTypeData.map((item, index) => {
                  const count = item.count ?? Math.round((item.value / 100) * currentTotal);
                  return (
                    <div key={index} className="flex items-center justify-between text-[clamp(10px,0.72vw,13px)] whitespace-nowrap">
                      <div className="flex items-center gap-1.5 text-[#8ab4f8] whitespace-nowrap min-w-0">
                        <div className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: item.color }}></div>
                        <span className="whitespace-nowrap truncate">{item.name}</span>
                      </div>
                      <div className="flex items-center gap-1.5 font-mono whitespace-nowrap ml-1">
                        <span className="text-[#00d2ff] font-bold">{count}<span className="text-[10px] text-[#8ab4f8] font-normal ml-0.5">人</span></span>
                        <span className="text-[#8ab4f8] text-[clamp(9px,0.64vw,11px)]">({item.value}%)</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </SciFiPanel>

        </div>

        {/* ===================== 中间全景/船模交互与悬浮数据概览 ===================== */}
        <div className="flex-1 flex flex-col relative min-w-0 pointer-events-none">

          {/* 中间上层漫游控制 */}
          <div className="flex-1 relative">
            {/* 隐藏数据面板状态下的全景漫游提示气泡（仅普通模式可进入） */}
            {!exhibitionMode && !isPanelsVisible && (
              <div
                onClick={(e) => {
                  e.stopPropagation();
                  setIsPanelsVisible(true);
                }}
                className="absolute bottom-6 left-1/2 -translate-x-1/2 bg-[#061833]/90 border border-[#00d2ff] backdrop-blur-md px-5 py-2 rounded-full shadow-[0_0_20px_rgba(0,210,255,0.4)] flex items-center gap-2.5 text-xs sm:text-sm text-[#e2f1ff] z-30 pointer-events-auto cursor-pointer whitespace-nowrap animate-bounce"
              >
                <Eye className="w-4 h-4 text-[#00d2ff]" />
                <span>
                  {viewScope === 'yard' ? '厂区全景漫游模式' : `${currentProject.name} 3D孪生漫游模式`} · 点击任意背景或此处恢复数据面板
                </span>
              </div>
            )}

          </div>

          {/* 展厅展示模式：厂区全景和造船项目切换按钮独立常驻放在厂区今日数据概览上方正中间 */}
          {exhibitionMode && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="flex justify-center items-center gap-2.5 mb-2.5 z-30 pointer-events-auto relative shrink-0"
            >
              <div className="flex items-center bg-[#061833]/92 backdrop-blur-xl p-1 rounded-full border border-[#00d2ff]/60 shadow-[0_6px_24px_rgba(0,0,0,0.65),0_0_18px_rgba(0,210,255,0.28)] shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setViewScope('yard');
                    setIsProjectDropdownOpen(false);
                  }}
                  className={`px-4 py-1.5 text-xs font-bold tracking-wider transition-all duration-200 rounded-full flex items-center gap-1.5 whitespace-nowrap cursor-pointer active:scale-95 ${viewScope === 'yard'
                    ? 'text-white bg-gradient-to-r from-blue-600 to-cyan-500 shadow-[0_0_14px_rgba(0,210,255,0.7)]'
                    : 'text-[#8ab4f8] hover:text-white hover:bg-[#0c315e]/50'
                    }`}
                >
                  <Building2 className="w-3.5 h-3.5" />
                  <span>厂区全景</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setViewScope('project');
                    setShowModelLevelMenu(true);
                  }}
                  className={`px-4 py-1.5 text-xs font-bold tracking-wider transition-all duration-200 rounded-full flex items-center gap-1.5 whitespace-nowrap cursor-pointer active:scale-95 ${viewScope === 'project'
                    ? 'text-white bg-gradient-to-r from-blue-600 to-cyan-500 shadow-[0_0_14px_rgba(0,210,255,0.7)]'
                    : 'text-[#8ab4f8] hover:text-white hover:bg-[#0c315e]/50'
                    }`}
                >
                  <Ship className="w-3.5 h-3.5" />
                  <span>造船项目</span>
                </button>
              </div>

              {viewScope === 'project' && (
                <div className="relative shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setIsProjectDropdownOpen(prev => !prev);
                      setIsExitAuthOpen(false);
                    }}
                    className="flex items-center gap-1.5 bg-[#0a264a]/95 hover:bg-[#0f3466] border border-[#00d2ff]/80 px-3.5 py-1.5 rounded-full text-xs text-[#e2f1ff] shadow-[0_0_14px_rgba(0,210,255,0.32)] transition-all cursor-pointer active:scale-95"
                  >
                    <Anchor className="w-3.5 h-3.5 text-[#00d2ff] shrink-0" />
                    <span className="font-bold text-[#00d2ff] max-w-[180px] truncate">{currentProject.name}</span>
                    <ChevronUp className={`w-3.5 h-3.5 text-[#00d2ff] transition-transform duration-200 shrink-0 ${isProjectDropdownOpen ? 'rotate-180' : ''}`} />
                  </button>

                  {isProjectDropdownOpen && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="absolute bottom-full mb-2.5 left-1/2 -translate-x-1/2 w-80 bg-[#061833]/96 border border-[#00d2ff] rounded-2xl shadow-[0_-10px_34px_rgba(0,0,0,0.85),0_0_20px_rgba(0,210,255,0.38)] backdrop-blur-xl p-2 z-50 animate-fadeIn text-left"
                    >
                      <div className="text-[10px] font-bold text-[#8ab4f8] px-2.5 py-1 uppercase tracking-wider border-b border-[#1f4a7c]/60 mb-1 flex items-center justify-between">
                        <span>选择造船项目模型</span>
                        <span className="text-[#00d2ff]">共 {projectListConfig.length} 个在建项目</span>
                      </div>

                      <div className="space-y-1 max-h-64 overflow-y-auto pr-1">
                        {projectListConfig.map((prj) => {
                          const isSelected = prj.id === selectedProjectId;
                          return (
                            <div
                              key={prj.id}
                              onClick={() => {
                                setSelectedProjectId(prj.id);
                                setIsProjectDropdownOpen(false);
                              }}
                              className={`p-2 rounded-xl cursor-pointer transition-all flex items-center justify-between ${isSelected
                                ? 'bg-gradient-to-r from-[#19528f]/90 to-[#0c315e]/90 border border-[#00d2ff] shadow-[0_0_12px_rgba(0,210,255,0.4)]'
                                : 'hover:bg-[#0b2447] border border-transparent hover:border-[#1f4a7c]'
                                }`}
                            >
                              <div className="flex flex-col min-w-0 pr-2">
                                <div className="flex items-center gap-1.5">
                                  <Ship className={`w-3.5 h-3.5 shrink-0 ${isSelected ? 'text-[#00d2ff]' : 'text-[#8ab4f8]'}`} />
                                  <span className={`text-xs font-bold truncate ${isSelected ? 'text-white' : 'text-[#e2f1ff]'}`}>
                                    {prj.name}
                                  </span>
                                </div>
                                <div className="flex items-center gap-2 text-[10px] text-[#8ab4f8] mt-1">
                                  <span>{prj.shipCode}</span>
                                  <span>·</span>
                                  <span className="text-[#00d2ff]">{prj.dockingArea}</span>
                                </div>
                              </div>

                              <div className="text-right shrink-0">
                                <div className="text-[11px] font-mono font-bold text-[#00e676]">{prj.progress}%</div>
                                <span className="text-[9px] text-[#557696]">{prj.phase}</span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* 底部：今日数据概览横幅 (向下滑入/滑出，全屏下自适应合理长宽比例) */}
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-[clamp(560px,62vw,1200px)] mx-auto bg-[#061833]/85 border border-[#1f4a7c]/80 backdrop-blur-md rounded-2xl p-[clamp(8px,0.85vw,16px)] shadow-[0_4px_24px_rgba(0,0,0,0.5),inset_0_0_20px_rgba(31,74,124,0.35)] relative shrink-0 transition-all duration-500 ease-in-out cursor-default pointer-events-auto ${isPanelsVisible ? 'translate-y-0 opacity-100' : 'translate-y-[140%] opacity-0 pointer-events-none'
              }`}
          >
            {/* 四角圆润发光装饰 */}
            <div className="absolute top-1.5 left-1.5 w-3 h-3 border-t-2 border-l-2 border-[#00d2ff]/80 rounded-tl-lg pointer-events-none"></div>
            <div className="absolute top-1.5 right-1.5 w-3 h-3 border-t-2 border-r-2 border-[#00d2ff]/80 rounded-tr-lg pointer-events-none"></div>
            <div className="absolute bottom-1.5 left-1.5 w-3 h-3 border-b-2 border-l-2 border-[#00d2ff]/80 rounded-bl-lg pointer-events-none"></div>
            <div className="absolute bottom-1.5 right-1.5 w-3 h-3 border-b-2 border-r-2 border-[#00d2ff]/80 rounded-br-lg pointer-events-none"></div>

            {/* 标题栏 */}
            <div className="flex items-center justify-between pb-[clamp(4px,0.5vh,8px)] mb-[clamp(4px,0.5vh,8px)] border-b border-[#1f4a7c]/60 px-1 whitespace-nowrap">
              <div className="flex items-center gap-1.5 whitespace-nowrap">
                <Activity className="w-3.5 h-3.5 text-[#00d2ff] shrink-0" />
                <span className="text-[clamp(11px,0.78vw,14px)] font-bold text-[#e2f1ff] tracking-wider whitespace-nowrap">
                  {viewScope === 'yard' ? '厂区今日数据概览' : `${currentProject.name} 今日数据概览`}
                </span>
              </div>
            </div>

            {/* 数据概览维度列表 (厂区4维度 / 项目5维度) */}
            <div className={`grid ${viewScope === 'yard' ? 'grid-cols-4' : 'grid-cols-5'} divide-x divide-[#1f4a7c]/60 pt-0.5`}>
              {(viewScope === 'yard' ? [
                {
                  label: '实时在场人数',
                  value: `${currentOnDuty.toLocaleString()} 人`,
                  icon: Users,
                  iconBg: 'bg-blue-600/30 text-[#00d2ff] border-blue-500/40'
                },
                {
                  label: '安装设备数',
                  value: `${currentDeviceSummary.total} 台`,
                  icon: Cpu,
                  iconBg: 'bg-cyan-500/30 text-[#00d2ff] border-cyan-500/40'
                },
                {
                  label: '电子围栏个数及事件数',
                  value: `${(YARD_ELECTRONIC_FENCES || []).length} 个 / 12 起`,
                  icon: ShieldAlert,
                  iconBg: 'bg-amber-500/30 text-[#ffb300] border-amber-500/40'
                },
                {
                  label: '告警信息数',
                  value: `${currentAlarmCount} 起`,
                  icon: Bell,
                  iconBg: 'bg-red-500/30 text-[#ff1744] border-red-500/40'
                },
              ] : [
                {
                  label: '当前项目阶段信息',
                  value: `${currentProject.phase}`,
                  icon: Clock,
                  iconBg: 'bg-emerald-500/30 text-[#00e676] border-emerald-500/40'
                },
                {
                  label: '实时在船人数',
                  value: `${currentOnDuty + (currentProject.unknownPersonnel || 0)} 人`,
                  icon: Users,
                  iconBg: 'bg-blue-600/30 text-[#00d2ff] border-blue-500/40',
                  subMetrics: [
                    { label: '有标签', value: `${currentOnDuty}人`, dotColor: 'bg-[#00d2ff]', textColor: 'text-[#00d2ff]' },
                    { label: '无标签', value: `${currentProject.unknownPersonnel || 0}人`, dotColor: 'bg-[#ffb300]', textColor: 'text-[#ffb300]' },
                  ]
                },
                {
                  label: '安装设备数',
                  value: `${currentDeviceSummary.total} 台`,
                  icon: Cpu,
                  iconBg: 'bg-cyan-500/30 text-[#00d2ff] border-cyan-500/40'
                },
                {
                  label: '电子围栏个数及事件数',
                  value: `${(PROJECT_ELECTRONIC_FENCES[currentProject.id] || []).length || 3} 个 / ${currentProject.alerts.length} 起`,
                  icon: ShieldAlert,
                  iconBg: 'bg-amber-500/30 text-[#ffb300] border-amber-500/40'
                },
                {
                  label: '告警信息数',
                  value: `${currentProject.alarmPersonnel} 起`,
                  icon: Bell,
                  iconBg: 'bg-red-500/30 text-[#ff1744] border-red-500/40'
                },
              ]).map((item: {
                label: string;
                value: string;
                icon: any;
                iconBg: string;
                subMetrics?: { label: string; value: string; dotColor: string; textColor: string }[];
              }, idx) => (
                <div key={idx} className="flex flex-col px-[clamp(6px,0.9vw,18px)] first:pl-1 last:pr-1 whitespace-nowrap min-w-0">
                  <div className="flex items-center gap-1.5 text-[clamp(10px,0.7vw,13px)] text-[#8ab4f8] whitespace-nowrap">
                    <div className={`w-[clamp(16px,1.15vw,22px)] h-[clamp(16px,1.15vw,22px)] rounded-full border flex items-center justify-center shrink-0 ${item.iconBg}`}>
                      <item.icon className="w-[clamp(10px,0.7vw,13px)] h-[clamp(10px,0.7vw,13px)]" />
                    </div>
                    <span className="whitespace-nowrap truncate">{item.label}</span>
                  </div>

                  <div className="text-[clamp(14px,1.1vw,21px)] font-bold font-mono text-[#e2f1ff] mt-[clamp(2px,0.4vh,6px)] tracking-tight whitespace-nowrap truncate">
                    {item.value}
                  </div>

                  {item.subMetrics && item.subMetrics.length > 0 && (
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] leading-tight">
                      {item.subMetrics.map((sub, sIdx) => (
                        <span key={sIdx} className="inline-flex items-center gap-1 text-[#8ab4f8] whitespace-nowrap">
                          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${sub.dotColor}`} />
                          <span>
                            {sub.label} <b className={`font-mono ${sub.textColor}`}>{sub.value}</b>
                          </span>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

        </div>

        {/* ===================== 右侧面板 (向右滑入/滑出，全屏下按视口长宽自适应比例) ===================== */}
        <div
          className={`w-[var(--hud-col-w,330px)] h-full min-h-0 flex flex-col gap-[clamp(6px,0.85vh,14px)] shrink-0 transition-all duration-500 ease-in-out pointer-events-auto ${isPanelsVisible ? 'translate-x-0 opacity-100' : 'translate-x-[120%] opacity-0 pointer-events-none'
            }`}
        >

          {/* 右1: 实时告警信息 (支持环境气体与人员违规检测，支持自动平滑轮播与弹窗展开) */}
          <SciFiPanel
            title={viewScope === 'yard' ? "实时告警信息" : `${currentProject.shipType}实时告警信息`}
            icon={<ShieldAlert className="w-3.5 h-3.5 text-[#ff1744]" />}
            extra={
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setIsAlarmListModalOpen(true);
                }}
                className="text-[11px] text-[#00d2ff] hover:text-white hover:underline cursor-pointer whitespace-nowrap bg-[#00d2ff]/10 hover:bg-[#00d2ff]/20 px-1.5 py-0.5 rounded border border-[#00d2ff]/30 transition-all flex items-center gap-0.5"
                title="查看今日全量告警信息列表"
              >
                <span>更多</span>
                <span>&gt;</span>
              </button>
            }
            className="flex-[34_34_0%] min-h-[164px]"
          >
            {/* 今日预警统计：普通模式展示三种数据统计，展厅展示模式移除未处理统计 */}
            <div className="text-[11px] mb-1.5 pb-1.5 border-b border-[#1f4a7c]/40 flex items-center justify-between whitespace-nowrap gap-1">
              <div className="flex items-center gap-1">
                <span className="text-[#8ab4f8]">今日告警:</span>
                <span className="text-white font-bold font-mono text-xs">{todayAlertCount}</span>
                <span className="text-[10px] text-[#8ab4f8]">起</span>
              </div>
              {!exhibitionMode && (
                <div className="flex items-center gap-1 bg-red-950/60 px-1.5 py-0.5 rounded-md border border-red-500/40">
                  <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse shrink-0"></span>
                  <span className="text-red-300 text-[10px]">未处理:</span>
                  <span className="text-red-400 font-bold font-mono text-xs">{unhandledAlertCount}</span>
                  <span className="text-[9px] text-red-300/70">起</span>
                </div>
              )}
              <div className="flex items-center gap-1 bg-emerald-950/50 px-1.5 py-0.5 rounded-md border border-emerald-500/40">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0"></span>
                <span className="text-emerald-300 text-[10px]">已处理:</span>
                <span className="text-emerald-400 font-bold font-mono text-xs">{handledAlertCount}</span>
                <span className="text-[9px] text-emerald-300/70">起</span>
              </div>
            </div>

            {/* 告警自动轮播列表 (未处理告警按严重程度与时间优先固定排在前面，已处理告警排在后面) */}
            <div
              ref={alertsScrollRef}
              onMouseEnter={() => setIsAlertsHovered(true)}
              onMouseLeave={() => setIsAlertsHovered(false)}
              className="flex-1 overflow-y-auto space-y-1.5 pr-0.5 scrollbar-thin scrollbar-thumb-[#1f4a7c] scroll-smooth"
            >
              {displayedSortedAlerts.length === 0 ? (
                <div className="h-full min-h-[72px] flex items-center justify-center text-[11px] text-[#8ab4f8]/70">
                  暂无可展示的告警记录
                </div>
              ) : displayedSortedAlerts.map((alert, idx) => {
                const isEnv = alert.category === 'environment';
                const isResolved = alert.status === 'resolved';
                return (
                  <div
                    key={alert.id || idx}
                    className={`flex items-center text-[11px] py-1 px-2 rounded-xl border transition-colors whitespace-nowrap cursor-pointer group ${isResolved
                      ? 'bg-[#081d3a]/50 hover:bg-[#0b2447] border-[#1a4473]/40 opacity-75'
                      : alert.dangerLevel === 'high'
                        ? 'bg-[#0b2447]/90 hover:bg-[#0f3466] border-red-500/40 hover:border-red-500 shadow-[0_0_8px_rgba(239,68,68,0.15)]'
                        : 'bg-[#0b2447]/90 hover:bg-[#0f3466] border-amber-500/40 hover:border-amber-500'
                      }`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveAlarmModalData({
                        id: alert.id || `ALERT-${idx + 1}`,
                        time: alert.time,
                        name: alert.name,
                        workerId: alert.workerId || `W-${idx + 1}`,
                        role: alert.role || (isEnv ? '环境探测设备' : '作业人员'),
                        reason: alert.reason,
                        location: alert.location,
                        projectName: viewScope === 'yard' ? '江南造船厂区' : currentProject.name,
                        dangerLevel: alert.dangerLevel || 'high',
                        gasReading: alert.gasReading || (isEnv ? '环境超标警报' : 'AI违章抓拍'),
                        deviceLinked: alert.deviceLinked || '现场声光报警仪与中枢系统',
                        status: alert.status || 'pending'
                      });
                    }}
                  >
                    {/* 分类小图标与状态指示 */}
                    {isResolved ? (
                      <CheckCircle2 className="w-3 h-3 text-emerald-400 mr-1 shrink-0" />
                    ) : isEnv ? (
                      <Wind className="w-3 h-3 text-cyan-400 mr-1 shrink-0 animate-pulse" />
                    ) : (
                      <Bell className="w-3 h-3 text-[#ff1744] mr-1 shrink-0 animate-bounce" />
                    )}

                    {/* 状态徽章：未处理 / 已处理 */}
                    <span className={`text-[9px] px-1 py-0.2 rounded mr-1 font-bold shrink-0 ${isResolved
                      ? 'bg-emerald-950 text-emerald-300 border border-emerald-500/40'
                      : alert.dangerLevel === 'high'
                        ? 'bg-red-950 text-red-300 border border-red-500/50'
                        : 'bg-amber-950 text-amber-300 border border-amber-500/50'
                      }`}>
                      {isResolved ? '已处理' : '未处理'}
                    </span>

                    {/* 类别微标签 */}
                    <span className={`text-[9px] px-1 py-0.2 rounded mr-1 font-medium shrink-0 ${isEnv
                      ? 'bg-cyan-950/70 text-cyan-300 border border-cyan-500/30'
                      : 'bg-indigo-950/70 text-indigo-300 border border-indigo-500/30'
                      }`}>
                      {isEnv ? '环境' : '人员'}
                    </span>

                    {/* 时间 */}
                    <span className="font-mono text-[#8ab4f8] w-9 shrink-0 whitespace-nowrap">{alert.time}</span>

                    {/* 主体 */}
                    <span className="w-14 truncate text-[#e2f1ff] font-medium shrink-0 whitespace-nowrap" title={alert.name}>
                      {alert.name}
                    </span>

                    {/* 告警内容 */}
                    <span className={`flex-1 truncate px-1 whitespace-nowrap font-medium ${isResolved ? 'text-slate-300' : 'text-[#ffb300] group-hover:text-white'
                      }`} title={alert.reason}>
                      {alert.reason}
                    </span>

                    {/* 位置 */}
                    <span className="text-[#8ab4f8] shrink-0 text-right text-[10px] whitespace-nowrap max-w-[55px] truncate" title={alert.location}>
                      {alert.location}
                    </span>
                  </div>
                );
              })}
            </div>
          </SciFiPanel>

          {/* 右2: 近7日告警趋势 (右上角“人员与环境事件合计数字眼”已删除) */}
          <SciFiPanel
            title="近7日告警趋势"
            icon={<TrendingUp className="w-3.5 h-3.5 text-[#ff1744]" />}
            className="flex-[29_29_0%] min-h-[150px] max-h-[280px] shrink-0"
          >
            <div className="flex-1 min-h-[96px] h-full w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={currentAlarmTrendData} margin={{ top: 8, right: 8, left: -22, bottom: 0 }}>
                  <defs>
                    <linearGradient id="colorAlarmTotal" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#ff1744" stopOpacity={0.45} />
                      <stop offset="95%" stopColor="#ff1744" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="2 2" stroke="#19426f" vertical={false} />
                  <XAxis dataKey="day" stroke="#8ab4f8" fontSize={9} tickLine={false} axisLine={false} />
                  <YAxis stroke="#8ab4f8" fontSize={9} tickLine={false} axisLine={false} />
                  <RechartsTooltip
                    contentStyle={{ backgroundColor: 'rgba(6, 24, 51, 0.95)', border: '1px solid #ff1744', color: '#e2f1ff', borderRadius: '12px', fontSize: '11px' }}
                    formatter={(value: any, name: any) => [`${value} 起`, name]}
                    labelFormatter={(label: any) => `日期: ${label}`}
                  />
                  <Area
                    type="monotone"
                    dataKey="告警总数"
                    stroke="#ff1744"
                    fillOpacity={1}
                    fill="url(#colorAlarmTotal)"
                    strokeWidth={2}
                    dot={{ r: 3, fill: '#ff1744', stroke: '#ffffff', strokeWidth: 1 }}
                    activeDot={{ r: 5, fill: '#ff1744', stroke: '#ffffff', strokeWidth: 2 }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </SciFiPanel>

          {/* 右3: 设备总览 */}
          <SciFiPanel
            title="设备总览"
            icon={<Cpu className="w-3.5 h-3.5" />}
            className="flex-[37_37_0%] min-h-[188px]"
          >
            {/* 上半部4个状态指标 (圆角小徽章) */}
            <div className="grid grid-cols-4 gap-[clamp(4px,0.5vw,10px)] pb-[clamp(6px,0.65vh,10px)] mb-[clamp(4px,0.5vh,8px)] border-b border-[#1f4a7c]/50 shrink-0">
              {[
                { label: '设备总数', value: currentDeviceSummary.total, color: 'text-[#00d2ff]', bg: 'border-[#00d2ff]/40 bg-[#00d2ff]/10', icon: Server },
                { label: '在线设备', value: currentDeviceSummary.online, color: 'text-[#00e676]', bg: 'border-[#00e676]/40 bg-[#00e676]/10', icon: Activity },
                { label: '离线设备', value: currentDeviceSummary.offline, color: 'text-[#8ab4f8]', bg: 'border-[#8ab4f8]/40 bg-[#8ab4f8]/10', icon: Radio },
                { label: '在线率', value: `${((currentDeviceSummary.online / (currentDeviceSummary.total || 1)) * 100).toFixed(1)}%`, color: 'text-[#00e676]', bg: 'border-[#00e676]/40 bg-[#00e676]/10', icon: CheckCircle2 },
              ].map((stat, idx) => (
                <div key={idx} className="flex flex-col items-center p-[clamp(4px,0.5vw,8px)] rounded-xl bg-[#0b2447]/60 border border-[#19426f] whitespace-nowrap min-w-0">
                  <div className={`w-[clamp(20px,1.45vw,28px)] h-[clamp(20px,1.45vw,28px)] rounded-full border flex items-center justify-center mb-0.5 shrink-0 ${stat.bg}`}>
                    <stat.icon className={`w-[clamp(10px,0.75vw,14px)] h-[clamp(10px,0.75vw,14px)] ${stat.color}`} />
                  </div>
                  <div className={`text-[clamp(12px,0.92vw,17px)] font-mono font-bold leading-tight whitespace-nowrap ${stat.color}`}>{stat.value}</div>
                  <div className="text-[clamp(9px,0.62vw,11px)] text-[#557696] mt-0.5 whitespace-nowrap truncate">{stat.label}</div>
                </div>
              ))}
            </div>

            {/* 下半部：设备类型统计环形图 */}
            <div className="text-[clamp(10px,0.7vw,12px)] text-[#8ab4f8] mb-0.5 font-medium whitespace-nowrap shrink-0">设备类型统计</div>
            <div className="flex-1 min-h-[100px] flex items-center gap-[clamp(4px,0.5vw,10px)]">
              <div className="w-[clamp(96px,37%,164px)] h-full min-h-[96px] relative shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={currentDeviceTypes}
                      innerRadius="54%"
                      outerRadius="82%"
                      paddingAngle={4}
                      dataKey="value"
                      stroke="none"
                    >
                      {currentDeviceTypes.map((entry, index) => (
                        <Cell key={`cell-dev-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none whitespace-nowrap">
                  <span className="text-[clamp(14px,1.02vw,20px)] font-bold font-mono text-white leading-none">{currentDeviceSummary.total}</span>
                  <span className="text-[clamp(9px,0.6vw,11px)] text-[#8ab4f8] mt-0.5">总设备数</span>
                </div>
              </div>

              {/* 图例 */}
              <div className="flex-1 flex flex-col gap-[clamp(4px,0.65vh,10px)] justify-center pl-1 min-w-0">
                {currentDeviceTypes.map((item, index) => (
                  <div key={index} className="flex items-center justify-between text-[clamp(10px,0.72vw,13px)] whitespace-nowrap">
                    <div className="flex items-center gap-1.5 text-[#8ab4f8] whitespace-nowrap min-w-0">
                      <div className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: item.color }}></div>
                      <span className="whitespace-nowrap truncate">{item.name}</span>
                    </div>
                    <div className="flex items-center gap-1.5 font-mono whitespace-nowrap ml-1">
                      <span className="text-[#00d2ff] font-bold">{item.value}<span className="text-[10px] text-[#8ab4f8] font-normal ml-0.5">台</span></span>
                      <span className="text-[#8ab4f8] text-[clamp(9px,0.64vw,11px)]">({item.percent}%)</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </SciFiPanel>

        </div>

      </div>

      {/* 展厅展示模式：驾驶舱与作业面大屏切换从右下角单独滑出 */}
      {exhibitionMode && (
        <>
          {/* 右下角收起态侧边滑出拉手（仅保留左箭头，点击后滑出切换按钮） */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setIsScreenSwitchOpen(true);
              touchScreenSwitch();
            }}
            className={`fixed bottom-5 right-0 z-50 flex items-center justify-center pl-2.5 pr-2 py-3 rounded-l-full bg-[#041936]/92 hover:bg-[#082b5c] backdrop-blur-xl border-y border-l border-cyan-400/60 text-cyan-100 hover:text-white shadow-[-6px_4px_24px_rgba(0,0,0,0.75),0_0_16px_rgba(0,210,255,0.28)] transition-all duration-300 ease-out cursor-pointer active:scale-95 group ${isScreenSwitchOpen
              ? 'translate-x-full opacity-0 pointer-events-none'
              : 'translate-x-0 opacity-100 pointer-events-auto'
              }`}
            title="点击展开大屏切换"
          >
            <ChevronLeft className="w-4 h-4 text-[#00d2ff] group-hover:-translate-x-0.5 transition-transform" />
          </button>

          {/* 右下角滑出态：驾驶舱 / 作业面大屏切换胶囊 */}
          <div
            onClick={(e) => {
              e.stopPropagation();
              touchScreenSwitch();
            }}
            onMouseDown={touchScreenSwitch}
            onTouchStart={touchScreenSwitch}
            className={`fixed bottom-5 right-4 z-50 transition-all duration-300 ease-out ${isScreenSwitchOpen
              ? 'translate-x-0 opacity-100 pointer-events-auto'
              : 'translate-x-[120%] opacity-0 pointer-events-none'
              }`}
          >
            <div className="flex items-center gap-1.5 bg-[#03152d]/95 backdrop-blur-xl p-1.5 rounded-full border border-cyan-400/65 shadow-[0_12px_36px_rgba(0,0,0,0.88),0_0_24px_rgba(0,210,255,0.35)]">
              <span className="flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-gradient-to-r from-blue-600 to-cyan-500 text-white text-xs font-extrabold tracking-wide shadow-[0_0_14px_rgba(0,210,255,0.55)]">
                <LayoutDashboard className="w-3.5 h-3.5" />
                <span>驾驶舱</span>
              </span>
              {onExhibitionSwitchWorkface && (
                <button
                  type="button"
                  onClick={() => {
                    touchScreenSwitch();
                    onExhibitionSwitchWorkface();
                  }}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-full text-cyan-200 hover:text-white hover:bg-cyan-500/20 text-xs font-extrabold tracking-wide active:scale-95 transition-all cursor-pointer"
                  title="触摸切换至作业面大屏"
                >
                  <Tv className="w-3.5 h-3.5 text-[#00d2ff]" />
                  <span>作业面大屏</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsScreenSwitchOpen(false)}
                className="w-8 h-8 rounded-full bg-[#0b2447]/80 hover:bg-[#133b6e] border border-[#1f4a7c] hover:border-cyan-400/60 text-[#8ab4f8] hover:text-white flex items-center justify-center transition-colors cursor-pointer shrink-0 active:scale-95 ml-0.5"
                title="收起至右下角"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </>
      )}

      {/* 设备实物放大图预览层：悬停时无遮挡跟随显隐，点击固定后锁定显示直至手动关闭 */}
      {devicePhotoPreview &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            onClick={(e) => {
              if (devicePhotoPreview.pinned) {
                e.stopPropagation();
              }
            }}
            onMouseDown={(e) => {
              if (devicePhotoPreview.pinned) {
                e.stopPropagation();
              }
            }}
            onPointerDown={(e) => {
              if (devicePhotoPreview.pinned) {
                e.stopPropagation();
              }
            }}
            className={`fixed inset-0 z-[130] flex items-center justify-center p-6 ${
              devicePhotoPreview.pinned
                ? 'bg-slate-950/65 backdrop-blur-xs pointer-events-auto'
                : 'pointer-events-none'
            }`}
          >
            <div
              className={`bg-[#061833]/96 border border-[#00e5ff] rounded-2xl shadow-[0_20px_60px_rgba(0,0,0,0.85),0_0_32px_rgba(0,229,255,0.35)] backdrop-blur-xl overflow-hidden flex flex-col animate-fadeIn ${
                devicePhotoPreview.pinned
                  ? 'max-w-[780px] max-h-[88vh] w-auto min-w-[360px]'
                  : 'max-w-[640px] max-h-[80vh] w-auto min-w-[320px]'
              }`}
            >
              {/* 顶部信息与状态栏 */}
              <div className="px-4 py-3 border-b border-[#1f4a7c]/90 bg-[#082042]/90 flex items-center justify-between gap-4 shrink-0">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <ImageIcon className="w-4 h-4 text-[#00e5ff] shrink-0" />
                    <h4 className="text-sm font-bold text-white truncate">{devicePhotoPreview.name}</h4>
                    {devicePhotoPreview.pinned ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#00e5ff]/15 text-[#00e5ff] border border-[#00e5ff]/45 shrink-0">
                        <Pin className="w-3 h-3" />
                        <span>已固定显示</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-white/10 text-[#8ab4f8] border border-[#1f4a7c] shrink-0">
                        <ZoomIn className="w-3 h-3" />
                        <span>悬停预览 · 点击图片可固定</span>
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-[#8ab4f8] font-mono mt-0.5 truncate">
                    {devicePhotoPreview.code} · {devicePhotoPreview.categoryLabel}
                  </div>
                </div>

                {devicePhotoPreview.pinned && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setDevicePhotoPreview(null);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0d2d59] hover:bg-rose-600/90 text-[#e2f1ff] hover:text-white border border-[#1f4a7c] hover:border-rose-400 text-xs font-semibold transition-colors cursor-pointer shrink-0"
                    title="手动关闭放大图"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>关闭</span>
                  </button>
                )}
              </div>

              {/* 放大图主体展示区 */}
              <div className="p-4 flex-1 min-h-0 flex items-center justify-center bg-[#041126]/60">
                <div className="rounded-xl bg-white/95 border border-[#00e5ff]/30 p-3 flex items-center justify-center shadow-inner">
                  <img
                    src={devicePhotoPreview.src}
                    alt={devicePhotoPreview.name}
                    className={`object-contain ${
                      devicePhotoPreview.pinned
                        ? 'max-h-[65vh] max-w-[700px]'
                        : 'max-h-[58vh] max-w-[560px]'
                    }`}
                  />
                </div>
              </div>

              {/* 底部安装位置信息 */}
              <div className="px-4 py-2.5 border-t border-[#1f4a7c]/80 bg-[#082042]/75 flex items-center justify-between gap-3 text-[11px] text-[#8ab4f8] shrink-0">
                <div className="flex items-center gap-1.5 min-w-0">
                  <MapPin className="w-3.5 h-3.5 text-[#00e5ff] shrink-0" />
                  <span className="truncate" title={devicePhotoPreview.location}>
                    安装位置：{devicePhotoPreview.location}
                  </span>
                </div>
                {devicePhotoPreview.pinned && (
                  <span className="text-[10px] text-[#8ab4f8]/80 shrink-0">
                    固定预览模式，请点击右上角关闭按钮退出
                  </span>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}

    </div>
  );
}
