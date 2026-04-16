/**
 * 日志处理器测试
 */

import { LogProcessor } from '../log-processor';
import { SurgeryStatus } from '../engine/surgery-state';

describe('LogProcessor', () => {
  let processor: LogProcessor;

  beforeEach(() => {
    processor = new LogProcessor();
  });

  describe('构造函数和内置解析器', () => {
    it('应自动注册内置解析器', () => {
      const formats = processor.getSupportedFormats();
      expect(formats).toContain('json');
      expect(formats).toContain('csv');
    });

    it('不使用 autoRegisterBuiltin 时不应注册内置解析器', () => {
      const customProcessor = new LogProcessor({ autoRegisterBuiltin: false });
      const formats = customProcessor.getSupportedFormats();
      expect(formats).toHaveLength(0);
    });
  });

  describe('registerParser', () => {
    it('应正确注册自定义解析器', () => {
      const mockParser = {
        parse: jest.fn(),
        toSession: jest.fn(),
      };
      processor.registerParser('custom', mockParser as any, ['.custom'], '自定义解析器');
      expect(processor.getSupportedFormats()).toContain('custom');
    });

    it('应允许注册多个扩展名', () => {
      const mockParser = {
        parse: jest.fn(),
        toSession: jest.fn(),
      };
      processor.registerParser('test', mockParser as any, ['.test', '.tst']);
      expect(processor.getSupportedFormats()).toContain('test');
    });
  });

  describe('detectFormat', () => {
    it('应正确检测 JSON 文件', () => {
      expect(processor.detectFormat('data.json')).toBe('json');
      expect(processor.detectFormat('data.JSON')).toBe('json');
      expect(processor.detectFormat('data.jsonl')).toBe('json');
    });

    it('应正确检测 CSV 文件', () => {
      expect(processor.detectFormat('data.csv')).toBe('csv');
      expect(processor.detectFormat('data.CSV')).toBe('csv');
      expect(processor.detectFormat('data.tsv')).toBe('csv');
    });

    it('应返回 undefined 对于不支持的格式', () => {
      expect(processor.detectFormat('data.xml')).toBeUndefined();
      expect(processor.detectFormat('data.txt')).toBeUndefined();
    });
  });

  describe('processString', () => {
    it('应正确解析 JSON 格式单个对象', () => {
      const jsonContent = JSON.stringify({
        sessionId: 'sess_001',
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
          surgeryType: '腹腔镜手术',
          surgeonName: '张医生',
          anesthesiologistName: '李医生',
        },
        status: 'SCHEDULED',
        scheduledStartTime: '2024-01-15T08:00:00Z',
      });

      const sessions = processor.processString(jsonContent, 'json');
      expect(sessions).toHaveLength(1);
      expect(sessions[0].id).toBe('sess_001');
      expect(sessions[0].roomId).toBe('OR_01');
    });

    it('应正确解析 JSON 格式数组', () => {
      const jsonContent = JSON.stringify([
        {
          sessionId: 'sess_001',
          roomId: 'OR_01',
          patient: { id: 'p001', name: '张三', gender: 'MALE', age: 45 },
          surgery: { id: 'sur_001', name: '手术1', surgeryType: '类型', surgeonName: '医生', anesthesiologistName: '麻醉' },
          status: 'SCHEDULED',
          scheduledStartTime: '2024-01-15T08:00:00Z',
        },
        {
          sessionId: 'sess_002',
          roomId: 'OR_02',
          patient: { id: 'p002', name: '李四', gender: 'FEMALE', age: 50 },
          surgery: { id: 'sur_002', name: '手术2', surgeryType: '类型', surgeonName: '医生', anesthesiologistName: '麻醉' },
          status: 'PATIENT_IN',
          scheduledStartTime: '2024-01-15T09:00:00Z',
        },
      ]);

      const sessions = processor.processString(jsonContent, 'json');
      expect(sessions).toHaveLength(2);
      expect(sessions[0].id).toBe('sess_001');
      expect(sessions[1].id).toBe('sess_002');
    });

    it('应正确解析 JSON Lines 格式', () => {
      const jsonlContent = `{"sessionId": "sess_001", "roomId": "OR_01", "patient": {"id": "p001", "name": "张三", "gender": "MALE", "age": 45}, "surgery": {"id": "sur_001", "name": "手术1", "surgeryType": "类型", "surgeonName": "医生", "anesthesiologistName": "麻醉"}, "status": "SCHEDULED", "scheduledStartTime": "2024-01-15T08:00:00Z"}
{"sessionId": "sess_002", "roomId": "OR_02", "patient": {"id": "p002", "name": "李四", "gender": "FEMALE", "age": 50}, "surgery": {"id": "sur_002", "name": "手术2", "surgeryType": "类型", "surgeonName": "医生", "anesthesiologistName": "麻醉"}, "status": "PATIENT_IN", "scheduledStartTime": "2024-01-15T09:00:00Z"}`;

      const sessions = processor.processString(jsonlContent, 'json');
      expect(sessions).toHaveLength(2);
      expect(sessions[0].id).toBe('sess_001');
      expect(sessions[1].id).toBe('sess_002');
    });

    it('应正确解析 CSV 格式', () => {
      const csvContent = `session_id,room_id,patient_id,patient_name,patient_gender,patient_age,surgery_id,surgery_name,surgery_type,surgeon_name,anesthesiologist_name,status,scheduled_start
sess_001,OR_01,p001,张三,MALE,45,sur_001,腹腔镜胆囊切除术,腹腔镜手术,张医生,李医生,SCHEDULED,2024-01-15T08:00:00Z
sess_002,OR_02,p002,李四,FEMALE,50,sur_002,阑尾切除术,开腹手术,王医生,赵医生,PATIENT_IN,2024-01-15T09:00:00Z`;

      const sessions = processor.processString(csvContent, 'csv');
      expect(sessions).toHaveLength(2);
      expect(sessions[0].id).toBe('sess_001');
      expect(sessions[0].patient.name).toBe('张三');
      expect(sessions[1].id).toBe('sess_002');
      expect(sessions[1].patient.name).toBe('李四');
    });

    it('应对不支持的格式抛出错误', () => {
      expect(() => {
        processor.processString('some content', 'unsupported');
      }).toThrow('Parser not registered for format: unsupported');
    });

    it('应处理 CSV 批量解析', () => {
      const csvContent = `session_id,room_id,patient_id,patient_name,patient_gender,patient_age,surgery_id,surgery_name,surgery_type,surgeon_name,anesthesiologist_name,status,scheduled_start
sess_001,OR_01,p001,张三,MALE,45,sur_001,手术1,类型1,医生1,麻醉1,SCHEDULED,2024-01-15T08:00:00Z
sess_002,OR_02,p002,李四,FEMALE,50,sur_002,手术2,类型2,医生2,麻醉2,PATIENT_IN,2024-01-15T09:00:00Z`;

      const sessions = processor.processString(csvContent, 'csv');
      expect(sessions.length).toBeGreaterThanOrEqual(2);
    });
  });

  describe('generateMockLogs', () => {
    it('应生成指定数量的 JSON 格式日志', () => {
      const logs = processor.generateMockLogs(5, 'json');
      expect(logs).toHaveLength(5);
      expect(() => JSON.parse(logs[0])).not.toThrow();
    });

    it('应生成指定数量的 JSONL 格式日志', () => {
      const logs = processor.generateMockLogs(3, 'jsonl');
      expect(logs).toHaveLength(3);
      for (const log of logs) {
        expect(() => JSON.parse(log)).not.toThrow();
      }
    });

    it('应生成指定数量的 CSV 格式日志', () => {
      const logs = processor.generateMockLogs(3, 'csv');
      expect(logs).toHaveLength(3);
      // CSV 数据行字段数（不含表头）
      expect(logs[0].split(',')).toHaveLength(20);
    });

    it('生成的 JSON 日志应包含必要字段', () => {
      const logs = processor.generateMockLogs(1, 'json');
      const log = JSON.parse(logs[0]);
      expect(log).toHaveProperty('sessionId');
      expect(log).toHaveProperty('roomId');
      expect(log).toHaveProperty('patient');
      expect(log).toHaveProperty('surgery');
      expect(log).toHaveProperty('status');
      expect(log).toHaveProperty('scheduledStartTime');
    });

    it('生成的 CSV 日志应包含必要字段', () => {
      const logs = processor.generateMockLogs(1, 'csv');
      // CSV 数据行（第一行是数据，没有表头）
      const fields = logs[0].split(',');
      expect(fields).toContain('sess_0001');
      expect(fields).toContain('OR_01');
      expect(fields).toContain('p0001');
    });
  });

  describe('processFiles', () => {
    it('应跳过不存在的文件', async () => {
      const sessions = await processor.processFiles(['nonexistent.json', 'nonexistent.csv']);
      expect(sessions).toHaveLength(0);
    });
  });
});
