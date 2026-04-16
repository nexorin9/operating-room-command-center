/**
 * 手术记录 REST API 路由
 * 提供手术记录的增删改查和统计接口
 */

import { Router, Request, Response } from 'express';
import { ORRepository } from '../../engine/or-repository';
import { SurgeryStatus } from '../../engine/surgery-state';
import {
  SurgerySession,
  SurgerySessionImpl,
  PatientInfo,
  SurgeryInfo,
  StatusHistoryEntry,
} from '../../engine/models';

export interface SessionsRouterOptions {
  repository: ORRepository;
}

/**
 * 创建手术记录路由
 */
export function createSessionsRouter(options: SessionsRouterOptions): Router {
  const { repository } = options;
  const router = Router();

  /**
   * 生成简单 UUID
   */
  const generateId = (): string => {
    return `id_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  };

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
   * 验证并构建患者信息
   */
  const buildPatientInfo = (body: any): PatientInfo => {
    return {
      id: body.patientId || body.patient?.id || generateId(),
      name: body.patient?.name || body.patientName || '未知患者',
      gender: body.patient?.gender || 'UNKNOWN',
      age: body.patient?.age || 0,
      bedNumber: body.patient?.bedNumber,
      admissionDate: body.patient?.admissionDate ? new Date(body.patient.admissionDate) : undefined,
      diagnosis: body.patient?.diagnosis,
    };
  };

  /**
   * 验证并构建手术信息
   */
  const buildSurgeryInfo = (body: any): SurgeryInfo => {
    return {
      id: body.surgery?.id || generateId(),
      name: body.surgery?.name || body.surgeryName || '未知手术',
      surgeryType: body.surgery?.surgeryType || body.surgeryType || '未知类型',
      surgeonId: body.surgery?.surgeonId || body.surgeonId || '',
      surgeonName: body.surgery?.surgeonName || body.surgeonName || '未知医生',
      anesthesiologistId: body.surgery?.anesthesiologistId || body.anesthesiologistId || '',
      anesthesiologistName: body.surgery?.anesthesiologistName || body.anesthesiologistName || '未知麻醉医生',
      circulatingNurseId: body.surgery?.circulatingNurseId,
      scrubNurseId: body.surgery?.scrubNurseId,
      surgeryLevel: body.surgery?.surgeryLevel,
      estimatedDuration: body.surgery?.estimatedDuration || body.estimatedDuration || 60,
      incisionGrade: body.surgery?.incisionGrade,
    };
  };

  /**
   * 构建初始状态历史
   */
  const buildInitialStatusHistory = (scheduledStartTime: Date): StatusHistoryEntry[] => {
    return [
      {
        status: SurgeryStatus.SCHEDULED,
        timestamp: scheduledStartTime,
        operator: 'system',
        reason: '手术创建',
      },
    ];
  };

  /**
   * GET /api/sessions
   * 返回所有手术记录列表（支持分页和过滤）
   */
  router.get('/', (req: Request, res: Response) => {
    try {
      const {
        status,
        roomId,
        isEmergency,
        surgeonId,
        anesthesiologistId,
        startTimeFrom,
        startTimeTo,
        limit = '50',
        offset = '0',
      } = req.query;

      // 构建过滤选项
      const filterOptions: any = {};
      if (status && typeof status === 'string') {
        filterOptions.status = status;
      }
      if (roomId && typeof roomId === 'string') {
        filterOptions.roomId = roomId;
      }
      if (isEmergency !== undefined) {
        filterOptions.isEmergency = isEmergency === 'true';
      }
      if (surgeonId && typeof surgeonId === 'string') {
        filterOptions.surgeonId = surgeonId;
      }
      if (anesthesiologistId && typeof anesthesiologistId === 'string') {
        filterOptions.anesthesiologistId = anesthesiologistId;
      }
      if (startTimeFrom && typeof startTimeFrom === 'string') {
        filterOptions.startTimeFrom = new Date(startTimeFrom);
      }
      if (startTimeTo && typeof startTimeTo === 'string') {
        filterOptions.startTimeTo = new Date(startTimeTo);
      }

      let sessions = repository.getSessionsByFilter(filterOptions);

      // 按开始时间倒序排列
      sessions.sort((a, b) => b.scheduledStartTime.getTime() - a.scheduledStartTime.getTime());

      // 分页
      const total = sessions.length;
      const limitNum = parseInt(limit as string, 10);
      const offsetNum = parseInt(offset as string, 10);
      const paginatedSessions = sessions.slice(offsetNum, offsetNum + limitNum);

      res.json({
        success: true,
        data: paginatedSessions.map(s => serializeSession(s)),
        pagination: {
          total,
          limit: limitNum,
          offset: offsetNum,
          hasMore: offsetNum + limitNum < total,
        },
        filters: filterOptions,
      });
    } catch (error) {
      console.error('[Sessions API] Error getting sessions:', error);
      res.status(500).json({
        success: false,
        error: '获取手术记录列表失败',
        message: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  });

  /**
   * GET /api/sessions/stats
   * 返回手术统计摘要
   */
  router.get('/stats', (req: Request, res: Response) => {
    try {
      const { startTimeFrom, startTimeTo } = req.query;

      // 如果有时间范围，过滤后再统计
      if (startTimeFrom || startTimeTo) {
        const filterOptions: any = {};
        if (startTimeFrom) {
          filterOptions.startTimeFrom = new Date(startTimeFrom as string);
        }
        if (startTimeTo) {
          filterOptions.startTimeTo = new Date(startTimeTo as string);
        }
        const sessions = repository.getSessionsByFilter(filterOptions);
        const stats = computeStats(sessions);

        res.json({
          success: true,
          data: stats,
          period: {
            startTimeFrom: filterOptions.startTimeFrom,
            startTimeTo: filterOptions.startTimeTo,
          },
        });
      } else {
        // 使用全量数据
        const stats = repository.getStats();
        const roomUtilization = repository.getRoomUtilization();

        res.json({
          success: true,
          data: {
            ...stats,
            roomUtilization,
          },
        });
      }
    } catch (error) {
      console.error('[Sessions API] Error getting stats:', error);
      res.status(500).json({
        success: false,
        error: '获取统计信息失败',
        message: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  });

  /**
   * 计算手术统计
   */
  const computeStats = (sessions: SurgerySession[]) => {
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

    for (const session of sessions) {
      byStatus[session.status]++;

      if (session.isEmergency) emergencyCount++;
      if (session.status === SurgeryStatus.SCHEDULED) scheduledCount++;

      if (session.endTime) {
        completedCount++;
        const duration = session.endTime.getTime() - session.scheduledStartTime.getTime();
        totalDuration += duration;
        if ((session as SurgerySessionImpl).isOvertime()) overtimeCount++;
      }
    }

    return {
      total: sessions.length,
      byStatus,
      emergencyCount,
      scheduledCount,
      completedCount,
      averageDuration: completedCount > 0 ? totalDuration / completedCount : 0,
      overtimeCount,
    };
  };

  /**
   * GET /api/sessions/:id
   * 返回单条手术记录
   */
  router.get('/:id', (req: Request, res: Response) => {
    try {
      const id = req.params.id as string;
      const session = repository.getSession(id);

      if (!session) {
        res.status(404).json({
          success: false,
          error: '手术记录不存在',
          sessionId: id,
        });
        return;
      }

      res.json({
        success: true,
        data: serializeSession(session),
      });
    } catch (error) {
      console.error('[Sessions API] Error getting session:', error);
      res.status(500).json({
        success: false,
        error: '获取手术记录详情失败',
        message: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  });

  /**
   * POST /api/sessions
   * 创建新手术记录
   */
  router.post('/', (req: Request, res: Response) => {
    try {
      const {
        id,
        roomId,
        patient,
        surgery,
        scheduledStartTime,
        isEmergency = false,
        notes,
        status: initialStatus = SurgeryStatus.SCHEDULED,
      } = req.body;

      // 验证必填字段
      if (!roomId) {
        res.status(400).json({
          success: false,
          error: '缺少必填字段',
          required: ['roomId'],
        });
        return;
      }

      // 检查手术室是否存在
      const room = repository.getRoom(roomId);
      if (!room) {
        res.status(404).json({
          success: false,
          error: '手术室不存在',
          roomId,
        });
        return;
      }

      // 生成或使用提供的 ID
      const sessionId = id || `session_${generateId()}`;

      // 检查 ID 是否已存在
      if (repository.getSession(sessionId)) {
        res.status(409).json({
          success: false,
          error: '手术记录ID已存在',
          sessionId,
        });
        return;
      }

      // 构建会话数据
      const scheduledTime = scheduledStartTime
        ? new Date(scheduledStartTime)
        : new Date();

      const sessionData: SurgerySession = {
        id: sessionId,
        roomId,
        patient: buildPatientInfo({ patient }),
        surgery: buildSurgeryInfo({ surgery }),
        status: initialStatus,
        scheduledStartTime: scheduledTime,
        statusHistory: buildInitialStatusHistory(scheduledTime),
        events: [],
        createdAt: new Date(),
        updatedAt: new Date(),
        isEmergency,
        notes,
      };

      const session = new SurgerySessionImpl(sessionData);
      repository.addSession(session);

      console.log(`[Sessions API] Created session: ${sessionId} for room: ${roomId}`);

      res.status(201).json({
        success: true,
        data: session.toJSON(),
        message: '手术记录创建成功',
      });
    } catch (error) {
      console.error('[Sessions API] Error creating session:', error);
      res.status(500).json({
        success: false,
        error: '创建手术记录失败',
        message: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  });

  /**
   * PUT /api/sessions/:id/status
   * 更新手术状态
   */
  router.put('/:id/status', (req: Request, res: Response) => {
    try {
      const id = req.params.id as string;
      const { status, operator, reason } = req.body;

      if (!status) {
        res.status(400).json({
          success: false,
          error: '缺少状态参数',
          required: ['status'],
        });
        return;
      }

      const session = repository.getSession(id);
      if (!session) {
        res.status(404).json({
          success: false,
          error: '手术记录不存在',
          sessionId: id,
        });
        return;
      }

      repository.updateSessionStatus(session.roomId, id, status, operator, reason);

      const updatedSession = repository.getSession(id);

      console.log(`[Sessions API] Updated session status: ${id} -> ${status}`);

      res.json({
        success: true,
        data: serializeSession(updatedSession),
        message: '状态更新成功',
      });
    } catch (error) {
      console.error('[Sessions API] Error updating session status:', error);
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';

      // 检查是否是状态转换不合法错误
      if (errorMessage.includes('状态转换不合法')) {
        res.status(400).json({
          success: false,
          error: '状态转换不合法',
          message: errorMessage,
        });
        return;
      }

      res.status(500).json({
        success: false,
        error: '更新状态失败',
        message: errorMessage,
      });
    }
  });

  /**
   * DELETE /api/sessions/:id
   * 删除手术记录
   */
  router.delete('/:id', (req: Request, res: Response) => {
    try {
      const id = req.params.id as string;
      const session = repository.getSession(id);

      if (!session) {
        res.status(404).json({
          success: false,
          error: '手术记录不存在',
          sessionId: id,
        });
        return;
      }

      // 检查是否可以删除（进行中的手术不能删除）
      const activeStatuses = [
        SurgeryStatus.PATIENT_IN,
        SurgeryStatus.ANESTHESIA_INDUCING,
        SurgeryStatus.SURGERY_IN_PROGRESS,
        SurgeryStatus.ANESTHESIA_RECOVERING,
      ];
      if (activeStatuses.includes(session.status)) {
        res.status(409).json({
          success: false,
          error: '手术正在进行中，无法删除',
          sessionId: id,
          status: session.status,
        });
        return;
      }

      repository.removeSession(id);

      console.log(`[Sessions API] Deleted session: ${id}`);

      res.json({
        success: true,
        message: '手术记录删除成功',
        sessionId: id,
      });
    } catch (error) {
      console.error('[Sessions API] Error deleting session:', error);
      res.status(500).json({
        success: false,
        error: '删除手术记录失败',
        message: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  });

  return router;
}

export default createSessionsRouter;
