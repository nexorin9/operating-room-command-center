/**
 * 手麻日志模拟器
 * 生成随机手术数据用于测试和演示
 */

import { SurgeryStatus } from '../engine/surgery-state';
import {
  PatientInfo,
  SurgeryInfo,
  SurgerySession,
  SurgeryEvent,
  StatusHistoryEntry,
  OperatingRoom,
  OperatingRoomStatus,
} from '../engine/models';
import { ORRepository } from '../engine/or-repository';

/**
 * 生成唯一ID
 */
function generateId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}

/**
 * 随机选择数组元素
 */
function randomPick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

/**
 * 随机生成整数
 */
function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

/**
 * 随机生成布尔值
 */
function randomBool(probability = 0.2): boolean {
  return Math.random() < probability;
}

/**
 * 生成随机患者信息
 */
function generatePatient(): PatientInfo {
  const names = [
    '张三', '李四', '王五', '赵六', '孙七', '周八', '吴九', '郑十',
    '陈一', '林二', '黄三', '杨四', '朱五', '许六', '何七', '吕八',
  ];
  const genders: ('MALE' | 'FEMALE' | 'UNKNOWN')[] = ['MALE', 'FEMALE'];
  const beds = ['A1', 'A2', 'A3', 'A4', 'B1', 'B2', 'B3', 'B4', 'C1', 'C2'];
  const diagnoses = [
    '胆囊结石', '阑尾炎', '结肠癌', '胃癌', '肺癌', '乳腺癌', '甲状腺结节',
    '子宫肌瘤', '卵巢囊肿', '前列腺增生', '肾结石', '膀胱肿瘤', '腰椎间盘突出',
    '膝关节骨关节炎', '股骨头坏死',
  ];

  return {
    id: generateId('PAT'),
    name: randomPick(names),
    gender: randomPick(genders),
    age: randomInt(18, 85),
    bedNumber: randomPick(beds),
    diagnosis: randomPick(diagnoses),
  };
}

/**
 * 生成随机手术信息
 */
function generateSurgery(): SurgeryInfo {
  const surgeries = [
    '腹腔镜胆囊切除术', '阑尾切除术', '结肠癌根治术', '胃癌根治术',
    '肺癌根治术', '乳腺癌改良根治术', '甲状腺全切除术', '子宫切除术',
    '卵巢囊肿剔除术', '前列腺切除术', '肾结石取石术', '经尿道膀胱肿瘤切除术',
    '腰椎间盘突出摘除术', '膝关节置换术', '髋关节置换术',
  ];
  const surgeryTypes = ['腹腔镜', '开放', '微创', '腔镜', '达芬奇机器人'];
  const doctors = [
    '李明', '王芳', '张伟', '刘洋', '陈静', '杨勇', '赵敏', '孙强',
    '周涛', '吴磊', '郑杰', '王丽', '张敏', '李强', '刘伟',
  ];
  const nurses = [
    '护士A', '护士B', '护士C', '护士D', '护士E', '护士F', '护士G', '护士H',
  ];

  return {
    id: generateId('SUR'),
    name: randomPick(surgeries),
    surgeryType: randomPick(surgeryTypes),
    surgeonId: generateId('DOC'),
    surgeonName: randomPick(doctors),
    anesthesiologistId: generateId('DOC'),
    anesthesiologistName: randomPick(doctors),
    circulatingNurseId: generateId('NUR'),
    scrubNurseId: generateId('NUR'),
    surgeryLevel: randomInt(1, 4) as 1 | 2 | 3 | 4,
    estimatedDuration: randomInt(30, 300), // 30分钟到5小时
    incisionGrade: randomPick(['I', 'II', 'III', 'IV']),
  };
}

/**
 * 生成状态历史
 */
function generateStatusHistory(
  startTime: Date,
  endTime?: Date
): StatusHistoryEntry[] {
  const now = endTime || new Date();
  const statuses: SurgeryStatus[] = [
    SurgeryStatus.SCHEDULED,
    SurgeryStatus.PATIENT_IN,
    SurgeryStatus.ANESTHESIA_INDUCING,
    SurgeryStatus.SURGERY_IN_PROGRESS,
    SurgeryStatus.SURGERY_ENDED,
    SurgeryStatus.ANESTHESIA_RECOVERING,
    SurgeryStatus.PATIENT_OUT,
  ];

  const history: StatusHistoryEntry[] = [];
  let currentTime = new Date(startTime);

  for (let i = 0; i < statuses.length; i++) {
    const status = statuses[i];

    // 计算每个状态的持续时间
    let duration = randomInt(5, 30) * 60 * 1000; // 5-30分钟
    if (status === SurgeryStatus.SURGERY_IN_PROGRESS) {
      duration = randomInt(30, 180) * 60 * 1000; // 手术30分钟-3小时
    } else if (status === SurgeryStatus.ANESTHESIA_RECOVERING) {
      duration = randomInt(15, 60) * 60 * 1000; // 复苏15-60分钟
    }

    // 如果累计时间超过当前时间，截断
    if (new Date(currentTime.getTime() + duration) > now) {
      duration = now.getTime() - currentTime.getTime();
      if (duration < 0) break;
    }

    history.push({
      status,
      timestamp: new Date(currentTime),
      duration,
    });

    currentTime = new Date(currentTime.getTime() + duration);

    if (currentTime >= now) break;
  }

  return history;
}

/**
 * 生成手术事件列表
 */
function generateEvents(
  sessionId: string,
  startTime: Date,
  endTime?: Date
): SurgeryEvent[] {
  const events: SurgeryEvent[] = [];
  const now = endTime || new Date();
  let currentTime = new Date(startTime);

  // 患者入室事件
  const patientInTime = new Date(currentTime.getTime() + randomInt(5, 15) * 60 * 1000);
  if (patientInTime <= now) {
    events.push({
      id: generateId('EVT'),
      sessionId,
      type: 'PATIENT_IN',
      timestamp: patientInTime,
      description: '患者进入手术室',
    });
    currentTime = patientInTime;
  }

  // 麻醉开始事件
  const anesthesiaStartTime = new Date(currentTime.getTime() + randomInt(5, 10) * 60 * 1000);
  if (anesthesiaStartTime <= now) {
    events.push({
      id: generateId('EVT'),
      sessionId,
      type: 'ANESTHESIA_START',
      timestamp: anesthesiaStartTime,
      description: '麻醉诱导开始',
    });
    currentTime = anesthesiaStartTime;
  }

  // 麻醉结束事件
  const anesthesiaEndTime = new Date(currentTime.getTime() + randomInt(10, 20) * 60 * 1000);
  if (anesthesiaEndTime <= now) {
    events.push({
      id: generateId('EVT'),
      sessionId,
      type: 'ANESTHESIA_END',
      timestamp: anesthesiaEndTime,
      description: '麻醉完成，手术开始',
    });
    currentTime = anesthesiaEndTime;
  }

  // 手术开始事件
  const surgeryStartTime = new Date(currentTime);
  if (surgeryStartTime <= now) {
    events.push({
      id: generateId('EVT'),
      sessionId,
      type: 'SURGERY_START',
      timestamp: surgeryStartTime,
      description: '手术刀切开',
    });
    currentTime = surgeryStartTime;
  }

  // 如果手术结束
  const surgeryEndTime = new Date(currentTime.getTime() + randomInt(30, 180) * 60 * 1000);
  if (surgeryEndTime <= now) {
    events.push({
      id: generateId('EVT'),
      sessionId,
      type: 'SURGERY_END',
      timestamp: surgeryEndTime,
      description: '手术缝合完成',
    });
    currentTime = surgeryEndTime;
  }

  // 患者离室事件
  const patientOutTime = new Date(currentTime.getTime() + randomInt(10, 30) * 60 * 1000);
  if (patientOutTime <= now) {
    events.push({
      id: generateId('EVT'),
      sessionId,
      type: 'PATIENT_OUT',
      timestamp: patientOutTime,
      description: '患者离开手术室',
    });
  }

  return events;
}

/**
 * LogSimulator 类
 * 手麻日志模拟器
 */
export class LogSimulator {
  private repository: ORRepository;

  constructor(repository?: ORRepository) {
    this.repository = repository || new ORRepository();
  }

  /**
   * 生成单个手术室
   */
  generateRoom(roomId: string, roomNumber: string): OperatingRoom {
    const room = new OperatingRoom({
      id: roomId,
      name: `${roomNumber}号手术室`,
      roomNumber,
      location: randomPick(['3楼A区', '3楼B区', '4楼A区', '4楼B区', '5楼']),
      roomType: randomPick(['综合', '专科', '数字化', '腔镜']),
      status: OperatingRoomStatus.IDLE,
      capacity: 1,
    });

    if (!this.repository.getRoom(roomId)) {
      this.repository.addRoom(room);
    }

    return room;
  }

  /**
   * 生成多个手术室
   */
  generateRooms(count: number): OperatingRoom[] {
    const rooms: OperatingRoom[] = [];
    for (let i = 0; i < count; i++) {
      const roomId = `OR-${String(i + 1).padStart(3, '0')}`;
      const room = this.generateRoom(roomId, String(i + 1));
      rooms.push(room);
    }
    return rooms;
  }

  /**
   * 生成符合状态机约束的手术会话
   */
  generateSession(
    roomId: string,
    startTime?: Date,
    forceStatus?: SurgeryStatus
  ): SurgerySession {
    const sessionId = generateId('SES');
    const start = startTime || new Date();
    const isEmergency = randomBool(0.15); // 15%概率急诊

    // 确定结束状态
    let targetStatus: SurgeryStatus;
    if (forceStatus) {
      targetStatus = forceStatus;
    } else {
      // 随机选择一个状态（偏向于进行中的状态）
      const weights = [0.05, 0.1, 0.15, 0.35, 0.15, 0.1, 0.1]; // 权重分布
      const rand = Math.random();
      let cumulative = 0;
      targetStatus = SurgeryStatus.SCHEDULED;

      const statuses = [
        SurgeryStatus.SCHEDULED,
        SurgeryStatus.PATIENT_IN,
        SurgeryStatus.ANESTHESIA_INDUCING,
        SurgeryStatus.SURGERY_IN_PROGRESS,
        SurgeryStatus.SURGERY_ENDED,
        SurgeryStatus.ANESTHESIA_RECOVERING,
        SurgeryStatus.PATIENT_OUT,
      ];

      for (let i = 0; i < weights.length; i++) {
        cumulative += weights[i];
        if (rand < cumulative) {
          targetStatus = statuses[i];
          break;
        }
      }
    }

    // 计算结束时间
    const now = new Date();
    let endTime: Date | undefined;

    // 根据目标状态计算手术时长
    let surgeryDuration = 0;
    const statusIndexMap: Record<SurgeryStatus, number> = {
      [SurgeryStatus.SCHEDULED]: 0,
      [SurgeryStatus.PATIENT_IN]: 1,
      [SurgeryStatus.ANESTHESIA_INDUCING]: 2,
      [SurgeryStatus.SURGERY_IN_PROGRESS]: 3,
      [SurgeryStatus.SURGERY_ENDED]: 4,
      [SurgeryStatus.ANESTHESIA_RECOVERING]: 5,
      [SurgeryStatus.PATIENT_OUT]: 6,
    };

    const targetIndex = statusIndexMap[targetStatus];
    // 每个状态平均5-30分钟，手术状态30-180分钟
    for (let i = 0; i <= targetIndex; i++) {
      if (i === 3) {
        surgeryDuration += randomInt(30, 180) * 60 * 1000;
      } else if (i === 5) {
        surgeryDuration += randomInt(15, 60) * 60 * 1000;
      } else {
        surgeryDuration += randomInt(5, 30) * 60 * 1000;
      }
    }

    if (targetIndex >= 4) {
      endTime = new Date(start.getTime() + surgeryDuration);
      if (endTime > now) {
        endTime = now;
      }
    }

    // 生成状态历史
    const statusHistory = generateStatusHistory(start, endTime);

    // 生成事件列表
    const events = generateEvents(sessionId, start, endTime);

    // 创建会话
    const session: SurgerySession = {
      id: sessionId,
      roomId,
      patient: generatePatient(),
      surgery: generateSurgery(),
      status: targetStatus,
      scheduledStartTime: start,
      actualStartTime: targetIndex >= 1 ? new Date(start.getTime() + randomInt(5, 15) * 60 * 1000) : undefined,
      endTime,
      statusHistory,
      events,
      createdAt: start,
      updatedAt: endTime || now,
      isEmergency,
    };

    return session;
  }

  /**
   * 在指定手术室生成手术（添加到仓库）
   */
  generateSessionInRoom(roomId: string, startTime?: Date): SurgerySession {
    const session = this.generateSession(roomId, startTime);
    this.repository.addSession(session);
    return session;
  }

  /**
   * 批量生成手术
   */
  generateBatch(count: number, options?: {
    roomCount?: number;
    startDate?: Date;
    endDate?: Date;
    statusDistribution?: Partial<Record<SurgeryStatus, number>>;
  }): SurgerySession[] {
    const {
      roomCount = 5,
      startDate = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000), // 默认最近7天
      endDate = new Date(),
    } = options || {};

    // 确保有足够的手术室
    const rooms = this.generateRooms(roomCount);
    const sessions: SurgerySession[] = [];

    for (let i = 0; i < count; i++) {
      // 随机选择手术室
      const room = randomPick(rooms);

      // 随机生成开始时间（在一段时间范围内）
      const timeRange = endDate.getTime() - startDate.getTime();
      const randomStartTime = new Date(startDate.getTime() + Math.random() * timeRange);

      // 生成手术
      const session = this.generateSession(room.id, randomStartTime);
      sessions.push(session);
      this.repository.addSession(session);
    }

    return sessions;
  }

  /**
   * 获取仓库实例
   */
  getRepository(): ORRepository {
    return this.repository;
  }

  /**
   * 清空所有数据
   */
  clear(): void {
    this.repository.clear();
  }
}

/**
 * 创建默认模拟器
 */
export function createSimulator(): LogSimulator {
  return new LogSimulator();
}

// HTTP 推送模式相关
interface PushServer {
  server: any;
  port: number;
  interval: NodeJS.Timeout | null;
}

/**
 * 生成符合手麻系统日志格式的数据
 */
export function generateLogEntry(session: SurgerySession): object {
  return {
    // 日志头
    log_id: generateId('LOG'),
    timestamp: new Date().toISOString(),
    source: 'ANESTHESIA_MONITOR',
    version: '1.0',

    // 会话信息
    session_id: session.id,
    room_id: session.roomId,
    patient_id: session.patient.id,
    patient_name: session.patient.name,
    patient_gender: session.patient.gender,
    patient_age: session.patient.age,
    bed_number: session.patient.bedNumber,

    // 手术信息
    surgery_id: session.surgery.id,
    surgery_name: session.surgery.name,
    surgery_type: session.surgery.surgeryType,
    surgeon_id: session.surgery.surgeonId,
    surgeon_name: session.surgery.surgeonName,
    anesthesiologist_id: session.surgery.anesthesiologistId,
    anesthesiologist_name: session.surgery.anesthesiologistName,
    estimated_duration: session.surgery.estimatedDuration,
    surgery_level: session.surgery.surgeryLevel,

    // 状态信息
    status: session.status,
    is_emergency: session.isEmergency,
    scheduled_start_time: session.scheduledStartTime.toISOString(),
    actual_start_time: session.actualStartTime?.toISOString(),
    end_time: session.endTime?.toISOString(),

    // 事件
    latest_event: session.events.length > 0
      ? {
          type: session.events[session.events.length - 1].type,
          timestamp: session.events[session.events.length - 1].timestamp.toISOString(),
          description: session.events[session.events.length - 1].description,
        }
      : null,
  };
}

/**
 * 生成CSV格式的日志行
 */
export function generateCSVLine(session: SurgerySession): string {
  const fields = [
    session.id,
    session.roomId,
    session.patient.id,
    session.patient.name,
    session.patient.gender,
    session.patient.age,
    session.surgery.name,
    session.surgery.surgeonName,
    session.surgery.anesthesiologistName,
    session.status,
    session.isEmergency ? '1' : '0',
    session.scheduledStartTime.toISOString(),
    session.actualStartTime?.toISOString() || '',
    session.endTime?.toISOString() || '',
    session.surgery.estimatedDuration.toString(),
  ];

  return fields.map(f => `"${String(f).replace(/"/g, '""')}"`).join(',');
}

/**
 * CSV表头
 */
export const CSV_HEADER = [
  'session_id',
  'room_id',
  'patient_id',
  'patient_name',
  'patient_gender',
  'patient_age',
  'surgery_name',
  'surgeon_name',
  'anesthesiologist_name',
  'status',
  'is_emergency',
  'scheduled_start_time',
  'actual_start_time',
  'end_time',
  'estimated_duration',
].join(',');