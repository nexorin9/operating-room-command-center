/**
 * 手术室引擎模块
 * 导出所有核心状态、状态机和数据模型
 */
export {
  SurgeryStatus,
  SurgeryStatusText,
  SurgeryStatusColor,
} from './surgery-state';

export {
  StateMachine,
  stateMachine,
} from './state-machine';

// 导出数据模型（使用 export type 导出接口）
export type {
  SurgerySession,
  SurgeryEvent,
  PatientInfo,
  SurgeryInfo,
  StatusHistoryEntry,
  IOperatingRoom,
} from './models';

export {
  OperatingRoom,
  OperatingRoomStatus,
  OperatingRoomStatusText,
  OperatingRoomStatusColor,
  SurgerySessionImpl,
} from './models';

export type { SurgeryEventType } from './models';

// 导出类型别名
export type {
  RoomFilterOptions,
  SessionFilterOptions,
  SurgeryStats,
  RoomUtilizationStats,
  EventCallback,
  SessionStatusChangedEvent,
} from './types';

export { EngineEventType } from './types';

export { ORRepository } from './or-repository';
