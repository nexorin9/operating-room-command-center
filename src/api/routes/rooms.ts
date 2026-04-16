/**
 * 手术室 REST API 路由
 * 提供手术室的增删改查接口
 */

import { Router, Request, Response } from 'express';
import { ORRepository } from '../../engine/or-repository';
import { OperatingRoom, OperatingRoomStatus, IOperatingRoom, SurgerySessionImpl } from '../../engine/models';

export interface RoomsRouterOptions {
  repository: ORRepository;
}

/**
 * 创建手术室路由
 */
export function createRoomsRouter(options: RoomsRouterOptions): Router {
  const { repository } = options;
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
   * GET /api/rooms
   * 返回所有手术室列表
   */
  router.get('/', (req: Request, res: Response) => {
    try {
      const rooms = repository.getAllRooms();
      const roomsData = rooms.map(room => {
        const json = room.toJSON();
        // 附加当前会话信息
        let currentSession = null;
        if (room.currentSessionId) {
          const session = repository.getSession(room.currentSessionId);
          if (session) {
            currentSession = {
              id: session.id,
              patientName: session.patient.name,
              surgeryName: session.surgery.name,
              status: session.status,
              scheduledStartTime: session.scheduledStartTime,
              actualStartTime: session.actualStartTime,
            };
          }
        }
        return {
          ...json,
          currentSession,
        };
      });

      res.json({
        success: true,
        data: roomsData,
        total: roomsData.length,
      });
    } catch (error) {
      console.error('[Rooms API] Error getting rooms:', error);
      res.status(500).json({
        success: false,
        error: '获取手术室列表失败',
        message: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  });

  /**
   * GET /api/rooms/:id
   * 返回单个手术室详情
   */
  router.get('/:id', (req: Request, res: Response) => {
    try {
      const id = req.params.id as string;
      const room = repository.getRoom(id);

      if (!room) {
        res.status(404).json({
          success: false,
          error: '手术室不存在',
          roomId: id,
        });
        return;
      }

      // 获取当前会话详情
      let currentSession = null;
      if (room.currentSessionId) {
        const session = repository.getSession(room.currentSessionId);
        if (session) {
          currentSession = serializeSession(session);
        }
      }

      // 获取该手术室的所有会话（包括历史的）
      const allSessions = repository.getSessionsByRoom(id);
      const sessionHistory = allSessions.map(s => serializeSession(s));

      res.json({
        success: true,
        data: {
          ...room.toJSON(),
          currentSession,
          sessionHistory,
          sessionCount: sessionHistory.length,
        },
      });
    } catch (error) {
      console.error('[Rooms API] Error getting room:', error);
      res.status(500).json({
        success: false,
        error: '获取手术室详情失败',
        message: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  });

  /**
   * GET /api/rooms/:id/sessions
   * 返回该手术室的历史手术记录
   */
  router.get('/:id/sessions', (req: Request, res: Response) => {
    try {
      const id = req.params.id as string;
      const { status, limit = '50', offset = '0' } = req.query;

      const room = repository.getRoom(id);
      if (!room) {
        res.status(404).json({
          success: false,
          error: '手术室不存在',
          roomId: id,
        });
        return;
      }

      let sessions = repository.getSessionsByRoom(id);

      // 按状态过滤
      if (status && typeof status === 'string') {
        sessions = sessions.filter(s => s.status === status);
      }

      // 按时间倒序排列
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
      });
    } catch (error) {
      console.error('[Rooms API] Error getting room sessions:', error);
      res.status(500).json({
        success: false,
        error: '获取手术室历史手术记录失败',
        message: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  });

  /**
   * POST /api/rooms
   * 创建新手术室
   */
  router.post('/', (req: Request, res: Response) => {
    try {
      const { id, name, roomNumber, location, roomType, capacity } = req.body;

      // 验证必填字段
      if (!id || !name || !roomNumber) {
        res.status(400).json({
          success: false,
          error: '缺少必填字段',
          required: ['id', 'name', 'roomNumber'],
        });
        return;
      }

      // 检查是否已存在
      const existingRoom = repository.getRoom(id);
      if (existingRoom) {
        res.status(409).json({
          success: false,
          error: '手术室ID已存在',
          roomId: id,
        });
        return;
      }

      // 创建新手术室
      const newRoom = new OperatingRoom({
        id,
        name,
        roomNumber,
        location,
        roomType,
        status: OperatingRoomStatus.IDLE,
        capacity: capacity || 1,
        currentSessionId: undefined,
      });

      repository.addRoom(newRoom);

      console.log(`[Rooms API] Created room: ${id} - ${name}`);

      res.status(201).json({
        success: true,
        data: newRoom.toJSON(),
        message: '手术室创建成功',
      });
    } catch (error) {
      console.error('[Rooms API] Error creating room:', error);
      res.status(500).json({
        success: false,
        error: '创建手术室失败',
        message: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  });

  /**
   * PUT /api/rooms/:id
   * 更新手术室信息
   */
  router.put('/:id', (req: Request, res: Response) => {
    try {
      const id = req.params.id as string;
      const room = repository.getRoom(id);

      if (!room) {
        res.status(404).json({
          success: false,
          error: '手术室不存在',
          roomId: id,
        });
        return;
      }

      const { name, roomNumber, location, roomType, capacity, status } = req.body;

      // 更新字段
      if (name !== undefined) room.name = name;
      if (roomNumber !== undefined) room.roomNumber = roomNumber;
      if (location !== undefined) room.location = location;
      if (roomType !== undefined) room.roomType = roomType;
      if (capacity !== undefined) room.capacity = capacity;
      if (status !== undefined) {
        // 验证状态值
        if (!Object.values(OperatingRoomStatus).includes(status)) {
          res.status(400).json({
            success: false,
            error: '无效的手术室状态',
            validStatuses: Object.values(OperatingRoomStatus),
          });
          return;
        }
        room.status = status;
      }

      console.log(`[Rooms API] Updated room: ${id}`);

      res.json({
        success: true,
        data: room.toJSON(),
        message: '手术室更新成功',
      });
    } catch (error) {
      console.error('[Rooms API] Error updating room:', error);
      res.status(500).json({
        success: false,
        error: '更新手术室失败',
        message: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  });

  /**
   * DELETE /api/rooms/:id
   * 删除手术室
   */
  router.delete('/:id', (req: Request, res: Response) => {
    try {
      const id = req.params.id as string;
      const room = repository.getRoom(id);

      if (!room) {
        res.status(404).json({
          success: false,
          error: '手术室不存在',
          roomId: id,
        });
        return;
      }

      // 检查是否有进行中的手术
      if (room.currentSessionId) {
        const session = repository.getSession(room.currentSessionId);
        if (session) {
          res.status(409).json({
            success: false,
            error: '手术室有进行中的手术，无法删除',
            currentSession: {
              id: session.id,
              patientName: session.patient.name,
              status: session.status,
            },
          });
          return;
        }
      }

      repository.removeRoom(id);

      console.log(`[Rooms API] Deleted room: ${id}`);

      res.json({
        success: true,
        message: '手术室删除成功',
        roomId: id,
      });
    } catch (error) {
      console.error('[Rooms API] Error deleting room:', error);
      res.status(500).json({
        success: false,
        error: '删除手术室失败',
        message: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  });

  return router;
}

export default createRoomsRouter;
