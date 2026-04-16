/**
 * 日志接收 REST API 路由
 * 接收手麻系统日志并触发解析和状态更新
 */

import { Router, Request, Response } from 'express';
import { ORRepository } from '../../engine/or-repository';
import { LogProcessor } from '../../parser/log-processor';
import { SocketService } from '../socket-service';
import { SurgerySessionImpl, OperatingRoom, OperatingRoomStatus } from '../../engine/models';

export interface LogsRouterOptions {
  repository: ORRepository;
  logProcessor: LogProcessor;
  socketService: SocketService;
}

/**
 * 创建日志路由
 */
export function createLogsRouter(options: LogsRouterOptions): Router {
  const { repository, logProcessor, socketService } = options;
  const router = Router();

  /**
   * 将手术会话序列化为 JSON
   */
  const serializeSession = (session: any): any => {
    if (session instanceof SurgerySessionImpl) {
      return session.toJSON();
    }
    return session;
  };

  /**
   * 处理解析后的会话列表
   * 1. 确保手术室存在（如不存在则自动创建）
   * 2. 添加会话到仓库
   * 3. 广播更新事件
   */
  const processSessions = (sessions: SurgerySessionImpl[]): {
    success: number;
    failed: number;
    sessions: any[];
    errors: string[];
  } => {
    const result = {
      success: 0,
      failed: 0,
      sessions: [] as any[],
      errors: [] as string[],
    };

    for (const session of sessions) {
      try {
        // 确保手术室存在
        let room = repository.getRoom(session.roomId);
        if (!room) {
          // 自动创建手术室
          room = new OperatingRoom({
            id: session.roomId,
            name: `手术室 ${session.roomId}`,
            roomNumber: session.roomId.replace('OR-', '').replace('OR_', ''),
            location: '',
            roomType: 'STANDARD',
            status: OperatingRoomStatus.IDLE,
            capacity: 1,
            currentSessionId: undefined,
          });
          repository.addRoom(room);
          console.log(`[Logs API] Auto-created room: ${session.roomId}`);
          socketService.broadcastRoomAdded(room);
        }

        // 检查会话是否已存在
        const existingSession = repository.getSession(session.id);
        if (existingSession) {
          // 更新现有会话
          repository.updateSession(session.id, session);
          result.success++;
          result.sessions.push(serializeSession(session));
          socketService.broadcastSessionUpdate(session);
        } else {
          // 添加新会话
          repository.addSession(session);
          result.success++;
          result.sessions.push(serializeSession(session));
          socketService.broadcastSessionAdded(session);

          // 如果手术室当前没有会话，更新手术室当前会话
          if (!room.currentSessionId) {
            room.currentSessionId = session.id;
            if (session.status === 'SURGERY_IN_PROGRESS' || session.status === 'ANESTHESIA_INDUCING') {
              room.status = OperatingRoomStatus.IN_USE;
            }
            socketService.broadcastRoomUpdate(room);
          }
        }
      } catch (error) {
        result.failed++;
        result.errors.push(`Session ${session.id}: ${error instanceof Error ? error.message : 'Unknown error'}`);
        console.error(`[Logs API] Error processing session ${session.id}:`, error);
      }
    }

    // 广播统计更新
    const stats = repository.getStats();
    socketService.broadcastStats(stats);

    return result;
  };

  /**
   * POST /api/logs
   * 接收 JSON 格式手麻日志
   */
  router.post('/', async (req: Request, res: Response) => {
    try {
      const { logs, format = 'json' } = req.body;

      if (!logs) {
        res.status(400).json({
          success: false,
          error: '缺少日志数据',
          required: { logs: '日志数组或对象' },
        });
        return;
      }

      let sessions: SurgerySessionImpl[] = [];

      // 解析日志
      try {
        // logs 可以是单个对象、数组或字符串
        let logsData = logs;
        if (typeof logs === 'string') {
          logsData = JSON.parse(logs);
        }

        if (Array.isArray(logsData)) {
          for (const log of logsData) {
            sessions.push(logProcessor.processString(JSON.stringify(log), 'json')[0] as SurgerySessionImpl);
          }
        } else {
          const result = logProcessor.processString(JSON.stringify(logsData), 'json');
          sessions = result as SurgerySessionImpl[];
        }
      } catch (parseError) {
        res.status(400).json({
          success: false,
          error: '日志解析失败',
          message: parseError instanceof Error ? parseError.message : 'Unknown parse error',
        });
        return;
      }

      if (sessions.length === 0) {
        res.status(400).json({
          success: false,
          error: '未能解析出有效的手术记录',
        });
        return;
      }

      // 处理会话
      const result = processSessions(sessions);

      console.log(`[Logs API] Processed ${sessions.length} sessions: ${result.success} success, ${result.failed} failed`);

      res.status(201).json({
        success: true,
        message: `成功处理 ${result.success} 条记录`,
        data: {
          total: sessions.length,
          success: result.success,
          failed: result.failed,
          errors: result.errors,
          sessions: result.sessions,
        },
      });
    } catch (error) {
      console.error('[Logs API] Error processing logs:', error);
      res.status(500).json({
        success: false,
        error: '处理日志失败',
        message: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  });

  /**
   * POST /api/logs/csv
   * 接收 CSV 格式手麻日志
   */
  router.post('/csv', async (req: Request, res: Response) => {
    try {
      const { logs, headers } = req.body;

      if (!logs) {
        res.status(400).json({
          success: false,
          error: '缺少日志数据',
          required: { logs: 'CSV 字符串或字符串数组' },
        });
        return;
      }

      let sessions: SurgerySessionImpl[] = [];

      try {
        let csvContent = logs;
        if (Array.isArray(logs)) {
          csvContent = logs.join('\n');
        }

        // 如果提供了自定义表头，使用它
        if (headers && typeof headers === 'object') {
          const result = logProcessor.processString(csvContent, 'csv');
          sessions = result as SurgerySessionImpl[];
        } else {
          const result = logProcessor.processString(csvContent, 'csv');
          sessions = result as SurgerySessionImpl[];
        }
      } catch (parseError) {
        res.status(400).json({
          success: false,
          error: 'CSV 解析失败',
          message: parseError instanceof Error ? parseError.message : 'Unknown parse error',
        });
        return;
      }

      if (sessions.length === 0) {
        res.status(400).json({
          success: false,
          error: '未能解析出有效的手术记录',
        });
        return;
      }

      // 处理会话
      const result = processSessions(sessions);

      console.log(`[Logs API] Processed CSV: ${sessions.length} sessions: ${result.success} success, ${result.failed} failed`);

      res.status(201).json({
        success: true,
        message: `成功处理 ${result.success} 条 CSV 记录`,
        data: {
          total: sessions.length,
          success: result.success,
          failed: result.failed,
          errors: result.errors,
          sessions: result.sessions,
        },
      });
    } catch (error) {
      console.error('[Logs API] Error processing CSV logs:', error);
      res.status(500).json({
        success: false,
        error: '处理 CSV 日志失败',
        message: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  });

  /**
   * POST /api/logs/batch
   * 批量导入多个日志文件
   */
  router.post('/batch', async (req: Request, res: Response) => {
    try {
      const { files } = req.body;

      if (!files || !Array.isArray(files)) {
        res.status(400).json({
          success: false,
          error: '缺少文件列表',
          required: { files: '文件对象数组 [{name, content, format}]' },
        });
        return;
      }

      if (files.length === 0) {
        res.status(400).json({
          success: false,
          error: '文件列表为空',
        });
        return;
      }

      const results: {
        success: number;
        failed: number;
        files: {
          name: string;
          success: number;
          failed: number;
          sessions: any[];
          errors: string[];
        }[];
      } = {
        success: 0,
        failed: 0,
        files: [],
      };

      for (const file of files) {
        const { name, content, format = 'json' } = file;

        if (!content) {
          results.failed++;
          results.files.push({
            name: name || 'unknown',
            success: 0,
            failed: 1,
            sessions: [],
            errors: ['文件内容为空'],
          });
          continue;
        }

        try {
          let sessions: SurgerySessionImpl[] = [];

          if (format === 'csv') {
            const result = logProcessor.processString(content, 'csv');
            sessions = result as SurgerySessionImpl[];
          } else {
            const result = logProcessor.processString(content, 'json');
            sessions = result as SurgerySessionImpl[];
          }

          const processResult = processSessions(sessions);

          results.success += processResult.success;
          results.failed += processResult.failed;
          results.files.push({
            name: name || 'unknown',
            success: processResult.success,
            failed: processResult.failed,
            sessions: processResult.sessions,
            errors: processResult.errors,
          });
        } catch (error) {
          results.failed++;
          results.files.push({
            name: name || 'unknown',
            success: 0,
            failed: 1,
            sessions: [],
            errors: [error instanceof Error ? error.message : 'Unknown error'],
          });
          console.error(`[Logs API] Error processing batch file ${name}:`, error);
        }
      }

      console.log(`[Logs API] Batch processed: ${results.success} success, ${results.failed} failed across ${files.length} files`);

      res.status(201).json({
        success: true,
        message: `批量处理完成: ${results.success} 成功, ${results.failed} 失败`,
        data: results,
      });
    } catch (error) {
      console.error('[Logs API] Error processing batch logs:', error);
      res.status(500).json({
        success: false,
        error: '批量处理日志失败',
        message: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  });

  /**
   * GET /api/logs/formats
   * 获取支持的日志格式列表
   */
  router.get('/formats', (req: Request, res: Response) => {
    const formats = logProcessor.getSupportedFormats();

    res.json({
      success: true,
      data: {
        formats,
        examples: {
          json: {
            description: 'JSON 格式手麻日志',
            example: {
              sessionId: 'sess_001',
              roomId: 'OR-001',
              patient: { id: 'p001', name: '张三', gender: 'MALE', age: 45 },
              surgery: { id: 'sur_001', name: '腹腔镜胆囊切除术', surgeonName: '李医生' },
              status: 'SURGERY_IN_PROGRESS',
              scheduledStartTime: '2024-01-15T08:00:00Z',
              isEmergency: false,
            },
          },
          csv: {
            description: 'CSV 格式手麻日志',
            headers: 'sessionId,roomId,patientId,patientName,gender,age,bedNumber,diagnosis,surgeryId,surgeryName,surgeryType,surgeonId,surgeonName,anesthesiologistId,anesthesiologistName,surgeryLevel,estimatedDuration,status,scheduledStartTime,isEmergency',
          },
        },
      },
    });
  });

  return router;
}

export default createLogsRouter;