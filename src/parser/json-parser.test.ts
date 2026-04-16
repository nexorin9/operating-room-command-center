/**
 * JSON 解析器单元测试
 */

import { JSONAnesthesiaLogParser, jsonAnesthesiaLogParser } from './json-parser';
import { SurgeryStatus } from '../engine';

describe('JSONAnesthesiaLogParser', () => {
  let parser: JSONAnesthesiaLogParser;

  beforeEach(() => {
    parser = new JSONAnesthesiaLogParser();
  });

  describe('validateSchema', () => {
    it('should return true for valid JSON log', () => {
      const validLog = {
        sessionId: 'sess_001',
        roomId: 'OR_01',
        patient: { id: 'p001', name: '张三' },
        surgery: { id: 'sur_001', name: '胆囊切除术' },
        status: 'SCHEDULED',
        scheduledStartTime: '2024-01-15T08:00:00Z',
      };
      expect(parser.validateSchema(validLog)).toBe(true);
    });

    it('should return false for null object', () => {
      expect(parser.validateSchema(null)).toBe(false);
    });

    it('should return false for non-object', () => {
      expect(parser.validateSchema('string')).toBe(false);
      expect(parser.validateSchema(123)).toBe(false);
    });

    it('should return false when sessionId is missing', () => {
      const invalidLog = {
        roomId: 'OR_01',
        patient: { id: 'p001', name: '张三' },
        surgery: { id: 'sur_001', name: '胆囊切除术' },
        status: 'SCHEDULED',
        scheduledStartTime: '2024-01-15T08:00:00Z',
      };
      expect(parser.validateSchema(invalidLog)).toBe(false);
    });

    it('should return false when roomId is missing', () => {
      const invalidLog = {
        sessionId: 'sess_001',
        patient: { id: 'p001', name: '张三' },
        surgery: { id: 'sur_001', name: '胆囊切除术' },
        status: 'SCHEDULED',
        scheduledStartTime: '2024-01-15T08:00:00Z',
      };
      expect(parser.validateSchema(invalidLog)).toBe(false);
    });

    it('should return false when patient object is missing', () => {
      const invalidLog = {
        sessionId: 'sess_001',
        roomId: 'OR_01',
        surgery: { id: 'sur_001', name: '胆囊切除术' },
        status: 'SCHEDULED',
        scheduledStartTime: '2024-01-15T08:00:00Z',
      };
      expect(parser.validateSchema(invalidLog)).toBe(false);
    });

    it('should return false when patient.id is missing', () => {
      const invalidLog = {
        sessionId: 'sess_001',
        roomId: 'OR_01',
        patient: { name: '张三' },
        surgery: { id: 'sur_001', name: '胆囊切除术' },
        status: 'SCHEDULED',
        scheduledStartTime: '2024-01-15T08:00:00Z',
      };
      expect(parser.validateSchema(invalidLog)).toBe(false);
    });

    it('should return false when surgery object is missing', () => {
      const invalidLog = {
        sessionId: 'sess_001',
        roomId: 'OR_01',
        patient: { id: 'p001', name: '张三' },
        status: 'SCHEDULED',
        scheduledStartTime: '2024-01-15T08:00:00Z',
      };
      expect(parser.validateSchema(invalidLog)).toBe(false);
    });

    it('should return false when status is missing', () => {
      const invalidLog = {
        sessionId: 'sess_001',
        roomId: 'OR_01',
        patient: { id: 'p001', name: '张三' },
        surgery: { id: 'sur_001', name: '胆囊切除术' },
        scheduledStartTime: '2024-01-15T08:00:00Z',
      };
      expect(parser.validateSchema(invalidLog)).toBe(false);
    });

    it('should return false when scheduledStartTime is missing', () => {
      const invalidLog = {
        sessionId: 'sess_001',
        roomId: 'OR_01',
        patient: { id: 'p001', name: '张三' },
        surgery: { id: 'sur_001', name: '胆囊切除术' },
        status: 'SCHEDULED',
      };
      expect(parser.validateSchema(invalidLog)).toBe(false);
    });
  });

  describe('parse', () => {
    it('should parse valid JSON and return events', () => {
      const jsonLog = JSON.stringify({
        sessionId: 'sess_001',
        roomId: 'OR_01',
        patient: { id: 'p001', name: '张三' },
        surgery: { id: 'sur_001', name: '胆囊切除术' },
        status: 'SURGERY_IN_PROGRESS',
        scheduledStartTime: '2024-01-15T08:00:00Z',
        events: [
          {
            id: 'evt_001',
            type: 'PATIENT_IN',
            timestamp: '2024-01-15T08:00:00Z',
            description: '患者入室',
            operatorId: 'nurse_001',
          },
        ],
      });

      const events = parser.parse(jsonLog);
      expect(events).toHaveLength(1);
      expect(events[0].type).toBe('PATIENT_IN');
      expect(events[0].sessionId).toBe('sess_001');
    });

    it('should throw error for invalid JSON', () => {
      expect(() => parser.parse('not valid json')).toThrow();
    });

    it('should throw error for invalid schema', () => {
      const invalidLog = JSON.stringify({
        sessionId: 'sess_001',
        roomId: 'OR_01',
      });
      expect(() => parser.parse(invalidLog)).toThrow('Invalid JSON log schema');
    });

    it('should extract events from statusHistory when events array is empty', () => {
      const jsonLog = JSON.stringify({
        sessionId: 'sess_001',
        roomId: 'OR_01',
        patient: { id: 'p001', name: '张三' },
        surgery: { id: 'sur_001', name: '胆囊切除术' },
        status: 'PATIENT_IN',
        scheduledStartTime: '2024-01-15T08:00:00Z',
        statusHistory: [
          { status: 'SCHEDULED', timestamp: '2024-01-14T15:00:00Z', operator: 'system' },
          { status: 'PATIENT_IN', timestamp: '2024-01-15T08:00:00Z', operator: 'nurse_001' },
        ],
      });

      const events = parser.parse(jsonLog);
      expect(events).toHaveLength(2);
      expect(events[0].type).toBe('STATUS_CHANGE');
      expect(events[0].description).toBe('状态变更为 SCHEDULED');
    });
  });

  describe('toSession', () => {
    it('should convert valid JSON log to SurgerySession', () => {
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
          surgeryLevel: 2,
          estimatedDuration: 90,
        },
        status: 'SURGERY_IN_PROGRESS',
        scheduledStartTime: '2024-01-15T08:00:00Z',
        actualStartTime: '2024-01-15T08:10:00Z',
        isEmergency: false,
        notes: '患者术中生命体征平稳',
      };

      const session = parser.toSession(jsonLog);

      expect(session.id).toBe('sess_001');
      expect(session.roomId).toBe('OR_01');
      expect(session.patient.name).toBe('张三');
      expect(session.patient.gender).toBe('MALE');
      expect(session.patient.age).toBe(45);
      expect(session.surgery.name).toBe('腹腔镜胆囊切除术');
      expect(session.surgery.surgeonName).toBe('李主任');
      expect(session.status).toBe(SurgeryStatus.SURGERY_IN_PROGRESS);
      expect(session.isEmergency).toBe(false);
      expect(session.notes).toBe('患者术中生命体征平稳');
    });

    it('should throw error for invalid schema', () => {
      const invalidLog = {
        sessionId: 'sess_001',
        roomId: 'OR_01',
      };
      expect(() => parser.toSession(invalidLog)).toThrow('Invalid JSON log schema');
    });

    it('should normalize gender correctly', () => {
      const maleLog = {
        sessionId: 'sess_001',
        roomId: 'OR_01',
        patient: { id: 'p001', name: '张三', gender: '男' },
        surgery: { id: 'sur_001', name: '胆囊切除术' },
        status: 'SCHEDULED',
        scheduledStartTime: '2024-01-15T08:00:00Z',
      };
      const session = parser.toSession(maleLog);
      expect(session.patient.gender).toBe('MALE');

      const femaleLog = {
        ...maleLog,
        patient: { id: 'p002', name: '李四', gender: '女' },
      };
      const session2 = parser.toSession(femaleLog);
      expect(session2.patient.gender).toBe('FEMALE');

      const unknownLog = {
        ...maleLog,
        patient: { id: 'p003', name: '王五', gender: '未知' },
      };
      const session3 = parser.toSession(unknownLog);
      expect(session3.patient.gender).toBe('UNKNOWN');
    });

    it('should normalize status correctly', () => {
      // Test English status strings
      const statusTestCases: { input: string; expected: SurgeryStatus }[] = [
        { input: 'SCHEDULED', expected: SurgeryStatus.SCHEDULED },
        { input: 'PATIENT_IN', expected: SurgeryStatus.PATIENT_IN },
        { input: 'ANESTHESIA_INDUCING', expected: SurgeryStatus.ANESTHESIA_INDUCING },
        { input: 'SURGERY_IN_PROGRESS', expected: SurgeryStatus.SURGERY_IN_PROGRESS },
        { input: 'SURGERY_ENDED', expected: SurgeryStatus.SURGERY_ENDED },
        { input: 'ANESTHESIA_RECOVERING', expected: SurgeryStatus.ANESTHESIA_RECOVERING },
        { input: 'PATIENT_OUT', expected: SurgeryStatus.PATIENT_OUT },
      ];

      statusTestCases.forEach(({ input, expected }) => {
        const log = {
          sessionId: `sess_${input}`,
          roomId: 'OR_01',
          patient: { id: `p_${input}`, name: '张三' },
          surgery: { id: `sur_${input}`, name: '胆囊切除术' },
          status: input,
          scheduledStartTime: '2024-01-15T08:00:00Z',
        };
        const session = parser.toSession(log);
        expect(session.status).toBe(expected);
      });

      // Test Chinese status strings
      const chineseStatusTestCases: { input: string; expected: SurgeryStatus }[] = [
        { input: '已排班', expected: SurgeryStatus.SCHEDULED },
        { input: '患者入室', expected: SurgeryStatus.PATIENT_IN },
        { input: '麻醉诱导', expected: SurgeryStatus.ANESTHESIA_INDUCING },
        { input: '手术进行中', expected: SurgeryStatus.SURGERY_IN_PROGRESS },
        { input: '手术结束', expected: SurgeryStatus.SURGERY_ENDED },
        { input: '麻醉复苏', expected: SurgeryStatus.ANESTHESIA_RECOVERING },
        { input: '患者离室', expected: SurgeryStatus.PATIENT_OUT },
      ];

      chineseStatusTestCases.forEach(({ input, expected }) => {
        const log = {
          sessionId: `sess_cn_${input}`,
          roomId: 'OR_01',
          patient: { id: `p_cn_${input}`, name: '张三' },
          surgery: { id: `sur_cn_${input}`, name: '胆囊切除术' },
          status: input,
          scheduledStartTime: '2024-01-15T08:00:00Z',
        };
        const session = parser.toSession(log);
        expect(session.status).toBe(expected);
      });
    });

    it('should handle missing optional fields', () => {
      const minimalLog = {
        sessionId: 'sess_001',
        roomId: 'OR_01',
        patient: { id: 'p001' },
        surgery: { id: 'sur_001' },
        status: 'SCHEDULED',
        scheduledStartTime: '2024-01-15T08:00:00Z',
      };

      const session = parser.toSession(minimalLog);

      expect(session.id).toBe('sess_001');
      expect(session.patient.name).toBe('未知');
      expect(session.surgery.name).toBe('未知手术');
      expect(session.surgery.surgeonName).toBe('未知医生');
      expect(session.surgery.anesthesiologistName).toBe('未知麻醉医生');
      expect(session.surgery.estimatedDuration).toBe(60);
    });
  });

  describe('parseBatch', () => {
    it('should parse JSON Lines format', () => {
      const jsonl = [
        JSON.stringify({ sessionId: 'sess_001', roomId: 'OR_01', patient: { id: 'p001' }, surgery: { id: 'sur_001', name: '手术1' }, status: 'SCHEDULED', scheduledStartTime: '2024-01-15T08:00:00Z' }),
        JSON.stringify({ sessionId: 'sess_002', roomId: 'OR_02', patient: { id: 'p002' }, surgery: { id: 'sur_002', name: '手术2' }, status: 'PATIENT_IN', scheduledStartTime: '2024-01-15T09:00:00Z' }),
      ].join('\n');

      const sessions = parser.parseBatch(jsonl);
      expect(sessions).toHaveLength(2);
      expect(sessions[0].id).toBe('sess_001');
      expect(sessions[1].id).toBe('sess_002');
    });

    it('should skip invalid lines', () => {
      const jsonl = [
        JSON.stringify({ sessionId: 'sess_001', roomId: 'OR_01', patient: { id: 'p001' }, surgery: { id: 'sur_001', name: '手术1' }, status: 'SCHEDULED', scheduledStartTime: '2024-01-15T08:00:00Z' }),
        'invalid json line',
        JSON.stringify({ sessionId: 'sess_002', roomId: 'OR_02', patient: { id: 'p002' }, surgery: { id: 'sur_002', name: '手术2' }, status: 'PATIENT_IN', scheduledStartTime: '2024-01-15T09:00:00Z' }),
      ].join('\n');

      const sessions = parser.parseBatch(jsonl);
      expect(sessions).toHaveLength(2);
    });
  });

  describe('default instance', () => {
    it('should export a default parser instance', () => {
      expect(jsonAnesthesiaLogParser).toBeInstanceOf(JSONAnesthesiaLogParser);
    });
  });
});