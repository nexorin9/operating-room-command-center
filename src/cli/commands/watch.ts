/**
 * Watch 命令
 * 实时监控手术室状态，每5秒刷新一次
 */

import { ORRepository } from '../../engine';
import { ParsedArgs } from '../index';
import { SurgeryStatus, SurgeryStatusText } from '../../engine/surgery-state';
import { OperatingRoomStatus, OperatingRoomStatusText } from '../../engine/models';
import * as readline from 'readline';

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

function isInProgressStatus(sessionStatus: SurgeryStatus): boolean {
  return sessionStatus === SurgeryStatus.SURGERY_IN_PROGRESS ||
         sessionStatus === SurgeryStatus.ANESTHESIA_INDUCING;
}

function isWaitingStatus(sessionStatus: SurgeryStatus): boolean {
  return sessionStatus === SurgeryStatus.SCHEDULED ||
         sessionStatus === SurgeryStatus.PATIENT_IN ||
         sessionStatus === SurgeryStatus.ANESTHESIA_RECOVERING;
}

function isFinishedStatus(sessionStatus: SurgeryStatus): boolean {
  return sessionStatus === SurgeryStatus.SURGERY_ENDED ||
         sessionStatus === SurgeryStatus.PATIENT_OUT;
}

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

function colorizeStatus(status: SurgeryStatus | OperatingRoomStatus, text: string): string {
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

export class WatchCommand {
  private intervalId?: NodeJS.Timeout;
  private rl?: readline.Interface;
  private isRunning: boolean = false;

  async execute(args: ParsedArgs, repository: ORRepository): Promise<void> {
    const intervalSecs = parseInt(String(args.options.interval || '5'), 10);
    const targetRoomId = args.options.room as string | undefined;

    console.log(`\n${colors.bold}实时监控手术室状态${colors.reset} (每 ${intervalSecs} 秒刷新，按 ${colors.cyan}q${colors.reset} 或 ${colors.cyan}Ctrl+C${colors.reset} 退出)\n`);

    // 设置 readline 监听 q 键退出
    this.rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });

    // 监听 keypress 事件检测 'q'
    this.rl.on('keypress', (_stream, key) => {
      if (key.name === 'q' || key.name === 'Q') {
        this.stop();
        console.log('\n\n监控已停止\n');
        process.exit(0);
      }
    });

    this.rl.on('close', () => {
      if (this.isRunning) {
        this.stop();
        process.exit(0);
      }
    });

    this.isRunning = true;

    // 处理 Ctrl+C
    process.on('SIGINT', () => {
      this.stop();
      process.exit(0);
    });

    // 首次渲染
    this.render(repository, targetRoomId);

    // 设置定时刷新
    this.intervalId = setInterval(() => {
      this.render(repository, targetRoomId);
    }, intervalSecs * 1000);
  }

  private render(repository: ORRepository, targetRoomId?: string): void {
    // 清屏
    process.stdout.write('\x1B[2J\x1B[0f');

    let rooms = repository.getAllRooms();

    // 如果指定了手术室 ID，过滤显示
    if (targetRoomId) {
      rooms = rooms.filter(r => r.id === targetRoomId);
    }

    console.log(`\n${colors.bold}手术室状态监控 - ${new Date().toLocaleString()}${colors.reset}\n`);

    if (rooms.length === 0) {
      console.log(colors.gray + '暂无手术室数据' + colors.reset);
      console.log('\n按 q 退出\n');
      return;
    }

    // 表头
    const header = '序号 | 手术室        | 房间状态 | 患者     | 手术名称           | 手术状态    | 进行时长';
    console.log(colors.gray + '─'.repeat(100) + colors.reset);
    console.log(colors.bold + header + colors.reset);
    console.log(colors.gray + '─'.repeat(100) + colors.reset);

    // 数据行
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
          const start = session.actualStartTime || session.scheduledStartTime;
          const end = session.endTime || new Date();
          elapsedTime = end.getTime() - start.getTime();
          estimatedDuration = session.surgery.estimatedDuration * 60 * 1000;
          isEmergency = session.isEmergency;
        }
      }

      const roomId = room.id.padEnd(4);
      const roomName = room.name.padEnd(12);
      const roomStatusText = colorizeStatus(room.status, OperatingRoomStatusText[room.status] || room.status).padEnd(6);
      const patientCol = (isEmergency ? '🔴' : '  ') + (patientName === '-' ? '-' : patientName).padEnd(8);
      const surgeryCol = surgeryName === '-' ? '-'.padEnd(15) : surgeryName.padEnd(15);
      const surgeryStatusColored = colorizeStatus(surgeryStatus, surgeryStatusText.padEnd(8));
      const elapsedCol = formatDuration(elapsedTime).padEnd(8);

      console.log(
        `${colors.cyan}${roomId}${colors.reset} | ` +
        `${roomName} | ` +
        `${roomStatusText} | ` +
        `${patientCol} | ` +
        `${surgeryCol} | ` +
        `${surgeryStatusColored} | ` +
        `${colors.bold}${elapsedCol}${colors.reset}`
      );
    }

    console.log(colors.gray + '─'.repeat(100) + colors.reset);

    // 统计信息
    const inUseCount = rooms.filter(r => r.status === OperatingRoomStatus.IN_USE).length;
    const idleCount = rooms.filter(r => r.status === OperatingRoomStatus.IDLE).length;
    const cleaningCount = rooms.filter(r => r.status === OperatingRoomStatus.CLEANING).length;

    console.log(
      colors.gray +
      `总计: ${rooms.length} 间 | ` +
      `${colors.green}使用中: ${inUseCount}${colors.gray} | ` +
      `${colors.gray}空闲: ${idleCount}${colors.gray} | ` +
      `${colors.yellow}清洁中: ${cleaningCount}${colors.gray}` +
      colors.reset
    );
    console.log(`\n按 ${colors.cyan}q${colors.reset} 退出\n`);
  }

  private stop(): void {
    this.isRunning = false;
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = undefined;
    }
    if (this.rl) {
      this.rl.close();
      this.rl = undefined;
    }
  }
}