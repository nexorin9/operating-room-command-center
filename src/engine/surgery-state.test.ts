import {
  SurgeryStatus,
  SurgeryStatusText,
  SurgeryStatusColor,
} from './surgery-state';

describe('SurgeryStatus 枚举', () => {
  it('应该包含所有预期的手术状态', () => {
    expect(SurgeryStatus.SCHEDULED).toBe('SCHEDULED');
    expect(SurgeryStatus.PATIENT_IN).toBe('PATIENT_IN');
    expect(SurgeryStatus.ANESTHESIA_INDUCING).toBe('ANESTHESIA_INDUCING');
    expect(SurgeryStatus.SURGERY_IN_PROGRESS).toBe('SURGERY_IN_PROGRESS');
    expect(SurgeryStatus.SURGERY_ENDED).toBe('SURGERY_ENDED');
    expect(SurgeryStatus.ANESTHESIA_RECOVERING).toBe('ANESTHESIA_RECOVERING');
    expect(SurgeryStatus.PATIENT_OUT).toBe('PATIENT_OUT');
  });

  it('应该有7个状态值', () => {
    const statusValues = Object.values(SurgeryStatus);
    expect(statusValues).toHaveLength(7);
  });

  it('每个状态应该有对应的中文描述', () => {
    expect(SurgeryStatusText[SurgeryStatus.SCHEDULED]).toBe('已排班');
    expect(SurgeryStatusText[SurgeryStatus.PATIENT_IN]).toBe('患者入室');
    expect(SurgeryStatusText[SurgeryStatus.ANESTHESIA_INDUCING]).toBe('麻醉诱导');
    expect(SurgeryStatusText[SurgeryStatus.SURGERY_IN_PROGRESS]).toBe('手术进行中');
    expect(SurgeryStatusText[SurgeryStatus.SURGERY_ENDED]).toBe('手术结束');
    expect(SurgeryStatusText[SurgeryStatus.ANESTHESIA_RECOVERING]).toBe('麻醉复苏');
    expect(SurgeryStatusText[SurgeryStatus.PATIENT_OUT]).toBe('患者离室');
  });

  it('每个状态应该有对应的颜色值', () => {
    expect(SurgeryStatusColor[SurgeryStatus.SCHEDULED]).toBe('#909399');
    expect(SurgeryStatusColor[SurgeryStatus.PATIENT_IN]).toBe('#E6A23C');
    expect(SurgeryStatusColor[SurgeryStatus.ANESTHESIA_INDUCING]).toBe('#409EFF');
    expect(SurgeryStatusColor[SurgeryStatus.SURGERY_IN_PROGRESS]).toBe('#67C23A');
    expect(SurgeryStatusColor[SurgeryStatus.SURGERY_ENDED]).toBe('#909399');
    expect(SurgeryStatusColor[SurgeryStatus.ANESTHESIA_RECOVERING]).toBe('#E6A23C');
    expect(SurgeryStatusColor[SurgeryStatus.PATIENT_OUT]).toBe('#909399');
  });

  it('中文描述映射应该有7个条目', () => {
    expect(Object.keys(SurgeryStatusText)).toHaveLength(7);
  });

  it('颜色映射应该有7个条目', () => {
    expect(Object.keys(SurgeryStatusColor)).toHaveLength(7);
  });

  it('可以从字符串值获取枚举成员', () => {
    expect(SurgeryStatus['SCHEDULED']).toBe(SurgeryStatus.SCHEDULED);
    expect(SurgeryStatus['PATIENT_IN']).toBe(SurgeryStatus.PATIENT_IN);
  });
});
