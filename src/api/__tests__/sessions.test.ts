/**
 * 手术记录 API 集成测试
 */

import request from 'supertest';
import { Server } from '../server';
import { ORRepository } from '../../engine/or-repository';
import { OperatingRoom, OperatingRoomStatus, SurgerySessionImpl } from '../../engine/models';
import { SurgeryStatus } from '../../engine/surgery-state';

describe('Sessions API', () => {
  let server: Server;
  let repository: ORRepository;

  beforeEach(() => {
    repository = new ORRepository();
    server = new Server(repository);
    server.createApp();

    // Create a room for testing
    const room = new OperatingRoom({
      id: 'OR-001',
      name: '1号手术室',
      roomNumber: '001',
      status: OperatingRoomStatus.IDLE,
      capacity: 1,
    });
    repository.addRoom(room);
  });

  afterEach(async () => {
    if (server.isRunning()) {
      await server.shutdown();
    }
  });

  describe('GET /api/sessions', () => {
    it('should return empty array when no sessions exist', async () => {
      const response = await request(server.getApp())
        .get('/api/sessions')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual([]);
      expect(response.body.pagination.total).toBe(0);
    });

    it('should return all sessions with pagination', async () => {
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
        status: SurgeryStatus.SCHEDULED,
        scheduledStartTime: new Date(),
        statusHistory: [],
        events: [],
        createdAt: new Date(),
        updatedAt: new Date(),
        isEmergency: false,
      });
      repository.addSession(session);

      const response = await request(server.getApp())
        .get('/api/sessions')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.length).toBe(1);
      expect(response.body.pagination.total).toBe(1);
    });

    it('should filter by status', async () => {
      const session1 = new SurgerySessionImpl({
        id: 'sess_001',
        roomId: 'OR-001',
        patient: { id: 'p001', name: '张三', gender: 'MALE', age: 45 },
        surgery: { id: 'sur_001', name: '手术1', surgeryType: '腹腔镜', surgeonId: 'doc_001', surgeonName: '李医生', anesthesiologistId: 'anes_001', anesthesiologistName: '王麻醉', estimatedDuration: 90 },
        status: SurgeryStatus.SCHEDULED,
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
        status: SurgeryStatus.SURGERY_IN_PROGRESS,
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
        .get('/api/sessions')
        .query({ status: SurgeryStatus.SCHEDULED })
        .expect(200);

      expect(response.body.data.length).toBe(1);
      expect(response.body.data[0].id).toBe('sess_001');
    });
  });

  describe('GET /api/sessions/stats', () => {
    it('should return statistics', async () => {
      const response = await request(server.getApp())
        .get('/api/sessions/stats')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty('total');
      expect(response.body.data).toHaveProperty('byStatus');
      expect(response.body.data).toHaveProperty('roomUtilization');
    });

    it('should return filtered stats by time range', async () => {
      const session = new SurgerySessionImpl({
        id: 'sess_001',
        roomId: 'OR-001',
        patient: { id: 'p001', name: '张三', gender: 'MALE', age: 45 },
        surgery: { id: 'sur_001', name: '胆囊切除术', surgeryType: '腹腔镜', surgeonId: 'doc_001', surgeonName: '李医生', anesthesiologistId: 'anes_001', anesthesiologistName: '王麻醉', estimatedDuration: 90 },
        status: SurgeryStatus.SURGERY_IN_PROGRESS,
        scheduledStartTime: new Date(),
        statusHistory: [],
        events: [],
        createdAt: new Date(),
        updatedAt: new Date(),
        isEmergency: false,
      });
      repository.addSession(session);

      const startTime = new Date(Date.now() - 86400000).toISOString();
      const endTime = new Date(Date.now() + 86400000).toISOString();

      const response = await request(server.getApp())
        .get('/api/sessions/stats')
        .query({ startTimeFrom: startTime, startTimeTo: endTime })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.period).toBeDefined();
    });
  });

  describe('GET /api/sessions/:id', () => {
    it('should return 404 when session not found', async () => {
      const response = await request(server.getApp())
        .get('/api/sessions/NON_EXISTENT')
        .expect(404);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('手术记录不存在');
    });

    it('should return session details', async () => {
      const session = new SurgerySessionImpl({
        id: 'sess_001',
        roomId: 'OR-001',
        patient: {
          id: 'p001',
          name: '张三',
          gender: 'MALE',
          age: 45,
          bedNumber: 'ICU-101',
          diagnosis: '胆囊结石',
        },
        surgery: {
          id: 'sur_001',
          name: '腹腔镜胆囊切除术',
          surgeryType: '腹腔镜',
          surgeonId: 'doc_001',
          surgeonName: '李医生',
          anesthesiologistId: 'anes_001',
          anesthesiologistName: '王麻醉',
          estimatedDuration: 90,
        },
        status: SurgeryStatus.SURGERY_IN_PROGRESS,
        scheduledStartTime: new Date(),
        statusHistory: [
          {
            status: SurgeryStatus.SCHEDULED,
            timestamp: new Date(),
            operator: 'system',
          },
        ],
        events: [],
        createdAt: new Date(),
        updatedAt: new Date(),
        isEmergency: false,
        notes: '患者情况稳定',
      });
      repository.addSession(session);

      const response = await request(server.getApp())
        .get('/api/sessions/sess_001')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.id).toBe('sess_001');
      expect(response.body.data.patient.name).toBe('张三');
      expect(response.body.data.surgery.name).toBe('腹腔镜胆囊切除术');
    });
  });

  describe('POST /api/sessions', () => {
    it('should create a new session', async () => {
      const response = await request(server.getApp())
        .post('/api/sessions')
        .send({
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
            surgeonName: '李医生',
            anesthesiologistName: '王麻醉',
            estimatedDuration: 90,
          },
          scheduledStartTime: new Date().toISOString(),
          isEmergency: false,
        })
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.roomId).toBe('OR-001');
      expect(response.body.data.patient.name).toBe('张三');
      expect(response.body.message).toBe('手术记录创建成功');
    });

    it('should return 400 when roomId is missing', async () => {
      const response = await request(server.getApp())
        .post('/api/sessions')
        .send({
          patient: { name: '张三' },
          surgery: { name: '手术' },
        })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('缺少必填字段');
    });

    it('should return 404 when room does not exist', async () => {
      const response = await request(server.getApp())
        .post('/api/sessions')
        .send({
          roomId: 'NON_EXISTENT_ROOM',
          patient: { name: '张三' },
          surgery: { name: '手术' },
        })
        .expect(404);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('手术室不存在');
    });

    it('should return 409 when session ID already exists', async () => {
      const session = new SurgerySessionImpl({
        id: 'sess_001',
        roomId: 'OR-001',
        patient: { id: 'p001', name: '张三', gender: 'MALE', age: 45 },
        surgery: { id: 'sur_001', name: '胆囊切除术', surgeryType: '腹腔镜', surgeonId: 'doc_001', surgeonName: '李医生', anesthesiologistId: 'anes_001', anesthesiologistName: '王麻醉', estimatedDuration: 90 },
        status: SurgeryStatus.SCHEDULED,
        scheduledStartTime: new Date(),
        statusHistory: [],
        events: [],
        createdAt: new Date(),
        updatedAt: new Date(),
        isEmergency: false,
      });
      repository.addSession(session);

      const response = await request(server.getApp())
        .post('/api/sessions')
        .send({
          id: 'sess_001',
          roomId: 'OR-001',
          patient: { name: '李四' },
          surgery: { name: '手术2' },
        })
        .expect(409);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('手术记录ID已存在');
    });
  });

  describe('PUT /api/sessions/:id/status', () => {
    it('should update session status', async () => {
      const session = new SurgerySessionImpl({
        id: 'sess_001',
        roomId: 'OR-001',
        patient: { id: 'p001', name: '张三', gender: 'MALE', age: 45 },
        surgery: { id: 'sur_001', name: '胆囊切除术', surgeryType: '腹腔镜', surgeonId: 'doc_001', surgeonName: '李医生', anesthesiologistId: 'anes_001', anesthesiologistName: '王麻醉', estimatedDuration: 90 },
        status: SurgeryStatus.SCHEDULED,
        scheduledStartTime: new Date(),
        statusHistory: [],
        events: [],
        createdAt: new Date(),
        updatedAt: new Date(),
        isEmergency: false,
      });
      repository.addSession(session);

      const response = await request(server.getApp())
        .put('/api/sessions/sess_001/status')
        .send({
          status: SurgeryStatus.PATIENT_IN,
          operator: 'nurse_001',
          reason: '患者入室',
        })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.status).toBe(SurgeryStatus.PATIENT_IN);
    });

    it('should return 400 when status is missing', async () => {
      const response = await request(server.getApp())
        .put('/api/sessions/sess_001/status')
        .send({})
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('缺少状态参数');
    });

    it('should return 404 when session not found', async () => {
      const response = await request(server.getApp())
        .put('/api/sessions/NON_EXISTENT/status')
        .send({
          status: SurgeryStatus.PATIENT_IN,
        })
        .expect(404);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('手术记录不存在');
    });
  });

  describe('DELETE /api/sessions/:id', () => {
    it('should delete a completed session', async () => {
      const session = new SurgerySessionImpl({
        id: 'sess_001',
        roomId: 'OR-001',
        patient: { id: 'p001', name: '张三', gender: 'MALE', age: 45 },
        surgery: { id: 'sur_001', name: '胆囊切除术', surgeryType: '腹腔镜', surgeonId: 'doc_001', surgeonName: '李医生', anesthesiologistId: 'anes_001', anesthesiologistName: '王麻醉', estimatedDuration: 90 },
        status: SurgeryStatus.PATIENT_OUT,
        scheduledStartTime: new Date(),
        statusHistory: [],
        events: [],
        createdAt: new Date(),
        updatedAt: new Date(),
        isEmergency: false,
      });
      repository.addSession(session);

      const response = await request(server.getApp())
        .delete('/api/sessions/sess_001')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('手术记录删除成功');
    });

    it('should return 409 when session is in progress', async () => {
      const session = new SurgerySessionImpl({
        id: 'sess_001',
        roomId: 'OR-001',
        patient: { id: 'p001', name: '张三', gender: 'MALE', age: 45 },
        surgery: { id: 'sur_001', name: '胆囊切除术', surgeryType: '腹腔镜', surgeonId: 'doc_001', surgeonName: '李医生', anesthesiologistId: 'anes_001', anesthesiologistName: '王麻醉', estimatedDuration: 90 },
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
        .delete('/api/sessions/sess_001')
        .expect(409);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toContain('正在进行中');
    });
  });
});