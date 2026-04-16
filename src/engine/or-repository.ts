/**
 * 手术室状态仓库（内存）
 * 提供手术室和手术会话的增删改查及事件订阅功能
 */

import { SurgeryStatus } from './surgery-state';
import {
  OperatingRoom,
  OperatingRoomStatus,
  SurgerySession,
  SurgerySessionImpl,
} from './models';
import { StateMachine, stateMachine as defaultStateMachine } from './state-machine';
import {
  SessionFilterOptions,
  SurgeryStats,
  RoomUtilizationStats,
} from './types';
import {
  EngineEventType,
  SessionStatusChangedEvent,
  EventCallback,
} from './types';

/**
 * ORRepository 类
 * 手术室状态内存仓库，支持增删改查和事件订阅
 */
export class ORRepository {
  /** 手术室 Map */
  private rooms: Map<string, OperatingRoom> = new Map();
  /** 手术会话 Map */
  private sessions: Map<string, SurgerySession> = new Map();
  /** 事件订阅 Map */
  private eventListeners: Map<EngineEventType, Set<EventCallback<unknown>>> = new Map();
  /** 状态机实例 */
  private sm: StateMachine;

  constructor(stateMachine?: StateMachine) {
    this.sm = stateMachine || defaultStateMachine;
  }

  // ==================== 手术室操作 ====================

  /**
   * 添加手术室
   */
  addRoom(room: OperatingRoom): void {
    if (this.rooms.has(room.id)) {
      throw new Error(`手术室 ${room.id} 已存在`);
    }
    this.rooms.set(room.id, room);
    this.emit(EngineEventType.ROOM_ADDED, room.toJSON());
  }

  /**
   * 移除手术室
   */
  removeRoom(roomId: string): boolean {
    const room = this.rooms.get(roomId);
    if (!room) {
      return false;
    }
    this.rooms.delete(roomId);
    this.emit(EngineEventType.ROOM_REMOVED, { roomId });
    return true;
  }

  /**
   * 获取手术室
   */
  getRoom(roomId: string): OperatingRoom | undefined {
    return this.rooms.get(roomId);
  }

  /**
   * 获取所有手术室
   */
  getAllRooms(): OperatingRoom[] {
    return Array.from(this.rooms.values());
  }

  /**
   * 获取手术室数量
   */
  getRoomCount(): number {
    return this.rooms.size;
  }

  // ==================== 手术会话操作 ====================

  /**
   * 添加手术会话
   */
  addSession(session: SurgerySession): void {
    if (this.sessions.has(session.id)) {
      throw new Error(`手术会话 ${session.id} 已存在`);
    }
    const sessionImpl = session instanceof SurgerySessionImpl
      ? session
      : SurgerySessionImpl.fromJSON(session);
    this.sessions.set(session.id, sessionImpl);

    // 更新关联手术室的当前会话
    const room = this.rooms.get(session.roomId);
    if (room && !room.currentSessionId) {
      room.currentSessionId = session.id;
      if (room.status === OperatingRoomStatus.IDLE) {
        room.status = OperatingRoomStatus.IN_USE;
      }
      this.emit(EngineEventType.ROOM_UPDATED, room.toJSON());
    }

    this.emit(EngineEventType.SESSION_ADDED, sessionImpl.toJSON());
  }

  /**
   * 移除手术会话
   */
  removeSession(sessionId: string): boolean {
    const session = this.sessions.get(sessionId);
    if (!session) {
      return false;
    }

    // 更新关联手术室
    const room = this.rooms.get(session.roomId);
    if (room && room.currentSessionId === sessionId) {
      room.currentSessionId = undefined;
      room.status = OperatingRoomStatus.IDLE;
      this.emit(EngineEventType.ROOM_UPDATED, room.toJSON());
    }

    this.sessions.delete(sessionId);
    this.emit(EngineEventType.SESSION_REMOVED, { sessionId });
    return true;
  }

  /**
   * 更新手术会话（用于日志更新场景）
   */
  updateSession(sessionId: string, updatedSession: SurgerySession): boolean {
    const existingSession = this.sessions.get(sessionId);
    if (!existingSession) {
      return false;
    }

    // 更新会话数据
    const sessionImpl = existingSession instanceof SurgerySessionImpl
      ? existingSession
      : SurgerySessionImpl.fromJSON(existingSession);

    // 更新各个字段
    sessionImpl.patient = updatedSession.patient;
    sessionImpl.surgery = updatedSession.surgery;
    sessionImpl.status = updatedSession.status;
    sessionImpl.scheduledStartTime = updatedSession.scheduledStartTime;
    sessionImpl.actualStartTime = updatedSession.actualStartTime;
    sessionImpl.endTime = updatedSession.endTime;
    sessionImpl.isEmergency = updatedSession.isEmergency;
    sessionImpl.notes = updatedSession.notes;

    // 更新事件列表
    if (updatedSession.events && Array.isArray(updatedSession.events)) {
      sessionImpl.events = updatedSession.events;
    }

    this.sessions.set(sessionId, sessionImpl);
    this.emit(EngineEventType.SESSION_UPDATED, sessionImpl.toJSON());

    // 如果是结束状态，更新手术室状态
    if (updatedSession.status === SurgeryStatus.PATIENT_OUT) {
      const room = this.rooms.get(sessionImpl.roomId);
      if (room) {
        room.currentSessionId = undefined;
        room.status = OperatingRoomStatus.CLEANING;
        this.emit(EngineEventType.ROOM_UPDATED, room.toJSON());
      }
    }

    return true;
  }

  /**
   * 获取手术会话
   */
  getSession(sessionId: string): SurgerySession | undefined {
    return this.sessions.get(sessionId);
  }

  /**
   * 获取所有手术会话
   */
  getAllSessions(): SurgerySession[] {
    return Array.from(this.sessions.values());
  }

  /**
   * 获取手术会话数量
   */
  getSessionCount(): number {
    return this.sessions.size;
  }

  // ==================== 状态更新操作 ====================

  /**
   * 更新手术会话状态
   */
  updateSessionStatus(
    roomId: string,
    sessionId: string,
    newStatus: SurgeryStatus,
    operator?: string,
    reason?: string
  ): boolean {
    const session = this.sessions.get(sessionId);
    if (!session) {
      throw new Error(`手术会话 ${sessionId} 不存在`);
    }

    if (!(session instanceof SurgerySessionImpl)) {
      throw new Error('手术会话类型错误');
    }

    const oldStatus = session.status;

    // 验证状态转换合法性
    if (!this.sm.isValidTransition(oldStatus, newStatus)) {
      throw new Error(
        `状态转换不合法: ${oldStatus} -> ${newStatus}，` +
        `可用转换: ${this.sm.getAvailableTransitions(oldStatus).join(', ') || '无'}`
      );
    }

    // 更新状态
    session.updateStatus(newStatus, operator, reason);

    // 如果是结束状态，更新手术室状态
    if (newStatus === SurgeryStatus.PATIENT_OUT) {
      const room = this.rooms.get(roomId);
      if (room) {
        room.currentSessionId = undefined;
        room.status = OperatingRoomStatus.CLEANING;
        this.emit(EngineEventType.ROOM_UPDATED, room.toJSON());
      }
    }

    // 触发事件
    this.emit(EngineEventType.SESSION_STATUS_CHANGED, {
      sessionId,
      roomId,
      oldStatus,
      newStatus,
      timestamp: new Date(),
    } as SessionStatusChangedEvent);

    this.emit(EngineEventType.SESSION_UPDATED, session.toJSON());
    return true;
  }

  // ==================== 查询操作 ====================

  /**
   * 按状态获取手术会话
   */
  getSessionsByStatus(status: SurgeryStatus): SurgerySession[] {
    return this.getAllSessions().filter(s => s.status === status);
  }

  /**
   * 按手术室获取手术会话
   */
  getSessionsByRoom(roomId: string): SurgerySession[] {
    return this.getAllSessions().filter(s => s.roomId === roomId);
  }

  /**
   * 按过滤选项查询手术会话
   */
  getSessionsByFilter(options: SessionFilterOptions): SurgerySession[] {
    let sessions = this.getAllSessions();

    if (options.status !== undefined) {
      sessions = sessions.filter(s => s.status === options.status);
    }
    if (options.roomId !== undefined) {
      sessions = sessions.filter(s => s.roomId === options.roomId);
    }
    if (options.isEmergency !== undefined) {
      sessions = sessions.filter(s => s.isEmergency === options.isEmergency);
    }
    if (options.surgeonId !== undefined) {
      sessions = sessions.filter(s => s.surgery.surgeonId === options.surgeonId);
    }
    if (options.anesthesiologistId !== undefined) {
      sessions = sessions.filter(s => s.surgery.anesthesiologistId === options.anesthesiologistId);
    }
    if (options.startTimeFrom !== undefined) {
      sessions = sessions.filter(
        s => s.scheduledStartTime >= options.startTimeFrom!
      );
    }
    if (options.startTimeTo !== undefined) {
      sessions = sessions.filter(
        s => s.scheduledStartTime <= options.startTimeTo!
      );
    }

    return sessions;
  }

  /**
   * 获取当前正在进行的手术会话
   */
  getActiveSessions(): SurgerySession[] {
    const activeStatuses = [
      SurgeryStatus.PATIENT_IN,
      SurgeryStatus.ANESTHESIA_INDUCING,
      SurgeryStatus.SURGERY_IN_PROGRESS,
      SurgeryStatus.ANESTHESIA_RECOVERING,
    ];
    return this.getAllSessions().filter(s => activeStatuses.includes(s.status));
  }

  // ==================== 统计操作 ====================

  /**
   * 获取手术统计信息
   */
  getStats(): SurgeryStats {
    const sessions = this.getAllSessions();
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const byStatus: Record<SurgeryStatus, number> = {
      [SurgeryStatus.SCHEDULED]: 0,
      [SurgeryStatus.PATIENT_IN]: 0,
      [SurgeryStatus.ANESTHESIA_INDUCING]: 0,
      [SurgeryStatus.SURGERY_IN_PROGRESS]: 0,
      [SurgeryStatus.SURGERY_ENDED]: 0,
      [SurgeryStatus.ANESTHESIA_RECOVERING]: 0,
      [SurgeryStatus.PATIENT_OUT]: 0,
    };

    let totalDuration = 0;
    let completedCount = 0;
    let overtimeCount = 0;
    let emergencyCount = 0;
    let scheduledCount = 0;
    let todayCount = 0;

    for (const session of sessions) {
      byStatus[session.status]++;

      if (session.isEmergency) emergencyCount++;
      if (session.status === SurgeryStatus.SCHEDULED) scheduledCount++;

      // 计算已完成手术的时长
      if (session.endTime) {
        completedCount++;
        const duration = session.endTime.getTime() - session.scheduledStartTime.getTime();
        totalDuration += duration;
        if ((session as SurgerySessionImpl).isOvertime()) overtimeCount++;
      }

      // 统计今日手术
      if (session.scheduledStartTime >= today) {
        todayCount++;
      }
    }

    return {
      total: sessions.length,
      byStatus,
      emergencyCount,
      scheduledCount,
      averageDuration: completedCount > 0 ? totalDuration / completedCount : 0,
      overtimeCount,
      todayCount,
    };
  }

  /**
   * 获取手术室利用率统计
   */
  getRoomUtilization(): RoomUtilizationStats[] {
    const rooms = this.getAllRooms();
    const stats: RoomUtilizationStats[] = [];

    for (const room of rooms) {
      const roomSessions = this.getSessionsByRoom(room.id);
      const completedSessions = roomSessions.filter(s => s.endTime);

      let totalUsageTime = 0;
      for (const session of completedSessions) {
        if (session.endTime && session.actualStartTime) {
          totalUsageTime += session.endTime.getTime() - session.actualStartTime.getTime();
        }
      }

      // 假设统计周期为一天（8小时 = 8 * 60 * 60 * 1000 ms）
      const periodTime = 8 * 60 * 60 * 1000;
      const utilizationRate = periodTime > 0 ? (totalUsageTime / periodTime) * 100 : 0;

      stats.push({
        roomId: room.id,
        roomName: room.name,
        totalUsageTime,
        surgeryCount: completedSessions.length,
        utilizationRate: Math.min(100, utilizationRate),
        averageSurgeryDuration: completedSessions.length > 0
          ? totalUsageTime / completedSessions.length
          : 0,
      });
    }

    return stats;
  }

  // ==================== 事件订阅 ====================

  /**
   * 订阅事件
   */
  on<T>(event: EngineEventType, callback: EventCallback<T>): () => void {
    if (!this.eventListeners.has(event)) {
      this.eventListeners.set(event, new Set());
    }
    this.eventListeners.get(event)!.add(callback as EventCallback<unknown>);

    // 返回取消订阅函数
    return () => {
      this.eventListeners.get(event)?.delete(callback as EventCallback<unknown>);
    };
  }

  /**
   * 取消订阅事件
   */
  off(event: EngineEventType, callback: EventCallback<unknown>): void {
    this.eventListeners.get(event)?.delete(callback);
  }

  /**
   * 触发事件
   */
  private emit(event: EngineEventType, data: unknown): void {
    const listeners = this.eventListeners.get(event);
    if (listeners) {
      for (const listener of listeners) {
        try {
          listener(data);
        } catch (error) {
          console.error(`事件处理错误 ${event}:`, error);
        }
      }
    }
  }

  // ==================== 批量操作 ====================

  /**
   * 批量添加手术室
   */
  addRooms(rooms: OperatingRoom[]): void {
    for (const room of rooms) {
      this.addRoom(room);
    }
  }

  /**
   * 批量添加手术会话
   */
  addSessions(sessions: SurgerySession[]): void {
    for (const session of sessions) {
      this.addSession(session);
    }
  }

  /**
   * 清空所有数据
   */
  clear(): void {
    this.rooms.clear();
    this.sessions.clear();
  }
}
