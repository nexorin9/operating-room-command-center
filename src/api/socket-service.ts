/**
 * Socket.io 事件推送服务
 * 提供手术室状态变更的实时广播功能
 */

import { Server as SocketIOServer, Socket } from 'socket.io';
import { SurgerySession, OperatingRoom } from '../engine/models';
import { SurgeryStats } from '../engine/types';

/**
 * Socket.io 事件类型
 */
export enum SocketEventType {
  /** 手术会话更新 */
  SESSION_UPDATE = 'session:update',
  /** 手术会话添加 */
  SESSION_ADDED = 'session:added',
  /** 手术会话移除 */
  SESSION_REMOVED = 'session:removed',
  /** 手术室更新 */
  ROOM_UPDATE = 'room:update',
  /** 手术室添加 */
  ROOM_ADDED = 'room:added',
  /** 手术室移除 */
  ROOM_REMOVED = 'room:removed',
  /** 统计更新 */
  STATS_UPDATE = 'stats:update',
  /** 错误 */
  ERROR = 'error',
}

/**
 * Socket 房间订阅信息
 */
interface RoomSubscription {
  socketId: string;
  roomId: string;
  subscribedAt: Date;
}

/**
 * SocketService 类
 * 负责 Socket.io 事件推送和房间订阅管理
 */
export class SocketService {
  /** Socket.io 服务器实例 */
  private io: SocketIOServer;
  /** 心跳间隔（毫秒） */
  private heartbeatInterval: number;
  /** 心跳间隔计时器 */
  private heartbeatTimer: NodeJS.Timeout | null;
  /** 房间订阅映射 */
  private roomSubscriptions: Map<string, Set<string>>;
  /** Socket 订阅记录 */
  private socketSubscriptions: Map<string, Set<string>>;

  constructor(io: SocketIOServer, heartbeatInterval: number = 30000) {
    this.io = io;
    this.heartbeatInterval = heartbeatInterval;
    this.heartbeatTimer = null;
    this.roomSubscriptions = new Map();
    this.socketSubscriptions = new Map();
  }

  /**
   * 初始化 SocketService，附加事件处理
   */
  initialize(): void {
    this.io.on('connection', (socket: Socket) => {
      console.log(`[SocketService] Client connected: ${socket.id}`);

      // 初始化该 socket 的订阅记录
      this.socketSubscriptions.set(socket.id, new Set());

      // 处理房间订阅
      socket.on('room-subscribe', (roomId: string) => {
        this.handleRoomSubscribe(socket, roomId);
      });

      // 处理取消房间订阅
      socket.on('room-unsubscribe', (roomId: string) => {
        this.handleRoomUnsubscribe(socket, roomId);
      });

      // 处理心跳检测
      socket.on('ping', () => {
        socket.emit('pong', { timestamp: Date.now() });
      });

      // 处理断开连接
      socket.on('disconnect', (reason: string) => {
        console.log(`[SocketService] Client disconnected: ${socket.id}, reason: ${reason}`);
        this.cleanupSocketSubscriptions(socket.id);
      });

      // 连接错误
      socket.on('error', (error: Error) => {
        console.error(`[SocketService] Socket error: ${socket.id}`, error);
        socket.emit(SocketEventType.ERROR, { message: error.message });
      });
    });

    // 启动全局心跳检测
    this.startHeartbeat();

    console.log('[SocketService] SocketService initialized');
  }

  /**
   * 处理房间订阅
   */
  private handleRoomSubscribe(socket: Socket, roomId: string): void {
    // 将 socket 加入 Socket.io 房间
    socket.join(`room:${roomId}`);

    // 记录订阅关系
    if (!this.roomSubscriptions.has(roomId)) {
      this.roomSubscriptions.set(roomId, new Set());
    }
    this.roomSubscriptions.get(roomId)!.add(socket.id);

    const socketRooms = this.socketSubscriptions.get(socket.id);
    if (socketRooms) {
      socketRooms.add(roomId);
    }

    console.log(`[SocketService] Socket ${socket.id} subscribed to room ${roomId}`);

    // 确认订阅成功
    socket.emit('room-subscribed', { roomId, socketId: socket.id });
  }

  /**
   * 处理取消房间订阅
   */
  private handleRoomUnsubscribe(socket: Socket, roomId: string): void {
    // 将 socket 从 Socket.io 房间移除
    socket.leave(`room:${roomId}`);

    // 清理订阅关系
    const roomSubs = this.roomSubscriptions.get(roomId);
    if (roomSubs) {
      roomSubs.delete(socket.id);
      if (roomSubs.size === 0) {
        this.roomSubscriptions.delete(roomId);
      }
    }

    const socketRooms = this.socketSubscriptions.get(socket.id);
    if (socketRooms) {
      socketRooms.delete(roomId);
    }

    console.log(`[SocketService] Socket ${socket.id} unsubscribed from room ${roomId}`);

    // 确认取消订阅成功
    socket.emit('room-unsubscribed', { roomId, socketId: socket.id });
  }

  /**
   * 清理 socket 的所有订阅
   */
  private cleanupSocketSubscriptions(socketId: string): void {
    const socketRooms = this.socketSubscriptions.get(socketId);
    if (socketRooms) {
      for (const roomId of socketRooms) {
        const roomSubs = this.roomSubscriptions.get(roomId);
        if (roomSubs) {
          roomSubs.delete(socketId);
          if (roomSubs.size === 0) {
            this.roomSubscriptions.delete(roomId);
          }
        }
      }
      this.socketSubscriptions.delete(socketId);
    }
  }

  /**
   * 启动全局心跳检测
   */
  private startHeartbeat(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
    }

    this.heartbeatTimer = setInterval(() => {
      const connectedSockets = this.io.sockets.sockets.size;
      console.log(`[SocketService] Heartbeat - Connected sockets: ${connectedSockets}`);

      // 广播心跳给所有连接的客户端
      this.io.emit('heartbeat', {
        timestamp: Date.now(),
        connectedSockets,
      });
    }, this.heartbeatInterval);
  }

  /**
   * 停止心跳检测
   */
  stopHeartbeat(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
      console.log('[SocketService] Heartbeat stopped');
    }
  }

  /**
   * 广播手术会话更新（全局）
   */
  broadcastSessionUpdate(session: SurgerySession): void {
    const payload = {
      type: SocketEventType.SESSION_UPDATE,
      data: session,
      timestamp: new Date().toISOString(),
    };

    this.io.emit(SocketEventType.SESSION_UPDATE, payload);
    console.log(`[SocketService] Broadcasted session update: ${session.id}`);
  }

  /**
   * 广播手术会话添加（全局）
   */
  broadcastSessionAdded(session: SurgerySession): void {
    const payload = {
      type: SocketEventType.SESSION_ADDED,
      data: session,
      timestamp: new Date().toISOString(),
    };

    this.io.emit(SocketEventType.SESSION_ADDED, payload);
    console.log(`[SocketService] Broadcasted session added: ${session.id}`);
  }

  /**
   * 广播手术会话移除（全局）
   */
  broadcastSessionRemoved(sessionId: string): void {
    const payload = {
      type: SocketEventType.SESSION_REMOVED,
      data: { sessionId },
      timestamp: new Date().toISOString(),
    };

    this.io.emit(SocketEventType.SESSION_REMOVED, payload);
    console.log(`[SocketService] Broadcasted session removed: ${sessionId}`);
  }

  /**
   * 广播手术室更新（全局）
   */
  broadcastRoomUpdate(room: OperatingRoom): void {
    const payload = {
      type: SocketEventType.ROOM_UPDATE,
      data: room.toJSON ? room.toJSON() : room,
      timestamp: new Date().toISOString(),
    };

    this.io.emit(SocketEventType.ROOM_UPDATE, payload);
    console.log(`[SocketService] Broadcasted room update: ${room.id}`);
  }

  /**
   * 广播手术室添加（全局）
   */
  broadcastRoomAdded(room: OperatingRoom): void {
    const payload = {
      type: SocketEventType.ROOM_ADDED,
      data: room.toJSON ? room.toJSON() : room,
      timestamp: new Date().toISOString(),
    };

    this.io.emit(SocketEventType.ROOM_ADDED, payload);
    console.log(`[SocketService] Broadcasted room added: ${room.id}`);
  }

  /**
   * 广播手术室移除（全局）
   */
  broadcastRoomRemoved(roomId: string): void {
    const payload = {
      type: SocketEventType.ROOM_REMOVED,
      data: { roomId },
      timestamp: new Date().toISOString(),
    };

    this.io.emit(SocketEventType.ROOM_REMOVED, payload);
    console.log(`[SocketService] Broadcasted room removed: ${roomId}`);
  }

  /**
   * 向特定手术室订阅者广播更新
   */
  broadcastToRoom(roomId: string, event: string, data: unknown): void {
    const payload = {
      roomId,
      data,
      timestamp: new Date().toISOString(),
    };

    // 发送给订阅了该手术室的 socket
    this.io.to(`room:${roomId}`).emit(event, payload);
    console.log(`[SocketService] Broadcasted to room ${roomId}: ${event}`);
  }

  /**
   * 广播统计更新（全局）
   */
  broadcastStats(stats: SurgeryStats): void {
    const payload = {
      type: SocketEventType.STATS_UPDATE,
      data: stats,
      timestamp: new Date().toISOString(),
    };

    this.io.emit(SocketEventType.STATS_UPDATE, payload);
    console.log('[SocketService] Broadcasted stats update');
  }

  /**
   * 发送错误信息给特定 socket
   */
  sendError(socketId: string, message: string): void {
    const socket = this.io.sockets.sockets.get(socketId);
    if (socket) {
      socket.emit(SocketEventType.ERROR, {
        type: SocketEventType.ERROR,
        data: { message },
        timestamp: new Date().toISOString(),
      });
    }
  }

  /**
   * 向特定 socket 发送消息
   */
  sendToSocket(socketId: string, event: string, data: unknown): void {
    const socket = this.io.sockets.sockets.get(socketId);
    if (socket) {
      socket.emit(event, data);
    }
  }

  /**
   * 获取当前连接的 socket 数量
   */
  getConnectedSocketCount(): number {
    return this.io.sockets.sockets.size;
  }

  /**
   * 获取订阅特定手术室的 socket 数量
   */
  getRoomSubscriberCount(roomId: string): number {
    const subs = this.roomSubscriptions.get(roomId);
    return subs ? subs.size : 0;
  }

  /**
   * 获取所有订阅的手术室列表
   */
  getSubscribedRooms(): string[] {
    return Array.from(this.roomSubscriptions.keys());
  }

  /**
   * 关闭服务
   */
  shutdown(): void {
    this.stopHeartbeat();
    this.roomSubscriptions.clear();
    this.socketSubscriptions.clear();
    console.log('[SocketService] SocketService shut down');
  }
}

export default SocketService;
