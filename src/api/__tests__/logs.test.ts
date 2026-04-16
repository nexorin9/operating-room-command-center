/**
 * 日志接收 API 集成测试
 */

import request from 'supertest';
import { Server } from '../server';
import { ORRepository } from '../../engine/or-repository';
import { OperatingRoom, OperatingRoomStatus } from '../../engine/models';

describe('Logs API', () => {
  let server: Server;
  let repository: ORRepository;

  beforeEach(() => {
    repository = new ORRepository();
    server = new Server(repository);
    server.createApp();

    // Create a room for testing
    const room = new OperatingRoom({
      id: 'OR_01',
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

  describe('POST /api/logs', () => {
    it('should accept JSON log and create session', async () => {
      const logData = {
        sessionId: 'sess_api_001',
        roomId: 'OR_01',
        patient: {
          id: 'p001',
          name: '张三',
          gender: 'MALE',
          age: 45,
        },
        surgery: {
          id: 'sur_001',
          name: '腹腔镜胆囊切除术',
          surgeryType: '腹腔镜',
          surgeonId: 'doc_001',
          surgeonName: '李主任',
          anesthesiologistId: 'anes_001',
          anesthesiologistName: '王麻醉',
          estimatedDuration: 90,
        },
        status: 'SURGERY_IN_PROGRESS',
        scheduledStartTime: '2024-01-15T08:00:00Z',
        isEmergency: false,
      };

      const response = await request(server.getApp())
        .post('/api/logs')
        .send({ logs: logData })
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.success).toBe(1);
      expect(response.body.data.failed).toBe(0);
    });

    it('should accept array of JSON logs', async () => {
      const logData = [
        {
          sessionId: 'sess_api_001',
          roomId: 'OR_01',
          patient: { id: 'p001', name: '张三', gender: 'MALE', age: 45 },
          surgery: { id: 'sur_001', name: '手术1', surgeryType: '腹腔镜', surgeonId: 'doc_001', surgeonName: '李医生', anesthesiologistId: 'anes_001', anesthesiologistName: '王麻醉', estimatedDuration: 90 },
          status: 'SCHEDULED',
          scheduledStartTime: '2024-01-15T08:00:00Z',
          isEmergency: false,
        },
        {
          sessionId: 'sess_api_002',
          roomId: 'OR_01',
          patient: { id: 'p002', name: '李四', gender: 'FEMALE', age: 38 },
          surgery: { id: 'sur_002', name: '手术2', surgeryType: '开放', surgeonId: 'doc_002', surgeonName: '赵医生', anesthesiologistId: 'anes_002', anesthesiologistName: '刘麻醉', estimatedDuration: 120 },
          status: 'PATIENT_IN',
          scheduledStartTime: '2024-01-15T09:00:00Z',
          isEmergency: false,
        },
      ];

      const response = await request(server.getApp())
        .post('/api/logs')
        .send({ logs: logData })
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.total).toBe(2);
      expect(response.body.data.success).toBe(2);
    });

    it('should return 400 when logs data is missing', async () => {
      const response = await request(server.getApp())
        .post('/api/logs')
        .send({})
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('缺少日志数据');
    });

    it('should auto-create room if it does not exist', async () => {
      const logData = {
        sessionId: 'sess_new_room',
        roomId: 'OR_NEW',
        patient: { id: 'p001', name: '张三', gender: 'MALE', age: 45 },
        surgery: { id: 'sur_001', name: '手术', surgeryType: '腹腔镜', surgeonId: 'doc_001', surgeonName: '李医生', anesthesiologistId: 'anes_001', anesthesiologistName: '王麻醉', estimatedDuration: 90 },
        status: 'SURGERY_IN_PROGRESS',
        scheduledStartTime: '2024-01-15T08:00:00Z',
        isEmergency: false,
      };

      const response = await request(server.getApp())
        .post('/api/logs')
        .send({ logs: logData })
        .expect(201);

      expect(response.body.success).toBe(true);

      // Verify room was auto-created
      const room = repository.getRoom('OR_NEW');
      expect(room).toBeTruthy();
      expect(room?.name).toBe('手术室 OR_NEW');
    });

    it('should update existing session if session ID exists', async () => {
      // First create a session
      const logData1 = {
        sessionId: 'sess_existing',
        roomId: 'OR_01',
        patient: { id: 'p001', name: '张三', gender: 'MALE', age: 45 },
        surgery: { id: 'sur_001', name: '手术', surgeryType: '腹腔镜', surgeonId: 'doc_001', surgeonName: '李医生', anesthesiologistId: 'anes_001', anesthesiologistName: '王麻醉', estimatedDuration: 90 },
        status: 'SCHEDULED',
        scheduledStartTime: '2024-01-15T08:00:00Z',
        isEmergency: false,
      };

      await request(server.getApp())
        .post('/api/logs')
        .send({ logs: logData1 })
        .expect(201);

      // Update the session with new status
      const logData2 = {
        ...logData1,
        status: 'PATIENT_IN',
      };

      const response = await request(server.getApp())
        .post('/api/logs')
        .send({ logs: logData2 })
        .expect(201);

      expect(response.body.success).toBe(true);

      // Verify session was updated
      const session = repository.getSession('sess_existing');
      expect(session?.status).toBe('PATIENT_IN');
    });
  });

  describe('POST /api/logs/csv', () => {
    it('should accept CSV log data', async () => {
      const csvContent = `session_id,room_id,patient_id,patient_name,patient_gender,patient_age,diagnosis,surgery_id,surgery_name,surgery_type,surgeon_id,surgeon_name,anesthesiologist_id,anesthesiologist_name,estimated_duration,status,scheduled_start,is_emergency
sess_csv_001,OR_01,p007,王五,MALE,58,胃癌晚期,surg_007,腹腔镜胃癌根治术,腹腔镜,doc_003,张主任,anes_002,赵麻醉,120,SURGERY_IN_PROGRESS,2024-01-15T08:00:00Z,false`;

      const response = await request(server.getApp())
        .post('/api/logs/csv')
        .send({ logs: csvContent })
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.success).toBe(1);
    });

    it('should accept array of CSV rows', async () => {
      // CSV rows need header row for proper parsing
      const csvContent = `session_id,room_id,patient_id,patient_name,patient_gender,patient_age,diagnosis,surgery_id,surgery_name,surgery_type,surgeon_id,surgeon_name,anesthesiologist_id,anesthesiologist_name,estimated_duration,status,scheduled_start,is_emergency
sess_csv_001,OR_01,p007,王五,MALE,58,胃癌,surg_007,手术1,腹腔镜,doc_003,张主任,anes_002,赵麻醉,120,SURGERY_IN_PROGRESS,2024-01-15T08:00:00Z,false
sess_csv_002,OR_01,p008,赵六,FEMALE,62,肺癌,surg_008,手术2,开放,doc_004,王主任,anes_003,李麻醉,180,SCHEDULED,2024-01-15T10:00:00Z,false`;

      const response = await request(server.getApp())
        .post('/api/logs/csv')
        .send({ logs: csvContent })
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.total).toBe(2);
    });

    it('should return 400 when logs data is missing', async () => {
      const response = await request(server.getApp())
        .post('/api/logs/csv')
        .send({})
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('缺少日志数据');
    });
  });

  describe('POST /api/logs/batch', () => {
    it('should process multiple files in batch', async () => {
      const files = [
        {
          name: 'session1.json',
          content: JSON.stringify({
            sessionId: 'batch_sess_001',
            roomId: 'OR_01',
            patient: { id: 'p001', name: '张三', gender: 'MALE', age: 45 },
            surgery: { id: 'sur_001', name: '手术1', surgeryType: '腹腔镜', surgeonId: 'doc_001', surgeonName: '李医生', anesthesiologistId: 'anes_001', anesthesiologistName: '王麻醉', estimatedDuration: 90 },
            status: 'SCHEDULED',
            scheduledStartTime: '2024-01-15T08:00:00Z',
            isEmergency: false,
          }),
          format: 'json',
        },
        {
          name: 'session2.json',
          content: JSON.stringify({
            sessionId: 'batch_sess_002',
            roomId: 'OR_01',
            patient: { id: 'p002', name: '李四', gender: 'FEMALE', age: 38 },
            surgery: { id: 'sur_002', name: '手术2', surgeryType: '开放', surgeonId: 'doc_002', surgeonName: '赵医生', anesthesiologistId: 'anes_002', anesthesiologistName: '刘麻醉', estimatedDuration: 120 },
            status: 'PATIENT_IN',
            scheduledStartTime: '2024-01-15T09:00:00Z',
            isEmergency: false,
          }),
          format: 'json',
        },
      ];

      const response = await request(server.getApp())
        .post('/api/logs/batch')
        .send({ files })
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.success).toBe(2);
      expect(response.body.data.failed).toBe(0);
      expect(response.body.data.files.length).toBe(2);
    });

    it('should return 400 when files is missing', async () => {
      const response = await request(server.getApp())
        .post('/api/logs/batch')
        .send({})
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('缺少文件列表');
    });

    it('should return 400 when files array is empty', async () => {
      const response = await request(server.getApp())
        .post('/api/logs/batch')
        .send({ files: [] })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('文件列表为空');
    });

    it('should handle mixed success/failure in batch', async () => {
      const files = [
        {
          name: 'valid.json',
          content: JSON.stringify({
            sessionId: 'batch_valid',
            roomId: 'OR_01',
            patient: { id: 'p001', name: '张三', gender: 'MALE', age: 45 },
            surgery: { id: 'sur_001', name: '手术', surgeryType: '腹腔镜', surgeonId: 'doc_001', surgeonName: '李医生', anesthesiologistId: 'anes_001', anesthesiologistName: '王麻醉', estimatedDuration: 90 },
            status: 'SCHEDULED',
            scheduledStartTime: '2024-01-15T08:00:00Z',
            isEmergency: false,
          }),
          format: 'json',
        },
        {
          name: 'empty.json',
          content: '',
          format: 'json',
        },
      ];

      const response = await request(server.getApp())
        .post('/api/logs/batch')
        .send({ files })
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.files[0].success).toBe(1);
      expect(response.body.data.files[1].failed).toBe(1);
    });
  });

  describe('GET /api/logs/formats', () => {
    it('should return supported log formats', async () => {
      const response = await request(server.getApp())
        .get('/api/logs/formats')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.formats).toBeDefined();
      expect(response.body.data.examples).toBeDefined();
      expect(response.body.data.examples.json).toBeDefined();
      expect(response.body.data.examples.csv).toBeDefined();
    });
  });
});