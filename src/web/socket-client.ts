/**
 * Socket.io 实时数据接收客户端
 * 负责与服务器建立 Socket.io 连接，接收并处理手术室状态变更事件
 */

// Socket.io 全局类型声明
// eslint-disable-next-line @typescript-eslint/no-explicit-any
declare const io: any;

import { SurgerySession, IOperatingRoom } from '../engine/models';
import { SurgeryStats } from '../engine/types';

/**
 * Socket.io 事件类型（客户端视角）
 */
export enum ClientSocketEventType {
  /** 连接成功 */
  CONNECT = 'connect',
  /** 连接错误 */
  CONNECT_ERROR = 'connect_error',
  /** 断开连接 */
  DISCONNECT = 'disconnect',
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
  /** 心跳 */
  HEARTBEAT = 'heartbeat',
  /** 错误 */
  ERROR = 'error',
}

/**
 * Socket 连接状态
 */
export enum ConnectionState {
  /** 断开 */
  DISCONNECTED = 'disconnected',
  /** 连接中 */
  CONNECTING = 'connecting',
  /** 已连接 */
  CONNECTED = 'connected',
  /** 重连中 */
  RECONNECTING = 'reconnecting',
}

/**
 * Socket 客户端配置选项
 */
export interface SocketClientOptions {
  /** 服务器 URL */
  url?: string;
  /** 重连尝试次数（默认 10） */
  reconnectionAttempts?: number;
  /** 重连延迟基数（毫秒，默认 1000） */
  reconnectionDelay?: number;
  /** 重连延迟最大值（毫秒，默认 30000） */
  reconnectionDelayMax?: number;
  /** 心跳间隔（毫秒，默认 30000） */
  heartbeatInterval?: number;
  /** 自动连接（默认 true） */
  autoConnect?: boolean;
}

/**
 * Socket 客户端事件负载类型
 */
export interface SessionUpdatePayload {
  type: string;
  data: SurgerySession;
  timestamp: string;
}

export interface SessionRemovedPayload {
  type: string;
  data: { sessionId: string };
  timestamp: string;
}

export interface RoomUpdatePayload {
  type: string;
  data: IOperatingRoom;
  timestamp: string;
}

export interface RoomRemovedPayload {
  type: string;
  data: { roomId: string };
  timestamp: string;
}

export interface StatsUpdatePayload {
  type: string;
  data: SurgeryStats;
  timestamp: string;
}

export interface HeartbeatPayload {
  timestamp: number;
  connectedSockets: number;
}

/**
 * SocketClient 类
 * 负责与 Socket.io 服务器建立连接，接收并分发手术室状态变更事件
 */
export class SocketClient {
  /** Socket.io socket 实例 */
  private socket: any;
  /** 配置选项 */
  private options: Required<SocketClientOptions>;
  /** 连接状态 */
  private state: ConnectionState;
  /** 重连尝试计数 */
  private reconnectAttempts: number;
  /** 重连定时器 */
  private reconnectTimer: NodeJS.Timeout | null;
  /** 心跳定时器 */
  private heartbeatTimer: NodeJS.Timeout | null;
  /** 订阅回调函数映射 */
  private callbacks: Map<string, Set<Function>>;
  /** 服务器 URL */
  private serverUrl: string;

  /**
   * 构造函数
   * @param options 配置选项
   */
  constructor(options: SocketClientOptions = {}) {
    this.options = {
      url: options.url || 'http://localhost:3000',
      reconnectionAttempts: options.reconnectionAttempts ?? 10,
      reconnectionDelay: options.reconnectionDelay ?? 1000,
      reconnectionDelayMax: options.reconnectionDelayMax ?? 30000,
      heartbeatInterval: options.heartbeatInterval ?? 30000,
      autoConnect: options.autoConnect ?? true,
    };

    this.state = ConnectionState.DISCONNECTED;
    this.reconnectAttempts = 0;
    this.reconnectTimer = null;
    this.heartbeatTimer = null;
    this.callbacks = new Map();
    this.serverUrl = this.options.url;
    this.socket = null;
  }

  /**
   * 连接服务器
   * @param url 服务器 URL（可选，默认使用构造函数中的 URL）
   */
  connect(url?: string): void {
    if (url) {
      this.serverUrl = url;
    }

    if (this.state === ConnectionState.CONNECTED || this.state === ConnectionState.CONNECTING) {
      console.warn('[SocketClient] Already connected or connecting');
      return;
    }

    this.setState(ConnectionState.CONNECTING);
    console.log(`[SocketClient] Connecting to ${this.serverUrl}...`);

    // 建立 Socket.io 连接
    this.socket = io(this.serverUrl, {
      reconnection: true,
      reconnectionAttempts: this.options.reconnectionAttempts,
      reconnectionDelay: this.options.reconnectionDelay,
      reconnectionDelayMax: this.options.reconnectionDelayMax,
      transports: ['websocket', 'polling'],
    });

    this.attachEventHandlers();
  }

  /**
   * 附加 Socket.io 事件处理器
   */
  private attachEventHandlers(): void {
    // 连接成功
    this.socket.on(ClientSocketEventType.CONNECT, () => {
      console.log(`[SocketClient] Connected to ${this.serverUrl}, socket id: ${this.socket.id}`);
      this.setState(ConnectionState.CONNECTED);
      this.reconnectAttempts = 0;
      this.startHeartbeat();
      this.emit('connected', { socketId: this.socket.id });
    });

    // 连接错误
    this.socket.on(ClientSocketEventType.CONNECT_ERROR, (error: Error) => {
      console.error('[SocketClient] Connection error:', error.message);
      this.emit('connect_error', { error: error.message });
    });

    // 断开连接
    this.socket.on(ClientSocketEventType.DISCONNECT, (reason: string) => {
      console.log(`[SocketClient] Disconnected: ${reason}`);
      this.setState(ConnectionState.DISCONNECTED);
      this.stopHeartbeat();
      this.emit('disconnected', { reason });
    });

    // 重连尝试
    this.socket.on('reconnect_attempt', (attemptNumber: number) => {
      console.log(`[SocketClient] Reconnect attempt #${attemptNumber}`);
      this.reconnectAttempts = attemptNumber;
      this.setState(ConnectionState.RECONNECTING);
    });

    // 重连失败
    this.socket.on('reconnect_failed', () => {
      console.error('[SocketClient] Reconnect failed after maximum attempts');
      this.setState(ConnectionState.DISCONNECTED);
      this.emit('reconnect_failed', {});
    });

    // 手术会话更新
    this.socket.on(ClientSocketEventType.SESSION_UPDATE, (payload: SessionUpdatePayload) => {
      console.log('[SocketClient] Session update:', payload.data?.id);
      const session = this.deserializeSession(payload.data);
      this.emit(ClientSocketEventType.SESSION_UPDATE, session);
    });

    // 手术会话添加
    this.socket.on(ClientSocketEventType.SESSION_ADDED, (payload: SessionUpdatePayload) => {
      console.log('[SocketClient] Session added:', payload.data?.id);
      const session = this.deserializeSession(payload.data);
      this.emit(ClientSocketEventType.SESSION_ADDED, session);
    });

    // 手术会话移除
    this.socket.on(ClientSocketEventType.SESSION_REMOVED, (payload: SessionRemovedPayload) => {
      console.log('[SocketClient] Session removed:', payload.data?.sessionId);
      this.emit(ClientSocketEventType.SESSION_REMOVED, payload.data?.sessionId);
    });

    // 手术室更新
    this.socket.on(ClientSocketEventType.ROOM_UPDATE, (payload: RoomUpdatePayload) => {
      console.log('[SocketClient] Room update:', payload.data?.id);
      this.emit(ClientSocketEventType.ROOM_UPDATE, payload.data);
    });

    // 手术室添加
    this.socket.on(ClientSocketEventType.ROOM_ADDED, (payload: RoomUpdatePayload) => {
      console.log('[SocketClient] Room added:', payload.data?.id);
      this.emit(ClientSocketEventType.ROOM_ADDED, payload.data);
    });

    // 手术室移除
    this.socket.on(ClientSocketEventType.ROOM_REMOVED, (payload: RoomRemovedPayload) => {
      console.log('[SocketClient] Room removed:', payload.data?.roomId);
      this.emit(ClientSocketEventType.ROOM_REMOVED, payload.data?.roomId);
    });

    // 统计更新
    this.socket.on(ClientSocketEventType.STATS_UPDATE, (payload: StatsUpdatePayload) => {
      console.log('[SocketClient] Stats update');
      this.emit(ClientSocketEventType.STATS_UPDATE, payload.data);
    });

    // 心跳
    this.socket.on(ClientSocketEventType.HEARTBEAT, (payload: HeartbeatPayload) => {
      // 心跳仅用于保持连接活跃，不做额外处理
      this.emit(ClientSocketEventType.HEARTBEAT, payload);
    });

    // 错误
    this.socket.on(ClientSocketEventType.ERROR, (payload: { message: string }) => {
      console.error('[SocketClient] Server error:', payload.message);
      this.emit(ClientSocketEventType.ERROR, payload);
    });
  }

  /**
   * 反序列化手术会话（转换日期字符串为 Date 对象）
   */
  private deserializeSession(data: SurgerySession): SurgerySession {
    return {
      ...data,
      scheduledStartTime: new Date(data.scheduledStartTime),
      actualStartTime: data.actualStartTime ? new Date(data.actualStartTime) : undefined,
      endTime: data.endTime ? new Date(data.endTime) : undefined,
      createdAt: new Date(data.createdAt),
      updatedAt: new Date(data.updatedAt),
      statusHistory: data.statusHistory.map((entry: any) => ({
        ...entry,
        timestamp: new Date(entry.timestamp),
      })),
      events: data.events.map((event: any) => ({
        ...event,
        timestamp: new Date(event.timestamp),
      })),
    };
  }

  /**
   * 断开连接
   */
  disconnect(): void {
    this.stopHeartbeat();
    this.clearReconnectTimer();

    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }

    this.setState(ConnectionState.DISCONNECTED);
    console.log('[SocketClient] Disconnected manually');
  }

  /**
   * 订阅手术会话更新
   * @param callback 回调函数，接收 SurgerySession
   */
  onSessionUpdate(callback: (session: SurgerySession) => void): void {
    this.addCallback(ClientSocketEventType.SESSION_UPDATE, callback);
  }

  /**
   * 订阅手术会话添加
   * @param callback 回调函数，接收 SurgerySession
   */
  onSessionAdded(callback: (session: SurgerySession) => void): void {
    this.addCallback(ClientSocketEventType.SESSION_ADDED, callback);
  }

  /**
   * 订阅手术会话移除
   * @param callback 回调函数，接收 sessionId: string
   */
  onSessionRemoved(callback: (sessionId: string) => void): void {
    this.addCallback(ClientSocketEventType.SESSION_REMOVED, callback);
  }

  /**
   * 订阅手术室更新
   * @param callback 回调函数，接收 IOperatingRoom
   */
  onRoomUpdate(callback: (room: IOperatingRoom) => void): void {
    this.addCallback(ClientSocketEventType.ROOM_UPDATE, callback);
  }

  /**
   * 订阅手术室添加
   * @param callback 回调函数，接收 IOperatingRoom
   */
  onRoomAdded(callback: (room: IOperatingRoom) => void): void {
    this.addCallback(ClientSocketEventType.ROOM_ADDED, callback);
  }

  /**
   * 订阅手术室移除
   * @param callback 回调函数，接收 roomId: string
   */
  onRoomRemoved(callback: (roomId: string) => void): void {
    this.addCallback(ClientSocketEventType.ROOM_REMOVED, callback);
  }

  /**
   * 订阅统计更新
   * @param callback 回调函数，接收 SurgeryStats
   */
  onStatsUpdate(callback: (stats: SurgeryStats) => void): void {
    this.addCallback(ClientSocketEventType.STATS_UPDATE, callback);
  }

  /**
   * 订阅连接状态变更
   * @param callback 回调函数，接收 { state: ConnectionState, socketId?: string }
   */
  onConnectionChange(callback: (info: { state: ConnectionState; socketId?: string }) => void): void {
    this.addCallback('connection_change', callback);
  }

  /**
   * 订阅心跳
   * @param callback 回调函数，接收 HeartbeatPayload
   */
  onHeartbeat(callback: (payload: HeartbeatPayload) => void): void {
    this.addCallback(ClientSocketEventType.HEARTBEAT, callback);
  }

  /**
   * 订阅错误
   * @param callback 回调函数，接收 { message: string }
   */
  onError(callback: (error: { message: string }) => void): void {
    this.addCallback(ClientSocketEventType.ERROR, callback);
  }

  /**
   * 取消订阅手术会话更新
   * @param callback 要移除的回调函数
   */
  offSessionUpdate(callback: (session: SurgerySession) => void): void {
    this.removeCallback(ClientSocketEventType.SESSION_UPDATE, callback);
  }

  /**
   * 取消订阅手术会话添加
   * @param callback 要移除的回调函数
   */
  offSessionAdded(callback: (session: SurgerySession) => void): void {
    this.removeCallback(ClientSocketEventType.SESSION_ADDED, callback);
  }

  /**
   * 取消订阅手术会话移除
   * @param callback 要移除的回调函数
   */
  offSessionRemoved(callback: (sessionId: string) => void): void {
    this.removeCallback(ClientSocketEventType.SESSION_REMOVED, callback);
  }

  /**
   * 取消订阅手术室更新
   * @param callback 要移除的回调函数
   */
  offRoomUpdate(callback: (room: IOperatingRoom) => void): void {
    this.removeCallback(ClientSocketEventType.ROOM_UPDATE, callback);
  }

  /**
   * 取消订阅手术室添加
   * @param callback 要移除的回调函数
   */
  offRoomAdded(callback: (room: IOperatingRoom) => void): void {
    this.removeCallback(ClientSocketEventType.ROOM_ADDED, callback);
  }

  /**
   * 取消订阅手术室移除
   * @param callback 要移除的回调函数
   */
  offRoomRemoved(callback: (roomId: string) => void): void {
    this.removeCallback(ClientSocketEventType.ROOM_REMOVED, callback);
  }

  /**
   * 取消订阅统计更新
   * @param callback 要移除的回调函数
   */
  offStatsUpdate(callback: (stats: SurgeryStats) => void): void {
    this.removeCallback(ClientSocketEventType.STATS_UPDATE, callback);
  }

  /**
   * 添加回调函数
   */
  private addCallback(event: string, callback: Function): void {
    if (!this.callbacks.has(event)) {
      this.callbacks.set(event, new Set());
    }
    this.callbacks.get(event)!.add(callback);
  }

  /**
   * 移除回调函数
   */
  private removeCallback(event: string, callback: Function): void {
    const callbacks = this.callbacks.get(event);
    if (callbacks) {
      callbacks.delete(callback);
    }
  }

  /**
   * 触发事件
   */
  private emit(event: string, data?: any): void {
    const callbacks = this.callbacks.get(event);
    if (callbacks) {
      callbacks.forEach(callback => {
        try {
          callback(data);
        } catch (error) {
          console.error(`[SocketClient] Error in callback for event ${event}:`, error);
        }
      });
    }
  }

  /**
   * 设置连接状态
   */
  private setState(state: ConnectionState): void {
    if (this.state !== state) {
      this.state = state;
      this.emit('connection_change', { state, socketId: this.socket?.id });
    }
  }

  /**
   * 启动心跳
   */
  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.heartbeatTimer = setInterval(() => {
      if (this.socket && this.state === ConnectionState.CONNECTED) {
        this.socket.emit('ping');
      }
    }, this.options.heartbeatInterval);
  }

  /**
   * 停止心跳
   */
  private stopHeartbeat(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  /**
   * 清除重连定时器
   */
  private clearReconnectTimer(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  /**
   * 订阅特定手术室
   * @param roomId 手术室ID
   */
  subscribeRoom(roomId: string): void {
    if (this.socket && this.state === ConnectionState.CONNECTED) {
      this.socket.emit('room-subscribe', roomId);
      console.log(`[SocketClient] Subscribed to room: ${roomId}`);
    }
  }

  /**
   * 取消订阅特定手术室
   * @param roomId 手术室ID
   */
  unsubscribeRoom(roomId: string): void {
    if (this.socket && this.state === ConnectionState.CONNECTED) {
      this.socket.emit('room-unsubscribe', roomId);
      console.log(`[SocketClient] Unsubscribed from room: ${roomId}`);
    }
  }

  /**
   * 获取当前连接状态
   */
  getState(): ConnectionState {
    return this.state;
  }

  /**
   * 检查是否已连接
   */
  isConnected(): boolean {
    return this.state === ConnectionState.CONNECTED;
  }

  /**
   * 获取 socket ID
   */
  getSocketId(): string | undefined {
    return this.socket?.id;
  }

  /**
   * 获取重连尝试次数
   */
  getReconnectAttempts(): number {
    return this.reconnectAttempts;
  }

  /**
   * 销毁客户端实例
   */
  destroy(): void {
    this.disconnect();
    this.callbacks.clear();
    console.log('[SocketClient] Destroyed');
  }
}

export default SocketClient;
