/**
 * CSV 格式手麻日志解析器
 * 解析手麻系统导出的 CSV 格式日志，转换为内部数据结构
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
 * CSV 日志解析器
 * 支持两种 CSV 格式：
 * 1. 会话级 CSV：每行一个手术会话，所有事件信息在同一行
 * 2. 事件级 CSV：每行一个事件，多行组成一个完整的手术会话
 *
 * CSV 头字段映射（会话级）：
 * - session_id, room_id, patient_id, patient_name, patient_gender, patient_age,
 *   patient_bed, diagnosis, surgery_id, surgery_name, surgery_type,
 *   surgeon_id, surgeon_name, anesthesiologist_id, anesthesiologist_name,
 *   circulating_nurse, scrub_nurse, surgery_level, estimated_duration,
 *   status, scheduled_start, actual_start, end_time, is_emergency, notes
 *
 * CSV 头字段映射（事件级）：
 * - session_id, room_id, event_type, timestamp, description, operator_id
 *   patient_id, patient_name, patient_gender, patient_age, surgery_id, surgery_name
 */

/**
 * CSV 行数据接口
 */
interface CSVRow {
  [key: string]: string;
}

/**
 * CSV 会话数据接口
 */
interface CSVSessionData {
  sessionId: string;
  roomId: string;
  patient: PatientInfo;
  surgery: SurgeryInfo;
  status: SurgeryStatus;
  scheduledStartTime: Date;
  actualStartTime?: Date;
  endTime?: Date;
  isEmergency: boolean;
  notes?: string;
  events: SurgeryEvent[];
  statusHistory: StatusHistoryEntry[];
}

/**
 * CSV 手麻日志解析器
 */
export class CSVAnesthesiaLogParser {
  /**
   * 解析 CSV 格式原始日志字符串
   * @param csvString CSV 格式的原始日志字符串
   * @returns 手术事件列表
   */
  parse(csvString: string): SurgeryEvent[] {
    const rows = this.parseCSV(csvString);

    if (rows.length === 0) {
      return [];
    }

    // 检测 CSV 格式（会话级或事件级）
    const isSessionLevel = this.isSessionLevelCSV(rows);
    const events: SurgeryEvent[] = [];

    if (isSessionLevel) {
      // 会话级 CSV：每行是一个完整的会话
      // 提取所有事件（如果存在）
      for (const row of rows) {
        const sessionEvents = this.extractEventsFromSessionRow(row);
        events.push(...sessionEvents);
      }
    } else {
      // 事件级 CSV：每行是一个事件
      for (const row of rows) {
        const event = this.parseEventRow(row);
        if (event) {
          events.push(event);
        }
      }
    }

    return events;
  }

  /**
   * 将 CSV 行数据转换为手术会话
   * @param row CSV 行数据（对象形式）
   * @returns 手术会话
   */
  toSession(row: CSVRow): SurgerySession {
    const isSessionLevel = this.isSessionLevelRow(row);

    if (isSessionLevel) {
      return this.sessionRowToSession(row);
    } else {
      // 事件级 CSV 需要聚合多行才能构成完整会话
      // 这里只返回基于单行创建的最小会话对象
      return this.eventRowToSession(row);
    }
  }

  /**
   * 解析批量 CSV 日志
   * @param csvString CSV 格式字符串
   * @returns 手术会话列表
   */
  parseBatch(csvString: string): SurgerySession[] {
    const rows = this.parseCSV(csvString);

    if (rows.length === 0) {
      return [];
    }

    const isSessionLevel = this.isSessionLevelCSV(rows);
    const sessionMap = new Map<string, CSVSessionData>();

    for (const row of rows) {
      const sessionId = this.getFieldValue(row, 'session_id') || this.getFieldValue(row, 'sessionId') || '';

      if (isSessionLevel) {
        // 会话级 CSV：每行是一个完整的会话
        const session = this.sessionRowToSessionData(row);
        sessionMap.set(sessionId, session);
      } else {
        // 事件级 CSV：聚合同一 session_id 的所有行
        if (!sessionMap.has(sessionId)) {
          // 创建新的会话数据
          sessionMap.set(sessionId, this.createEmptySessionData(row, sessionId));
        }
        const sessionData = sessionMap.get(sessionId)!;

        // 解析事件并添加
        const event = this.parseEventRow(row);
        if (event) {
          sessionData.events.push(event);
        }

        // 更新状态历史
        if (event && event.type === 'STATUS_CHANGE') {
          sessionData.statusHistory.push({
            status: sessionData.status,
            timestamp: event.timestamp,
            operator: event.operatorId,
            reason: event.description,
          });
        }
      }
    }

    // 转换为 SurgerySession 对象
    const sessions: SurgerySession[] = [];
    for (const sessionData of sessionMap.values()) {
      sessions.push(this.createSessionFromData(sessionData));
    }

    return sessions;
  }

  /**
   * 解析 CSV 字符串为行数组
   */
  private parseCSV(csvString: string): CSVRow[] {
    const lines = csvString.trim().split('\n');

    if (lines.length < 2) {
      // 需要至少一行表头和一行数据
      return [];
    }

    // 解析表头
    const headers = this.parseCSVLine(lines[0]).map(h => h.toLowerCase().trim());

    // 解析数据行
    const rows: CSVRow[] = [];
    for (let i = 1; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;

      const values = this.parseCSVLine(line);
      const row: CSVRow = {};

      for (let j = 0; j < headers.length && j < values.length; j++) {
        row[headers[j]] = values[j];
      }

      rows.push(row);
    }

    return rows;
  }

  /**
   * 解析单行 CSV（处理引号包裹的字段）
   */
  private parseCSVLine(line: string): string[] {
    const values: string[] = [];
    let current = '';
    let inQuotes = false;

    for (let i = 0; i < line.length; i++) {
      const char = line[i];

      if (char === '"') {
        if (inQuotes && line[i + 1] === '"') {
          // 转义的引号
          current += '"';
          i++;
        } else {
          // 开始或结束引号区域
          inQuotes = !inQuotes;
        }
      } else if (char === ',' && !inQuotes) {
        values.push(current.trim());
        current = '';
      } else {
        current += char;
      }
    }

    values.push(current.trim());
    return values;
  }

  /**
   * 检测是否为会话级 CSV
   */
  private isSessionLevelCSV(rows: CSVRow[]): boolean {
    if (rows.length === 0) return true;
    return this.isSessionLevelRow(rows[0]);
  }

  /**
   * 检测单行是否为会话级格式
   */
  private isSessionLevelRow(row: CSVRow): boolean {
    // 会话级 CSV 包含 session_id 和 surgery_name 等会话级字段
    const hasSessionId = this.hasField(row, 'session_id') || this.hasField(row, 'sessionId');
    const hasSurgeryName = this.hasField(row, 'surgery_name') || this.hasField(row, 'surgeryName');
    const hasEventType = this.hasField(row, 'event_type') || this.hasField(row, 'eventType');

    // 如果同时有会话级字段且没有事件类型字段，则为会话级
    return hasSessionId && hasSurgeryName && !hasEventType;
  }

  /**
   * 检测是否包含某个字段
   */
  private hasField(row: CSVRow, fieldName: string): boolean {
    const lowerFieldName = fieldName.toLowerCase();
    return Object.keys(row).some(key => key.toLowerCase() === lowerFieldName);
  }

  /**
   * 获取字段值（支持多种命名方式）
   */
  private getFieldValue(row: CSVRow, fieldName: string): string | undefined {
    const lowerFieldName = fieldName.toLowerCase();
    const key = Object.keys(row).find(k => k.toLowerCase() === lowerFieldName);
    return key ? row[key] : undefined;
  }

  /**
   * 从会话行提取事件列表
   */
  private extractEventsFromSessionRow(row: CSVRow): SurgeryEvent[] {
    const events: SurgeryEvent[] = [];
    const sessionId = this.getFieldValue(row, 'session_id') || this.getFieldValue(row, 'sessionId') || '';

    // 如果有事件序列字段（用分号分隔的多个事件）
    const eventSequence = this.getFieldValue(row, 'event_sequence') ||
                          this.getFieldValue(row, 'eventSequence');
    if (eventSequence) {
      const eventEntries = eventSequence.split(';');
      for (let i = 0; i < eventEntries.length; i++) {
        const entry = eventEntries[i].trim();
        if (!entry) continue;

        const parts = entry.split(':');
        if (parts.length >= 2) {
          events.push({
            id: `evt_${Date.now()}_${i}_${Math.random().toString(36).substr(2, 5)}`,
            sessionId,
            type: this.normalizeEventType(parts[0]) || 'STATUS_CHANGE',
            timestamp: new Date(parts[1]),
            description: parts.length > 2 ? parts[2] : undefined,
            operatorId: parts.length > 3 ? parts[3] : undefined,
          });
        }
      }
    }

    // 如果有事件 JSON 字符串（序列化为 JSON 的事件数组）
    const eventJson = this.getFieldValue(row, 'events_json') ||
                      this.getFieldValue(row, 'eventsJson');
    if (eventJson) {
      try {
        const parsedEvents = JSON.parse(eventJson);
        if (Array.isArray(parsedEvents)) {
          for (const evt of parsedEvents) {
            const event = this.parseEventObject(evt, sessionId);
            if (event) {
              events.push(event);
            }
          }
        }
      } catch {
        // 忽略 JSON 解析错误
      }
    }

    return events;
  }

  /**
   * 解析事件对象
   */
  private parseEventObject(obj: any, sessionId: string): SurgeryEvent | null {
    if (!obj || typeof obj !== 'object') return null;

    const eventType = this.normalizeEventType(obj.type || obj.eventType);
    if (!eventType) return null;

    return {
      id: obj.id || `evt_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      sessionId,
      type: eventType,
      timestamp: new Date(obj.timestamp || obj.time),
      description: obj.description || obj.desc,
      operatorId: obj.operatorId || obj.operator_id || obj.operator,
      metadata: obj.metadata,
    };
  }

  /**
   * 解析事件行
   */
  private parseEventRow(row: CSVRow): SurgeryEvent | null {
    const sessionId = this.getFieldValue(row, 'session_id') || this.getFieldValue(row, 'sessionId');
    if (!sessionId) return null;

    const eventType = this.normalizeEventType(
      this.getFieldValue(row, 'event_type') ||
      this.getFieldValue(row, 'eventType') ||
      this.getFieldValue(row, 'type')
    );

    const timestampStr = this.getFieldValue(row, 'timestamp') ||
                         this.getFieldValue(row, 'time') ||
                         this.getFieldValue(row, 'event_time');
    if (!timestampStr) return null;

    return {
      id: this.getFieldValue(row, 'event_id') ||
          this.getFieldValue(row, 'eventId') ||
          `evt_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      sessionId,
      type: eventType || 'STATUS_CHANGE',
      timestamp: new Date(timestampStr),
      description: this.getFieldValue(row, 'description') || this.getFieldValue(row, 'desc'),
      operatorId: this.getFieldValue(row, 'operator_id') ||
                   this.getFieldValue(row, 'operatorId') ||
                   this.getFieldValue(row, 'operator'),
      metadata: undefined,
    };
  }

  /**
   * 标准化事件类型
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
      // 中文状态
      '状态变更': 'STATUS_CHANGE',
      '麻醉开始': 'ANESTHESIA_START',
      '麻醉结束': 'ANESTHESIA_END',
      '手术开始': 'SURGERY_START',
      '手术结束': 'SURGERY_END',
      '患者入室': 'PATIENT_IN',
      '患者离室': 'PATIENT_OUT',
      '紧急': 'EMERGENCY',
      '备注': 'COMMENT',
    };

    return typeMap[type] || 'STATUS_CHANGE';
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
      '0': 'MALE',
      '1': 'FEMALE',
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
      // 数字状态
      '0': SurgeryStatus.SCHEDULED,
      '1': SurgeryStatus.PATIENT_IN,
      '2': SurgeryStatus.ANESTHESIA_INDUCING,
      '3': SurgeryStatus.SURGERY_IN_PROGRESS,
      '4': SurgeryStatus.SURGERY_ENDED,
      '5': SurgeryStatus.ANESTHESIA_RECOVERING,
      '6': SurgeryStatus.PATIENT_OUT,
    };

    return statusMap[status] || SurgeryStatus.SCHEDULED;
  }

  /**
   * 创建空的会话数据对象
   */
  private createEmptySessionData(row: CSVRow, sessionId: string): CSVSessionData {
    return {
      sessionId,
      roomId: this.getFieldValue(row, 'room_id') || this.getFieldValue(row, 'roomId') || '',
      patient: {
        id: this.getFieldValue(row, 'patient_id') || this.getFieldValue(row, 'patientId') || '',
        name: this.getFieldValue(row, 'patient_name') || this.getFieldValue(row, 'patientName') || '未知',
        gender: this.normalizeGender(this.getFieldValue(row, 'patient_gender') || this.getFieldValue(row, 'patientGender')),
        age: parseInt(this.getFieldValue(row, 'patient_age') || this.getFieldValue(row, 'patientAge') || '0', 10) || 0,
        bedNumber: this.getFieldValue(row, 'patient_bed') || this.getFieldValue(row, 'patientBed'),
        admissionDate: undefined,
        diagnosis: this.getFieldValue(row, 'diagnosis'),
      },
      surgery: {
        id: this.getFieldValue(row, 'surgery_id') || this.getFieldValue(row, 'surgeryId') || '',
        name: this.getFieldValue(row, 'surgery_name') || this.getFieldValue(row, 'surgeryName') || '未知手术',
        surgeryType: this.getFieldValue(row, 'surgery_type') || this.getFieldValue(row, 'surgeryType') || '未知类型',
        surgeonId: this.getFieldValue(row, 'surgeon_id') || this.getFieldValue(row, 'surgeonId') || '',
        surgeonName: this.getFieldValue(row, 'surgeon_name') || this.getFieldValue(row, 'surgeonName') || '未知医生',
        anesthesiologistId: this.getFieldValue(row, 'anesthesiologist_id') || this.getFieldValue(row, 'anesthesiologistId') || '',
        anesthesiologistName: this.getFieldValue(row, 'anesthesiologist_name') || this.getFieldValue(row, 'anesthesiologistName') || '未知麻醉医生',
        circulatingNurseId: this.getFieldValue(row, 'circulating_nurse') || this.getFieldValue(row, 'circulatingNurse'),
        scrubNurseId: this.getFieldValue(row, 'scrub_nurse') || this.getFieldValue(row, 'scrubNurse'),
        surgeryLevel: this.parseSurgeryLevel(this.getFieldValue(row, 'surgery_level') || this.getFieldValue(row, 'surgeryLevel')),
        estimatedDuration: parseInt(this.getFieldValue(row, 'estimated_duration') || this.getFieldValue(row, 'estimatedDuration') || '60', 10) || 60,
        incisionGrade: this.getFieldValue(row, 'incision_grade') as any || this.getFieldValue(row, 'incisionGrade') as any,
      },
      status: this.normalizeSurgeryStatus(this.getFieldValue(row, 'status')),
      scheduledStartTime: new Date(this.getFieldValue(row, 'scheduled_start') || this.getFieldValue(row, 'scheduledStart') || Date.now()),
      actualStartTime: this.getFieldValue(row, 'actual_start') || this.getFieldValue(row, 'actualStart')
        ? new Date(this.getFieldValue(row, 'actual_start') || this.getFieldValue(row, 'actualStart')!)
        : undefined,
      endTime: this.getFieldValue(row, 'end_time') || this.getFieldValue(row, 'endTime')
        ? new Date(this.getFieldValue(row, 'end_time') || this.getFieldValue(row, 'endTime')!)
        : undefined,
      isEmergency: this.getFieldValue(row, 'is_emergency') === 'true' ||
                   this.getFieldValue(row, 'isEmergency') === 'true' ||
                   this.getFieldValue(row, 'is_emergency') === '1',
      notes: this.getFieldValue(row, 'notes'),
      events: [],
      statusHistory: [],
    };
  }

  /**
   * 解析手术等级
   */
  private parseSurgeryLevel(level: string | undefined): 1 | 2 | 3 | 4 | undefined {
    if (!level) return undefined;
    const parsed = parseInt(level, 10);
    if ([1, 2, 3, 4].includes(parsed)) {
      return parsed as 1 | 2 | 3 | 4;
    }
    return undefined;
  }

  /**
   * 将会话行数据转换为会话数据对象
   */
  private sessionRowToSessionData(row: CSVRow): CSVSessionData {
    return {
      sessionId: this.getFieldValue(row, 'session_id') || this.getFieldValue(row, 'sessionId') || '',
      roomId: this.getFieldValue(row, 'room_id') || this.getFieldValue(row, 'roomId') || '',
      patient: {
        id: this.getFieldValue(row, 'patient_id') || this.getFieldValue(row, 'patientId') || '',
        name: this.getFieldValue(row, 'patient_name') || this.getFieldValue(row, 'patientName') || '未知',
        gender: this.normalizeGender(this.getFieldValue(row, 'patient_gender') || this.getFieldValue(row, 'patientGender')),
        age: parseInt(this.getFieldValue(row, 'patient_age') || this.getFieldValue(row, 'patientAge') || '0', 10) || 0,
        bedNumber: this.getFieldValue(row, 'patient_bed') || this.getFieldValue(row, 'patientBed'),
        admissionDate: this.getFieldValue(row, 'admission_date') || this.getFieldValue(row, 'admissionDate')
          ? new Date(this.getFieldValue(row, 'admission_date') || this.getFieldValue(row, 'admissionDate')!)
          : undefined,
        diagnosis: this.getFieldValue(row, 'diagnosis'),
      },
      surgery: {
        id: this.getFieldValue(row, 'surgery_id') || this.getFieldValue(row, 'surgeryId') || '',
        name: this.getFieldValue(row, 'surgery_name') || this.getFieldValue(row, 'surgeryName') || '未知手术',
        surgeryType: this.getFieldValue(row, 'surgery_type') || this.getFieldValue(row, 'surgeryType') || '未知类型',
        surgeonId: this.getFieldValue(row, 'surgeon_id') || this.getFieldValue(row, 'surgeonId') || '',
        surgeonName: this.getFieldValue(row, 'surgeon_name') || this.getFieldValue(row, 'surgeonName') || '未知医生',
        anesthesiologistId: this.getFieldValue(row, 'anesthesiologist_id') || this.getFieldValue(row, 'anesthesiologistId') || '',
        anesthesiologistName: this.getFieldValue(row, 'anesthesiologist_name') || this.getFieldValue(row, 'anesthesiologistName') || '未知麻醉医生',
        circulatingNurseId: this.getFieldValue(row, 'circulating_nurse') || this.getFieldValue(row, 'circulatingNurse'),
        scrubNurseId: this.getFieldValue(row, 'scrub_nurse') || this.getFieldValue(row, 'scrubNurse'),
        surgeryLevel: this.parseSurgeryLevel(this.getFieldValue(row, 'surgery_level') || this.getFieldValue(row, 'surgeryLevel')),
        estimatedDuration: parseInt(this.getFieldValue(row, 'estimated_duration') || this.getFieldValue(row, 'estimatedDuration') || '60', 10) || 60,
        incisionGrade: this.getFieldValue(row, 'incision_grade') as any || this.getFieldValue(row, 'incisionGrade') as any,
      },
      status: this.normalizeSurgeryStatus(this.getFieldValue(row, 'status')),
      scheduledStartTime: new Date(this.getFieldValue(row, 'scheduled_start') || this.getFieldValue(row, 'scheduledStart') || Date.now()),
      actualStartTime: this.getFieldValue(row, 'actual_start') || this.getFieldValue(row, 'actualStart')
        ? new Date(this.getFieldValue(row, 'actual_start') || this.getFieldValue(row, 'actualStart')!)
        : undefined,
      endTime: this.getFieldValue(row, 'end_time') || this.getFieldValue(row, 'endTime')
        ? new Date(this.getFieldValue(row, 'end_time') || this.getFieldValue(row, 'endTime')!)
        : undefined,
      isEmergency: this.getFieldValue(row, 'is_emergency') === 'true' ||
                   this.getFieldValue(row, 'isEmergency') === 'true' ||
                   this.getFieldValue(row, 'is_emergency') === '1',
      notes: this.getFieldValue(row, 'notes'),
      events: this.extractEventsFromSessionRow(row),
      statusHistory: this.buildStatusHistoryFromRow(row),
    };
  }

  /**
   * 从行数据构建状态历史
   */
  private buildStatusHistoryFromRow(row: CSVRow): StatusHistoryEntry[] {
    const history: StatusHistoryEntry[] = [];
    const status = this.normalizeSurgeryStatus(this.getFieldValue(row, 'status'));

    // 如果有状态历史序列（用分号分隔的 status:timestamp:operator 格式）
    const historySequence = this.getFieldValue(row, 'status_history') ||
                            this.getFieldValue(row, 'statusHistory');
    if (historySequence) {
      const entries = historySequence.split(';');
      for (const entry of entries) {
        const parts = entry.split(':');
        if (parts.length >= 1) {
          history.push({
            status: this.normalizeSurgeryStatus(parts[0]),
            timestamp: parts.length >= 2 ? new Date(parts[1]) : new Date(),
            operator: parts.length >= 3 ? parts[2] : undefined,
          });
        }
      }
    } else if (this.getFieldValue(row, 'scheduled_start') || this.getFieldValue(row, 'scheduledStart')) {
      // 至少记录初始状态
      history.push({
        status,
        timestamp: new Date(this.getFieldValue(row, 'scheduled_start') || this.getFieldValue(row, 'scheduledStart')!),
        operator: 'system',
      });
    }

    return history;
  }

  /**
   * 将会话行转换为手术会话对象
   */
  private sessionRowToSession(row: CSVRow): SurgerySession {
    const sessionData = this.sessionRowToSessionData(row);
    return this.createSessionFromData(sessionData);
  }

  /**
   * 将事件行转换为手术会话对象（事件级 CSV 专用）
   */
  private eventRowToSession(row: CSVRow): SurgerySession {
    const sessionData = this.createEmptySessionData(
      row,
      this.getFieldValue(row, 'session_id') || this.getFieldValue(row, 'sessionId') || ''
    );

    const event = this.parseEventRow(row);
    if (event) {
      sessionData.events.push(event);
    }

    return this.createSessionFromData(sessionData);
  }

  /**
   * 从会话数据对象创建 SurgerySession
   */
  private createSessionFromData(data: CSVSessionData): SurgerySession {
    const sessionData: SurgerySession = {
      id: data.sessionId,
      roomId: data.roomId,
      patient: data.patient,
      surgery: data.surgery,
      status: data.status,
      scheduledStartTime: data.scheduledStartTime,
      actualStartTime: data.actualStartTime,
      endTime: data.endTime,
      statusHistory: data.statusHistory.length > 0 ? data.statusHistory : [{
        status: data.status,
        timestamp: data.scheduledStartTime,
        operator: 'system',
      }],
      events: data.events,
      createdAt: new Date(),
      updatedAt: new Date(),
      notes: data.notes,
      isEmergency: data.isEmergency,
      metadata: undefined,
    };

    return new SurgerySessionImpl(sessionData);
  }
}

/**
 * 默认解析器实例
 */
export const csvAnesthesiaLogParser = new CSVAnesthesiaLogParser();