/**
 * 手术室引擎类型别名
 * 提供更简洁的类型引用
 */

import { SurgeryStatus } from './surgery-state';
import { OperatingRoomStatus } from './models';

// 重新导出 SurgeryStatus 枚举
export { SurgeryStatus } from './surgery-state';
export { SurgeryStatusText } from './surgery-state';
export { SurgeryStatusColor } from './surgery-state';

// 重新导出手术室状态枚举
export { OperatingRoomStatus } from './models';
export { OperatingRoomStatusText } from './models';
export { OperatingRoomStatusColor } from './models';

// 重新导出接口（使用 export type）
export type {
  SurgerySession,
  SurgeryEvent,
  PatientInfo,
  SurgeryInfo,
  StatusHistoryEntry,
  IOperatingRoom,
} from './models';

export { SurgerySessionImpl } from './models';
export type { SurgeryEventType } from './models';

/**
 * 手术室查询过滤选项
 */
export interface RoomFilterOptions {
  /** 按状态过滤 */
  status?: OperatingRoomStatus;
  /** 按手术室类型过滤 */
  roomType?: string;
  /** 按位置过滤 */
  location?: string;
  /** 是否可用 */
  available?: boolean;
}

/**
 * 手术会话查询过滤选项
 */
export interface SessionFilterOptions {
  /** 按状态过滤 */
  status?: SurgeryStatus;
  /** 按手术室ID过滤 */
  roomId?: string;
  /** 开始时间范围 */
  startTimeFrom?: Date;
  startTimeTo?: Date;
  /** 是否为急诊 */
  isEmergency?: boolean;
  /** 按主刀医生ID过滤 */
  surgeonId?: string;
  /** 按麻醉医生ID过滤 */
  anesthesiologistId?: string;
}

/**
 * 手术统计信息
 */
export interface SurgeryStats {
  /** 总手术数 */
  total: number;
  /** 各状态数量 */
  byStatus: Record<SurgeryStatus, number>;
  /** 急诊手术数 */
  emergencyCount: number;
  /** 计划手术数 */
  scheduledCount: number;
  /** 平均手术时长（毫秒） */
  averageDuration: number;
  /** 超时手术数 */
  overtimeCount: number;
  /** 今日手术数 */
  todayCount: number;
}

/**
 * 手术室利用率统计
 */
export interface RoomUtilizationStats {
  /** 手术室ID */
  roomId: string;
  /** 手术室名称 */
  roomName: string;
  /** 总使用时长（毫秒） */
  totalUsageTime: number;
  /** 手术数量 */
  surgeryCount: number;
  /** 利用率（百分比） */
  utilizationRate: number;
  /** 平均手术时长（毫秒） */
  averageSurgeryDuration: number;
}

/**
 * 事件订阅回调类型
 */
export type EventCallback<T> = (data: T) => void;

/**
 * 事件类型枚举
 */
export enum EngineEventType {
  /** 手术室添加 */
  ROOM_ADDED = 'room:added',
  /** 手术室移除 */
  ROOM_REMOVED = 'room:removed',
  /** 手术室更新 */
  ROOM_UPDATED = 'room:updated',
  /** 手术会话添加 */
  SESSION_ADDED = 'session:added',
  /** 手术会话更新 */
  SESSION_UPDATED = 'session:updated',
  /** 手术会话状态变更 */
  SESSION_STATUS_CHANGED = 'session:status_changed',
  /** 手术会话移除 */
  SESSION_REMOVED = 'session:removed',
  /** 统计更新 */
  STATS_UPDATED = 'stats:updated',
}

/**
 * 手术会话状态变更事件数据
 */
export interface SessionStatusChangedEvent {
  /** 会话ID */
  sessionId: string;
  /** 手术室ID */
  roomId: string;
  /** 旧状态 */
  oldStatus: SurgeryStatus;
  /** 新状态 */
  newStatus: SurgeryStatus;
  /** 变更时间 */
  timestamp: Date;
}
