/**
 * 手术室详情弹窗模块
 * 处理点击泳道条后弹出的详情弹窗
 */

import { SurgerySession, SurgerySessionImpl, PatientInfo, SurgeryInfo, StatusHistoryEntry } from '../engine/models';
import { SurgeryStatus, SurgeryStatusText, SurgeryStatusColor } from '../engine/surgery-state';

/**
 * 状态时间线项
 */
interface TimelineItem {
  status: SurgeryStatus;
  statusText: string;
  timestamp: Date;
  duration?: number;
  isCurrent?: boolean;
}

/**
 * 手术室详情弹窗类
 * 负责渲染和管理手术详情弹窗
 */
export class RoomDetailModal {
  /** 弹窗容器元素 */
  private modal: HTMLElement | null;
  /** 弹窗标题元素 */
  private modalTitle: HTMLElement | null;
  /** 弹窗内容元素 */
  private modalBody: HTMLElement | null;
  /** 关闭按钮元素 */
  private closeBtn: HTMLElement | null;
  /** 背景遮罩元素 */
  private backdrop: HTMLElement | null;
  /** 当前显示的手术会话 */
  private currentSession: SurgerySession | null = null;

  constructor() {
    this.modal = document.getElementById('roomDetailModal');
    this.modalTitle = document.getElementById('modalTitle');
    this.modalBody = document.getElementById('modalBody');
    this.closeBtn = document.getElementById('modalClose');
    this.backdrop = document.querySelector('.modal-backdrop');

    this.bindEvents();
  }

  /**
   * 绑定事件监听
   */
  private bindEvents(): void {
    // 关闭按钮点击事件
    if (this.closeBtn) {
      this.closeBtn.addEventListener('click', () => this.hide());
    }

    // 背景遮罩点击事件
    if (this.backdrop) {
      this.backdrop.addEventListener('click', () => this.hide());
    }

    // ESC 键关闭弹窗
    document.addEventListener('keydown', (e: KeyboardEvent) => {
      if (e.key === 'Escape' && this.isVisible()) {
        this.hide();
      }
    });
  }

  /**
   * 显示弹窗
   * @param session 手术会话
   */
  show(session: SurgerySession): void {
    if (!this.modal || !this.modalTitle || !this.modalBody) {
      console.error('Modal elements not found');
      return;
    }

    this.currentSession = session;
    const sessionImpl = session as SurgerySessionImpl;

    // 设置标题
    const emergencyTag = session.isEmergency ? '🔴 急诊' : '';
    this.modalTitle.textContent = `${emergencyTag} ${session.patient.name} - 手术详情`;

    // 渲染内容
    this.modalBody.innerHTML = this.renderContent(sessionImpl);

    // 显示弹窗
    this.modal.style.display = 'flex';

    // 触发自定义事件
    this.dispatchSessionViewEvent(session);
  }

  /**
   * 关闭弹窗
   */
  hide(): void {
    if (!this.modal) return;

    this.modal.style.display = 'none';
    this.currentSession = null;
  }

  /**
   * 检查弹窗是否可见
   */
  isVisible(): boolean {
    return this.modal !== null && this.modal.style.display !== 'none';
  }

  /**
   * 获取当前会话
   */
  getCurrentSession(): SurgerySession | null {
    return this.currentSession;
  }

  /**
   * 渲染弹窗内容
   */
  private renderContent(session: SurgerySessionImpl): string {
    const elapsed = session.getElapsedTime();
    const remaining = session.getRemainingTime();
    const isOvertime = session.isOvertime();
    const timeline = this.buildTimeline(session);

    return `
      <div class="modal-section">
        <h3 class="section-title">基本信息</h3>
        <div class="info-grid">
          <div class="info-item">
            <span class="info-label">患者姓名</span>
            <span class="info-value">${session.patient.name}</span>
          </div>
          <div class="info-item">
            <span class="info-label">性别/年龄</span>
            <span class="info-value">${this.formatGender(session.patient.gender)} / ${session.patient.age}岁</span>
          </div>
          <div class="info-item">
            <span class="info-label">床位号</span>
            <span class="info-value">${session.patient.bedNumber || '-'}</span>
          </div>
          <div class="info-item">
            <span class="info-label">诊断</span>
            <span class="info-value">${session.patient.diagnosis || '-'}</span>
          </div>
        </div>
      </div>

      <div class="modal-section">
        <h3 class="section-title">手术信息</h3>
        <div class="info-grid">
          <div class="info-item">
            <span class="info-label">手术名称</span>
            <span class="info-value">${session.surgery.name}</span>
          </div>
          <div class="info-item">
            <span class="info-label">手术类型</span>
            <span class="info-value">${session.surgery.surgeryType}</span>
          </div>
          <div class="info-item">
            <span class="info-label">手术等级</span>
            <span class="info-value">${session.surgery.surgeryLevel ? `三级手术` : '-'}</span>
          </div>
          <div class="info-item">
            <span class="info-label">主刀医生</span>
            <span class="info-value">${session.surgery.surgeonName}</span>
          </div>
          <div class="info-item">
            <span class="info-label">麻醉医生</span>
            <span class="info-value">${session.surgery.anesthesiologistName}</span>
          </div>
          <div class="info-item">
            <span class="info-label">巡回护士</span>
            <span class="info-value">${session.surgery.circulatingNurseId || '-'}</span>
          </div>
          <div class="info-item">
            <span class="info-label">洗手护士</span>
            <span class="info-value">${session.surgery.scrubNurseId || '-'}</span>
          </div>
          <div class="info-item">
            <span class="info-label">预计时长</span>
            <span class="info-value">${session.surgery.estimatedDuration} 分钟</span>
          </div>
        </div>
      </div>

      <div class="modal-section">
        <h3 class="section-title">手术状态</h3>
        <div class="status-overview">
          <div class="status-badge" style="background-color: ${SurgeryStatusColor[session.status]};">
            ${SurgeryStatusText[session.status]}
          </div>
          <div class="time-info">
            <span class="time-label">已进行时长：</span>
            <span class="time-value ${isOvertime ? 'overtime' : ''}">${this.formatDuration(elapsed)}</span>
            ${isOvertime ? '<span class="overtime-warning">⚠️ 已超时</span>' : ''}
          </div>
          <div class="time-info">
            <span class="time-label">剩余时长：</span>
            <span class="time-value">${this.formatDuration(remaining)}</span>
          </div>
        </div>
      </div>

      <div class="modal-section">
        <h3 class="section-title">状态时间线</h3>
        <div class="timeline">
          ${timeline.map(item => this.renderTimelineItem(item)).join('')}
        </div>
      </div>

      <div class="modal-section">
        <h3 class="section-title">时间信息</h3>
        <div class="info-grid">
          <div class="info-item">
            <span class="info-label">计划开始</span>
            <span class="info-value">${this.formatDateTime(session.scheduledStartTime)}</span>
          </div>
          <div class="info-item">
            <span class="info-label">实际开始</span>
            <span class="info-value">${session.actualStartTime ? this.formatDateTime(session.actualStartTime) : '-'}</span>
          </div>
          <div class="info-item">
            <span class="info-label">结束时间</span>
            <span class="info-value">${session.endTime ? this.formatDateTime(session.endTime) : '-'}</span>
          </div>
          <div class="info-item">
            <span class="info-label">总耗时</span>
            <span class="info-value">${session.endTime ? this.formatDuration(elapsed) : '-'}</span>
          </div>
        </div>
      </div>

      ${session.notes ? `
      <div class="modal-section">
        <h3 class="section-title">备注</h3>
        <div class="notes-content">${session.notes}</div>
      </div>
      ` : ''}
    `;
  }

  /**
   * 构建状态时间线
   */
  private buildTimeline(session: SurgerySessionImpl): TimelineItem[] {
    const timeline: TimelineItem[] = [];

    // 从状态历史中构建时间线
    session.statusHistory.forEach((entry, index) => {
      const nextEntry = session.statusHistory[index + 1];
      timeline.push({
        status: entry.status,
        statusText: SurgeryStatusText[entry.status],
        timestamp: entry.timestamp,
        duration: nextEntry
          ? nextEntry.timestamp.getTime() - entry.timestamp.getTime()
          : undefined,
        isCurrent: entry.status === session.status,
      });
    });

    return timeline;
  }

  /**
   * 渲染单个时间线项
   */
  private renderTimelineItem(item: TimelineItem): string {
    const durationStr = item.duration ? this.formatDuration(item.duration) : '进行中';
    const currentClass = item.isCurrent ? 'timeline-item-current' : '';

    return `
      <div class="timeline-item ${currentClass}">
        <div class="timeline-dot" style="background-color: ${SurgeryStatusColor[item.status]};"></div>
        <div class="timeline-content">
          <div class="timeline-status">${item.statusText}</div>
          <div class="timeline-time">${this.formatDateTime(item.timestamp)}</div>
          ${item.duration ? `<div class="timeline-duration">持续 ${durationStr}</div>` : ''}
        </div>
      </div>
    `;
  }

  /**
   * 格式化性别显示
   */
  private formatGender(gender: string): string {
    switch (gender) {
      case 'MALE':
        return '男';
      case 'FEMALE':
        return '女';
      default:
        return '未知';
    }
  }

  /**
   * 格式化时长显示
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
   * 格式化日期时间显示
   */
  private formatDateTime(date: Date): string {
    const d = new Date(date);
    const dateStr = d.toLocaleDateString('zh-CN');
    const timeStr = d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    return `${dateStr} ${timeStr}`;
  }

  /**
   * 触发手术详情查看事件
   */
  private dispatchSessionViewEvent(session: SurgerySession): void {
    const event = new CustomEvent('session-view', {
      detail: { session },
      bubbles: true,
    });
    document.dispatchEvent(event);
  }
}

export default RoomDetailModal;
