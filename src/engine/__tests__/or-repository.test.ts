/**
 * ORRepository 单元测试
 */

import { SurgeryStatus } from '../surgery-state';
import {
  ORRepository,
} from '../or-repository';
import {
  OperatingRoom,
  OperatingRoomStatus,
  SurgerySessionImpl,
  PatientInfo,
  SurgeryInfo,
  StatusHistoryEntry,
  SurgeryEvent,
} from '../models';
import { EngineEventType } from '../types';

function createMockPatient(id: string = 'P001'): PatientInfo {
  return {
    id,
    name: '测试患者',
    gender: 'MALE',
    age: 45,
    bedNumber: 'ICU-01',
    admissionDate: new Date('2026-04-10'),
    diagnosis: '急性阑尾炎',
  };
}

function createMockSurgery(id: string = 'S001'): SurgeryInfo {
  return {
    id,
    name: '腹腔镜阑尾切除术',
    surgeryType: '腹腔镜',
    surgeonId: 'DOC001',
    surgeonName: '张医生',
    anesthesiologistId: 'ANES001',
    anesthesiologistName: '李麻醉师',
    surgeryLevel: 2,
    estimatedDuration: 90,
    incisionGrade: 'II',
  };
}

function createMockSession(
  id: string = 'SS001',
  roomId: string = 'OR1',
  status: SurgeryStatus = SurgeryStatus.SCHEDULED
): SurgerySessionImpl {
  const patient = createMockPatient(`P_${id}`);
  const surgery = createMockSurgery(`S_${id}`);
  const statusHistory: StatusHistoryEntry[] = [{
    status,
    timestamp: new Date(),
    operator: 'system',
  }];
  const events: SurgeryEvent[] = [];

  return new SurgerySessionImpl({
    id,
    roomId,
    patient,
    surgery,
    status,
    scheduledStartTime: new Date(),
    statusHistory,
    events,
    createdAt: new Date(),
    updatedAt: new Date(),
    isEmergency: false,
  });
}

function createMockRoom(id: string = 'OR1', name: string = '1号手术室'): OperatingRoom {
  return new OperatingRoom({
    id,
    name,
    roomNumber: '101',
    location: '门诊楼3层',
    roomType: '综合',
    status: OperatingRoomStatus.IDLE,
    capacity: 1,
  });
}

describe('ORRepository', () => {
  let repo: ORRepository;

  beforeEach(() => {
    repo = new ORRepository();
  });

  describe('手术室操作', () => {
    test('addRoom - 添加手术室', () => {
      const room = createMockRoom();
      repo.addRoom(room);
      expect(repo.getRoomCount()).toBe(1);
      expect(repo.getRoom('OR1')).toBeDefined();
    });

    test('addRoom - 添加重复手术室抛出异常', () => {
      const room = createMockRoom();
      repo.addRoom(room);
      expect(() => repo.addRoom(room)).toThrow('手术室 OR1 已存在');
    });

    test('removeRoom - 移除手术室', () => {
      const room = createMockRoom();
      repo.addRoom(room);
      expect(repo.removeRoom('OR1')).toBe(true);
      expect(repo.getRoomCount()).toBe(0);
    });

    test('removeRoom - 移除不存在的手术室返回false', () => {
      expect(repo.removeRoom('NOTEXIST')).toBe(false);
    });

    test('getRoom - 获取不存在的手术室返回undefined', () => {
      expect(repo.getRoom('NOTEXIST')).toBeUndefined();
    });

    test('getAllRooms - 获取所有手术室', () => {
      repo.addRooms([createMockRoom('OR1'), createMockRoom('OR2')]);
      const rooms = repo.getAllRooms();
      expect(rooms).toHaveLength(2);
    });
  });

  describe('手术会话操作', () => {
    test('addSession - 添加手术会话', () => {
      const room = createMockRoom();
      repo.addRoom(room);
      const session = createMockSession();
      repo.addSession(session);
      expect(repo.getSessionCount()).toBe(1);
    });

    test('addSession - 手术室状态自动更新为使用中', () => {
      const room = createMockRoom();
      repo.addRoom(room);
      const session = createMockSession('SS001', 'OR1');
      repo.addSession(session);
      expect(repo.getRoom('OR1')!.status).toBe(OperatingRoomStatus.IN_USE);
      expect(repo.getRoom('OR1')!.currentSessionId).toBe('SS001');
    });

    test('getSessionsByStatus - 按状态查询', () => {
      const room = createMockRoom();
      repo.addRoom(room);
      repo.addSession(createMockSession('SS001', 'OR1', SurgeryStatus.SCHEDULED));
      repo.addSession(createMockSession('SS002', 'OR1', SurgeryStatus.SURGERY_IN_PROGRESS));

      const scheduled = repo.getSessionsByStatus(SurgeryStatus.SCHEDULED);
      expect(scheduled).toHaveLength(1);
      expect(scheduled[0].id).toBe('SS001');

      const inProgress = repo.getSessionsByStatus(SurgeryStatus.SURGERY_IN_PROGRESS);
      expect(inProgress).toHaveLength(1);
      expect(inProgress[0].id).toBe('SS002');
    });

    test('getSessionsByRoom - 按手术室查询', () => {
      const room1 = createMockRoom('OR1');
      const room2 = createMockRoom('OR2');
      repo.addRooms([room1, room2]);
      repo.addSession(createMockSession('SS001', 'OR1'));
      repo.addSession(createMockSession('SS002', 'OR2'));
      repo.addSession(createMockSession('SS003', 'OR1'));

      const or1Sessions = repo.getSessionsByRoom('OR1');
      expect(or1Sessions).toHaveLength(2);
    });

    test('removeSession - 移除手术会话', () => {
      const room = createMockRoom();
      repo.addRoom(room);
      const session = createMockSession();
      repo.addSession(session);
      expect(repo.removeSession('SS001')).toBe(true);
      expect(repo.getSessionCount()).toBe(0);
    });
  });

  describe('状态更新操作', () => {
    test('updateSessionStatus - 正常状态转换', () => {
      const room = createMockRoom();
      repo.addRoom(room);
      const session = createMockSession('SS001', 'OR1', SurgeryStatus.SCHEDULED);
      repo.addSession(session);

      const result = repo.updateSessionStatus('OR1', 'SS001', SurgeryStatus.PATIENT_IN);
      expect(result).toBe(true);
      expect(repo.getSession('SS001')!.status).toBe(SurgeryStatus.PATIENT_IN);
    });

    test('updateSessionStatus - 非法状态转换抛出异常', () => {
      const room = createMockRoom();
      repo.addRoom(room);
      const session = createMockSession('SS001', 'OR1', SurgeryStatus.SCHEDULED);
      repo.addSession(session);

      expect(() => {
        repo.updateSessionStatus('OR1', 'SS001', SurgeryStatus.SURGERY_IN_PROGRESS);
      }).toThrow('状态转换不合法');
    });

    test('updateSessionStatus - PATIENT_OUT时手术室变为清洁中', () => {
      const room = createMockRoom();
      repo.addRoom(room);
      const session = createMockSession('SS001', 'OR1', SurgeryStatus.SCHEDULED);
      repo.addSession(session);

      // 完整流程到结束
      repo.updateSessionStatus('OR1', 'SS001', SurgeryStatus.PATIENT_IN);
      repo.updateSessionStatus('OR1', 'SS001', SurgeryStatus.ANESTHESIA_INDUCING);
      repo.updateSessionStatus('OR1', 'SS001', SurgeryStatus.SURGERY_IN_PROGRESS);
      repo.updateSessionStatus('OR1', 'SS001', SurgeryStatus.SURGERY_ENDED);
      repo.updateSessionStatus('OR1', 'SS001', SurgeryStatus.ANESTHESIA_RECOVERING);
      repo.updateSessionStatus('OR1', 'SS001', SurgeryStatus.PATIENT_OUT);

      expect(repo.getSession('SS001')!.status).toBe(SurgeryStatus.PATIENT_OUT);
      expect(repo.getRoom('OR1')!.status).toBe(OperatingRoomStatus.CLEANING);
      expect(repo.getRoom('OR1')!.currentSessionId).toBeUndefined();
    });
  });

  describe('查询操作', () => {
    test('getActiveSessions - 获取活跃会话', () => {
      const room = createMockRoom();
      repo.addRoom(room);
      repo.addSession(createMockSession('SS001', 'OR1', SurgeryStatus.SCHEDULED));
      repo.addSession(createMockSession('SS002', 'OR1', SurgeryStatus.SURGERY_IN_PROGRESS));
      repo.addSession(createMockSession('SS003', 'OR1', SurgeryStatus.PATIENT_OUT));

      const active = repo.getActiveSessions();
      expect(active).toHaveLength(1);
      expect(active[0].id).toBe('SS002');
    });

    test('getSessionsByFilter - 多条件过滤', () => {
      const room = createMockRoom();
      repo.addRoom(room);
      repo.addSession(createMockSession('SS001', 'OR1', SurgeryStatus.SCHEDULED));
      repo.addSession(createMockSession('SS002', 'OR1', SurgeryStatus.SURGERY_IN_PROGRESS));

      const filtered = repo.getSessionsByFilter({
        roomId: 'OR1',
        status: SurgeryStatus.SCHEDULED,
      });
      expect(filtered).toHaveLength(1);
      expect(filtered[0].id).toBe('SS001');
    });
  });

  describe('统计操作', () => {
    test('getStats - 统计信息', () => {
      const room = createMockRoom();
      repo.addRoom(room);
      repo.addSession(createMockSession('SS001', 'OR1', SurgeryStatus.SCHEDULED));
      repo.addSession(createMockSession('SS002', 'OR1', SurgeryStatus.SURGERY_IN_PROGRESS));

      const stats = repo.getStats();
      expect(stats.total).toBe(2);
      expect(stats.byStatus[SurgeryStatus.SCHEDULED]).toBe(1);
      expect(stats.byStatus[SurgeryStatus.SURGERY_IN_PROGRESS]).toBe(1);
    });

    test('getRoomUtilization - 手术室利用率', () => {
      repo.addRoom(createMockRoom('OR1'));
      repo.addRoom(createMockRoom('OR2'));

      const utilization = repo.getRoomUtilization();
      expect(utilization).toHaveLength(2);
      expect(utilization[0].roomId).toBe('OR1');
      expect(utilization[0].utilizationRate).toBe(0);
    });
  });

  describe('事件订阅', () => {
    test('on - 订阅事件并触发', () => {
      const room = createMockRoom();
      const events: string[] = [];

      repo.on(EngineEventType.ROOM_ADDED, () => {
        events.push('room:added');
      });

      repo.addRoom(room);
      expect(events).toContain('room:added');
    });

    test('on - 返回取消订阅函数', () => {
      const room = createMockRoom();
      const events: string[] = [];

      const unsubscribe = repo.on(EngineEventType.ROOM_ADDED, () => {
        events.push('room:added');
      });

      repo.addRoom(room);
      expect(events).toHaveLength(1);

      unsubscribe();
      repo.addRoom(createMockRoom('OR2'));
      expect(events).toHaveLength(1); // 不再触发
    });

    test('off - 取消订阅', () => {
      const room = createMockRoom();
      const handler = () => {};
      repo.on(EngineEventType.ROOM_ADDED, handler);
      repo.off(EngineEventType.ROOM_ADDED, handler);
      repo.addRoom(room); // 不应抛出
    });

    test('SESSION_STATUS_CHANGED - 状态变更事件', () => {
      const room = createMockRoom();
      repo.addRoom(room);
      const session = createMockSession('SS001', 'OR1', SurgeryStatus.SCHEDULED);
      repo.addSession(session);

      let changedEvent: any;
      repo.on(EngineEventType.SESSION_STATUS_CHANGED, (e) => {
        changedEvent = e;
      });

      repo.updateSessionStatus('OR1', 'SS001', SurgeryStatus.PATIENT_IN);

      expect(changedEvent).toBeDefined();
      expect(changedEvent.oldStatus).toBe(SurgeryStatus.SCHEDULED);
      expect(changedEvent.newStatus).toBe(SurgeryStatus.PATIENT_IN);
      expect(changedEvent.sessionId).toBe('SS001');
    });
  });

  describe('批量操作', () => {
    test('addRooms - 批量添加手术室', () => {
      repo.addRooms([createMockRoom('OR1'), createMockRoom('OR2')]);
      expect(repo.getRoomCount()).toBe(2);
    });

    test('addSessions - 批量添加会话', () => {
      const room = createMockRoom();
      repo.addRoom(room);
      repo.addSessions([
        createMockSession('SS001', 'OR1'),
        createMockSession('SS002', 'OR1'),
      ]);
      expect(repo.getSessionCount()).toBe(2);
    });

    test('clear - 清空所有数据', () => {
      const room = createMockRoom();
      repo.addRoom(room);
      repo.addSession(createMockSession());
      repo.clear();
      expect(repo.getRoomCount()).toBe(0);
      expect(repo.getSessionCount()).toBe(0);
    });
  });
});
