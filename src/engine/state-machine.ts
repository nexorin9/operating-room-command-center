import { SurgeryStatus } from './surgery-state';

/**
 * 状态转换规则定义
 * 定义哪些状态转换是合法的
 */
const VALID_TRANSITIONS: Map<SurgeryStatus, SurgeryStatus[]> = new Map([
  // 排班状态可以转换到：患者入室
  [SurgeryStatus.SCHEDULED, [SurgeryStatus.PATIENT_IN]],
  // 患者入室可以转换到：麻醉诱导
  [SurgeryStatus.PATIENT_IN, [SurgeryStatus.ANESTHESIA_INDUCING]],
  // 麻醉诱导可以转换到：手术进行中
  [SurgeryStatus.ANESTHESIA_INDUCING, [SurgeryStatus.SURGERY_IN_PROGRESS]],
  // 手术进行中可以转换到：手术结束
  [SurgeryStatus.SURGERY_IN_PROGRESS, [SurgeryStatus.SURGERY_ENDED]],
  // 手术结束可以转换到：麻醉复苏
  [SurgeryStatus.SURGERY_ENDED, [SurgeryStatus.ANESTHESIA_RECOVERING]],
  // 麻醉复苏可以转换到：患者离室
  [SurgeryStatus.ANESTHESIA_RECOVERING, [SurgeryStatus.PATIENT_OUT]],
  // 患者离室是终态，没有后续状态
  [SurgeryStatus.PATIENT_OUT, []],
]);

/**
 * 状态机类
 * 验证手术状态转换是否符合预定义规则
 */
export class StateMachine {
  /**
   * 验证从当前状态到目标状态的转换是否合法
   * @param from 当前状态
   * @param to 目标状态
   * @returns 是否为合法转换
   */
  isValidTransition(from: SurgeryStatus, to: SurgeryStatus): boolean {
    const allowedTransitions = VALID_TRANSITIONS.get(from);
    if (!allowedTransitions) {
      return false;
    }
    return allowedTransitions.includes(to);
  }

  /**
   * 获取当前状态所有可用的后续状态
   * @param currentStatus 当前状态
   * @returns 可转换的目标状态数组
   */
  getAvailableTransitions(currentStatus: SurgeryStatus): SurgeryStatus[] {
    const transitions = VALID_TRANSITIONS.get(currentStatus);
    return transitions ? [...transitions] : [];
  }

  /**
   * 检查是否为终态（不可继续转换）
   * @param status 状态
   * @returns 是否为终态
   */
  isFinalState(status: SurgeryStatus): boolean {
    const transitions = VALID_TRANSITIONS.get(status);
    return !transitions || transitions.length === 0;
  }

  /**
   * 检查状态是否有效
   * @param status 状态值
   * @returns 是否为有效状态
   */
  isValidStatus(status: SurgeryStatus): boolean {
    return Object.values(SurgeryStatus).includes(status);
  }

  /**
   * 获取完整的状态转换路径
   * @param startStatus 起始状态
   * @param endStatus 目标状态
   * @returns 转换路径（如果有效），否则返回 null
   */
  getTransitionPath(startStatus: SurgeryStatus, endStatus: SurgeryStatus): SurgeryStatus[] | null {
    // 如果起始和目标相同，返回单状态路径
    if (startStatus === endStatus) {
      return [startStatus];
    }

    // BFS 查找最短路径
    const queue: { status: SurgeryStatus; path: SurgeryStatus[] }[] = [
      { status: startStatus, path: [startStatus] }
    ];
    const visited = new Set<SurgeryStatus>();

    while (queue.length > 0) {
      const { status, path } = queue.shift()!;

      if (visited.has(status)) {
        continue;
      }
      visited.add(status);

      const nextStates = this.getAvailableTransitions(status);
      for (const next of nextStates) {
        const newPath = [...path, next];

        if (next === endStatus) {
          return newPath;
        }

        if (!visited.has(next)) {
          queue.push({ status: next, path: newPath });
        }
      }
    }

    return null; // 无法到达目标状态
  }
}

// 导出单例供直接使用
export const stateMachine = new StateMachine();
