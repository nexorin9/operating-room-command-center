/**
 * 全屏控制模块
 * 提供全屏模式切换功能和 F11 快捷键监听
 */

/**
 * 全屏状态变化事件负载
 */
export interface FullscreenChangePayload {
  /** 是否进入全屏 */
  isFullscreen: boolean;
  /** 触发全屏的元素 */
  element?: Element;
}

/**
 * 全屏错误事件负载
 */
export interface FullscreenErrorPayload {
  /** 错误信息 */
  message: string;
}

/**
 * FullscreenController 类
 * 管理全屏模式的进入和退出
 */
export class FullscreenController {
  /** 回调函数映射 */
  private callbacks: Map<string, Set<Function>>;
  /** F11 快捷键处理器 */
  private f11Handler: (e: KeyboardEvent) => void;
  /** 当前是否处于全屏状态 */
  private _isFullscreen: boolean;

  /**
   * 构造函数
   */
  constructor() {
    this.callbacks = new Map();
    this._isFullscreen = false;
    this.f11Handler = this.handleF11Keydown.bind(this);
    this.init();
  }

  /**
   * 初始化全屏控制器
   */
  private init(): void {
    // 监听文档全屏状态变化
    document.addEventListener('fullscreenchange', this.handleFullscreenChange.bind(this));
    document.addEventListener('webkitfullscreenchange', this.handleFullscreenChange.bind(this));
    document.addEventListener('mozfullscreenchange', this.handleFullscreenChange.bind(this));
    document.addEventListener('MSFullscreenChange', this.handleFullscreenChange.bind(this));

    // 监听全屏错误
    document.addEventListener('fullscreenerror', this.handleFullscreenError.bind(this));
    document.addEventListener('webkitfullscreenerror', this.handleFullscreenError.bind(this));
    document.addEventListener('mozfullscreenerror', this.handleFullscreenError.bind(this));
    document.addEventListener('MSFullscreenError', this.handleFullscreenError.bind(this));

    // 监听 F11 快捷键
    document.addEventListener('keydown', this.f11Handler);
  }

  /**
   * 处理 F11 快捷键
   */
  private handleF11Keydown(e: KeyboardEvent): void {
    if (e.key === 'F11') {
      e.preventDefault();
      if (this._isFullscreen) {
        this.exitFullscreen();
      } else {
        this.requestFullscreen();
      }
    }
  }

  /**
   * 处理全屏状态变化
   */
  private handleFullscreenChange(): void {
    const isNowFullscreen = this.isElementFullscreen();
    if (this._isFullscreen !== isNowFullscreen) {
      this._isFullscreen = isNowFullscreen;
      this.emit('change', { isFullscreen: isNowFullscreen } as FullscreenChangePayload);
    }
  }

  /**
   * 处理全屏错误
   */
  private handleFullscreenError(e: Event): void {
    console.error('[FullscreenController] Fullscreen error:', e);
    this.emit('error', { message: '全屏切换失败' } as FullscreenErrorPayload);
  }

  /**
   * 检查元素是否处于全屏状态
   */
  private isElementFullscreen(): boolean {
    return !!(
      document.fullscreenElement ||
      (document as any).webkitFullscreenElement ||
      (document as any).mozFullScreenElement ||
      (document as any).msFullscreenElement
    );
  }

  /**
   * 请求进入全屏模式
   * @param element 要全屏的元素，默认为 document.documentElement
   */
  requestFullscreen(element?: Element): void {
    const target = element || document.documentElement;

    try {
      if (target.requestFullscreen) {
        target.requestFullscreen();
      } else if ((target as any).webkitRequestFullscreen) {
        (target as any).webkitRequestFullscreen();
      } else if ((target as any).mozRequestFullScreen) {
        (target as any).mozRequestFullScreen();
      } else if ((target as any).msRequestFullscreen) {
        (target as any).msRequestFullscreen();
      } else {
        console.warn('[FullscreenController] 当前浏览器不支持全屏 API');
        this.emit('error', { message: '当前浏览器不支持全屏' } as FullscreenErrorPayload);
      }
    } catch (error) {
      console.error('[FullscreenController] requestFullscreen error:', error);
      this.emit('error', { message: '全屏切换失败' } as FullscreenErrorPayload);
    }
  }

  /**
   * 退出全屏模式
   */
  exitFullscreen(): void {
    try {
      if (document.exitFullscreen) {
        document.exitFullscreen();
      } else if ((document as any).webkitExitFullscreen) {
        (document as any).webkitExitFullscreen();
      } else if ((document as any).mozCancelFullScreen) {
        (document as any).mozCancelFullScreen();
      } else if ((document as any).msExitFullscreen) {
        (document as any).msExitFullscreen();
      }
    } catch (error) {
      console.error('[FullscreenController] exitFullscreen error:', error);
      this.emit('error', { message: '退出全屏失败' } as FullscreenErrorPayload);
    }
  }

  /**
   * 切换全屏模式
   */
  toggle(): void {
    if (this._isFullscreen) {
      this.exitFullscreen();
    } else {
      this.requestFullscreen();
    }
  }

  /**
   * 添加事件回调
   */
  private addCallback(event: string, callback: Function): void {
    if (!this.callbacks.has(event)) {
      this.callbacks.set(event, new Set());
    }
    this.callbacks.get(event)!.add(callback);
  }

  /**
   * 移除事件回调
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
          console.error(`[FullscreenController] Error in callback for event ${event}:`, error);
        }
      });
    }
  }

  /**
   * 订阅全屏状态变化
   * @param callback 回调函数
   */
  onChange(callback: (payload: FullscreenChangePayload) => void): void {
    this.addCallback('change', callback);
  }

  /**
   * 取消订阅全屏状态变化
   * @param callback 回调函数
   */
  offChange(callback: (payload: FullscreenChangePayload) => void): void {
    this.removeCallback('change', callback);
  }

  /**
   * 订阅全屏错误
   * @param callback 回调函数
   */
  onError(callback: (payload: FullscreenErrorPayload) => void): void {
    this.addCallback('error', callback);
  }

  /**
   * 取消订阅全屏错误
   * @param callback 回调函数
   */
  offError(callback: (payload: FullscreenErrorPayload) => void): void {
    this.removeCallback('error', callback);
  }

  /**
   * 获取当前全屏状态
   */
  get isFullscreen(): boolean {
    return this._isFullscreen;
  }

  /**
   * 获取当前全屏元素
   */
  get fullscreenElement(): Element | null {
    return (
      document.fullscreenElement ||
      (document as any).webkitFullscreenElement ||
      (document as any).mozFullScreenElement ||
      (document as any).msFullscreenElement ||
      null
    );
  }

  /**
   * 检查浏览器是否支持全屏 API
   */
  get isSupported(): boolean {
    return !!(
      document.documentElement.requestFullscreen ||
      (document.documentElement as any).webkitRequestFullscreen ||
      (document.documentElement as any).mozRequestFullScreen ||
      (document.documentElement as any).msRequestFullscreen
    );
  }

  /**
   * 销毁控制器，移除所有事件监听
   */
  destroy(): void {
    document.removeEventListener('keydown', this.f11Handler);
    document.removeEventListener('fullscreenchange', this.handleFullscreenChange.bind(this));
    document.removeEventListener('webkitfullscreenchange', this.handleFullscreenChange.bind(this));
    document.removeEventListener('mozfullscreenchange', this.handleFullscreenChange.bind(this));
    document.removeEventListener('MSFullscreenChange', this.handleFullscreenChange.bind(this));
    this.callbacks.clear();
  }
}

// 导出单例
export const fullscreenController = new FullscreenController();

export default FullscreenController;