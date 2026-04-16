/**
 * 手术室状态枚举
 * 定义手术从预约到患者离开的完整生命周期状态
 */
export enum SurgeryStatus {
  /** 已排班，等待患者进入 */
  SCHEDULED = 'SCHEDULED',
  /** 患者进入手术室 */
  PATIENT_IN = 'PATIENT_IN',
  /** 麻醉诱导中 */
  ANESTHESIA_INDUCING = 'ANESTHESIA_INDUCING',
  /** 手术进行中 */
  SURGERY_IN_PROGRESS = 'SURGERY_IN_PROGRESS',
  /** 手术结束 */
  SURGERY_ENDED = 'SURGERY_ENDED',
  /** 麻醉复苏中 */
  ANESTHESIA_RECOVERING = 'ANESTHESIA_RECOVERING',
  /** 患者离开手术室 */
  PATIENT_OUT = 'PATIENT_OUT',
}

/**
 * 状态中文描述映射
 */
export const SurgeryStatusText: Record<SurgeryStatus, string> = {
  [SurgeryStatus.SCHEDULED]: '已排班',
  [SurgeryStatus.PATIENT_IN]: '患者入室',
  [SurgeryStatus.ANESTHESIA_INDUCING]: '麻醉诱导',
  [SurgeryStatus.SURGERY_IN_PROGRESS]: '手术进行中',
  [SurgeryStatus.SURGERY_ENDED]: '手术结束',
  [SurgeryStatus.ANESTHESIA_RECOVERING]: '麻醉复苏',
  [SurgeryStatus.PATIENT_OUT]: '患者离室',
};

/**
 * 状态颜色映射（用于前端展示）
 */
export const SurgeryStatusColor: Record<SurgeryStatus, string> = {
  [SurgeryStatus.SCHEDULED]: '#909399',    // 灰色-等待
  [SurgeryStatus.PATIENT_IN]: '#E6A23C',   // 橙色-准备
  [SurgeryStatus.ANESTHESIA_INDUCING]: '#409EFF', // 蓝色-麻醉
  [SurgeryStatus.SURGERY_IN_PROGRESS]: '#67C23A', // 绿色-进行中
  [SurgeryStatus.SURGERY_ENDED]: '#909399', // 灰色-完成
  [SurgeryStatus.ANESTHESIA_RECOVERING]: '#E6A23C', // 橙色-复苏
  [SurgeryStatus.PATIENT_OUT]: '#909399',   // 灰色-结束
};
