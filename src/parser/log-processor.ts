/**
 * 通用日志处理器和解析器注册表
 * 支持根据文件扩展名自动路由到对应解析器
 */

import * as fs from 'fs';
import * as path from 'path';
import {
  SurgerySession,
  SurgeryEvent,
} from '../engine';
import {
  JSONAnesthesiaLogParser,
  CSVAnesthesiaLogParser,
  ILogParser,
} from './index';

/**
 * 日志处理器配置选项
 */
export interface LogProcessorOptions {
  /** 是否自动注册内置解析器（json, csv） */
  autoRegisterBuiltin?: boolean;
  /** 默认解析格式（当无法从扩展名判断时使用） */
  defaultFormat?: string;
}

/**
 * 解析器注册表条目
 */
interface ParserEntry {
  parser: ILogParser;
  extensions: string[];
  description?: string;
}

/**
 * 通用日志处理器
 * 提供统一的日志解析接口，支持：
 * - 根据文件扩展名自动路由到对应解析器
 * - 注册自定义解析器
 * - 批量处理日志文件
 */
export class LogProcessor {
  private parsers: Map<string, ParserEntry> = new Map();
  private defaultFormat: string = 'json';

  constructor(options: LogProcessorOptions = {}) {
    if (options.autoRegisterBuiltin !== false) {
      this.registerBuiltinParsers();
    }
    if (options.defaultFormat) {
      this.defaultFormat = options.defaultFormat;
    }
  }

  /**
   * 注册内置解析器（JSON 和 CSV）
   */
  private registerBuiltinParsers(): void {
    // 注册 JSON 解析器
    const jsonParser = new JSONAnesthesiaLogParser();
    this.registerParser('json', jsonParser, ['.json', '.jsonl'], 'JSON 格式手麻日志解析器');

    // 注册 CSV 解析器
    const csvParser = new CSVAnesthesiaLogParser();
    this.registerParser('csv', csvParser, ['.csv', '.tsv'], 'CSV 格式手麻日志解析器');
  }

  /**
   * 注册解析器
   * @param format 格式名称（如 'json', 'csv'）
   * @param parser 解析器实例
   * @param extensions 关联的文件扩展名数组
   * @param description 解析器描述（可选）
   */
  registerParser(
    format: string,
    parser: ILogParser,
    extensions: string[] = [],
    description?: string
  ): void {
    const entry: ParserEntry = {
      parser,
      extensions: extensions.map(ext => ext.toLowerCase()),
      description,
    };
    this.parsers.set(format.toLowerCase(), entry);
  }

  /**
   * 获取已注册的解析器
   * @param format 格式名称
   */
  getParser(format: string): ILogParser | undefined {
    const entry = this.parsers.get(format.toLowerCase());
    return entry?.parser;
  }

  /**
   * 获取支持的格式列表
   */
  getSupportedFormats(): string[] {
    return Array.from(this.parsers.keys());
  }

  /**
   * 根据文件扩展名判断格式
   * @param filePath 文件路径
   */
  detectFormat(filePath: string): string | undefined {
    const ext = path.extname(filePath).toLowerCase();

    for (const [format, entry] of this.parsers.entries()) {
      if (entry.extensions.includes(ext)) {
        return format;
      }
    }

    return undefined;
  }

  /**
   * 处理文件（根据扩展名自动路由）
   * @param filePath 文件路径
   * @returns 解析后的手术会话列表
   */
  async processFile(filePath: string): Promise<SurgerySession[]> {
    // 检查文件是否存在
    if (!fs.existsSync(filePath)) {
      throw new Error(`File not found: ${filePath}`);
    }

    // 检测格式
    const format = this.detectFormat(filePath);
    if (!format) {
      throw new Error(`Unsupported file format: ${path.extname(filePath)}. Supported: ${this.getSupportedFormats().join(', ')}`);
    }

    // 读取文件内容
    const content = fs.readFileSync(filePath, 'utf-8');

    // 处理内容
    return this.processString(content, format);
  }

  /**
   * 处理字符串内容
   * @param content 日志内容字符串
   * @param format 格式名称（如 'json', 'csv'）
   * @returns 解析后的手术会话列表
   */
  processString(content: string, format: string): SurgerySession[] {
    const parser = this.getParser(format);
    if (!parser) {
      throw new Error(`Parser not registered for format: ${format}. Supported: ${this.getSupportedFormats().join(', ')}`);
    }

    // 根据格式选择处理方法
    if (format === 'json') {
      // JSON 格式可能是单个对象、JSON 数组或 JSON Lines
      const trimmed = content.trim();
      if (trimmed.startsWith('[')) {
        // JSON 数组格式 - 解析为多个会话
        const sessions: SurgerySession[] = [];
        try {
          const logs = JSON.parse(trimmed);
          if (Array.isArray(logs)) {
            for (const log of logs) {
              sessions.push(parser.toSession(log));
            }
          }
        } catch (e) {
          throw new Error(`Failed to parse JSON array: ${(e as Error).message}`);
        }
        return sessions;
      } else if (trimmed.startsWith('{')) {
        // 可能是单个 JSON 对象，也可能是 JSON Lines（每行一个 JSON 对象）
        // 先尝试按单个对象解析，如果失败则尝试 JSON Lines
        try {
          const log = JSON.parse(trimmed);
          return [parser.toSession(log)];
        } catch {
          // 单对象解析失败，可能是 JSON Lines 格式（多行，每行一个 JSON 对象）
          try {
            const jsonParser = parser as JSONAnesthesiaLogParser;
            return jsonParser.parseBatch(trimmed);
          } catch (e2) {
            throw new Error(`Failed to parse JSON: ${(e2 as Error).message}`);
          }
        }
      } else {
        // JSON Lines 格式（内容不以 [ 或 { 开头）
        const jsonParser = parser as JSONAnesthesiaLogParser;
        return jsonParser.parseBatch(trimmed);
      }
    } else if (format === 'csv') {
      // CSV 格式
      const csvParser = parser as CSVAnesthesiaLogParser;
      return csvParser.parseBatch(content);
    } else {
      // 其他格式使用通用处理
      const events = parser.parse(content);
      // 如果解析器没有 toSession 方法，创建一个最小会话
      if ('toSession' in parser) {
        const log = JSON.parse(content);
        return [(parser as JSONAnesthesiaLogParser).toSession(log)];
      }
      return [];
    }
  }

  /**
   * 批量处理多个文件
   * @param filePaths 文件路径数组
   * @returns 所有文件解析后的手术会话列表
   */
  async processFiles(filePaths: string[]): Promise<SurgerySession[]> {
    const allSessions: SurgerySession[] = [];

    for (const filePath of filePaths) {
      try {
        const sessions = await this.processFile(filePath);
        allSessions.push(...sessions);
      } catch (e) {
        console.warn(`Warning: Failed to process file ${filePath}: ${(e as Error).message}`);
      }
    }

    return allSessions;
  }

  /**
   * 生成模拟日志数据
   * @param count 生成数量
   * @param format 输出格式（'json' | 'csv' | 'jsonl'）
   * @returns 模拟日志字符串数组
   */
  generateMockLogs(count: number, format: 'json' | 'csv' | 'jsonl' = 'json'): string[] {
    const logs: string[] = [];
    const surgeryNames = [
      '腹腔镜胆囊切除术',
      '阑尾切除术',
      '结肠癌根治术',
      '胃癌根治术',
      '乳腺癌改良根治术',
      '甲状腺部分切除术',
      '经尿道前列腺切除术',
      '肾结石取石术',
      '骨折内固定术',
      '人工关节置换术',
    ];
    const surgeons = ['张伟', '李强', '王芳', '刘洋', '陈明', '赵军'];
    const anesthesiologists = ['孙颖', '周涛', '吴静', '郑伟'];
    const statuses = ['SCHEDULED', 'PATIENT_IN', 'ANESTHESIA_INDUCING', 'SURGERY_IN_PROGRESS', 'SURGERY_ENDED', 'ANESTHESIA_RECOVERING', 'PATIENT_OUT'];
    const rooms = ['OR_01', 'OR_02', 'OR_03', 'OR_04', 'OR_05', 'OR_06'];

    for (let i = 0; i < count; i++) {
      const sessionId = `sess_${String(i + 1).padStart(4, '0')}`;
      const roomId = rooms[i % rooms.length];
      const surgeryName = surgeryNames[i % surgeryNames.length];
      const surgeonName = surgeons[i % surgeons.length];
      const anesthesiologistName = anesthesiologists[i % anesthesiologists.length];
      const status = statuses[Math.floor(Math.random() * statuses.length)];
      const patientAge = 20 + Math.floor(Math.random() * 60);
      const patientGender = Math.random() > 0.5 ? 'MALE' : 'FEMALE';
      const patientName = patientGender === 'MALE'
        ? ['王建国', '李大海', '周天明', '吴鹏飞'][i % 4]
        : ['王秀英', '李丽华', '周雪梅', '吴小芳'][i % 4];

      const scheduledStartTime = new Date(Date.now() - Math.random() * 8 * 60 * 60 * 1000).toISOString();

      if (format === 'json') {
        const log = {
          sessionId,
          roomId,
          patient: {
            id: `p${String(i + 1).padStart(4, '0')}`,
            name: patientName,
            gender: patientGender,
            age: patientAge,
            bedNumber: `${Math.floor(i / 4) + 1}床`,
            diagnosis: '需要手术治疗的疾病',
          },
          surgery: {
            id: `sur_${String(i + 1).padStart(4, '0')}`,
            name: surgeryName,
            surgeryType: '腹腔镜手术',
            surgeonId: `surgeon_${(i % 6) + 1}`,
            surgeonName,
            anesthesiologistId: `anes_${(i % 4) + 1}`,
            anesthesiologistName,
            surgeryLevel: (i % 4) + 1,
            estimatedDuration: 60 + Math.floor(Math.random() * 120),
          },
          status,
          scheduledStartTime,
          isEmergency: Math.random() < 0.1,
          events: this.generateMockEvents(sessionId, status, scheduledStartTime),
        };
        logs.push(JSON.stringify(log, null, 2));
      } else if (format === 'jsonl') {
        const log = {
          sessionId,
          roomId,
          patient: {
            id: `p${String(i + 1).padStart(4, '0')}`,
            name: patientName,
            gender: patientGender,
            age: patientAge,
            bedNumber: `${Math.floor(i / 4) + 1}床`,
            diagnosis: '需要手术治疗的疾病',
          },
          surgery: {
            id: `sur_${String(i + 1).padStart(4, '0')}`,
            name: surgeryName,
            surgeryType: '腹腔镜手术',
            surgeonId: `surgeon_${(i % 6) + 1}`,
            surgeonName,
            anesthesiologistId: `anes_${(i % 4) + 1}`,
            anesthesiologistName,
            surgeryLevel: (i % 4) + 1,
            estimatedDuration: 60 + Math.floor(Math.random() * 120),
          },
          status,
          scheduledStartTime,
          isEmergency: Math.random() < 0.1,
        };
        logs.push(JSON.stringify(log));
      } else if (format === 'csv') {
        const csvRow = [
          sessionId,
          roomId,
          `p${String(i + 1).padStart(4, '0')}`,
          patientName,
          patientGender,
          patientAge,
          `${Math.floor(i / 4) + 1}床`,
          '需要手术治疗的疾病',
          `sur_${String(i + 1).padStart(4, '0')}`,
          surgeryName,
          '腹腔镜手术',
          `surgeon_${(i % 6) + 1}`,
          surgeonName,
          `anes_${(i % 4) + 1}`,
          anesthesiologistName,
          (i % 4) + 1,
          60 + Math.floor(Math.random() * 120),
          status,
          scheduledStartTime,
          Math.random() < 0.1 ? 'true' : 'false',
        ].join(',');
        logs.push(csvRow);
      }
    }

    return logs;
  }

  /**
   * 生成模拟事件列表
   */
  private generateMockEvents(sessionId: string, currentStatus: string, startTime: string): any[] {
    const events: any[] = [];
    const statusOrder = ['SCHEDULED', 'PATIENT_IN', 'ANESTHESIA_INDUCING', 'SURGERY_IN_PROGRESS', 'SURGERY_ENDED', 'ANESTHESIA_RECOVERING', 'PATIENT_OUT'];
    const currentIndex = statusOrder.indexOf(currentStatus);

    for (let i = 0; i <= currentIndex && i < statusOrder.length; i++) {
      const timestamp = new Date(new Date(startTime).getTime() + i * 30 * 60 * 1000).toISOString();
      events.push({
        id: `evt_${sessionId}_${i}`,
        type: i === 1 ? 'PATIENT_IN' : i === statusOrder.length - 1 ? 'PATIENT_OUT' : 'STATUS_CHANGE',
        timestamp,
        description: this.getStatusDescription(statusOrder[i]),
        operatorId: `op_${(i % 3) + 1}`,
      });
    }

    return events;
  }

  /**
   * 获取状态描述
   */
  private getStatusDescription(status: string): string {
    const descriptions: Record<string, string> = {
      'SCHEDULED': '手术已排班',
      'PATIENT_IN': '患者入室',
      'ANESTHESIA_INDUCING': '麻醉诱导中',
      'SURGERY_IN_PROGRESS': '手术进行中',
      'SURGERY_ENDED': '手术结束',
      'ANESTHESIA_RECOVERING': '麻醉复苏中',
      'PATIENT_OUT': '患者离室',
    };
    return descriptions[status] || '状态变更';
  }
}

/**
 * 默认日志处理器实例
 */
export const logProcessor = new LogProcessor();
