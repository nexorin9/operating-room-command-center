import { ORRepository } from './or-repository';
import { StateMachine } from './state-machine';
import { SurgeryStatus } from './surgery-state';
import {
  OperatingRoom,
  OperatingRoomStatus,
  SurgerySessionImpl,
  PatientInfo,
  SurgeryInfo,
} from './models';
import { EngineEventType } from './types';

describe('ORRepository 手术室状态仓库', () => {
  let repository: ORRepository;
  let stateMachine: StateMachine;

  // 辅助函数：创建测试用手术室
  function createTestRoom(
    id: string = 'OR-001',
    name: string = '1号手术室'
  ): OperatingRoom {
    return new OperatingRoom({
      id,
      name,
      roomNumber: '001',
      status: OperatingRoomStatus.IDLE,
      capacity: 1,
    });
  }

  // 辅助函数：创建测试用手术会话
  function createTestSession(
    id: string = 'session-001',
    roomId: string = 'OR-001',
    status: SurgeryStatus = SurgeryStatus.SCHEDULED
  ): SurgerySessionImpl {
    const patient: PatientInfo = {
      id: 'patient-001',
      name: '张三',
      gender: 'MALE',
      age: 45,
      bedNumber: 'A101',
    };

    const surgery: SurgeryInfo = {
      id: 'surgery-001',
      name: '腹腔镜胆囊切除术',
      surgeryType: '腹腔镜',
      surgeonId: 'surgeon-001',
      surgeonName: '李医生',
      anesthesiologistId: 'anes-001',
      anesthesiologistName: '王医生',
      estimatedDuration: 120,
    };

    return new SurgerySessionImpl({
      id,
      roomId,
      patient,
      surgery,
      status,
      scheduledStartTime: new Date(),
      statusHistory: [{ status, timestamp: new Date() }],
      events: [],
      createdAt: new Date(),
      updatedAt: new Date(),
      isEmergency: false,
    });
  }

  beforeEach(() => {
    stateMachine = new StateMachine();
    repository = new ORRepository(stateMachine);
  });

  describe('手术室操作', () => {
    it('addRoom 应该成功添加手术室', () => {
      const room = createTestRoom();
      repository.addRoom(room);
      expect(repository.getRoom('OR-001')).toBe(room);
    });

    it('addRoom 对已存在的手术室应抛出错误', () => {
      const room = createTestRoom();
      repository.addRoom(room);
      expect(() => repository.addRoom(room)).toThrow(`手术室 ${room.id} 已存在`);
    });

    it('removeRoom 应该成功移除手术室', () => {
      const room = createTestRoom();
      repository.addRoom(room);
      expect(repository.removeRoom('OR-001')).toBe(true);
      expect(repository.getRoom('OR-001')).toBeUndefined();
    });

    it('removeRoom 对不存在的手术室应返回 false', () => {
      expect(repository.removeRoom('NON-EXISTENT')).toBe(false);
    });

    it('getRoom 对不存在的手术室应返回 undefined', () => {
      expect(repository.getRoom('NON-EXISTENT')).toBeUndefined();
    });

    it('getAllRooms 应该返回所有手术室', () => {
      repository.addRoom(createTestRoom('OR-001', '1号手术室'));
      repository.addRoom(createTestRoom('OR-002', '2号手术室'));
      const rooms = repository.getAllRooms();
      expect(rooms).toHaveLength(2);
    });

    it('getRoomCount 应该返回手术室数量', () => {
      expect(repository.getRoomCount()).toBe(0);
      repository.addRoom(createTestRoom());
      expect(repository.getRoomCount()).toBe(1);
      repository.addRoom(createTestRoom('OR-002'));
      expect(repository.getRoomCount()).toBe(2);
    });
  });

  describe('手术会话操作', () => {
    beforeEach(() => {
      repository.addRoom(createTestRoom());
    });

    it('addSession 应该成功添加手术会话', () => {
      const session = createTestSession();
      repository.addSession(session);
      expect(repository.getSession('session-001')).toBeDefined();
    });

    it('addSession 对已存在的会话应抛出错误', () => {
      const session = createTestSession();
      repository.addSession(session);
      expect(() => repository.addSession(session)).toThrow(`手术会话 ${session.id} 已存在`);
    });

    it('removeSession 应该成功移除手术会话', () => {
      const session = createTestSession();
      repository.addSession(session);
      expect(repository.removeSession('session-001')).toBe(true);
      expect(repository.getSession('session-001')).toBeUndefined();
    });

    it('removeSession 对不存在的会话应返回 false', () => {
      expect(repository.removeSession('NON-EXISTENT')).toBe(false);
    });

    it('getSession 应该返回指定会话', () => {
      const session = createTestSession();
      repository.addSession(session);
      expect(repository.getSession('session-001')).toEqual(session);
    });

    it('getAllSessions 应该返回所有会话', () => {
      repository.addSession(createTestSession('session-001'));
      repository.addSession(createTestSession('session-002'));
      const sessions = repository.getAllSessions();
      expect(sessions).toHaveLength(2);
    });

    it('getSessionCount 应该返回会话数量', () => {
      expect(repository.getSessionCount()).toBe(0);
      repository.addSession(createTestSession());
      expect(repository.getSessionCount()).toBe(1);
    });

    it('添加会话后手术室状态应变为 IN_USE', () => {
      const session = createTestSession();
      repository.addSession(session);
      const room = repository.getRoom('OR-001');
      expect(room?.status).toBe(OperatingRoomStatus.IN_USE);
      expect(room?.currentSessionId).toBe('session-001');
    });
  });

  describe('状态更新操作', () => {
    beforeEach(() => {
      repository.addRoom(createTestRoom());
    });

    it('updateSessionStatus 应该更新会话状态', () => {
      const session = createTestSession();
      repository.addSession(session);

      repository.updateSessionStatus(
        'OR-001',
        'session-001',
        SurgeryStatus.PATIENT_IN
      );

      const updated = repository.getSession('session-001');
      expect(updated?.status).toBe(SurgeryStatus.PATIENT_IN);
    });

    it('无效的状态转换应抛出错误', () => {
      const session = createTestSession();
      repository.addSession(session);

      expect(() => {
        repository.updateSessionStatus(
          'OR-001',
          'session-001',
          SurgeryStatus.SURGERY_IN_PROGRESS
        );
      }).toThrow(/状态转换不合法/);
    });

    it('更新到 PATIENT_OUT 后手术室状态应变为 CLEANING', () => {
      const session = createTestSession('session-001', 'OR-001', SurgeryStatus.ANESTHESIA_RECOVERING);
      repository.addSession(session);

      repository.updateSessionStatus(
        'OR-001',
        'session-001',
        SurgeryStatus.PATIENT_OUT
      );

      const room = repository.getRoom('OR-001');
      expect(room?.status).toBe(OperatingRoomStatus.CLEANING);
      expect(room?.currentSessionId).toBeUndefined();
    });
  });

  describe('查询操作', () => {
    beforeEach(() => {
      repository.addRoom(createTestRoom('OR-001'));
      repository.addRoom(createTestRoom('OR-002'));
      repository.addRoom(createTestRoom('OR-003'));

      repository.addSession(createTestSession('s1', 'OR-001', SurgeryStatus.SCHEDULED));
      repository.addSession(createTestSession('s2', 'OR-001', SurgeryStatus.SURGERY_IN_PROGRESS));
      repository.addSession(createTestSession('s3', 'OR-002', SurgeryStatus.PATIENT_OUT));
    });

    it('getSessionsByStatus 应该返回指定状态的会话', () => {
      const sessions = repository.getSessionsByStatus(SurgeryStatus.SURGERY_IN_PROGRESS);
      expect(sessions).toHaveLength(1);
      expect(sessions[0].id).toBe('s2');
    });

    it('getSessionsByRoom 应该返回指定手术室的会话', () => {
      const sessions = repository.getSessionsByRoom('OR-001');
      expect(sessions).toHaveLength(2);
    });

    it('getActiveSessions 应该返回所有进行中的会话', () => {
      const activeSessions = repository.getActiveSessions();
      expect(activeSessions).toHaveLength(1);
      expect(activeSessions[0].status).toBe(SurgeryStatus.SURGERY_IN_PROGRESS);
    });
  });

  describe('过滤查询', () => {
    beforeEach(() => {
      repository.addRoom(createTestRoom('OR-001'));

      const session1 = createTestSession('s1', 'OR-001', SurgeryStatus.SCHEDULED);
      session1.isEmergency = true;
      repository.addSession(session1);

      const session2 = createTestSession('s2', 'OR-001', SurgeryStatus.SURGERY_IN_PROGRESS);
      session2.isEmergency = false;
      repository.addSession(session2);
    });

    it('应该能够按急诊过滤', () => {
      const emergency = repository.getSessionsByFilter({ isEmergency: true });
      expect(emergency).toHaveLength(1);
      expect(emergency[0].isEmergency).toBe(true);
    });

    it('应该能够按状态过滤', () => {
      const scheduled = repository.getSessionsByFilter({ status: SurgeryStatus.SCHEDULED });
      expect(scheduled).toHaveLength(1);
      expect(scheduled[0].id).toBe('s1');
    });

    it('应该能够按手术室过滤', () => {
      const room1 = repository.getSessionsByFilter({ roomId: 'OR-001' });
      expect(room1).toHaveLength(2);
    });
  });

  describe('统计操作', () => {
    beforeEach(() => {
      repository.addRoom(createTestRoom('OR-001'));
      repository.addRoom(createTestRoom('OR-002'));

      const session1 = createTestSession('s1', 'OR-001', SurgeryStatus.SCHEDULED);
      repository.addSession(session1);

      const session2 = createTestSession('s2', 'OR-001', SurgeryStatus.SURGERY_IN_PROGRESS);
      repository.addSession(session2);

      const session3 = createTestSession('s3', 'OR-002', SurgeryStatus.PATIENT_OUT);
      session3.endTime = new Date();
      repository.addSession(session3);
    });

    it('getStats 应该返回正确的统计信息', () => {
      const stats = repository.getStats();
      expect(stats.total).toBe(3);
      expect(stats.byStatus[SurgeryStatus.SCHEDULED]).toBe(1);
      expect(stats.byStatus[SurgeryStatus.SURGERY_IN_PROGRESS]).toBe(1);
      expect(stats.byStatus[SurgeryStatus.PATIENT_OUT]).toBe(1);
    });

    it('getRoomUtilization 应该返回手术室利用率', () => {
      const utilization = repository.getRoomUtilization();
      expect(utilization).toHaveLength(2);
    });
  });

  describe('事件订阅', () => {
    it('应该能够订阅和取消订阅事件', () => {
      const callback = jest.fn();
      const unsubscribe = repository.on(EngineEventType.SESSION_ADDED, callback);

      const room = createTestRoom();
      repository.addRoom(room);
      const session = createTestSession();
      repository.addSession(session);

      expect(callback).toHaveBeenCalled();

      unsubscribe();
      callback.mockClear();
      repository.addSession(createTestSession('session-002'));
      expect(callback).not.toHaveBeenCalled();
    });

    it('off 应该能够取消订阅', () => {
      const callback = jest.fn();
      repository.on(EngineEventType.SESSION_ADDED, callback);
      repository.off(EngineEventType.SESSION_ADDED, callback);

      repository.addRoom(createTestRoom());
      repository.addSession(createTestSession());
      expect(callback).not.toHaveBeenCalled();
    });
  });

  describe('批量操作', () => {
    it('addRooms 应该批量添加手术室', () => {
      repository.addRooms([
        createTestRoom('OR-001'),
        createTestRoom('OR-002'),
      ]);
      expect(repository.getRoomCount()).toBe(2);
    });

    it('addSessions 应该批量添加会话', () => {
      repository.addRoom(createTestRoom());
      repository.addSessions([
        createTestSession('s1'),
        createTestSession('s2'),
      ]);
      expect(repository.getSessionCount()).toBe(2);
    });

    it('clear 应该清空所有数据', () => {
      repository.addRoom(createTestRoom());
      repository.addSession(createTestSession());
      repository.clear();
      expect(repository.getRoomCount()).toBe(0);
      expect(repository.getSessionCount()).toBe(0);
    });
  });
});
