/**
 * 手术室战情室 Web 主程序
 * 整合 Socket.io 客户端、甘特图、弹窗为大屏主程序
 */

import { GanttChart } from './gantt-chart';
import { SocketClient, ConnectionState } from './socket-client';
import { RoomDetailModal } from './room-detail-modal';
import { IOperatingRoom, SurgerySession, SurgerySessionImpl } from '../engine/models';
import { SurgeryStats } from '../engine/types';

/**
 * 应用配置选项
 */
export interface AppOptions {
  /** API 服务器地址 */
  apiUrl?: string;
  /** Socket.io 服务器地址 */
  serverUrl?: string;
  /** 自动刷新间隔（毫秒） */
  refreshInterval?: number;
  /** 是否显示全屏提示 */
  showFullscreenHint?: boolean;
}

/**
 * 应用状态
 */
interface AppState {
  rooms: IOperatingRoom[];
  sessions: SurgerySession[];
  stats: SurgeryStats | null;
  isConnected: boolean;
  socketId: string | null;
}

/**
 * 默认配置
 */
const DEFAULT_OPTIONS: Required<AppOptions> = {
  apiUrl: 'http://localhost:3000',
  serverUrl: 'http://localhost:3000',
  refreshInterval: 5000,
  showFullscreenHint: true,
};

/**
 * 手术室战情室主程序类
 * 整合所有 Web 组件，提供完整的大屏展示功能
 */
export class OperatingRoomApp {
  /** 全局选项 */
  private options: Required<AppOptions>;
  /** 应用状态 */
  private state: AppState;
  /** GanttChart 实例 */
  private ganttChart: GanttChart | null = null;
  /** SocketClient 实例 */
  private socketClient: SocketClient | null = null;
  /** RoomDetailModal 实例 */
  private roomDetailModal: RoomDetailModal | null = null;
  /** DOM 元素缓存 */
  private elements: {
    ganttContainer: HTMLElement | null;
    totalRooms: HTMLElement | null;
    activeRooms: HTMLElement | null;
    idleRooms: HTMLElement | null;
    cleaningRooms: HTMLElement | null;
    todaySurgeries: HTMLElement | null;
    inProgressSurgeries: HTMLElement | null;
    averageDuration: HTMLElement | null;
    connectionStatus: HTMLElement | null;
    currentTime: HTMLElement | null;
  };
  /** 时间更新定时器 */
  private timeUpdateTimer: number | null = null;
  /** 自动刷新定时器 */
  private autoRefreshTimer: number | null = null;

  /**
   * 构造函数
   * @param options 应用配置选项
   */
  constructor(options: AppOptions = {}) {
    this.options = { ...DEFAULT_OPTIONS, ...options };
    this.state = {
      rooms: [],
      sessions: [],
      stats: null,
      isConnected: false,
      socketId: null,
    };
    this.elements = {
      ganttContainer: null,
      totalRooms: null,
      activeRooms: null,
      idleRooms: null,
      cleaningRooms: null,
      todaySurgeries: null,
      inProgressSurgeries: null,
      averageDuration: null,
      connectionStatus: null,
      currentTime: null,
    };
  }

  /**
   * 初始化应用
   */
  async init(): Promise<void> {
    console.log('[OperatingRoomApp] Initializing...');

    // 缓存 DOM 元素
    this.cacheElements();

    // 初始化 GanttChart
    this.initGanttChart();

    // 初始化 RoomDetailModal
    this.initRoomDetailModal();

    // 初始化 Socket.io 客户端
    this.initSocketClient();

    // 绑定全局事件
    this.bindEvents();

    // 启动时间更新
    this.startTimeUpdate();

    // 监听 session-select 事件（泳道条点击）
    if (this.elements.ganttContainer) {
      this.elements.ganttContainer.addEventListener('session-select', ((e: CustomEvent) => {
        const session = e.detail.session as SurgerySession;
        if (session && this.roomDetailModal) {
          this.roomDetailModal.show(session);
        }
      }) as EventListener);
    }

    // 获取初始数据
    await this.fetchInitialData();

    // 如果配置了自动刷新，启动它
    if (this.options.refreshInterval > 0) {
      this.startAutoRefresh();
    }

    // 如果配置了全屏提示，显示它
    if (this.options.showFullscreenHint) {
      this.showFullscreenHint();
    }

    console.log('[OperatingRoomApp] Initialization complete');
  }

  /**
   * 缓存 DOM 元素
   */
  private cacheElements(): void {
    this.elements = {
      ganttContainer: document.getElementById('ganttContainer'),
      totalRooms: document.getElementById('totalRooms'),
      activeRooms: document.getElementById('activeRooms'),
      idleRooms: document.getElementById('idleRooms'),
      cleaningRooms: document.getElementById('cleaningRooms'),
      todaySurgeries: document.getElementById('todaySurgeries'),
      inProgressSurgeries: document.getElementById('inProgressSurgeries'),
      averageDuration: document.getElementById('averageDuration'),
      connectionStatus: document.getElementById('connectionStatus'),
      currentTime: document.getElementById('currentTime'),
    };
  }

  /**
   * 初始化甘特图
   */
  private initGanttChart(): void {
    const container = document.getElementById('ganttChart');
    if (!container) {
      console.error('[OperatingRoomApp] Gantt chart container not found');
      return;
    }

    this.ganttChart = new GanttChart(container, {
      showCurrentTimeLine: true,
      rowHeight: 60,
    });
    this.ganttChart.init();
    console.log('[OperatingRoomApp] Gantt chart initialized');
  }

  /**
   * 初始化详情弹窗
   */
  private initRoomDetailModal(): void {
    this.roomDetailModal = new RoomDetailModal();
    console.log('[OperatingRoomApp] Room detail modal initialized');
  }

  /**
   * 初始化 Socket.io 客户端
   */
  private initSocketClient(): void {
    this.socketClient = new SocketClient({
      url: this.options.serverUrl,
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 30000,
      heartbeatInterval: 30000,
    });

    // 订阅连接状态变更
    this.socketClient.onConnectionChange((info) => {
      this.handleConnectionChange(info);
    });

    // 订阅会话更新
    this.socketClient.onSessionUpdate((session) => {
      this.handleSessionUpdate(session);
    });

    // 订阅会话添加
    this.socketClient.onSessionAdded((session) => {
      this.handleSessionAdded(session);
    });

    // 订阅会话移除
    this.socketClient.onSessionRemoved((sessionId) => {
      this.handleSessionRemoved(sessionId);
    });

    // 订阅房间更新
    this.socketClient.onRoomUpdate((room) => {
      this.handleRoomUpdate(room);
    });

    // 订阅统计更新
    this.socketClient.onStatsUpdate((stats) => {
      this.handleStatsUpdate(stats);
    });

    // 订阅错误
    this.socketClient.onError((error) => {
      console.error('[OperatingRoomApp] Socket error:', error.message);
    });

    // 连接到服务器
    this.socketClient.connect();
    console.log('[OperatingRoomApp] Socket client initialized');
  }

  /**
   * 绑定全局事件
   */
  private bindEvents(): void {
    // 窗口大小变化时重新调整图表
    window.addEventListener('resize', () => {
      if (this.ganttChart) {
        this.ganttChart.resize();
      }
    });

    // 页面卸载时清理
    window.addEventListener('beforeunload', () => {
      this.destroy();
    });

    // 键盘快捷键
    document.addEventListener('keydown', (e: KeyboardEvent) => {
      // F11 切换全屏
      if (e.key === 'F11') {
        e.preventDefault();
        this.toggleFullscreen();
      }
      // ESC 关闭弹窗
      if (e.key === 'Escape' && this.roomDetailModal?.isVisible()) {
        this.roomDetailModal.hide();
      }
    });
  }

  /**
   * 从 REST API 获取初始数据
   */
  async fetchInitialData(): Promise<void> {
    console.log('[OperatingRoomApp] Fetching initial data...');

    try {
      // 获取所有手术室
      const roomsResponse = await fetch(`${this.options.apiUrl}/api/rooms`);
      if (!roomsResponse.ok) {
        throw new Error(`Failed to fetch rooms: ${roomsResponse.statusText}`);
      }
      const rooms: IOperatingRoom[] = await roomsResponse.json();
      this.state.rooms = rooms;
      console.log(`[OperatingRoomApp] Fetched ${rooms.length} rooms`);

      // 获取所有手术会话（今日）
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const sessionsResponse = await fetch(
        `${this.options.apiUrl}/api/sessions?startTimeFrom=${today.toISOString()}`
      );
      if (!sessionsResponse.ok) {
        throw new Error(`Failed to fetch sessions: ${sessionsResponse.statusText}`);
      }
      const sessions: SurgerySession[] = await sessionsResponse.json();

      // 转换日期字符串为 Date 对象
      this.state.sessions = sessions.map(s => SurgerySessionImpl.fromJSON(s));
      console.log(`[OperatingRoomApp] Fetched ${sessions.length} sessions`);

      // 获取统计信息
      const statsResponse = await fetch(`${this.options.apiUrl}/api/sessions/stats`);
      if (statsResponse.ok) {
        const stats: SurgeryStats = await statsResponse.json();
        this.state.stats = stats;
        this.renderStats(stats);
      }

      // 渲染甘特图
      this.renderGantt();

    } catch (error) {
      console.error('[OperatingRoomApp] Failed to fetch initial data:', error);
      this.handleFetchError(error as Error);
    }
  }

  /**
   * 渲染甘特图
   */
  private renderGantt(): void {
    if (!this.ganttChart) {
      console.warn('[OperatingRoomApp] Gantt chart not initialized');
      return;
    }
    this.ganttChart.render(this.state.rooms, this.state.sessions);
    console.log('[OperatingRoomApp] Gantt chart rendered');
  }

  /**
   * 更新底部统计栏
   * @param stats 手术统计信息
   */
  renderStats(stats: SurgeryStats): void {
    const formatDuration = (ms: number): string => {
      const hours = Math.floor(ms / 3600000);
      const minutes = Math.floor((ms % 3600000) / 60000);
      if (hours > 0) {
        return `${hours}h${minutes}m`;
      }
      return `${minutes}m`;
    };

    // 计算手术室状态统计（从 rooms 数据）
    const roomStats = this.calculateRoomStats();

    // 更新 DOM 元素
    if (this.elements.totalRooms) {
      this.elements.totalRooms.textContent = String(roomStats.total);
    }

    if (this.elements.activeRooms) {
      this.elements.activeRooms.textContent = String(roomStats.active);
    }

    if (this.elements.idleRooms) {
      this.elements.idleRooms.textContent = String(roomStats.idle);
    }

    if (this.elements.cleaningRooms) {
      this.elements.cleaningRooms.textContent = String(roomStats.cleaning);
    }

    if (this.elements.todaySurgeries) {
      this.elements.todaySurgeries.textContent = String(stats?.todayCount || stats?.total || 0);
    }

    if (this.elements.inProgressSurgeries) {
      const inProgress =
        (stats?.byStatus?.ANESTHESIA_INDUCING || 0) +
        (stats?.byStatus?.SURGERY_IN_PROGRESS || 0) +
        (stats?.byStatus?.ANESTHESIA_RECOVERING || 0);
      this.elements.inProgressSurgeries.textContent = String(inProgress);
    }

    if (this.elements.averageDuration) {
      this.elements.averageDuration.textContent = formatDuration(stats?.averageDuration || 0);
    }

    if (stats) {
      this.state.stats = stats;
    }
  }

  /**
   * 计算手术室状态统计
   */
  private calculateRoomStats(): { total: number; active: number; idle: number; cleaning: number } {
    const total = this.state.rooms.length;
    let active = 0;
    let idle = 0;
    let cleaning = 0;

    // OperatingRoomStatus values
    const OperatingRoomStatus = {
      IDLE: 'IDLE',
      IN_USE: 'IN_USE',
      CLEANING: 'CLEANING',
      MAINTENANCE: 'MAINTENANCE',
      UNAVAILABLE: 'UNAVAILABLE',
    };

    for (const room of this.state.rooms) {
      switch (room.status) {
        case OperatingRoomStatus.IDLE:
          idle++;
          break;
        case OperatingRoomStatus.IN_USE:
          active++;
          break;
        case OperatingRoomStatus.CLEANING:
          cleaning++;
          break;
        default:
          // MAINTENANCE, UNAVAILABLE - 不计入前三类
          break;
      }
    }

    return { total, active, idle, cleaning };
  }

  /**
   * 处理连接状态变更
   */
  private handleConnectionChange(info: { state: ConnectionState; socketId?: string }): void {
    const { state, socketId } = info;

    this.state.isConnected = state === ConnectionState.CONNECTED;
    this.state.socketId = socketId || null;

    // 更新连接状态指示器
    if (this.elements.connectionStatus) {
      const statusDot = this.elements.connectionStatus.querySelector('.status-dot');
      const statusText = this.elements.connectionStatus.querySelector('.status-text');

      if (statusDot) {
        statusDot.className = 'status-dot';
        if (state === ConnectionState.CONNECTED) {
          statusDot.classList.add('connected');
        } else if (state === ConnectionState.CONNECTING || state === ConnectionState.RECONNECTING) {
          statusDot.classList.add('connecting');
        } else {
          statusDot.classList.add('disconnected');
        }
      }

      if (statusText) {
        switch (state) {
          case ConnectionState.CONNECTED:
            statusText.textContent = '已连接';
            break;
          case ConnectionState.CONNECTING:
            statusText.textContent = '连接中...';
            break;
          case ConnectionState.RECONNECTING:
            statusText.textContent = '重连中...';
            break;
          case ConnectionState.DISCONNECTED:
            statusText.textContent = '已断开';
            break;
        }
      }
    }

    console.log(`[OperatingRoomApp] Connection state changed: ${state}`);
  }

  /**
   * 处理会话更新
   */
  private handleSessionUpdate(session: SurgerySession): void {
    // 找到并更新本地会话
    const index = this.state.sessions.findIndex(s => s.id === session.id);
    if (index >= 0) {
      this.state.sessions[index] = session;
    }

    // 更新甘特图
    if (this.ganttChart) {
      this.ganttChart.update(session);
    }

    console.log(`[OperatingRoomApp] Session updated: ${session.id}`);
  }

  /**
   * 处理会话添加
   */
  private handleSessionAdded(session: SurgerySession): void {
    this.state.sessions.push(session);

    // 更新甘特图
    if (this.ganttChart) {
      this.ganttChart.render(this.state.rooms, this.state.sessions);
    }

    console.log(`[OperatingRoomApp] Session added: ${session.id}`);
  }

  /**
   * 处理会话移除
   */
  private handleSessionRemoved(sessionId: string): void {
    // 从本地会话列表中移除
    this.state.sessions = this.state.sessions.filter(s => s.id !== sessionId);

    // 更新甘特图
    if (this.ganttChart) {
      this.ganttChart.removeSession(sessionId);
    }

    console.log(`[OperatingRoomApp] Session removed: ${sessionId}`);
  }

  /**
   * 处理房间更新
   */
  private handleRoomUpdate(room: IOperatingRoom): void {
    const index = this.state.rooms.findIndex(r => r.id === room.id);
    if (index >= 0) {
      this.state.rooms[index] = room;
    }

    // 重新渲染甘特图
    this.renderGantt();

    console.log(`[OperatingRoomApp] Room updated: ${room.id}`);
  }

  /**
   * 处理统计更新
   */
  private handleStatsUpdate(stats: SurgeryStats): void {
    this.renderStats(stats);
    console.log('[OperatingRoomApp] Stats updated');
  }

  /**
   * 处理数据获取错误
   */
  private handleFetchError(error: Error): void {
    console.error('[OperatingRoomApp] Fetch error:', error);

    // 在页面上显示错误提示
    if (this.elements.ganttContainer) {
      this.elements.ganttContainer.innerHTML = `
        <div class="error-message">
          <h3>数据加载失败</h3>
          <p>${error.message}</p>
          <p>请检查 API 服务器是否运行，或使用 --server-url 参数指定正确的服务器地址</p>
          <button onclick="location.reload()">重新加载</button>
        </div>
      `;
    }
  }

  /**
   * 启动时间更新
   */
  private startTimeUpdate(): void {
    const updateTime = () => {
      if (this.elements.currentTime) {
        const now = new Date();
        this.elements.currentTime.textContent = now.toLocaleTimeString('zh-CN');
      }
    };

    // 立即更新一次
    updateTime();

    // 每秒更新时间
    this.timeUpdateTimer = window.setInterval(updateTime, 1000);
  }

  /**
   * 启动自动刷新
   */
  private startAutoRefresh(): void {
    if (this.autoRefreshTimer) {
      clearInterval(this.autoRefreshTimer);
    }

    this.autoRefreshTimer = window.setInterval(async () => {
      if (this.state.isConnected) {
        // 静默刷新数据，不显示加载状态
        try {
          const roomsResponse = await fetch(`${this.options.apiUrl}/api/rooms`);
          if (roomsResponse.ok) {
            this.state.rooms = await roomsResponse.json();
          }

          const today = new Date();
          today.setHours(0, 0, 0, 0);
          const sessionsResponse = await fetch(
            `${this.options.apiUrl}/api/sessions?startTimeFrom=${today.toISOString()}`
          );
          if (sessionsResponse.ok) {
            const sessions: SurgerySession[] = await sessionsResponse.json();
            this.state.sessions = sessions.map(s => SurgerySessionImpl.fromJSON(s));
          }

          // 重新渲染
          this.renderGantt();
        } catch (error) {
          console.warn('[OperatingRoomApp] Auto-refresh failed:', error);
        }
      }
    }, this.options.refreshInterval);

    console.log(`[OperatingRoomApp] Auto-refresh started (interval: ${this.options.refreshInterval}ms)`);
  }

  /**
   * 显示全屏提示
   */
  private showFullscreenHint(): void {
    const hint = document.getElementById('fullscreenHint');
    if (hint) {
      hint.style.display = 'block';
      // 5秒后自动隐藏
      setTimeout(() => {
        hint.style.display = 'none';
      }, 5000);
    }
  }

  /**
   * 切换全屏模式
   */
  toggleFullscreen(): void {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(err => {
        console.warn('[OperatingRoomApp] Fullscreen request failed:', err);
      });
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen();
      }
    }
  }

  /**
   * 销毁应用实例
   */
  destroy(): void {
    console.log('[OperatingRoomApp] Destroying...');

    // 停止定时器
    if (this.timeUpdateTimer) {
      clearInterval(this.timeUpdateTimer);
      this.timeUpdateTimer = null;
    }

    if (this.autoRefreshTimer) {
      clearInterval(this.autoRefreshTimer);
      this.autoRefreshTimer = null;
    }

    // 销毁组件
    if (this.ganttChart) {
      this.ganttChart.dispose();
      this.ganttChart = null;
    }

    if (this.socketClient) {
      this.socketClient.destroy();
      this.socketClient = null;
    }

    this.roomDetailModal = null;

    console.log('[OperatingRoomApp] Destroyed');
  }
}

/**
 * 解析命令行参数
 * @param argv 命令行参数数组
 * @returns 解析后的配置选项
 */
export function parseArgs(argv: string[]): AppOptions {
  const options: AppOptions = {};

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];

    // --server-url <url>
    if (arg === '--server-url' && i + 1 < argv.length) {
      options.serverUrl = argv[++i];
      options.apiUrl = argv[i];
    }

    // --api-url <url>
    if (arg === '--api-url' && i + 1 < argv.length) {
      options.apiUrl = argv[++i];
    }

    // --refresh-interval <ms>
    if (arg === '--refresh-interval' && i + 1 < argv.length) {
      const interval = parseInt(argv[++i], 10);
      if (!isNaN(interval) && interval > 0) {
        options.refreshInterval = interval;
      }
    }

    // --no-fullscreen-hint
    if (arg === '--no-fullscreen-hint') {
      options.showFullscreenHint = false;
    }

    // --help
    if (arg === '--help' || arg === '-h') {
      printHelp();
      process.exit(0);
    }
  }

  return options;
}

/**
 * 打印帮助信息
 */
export function printHelp(): void {
  console.log(`
手术室战情室 - Web 大屏

用法:
  orcc-web [选项]

选项:
  --server-url <url>    Socket.io 服务器地址 (默认: http://localhost:3000)
  --api-url <url>       REST API 服务器地址 (默认: http://localhost:3000)
  --refresh-interval <ms> 自动刷新间隔，单位毫秒 (默认: 5000)
  --no-fullscreen-hint  禁用全屏提示
  --help, -h            显示帮助信息

快捷键:
  F11    切换全屏模式
  ESC    关闭弹窗

示例:
  orcc-web --server-url http://192.168.1.100:3000
  orcc-web --refresh-interval 10000
`);
}

// 导出默认应用类
export default OperatingRoomApp;