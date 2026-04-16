/**
 * 手术室数据模型
 * 定义手术室、手术会话和手术事件的核心数据结构
 */

import { SurgeryStatus } from './surgery-state';

/**
 * 手术事件接口
 * 记录手术过程中的单个事件（如状态变更、麻醉开始、手术刀切入等）
 */
export interface SurgeryEvent {
  /** 事件唯一标识 */
  id: string;
  /** 关联的手术会话ID */
  sessionId: string;
  /** 事件类型 */
  type: SurgeryEventType;
  /** 事件发生时间 */
  timestamp: Date;
  /** 事件描述（可选） */
  description?: string;
  /** 关联的操作人员ID（可选） */
  operatorId?: string;
  /** 附加数据（可选） */
  metadata?: Record<string, unknown>;
}

/**
 * 手术事件类型枚举
 */
export type SurgeryEventType =
  | 'STATUS_CHANGE'      // 状态变更
  | 'ANESTHESIA_START'   // 麻醉开始
  | 'ANESTHESIA_END'     // 麻醉结束
  | 'SURGERY_START'      // 手术开始
  | 'SURGERY_END'        // 手术结束
  | 'PATIENT_IN'         // 患者入室
  | 'PATIENT_OUT'        // 患者离室
  | 'EMERGENCY'          // 紧急情况
  | 'COMMENT';           // 备注

/**
 * 患者信息接口
 */
export interface PatientInfo {
  /** 患者ID */
  id: string;
  /** 患者姓名 */
  name: string;
  /** 性别 */
  gender: 'MALE' | 'FEMALE' | 'UNKNOWN';
  /** 年龄 */
  age: number;
  /** 床位号（可选） */
  bedNumber?: string;
  /** 入院日期（可选） */
  admissionDate?: Date;
  /** 诊断（可选） */
  diagnosis?: string;
}

/**
 * 手术信息接口
 */
export interface SurgeryInfo {
  /** 手术ID */
  id: string;
  /** 手术名称 */
  name: string;
  /** 手术类型（如：腹腔镜、开放手术等） */
  surgeryType: string;
  /** 主刀医生ID */
  surgeonId: string;
  /** 主刀医生姓名 */
  surgeonName: string;
  /** 麻醉医生ID */
  anesthesiologistId: string;
  /** 麻醉医生姓名 */
  anesthesiologistName: string;
  /** 巡回护士ID（可选） */
  circulatingNurseId?: string;
  /** 洗手护士ID（可选） */
  scrubNurseId?: string;
  /** 手术等级（1-4级） */
  surgeryLevel?: 1 | 2 | 3 | 4;
  /** 预计手术时长（分钟） */
  estimatedDuration: number;
  /** 切口等级（I/II/III/IV） */
  incisionGrade?: 'I' | 'II' | 'III' | 'IV';
}

/**
 * 状态历史记录接口
 * 记录状态变更的时间和原因
 */
export interface StatusHistoryEntry {
  /** 状态 */
  status: SurgeryStatus;
  /** 进入该状态的时间 */
  timestamp: Date;
  /** 状态持续时长（毫秒）- 在状态仍在进行时为估算 */
  duration?: number;
  /** 变更原因（可选） */
  reason?: string;
  /** 操作人 */
  operator?: string;
}

/**
 * 手术会话接口
 * 代表一次完整的手术过程
 */
export interface SurgerySession {
  /** 会话唯一标识 */
  id: string;
  /** 关联的手术室ID */
  roomId: string;
  /** 患者信息 */
  patient: PatientInfo;
  /** 手术信息 */
  surgery: SurgeryInfo;
  /** 当前状态 */
  status: SurgeryStatus;
  /** 计划开始时间 */
  scheduledStartTime: Date;
  /** 实际开始时间（可选） */
  actualStartTime?: Date;
  /** 结束时间（可选） */
  endTime?: Date;
  /** 状态历史记录 */
  statusHistory: StatusHistoryEntry[];
  /** 手术事件列表 */
  events: SurgeryEvent[];
  /** 创建时间 */
  createdAt: Date;
  /** 更新时间 */
  updatedAt: Date;
  /** 备注（可选） */
  notes?: string;
  /** 是否为急诊手术 */
  isEmergency: boolean;
  /** 附加数据（可选） */
  metadata?: Record<string, unknown>;
}

/**
 * 手术室接口
 * 代表一个手术室及其当前状态
 */
export interface IOperatingRoom {
  /** 手术室ID */
  id: string;
  /** 手术室名称（如：1号手术室） */
  name: string;
  /** 手术室编号 */
  roomNumber: string;
  /** 所在楼层或区域 */
  location?: string;
  /** 手术室类型（如：综合、专科、数字化） */
  roomType?: string;
  /** 当前手术会话ID（如果没有则为空） */
  currentSessionId?: string;
  /** 当前状态 */
  status: OperatingRoomStatus;
  /** 容量（同时容纳手术数量，默认1） */
  capacity: number;
}

/**
 * 手术室状态枚举
 */
export enum OperatingRoomStatus {
  /** 空闲 */
  IDLE = 'IDLE',
  /** 使用中 */
  IN_USE = 'IN_USE',
  /** 清洁中 */
  CLEANING = 'CLEANING',
  /** 维护中 */
  MAINTENANCE = 'MAINTENANCE',
  /** 不可用 */
  UNAVAILABLE = 'UNAVAILABLE',
}

/**
 * 手术室状态中文描述
 */
export const OperatingRoomStatusText: Record<OperatingRoomStatus, string> = {
  [OperatingRoomStatus.IDLE]: '空闲',
  [OperatingRoomStatus.IN_USE]: '使用中',
  [OperatingRoomStatus.CLEANING]: '清洁中',
  [OperatingRoomStatus.MAINTENANCE]: '维护中',
  [OperatingRoomStatus.UNAVAILABLE]: '不可用',
};

/**
 * 手术室状态颜色映射
 */
export const OperatingRoomStatusColor: Record<OperatingRoomStatus, string> = {
  [OperatingRoomStatus.IDLE]: '#67C23A',      // 绿色-空闲
  [OperatingRoomStatus.IN_USE]: '#409EFF',    // 蓝色-使用中
  [OperatingRoomStatus.CLEANING]: '#E6A23C',  // 橙色-清洁中
  [OperatingRoomStatus.MAINTENANCE]: '#909399', // 灰色-维护中
  [OperatingRoomStatus.UNAVAILABLE]: '#F56C6C', // 红色-不可用
};

/**
 * OperatingRoom 类
 * 实现 IOperatingRoom 接口，提供手术室的完整功能
 */
export class OperatingRoom implements IOperatingRoom {
  /** 手术室ID */
  id: string;
  /** 手术室名称 */
  name: string;
  /** 手术室编号 */
  roomNumber: string;
  /** 所在楼层或区域 */
  location?: string;
  /** 手术室类型 */
  roomType?: string;
  /** 当前手术会话ID */
  currentSessionId?: string;
  /** 当前状态 */
  status: OperatingRoomStatus;
  /** 容量 */
  capacity: number;

  constructor(data: IOperatingRoom) {
    this.id = data.id;
    this.name = data.name;
    this.roomNumber = data.roomNumber;
    this.location = data.location;
    this.roomType = data.roomType;
    this.currentSessionId = data.currentSessionId;
    this.status = data.status;
    this.capacity = data.capacity;
  }

  /**
   * 检查手术室是否可用
   */
  isAvailable(): boolean {
    return this.status === OperatingRoomStatus.IDLE;
  }

  /**
   * 检查手术室是否在使用中
   */
  isInUse(): boolean {
    return this.status === OperatingRoomStatus.IN_USE;
  }

  /**
   * 开始使用手术室
   */
  startUse(sessionId: string): void {
    this.currentSessionId = sessionId;
    this.status = OperatingRoomStatus.IN_USE;
  }

  /**
   * 结束使用手术室
   */
  endUse(): void {
    this.currentSessionId = undefined;
    this.status = OperatingRoomStatus.IDLE;
  }

  /**
   * 设置为清洁中
   */
  setCleaning(): void {
    this.status = OperatingRoomStatus.CLEANING;
  }

  /**
   * 设置为维护中
   */
  setMaintenance(): void {
    this.status = OperatingRoomStatus.MAINTENANCE;
  }

  /**
   * 设置为不可用
   */
  setUnavailable(): void {
    this.status = OperatingRoomStatus.UNAVAILABLE;
  }

  /**
   * 转换为可序列化对象
   */
  toJSON(): IOperatingRoom {
    return {
      id: this.id,
      name: this.name,
      roomNumber: this.roomNumber,
      location: this.location,
      roomType: this.roomType,
      currentSessionId: this.currentSessionId,
      status: this.status,
      capacity: this.capacity,
    };
  }
}

/**
 * SurgerySession 类
 * 实现 SurgerySession 接口，提供手术会话的完整功能
 */
export class SurgerySessionImpl implements SurgerySession {
  /** 会话唯一标识 */
  id: string;
  /** 关联的手术室ID */
  roomId: string;
  /** 患者信息 */
  patient: PatientInfo;
  /** 手术信息 */
  surgery: SurgeryInfo;
  /** 当前状态 */
  status: SurgeryStatus;
  /** 计划开始时间 */
  scheduledStartTime: Date;
  /** 实际开始时间 */
  actualStartTime?: Date;
  /** 结束时间 */
  endTime?: Date;
  /** 状态历史记录 */
  statusHistory: StatusHistoryEntry[];
  /** 手术事件列表 */
  events: SurgeryEvent[];
  /** 创建时间 */
  createdAt: Date;
  /** 更新时间 */
  updatedAt: Date;
  /** 备注 */
  notes?: string;
  /** 是否为急诊手术 */
  isEmergency: boolean;
  /** 附加数据 */
  metadata?: Record<string, unknown>;

  constructor(data: SurgerySession) {
    this.id = data.id;
    this.roomId = data.roomId;
    this.patient = data.patient;
    this.surgery = data.surgery;
    this.status = data.status;
    this.scheduledStartTime = data.scheduledStartTime;
    this.actualStartTime = data.actualStartTime;
    this.endTime = data.endTime;
    this.statusHistory = [...data.statusHistory];
    this.events = [...data.events];
    this.createdAt = data.createdAt;
    this.updatedAt = data.updatedAt;
    this.notes = data.notes;
    this.isEmergency = data.isEmergency;
    this.metadata = data.metadata ? { ...data.metadata } : undefined;
  }

  /**
   * 获取当前手术已进行时长（毫秒）
   */
  getElapsedTime(): number {
    const start = this.actualStartTime || this.scheduledStartTime;
    const end = this.endTime || new Date();
    return end.getTime() - start.getTime();
  }

  /**
   * 获取当前手术预计剩余时长（毫秒）
   */
  getRemainingTime(): number {
    const elapsed = this.getElapsedTime();
    const estimated = this.surgery.estimatedDuration * 60 * 1000;
    return Math.max(0, estimated - elapsed);
  }

  /**
   * 获取当前状态已持续时长（毫秒）
   */
  getCurrentStatusDuration(): number {
    const currentStatusEntry = this.statusHistory[this.statusHistory.length - 1];
    if (!currentStatusEntry) return 0;
    return new Date().getTime() - currentStatusEntry.timestamp.getTime();
  }

  /**
   * 添加状态变更历史
   */
  addStatusHistory(status: SurgeryStatus, operator?: string, reason?: string): void {
    const entry: StatusHistoryEntry = {
      status,
      timestamp: new Date(),
      operator,
      reason,
    };
    this.statusHistory.push(entry);
    this.updatedAt = new Date();
  }

  /**
   * 添加手术事件
   */
  addEvent(event: Omit<SurgeryEvent, 'id' | 'sessionId'>): void {
    const newEvent: SurgeryEvent = {
      ...event,
      id: `evt_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      sessionId: this.id,
    };
    this.events.push(newEvent);
    this.updatedAt = new Date();
  }

  /**
   * 更新状态
   */
  updateStatus(newStatus: SurgeryStatus, operator?: string, reason?: string): void {
    this.status = newStatus;
    this.addStatusHistory(newStatus, operator, reason);
    this.updatedAt = new Date();

    // 如果是结束状态，记录结束时间
    if (newStatus === SurgeryStatus.PATIENT_OUT) {
      this.endTime = new Date();
    }
    // 如果是开始状态，记录实际开始时间
    if (newStatus === SurgeryStatus.PATIENT_IN && !this.actualStartTime) {
      this.actualStartTime = new Date();
    }
  }

  /**
   * 检查手术是否已完成
   */
  isCompleted(): boolean {
    return this.status === SurgeryStatus.PATIENT_OUT;
  }

  /**
   * 检查手术是否超时（超过预计时长）
   */
  isOvertime(): boolean {
    return this.getElapsedTime() > this.surgery.estimatedDuration * 60 * 1000;
  }

  /**
   * 转换为可序列化对象
   */
  toJSON(): SurgerySession {
    return {
      id: this.id,
      roomId: this.roomId,
      patient: { ...this.patient },
      surgery: { ...this.surgery },
      status: this.status,
      scheduledStartTime: this.scheduledStartTime,
      actualStartTime: this.actualStartTime,
      endTime: this.endTime,
      statusHistory: [...this.statusHistory],
      events: [...this.events],
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
      notes: this.notes,
      isEmergency: this.isEmergency,
      metadata: this.metadata ? { ...this.metadata } : undefined,
    };
  }

  /**
   * 从 JSON 对象创建实例
   */
  static fromJSON(json: SurgerySession): SurgerySessionImpl {
    // 转换日期字符串为 Date 对象
    const session: SurgerySession = {
      ...json,
      scheduledStartTime: new Date(json.scheduledStartTime),
      actualStartTime: json.actualStartTime ? new Date(json.actualStartTime) : undefined,
      endTime: json.endTime ? new Date(json.endTime) : undefined,
      createdAt: new Date(json.createdAt),
      updatedAt: new Date(json.updatedAt),
      statusHistory: json.statusHistory.map(entry => ({
        ...entry,
        timestamp: new Date(entry.timestamp),
      })),
      events: json.events.map(event => ({
        ...event,
        timestamp: new Date(event.timestamp),
      })),
    };
    return new SurgerySessionImpl(session);
  }
}
