/**
 * History 命令
 * 查询历史手术记录
 */

import { ORRepository, SurgeryStatus, SurgeryStatusText } from '../../engine';
import { ParsedArgs } from '../index';

// ANSI color codes for terminal output
const colors = {
  reset: '\x1b[0m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m',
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
 * 带颜色的状态文本
 */
function colorizeStatus(status: SurgeryStatus, text: string): string {
  if (isInProgressStatus(status)) {
    return `${colors.green}${text}${colors.reset}`;
  }
  if (isWaitingStatus(status)) {
    return `${colors.yellow}${text}${colors.reset}`;
  }
  if (isFinishedStatus(status)) {
    return `${colors.gray}${text}${colors.reset}`;
  }
  return text;
}

/**
 * 格式化时长为可读字符串
 */
function formatDuration(ms: number): string {
  if (ms <= 0) return '-';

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
 * 解析日期字符串
 */
function parseDate(dateStr: string): Date | undefined {
  if (!dateStr) return undefined;
  const date = new Date(dateStr);
  return isNaN(date.getTime()) ? undefined : date;
}

/**
 * 解析状态字符串为枚举
 */
function parseStatus(statusStr: string): SurgeryStatus | undefined {
  const upper = statusStr.toUpperCase();
  for (const status of Object.values(SurgeryStatus)) {
    if (status === upper || SurgeryStatusText[status] === statusStr) {
      return status;
    }
  }
  return undefined;
}

export interface HistoryRow {
  sessionId: string;
  roomId: string;
  roomName: string;
  patientName: string;
  patientId: string;
  surgeryName: string;
  surgeryType: string;
  status: SurgeryStatus;
  statusText: string;
  startTime: Date;
  endTime: Date | undefined;
  duration: number;
  durationText: string;
  surgeonName: string;
  anesthesiologistName: string;
  isEmergency: boolean;
}

export class HistoryCommand {
  async execute(args: ParsedArgs, repository: ORRepository): Promise<void> {
    const isJson = args.options.json === true;
    const limit = parseInt(String(args.options.limit || '50'), 10);

    // 解析过滤选项
    const fromDate = typeof args.options.from === 'string' ? parseDate(args.options.from) : undefined;
    const toDate = typeof args.options.to === 'string' ? parseDate(args.options.to) : undefined;
    const roomId = typeof args.options.room === 'string' ? args.options.room : undefined;
    const statusStr = typeof args.options.status === 'string' ? args.options.status : undefined;
    const statusFilter = statusStr ? parseStatus(statusStr) : undefined;

    // 使用 repository 的过滤方法
    const sessions = repository.getSessionsByFilter({
      startTimeFrom: fromDate,
      startTimeTo: toDate,
      roomId: roomId,
      status: statusFilter,
    });

    if (sessions.length === 0) {
      if (isJson) {
        console.log(JSON.stringify({ sessions: [], message: '暂无符合条件的手术记录' }, null, 2));
      } else {
        console.log('暂无符合条件的手术记录');
      }
      return;
    }

    // 按开始时间倒序排列
    const sortedSessions = sessions.sort(
      (a, b) => b.scheduledStartTime.getTime() - a.scheduledStartTime.getTime()
    );

    const displaySessions = sortedSessions.slice(0, limit);

    // 构建行数据
    const rows: HistoryRow[] = displaySessions.map(session => {
      const room = repository.getRoom(session.roomId);
      const startTime = session.actualStartTime || session.scheduledStartTime;
      const endTime = session.endTime;
      const duration = endTime
        ? endTime.getTime() - startTime.getTime()
        : endTime ? 0 : Date.now() - startTime.getTime();

      return {
        sessionId: session.id,
        roomId: session.roomId,
        roomName: room?.name || session.roomId,
        patientName: session.patient?.name || '-',
        patientId: session.patient?.id || '-',
        surgeryName: session.surgery?.name || '-',
        surgeryType: session.surgery?.surgeryType || '-',
        status: session.status,
        statusText: SurgeryStatusText[session.status] || session.status,
        startTime,
        endTime,
        duration,
        durationText: endTime ? formatDuration(duration) : '进行中',
        surgeonName: session.surgery?.surgeonName || '-',
        anesthesiologistName: session.surgery?.anesthesiologistName || '-',
        isEmergency: session.isEmergency,
      };
    });

    if (isJson) {
      const jsonOutput = {
        timestamp: new Date().toISOString(),
        totalCount: sessions.length,
        displayedCount: rows.length,
        filters: {
          from: fromDate?.toISOString() || null,
          to: toDate?.toISOString() || null,
          roomId: roomId || null,
          status: statusFilter || null,
        },
        sessions: rows.map(row => ({
          sessionId: row.sessionId,
          roomId: row.roomId,
          roomName: row.roomName,
          patientName: row.patientName,
          patientId: row.patientId,
          surgeryName: row.surgeryName,
          surgeryType: row.surgeryType,
          status: row.status,
          statusText: row.statusText,
          startTime: row.startTime.toISOString(),
          endTime: row.endTime?.toISOString() || null,
          duration: row.duration,
          durationText: row.durationText,
          surgeonName: row.surgeonName,
          anesthesiologistName: row.anesthesiologistName,
          isEmergency: row.isEmergency,
        })),
      };
      console.log(JSON.stringify(jsonOutput, null, 2));
      return;
    }

    // 表格输出
    console.log('\n' + colors.bold + '历史手术记录查询' + colors.reset + '\n');

    // 过滤条件显示
    const filterDesc: string[] = [];
    if (fromDate) filterDesc.push(`从 ${fromDate.toLocaleDateString()}`);
    if (toDate) filterDesc.push(`到 ${toDate.toLocaleDateString()}`);
    if (roomId) filterDesc.push(`手术室: ${roomId}`);
    if (statusFilter) filterDesc.push(`状态: ${SurgeryStatusText[statusFilter]}`);
    if (filterDesc.length > 0) {
      console.log(colors.gray + `筛选条件: ${filterDesc.join(' | ')}` + colors.reset);
    }
    console.log(colors.gray + `共 ${sessions.length} 条记录，显示前 ${limit} 条` + colors.reset);
    console.log();

    // 表头
    const header = '序号 | 手术室      | 患者     | 手术名称           | 状态      | 开始时间           | 耗时     | 主刀';
    console.log(colors.gray + '─'.repeat(120) + colors.reset);
    console.log(colors.bold + header + colors.reset);
    console.log(colors.gray + '─'.repeat(120) + colors.reset);

    // 数据行
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const idx = String(i + 1).padEnd(4);
      const roomName = row.roomName.padEnd(10);
      const patientName = (row.isEmergency ? '🔴' : '  ') + (row.patientName === '-' ? '-' : row.patientName).padEnd(8);
      const surgeryName = row.surgeryName === '-' ? '-'.padEnd(15) : row.surgeryName.padEnd(15);
      const statusColored = colorizeStatus(row.status, row.statusText.padEnd(8));
      const startTimeStr = row.startTime.toLocaleString().padEnd(17);
      const durationText = row.durationText.padEnd(7);
      const surgeonName = row.surgeonName === '-' ? '-' : row.surgeonName.slice(0, 6).padEnd(6);

      console.log(
        `${colors.cyan}${idx}${colors.reset} | ` +
        `${roomName} | ` +
        `${patientName} | ` +
        `${surgeryName} | ` +
        `${statusColored} | ` +
        `${startTimeStr} | ` +
        `${colors.bold}${durationText}${colors.reset} | ` +
        `${surgeonName}`
      );
    }

    console.log(colors.gray + '─'.repeat(120) + colors.reset);
    console.log();
  }
}
