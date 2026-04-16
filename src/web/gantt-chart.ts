/**
 * 手术室泳道图渲染引擎
 * 基于 ECharts 的甘特图实现，用于展示手术室状态和时间线
 */

/**
 * ECharts 全局类型声明
 * 由于 ECharts 通过 CDN 加载，此处声明全局变量类型
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
declare const echarts: any;

import { SurgerySession, SurgerySessionImpl, OperatingRoom, IOperatingRoom } from '../engine/models';
import { SurgeryStatus, SurgeryStatusText, SurgeryStatusColor } from '../engine/surgery-state';

/**
 * 泳道图配置选项
 */
export interface GanttChartOptions {
  /** 时间范围起点（不设置则自动计算） */
  timeRangeStart?: Date;
  /** 时间范围终点（不设置则自动计算） */
  timeRangeEnd?: Date;
  /** 行高度 */
  rowHeight?: number;
  /** 是否显示急诊标记 */
  showEmergencyBadge?: boolean;
  /** 是否显示当前时间线 */
  showCurrentTimeLine?: boolean;
  /** 刷新间隔（毫秒），用于实时模式 */
  refreshInterval?: number;
}

/**
 * 泳道图类
 * 基于 ECharts 渲染手术室泳道甘特图
 */
export class GanttChart {
  /** ECharts 实例 */
  private chart: any;
  /** 容器元素 */
  private container: HTMLElement;
  /** 配置选项 */
  private options: Required<GanttChartOptions>;
  /** 定时器ID */
  private refreshTimer: number | null = null;
  /** 手术室列表 */
  private rooms: IOperatingRoom[] = [];
  /** 手术会话映射 */
  private sessionMap: Map<string, SurgerySession> = new Map();

  /**
   * 构造函数
   * @param container 容器元素
   * @param options 配置选项
   */
  constructor(container: HTMLElement, options: GanttChartOptions = {}) {
    this.container = container;
    this.options = {
      timeRangeStart: options.timeRangeStart || new Date(),
      timeRangeEnd: options.timeRangeEnd || new Date(Date.now() + 8 * 60 * 60 * 1000), // 默认8小时范围
      rowHeight: options.rowHeight || 60,
      showEmergencyBadge: options.showEmergencyBadge !== false,
      showCurrentTimeLine: options.showCurrentTimeLine !== false,
      refreshInterval: options.refreshInterval || 0, // 0 表示不自动刷新
    };

    // 初始化 ECharts 实例
    this.chart = echarts.init(container, 'dark');
  }

  /**
   * 初始化泳道图
   */
  init(): void {
    this.setupChartEvents();
  }

  /**
   * 设置图表事件监听
   */
  private setupChartEvents(): void {
    // 点击事件处理
    this.chart.on('click', (params: any) => {
      if (params.data && params.data.sessionId) {
        this.handleSessionClick(params.data.sessionId);
      }
    });

    // 鼠标悬停事件
    this.chart.on('mouseover', (params: any) => {
      if (params.componentType === 'series') {
        this.container.style.cursor = 'pointer';
      }
    });

    this.chart.on('mouseout', () => {
      this.container.style.cursor = 'default';
    });
  }

  /**
   * 处理手术会话点击事件
   */
  private handleSessionClick(sessionId: string): void {
    const session = this.sessionMap.get(sessionId);
    if (session) {
      // 触发自定义事件
      const event = new CustomEvent('session-select', {
        detail: { session },
        bubbles: true,
      });
      this.container.dispatchEvent(event);
    }
  }

  /**
   * 渲染泳道图
   * @param rooms 手术室列表
   * @param sessions 手术会话列表
   */
  render(rooms: IOperatingRoom[], sessions: SurgerySession[]): void {
    this.rooms = rooms;
    this.sessionMap.clear();
    sessions.forEach(session => {
      this.sessionMap.set(session.id, session);
    });

    // 计算时间范围
    const timeRange = this.calculateTimeRange(sessions);
    const yAxisData = rooms.map(room => room.name);

    // 准备甘特图数据
    const ganttData = this.prepareGanttData(sessions, rooms);

    // 配置图表选项
    const option: any = {
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'item',
        backgroundColor: 'rgba(50, 50, 50, 0.9)',
        borderColor: '#333',
        textStyle: {
          color: '#fff',
        },
        formatter: (params: any) => {
          if (params.data && params.data.sessionId) {
            return this.formatTooltip(params.data);
          }
          return '';
        },
      },
      legend: {
        show: false,
      },
      grid: {
        left: '100',
        right: '50',
        top: '40',
        bottom: '30',
        containLabel: false,
      },
      xAxis: {
        type: 'time',
        min: timeRange.start.getTime(),
        max: timeRange.end.getTime(),
        splitLine: {
          show: true,
          lineStyle: {
            color: 'rgba(255, 255, 255, 0.1)',
            type: 'dashed',
          },
        },
        axisLine: {
          lineStyle: {
            color: 'rgba(255, 255, 255, 0.3)',
          },
        },
        axisLabel: {
          color: 'rgba(255, 255, 255, 0.7)',
          formatter: (value: number) => {
            const date = new Date(value);
            return `${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}`;
          },
        },
        axisTick: {
          lineStyle: {
            color: 'rgba(255, 255, 255, 0.3)',
          },
        },
      },
      yAxis: {
        type: 'category',
        data: yAxisData,
        inverse: false,
        splitLine: {
          show: true,
          lineStyle: {
            color: 'rgba(255, 255, 255, 0.05)',
          },
        },
        axisLine: {
          show: true,
          lineStyle: {
            color: 'rgba(255, 255, 255, 0.2)',
          },
        },
        axisLabel: {
          color: 'rgba(255, 255, 255, 0.9)',
          fontSize: 12,
        },
        axisTick: {
          show: false,
        },
      },
      series: [
        // 当前时间线
        this.options.showCurrentTimeLine ? this.createCurrentTimeLine(timeRange) : ({} as any),
        // 空闲状态背景
        this.createIdleBackgrounds(rooms, timeRange),
        // 手术甘特条
        ...ganttData,
      ],
    };

    this.chart.setOption(option, true);
  }

  /**
   * 创建当前时间线
   */
  private createCurrentTimeLine(timeRange: { start: Date; end: Date }): any {
    return {
      type: 'line',
      name: '当前时间',
      xAxisIndex: 0,
      yAxisIndex: 0,
      markLine: {
        silent: true,
        symbol: 'none',
        lineStyle: {
          color: '#F56C6C',
          width: 2,
          type: 'solid',
        },
        label: {
          show: true,
          position: 'end',
          formatter: '当前',
          color: '#F56C6C',
          fontSize: 10,
        },
        data: [
          {
            xAxis: Date.now(),
          },
        ],
      },
      data: [],
    };
  }

  /**
   * 创建空闲状态背景
   */
  private createIdleBackgrounds(
    rooms: IOperatingRoom[],
    timeRange: { start: Date; end: Date }
  ): any {
    return {
      type: 'custom',
      name: '空闲背景',
      renderItem: (params: any, api: any) => {
        const roomIndex = params.dataIndex;
        const room = rooms[roomIndex];
        const isIdle = room.status === 'IDLE';

        if (!isIdle) {
          return { type: 'rect', shape: { x: 0, y: 0, width: 0, height: 0 } };
        }

        const y = api.coord([0, roomIndex])[1];
        const x = api.coord([timeRange.start.getTime(), 0])[0];
        const x2 = api.coord([timeRange.end.getTime(), 0])[0];

        return {
          type: 'rect',
          shape: {
            x: x,
            y: y - 20,
            width: x2 - x,
            height: 40,
          },
          style: {
            fill: 'rgba(103, 194, 58, 0.08)',
          },
          z: 0,
        };
      },
      data: rooms.map((room, index) => ({ value: index, room })),
      z: 0,
    };
  }

  /**
   * 准备甘特图数据
   */
  private prepareGanttData(
    sessions: SurgerySession[],
    rooms: IOperatingRoom[]
  ): any[] {
    const seriesData: any[] = sessions
      .filter(session => {
        // 过滤掉已结束且不在显示时间范围内的会话
        if (session.endTime && session.status === SurgeryStatus.PATIENT_OUT) {
          const endTime = new Date(session.endTime).getTime();
          const rangeEnd = this.options.timeRangeEnd.getTime();
          return endTime >= this.options.timeRangeStart.getTime() - 3600000; // 多显示1小时
        }
        return true;
      })
      .map(session => this.createSessionBar(session, rooms));

    return seriesData;
  }

  /**
   * 为单个会话创建甘特条
   */
  private createSessionBar(
    session: SurgerySession,
    rooms: IOperatingRoom[]
  ): any {
    const roomIndex = rooms.findIndex(r => r.id === session.roomId);
    if (roomIndex === -1) {
      return { type: 'custom', name: '', data: [] };
    }

    const startTime = new Date(session.actualStartTime || session.scheduledStartTime).getTime();
    const endTime = session.endTime
      ? new Date(session.endTime).getTime()
      : Date.now() + (session as SurgerySessionImpl).getRemainingTime();

    const statusColor = SurgeryStatusColor[session.status];
    const statusText = SurgeryStatusText[session.status];
    const isEmergency = session.isEmergency;

    // 计算条形宽度和位置
    const barWidth = Math.max(endTime - startTime, 300000); // 最小5分钟宽度

    // 计算垂直位置（每个房间一行，甘特条居中）
    const rowHeight = this.options.rowHeight;
    const yOffset = roomIndex * rowHeight + rowHeight / 2;

    // 标签文本
    const labelText = isEmergency
      ? `${session.patient.name} ${statusText} 🔴`
      : `${session.patient.name} ${statusText}`;

    return {
      type: 'custom',
      name: session.id,
      renderItem: (params: any, api: any) => {
        const x = api.coord([startTime, roomIndex])[0];
        const y = api.coord([0, roomIndex])[1];

        // 圆角矩形
        const barHeight = 36;

        // 紧急手术添加红色边框
        const emergencyBorder = isEmergency
          ? {
              borderWidth: 2,
              borderColor: '#F56C6C',
            }
          : {};

        // 超时手术添加特殊标记
        const sessionImpl = session as SurgerySessionImpl;
        const isOvertime = !session.endTime && sessionImpl.isOvertime();

        return {
          type: 'group',
          children: [
            // 背景条
            {
              type: 'rect',
              shape: {
                x: x,
                y: y - barHeight / 2,
                width: barWidth,
                height: barHeight,
                r: [6, 6, 6, 6],
              },
              style: {
                fill: statusColor,
                opacity: 0.85,
                ...emergencyBorder,
              },
            },
            // 进度条（如果手术进行中）
            session.status === SurgeryStatus.SURGERY_IN_PROGRESS ||
            session.status === SurgeryStatus.ANESTHESIA_INDUCING
              ? {
                  type: 'rect',
                  shape: {
                    x: x,
                    y: y - barHeight / 2,
                    width: barWidth,
                    height: barHeight,
                    r: [6, 6, 6, 6],
                  },
                  style: {
                    fill: {
                      type: 'linear',
                      x: 0,
                      y: 0,
                      x2: 1,
                      y2: 0,
                      colorStops: [
                        { offset: 0, color: statusColor },
                        {
                          offset: Math.min(
                            (Date.now() - startTime) / (session.surgery.estimatedDuration * 60 * 1000),
                            1
                          ),
                          color: statusColor,
                        },
                        {
                          offset: Math.min(
                            (Date.now() - startTime) / (session.surgery.estimatedDuration * 60 * 1000),
                            1
                          ),
                          color: 'rgba(255, 255, 255, 0.3)',
                        },
                        { offset: 1, color: 'rgba(255, 255, 255, 0.3)' },
                      ],
                    },
                    opacity: 0.9,
                  },
                }
              : {},
            // 状态文字
            {
              type: 'text',
              style: {
                x: x + 10,
                y: y,
                text: labelText,
                fill: '#fff',
                fontSize: 11,
                fontWeight: 'bold',
                textAlign: 'left',
                textVerticalAlign: 'middle',
              },
            },
            // 超时警告
            isOvertime
              ? {
                  type: 'text',
                  style: {
                    x: x + barWidth - 30,
                    y: y - barHeight / 2 + 5,
                    text: '⚠️',
                    fill: '#fff',
                    fontSize: 12,
                  },
                }
              : {},
            // 进行时长
            {
              type: 'text',
              style: {
                x: x + barWidth - 10,
                y: y,
                text: this.formatDuration(sessionImpl.getElapsedTime()),
                fill: 'rgba(255, 255, 255, 0.8)',
                fontSize: 10,
                textAlign: 'right',
                textVerticalAlign: 'middle',
              },
            },
          ],
        };
      },
      data: [
        {
          value: [startTime, roomIndex],
          sessionId: session.id,
          session: session,
        },
      ],
      z: 10,
    };
  }

  /**
   * 格式化时长显示
   */
  private formatDuration(ms: number): string {
    const hours = Math.floor(ms / 3600000);
    const minutes = Math.floor((ms % 3600000) / 60000);
    if (hours > 0) {
      return `${hours}h${minutes}m`;
    }
    return `${minutes}m`;
  }

  /**
   * 格式化提示框内容
   */
  private formatTooltip(data: any): string {
    const session = data.session as SurgerySession;
    if (!session) return '';

    const startTime = new Date(session.actualStartTime || session.scheduledStartTime);
    const endTime = session.endTime ? new Date(session.endTime) : null;
    const sessionImpl = session as SurgerySessionImpl;
    const elapsed = sessionImpl.getElapsedTime();

    let html = `<div style="font-weight: bold; margin-bottom: 5px; font-size: 13px;">`;
    html += session.isEmergency ? '🔴 急诊手术' : '';
    html += `</div>`;
    html += `<div style="margin-bottom: 3px;">患者: ${session.patient.name} (${session.patient.gender === 'MALE' ? '男' : session.patient.gender === 'FEMALE' ? '女' : '未知'}, ${session.patient.age}岁)</div>`;
    html += `<div style="margin-bottom: 3px;">手术: ${session.surgery.name}</div>`;
    html += `<div style="margin-bottom: 3px;">主刀: ${session.surgery.surgeonName}</div>`;
    html += `<div style="margin-bottom: 3px;">麻醉: ${session.surgery.anesthesiologistName}</div>`;
    html += `<div style="margin-bottom: 3px;">状态: ${SurgeryStatusText[session.status]}</div>`;
    html += `<div style="margin-bottom: 3px;">开始: ${startTime.toLocaleTimeString()}</div>`;
    if (endTime) {
      html += `<div style="margin-bottom: 3px;">结束: ${endTime.toLocaleTimeString()}</div>`;
      html += `<div>耗时: ${this.formatDuration(endTime.getTime() - startTime.getTime())}</div>`;
    } else {
      html += `<div>已进行: ${this.formatDuration(elapsed)}</div>`;
      if (sessionImpl.isOvertime()) {
        html += `<div style="color: #F56C6C;">⚠️ 已超时</div>`;
      }
    }

    return html;
  }

  /**
   * 计算时间范围
   */
  private calculateTimeRange(sessions: SurgerySession[]): { start: Date; end: Date } {
    if (this.options.timeRangeStart && this.options.timeRangeEnd) {
      return {
        start: this.options.timeRangeStart,
        end: this.options.timeRangeEnd,
      };
    }

    let earliest = new Date();
    let latest = new Date();

    sessions.forEach(session => {
      const start = new Date(session.actualStartTime || session.scheduledStartTime);
      const end = session.endTime ? new Date(session.endTime) : new Date(Date.now() + session.surgery.estimatedDuration * 60 * 1000);

      if (start < earliest) earliest = start;
      if (end > latest) latest = end;
    });

    // 如果只有一个时间点，扩展范围
    if (earliest.getTime() === latest.getTime()) {
      latest = new Date(earliest.getTime() + 2 * 60 * 60 * 1000); // 默认2小时
    }

    // 扩展边界
    earliest = new Date(earliest.getTime() - 30 * 60 * 1000); // 往前30分钟
    latest = new Date(latest.getTime() + 30 * 60 * 1000); // 往后30分钟

    return { start: earliest, end: latest };
  }

  /**
   * 局部更新单个手术条
   * @param session 手术会话
   */
  update(session: SurgerySession): void {
    this.sessionMap.set(session.id, session);

    // 只更新有变化的会话数据
    const option: any = {
      series: this.prepareGanttData([session], this.rooms),
    };

    this.chart.setOption(option, false);

    // 如果显示当前时间线，更新它
    if (this.options.showCurrentTimeLine) {
      this.updateCurrentTimeLine();
    }
  }

  /**
   * 更新当前时间线位置
   */
  private updateCurrentTimeLine(): void {
    const option: any = {
      series: [
        {
          type: 'line',
          name: '当前时间',
          markLine: {
            data: [{ xAxis: Date.now() }],
          },
        },
      ],
    };
    this.chart.setOption(option, false);
  }

  /**
   * 批量更新多个手术
   * @param sessions 手术会话列表
   */
  updateMultiple(sessions: SurgerySession[]): void {
    sessions.forEach(session => {
      this.sessionMap.set(session.id, session);
    });

    const option: any = {
      series: this.prepareGanttData(sessions, this.rooms),
    };

    this.chart.setOption(option, false);
  }

  /**
   * 移除已删除的手术
   * @param sessionId 手术会话ID
   */
  removeSession(sessionId: string): void {
    this.sessionMap.delete(sessionId);
    // 重新渲染以移除
    const sessions = Array.from(this.sessionMap.values());
    this.render(this.rooms, sessions);
  }

  /**
   * 设置时间范围
   * @param start 开始时间
   * @param end 结束时间
   */
  setTimeRange(start: Date, end: Date): void {
    this.options.timeRangeStart = start;
    this.options.timeRangeEnd = end;

    const sessions = Array.from(this.sessionMap.values());
    this.render(this.rooms, sessions);
  }

  /**
   * 启用实时刷新模式
   * @param interval 刷新间隔（毫秒）
   */
  startAutoRefresh(interval?: number): void {
    if (interval) {
      this.options.refreshInterval = interval;
    }

    if (this.refreshTimer) {
      clearInterval(this.refreshTimer);
    }

    this.refreshTimer = window.setInterval(() => {
      // 触发刷新事件
      const event = new CustomEvent('gantt-refresh', {
        detail: { timestamp: Date.now() },
        bubbles: true,
      });
      this.container.dispatchEvent(event);

      // 更新当前时间线
      this.updateCurrentTimeLine();
    }, this.options.refreshInterval);
  }

  /**
   * 停止实时刷新模式
   */
  stopAutoRefresh(): void {
    if (this.refreshTimer) {
      clearInterval(this.refreshTimer);
      this.refreshTimer = null;
    }
  }

  /**
   * 调整图表尺寸
   */
  resize(): void {
    this.chart.resize();
  }

  /**
   * 销毁图表实例
   */
  dispose(): void {
    this.stopAutoRefresh();
    this.chart.dispose();
  }

  /**
   * 获取 ECharts 实例（用于高级配置）
   */
  getChart(): any {
    return this.chart;
  }
}

export default GanttChart;