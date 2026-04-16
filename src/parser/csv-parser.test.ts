/**
 * CSV 解析器单元测试
 */

import { CSVAnesthesiaLogParser, csvAnesthesiaLogParser } from './csv-parser';
import { SurgeryStatus } from '../engine';

describe('CSVAnesthesiaLogParser', () => {
  let parser: CSVAnesthesiaLogParser;

  beforeEach(() => {
    parser = new CSVAnesthesiaLogParser();
  });

  describe('parseCSVLine', () => {
    it('should parse simple CSV line', () => {
      const line = 'field1,field2,field3';
      const values = (parser as any).parseCSVLine(line);
      expect(values).toEqual(['field1', 'field2', 'field3']);
    });

    it('should handle quoted fields with commas', () => {
      const line = 'field1,"field with, comma",field3';
      const values = (parser as any).parseCSVLine(line);
      expect(values).toEqual(['field1', 'field with, comma', 'field3']);
    });

    it('should handle escaped quotes inside quoted fields', () => {
      const line = 'field1,"field with ""quotes"" inside",field3';
      const values = (parser as any).parseCSVLine(line);
      expect(values).toEqual(['field1', 'field with "quotes" inside', 'field3']);
    });

    it('should handle empty fields', () => {
      const line = 'field1,,field3';
      const values = (parser as any).parseCSVLine(line);
      expect(values).toEqual(['field1', '', 'field3']);
    });
  });

  describe('parse', () => {
    it('should return empty array for empty CSV', () => {
      const csv = '';
      const events = parser.parse(csv);
      expect(events).toEqual([]);
    });

    it('should return empty array for header only CSV', () => {
      const csv = 'session_id,room_id,event_type,timestamp';
      const events = parser.parse(csv);
      expect(events).toEqual([]);
    });

    it('should parse session-level CSV (returns empty events without event_sequence or events_json)', () => {
      // Session-level CSV without event_sequence or events_json fields returns 0 events
      // because extractEventsFromSessionRow only extracts events from those specific fields
      const csv = `session_id,room_id,patient_id,patient_name,patient_gender,patient_age,patient_bed,diagnosis,surgery_id,surgery_name,surgery_type,surgeon_id,surgeon_name,anesthesiologist_id,anesthesiologist_name,circulating_nurse,scrub_nurse,surgery_level,estimated_duration,status,scheduled_start,actual_start,is_emergency,notes
sess_csv_001,OR_03,p007,王五,MALE,58,ICU-202,胃癌晚期,surg_007,腹腔镜胃癌根治术,腹腔镜,doc_003,张主任,anes_002,赵麻醉,nurse_005,nurse_006,2,120,SURGERY_IN_PROGRESS,2024-01-15T08:00:00Z,2024-01-15T08:15:00Z,false,患者术中生命体征平稳`;

      const events = parser.parse(csv);
      expect(events).toEqual([]); // No events_json or event_sequence field, so empty
    });

    it('should parse event-level CSV', () => {
      const csv = `session_id,room_id,patient_id,patient_name,event_type,timestamp,description,operator_id
sess_csv_002,OR_05,p008,p008_name,EVENT,2024-01-15T09:00:00Z,患者入室,nurse_007
sess_csv_002,OR_05,p008,p008_name,ANESTHESIA_START,2024-01-15T09:10:00Z,开始麻醉诱导,anes_003`;

      const events = parser.parse(csv);
      expect(events).toHaveLength(2);
      expect(events[0].type).toBe('STATUS_CHANGE'); // EVENT normalizes to STATUS_CHANGE
      expect(events[1].type).toBe('ANESTHESIA_START');
    });
  });

  describe('isSessionLevelCSV', () => {
    it('should detect session-level CSV', () => {
      const sessionLevelCsv = `session_id,room_id,patient_id,patient_name,surgery_id,surgery_name,status
sess_001,OR_01,p001,张三,sur_001,胆囊切除术,SCHEDULED`;

      const rows = (parser as any).parseCSV(sessionLevelCsv);
      expect((parser as any).isSessionLevelCSV(rows)).toBe(true);
    });

    it('should detect event-level CSV', () => {
      const eventLevelCsv = `session_id,room_id,event_type,timestamp,description
sess_001,OR_01,PATIENT_IN,2024-01-15T08:00:00Z,患者入室`;

      const rows = (parser as any).parseCSV(eventLevelCsv);
      expect((parser as any).isSessionLevelCSV(rows)).toBe(false);
    });
  });

  describe('toSession', () => {
    it('should convert session-level row to SurgerySession', () => {
      const csv = `session_id,room_id,patient_id,patient_name,patient_gender,patient_age,patient_bed,diagnosis,surgery_id,surgery_name,surgery_type,surgeon_id,surgeon_name,anesthesiologist_id,anesthesiologist_name,circulating_nurse,scrub_nurse,surgery_level,estimated_duration,status,scheduled_start,actual_start,is_emergency,notes
sess_001,OR_01,p001,张三,MALE,45,ICU-101,胆囊结石,surg_001,腹腔镜胆囊切除术,腹腔镜,doc_001,李主任,anes_001,王麻醉,nurse_001,nurse_002,2,90,PATIENT_IN,2024-01-15T08:00:00Z,2024-01-15T08:10:00Z,false,患者生命体征平稳`;

      const rows = (parser as any).parseCSV(csv);
      // parseCSV returns rows starting from first data row (skips header line)
      // So rows[0] is the first (and only) data row
      const session = parser.toSession(rows[0]);

      expect(session.id).toBe('sess_001');
      expect(session.roomId).toBe('OR_01');
      expect(session.patient.id).toBe('p001');
      expect(session.patient.name).toBe('张三');
      expect(session.patient.gender).toBe('MALE');
      expect(session.patient.age).toBe(45);
      expect(session.surgery.name).toBe('腹腔镜胆囊切除术');
      expect(session.surgery.surgeonName).toBe('李主任');
      expect(session.surgery.anesthesiologistName).toBe('王麻醉');
      expect(session.status).toBe(SurgeryStatus.PATIENT_IN);
    });

    it('should convert event-level row to SurgerySession', () => {
      const csv = `session_id,room_id,patient_id,patient_name,event_type,timestamp,description,operator_id
sess_001,OR_01,p001,张三,PATIENT_IN,2024-01-15T08:00:00Z,患者入室,nurse_001`;

      const rows = (parser as any).parseCSV(csv);
      // parseCSV returns rows starting from first data row (skips header line)
      // So rows[0] is the first (and only) data row
      const session = parser.toSession(rows[0]);

      expect(session.id).toBe('sess_001');
      expect(session.roomId).toBe('OR_01');
      expect(session.patient.name).toBe('张三');
      expect(session.events).toHaveLength(1);
    });
  });

  describe('parseBatch', () => {
    it('should parse session-level CSV batch', () => {
      const csv = `session_id,room_id,patient_id,patient_name,patient_gender,patient_age,patient_bed,diagnosis,surgery_id,surgery_name,surgery_type,surgeon_id,surgeon_name,anesthesiologist_id,anesthesiologist_name,circulating_nurse,scrub_nurse,surgery_level,estimated_duration,status,scheduled_start,actual_start,is_emergency,notes
sess_001,OR_01,p001,张三,MALE,45,ICU-101,胆囊结石,surg_001,胆囊切除术,腹腔镜,doc_001,李主任,anes_001,王麻醉,nurse_001,nurse_002,2,90,PATIENT_IN,2024-01-15T08:00:00Z,2024-01-15T08:10:00Z,false,备注1
sess_002,OR_02,p002,李四,FEMALE,52,ICU-102,胃癌,surg_002,胃癌根治术,开腹,doc_002,王主任,anes_002,张麻醉,nurse_003,nurse_004,3,180,SCHEDULED,2024-01-15T10:00:00Z,,false,备注2`;

      const sessions = parser.parseBatch(csv);

      expect(sessions).toHaveLength(2);
      expect(sessions[0].id).toBe('sess_001');
      expect(sessions[1].id).toBe('sess_002');
      expect(sessions[0].patient.name).toBe('张三');
      expect(sessions[1].patient.name).toBe('李四');
    });

    it('should parse event-level CSV batch', () => {
      const csv = `session_id,room_id,patient_id,patient_name,patient_gender,patient_age,surgery_id,surgery_name,event_type,timestamp,description,operator_id
sess_001,OR_01,p001,张三,MALE,45,surg_001,胆囊切除术,PATIENT_IN,2024-01-15T08:00:00Z,患者入室,nurse_001
sess_001,OR_01,p001,张三,MALE,45,surg_001,胆囊切除术,ANESTHESIA_START,2024-01-15T08:10:00Z,开始麻醉,anes_001
sess_002,OR_02,p002,李四,FEMALE,52,surg_002,胃癌根治术,SCHEDULED,2024-01-15T10:00:00Z,手术排班,system`;

      const sessions = parser.parseBatch(csv);

      expect(sessions).toHaveLength(2);
      expect(sessions[0].id).toBe('sess_001');
      expect(sessions[0].events).toHaveLength(2);
      expect(sessions[1].id).toBe('sess_002');
      expect(sessions[1].events).toHaveLength(1);
    });

    it('should return empty array for empty CSV', () => {
      const sessions = parser.parseBatch('');
      expect(sessions).toEqual([]);
    });
  });

  describe('normalizeEventType', () => {
    it('should normalize standard event types', () => {
      const types = ['STATUS_CHANGE', 'ANESTHESIA_START', 'ANESTHESIA_END', 'SURGERY_START', 'SURGERY_END', 'PATIENT_IN', 'PATIENT_OUT', 'EMERGENCY', 'COMMENT'];

      types.forEach(type => {
        const normalized = (parser as any).normalizeEventType(type);
        expect(normalized).toBe(type);
      });
    });

    it('should normalize Chinese event types', () => {
      const chineseTypes: Record<string, any> = {
        '状态变更': 'STATUS_CHANGE',
        '麻醉开始': 'ANESTHESIA_START',
        '麻醉结束': 'ANESTHESIA_END',
        '手术开始': 'SURGERY_START',
        '手术结束': 'SURGERY_END',
        '患者入室': 'PATIENT_IN',
        '患者离室': 'PATIENT_OUT',
        '紧急': 'EMERGENCY',
        '备注': 'COMMENT',
      };

      Object.entries(chineseTypes).forEach(([chinese, expected]) => {
        const normalized = (parser as any).normalizeEventType(chinese);
        expect(normalized).toBe(expected);
      });
    });

    it('should default to STATUS_CHANGE for unknown types', () => {
      const normalized = (parser as any).normalizeEventType('UNKNOWN_TYPE');
      expect(normalized).toBe('STATUS_CHANGE');
    });

    it('should return null for undefined type', () => {
      const normalized = (parser as any).normalizeEventType(undefined);
      expect(normalized).toBeNull();
    });
  });

  describe('normalizeGender', () => {
    it('should normalize standard genders', () => {
      expect((parser as any).normalizeGender('MALE')).toBe('MALE');
      expect((parser as any).normalizeGender('FEMALE')).toBe('FEMALE');
      expect((parser as any).normalizeGender('male')).toBe('MALE');
      expect((parser as any).normalizeGender('female')).toBe('FEMALE');
    });

    it('should normalize Chinese genders', () => {
      expect((parser as any).normalizeGender('男')).toBe('MALE');
      expect((parser as any).normalizeGender('女')).toBe('FEMALE');
      expect((parser as any).normalizeGender('男/女')).toBe('UNKNOWN');
    });

    it('should normalize numeric genders', () => {
      expect((parser as any).normalizeGender('0')).toBe('MALE');
      expect((parser as any).normalizeGender('1')).toBe('FEMALE');
    });

    it('should default to UNKNOWN for unknown values', () => {
      expect((parser as any).normalizeGender('unknown')).toBe('UNKNOWN');
      expect((parser as any).normalizeGender('其他')).toBe('UNKNOWN');
    });
  });

  describe('normalizeSurgeryStatus', () => {
    it('should normalize standard statuses', () => {
      const statuses = [
        SurgeryStatus.SCHEDULED,
        SurgeryStatus.PATIENT_IN,
        SurgeryStatus.ANESTHESIA_INDUCING,
        SurgeryStatus.SURGERY_IN_PROGRESS,
        SurgeryStatus.SURGERY_ENDED,
        SurgeryStatus.ANESTHESIA_RECOVERING,
        SurgeryStatus.PATIENT_OUT,
      ];

      statuses.forEach(status => {
        const normalized = (parser as any).normalizeSurgeryStatus(status);
        expect(normalized).toBe(status);
      });
    });

    it('should normalize Chinese statuses', () => {
      const chineseStatuses: Record<string, SurgeryStatus> = {
        '已排班': SurgeryStatus.SCHEDULED,
        '患者入室': SurgeryStatus.PATIENT_IN,
        '麻醉诱导': SurgeryStatus.ANESTHESIA_INDUCING,
        '手术进行中': SurgeryStatus.SURGERY_IN_PROGRESS,
        '手术结束': SurgeryStatus.SURGERY_ENDED,
        '麻醉复苏': SurgeryStatus.ANESTHESIA_RECOVERING,
        '患者离室': SurgeryStatus.PATIENT_OUT,
      };

      Object.entries(chineseStatuses).forEach(([chinese, expected]) => {
        const normalized = (parser as any).normalizeSurgeryStatus(chinese);
        expect(normalized).toBe(expected);
      });
    });

    it('should normalize numeric statuses', () => {
      const numericStatuses: Record<string, SurgeryStatus> = {
        '0': SurgeryStatus.SCHEDULED,
        '1': SurgeryStatus.PATIENT_IN,
        '2': SurgeryStatus.ANESTHESIA_INDUCING,
        '3': SurgeryStatus.SURGERY_IN_PROGRESS,
        '4': SurgeryStatus.SURGERY_ENDED,
        '5': SurgeryStatus.ANESTHESIA_RECOVERING,
        '6': SurgeryStatus.PATIENT_OUT,
      };

      Object.entries(numericStatuses).forEach(([num, expected]) => {
        const normalized = (parser as any).normalizeSurgeryStatus(num);
        expect(normalized).toBe(expected);
      });
    });

    it('should default to SCHEDULED for unknown status', () => {
      const normalized = (parser as any).normalizeSurgeryStatus('UNKNOWN_STATUS');
      expect(normalized).toBe(SurgeryStatus.SCHEDULED);
    });
  });

  describe('default instance', () => {
    it('should export a default parser instance', () => {
      expect(csvAnesthesiaLogParser).toBeInstanceOf(CSVAnesthesiaLogParser);
    });
  });
});