/**
 * Express + Socket.io API 服务器
 * 提供 REST API 和 WebSocket 实时推送
 */

import express, { Express, Request, Response, NextFunction } from 'express';
import { createServer, Server as HttpServer } from 'http';
import { Server as SocketIOServer, Socket } from 'socket.io';
import { ORRepository } from '../engine/or-repository';
import { createRoomsRouter } from './routes/rooms';
import { createSessionsRouter } from './routes/sessions';
import { createLogsRouter } from './routes/logs';
import { LogProcessor } from '../parser/log-processor';
import { SocketService } from './socket-service';

/**
 * Server 类
 * 手术室指挥中心 API 服务器
 */
export class Server {
  /** Express 应用 */
  private app: Express;
  /** HTTP 服务器 */
  private httpServer: HttpServer;
  /** Socket.io 服务器 */
  private io: SocketIOServer;
  /** SocketService 实例 */
  private socketService: SocketService;
  /** 服务器是否正在运行 */
  private running: boolean;
  /** 监听端口 */
  private port: number;
  /** 手术室数据仓库 */
  private repository: ORRepository;
  /** 日志处理器 */
  private logProcessor: LogProcessor;

  constructor(repository?: ORRepository) {
    this.app = express();
    this.httpServer = createServer(this.app);
    this.io = new SocketIOServer(this.httpServer, {
      cors: {
        origin: '*',
        methods: ['GET', 'POST'],
      },
      pingTimeout: 60000,
      pingInterval: 25000,
    });
    this.socketService = new SocketService(this.io);
    this.running = false;
    this.port = 3000;
    this.repository = repository || new ORRepository();
    this.logProcessor = new LogProcessor();
  }

  /**
   * 获取数据仓库
   */
  getRepository(): ORRepository {
    return this.repository;
  }

  /**
   * 获取 SocketService
   */
  getSocketService(): SocketService {
    return this.socketService;
  }

  /**
   * 获取日志处理器
   */
  getLogProcessor(): LogProcessor {
    return this.logProcessor;
  }

  /**
   * 创建 Express 应用
   */
  createApp(): Express {
    // 解析 JSON 请求体
    this.app.use(express.json());

    // 解析 URL-encoded 请求体
    this.app.use(express.urlencoded({ extended: true }));

    // CORS 中间件
    this.app.use((req: Request, res: Response, next: NextFunction) => {
      res.header('Access-Control-Allow-Origin', '*');
      res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
      res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      if (req.method === 'OPTIONS') {
        res.sendStatus(200);
      } else {
        next();
      }
    });

    // 请求日志中间件
    this.app.use((req: Request, res: Response, next: NextFunction) => {
      const start = Date.now();
      res.on('finish', () => {
        const duration = Date.now() - start;
        console.log(`[${new Date().toISOString()}] ${req.method} ${req.path} - ${res.statusCode} (${duration}ms)`);
      });
      next();
    });

    // 健康检查端点
    this.app.get('/health', (req: Request, res: Response) => {
      res.json({
        status: 'ok',
        timestamp: new Date().toISOString(),
        running: this.running,
      });
    });

    // API 根路径
    this.app.get('/api', (req: Request, res: Response) => {
      res.json({
        name: 'Operating Room Command Center API',
        version: '1.0.0',
        endpoints: {
          rooms: '/api/rooms',
          sessions: '/api/sessions',
          logs: '/api/logs',
          stats: '/api/sessions/stats',
        },
      });
    });

    // 挂载手术室路由
    const roomsRouter = createRoomsRouter({ repository: this.repository });
    this.app.use('/api/rooms', roomsRouter);

    // 挂载手术记录路由
    const sessionsRouter = createSessionsRouter({ repository: this.repository });
    this.app.use('/api/sessions', sessionsRouter);

    // 挂载日志路由
    const logsRouter = createLogsRouter({
      repository: this.repository,
      logProcessor: this.logProcessor,
      socketService: this.socketService,
    });
    this.app.use('/api/logs', logsRouter);

    return this.app;
  }

  /**
   * 配置 Socket.io
   */
  attachSocketIO(): SocketIOServer {
    // 使用 SocketService 初始化 Socket.io 事件处理
    this.socketService.initialize();

    // 服务器端错误处理
    this.io.on('error', (error: Error) => {
      console.error('[Socket.io] Server error:', error);
    });

    return this.io;
  }

  /**
   * 启动 HTTP 服务器
   */
  start(port: number = 3000): Promise<void> {
    return new Promise((resolve, reject) => {
      if (this.running) {
        console.log('[Server] Server is already running');
        resolve();
        return;
      }

      this.port = port;

      // 尝试绑定端口
      this.httpServer.on('error', (error: NodeJS.ErrnoException) => {
        if (error.code === 'EADDRINUSE') {
          console.error(`[Server] Port ${port} is already in use`);
          reject(new Error(`Port ${port} is already in use`));
        } else {
          console.error('[Server] HTTP server error:', error);
          reject(error);
        }
      });

      this.httpServer.listen(port, () => {
        this.running = true;
        console.log(`[Server] Operating Room Command Center API Server started on port ${port}`);
        console.log(`[Server] REST API: http://localhost:${port}/api`);
        console.log(`[Server] WebSocket: ws://localhost:${port}`);
        console.log(`[Server] Health check: http://localhost:${port}/health`);
        resolve();
      });
    });
  }

  /**
   * 优雅关闭服务器
   */
  async shutdown(): Promise<void> {
    console.log('[Server] Shutting down...');

    return new Promise((resolve) => {
      // 标记为关闭
      this.running = false;

      // 关闭 Socket.io 连接
      this.io.close(() => {
        console.log('[Server] Socket.io closed');
      });

      // 关闭 HTTP 服务器
      this.httpServer.close(() => {
        console.log('[Server] HTTP server closed');
        resolve();
      });

      // 设置超时强制关闭
      setTimeout(() => {
        console.log('[Server] Force shutdown after timeout');
        resolve();
      }, 5000);
    });
  }

  /**
   * 获取 Express 应用
   */
  getApp(): Express {
    return this.app;
  }

  /**
   * 获取 Socket.io 服务器
   */
  getIO(): SocketIOServer {
    return this.io;
  }

  /**
   * 获取 HTTP 服务器
   */
  getHttpServer(): HttpServer {
    return this.httpServer;
  }

  /**
   * 检查服务器是否运行
   */
  isRunning(): boolean {
    return this.running;
  }

  /**
   * 获取当前端口
   */
  getPort(): number {
    return this.port;
  }
}

export default Server;
