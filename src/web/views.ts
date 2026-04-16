/**
 * 视图切换模块
 * 实现 Overview（全局泳道图）和 RoomDetail（单手术室详情）视图的切换
 */

import { SurgerySession, IOperatingRoom } from '../engine/models';
import { SurgeryStatus, SurgeryStatusText } from '../engine/surgery-state';

/**
 * 视图类型枚举
 */
export enum ViewType {
  /** 全局泳道图视图 */
  OVERVIEW = 'overview',
  /** 单手术室详情视图 */
  ROOM_DETAIL = 'room_detail',
}

/**
 * 视图切换事件负载
 */
export interface ViewChangePayload {
  /** 切换后的视图类型 */
  viewType: ViewType;
  /** 切换前的视图类型 */
  previousViewType?: ViewType;
  /** 关联的手术室ID（仅 RoomDetail 视图） */
  roomId?: string;
  /** 关联的手术会话（仅 RoomDetail 视图） */
  session?: SurgerySession;
}

/**
 * 视图配置接口
 */
export interface ViewConfig {
  /** 是否启用动画 */
  enableAnimation?: boolean;
  /** 动画时长（毫秒） */
  animationDuration?: number;
  /** 视图切换回调 */
  onViewChange?: (payload: ViewChangePayload) => void;
}

/**
 * RoomDetailView 类
 * 单手术室详情视图
 */
export class RoomDetailView {
  /** 容器元素 */
  private container: HTMLElement;
  /** 当前显示的手术会话 */
  private currentSession: SurgerySession | null = null;
  /** 手术室信息 */
  private room: IOperatingRoom | null = null;

  /**
   * 构造函数
   * @param container 容器元素
   */
  constructor(container: HTMLElement) {
    this.container = container;
  }

  /**
   * 渲染手术室详情
   * @param room 手术室信息
   * @param session 手术会话
   */
  render(room: IOperatingRoom, session: SurgerySession): void {
    this.room = room;
    this.currentSession = session;

    const startTime = new Date(session.actualStartTime || session.scheduledStartTime);
    const elapsed = this.getElapsedTime(session);
    const progress = this.getProgress(session);

    this.container.innerHTML = `
      <div class="room-detail-view">
        <div class="room-detail-header">
          <div class="room-info">
            <h2 class="room-name">${room.name}</h2>
            <span class="room-status" style="background-color: ${this.getStatusColor(session.status)}">
              ${SurgeryStatusText[session.status] || session.status}
            </span>
          </div>
          <div class="room-location">${room.location || ''} ${room.roomType || ''}</div>
        </div>

        <div class="patient-info-card">
          <div class="card-title">患者信息</div>
          <div class="card-content">
            <div class="info-row">
              <span class="info-label">姓名:</span>
              <span class="info-value">${session.patient.name}</span>
            </div>
            <div class="info-row">
              <span class="info-label">性别:</span>
              <span class="info-value">${this.getGenderText(session.patient.gender)}</span>
            </div>
            <div class="info-row">
              <span class="info-label">年龄:</span>
              <span class="info-value">${session.patient.age} 岁</span>
            </div>
            ${session.patient.bedNumber ? `
            <div class="info-row">
              <span class="info-label">床位:</span>
              <span class="info-value">${session.patient.bedNumber}</span>
            </div>
            ` : ''}
            ${session.patient.diagnosis ? `
            <div class="info-row">
              <span class="info-label">诊断:</span>
              <span class="info-value">${session.patient.diagnosis}</span>
            </div>
            ` : ''}
          </div>
        </div>

        <div class="surgery-info-card">
          <div class="card-title">手术信息</div>
          <div class="card-content">
            <div class="info-row">
              <span class="info-label">手术名称:</span>
              <span class="info-value">${session.surgery.name}</span>
            </div>
            <div class="info-row">
              <span class="info-label">手术类型:</span>
              <span class="info-value">${session.surgery.surgeryType}</span>
            </div>
            <div class="info-row">
              <span class="info-label">主刀医生:</span>
              <span class="info-value">${session.surgery.surgeonName}</span>
            </div>
            <div class="info-row">
              <span class="info-label">麻醉医生:</span>
              <span class="info-value">${session.surgery.anesthesiologistName}</span>
            </div>
            <div class="info-row">
              <span class="info-label">手术等级:</span>
              <span class="info-value">${session.surgery.surgeryLevel ? `级` : '未设置'}</span>
            </div>
            <div class="info-row">
              <span class="info-label">预计时长:</span>
              <span class="info-value">${session.surgery.estimatedDuration} 分钟</span>
            </div>
          </div>
        </div>

        <div class="time-info-card">
          <div class="card-title">时间信息</div>
          <div class="card-content">
            <div class="time-progress">
              <div class="progress-bar">
                <div class="progress-fill" style="width: ${progress}%"></div>
              </div>
              <div class="progress-text">${progress.toFixed(1)}%</div>
            </div>
            <div class="time-details">
              <div class="time-item">
                <span class="time-label">开始时间</span>
                <span class="time-value">${startTime.toLocaleTimeString()}</span>
              </div>
              <div class="time-item">
                <span class="time-label">已进行</span>
                <span class="time-value">${this.formatDuration(elapsed)}</span>
              </div>
              <div class="time-item">
                <span class="time-label">预计剩余</span>
                <span class="time-value">${this.formatDuration(Math.max(0, session.surgery.estimatedDuration * 60 * 1000 - elapsed))}</span>
              </div>
            </div>
          </div>
        </div>

        <div class="status-timeline-card">
          <div class="card-title">状态时间线</div>
          <div class="card-content">
            <div class="timeline">
              ${session.statusHistory.map((entry, index) => `
                <div class="timeline-item ${index === session.statusHistory.length - 1 ? 'active' : ''}">
                  <div class="timeline-dot"></div>
                  <div class="timeline-content">
                    <div class="timeline-status">${SurgeryStatusText[entry.status] || entry.status}</div>
                    <div class="timeline-time">${new Date(entry.timestamp).toLocaleTimeString()}</div>
                    ${entry.operator ? `<div class="timeline-operator">操作人: ${entry.operator}</div>` : ''}
                  </div>
                </div>
              `).join('')}
            </div>
          </div>
        </div>

        ${session.isEmergency ? '<div class="emergency-badge">急诊手术</div>' : ''}
      </div>
    `;
  }

  /**
   * 获取已进行时长（毫秒）
   */
  private getElapsedTime(session: SurgerySession): number {
    const start = new Date(session.actualStartTime || session.scheduledStartTime).getTime();
    const end = session.endTime ? new Date(session.endTime).getTime() : Date.now();
    return end - start;
  }

  /**
   * 获取手术进度百分比
   */
  private getProgress(session: SurgerySession): number {
    const elapsed = this.getElapsedTime(session);
    const estimated = session.surgery.estimatedDuration * 60 * 1000;
    return Math.min((elapsed / estimated) * 100, 100);
  }

  /**
   * 格式化时长
   */
  private formatDuration(ms: number): string {
    const hours = Math.floor(ms / 3600000);
    const minutes = Math.floor((ms % 3600000) / 60000);
    const seconds = Math.floor((ms % 60000) / 1000);
    if (hours > 0) {
      return `${hours}小时${minutes}分钟`;
    }
    if (minutes > 0) {
      return `${minutes}分钟${seconds}秒`;
    }
    return `${seconds}秒`;
  }

  /**
   * 获取性别中文文本
   */
  private getGenderText(gender: string): string {
    switch (gender) {
      case 'MALE': return '男';
      case 'FEMALE': return '女';
      default: return '未知';
    }
  }

  /**
   * 获取状态颜色
   */
  private getStatusColor(status: SurgeryStatus): string {
    const colors: Record<string, string> = {
      'SCHEDULED': '#909399',
      'PATIENT_IN': '#E6A23C',
      'ANESTHESIA_INDUCING': '#E6A23C',
      'SURGERY_IN_PROGRESS': '#409EFF',
      'SURGERY_ENDED': '#67C23A',
      'ANESTHESIA_RECOVERING': '#E6A23C',
      'PATIENT_OUT': '#909399',
    };
    return colors[status] || '#909399';
  }

  /**
   * 获取当前会话
   */
  getCurrentSession(): SurgerySession | null {
    return this.currentSession;
  }

  /**
   * 获取当前手术室
   */
  getCurrentRoom(): IOperatingRoom | null {
    return this.room;
  }
}

/**
 * ViewManager 类
 * 管理视图切换
 */
export class ViewManager {
  /** 视图容器 */
  private container: HTMLElement;
  /** 全局泳道图容器 */
  private overviewContainer: HTMLElement;
  /** 详情视图容器 */
  private roomDetailContainer: HTMLElement;
  /** 详情视图实例 */
  private roomDetailView: RoomDetailView;
  /** 当前视图类型 */
  private currentView: ViewType;
  /** 配置选项 */
  private config: Required<ViewConfig>;
  /** 回调函数映射 */
  private callbacks: Map<string, Set<Function>>;

  /**
   * 构造函数
   * @param container 主容器元素
   * @param overviewContainer 泳道图容器
   * @param config 配置选项
   */
  constructor(
    container: HTMLElement,
    overviewContainer: HTMLElement,
    config: ViewConfig = {}
  ) {
    this.container = container;
    this.overviewContainer = overviewContainer;
    this.roomDetailContainer = document.createElement('div');
    this.roomDetailContainer.className = 'room-detail-container';
    this.roomDetailContainer.style.display = 'none';
    this.container.appendChild(this.roomDetailContainer);

    this.roomDetailView = new RoomDetailView(this.roomDetailContainer);
    this.currentView = ViewType.OVERVIEW;
    this.config = {
      enableAnimation: config.enableAnimation ?? true,
      animationDuration: config.animationDuration ?? 300,
      onViewChange: config.onViewChange || (() => {}),
    };
    this.callbacks = new Map();

    this.init();
  }

  /**
   * 初始化视图管理器
   */
  private init(): void {
    // 监听泳道图中的会话点击事件
    this.overviewContainer.addEventListener('session-select', ((e: CustomEvent) => {
      const { session } = e.detail;
      if (session) {
        this.showRoomDetail(session.roomId, session);
      }
    }) as EventListener);
  }

  /**
   * 切换到全局泳道图视图
   */
  showOverview(): void {
    if (this.currentView === ViewType.OVERVIEW) return;

    const previousView = this.currentView;
    this.executeTransition(ViewType.OVERVIEW, () => {
      this.overviewContainer.style.display = 'block';
      this.roomDetailContainer.style.display = 'none';
    }, previousView);
  }

  /**
   * 切换到单手术室详情视图
   * @param roomId 手术室ID
   * @param session 手术会话
   */
  showRoomDetail(roomId: string, session: SurgerySession): void {
    if (this.currentView === ViewType.ROOM_DETAIL) {
      // 如果已经显示同一个手术室，只更新数据
      if (this.roomDetailView.getCurrentSession()?.id === session.id) {
        return;
      }
    }

    const previousView = this.currentView;
    const room = this.findRoomById(roomId);
    if (!room) {
      console.error('[ViewManager] Room not found:', roomId);
      return;
    }

    this.executeTransition(ViewType.ROOM_DETAIL, () => {
      this.roomDetailView.render(room, session);
      this.overviewContainer.style.display = 'none';
      this.roomDetailContainer.style.display = 'block';
    }, previousView, roomId, session);
  }

  /**
   * 执行视图切换动画
   */
  private executeTransition(
    targetView: ViewType,
    transitionFn: () => void,
    previousView?: ViewType,
    roomId?: string,
    session?: SurgerySession
  ): void {
    if (this.config.enableAnimation) {
      // 淡出当前内容
      const currentElement = targetView === ViewType.OVERVIEW ? this.roomDetailContainer : this.overviewContainer;
      currentElement.style.opacity = '0';

      setTimeout(() => {
        transitionFn();
        // 淡入新内容
        const newElement = targetView === ViewType.OVERVIEW ? this.overviewContainer : this.roomDetailContainer;
        newElement.style.opacity = '1';

        this.currentView = targetView;
        const payload: ViewChangePayload = {
          viewType: targetView,
          previousViewType: previousView,
          roomId,
          session,
        };
        this.config.onViewChange(payload);
        this.emit('change', payload);
      }, this.config.animationDuration);
    } else {
      transitionFn();
      this.currentView = targetView;
      const payload: ViewChangePayload = {
        viewType: targetView,
        previousViewType: previousView,
        roomId,
        session,
      };
      this.config.onViewChange(payload);
      this.emit('change', payload);
    }
  }

  /**
   * 根据手术室ID查找手术室
   */
  private findRoomById(roomId: string): IOperatingRoom | null {
    // 尝试从 DOM 中获取手术室数据
    const roomElements = this.overviewContainer.querySelectorAll('[data-room-id]');
    for (const el of roomElements) {
      if (el.getAttribute('data-room-id') === roomId) {
        const name = el.getAttribute('data-room-name') || '';
        const roomNumber = el.getAttribute('data-room-number') || '';
        const status = el.getAttribute('data-room-status') as any || 'IDLE';
        return {
          id: roomId,
          name,
          roomNumber,
          status,
          capacity: 1,
        };
      }
    }
    // 返回默认手术室对象
    return {
      id: roomId,
      name: `手术室 ${roomId}`,
      roomNumber: roomId,
      status: 'IN_USE' as any,
      capacity: 1,
    };
  }

  /**
   * 添加事件回调
   */
  private addCallback(event: string, callback: Function): void {
    if (!this.callbacks.has(event)) {
      this.callbacks.set(event, new Set());
    }
    this.callbacks.get(event)!.add(callback);
  }

  /**
   * 移除事件回调
   */
  private removeCallback(event: string, callback: Function): void {
    const callbacks = this.callbacks.get(event);
    if (callbacks) {
      callbacks.delete(callback);
    }
  }

  /**
   * 触发事件
   */
  private emit(event: string, data?: any): void {
    const callbacks = this.callbacks.get(event);
    if (callbacks) {
      callbacks.forEach(callback => {
        try {
          callback(data);
        } catch (error) {
          console.error(`[ViewManager] Error in callback for event ${event}:`, error);
        }
      });
    }
  }

  /**
   * 订阅视图切换事件
   * @param callback 回调函数
   */
  onChange(callback: (payload: ViewChangePayload) => void): void {
    this.addCallback('change', callback);
  }

  /**
   * 取消订阅视图切换事件
   * @param callback 回调函数
   */
  offChange(callback: (payload: ViewChangePayload) => void): void {
    this.removeCallback('change', callback);
  }

  /**
   * 获取当前视图类型
   */
  getCurrentView(): ViewType {
    return this.currentView;
  }

  /**
   * 获取详情视图实例
   */
  getRoomDetailView(): RoomDetailView {
    return this.roomDetailView;
  }

  /**
   * 销毁视图管理器
   */
  destroy(): void {
    this.callbacks.clear();
  }
}

export default ViewManager;