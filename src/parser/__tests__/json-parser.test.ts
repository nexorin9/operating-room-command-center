/**
 * JSON 解析器测试
 */

import { JSONAnesthesiaLogParser } from '../json-parser';
import { SurgeryStatus } from '../../engine/surgery-state';

describe('JSONAnesthesiaLogParser', () => {
  let parser: JSONAnesthesiaLogParser;

  beforeEach(() => {
    parser = new JSONAnesthesiaLogParser();
  });

  describe('validateSchema', () => {
    it('should return true for valid schema', () => {
      const validLog = {
        sessionId: 'sess_001',
        roomId: 'OR_01',
        patient: { id: 'p001', name: '张三' },
        surgery: { id: 'sur_001', name: '手术名称' },
        status: 'SCHEDULED',
        scheduledStartTime: '2024-01-15T08:00:00Z',
      };
      expect(parser.validateSchema(validLog)).toBe(true);
    });

    it('should return false for missing sessionId', () => {
      const invalidLog = {
        roomId: 'OR_01',
        patient: { id: 'p001' },
        surgery: { id: 'sur_001' },
        status: 'SCHEDULED',
        scheduledStartTime: '2024-01-15T08:00:00Z',
      };
      expect(parser.validateSchema(invalidLog)).toBe(false);
    });

    it('should return false for missing roomId', () => {
      const invalidLog = {
        sessionId: 'sess_001',
        patient: { id: 'p001' },
        surgery: { id: 'sur_001' },
        status: 'SCHEDULED',
        scheduledStartTime: '2024-01-15T08:00:00Z',
      };
      expect(parser.validateSchema(invalidLog)).toBe(false);
    });

    it('should return false for missing patient.id', () => {
      const invalidLog = {
        sessionId: 'sess_001',
        roomId: 'OR_01',
        patient: { name: '张三' },
        surgery: { id: 'sur_001' },
        status: 'SCHEDULED',
        scheduledStartTime: '2024-01-15T08:00:00Z',
      };
      expect(parser.validateSchema(invalidLog)).toBe(false);
    });

    it('should return false for missing surgery.id', () => {
      const invalidLog = {
        sessionId: 'sess_001',
        roomId: 'OR_01',
        patient: { id: 'p001' },
        surgery: { name: '手术名称' },
        status: 'SCHEDULED',
        scheduledStartTime: '2024-01-15T08:00:00Z',
      };
      expect(parser.validateSchema(invalidLog)).toBe(false);
    });

    it('should return false for null input', () => {
      expect(parser.validateSchema(null)).toBe(false);
    });

    it('should return false for undefined input', () => {
      expect(parser.validateSchema(undefined)).toBe(false);
    });
  });

  describe('parse', () => {
    it('should parse valid JSON log and return events', () => {
      const jsonLog = JSON.stringify({
        sessionId: 'sess_001',
        roomId: 'OR_01',
        patient: { id: 'p001', name: '张三' },
        surgery: { id: 'sur_001', name: '胆囊切除术' },
        status: 'SCHEDULED',
        scheduledStartTime: '2024-01-15T08:00:00Z',
        events: [
          { type: 'PATIENT_IN', timestamp: '2024-01-15T08:00:00Z', description: '患者入室' },
        ],
      });

      const events = parser.parse(jsonLog);
      expect(events).toHaveLength(1);
      expect(events[0].type).toBe('PATIENT_IN');
      expect(events[0].sessionId).toBe('sess_001');
    });

    it('should throw error for invalid JSON', () => {
      const invalidJson = 'not valid json';
      expect(() => parser.parse(invalidJson)).toThrow();
    });

    it('should throw error for invalid schema', () => {
      const invalidLog = JSON.stringify({
        roomId: 'OR_01',
        patient: { id: 'p001' },
        surgery: { id: 'sur_001' },
        status: 'SCHEDULED',
        scheduledStartTime: '2024-01-15T08:00:00Z',
      });
      expect(() => parser.parse(invalidLog)).toThrow();
    });
  });

  describe('toSession', () => {
    it('should convert valid JSON to SurgerySession', () => {
      const jsonLog = {
        sessionId: 'sess_001',
        roomId: 'OR_01',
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
          surgeonName: '李主任',
          anesthesiologistId: 'anes_001',
          anesthesiologistName: '王麻醉',
          estimatedDuration: 90,
        },
        status: 'PATIENT_IN',
        scheduledStartTime: '2024-01-15T08:00:00Z',
        isEmergency: false,
        events: [],
      };

      const session = parser.toSession(jsonLog);

      expect(session.id).toBe('sess_001');
      expect(session.roomId).toBe('OR_01');
      expect(session.patient.name).toBe('张三');
      expect(session.patient.gender).toBe('MALE');
      expect(session.patient.age).toBe(45);
      expect(session.surgery.name).toBe('腹腔镜胆囊切除术');
      expect(session.surgery.surgeonName).toBe('李主任');
      expect(session.status).toBe(SurgeryStatus.PATIENT_IN);
      expect(session.isEmergency).toBe(false);
    });

    it('should handle Chinese gender values', () => {
      const jsonLog = {
        sessionId: 'sess_002',
        roomId: 'OR_02',
        patient: { id: 'p002', name: '李四', gender: '女', age: 30 },
        surgery: { id: 'sur_002', name: '手术', estimatedDuration: 60 },
        status: 'SCHEDULED',
        scheduledStartTime: '2024-01-15T08:00:00Z',
      };

      const session = parser.toSession(jsonLog);
      expect(session.patient.gender).toBe('FEMALE');
    });

    it('should handle Chinese status values', () => {
      const jsonLog = {
        sessionId: 'sess_003',
        roomId: 'OR_03',
        patient: { id: 'p003', name: '王五' },
        surgery: { id: 'sur_003', name: '手术', estimatedDuration: 60 },
        status: '手术进行中',
        scheduledStartTime: '2024-01-15T08:00:00Z',
      };

      const session = parser.toSession(jsonLog);
      expect(session.status).toBe(SurgeryStatus.SURGERY_IN_PROGRESS);
    });

    it('should build status history from events if no statusHistory', () => {
      const jsonLog = {
        sessionId: 'sess_004',
        roomId: 'OR_04',
        patient: { id: 'p004', name: '赵六' },
        surgery: { id: 'sur_004', name: '手术', estimatedDuration: 60 },
        status: 'SCHEDULED',
        scheduledStartTime: '2024-01-15T08:00:00Z',
        statusHistory: [
          { status: 'SCHEDULED', timestamp: '2024-01-14T10:00:00Z', operator: 'system' },
          { status: 'PATIENT_IN', timestamp: '2024-01-15T08:00:00Z', operator: 'nurse_001' },
        ],
      };

      const session = parser.toSession(jsonLog);
      expect(session.statusHistory).toHaveLength(2);
      expect(session.statusHistory[0].status).toBe(SurgeryStatus.SCHEDULED);
      expect(session.statusHistory[1].status).toBe(SurgeryStatus.PATIENT_IN);
    });
  });

  describe('parseBatch', () => {
    it('should parse multiple JSON Lines', () => {
      const jsonLines = JSON.stringify({
        sessionId: 'sess_001',
        roomId: 'OR_01',
        patient: { id: 'p001', name: '张三' },
        surgery: { id: 'sur_001', name: '手术1', estimatedDuration: 60 },
        status: 'SCHEDULED',
        scheduledStartTime: '2024-01-15T08:00:00Z',
      }) + '\n' +
      JSON.stringify({
        sessionId: 'sess_002',
        roomId: 'OR_02',
        patient: { id: 'p002', name: '李四' },
        surgery: { id: 'sur_002', name: '手术2', estimatedDuration: 90 },
        status: 'SCHEDULED',
        scheduledStartTime: '2024-01-15T09:00:00Z',
      });

      const sessions = parser.parseBatch(jsonLines);
      expect(sessions).toHaveLength(2);
      expect(sessions[0].id).toBe('sess_001');
      expect(sessions[1].id).toBe('sess_002');
    });

    it('should skip invalid lines', () => {
      const jsonLines =
        JSON.stringify({
          sessionId: 'sess_001',
          roomId: 'OR_01',
          patient: { id: 'p001', name: '张三' },
          surgery: { id: 'sur_001', name: '手术1', estimatedDuration: 60 },
          status: 'SCHEDULED',
          scheduledStartTime: '2024-01-15T08:00:00Z',
        }) + '\n' +
        'invalid json line\n' +
        JSON.stringify({
          sessionId: 'sess_002',
          roomId: 'OR_02',
          patient: { id: 'p002', name: '李四' },
          surgery: { id: 'sur_002', name: '手术2', estimatedDuration: 90 },
          status: 'SCHEDULED',
          scheduledStartTime: '2024-01-15T09:00:00Z',
        });

      const sessions = parser.parseBatch(jsonLines);
      expect(sessions).toHaveLength(2);
    });
  });
});