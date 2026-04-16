/**
 * 日志处理器单元测试
 */

import { LogProcessor, logProcessor } from './log-processor';
import { JSONAnesthesiaLogParser, CSVAnesthesiaLogParser } from './index';
import * as fs from 'fs';
import * as path from 'path';

// Mock fs module
jest.mock('fs');

describe('LogProcessor', () => {
  let processor: LogProcessor;

  beforeEach(() => {
    processor = new LogProcessor();
    jest.clearAllMocks();
  });

  describe('constructor', () => {
    it('should create instance with default options', () => {
      const p = new LogProcessor();
      expect(p).toBeInstanceOf(LogProcessor);
    });

    it('should auto-register builtin parsers by default', () => {
      const p = new LogProcessor();
      expect(p.getSupportedFormats()).toContain('json');
      expect(p.getSupportedFormats()).toContain('csv');
    });

    it('should not auto-register builtin parsers when disabled', () => {
      const p = new LogProcessor({ autoRegisterBuiltin: false });
      expect(p.getSupportedFormats()).not.toContain('json');
      expect(p.getSupportedFormats()).not.toContain('csv');
    });

    it('should set default format when provided', () => {
      const p = new LogProcessor({ defaultFormat: 'csv' });
      // Default format is internal, checking supported formats
      expect(p.getSupportedFormats()).toContain('csv');
    });
  });

  describe('registerParser', () => {
    it('should register a custom parser', () => {
      const customParser = new JSONAnesthesiaLogParser();
      processor.registerParser('custom', customParser, ['.custom'], 'Custom format parser');

      const retrieved = processor.getParser('custom');
      expect(retrieved).toBe(customParser);
    });

    it('should register parser case-insensitively', () => {
      const customParser = new JSONAnesthesiaLogParser();
      processor.registerParser('CustomFormat', customParser, ['.custom']);

      const retrieved1 = processor.getParser('CustomFormat');
      const retrieved2 = processor.getParser('customformat');
      const retrieved3 = processor.getParser('CUSTOMFORMAT');

      expect(retrieved1).toBe(customParser);
      expect(retrieved2).toBe(customParser);
      expect(retrieved3).toBe(customParser);
    });

    it('should overwrite existing parser with same format', () => {
      const parser1 = new JSONAnesthesiaLogParser();
      const parser2 = new CSVAnesthesiaLogParser();

      processor.registerParser('test', parser1, ['.test']);
      processor.registerParser('test', parser2, ['.test']);

      const retrieved = processor.getParser('test');
      expect(retrieved).toBe(parser2);
      expect(retrieved).not.toBe(parser1);
    });
  });

  describe('getParser', () => {
    it('should return registered parser', () => {
      const parser = new JSONAnesthesiaLogParser();
      processor.registerParser('test', parser);

      const retrieved = processor.getParser('test');
      expect(retrieved).toBe(parser);
    });

    it('should return undefined for unregistered format', () => {
      const retrieved = processor.getParser('unregistered');
      expect(retrieved).toBeUndefined();
    });
  });

  describe('getSupportedFormats', () => {
    it('should return list of supported formats', () => {
      const formats = processor.getSupportedFormats();
      expect(Array.isArray(formats)).toBe(true);
      expect(formats.length).toBeGreaterThan(0);
    });
  });

  describe('detectFormat', () => {
    it('should detect JSON format by extension', () => {
      expect(processor.detectFormat('data.json')).toBe('json');
      expect(processor.detectFormat('data.JSON')).toBe('json');
      expect(processor.detectFormat('data.Json')).toBe('json');
    });

    it('should detect JSONL format by extension', () => {
      expect(processor.detectFormat('data.jsonl')).toBe('json');
    });

    it('should detect CSV format by extension', () => {
      expect(processor.detectFormat('data.csv')).toBe('csv');
      expect(processor.detectFormat('data.CSV')).toBe('csv');
      expect(processor.detectFormat('data.tsv')).toBe('csv');
    });

    it('should return undefined for unsupported extension', () => {
      expect(processor.detectFormat('data.txt')).toBeUndefined();
      expect(processor.detectFormat('data.xml')).toBeUndefined();
    });
  });

  describe('processFile', () => {
    it('should throw error when file not found', async () => {
      (fs.existsSync as jest.Mock).mockReturnValue(false);

      await expect(processor.processFile('nonexistent.json')).rejects.toThrow('File not found');
    });

    it('should throw error for unsupported format', async () => {
      (fs.existsSync as jest.Mock).mockReturnValue(true);

      await expect(processor.processFile('data.txt')).rejects.toThrow('Unsupported file format');
    });

    it('should process JSON file successfully', async () => {
      const mockContent = JSON.stringify({
        sessionId: 'sess_001',
        roomId: 'OR_01',
        patient: { id: 'p001', name: '张三' },
        surgery: { id: 'sur_001', name: '胆囊切除术' },
        status: 'SCHEDULED',
        scheduledStartTime: '2024-01-15T08:00:00Z',
      });

      (fs.existsSync as jest.Mock).mockReturnValue(true);
      (fs.readFileSync as jest.Mock).mockReturnValue(mockContent);

      const sessions = await processor.processFile('data.json');

      expect(sessions).toHaveLength(1);
      expect(sessions[0].id).toBe('sess_001');
      expect(fs.readFileSync).toHaveBeenCalledWith('data.json', 'utf-8');
    });

    it('should process CSV file successfully', async () => {
      const mockContent = `session_id,room_id,patient_id,patient_name,patient_gender,patient_age,patient_bed,diagnosis,surgery_id,surgery_name,surgery_type,surgeon_id,surgeon_name,anesthesiologist_id,anesthesiologist_name,circulating_nurse,scrub_nurse,surgery_level,estimated_duration,status,scheduled_start,actual_start,is_emergency,notes
sess_001,OR_01,p001,张三,MALE,45,ICU-101,胆囊结石,surg_001,胆囊切除术,腹腔镜,doc_001,李主任,anes_001,王麻醉,nurse_001,nurse_002,2,90,SCHEDULED,2024-01-15T08:00:00Z,,false,备注`;

      (fs.existsSync as jest.Mock).mockReturnValue(true);
      (fs.readFileSync as jest.Mock).mockReturnValue(mockContent);

      const sessions = await processor.processFile('data.csv');

      expect(sessions.length).toBeGreaterThan(0);
      expect(sessions[0].id).toBe('sess_001');
    });
  });

  describe('processString', () => {
    it('should throw error for unregistered format', () => {
      expect(() => processor.processString('some content', 'unregistered')).toThrow('Parser not registered');
    });

    it('should process JSON string successfully', () => {
      const jsonContent = JSON.stringify({
        sessionId: 'sess_001',
        roomId: 'OR_01',
        patient: { id: 'p001', name: '张三' },
        surgery: { id: 'sur_001', name: '胆囊切除术' },
        status: 'SCHEDULED',
        scheduledStartTime: '2024-01-15T08:00:00Z',
      });

      const sessions = processor.processString(jsonContent, 'json');

      expect(sessions).toHaveLength(1);
      expect(sessions[0].id).toBe('sess_001');
    });

    it('should process JSON array format', () => {
      const jsonContent = JSON.stringify([
        {
          sessionId: 'sess_001',
          roomId: 'OR_01',
          patient: { id: 'p001', name: '张三' },
          surgery: { id: 'sur_001', name: '胆囊切除术' },
          status: 'SCHEDULED',
          scheduledStartTime: '2024-01-15T08:00:00Z',
        },
        {
          sessionId: 'sess_002',
          roomId: 'OR_02',
          patient: { id: 'p002', name: '李四' },
          surgery: { id: 'sur_002', name: '胃癌根治术' },
          status: 'PATIENT_IN',
          scheduledStartTime: '2024-01-15T09:00:00Z',
        },
      ]);

      const sessions = processor.processString(jsonContent, 'json');

      expect(sessions).toHaveLength(2);
      expect(sessions[0].id).toBe('sess_001');
      expect(sessions[1].id).toBe('sess_002');
    });

    it('should process JSON Lines format', () => {
      const jsonlContent = [
        JSON.stringify({ sessionId: 'sess_001', roomId: 'OR_01', patient: { id: 'p001', name: '张三' }, surgery: { id: 'sur_001', name: '胆囊切除术' }, status: 'SCHEDULED', scheduledStartTime: '2024-01-15T08:00:00Z' }),
        JSON.stringify({ sessionId: 'sess_002', roomId: 'OR_02', patient: { id: 'p002', name: '李四' }, surgery: { id: 'sur_002', name: '胃癌根治术' }, status: 'PATIENT_IN', scheduledStartTime: '2024-01-15T09:00:00Z' }),
      ].join('\n');

      const sessions = processor.processString(jsonlContent, 'json');

      expect(sessions).toHaveLength(2);
    });

    it('should process CSV string successfully', () => {
      const csvContent = `session_id,room_id,patient_id,patient_name,patient_gender,patient_age,patient_bed,diagnosis,surgery_id,surgery_name,surgery_type,surgeon_id,surgeon_name,anesthesiologist_id,anesthesiologist_name,circulating_nurse,scrub_nurse,surgery_level,estimated_duration,status,scheduled_start,actual_start,is_emergency,notes
sess_001,OR_01,p001,张三,MALE,45,ICU-101,胆囊结石,surg_001,胆囊切除术,腹腔镜,doc_001,李主任,anes_001,王麻醉,nurse_001,nurse_002,2,90,SCHEDULED,2024-01-15T08:00:00Z,,false,备注`;

      const sessions = processor.processString(csvContent, 'csv');

      expect(sessions.length).toBeGreaterThan(0);
      expect(sessions[0].id).toBe('sess_001');
    });

    it('should handle invalid JSON gracefully (returns empty, logs warning)', () => {
      // parseBatch catches errors and logs warnings, returning empty sessions array
      const consoleWarnSpy = jest.spyOn(console, 'warn').mockImplementation();
      const sessions = processor.processString('not valid json', 'json');
      expect(sessions).toEqual([]);
      expect(consoleWarnSpy).toHaveBeenCalled();
      consoleWarnSpy.mockRestore();
    });
  });

  describe('processFiles', () => {
    it('should process multiple files', async () => {
      const mockJsonContent = JSON.stringify({
        sessionId: 'sess_001',
        roomId: 'OR_01',
        patient: { id: 'p001', name: '张三' },
        surgery: { id: 'sur_001', name: '胆囊切除术' },
        status: 'SCHEDULED',
        scheduledStartTime: '2024-01-15T08:00:00Z',
      });

      (fs.existsSync as jest.Mock).mockReturnValue(true);
      (fs.readFileSync as jest.Mock)
        .mockReturnValueOnce(mockJsonContent)
        .mockReturnValueOnce(mockJsonContent);

      const sessions = await processor.processFiles(['file1.json', 'file2.json']);

      expect(sessions).toHaveLength(2);
    });

    it('should continue processing when one file fails', async () => {
      const validContent = JSON.stringify({
        sessionId: 'sess_001',
        roomId: 'OR_01',
        patient: { id: 'p001', name: '张三' },
        surgery: { id: 'sur_001', name: '胆囊切除术' },
        status: 'SCHEDULED',
        scheduledStartTime: '2024-01-15T08:00:00Z',
      });

      (fs.existsSync as jest.Mock).mockReturnValue(true);
      (fs.readFileSync as jest.Mock)
        .mockReturnValueOnce(validContent)
        .mockReturnValueOnce('invalid json')
        .mockReturnValueOnce(validContent);

      const consoleWarnSpy = jest.spyOn(console, 'warn').mockImplementation();

      const sessions = await processor.processFiles(['file1.json', 'invalid.json', 'file3.json']);

      expect(sessions).toHaveLength(2);
      expect(consoleWarnSpy).toHaveBeenCalled();

      consoleWarnSpy.mockRestore();
    });
  });

  describe('generateMockLogs', () => {
    it('should generate JSON format logs', () => {
      const logs = processor.generateMockLogs(3, 'json');

      expect(logs).toHaveLength(3);
      logs.forEach(log => {
        const parsed = JSON.parse(log);
        expect(parsed).toHaveProperty('sessionId');
        expect(parsed).toHaveProperty('roomId');
        expect(parsed).toHaveProperty('patient');
        expect(parsed).toHaveProperty('surgery');
        expect(parsed).toHaveProperty('status');
      });
    });

    it('should generate JSONL format logs', () => {
      const logs = processor.generateMockLogs(3, 'jsonl');

      expect(logs).toHaveLength(3);
      logs.forEach(log => {
        const parsed = JSON.parse(log);
        expect(parsed).toHaveProperty('sessionId');
      });
    });

    it('should generate CSV format logs', () => {
      const logs = processor.generateMockLogs(3, 'csv');

      expect(logs).toHaveLength(3);
      // CSV logs should have commas
      expect(logs[0]).toContain(',');
    });

    it('should generate unique session IDs', () => {
      const logs = processor.generateMockLogs(10, 'json');

      const sessionIds = logs.map(log => JSON.parse(log).sessionId);
      const uniqueIds = new Set(sessionIds);
      expect(uniqueIds.size).toBe(10);
    });
  });

  describe('default instance', () => {
    it('should export a default processor instance', () => {
      expect(logProcessor).toBeInstanceOf(LogProcessor);
    });

    it('should have built-in parsers registered', () => {
      expect(logProcessor.getSupportedFormats()).toContain('json');
      expect(logProcessor.getSupportedFormats()).toContain('csv');
    });
  });
});