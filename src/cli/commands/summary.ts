/**
 * Summary 命令
 * 输出手术统计摘要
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
 * 获取日期范围（今日/昨日/本月）
 */
function getDateRange(args: ParsedArgs): { from: Date; to: Date; label: string } {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  if (args.options.today === true) {
    return {
      from: today,
      to: new Date(today.getTime() + 24 * 60 * 60 * 1000),
      label: '今日',
    };
  }

  if (args.options.yesterday === true) {
    const yesterday = new Date(today.getTime() - 24 * 60 * 60 * 1000);
    return {
      from: yesterday,
      to: today,
      label: '昨日',
    };
  }

  if (args.options.month === true) {
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    return {
      from: monthStart,
      to: monthEnd,
      label: '本月',
    };
  }

  // Default: all time
  return {
    from: new Date(0),
    to: new Date(),
    label: '总计',
  };
}

/**
 * 带颜色的状态文本
 */
function colorizeStatus(status: SurgeryStatus, text: string): string {
  switch (status) {
    case SurgeryStatus.SURGERY_IN_PROGRESS:
    case SurgeryStatus.ANESTHESIA_INDUCING:
      return `${colors.green}${text}${colors.reset}`;
    case SurgeryStatus.SCHEDULED:
    case SurgeryStatus.PATIENT_IN:
    case SurgeryStatus.ANESTHESIA_RECOVERING:
      return `${colors.yellow}${text}${colors.reset}`;
    case SurgeryStatus.SURGERY_ENDED:
    case SurgeryStatus.PATIENT_OUT:
      return `${colors.gray}${text}${colors.reset}`;
    default:
      return text;
  }
}

export interface SummaryStats {
  total: number;
  byStatus: Record<SurgeryStatus, number>;
  emergencyCount: number;
  scheduledCount: number;
  averageDuration: number;
  overtimeCount: number;
  filteredCount: number;
  filteredSessions: any[];
}

export class SummaryCommand {
  async execute(args: ParsedArgs, repository: ORRepository): Promise<void> {
    const { from, to, label } = getDateRange(args);
    const isJson = args.options.json === true;
    const exportFormat = typeof args.options.export === 'string' ? args.options.export : null;

    // Filter sessions by date range
    const allSessions = repository.getAllSessions();
    const filteredSessions = allSessions.filter(s => {
      const startTime = s.scheduledStartTime;
      return startTime >= from && startTime < to;
    });

    // Calculate stats
    const byStatus: Record<SurgeryStatus, number> = {
      [SurgeryStatus.SCHEDULED]: 0,
      [SurgeryStatus.PATIENT_IN]: 0,
      [SurgeryStatus.ANESTHESIA_INDUCING]: 0,
      [SurgeryStatus.SURGERY_IN_PROGRESS]: 0,
      [SurgeryStatus.SURGERY_ENDED]: 0,
      [SurgeryStatus.ANESTHESIA_RECOVERING]: 0,
      [SurgeryStatus.PATIENT_OUT]: 0,
    };

    let emergencyCount = 0;
    let scheduledCount = 0;
    let totalDuration = 0;
    let completedCount = 0;
    let overtimeCount = 0;

    for (const session of filteredSessions) {
      byStatus[session.status]++;
      if (session.isEmergency) emergencyCount++;
      if (session.status === SurgeryStatus.SCHEDULED) scheduledCount++;

      if (session.endTime) {
        completedCount++;
        const duration = session.endTime.getTime() - session.scheduledStartTime.getTime();
        totalDuration += duration;
        // Check if overtime (estimated duration * 1.2 < actual duration)
        if (session.surgery?.estimatedDuration) {
          const estimatedMs = session.surgery.estimatedDuration * 60 * 1000;
          if (duration > estimatedMs * 1.2) overtimeCount++;
        }
      }
    }

    const averageDuration = completedCount > 0 ? totalDuration / completedCount : 0;

    const stats: SummaryStats = {
      total: filteredSessions.length,
      byStatus,
      emergencyCount,
      scheduledCount,
      averageDuration,
      overtimeCount,
      filteredCount: filteredSessions.length,
      filteredSessions,
    };

    // JSON output
    if (isJson) {
      const jsonOutput = {
        timestamp: new Date().toISOString(),
        period: label,
        dateRange: {
          from: from.toISOString(),
          to: to.toISOString(),
        },
        stats: {
          total: stats.total,
          byStatus: Object.fromEntries(
            Object.entries(stats.byStatus).map(([k, v]) => [k, v])
          ),
          emergencyCount: stats.emergencyCount,
          scheduledCount: stats.scheduledCount,
          averageDuration: stats.averageDuration,
          averageDurationText: formatDuration(stats.averageDuration),
          overtimeCount: stats.overtimeCount,
          completedCount,
        },
        roomUtilization: repository.getRoomUtilization(),
      };
      console.log(JSON.stringify(jsonOutput, null, 2));
      return;
    }

    // CSV export
    if (exportFormat === 'csv') {
      console.log('状态,数量');
      for (const [status, count] of Object.entries(stats.byStatus)) {
        console.log(`${status},${count}`);
      }
      console.log();
      console.log('指标,数值');
      console.log(`总手术数,${stats.total}`);
      console.log(`急诊手术,${stats.emergencyCount}`);
      console.log(`计划手术,${stats.scheduledCount}`);
      console.log(`已完成,${completedCount}`);
      console.log(`平均时长（分钟）,${Math.round(stats.averageDuration / 60000)}`);
      console.log(`超时手术,${stats.overtimeCount}`);
      return;
    }

    // Text output
    console.log('\n' + colors.bold + `手术统计摘要 - ${label}` + colors.reset + '\n');

    // Summary cards
    const inProgressCount = (stats.byStatus[SurgeryStatus.SURGERY_IN_PROGRESS] || 0) +
      (stats.byStatus[SurgeryStatus.ANESTHESIA_INDUCING] || 0);
    const waitingCount = (stats.byStatus[SurgeryStatus.SCHEDULED] || 0) +
      (stats.byStatus[SurgeryStatus.PATIENT_IN] || 0) +
      (stats.byStatus[SurgeryStatus.ANESTHESIA_RECOVERING] || 0);
    const completedSessionsCount = (stats.byStatus[SurgeryStatus.SURGERY_ENDED] || 0) +
      (stats.byStatus[SurgeryStatus.PATIENT_OUT] || 0);

    console.log(
      colors.cyan + '┌─────────────────────────────────────────────────────────────────┐' + colors.reset
    );
    console.log(
      colors.cyan + '│' + colors.reset +
      colors.bold + ` 总手术数: ${colors.cyan}${stats.total}${colors.reset}  ` +
      colors.green + `进行中: ${inProgressCount}  ` +
      colors.yellow + `等待: ${waitingCount}  ` +
      colors.gray + `已完成: ${completedSessionsCount}` + colors.reset +
      colors.cyan + ' │' + colors.reset
    );
    console.log(
      colors.cyan + '└─────────────────────────────────────────────────────────────────┘' + colors.reset
    );
    console.log();

    // Status breakdown
    console.log(colors.bold + '各状态明细' + colors.reset);
    console.log(colors.gray + '─'.repeat(60) + colors.reset);

    const statusOrder: SurgeryStatus[] = [
      SurgeryStatus.SCHEDULED,
      SurgeryStatus.PATIENT_IN,
      SurgeryStatus.ANESTHESIA_INDUCING,
      SurgeryStatus.SURGERY_IN_PROGRESS,
      SurgeryStatus.SURGERY_ENDED,
      SurgeryStatus.ANESTHESIA_RECOVERING,
      SurgeryStatus.PATIENT_OUT,
    ];

    for (const status of statusOrder) {
      const count = stats.byStatus[status] || 0;
      const statusText = SurgeryStatusText[status] || status;
      const bar = '█'.repeat(Math.min(count, 20));
      const coloredText = colorizeStatus(status, statusText.padEnd(16));
      const countStr = String(count).padStart(3);
      console.log(
        `${coloredText} ${colors.gray}${bar}${colors.reset} ${colors.bold}${countStr}${colors.reset}`
      );
    }

    console.log();

    // Key metrics
    console.log(colors.bold + '关键指标' + colors.reset);
    console.log(colors.gray + '─'.repeat(60) + colors.reset);

    const metrics = [
      { label: '急诊手术', value: stats.emergencyCount, color: colors.red },
      { label: '计划手术', value: stats.scheduledCount, color: colors.blue },
      { label: '已完成', value: completedCount, color: colors.green },
      { label: '超时手术', value: stats.overtimeCount, color: colors.yellow },
      { label: '平均时长', value: formatDuration(stats.averageDuration), color: colors.cyan, isText: true },
    ];

    for (const metric of metrics) {
      const labelPad = metric.label.padEnd(12);
      if (metric.isText) {
        console.log(`  ${labelPad} ${colors.bold}${metric.color}${metric.value}${colors.reset}`);
      } else {
        console.log(`  ${labelPad} ${colors.bold}${metric.color}${String(metric.value).padStart(4)}${colors.reset}`);
      }
    }

    console.log();

    // Room utilization
    const roomStats = repository.getRoomUtilization();
    if (roomStats.length > 0) {
      console.log(colors.bold + '手术室利用率' + colors.reset);
      console.log(colors.gray + '─'.repeat(60) + colors.reset);

      for (const room of roomStats) {
        const roomName = room.roomName.padEnd(12);
        const utilizationBar = '█'.repeat(Math.round(Math.min(room.utilizationRate, 100) / 5));
        const utilizationText = `${room.utilizationRate.toFixed(1)}%`.padStart(7);
        const utilizationColor = room.utilizationRate >= 80 ? colors.green :
                                 room.utilizationRate >= 50 ? colors.yellow : colors.gray;

        console.log(
          `  ${colors.cyan}${roomName}${colors.reset} ` +
          `${utilizationColor}${utilizationBar}${colors.reset} ` +
          `${colors.bold}${utilizationText}${colors.reset} ` +
          colors.gray + `(${room.surgeryCount}台)${colors.reset}`
        );
      }
      console.log();
    }

    // Time range info
    console.log(
      colors.gray +
      `统计周期: ${from.toLocaleDateString()} ~ ${to.toLocaleDateString()} ` +
      `(${stats.filteredCount} 条记录)` +
      colors.reset
    );
    console.log();
  }
}
