/**
 * Status 命令
 * 显示所有手术室当前状态
 */

import { ORRepository } from '../../engine';
import { ParsedArgs } from '../index';
import { SurgeryStatus, SurgeryStatusText } from '../../engine/surgery-state';
import { OperatingRoomStatus, OperatingRoomStatusText } from '../../engine/models';

// ANSI color codes for terminal output
const colors = {
  reset: '\x1b[0m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  magenta: '\x1b[35m',
  cyan: '\x1b[36m',
  white: '\x1b[37m',
  gray: '\x1b[90m',
  bold: '\x1b[1m',
};

/**
 * 判断是否为进行中的状态（需要绿色）
 */
function isInProgressStatus(sessionStatus: SurgeryStatus): boolean {
  return sessionStatus === SurgeryStatus.SURGERY_IN_PROGRESS ||
         sessionStatus === SurgeryStatus.ANESTHESIA_INDUCING;
}

/**
 * 判断是否为等待状态（需要黄色）
 */
function isWaitingStatus(sessionStatus: SurgeryStatus): boolean {
  return sessionStatus === SurgeryStatus.SCHEDULED ||
         sessionStatus === SurgeryStatus.PATIENT_IN ||
         sessionStatus === SurgeryStatus.ANESTHESIA_RECOVERING;
}

/**
 * 判断是否为结束状态（灰色）
 */
function isFinishedStatus(sessionStatus: SurgeryStatus): boolean {
  return sessionStatus === SurgeryStatus.SURGERY_ENDED ||
         sessionStatus === SurgeryStatus.PATIENT_OUT;
}

/**
 * 格式化时长为可读字符串
 */
function formatDuration(ms: number): string {
  if (ms <= 0) return '0m';

  const seconds = Math.floor(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);

  if (hours > 0) {
    const remainingMinutes = minutes % 60;
    return `${hours}h ${remainingMinutes}m`;
  }
  return `${minutes}m`;
}

/**
 * 带颜色的状态文本
 */
function colorizeStatus(status: SurgeryStatus | OperatingRoomStatus, text: string): string {
  // 手术室状态
  if (status in OperatingRoomStatus) {
    switch (status) {
      case OperatingRoomStatus.IN_USE:
        return `${colors.green}${text}${colors.reset}`;
      case OperatingRoomStatus.IDLE:
        return `${colors.gray}${text}${colors.reset}`;
      case OperatingRoomStatus.CLEANING:
        return `${colors.yellow}${text}${colors.reset}`;
      case OperatingRoomStatus.MAINTENANCE:
        return `${colors.gray}${text}${colors.reset}`;
      case OperatingRoomStatus.UNAVAILABLE:
        return `${colors.red}${text}${colors.reset}`;
    }
  }

  // 手术会话状态
  if (isInProgressStatus(status as SurgeryStatus)) {
    return `${colors.green}${text}${colors.reset}`;
  }
  if (isWaitingStatus(status as SurgeryStatus)) {
    return `${colors.yellow}${text}${colors.reset}`;
  }
  if (isFinishedStatus(status as SurgeryStatus)) {
    return `${colors.gray}${text}${colors.reset}`;
  }

  return text;
}

export interface StatusRow {
  roomId: string;
  roomName: string;
  patientName: string;
  patientId: string;
  surgeryName: string;
  surgeryStatus: SurgeryStatus;
  surgeryStatusText: string;
  roomStatus: OperatingRoomStatus;
  roomStatusText: string;
  elapsedTime: number;
  elapsedTimeText: string;
  estimatedDuration: number;
  isEmergency: boolean;
}

export class StatusCommand {
  async execute(args: ParsedArgs, repository: ORRepository): Promise<void> {
    const rooms = repository.getAllRooms();
    const isJson = args.options.json === true;

    if (rooms.length === 0) {
      if (isJson) {
        console.log(JSON.stringify({ rooms: [], message: '暂无手术室数据' }, null, 2));
      } else {
        console.log('暂无手术室数据');
      }
      return;
    }

    const rows: StatusRow[] = [];

    for (const room of rooms) {
      let patientName = '-';
      let patientId = '';
      let surgeryName = '-';
      let surgeryStatus: SurgeryStatus = SurgeryStatus.SCHEDULED;
      let surgeryStatusText = '-';
      let elapsedTime = 0;
      let estimatedDuration = 0;
      let isEmergency = false;

      if (room.currentSessionId) {
        const session = repository.getSession(room.currentSessionId);
        if (session) {
          patientName = session.patient?.name || '-';
          patientId = session.patient?.id || '';
          surgeryName = session.surgery?.name || '-';
          surgeryStatus = session.status;
          surgeryStatusText = SurgeryStatusText[session.status] || session.status;
          // getElapsedTime is on SurgerySessionImpl, calculate manually if needed
          const start = session.actualStartTime || session.scheduledStartTime;
          const end = session.endTime || new Date();
          elapsedTime = end.getTime() - start.getTime();
          estimatedDuration = session.surgery.estimatedDuration * 60 * 1000;
          isEmergency = session.isEmergency;
        }
      }

      rows.push({
        roomId: room.id,
        roomName: room.name,
        patientName,
        patientId,
        surgeryName,
        surgeryStatus,
        surgeryStatusText,
        roomStatus: room.status,
        roomStatusText: OperatingRoomStatusText[room.status] || room.status,
        elapsedTime,
        elapsedTimeText: formatDuration(elapsedTime),
        estimatedDuration,
        isEmergency,
      });
    }

    if (isJson) {
      const jsonOutput = {
        timestamp: new Date().toISOString(),
        roomCount: rows.length,
        rooms: rows.map(row => ({
          roomId: row.roomId,
          roomName: row.roomName,
          roomStatus: row.roomStatus,
          roomStatusText: row.roomStatusText,
          patientName: row.patientName,
          patientId: row.patientId,
          surgeryName: row.surgeryName,
          surgeryStatus: row.surgeryStatus,
          surgeryStatusText: row.surgeryStatusText,
          elapsedTime: row.elapsedTime,
          elapsedTimeText: row.elapsedTimeText,
          estimatedDuration: row.estimatedDuration,
          isEmergency: row.isEmergency,
        })),
      };
      console.log(JSON.stringify(jsonOutput, null, 2));
      return;
    }

    // 表格输出
    console.log('\n' + colors.bold + '手术室状态一览' + colors.reset + '\n');

    // 表头
    const header = '序号 | 手术室        | 房间状态 | 患者     | 手术名称           | 手术状态    | 进行时长';
    console.log(colors.gray + '─'.repeat(100) + colors.reset);
    console.log(colors.bold + header + colors.reset);
    console.log(colors.gray + '─'.repeat(100) + colors.reset);

    // 数据行
    for (const row of rows) {
      const roomId = row.roomId.padEnd(4);
      const roomName = row.roomName.padEnd(12);
      const roomStatusText = colorizeStatus(row.roomStatus, row.roomStatusText).padEnd(6);
      const patientName = (row.isEmergency ? '🔴' : '  ') + (row.patientName === '-' ? '-' : row.patientName).padEnd(8);
      const surgeryName = row.surgeryName === '-' ? '-'.padEnd(15) : row.surgeryName.padEnd(15);
      const surgeryStatusColored = colorizeStatus(row.surgeryStatus, row.surgeryStatusText.padEnd(8));
      const elapsedText = row.elapsedTimeText.padEnd(8);

      console.log(
        `${colors.cyan}${roomId}${colors.reset} | ` +
        `${roomName} | ` +
        `${roomStatusText} | ` +
        `${patientName} | ` +
        `${surgeryName} | ` +
        `${surgeryStatusColored} | ` +
        `${colors.bold}${elapsedText}${colors.reset}`
      );
    }

    console.log(colors.gray + '─'.repeat(100) + colors.reset);

    // 统计信息
    const inUseCount = rows.filter(r => r.roomStatus === OperatingRoomStatus.IN_USE).length;
    const idleCount = rows.filter(r => r.roomStatus === OperatingRoomStatus.IDLE).length;
    const cleaningCount = rows.filter(r => r.roomStatus === OperatingRoomStatus.CLEANING).length;

    console.log(
      colors.gray +
      `总计: ${rows.length} 间 | ` +
      `${colors.green}使用中: ${inUseCount}${colors.gray} | ` +
      `${colors.gray}空闲: ${idleCount}${colors.gray} | ` +
      `${colors.yellow}清洁中: ${cleaningCount}${colors.gray}` +
      colors.reset
    );
    console.log();
  }
}
