import { StateMachine, stateMachine } from './state-machine';
import { SurgeryStatus } from './surgery-state';

describe('StateMachine 状态机', () => {
  let sm: StateMachine;

  beforeEach(() => {
    sm = new StateMachine();
  });

  describe('isValidTransition 状态转换验证', () => {
    it('SCHEDULED 可以转换到 PATIENT_IN', () => {
      expect(sm.isValidTransition(SurgeryStatus.SCHEDULED, SurgeryStatus.PATIENT_IN)).toBe(true);
    });

    it('PATIENT_IN 可以转换到 ANESTHESIA_INDUCING', () => {
      expect(sm.isValidTransition(SurgeryStatus.PATIENT_IN, SurgeryStatus.ANESTHESIA_INDUCING)).toBe(true);
    });

    it('ANESTHESIA_INDUCING 可以转换到 SURGERY_IN_PROGRESS', () => {
      expect(sm.isValidTransition(SurgeryStatus.ANESTHESIA_INDUCING, SurgeryStatus.SURGERY_IN_PROGRESS)).toBe(true);
    });

    it('SURGERY_IN_PROGRESS 可以转换到 SURGERY_ENDED', () => {
      expect(sm.isValidTransition(SurgeryStatus.SURGERY_IN_PROGRESS, SurgeryStatus.SURGERY_ENDED)).toBe(true);
    });

    it('SURGERY_ENDED 可以转换到 ANESTHESIA_RECOVERING', () => {
      expect(sm.isValidTransition(SurgeryStatus.SURGERY_ENDED, SurgeryStatus.ANESTHESIA_RECOVERING)).toBe(true);
    });

    it('ANESTHESIA_RECOVERING 可以转换到 PATIENT_OUT', () => {
      expect(sm.isValidTransition(SurgeryStatus.ANESTHESIA_RECOVERING, SurgeryStatus.PATIENT_OUT)).toBe(true);
    });

    it('PATIENT_OUT 是终态，不能转换到任何状态', () => {
      expect(sm.isValidTransition(SurgeryStatus.PATIENT_OUT, SurgeryStatus.SCHEDULED)).toBe(false);
      expect(sm.isValidTransition(SurgeryStatus.PATIENT_OUT, SurgeryStatus.PATIENT_IN)).toBe(false);
      expect(sm.isValidTransition(SurgeryStatus.PATIENT_OUT, SurgeryStatus.ANESTHESIA_INDUCING)).toBe(false);
    });

    it('不能跳过状态转换（如 SCHEDULED 直接到 SURGERY_IN_PROGRESS）', () => {
      expect(sm.isValidTransition(SurgeryStatus.SCHEDULED, SurgeryStatus.SURGERY_IN_PROGRESS)).toBe(false);
    });

    it('不能反向转换（如 SURGERY_IN_PROGRESS 到 PATIENT_IN）', () => {
      expect(sm.isValidTransition(SurgeryStatus.SURGERY_IN_PROGRESS, SurgeryStatus.PATIENT_IN)).toBe(false);
    });

    it('不能跳步（如 PATIENT_IN 直接到 SURGERY_ENDED）', () => {
      expect(sm.isValidTransition(SurgeryStatus.PATIENT_IN, SurgeryStatus.SURGERY_ENDED)).toBe(false);
    });

    it('相同状态之间不能转换', () => {
      expect(sm.isValidTransition(SurgeryStatus.SCHEDULED, SurgeryStatus.SCHEDULED)).toBe(false);
      expect(sm.isValidTransition(SurgeryStatus.SURGERY_IN_PROGRESS, SurgeryStatus.SURGERY_IN_PROGRESS)).toBe(false);
    });
  });

  describe('getAvailableTransitions 获取可用转换', () => {
    it('SCHEDULED 的可用转换只有 PATIENT_IN', () => {
      const transitions = sm.getAvailableTransitions(SurgeryStatus.SCHEDULED);
      expect(transitions).toEqual([SurgeryStatus.PATIENT_IN]);
    });

    it('PATIENT_OUT 没有可用转换（终态）', () => {
      const transitions = sm.getAvailableTransitions(SurgeryStatus.PATIENT_OUT);
      expect(transitions).toEqual([]);
    });

    it('每个状态应该有正确数量的可用转换', () => {
      expect(sm.getAvailableTransitions(SurgeryStatus.SCHEDULED)).toHaveLength(1);
      expect(sm.getAvailableTransitions(SurgeryStatus.PATIENT_IN)).toHaveLength(1);
      expect(sm.getAvailableTransitions(SurgeryStatus.ANESTHESIA_INDUCING)).toHaveLength(1);
      expect(sm.getAvailableTransitions(SurgeryStatus.SURGERY_IN_PROGRESS)).toHaveLength(1);
      expect(sm.getAvailableTransitions(SurgeryStatus.SURGERY_ENDED)).toHaveLength(1);
      expect(sm.getAvailableTransitions(SurgeryStatus.ANESTHESIA_RECOVERING)).toHaveLength(1);
      expect(sm.getAvailableTransitions(SurgeryStatus.PATIENT_OUT)).toHaveLength(0);
    });

    it('返回的数组应该是新的副本，不影响原数据', () => {
      const transitions = sm.getAvailableTransitions(SurgeryStatus.SCHEDULED);
      transitions.push(SurgeryStatus.SURGERY_IN_PROGRESS);
      expect(sm.getAvailableTransitions(SurgeryStatus.SCHEDULED)).toEqual([SurgeryStatus.PATIENT_IN]);
    });
  });

  describe('isFinalState 终态判断', () => {
    it('PATIENT_OUT 是终态', () => {
      expect(sm.isFinalState(SurgeryStatus.PATIENT_OUT)).toBe(true);
    });

    it('其他状态都不是终态', () => {
      expect(sm.isFinalState(SurgeryStatus.SCHEDULED)).toBe(false);
      expect(sm.isFinalState(SurgeryStatus.PATIENT_IN)).toBe(false);
      expect(sm.isFinalState(SurgeryStatus.ANESTHESIA_INDUCING)).toBe(false);
      expect(sm.isFinalState(SurgeryStatus.SURGERY_IN_PROGRESS)).toBe(false);
      expect(sm.isFinalState(SurgeryStatus.SURGERY_ENDED)).toBe(false);
      expect(sm.isFinalState(SurgeryStatus.ANESTHESIA_RECOVERING)).toBe(false);
    });
  });

  describe('isValidStatus 状态有效性验证', () => {
    it('所有枚举值都是有效的状态', () => {
      expect(sm.isValidStatus(SurgeryStatus.SCHEDULED)).toBe(true);
      expect(sm.isValidStatus(SurgeryStatus.PATIENT_IN)).toBe(true);
      expect(sm.isValidStatus(SurgeryStatus.ANESTHESIA_INDUCING)).toBe(true);
      expect(sm.isValidStatus(SurgeryStatus.SURGERY_IN_PROGRESS)).toBe(true);
      expect(sm.isValidStatus(SurgeryStatus.SURGERY_ENDED)).toBe(true);
      expect(sm.isValidStatus(SurgeryStatus.ANESTHESIA_RECOVERING)).toBe(true);
      expect(sm.isValidStatus(SurgeryStatus.PATIENT_OUT)).toBe(true);
    });

    it('无效的状态值应返回 false', () => {
      expect(sm.isValidStatus('INVALID' as SurgeryStatus)).toBe(false);
      expect(sm.isValidStatus('' as SurgeryStatus)).toBe(false);
    });
  });

  describe('getTransitionPath 获取转换路径', () => {
    it('应该返回从起点到终点的完整路径', () => {
      const path = sm.getTransitionPath(SurgeryStatus.SCHEDULED, SurgeryStatus.PATIENT_OUT);
      expect(path).toEqual([
        SurgeryStatus.SCHEDULED,
        SurgeryStatus.PATIENT_IN,
        SurgeryStatus.ANESTHESIA_INDUCING,
        SurgeryStatus.SURGERY_IN_PROGRESS,
        SurgeryStatus.SURGERY_ENDED,
        SurgeryStatus.ANESTHESIA_RECOVERING,
        SurgeryStatus.PATIENT_OUT,
      ]);
    });

    it('起点和终点相同时应返回单状态路径', () => {
      const path = sm.getTransitionPath(SurgeryStatus.SCHEDULED, SurgeryStatus.SCHEDULED);
      expect(path).toEqual([SurgeryStatus.SCHEDULED]);
    });

    it('无法到达的目标状态应返回 null', () => {
      const path = sm.getTransitionPath(SurgeryStatus.PATIENT_OUT, SurgeryStatus.SCHEDULED);
      expect(path).toBeNull();
    });

    it('应该返回最短路径', () => {
      const path = sm.getTransitionPath(SurgeryStatus.SCHEDULED, SurgeryStatus.SURGERY_IN_PROGRESS);
      expect(path).toEqual([
        SurgeryStatus.SCHEDULED,
        SurgeryStatus.PATIENT_IN,
        SurgeryStatus.ANESTHESIA_INDUCING,
        SurgeryStatus.SURGERY_IN_PROGRESS,
      ]);
    });
  });

  describe('单例导出', () => {
    it('stateMachine 单例应该存在', () => {
      expect(stateMachine).toBeDefined();
      expect(stateMachine).toBeInstanceOf(StateMachine);
    });

    it('单例应该可以正常执行所有方法', () => {
      expect(stateMachine.isValidTransition(SurgeryStatus.SCHEDULED, SurgeryStatus.PATIENT_IN)).toBe(true);
      expect(stateMachine.getAvailableTransitions(SurgeryStatus.SCHEDULED)).toEqual([SurgeryStatus.PATIENT_IN]);
      expect(stateMachine.isFinalState(SurgeryStatus.PATIENT_OUT)).toBe(true);
    });
  });
});
