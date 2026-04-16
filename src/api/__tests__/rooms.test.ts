/**
 * 手术室 API 集成测试
 */

import request from 'supertest';
import { Server } from '../server';
import { ORRepository } from '../../engine/or-repository';
import { OperatingRoom, OperatingRoomStatus, SurgerySessionImpl } from '../../engine/models';
import { SurgeryStatus } from '../../engine/surgery-state';

describe('Rooms API', () => {
  let server: Server;
  let repository: ORRepository;

  beforeEach(() => {
    repository = new ORRepository();
    server = new Server(repository);
    server.createApp();
  });

  afterEach(async () => {
    if (server.isRunning()) {
      await server.shutdown();
    }
  });

  describe('GET /api/rooms', () => {
    it('should return empty array when no rooms exist', async () => {
      const response = await request(server.getApp())
        .get('/api/rooms')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual([]);
      expect(response.body.total).toBe(0);
    });

    it('should return all rooms', async () => {
      // Add a room
      const room = new OperatingRoom({
        id: 'OR-001',
        name: '1号手术室',
        roomNumber: '001',
        location: '3楼',
        roomType: '综合',
        status: OperatingRoomStatus.IDLE,
        capacity: 1,
      });
      repository.addRoom(room);

      const response = await request(server.getApp())
        .get('/api/rooms')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.length).toBe(1);
      expect(response.body.data[0].id).toBe('OR-001');
      expect(response.body.data[0].name).toBe('1号手术室');
    });
  });

  describe('GET /api/rooms/:id', () => {
    it('should return 404 when room not found', async () => {
      const response = await request(server.getApp())
        .get('/api/rooms/NON_EXISTENT')
        .expect(404);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('手术室不存在');
    });

    it('should return room with current session', async () => {
      const room = new OperatingRoom({
        id: 'OR-001',
        name: '1号手术室',
        roomNumber: '001',
        status: OperatingRoomStatus.IN_USE,
        capacity: 1,
      });
      repository.addRoom(room);

      const session = new SurgerySessionImpl({
        id: 'sess_001',
        roomId: 'OR-001',
        patient: {
          id: 'p001',
          name: '张三',
          gender: 'MALE',
          age: 45,
        },
        surgery: {
          id: 'sur_001',
          name: '胆囊切除术',
          surgeryType: '腹腔镜',
          surgeonId: 'doc_001',
          surgeonName: '李医生',
          anesthesiologistId: 'anes_001',
          anesthesiologistName: '王麻醉',
          estimatedDuration: 90,
        },
        status: SurgeryStatus.SURGERY_IN_PROGRESS,
        scheduledStartTime: new Date(),
        statusHistory: [],
        events: [],
        createdAt: new Date(),
        updatedAt: new Date(),
        isEmergency: false,
      });
      repository.addSession(session);

      const response = await request(server.getApp())
        .get('/api/rooms/OR-001')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.id).toBe('OR-001');
      expect(response.body.data.currentSession).toBeTruthy();
      // currentSession is set automatically when session is added
      expect(response.body.data.currentSession.id).toBe('sess_001');
    });
  });

  describe('POST /api/rooms', () => {
    it('should create a new room', async () => {
      const response = await request(server.getApp())
        .post('/api/rooms')
        .send({
          id: 'OR-001',
          name: '1号手术室',
          roomNumber: '001',
          location: '3楼',
          roomType: '综合',
          capacity: 1,
        })
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.id).toBe('OR-001');
      expect(response.body.message).toBe('手术室创建成功');
    });

    it('should return 400 when missing required fields', async () => {
      const response = await request(server.getApp())
        .post('/api/rooms')
        .send({
          name: '1号手术室',
        })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('缺少必填字段');
    });

    it('should return 409 when room ID already exists', async () => {
      const room = new OperatingRoom({
        id: 'OR-001',
        name: '1号手术室',
        roomNumber: '001',
        status: OperatingRoomStatus.IDLE,
        capacity: 1,
      });
      repository.addRoom(room);

      const response = await request(server.getApp())
        .post('/api/rooms')
        .send({
          id: 'OR-001',
          name: '另一个手术室',
          roomNumber: '002',
        })
        .expect(409);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('手术室ID已存在');
    });
  });

  describe('PUT /api/rooms/:id', () => {
    it('should update room information', async () => {
      const room = new OperatingRoom({
        id: 'OR-001',
        name: '1号手术室',
        roomNumber: '001',
        status: OperatingRoomStatus.IDLE,
        capacity: 1,
      });
      repository.addRoom(room);

      const response = await request(server.getApp())
        .put('/api/rooms/OR-001')
        .send({
          name: '更新后的手术室',
          location: '4楼',
        })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.name).toBe('更新后的手术室');
      expect(response.body.data.location).toBe('4楼');
    });

    it('should return 404 when updating non-existent room', async () => {
      const response = await request(server.getApp())
        .put('/api/rooms/NON_EXISTENT')
        .send({
          name: '测试',
        })
        .expect(404);

      expect(response.body.success).toBe(false);
    });
  });

  describe('DELETE /api/rooms/:id', () => {
    it('should delete a room', async () => {
      const room = new OperatingRoom({
        id: 'OR-001',
        name: '1号手术室',
        roomNumber: '001',
        status: OperatingRoomStatus.IDLE,
        capacity: 1,
      });
      repository.addRoom(room);

      const response = await request(server.getApp())
        .delete('/api/rooms/OR-001')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('手术室删除成功');
    });

    it('should return 409 when room has active session', async () => {
      const room = new OperatingRoom({
        id: 'OR-001',
        name: '1号手术室',
        roomNumber: '001',
        status: OperatingRoomStatus.IN_USE,
        capacity: 1,
      });
      repository.addRoom(room);

      const session = new SurgerySessionImpl({
        id: 'sess_001',
        roomId: 'OR-001',
        patient: {
          id: 'p001',
          name: '张三',
          gender: 'MALE',
          age: 45,
        },
        surgery: {
          id: 'sur_001',
          name: '胆囊切除术',
          surgeryType: '腹腔镜',
          surgeonId: 'doc_001',
          surgeonName: '李医生',
          anesthesiologistId: 'anes_001',
          anesthesiologistName: '王麻醉',
          estimatedDuration: 90,
        },
        status: SurgeryStatus.SURGERY_IN_PROGRESS,
        scheduledStartTime: new Date(),
        statusHistory: [],
        events: [],
        createdAt: new Date(),
        updatedAt: new Date(),
        isEmergency: false,
      });
      repository.addSession(session);
      room.currentSessionId = 'sess_001';

      const response = await request(server.getApp())
        .delete('/api/rooms/OR-001')
        .expect(409);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toContain('进行中');
    });
  });

  describe('GET /api/rooms/:id/sessions', () => {
    it('should return sessions for a room', async () => {
      const room = new OperatingRoom({
        id: 'OR-001',
        name: '1号手术室',
        roomNumber: '001',
        status: OperatingRoomStatus.IDLE,
        capacity: 1,
      });
      repository.addRoom(room);

      const session = new SurgerySessionImpl({
        id: 'sess_001',
        roomId: 'OR-001',
        patient: {
          id: 'p001',
          name: '张三',
          gender: 'MALE',
          age: 45,
        },
        surgery: {
          id: 'sur_001',
          name: '胆囊切除术',
          surgeryType: '腹腔镜',
          surgeonId: 'doc_001',
          surgeonName: '李医生',
          anesthesiologistId: 'anes_001',
          anesthesiologistName: '王麻醉',
          estimatedDuration: 90,
        },
        status: SurgeryStatus.SURGERY_IN_PROGRESS,
        scheduledStartTime: new Date(),
        statusHistory: [],
        events: [],
        createdAt: new Date(),
        updatedAt: new Date(),
        isEmergency: false,
      });
      repository.addSession(session);

      const response = await request(server.getApp())
        .get('/api/rooms/OR-001/sessions')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.length).toBe(1);
      expect(response.body.data[0].id).toBe('sess_001');
    });

    it('should filter sessions by status', async () => {
      const room = new OperatingRoom({
        id: 'OR-001',
        name: '1号手术室',
        roomNumber: '001',
        status: OperatingRoomStatus.IDLE,
        capacity: 1,
      });
      repository.addRoom(room);

      const session1 = new SurgerySessionImpl({
        id: 'sess_001',
        roomId: 'OR-001',
        patient: { id: 'p001', name: '张三', gender: 'MALE', age: 45 },
        surgery: { id: 'sur_001', name: '手术1', surgeryType: '腹腔镜', surgeonId: 'doc_001', surgeonName: '李医生', anesthesiologistId: 'anes_001', anesthesiologistName: '王麻醉', estimatedDuration: 90 },
        status: SurgeryStatus.SURGERY_IN_PROGRESS,
        scheduledStartTime: new Date(),
        statusHistory: [],
        events: [],
        createdAt: new Date(),
        updatedAt: new Date(),
        isEmergency: false,
      });
      const session2 = new SurgerySessionImpl({
        id: 'sess_002',
        roomId: 'OR-001',
        patient: { id: 'p002', name: '李四', gender: 'FEMALE', age: 38 },
        surgery: { id: 'sur_002', name: '手术2', surgeryType: '开放', surgeonId: 'doc_002', surgeonName: '赵医生', anesthesiologistId: 'anes_002', anesthesiologistName: '刘麻醉', estimatedDuration: 120 },
        status: SurgeryStatus.PATIENT_OUT,
        scheduledStartTime: new Date(),
        statusHistory: [],
        events: [],
        createdAt: new Date(),
        updatedAt: new Date(),
        isEmergency: false,
      });
      repository.addSession(session1);
      repository.addSession(session2);

      const response = await request(server.getApp())
        .get('/api/rooms/OR-001/sessions')
        .query({ status: SurgeryStatus.PATIENT_OUT })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.length).toBe(1);
      expect(response.body.data[0].id).toBe('sess_002');
    });
  });
});