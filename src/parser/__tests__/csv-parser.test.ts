/**
 * CSV 解析器测试
 */

import { CSVAnesthesiaLogParser } from '../csv-parser';
import { SurgeryStatus } from '../../engine/surgery-state';

describe('CSVAnesthesiaLogParser', () => {
  let parser: CSVAnesthesiaLogParser;

  beforeEach(() => {
    parser = new CSVAnesthesiaLogParser();
  });

  describe('parse', () => {
    it('should parse session-level CSV and return events', () => {
      const csvData = `session_id,room_id,patient_id,patient_name,patient_gender,patient_age,surgery_id,surgery_name,surgery_type,surgeon_name,anesthesiologist_name,estimated_duration,status,scheduled_start,is_emergency
sess_001,OR_01,p001,张三,MALE,45,sur_001,胆囊切除术,腹腔镜,李主任,王麻醉,90,SURGERY_IN_PROGRESS,2024-01-15T08:00:00Z,false`;

      const events = parser.parse(csvData);
      expect(events).toHaveLength(0); // Session-level CSV without event_sequence field
    });

    it('should parse event-level CSV and return events', () => {
      const csvData = `session_id,room_id,patient_id,patient_name,event_type,timestamp,description,operator_id
sess_002,OR_02,p002,李四,EVENT,2024-01-15T09:00:00Z,患者入室,nurse_001
sess_002,OR_02,p002,李四,ANESTHESIA_START,2024-01-15T09:10:00Z,开始麻醉诱导,anes_001`;

      const events = parser.parse(csvData);
      expect(events).toHaveLength(2);
      expect(events[0].type).toBe('STATUS_CHANGE'); // 'EVENT' maps to STATUS_CHANGE
      expect(events[1].type).toBe('ANESTHESIA_START');
      expect(events[0].sessionId).toBe('sess_002');
    });

    it('should return empty array for empty CSV', () => {
      const csvData = '';
      const events = parser.parse(csvData);
      expect(events).toHaveLength(0);
    });

    it('should return empty array for CSV with only headers', () => {
      const csvData = `session_id,room_id,patient_id,patient_name
sess_001,OR_01,p001,张三`;
      const events = parser.parse(csvData);
      expect(events).toHaveLength(0);
    });

    it('should handle quoted fields with commas', () => {
      const csvData = `session_id,room_id,patient_name,event_type,timestamp
sess_001,OR_01,"张,三",PATIENT_IN,2024-01-15T08:00:00Z`;

      const events = parser.parse(csvData);
      expect(events).toHaveLength(1);
    });

    it('should normalize Chinese event types', () => {
      const csvData = `session_id,room_id,patient_id,patient_name,event_type,timestamp,description
sess_001,OR_01,p001,张三,患者入室,2024-01-15T08:00:00Z,患者进入手术室`;

      const events = parser.parse(csvData);
      expect(events).toHaveLength(1);
      expect(events[0].type).toBe('PATIENT_IN');
    });

    it('should handle escaped quotes in CSV', () => {
      const csvData = `session_id,room_id,patient_name,event_type,timestamp
sess_001,OR_01,"张三 ""nickname""",PATIENT_IN,2024-01-15T08:00:00Z`;

      const events = parser.parse(csvData);
      expect(events).toHaveLength(1);
    });
  });

  describe('toSession', () => {
    it('should convert session-level CSV row to SurgerySession', () => {
      const csvData = `session_id,room_id,patient_id,patient_name,patient_gender,patient_age,patient_bed,diagnosis,surgery_id,surgery_name,surgery_type,surgeon_id,surgeon_name,anesthesiologist_id,anesthesiologist_name,circulating_nurse,scrub_nurse,surgery_level,estimated_duration,status,scheduled_start,actual_start,is_emergency,notes
sess_001,OR_01,p001,张三,MALE,45,ICU-101,胆囊结石,surg_001,腹腔镜胆囊切除术,腹腔镜,doc_001,李主任,anes_001,王麻醉,nurse_001,nurse_002,2,90,PATIENT_IN,2024-01-15T08:00:00Z,2024-01-15T08:10:00Z,false,患者状态良好`;

      const sessions = parser.parseBatch(csvData);
      expect(sessions).toHaveLength(1);
      expect(sessions[0].id).toBe('sess_001');
      expect(sessions[0].roomId).toBe('OR_01');
      expect(sessions[0].patient.name).toBe('张三');
      expect(sessions[0].patient.gender).toBe('MALE');
      expect(sessions[0].patient.age).toBe(45);
      expect(sessions[0].surgery.name).toBe('腹腔镜胆囊切除术');
      expect(sessions[0].surgery.surgeonName).toBe('李主任');
      expect(sessions[0].status).toBe(SurgeryStatus.PATIENT_IN);
      expect(sessions[0].isEmergency).toBe(false);
    });

    it('should handle Chinese gender values', () => {
      const csvData = `session_id,room_id,patient_id,patient_name,patient_gender,patient_age,surgery_id,surgery_name,surgery_type,estimated_duration,status,scheduled_start
sess_002,OR_02,p002,李四,女,30,sur_002,阑尾切除术,开放手术,60,SCHEDULED,2024-01-15T08:00:00Z`;

      const sessions = parser.parseBatch(csvData);
      expect(sessions).toHaveLength(1);
      expect(sessions[0].patient.gender).toBe('FEMALE');
    });

    it('should handle Chinese status values', () => {
      const csvData = `session_id,room_id,patient_id,patient_name,patient_gender,patient_age,surgery_id,surgery_name,surgery_type,estimated_duration,status,scheduled_start
sess_003,OR_03,p003,王五,男,55,sur_003,胃癌手术,腹腔镜,120,手术进行中,2024-01-15T08:00:00Z`;

      const sessions = parser.parseBatch(csvData);
      expect(sessions).toHaveLength(1);
      expect(sessions[0].status).toBe(SurgeryStatus.SURGERY_IN_PROGRESS);
    });

    it('should handle numeric status values', () => {
      const csvData = `session_id,room_id,patient_id,patient_name,patient_gender,patient_age,surgery_id,surgery_name,surgery_type,estimated_duration,status,scheduled_start
sess_004,OR_04,p004,赵六,男,40,sur_004,手术,腹腔镜,90,3,2024-01-15T08:00:00Z`;

      const sessions = parser.parseBatch(csvData);
      expect(sessions).toHaveLength(1);
      expect(sessions[0].status).toBe(SurgeryStatus.SURGERY_IN_PROGRESS); // 3 = SURGERY_IN_PROGRESS
    });

    it('should handle male/female numeric values', () => {
      const csvData = `session_id,room_id,patient_id,patient_name,patient_gender,patient_age,surgery_id,surgery_name,surgery_type,estimated_duration,status,scheduled_start
sess_005,OR_05,p005,男1,0,35,sur_005,手术1,腹腔镜,60,SCHEDULED,2024-01-15T08:00:00Z
sess_006,OR_06,p006,女1,1,38,sur_006,手术2,腹腔镜,60,SCHEDULED,2024-01-15T08:00:00Z`;

      const sessions = parser.parseBatch(csvData);
      expect(sessions).toHaveLength(2);
      expect(sessions[0].patient.gender).toBe('MALE');
      expect(sessions[1].patient.gender).toBe('FEMALE');
    });

    it('should handle missing optional fields', () => {
      const csvData = `session_id,room_id,patient_id,patient_name,surgery_name,estimated_duration,status,scheduled_start
sess_007,OR_07,p007,测试患者,测试手术,60,SCHEDULED,2024-01-15T08:00:00Z`;

      const sessions = parser.parseBatch(csvData);
      expect(sessions).toHaveLength(1);
      expect(sessions[0].patient.name).toBe('测试患者');
      expect(sessions[0].surgery.name).toBe('测试手术');
      expect(sessions[0].patient.bedNumber).toBeUndefined();
    });
  });

  describe('parseBatch', () => {
    it('should parse multiple sessions from session-level CSV', () => {
      const csvData = `session_id,room_id,patient_id,patient_name,patient_gender,patient_age,surgery_name,estimated_duration,status,scheduled_start
sess_001,OR_01,p001,张三,MALE,45,手术1,90,SCHEDULED,2024-01-15T08:00:00Z
sess_002,OR_02,p002,李四,FEMALE,30,手术2,60,SCHEDULED,2024-01-15T09:00:00Z`;

      const sessions = parser.parseBatch(csvData);
      expect(sessions).toHaveLength(2);
      expect(sessions[0].id).toBe('sess_001');
      expect(sessions[1].id).toBe('sess_002');
    });

    it('should aggregate event-level CSV by session_id', () => {
      const csvData = `session_id,room_id,patient_id,patient_name,event_type,timestamp,description,operator_id
sess_003,OR_03,p003,王五,PATIENT_IN,2024-01-15T08:00:00Z,患者入室,nurse_001
sess_003,OR_03,p003,王五,ANESTHESIA_START,2024-01-15T08:10:00Z,开始麻醉,anes_001
sess_003,OR_03,p003,王五,ANESTHESIA_END,2024-01-15T08:30:00Z,麻醉完成,anes_001
sess_004,OR_04,p004,赵六,PATIENT_IN,2024-01-15T09:00:00Z,患者入室,nurse_002`;

      const sessions = parser.parseBatch(csvData);
      expect(sessions).toHaveLength(2);

      // sess_003 should have 3 events
      const sess003 = sessions.find(s => s.id === 'sess_003');
      expect(sess003).toBeDefined();
      expect(sess003!.events).toHaveLength(3);

      // sess_004 should have 1 event
      const sess004 = sessions.find(s => s.id === 'sess_004');
      expect(sess004).toBeDefined();
      expect(sess004!.events).toHaveLength(1);
    });

    it('should return empty array for empty CSV', () => {
      const sessions = parser.parseBatch('');
      expect(sessions).toHaveLength(0);
    });

    it('should handle mixed case header field names', () => {
      const csvData = `Session_ID,Room_ID,Patient_ID,Patient_Name,Patient_Gender,Patient_Age,Surgery_Name,Estimated_Duration,Status,Scheduled_Start
sess_001,OR_01,p001,张三,MALE,45,手术,60,SCHEDULED,2024-01-15T08:00:00Z`;

      const sessions = parser.parseBatch(csvData);
      expect(sessions).toHaveLength(1);
      expect(sessions[0].id).toBe('sess_001');
    });

    it('should handle alternate field name formats', () => {
      const csvData = `sessionId,roomId,patientId,patientName,patientGender,patientAge,surgeryId,surgeryName,surgeryType,surgeonId,surgeonName,anesthesiologistId,anesthesiologistName,estimatedDuration,status,scheduledStartTime
sess_001,OR_01,p001,张三,MALE,45,sur_001,胆囊手术,腹腔镜,doc_001,李主任,anes_001,王麻,90,PATIENT_IN,2024-01-15T08:00:00Z`;

      const sessions = parser.parseBatch(csvData);
      expect(sessions).toHaveLength(1);
      expect(sessions[0].id).toBe('sess_001');
      expect(sessions[0].roomId).toBe('OR_01');
    });

    it('should handle emergency flag variations', () => {
      const csvData = `session_id,room_id,patient_id,patient_name,surgery_name,estimated_duration,status,scheduled_start,is_emergency
sess_001,OR_01,p001,张三,手术1,60,SCHEDULED,2024-01-15T08:00:00Z,true
sess_002,OR_02,p002,李四,手术2,60,SCHEDULED,2024-01-15T08:00:00Z,false
sess_003,OR_03,p003,王五,手术3,60,SCHEDULED,2024-01-15T08:00:00Z,1`;

      const sessions = parser.parseBatch(csvData);
      expect(sessions).toHaveLength(3);
      expect(sessions[0].isEmergency).toBe(true);
      expect(sessions[1].isEmergency).toBe(false);
      expect(sessions[2].isEmergency).toBe(true);
    });
  });

  describe('event type normalization', () => {
    it('should normalize all standard event types', () => {
      const eventTypes = [
        'STATUS_CHANGE', 'ANESTHESIA_START', 'ANESTHESIA_END',
        'SURGERY_START', 'SURGERY_END', 'PATIENT_IN', 'PATIENT_OUT',
        'EMERGENCY', 'COMMENT'
      ];

      const csvData = `session_id,room_id,patient_id,patient_name,event_type,timestamp,description
sess_001,OR_01,p001,张三,${eventTypes.join(',2024-01-15T08:00:00Z,desc\nsess_001,OR_01,p001,张三,')}sess_001,OR_01,p001,张三,COMMENT,2024-01-15T08:00:00Z,备注`;

      const events = parser.parse(csvData);
      expect(events).toHaveLength(eventTypes.length);
    });

    it('should normalize Chinese event types', () => {
      const csvData = `session_id,room_id,patient_id,patient_name,event_type,timestamp,description
sess_001,OR_01,p001,张三,麻醉开始,2024-01-15T08:00:00Z,开始麻醉
sess_001,OR_01,p001,张三,手术开始,2024-01-15T08:30:00Z,开始手术`;

      const events = parser.parse(csvData);
      expect(events[0].type).toBe('ANESTHESIA_START');
      expect(events[1].type).toBe('SURGERY_START');
    });
  });

  describe('surgery level parsing', () => {
    it('should parse surgery level 1-4', () => {
      const csvData = `session_id,room_id,patient_id,patient_name,surgery_name,estimated_duration,status,scheduled_start,surgery_level
sess_001,OR_01,p001,张三,手术1,60,SCHEDULED,2024-01-15T08:00:00Z,1
sess_002,OR_02,p002,李四,手术2,60,SCHEDULED,2024-01-15T08:00:00Z,2
sess_003,OR_03,p003,王五,手术3,60,SCHEDULED,2024-01-15T08:00:00Z,3
sess_004,OR_04,p004,赵六,手术4,60,SCHEDULED,2024-01-15T08:00:00Z,4`;

      const sessions = parser.parseBatch(csvData);
      expect(sessions).toHaveLength(4);
      expect(sessions[0].surgery.surgeryLevel).toBe(1);
      expect(sessions[1].surgery.surgeryLevel).toBe(2);
      expect(sessions[2].surgery.surgeryLevel).toBe(3);
      expect(sessions[3].surgery.surgeryLevel).toBe(4);
    });
  });
});