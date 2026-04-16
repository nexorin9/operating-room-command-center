/**
 * JSON 格式手麻日志解析器
 * 解析手麻系统导出的 JSON 格式日志，转换为内部数据结构
 */

import {
  SurgerySession,
  SurgerySessionImpl,
  SurgeryEvent,
  SurgeryEventType,
  PatientInfo,
  SurgeryInfo,
  StatusHistoryEntry,
} from '../engine';
import { SurgeryStatus } from '../engine/surgery-state';

/**
 * JSON 日志解析器接口
 */
export interface ILogParser {
  /** 解析原始字符串为手术事件列表 */
  parse(rawLog: string): SurgeryEvent[];
  /** 将日志转换为手术会话 */
  toSession(log: any): SurgerySession;
}

/**
 * JSON 手麻日志解析器
 * 假设 JSON 格式如下：
 * {
 *   "sessionId": "sess_001",
 *   "roomId": "OR_01",
 *   "patient": { "id": "p001", "name": "张三", "gender": "MALE", "age": 45 },
 *   "surgery": { "id": "sur_001", "name": "腹腔镜胆囊切除术", ... },
 *   "events": [
 *     { "type": "STATUS_CHANGE", "timestamp": "2024-01-15T08:00:00Z", "description": "患者入室", "operatorId": "nurse_001" },
 *     ...
 *   ],
 *   "status": "PATIENT_IN",
 *   "scheduledStartTime": "2024-01-15T08:00:00Z"
 * }
 */
export class JSONAnesthesiaLogParser implements ILogParser {
  /**
   * 解析 JSON 格式原始日志字符串
   * @param rawJSON JSON 格式的原始日志字符串
   * @returns 手术事件列表
   */
  parse(rawJSON: string): SurgeryEvent[] {
    const log = JSON.parse(rawJSON);

    if (!this.validateSchema(log)) {
      throw new Error('Invalid JSON log schema: missing required fields');
    }

    return this.extractEvents(log);
  }

  /**
   * 验证 JSON 日志必要字段
   * @param log 解析后的 JSON 对象
   * @returns 是否通过验证
   */
  validateSchema(log: any): boolean {
    if (!log || typeof log !== 'object') {
      return false;
    }

    // 必须包含 sessionId
    if (!log.sessionId || typeof log.sessionId !== 'string') {
      return false;
    }

    // 必须包含 roomId
    if (!log.roomId || typeof log.roomId !== 'string') {
      return false;
    }

    // 必须包含 patient 对象
    if (!log.patient || typeof log.patient !== 'object') {
      return false;
    }
    if (!log.patient.id || typeof log.patient.id !== 'string') {
      return false;
    }

    // 必须包含 surgery 对象
    if (!log.surgery || typeof log.surgery !== 'object') {
      return false;
    }
    if (!log.surgery.id || typeof log.surgery.id !== 'string') {
      return false;
    }

    // 必须包含 status
    if (!log.status || typeof log.status !== 'string') {
      return false;
    }

    // 必须包含 scheduledStartTime
    if (!log.scheduledStartTime) {
      return false;
    }

    return true;
  }

  /**
   * 从 JSON 日志中提取事件列表
   * @param log 解析后的 JSON 对象
   * @returns 手术事件列表
   */
  private extractEvents(log: any): SurgeryEvent[] {
    const events: SurgeryEvent[] = [];
    const sessionId = log.sessionId;

    // 处理 events 数组
    if (Array.isArray(log.events)) {
      for (const evt of log.events) {
        const event = this.parseEvent(evt, sessionId);
        if (event) {
          events.push(event);
        }
      }
    }

    // 如果没有 events 数组但有 statusHistory，从状态历史构造事件
    if (events.length === 0 && Array.isArray(log.statusHistory)) {
      for (const entry of log.statusHistory) {
        const event: SurgeryEvent = {
          id: `evt_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
          sessionId,
          type: 'STATUS_CHANGE' as SurgeryEventType,
          timestamp: new Date(entry.timestamp),
          description: `状态变更为 ${entry.status}`,
          operatorId: entry.operator,
          metadata: { reason: entry.reason },
        };
        events.push(event);
      }
    }

    return events;
  }

  /**
   * 解析单个事件对象
   */
  private parseEvent(evt: any, sessionId: string): SurgeryEvent | null {
    if (!evt || typeof evt !== 'object') {
      return null;
    }

    const eventType = this.normalizeEventType(evt.type);
    if (!eventType) {
      return null;
    }

    return {
      id: evt.id || `evt_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      sessionId,
      type: eventType,
      timestamp: new Date(evt.timestamp),
      description: evt.description,
      operatorId: evt.operatorId,
      metadata: evt.metadata,
    };
  }

  /**
   * 标准化事件类型字符串
   */
  private normalizeEventType(type: string | undefined): SurgeryEventType | null {
    if (!type) return null;

    const typeMap: Record<string, SurgeryEventType> = {
      'STATUS_CHANGE': 'STATUS_CHANGE',
      'ANESTHESIA_START': 'ANESTHESIA_START',
      'ANESTHESIA_END': 'ANESTHESIA_END',
      'SURGERY_START': 'SURGERY_START',
      'SURGERY_END': 'SURGERY_END',
      'PATIENT_IN': 'PATIENT_IN',
      'PATIENT_OUT': 'PATIENT_OUT',
      'EMERGENCY': 'EMERGENCY',
      'COMMENT': 'COMMENT',
      // 支持中文状态转为事件
      '已排班': 'STATUS_CHANGE',
      '患者入室': 'PATIENT_IN',
      '麻醉诱导': 'STATUS_CHANGE',
      '手术进行中': 'SURGERY_START',
      '手术结束': 'SURGERY_END',
      '麻醉复苏': 'STATUS_CHANGE',
      '患者离室': 'PATIENT_OUT',
    };

    return typeMap[type] || 'STATUS_CHANGE';
  }

  /**
   * 将 JSON 日志转换为手术会话
   * @param log 解析后的 JSON 对象
   * @returns 手术会话
   */
  toSession(log: any): SurgerySession {
    if (!this.validateSchema(log)) {
      throw new Error('Invalid JSON log schema: missing required fields');
    }

    // 构建患者信息
    const patient: PatientInfo = {
      id: log.patient.id,
      name: log.patient.name || '未知',
      gender: this.normalizeGender(log.patient.gender),
      age: log.patient.age || 0,
      bedNumber: log.patient.bedNumber,
      admissionDate: log.patient.admissionDate ? new Date(log.patient.admissionDate) : undefined,
      diagnosis: log.patient.diagnosis,
    };

    // 构建手术信息
    const surgery: SurgeryInfo = {
      id: log.surgery.id,
      name: log.surgery.name || '未知手术',
      surgeryType: log.surgery.surgeryType || '未知类型',
      surgeonId: log.surgery.surgeonId || '',
      surgeonName: log.surgery.surgeonName || '未知医生',
      anesthesiologistId: log.surgery.anesthesiologistId || '',
      anesthesiologistName: log.surgery.anesthesiologistName || '未知麻醉医生',
      circulatingNurseId: log.surgery.circulatingNurseId,
      scrubNurseId: log.surgery.scrubNurseId,
      surgeryLevel: log.surgery.surgeryLevel,
      estimatedDuration: log.surgery.estimatedDuration || 60,
      incisionGrade: log.surgery.incisionGrade,
    };

    // 构建状态历史
    const statusHistory: StatusHistoryEntry[] = this.buildStatusHistory(log);

    // 构建事件列表
    const events: SurgeryEvent[] = this.extractEvents(log);

    // 确定当前状态
    const currentStatus = this.normalizeSurgeryStatus(log.status);

    // 构建会话对象
    const sessionData: SurgerySession = {
      id: log.sessionId,
      roomId: log.roomId,
      patient,
      surgery,
      status: currentStatus,
      scheduledStartTime: new Date(log.scheduledStartTime),
      actualStartTime: log.actualStartTime ? new Date(log.actualStartTime) : undefined,
      endTime: log.endTime ? new Date(log.endTime) : undefined,
      statusHistory,
      events,
      createdAt: log.createdAt ? new Date(log.createdAt) : new Date(),
      updatedAt: log.updatedAt ? new Date(log.updatedAt) : new Date(),
      notes: log.notes,
      isEmergency: log.isEmergency || false,
      metadata: log.metadata,
    };

    return new SurgerySessionImpl(sessionData);
  }

  /**
   * 标准化性别字段
   */
  private normalizeGender(gender: string | undefined): 'MALE' | 'FEMALE' | 'UNKNOWN' {
    if (!gender) return 'UNKNOWN';

    const genderMap: Record<string, 'MALE' | 'FEMALE' | 'UNKNOWN'> = {
      'MALE': 'MALE',
      'FEMALE': 'FEMALE',
      'male': 'MALE',
      'female': 'FEMALE',
      '男': 'MALE',
      '女': 'FEMALE',
      '男/女': 'UNKNOWN',
      'unknown': 'UNKNOWN',
    };

    return genderMap[gender] || 'UNKNOWN';
  }

  /**
   * 标准化手术状态
   */
  private normalizeSurgeryStatus(status: string | undefined): SurgeryStatus {
    if (!status) return SurgeryStatus.SCHEDULED;

    const statusMap: Record<string, SurgeryStatus> = {
      'SCHEDULED': SurgeryStatus.SCHEDULED,
      'PATIENT_IN': SurgeryStatus.PATIENT_IN,
      'ANESTHESIA_INDUCING': SurgeryStatus.ANESTHESIA_INDUCING,
      'SURGERY_IN_PROGRESS': SurgeryStatus.SURGERY_IN_PROGRESS,
      'SURGERY_ENDED': SurgeryStatus.SURGERY_ENDED,
      'ANESTHESIA_RECOVERING': SurgeryStatus.ANESTHESIA_RECOVERING,
      'PATIENT_OUT': SurgeryStatus.PATIENT_OUT,
      // 中文状态
      '已排班': SurgeryStatus.SCHEDULED,
      '患者入室': SurgeryStatus.PATIENT_IN,
      '麻醉诱导': SurgeryStatus.ANESTHESIA_INDUCING,
      '手术进行中': SurgeryStatus.SURGERY_IN_PROGRESS,
      '手术结束': SurgeryStatus.SURGERY_ENDED,
      '麻醉复苏': SurgeryStatus.ANESTHESIA_RECOVERING,
      '患者离室': SurgeryStatus.PATIENT_OUT,
    };

    return statusMap[status] || SurgeryStatus.SCHEDULED;
  }

  /**
   * 从 JSON 日志构建状态历史
   */
  private buildStatusHistory(log: any): StatusHistoryEntry[] {
    const history: StatusHistoryEntry[] = [];

    // 如果有明确的状态历史记录
    if (Array.isArray(log.statusHistory)) {
      for (const entry of log.statusHistory) {
        history.push({
          status: this.normalizeSurgeryStatus(entry.status),
          timestamp: new Date(entry.timestamp),
          duration: entry.duration,
          reason: entry.reason,
          operator: entry.operator,
        });
      }
    } else if (log.scheduledStartTime) {
      // 如果没有状态历史，至少记录初始状态
      history.push({
        status: this.normalizeSurgeryStatus(log.status),
        timestamp: new Date(log.scheduledStartTime),
        operator: 'system',
      });
    }

    return history;
  }

  /**
   * 解析批量 JSON 日志（JSON Lines 格式，每行一个 JSON 对象）
   * @param jsonLines  JSON Lines 格式字符串
   * @returns 手术会话列表
   */
  parseBatch(jsonLines: string): SurgerySession[] {
    const sessions: SurgerySession[] = [];
    const lines = jsonLines.trim().split('\n');

    for (const line of lines) {
      if (line.trim()) {
        try {
          const log = JSON.parse(line);
          const session = this.toSession(log);
          sessions.push(session);
        } catch (e) {
          // 跳过解析失败的行
          console.warn(`Failed to parse line: ${line.substring(0, 100)}...`);
        }
      }
    }

    return sessions;
  }
}

/**
 * 默认解析器实例
 */
export const jsonAnesthesiaLogParser = new JSONAnesthesiaLogParser();