import { SurgeryStatus } from '../surgery-state';
import { StateMachine } from '../state-machine';

describe('StateMachine', () => {
  let stateMachine: StateMachine;

  beforeEach(() => {
    stateMachine = new StateMachine();
  });

  describe('isValidTransition', () => {
    it('should allow valid transition from SCHEDULED to PATIENT_IN', () => {
      expect(stateMachine.isValidTransition(SurgeryStatus.SCHEDULED, SurgeryStatus.PATIENT_IN)).toBe(true);
    });

    it('should allow valid transition from PATIENT_IN to ANESTHESIA_INDUCING', () => {
      expect(stateMachine.isValidTransition(SurgeryStatus.PATIENT_IN, SurgeryStatus.ANESTHESIA_INDUCING)).toBe(true);
    });

    it('should allow valid transition from ANESTHESIA_INDUCING to SURGERY_IN_PROGRESS', () => {
      expect(stateMachine.isValidTransition(SurgeryStatus.ANESTHESIA_INDUCING, SurgeryStatus.SURGERY_IN_PROGRESS)).toBe(true);
    });

    it('should allow valid transition from SURGERY_IN_PROGRESS to SURGERY_ENDED', () => {
      expect(stateMachine.isValidTransition(SurgeryStatus.SURGERY_IN_PROGRESS, SurgeryStatus.SURGERY_ENDED)).toBe(true);
    });

    it('should allow valid transition from SURGERY_ENDED to ANESTHESIA_RECOVERING', () => {
      expect(stateMachine.isValidTransition(SurgeryStatus.SURGERY_ENDED, SurgeryStatus.ANESTHESIA_RECOVERING)).toBe(true);
    });

    it('should allow valid transition from ANESTHESIA_RECOVERING to PATIENT_OUT', () => {
      expect(stateMachine.isValidTransition(SurgeryStatus.ANESTHESIA_RECOVERING, SurgeryStatus.PATIENT_OUT)).toBe(true);
    });

    it('should not allow skipping states (e.g., SCHEDULED to SURGERY_IN_PROGRESS)', () => {
      expect(stateMachine.isValidTransition(SurgeryStatus.SCHEDULED, SurgeryStatus.SURGERY_IN_PROGRESS)).toBe(false);
    });

    it('should not allow backward transitions (e.g., PATIENT_IN to SCHEDULED)', () => {
      expect(stateMachine.isValidTransition(SurgeryStatus.PATIENT_IN, SurgeryStatus.SCHEDULED)).toBe(false);
    });

    it('should not allow transition from final state PATIENT_OUT', () => {
      expect(stateMachine.isValidTransition(SurgeryStatus.PATIENT_OUT, SurgeryStatus.SCHEDULED)).toBe(false);
    });

    it('should not allow same-state transition except for SCHEDULED', () => {
      expect(stateMachine.isValidTransition(SurgeryStatus.SCHEDULED, SurgeryStatus.SCHEDULED)).toBe(false);
    });
  });

  describe('getAvailableTransitions', () => {
    it('should return [PATIENT_IN] for SCHEDULED', () => {
      const transitions = stateMachine.getAvailableTransitions(SurgeryStatus.SCHEDULED);
      expect(transitions).toEqual([SurgeryStatus.PATIENT_IN]);
    });

    it('should return [ANESTHESIA_INDUCING] for PATIENT_IN', () => {
      const transitions = stateMachine.getAvailableTransitions(SurgeryStatus.PATIENT_IN);
      expect(transitions).toEqual([SurgeryStatus.ANESTHESIA_INDUCING]);
    });

    it('should return [SURGERY_IN_PROGRESS] for ANESTHESIA_INDUCING', () => {
      const transitions = stateMachine.getAvailableTransitions(SurgeryStatus.ANESTHESIA_INDUCING);
      expect(transitions).toEqual([SurgeryStatus.SURGERY_IN_PROGRESS]);
    });

    it('should return [SURGERY_ENDED] for SURGERY_IN_PROGRESS', () => {
      const transitions = stateMachine.getAvailableTransitions(SurgeryStatus.SURGERY_IN_PROGRESS);
      expect(transitions).toEqual([SurgeryStatus.SURGERY_ENDED]);
    });

    it('should return [ANESTHESIA_RECOVERING] for SURGERY_ENDED', () => {
      const transitions = stateMachine.getAvailableTransitions(SurgeryStatus.SURGERY_ENDED);
      expect(transitions).toEqual([SurgeryStatus.ANESTHESIA_RECOVERING]);
    });

    it('should return [PATIENT_OUT] for ANESTHESIA_RECOVERING', () => {
      const transitions = stateMachine.getAvailableTransitions(SurgeryStatus.ANESTHESIA_RECOVERING);
      expect(transitions).toEqual([SurgeryStatus.PATIENT_OUT]);
    });

    it('should return empty array for final state PATIENT_OUT', () => {
      const transitions = stateMachine.getAvailableTransitions(SurgeryStatus.PATIENT_OUT);
      expect(transitions).toEqual([]);
    });
  });

  describe('isFinalState', () => {
    it('should return true for PATIENT_OUT', () => {
      expect(stateMachine.isFinalState(SurgeryStatus.PATIENT_OUT)).toBe(true);
    });

    it('should return false for SCHEDULED', () => {
      expect(stateMachine.isFinalState(SurgeryStatus.SCHEDULED)).toBe(false);
    });

    it('should return false for SURGERY_IN_PROGRESS', () => {
      expect(stateMachine.isFinalState(SurgeryStatus.SURGERY_IN_PROGRESS)).toBe(false);
    });
  });

  describe('isValidStatus', () => {
    it('should return true for valid status', () => {
      expect(stateMachine.isValidStatus(SurgeryStatus.SCHEDULED)).toBe(true);
      expect(stateMachine.isValidStatus(SurgeryStatus.PATIENT_IN)).toBe(true);
      expect(stateMachine.isValidStatus(SurgeryStatus.SURGERY_IN_PROGRESS)).toBe(true);
    });

    it('should return false for invalid status', () => {
      expect(stateMachine.isValidStatus('INVALID' as any)).toBe(false);
    });
  });

  describe('getTransitionPath', () => {
    it('should return single-element path for same start and end', () => {
      const path = stateMachine.getTransitionPath(SurgeryStatus.SCHEDULED, SurgeryStatus.SCHEDULED);
      expect(path).toEqual([SurgeryStatus.SCHEDULED]);
    });

    it('should find valid path from SCHEDULED to PATIENT_OUT', () => {
      const path = stateMachine.getTransitionPath(SurgeryStatus.SCHEDULED, SurgeryStatus.PATIENT_OUT);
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

    it('should find path from PATIENT_IN to SURGERY_ENDED', () => {
      const path = stateMachine.getTransitionPath(SurgeryStatus.PATIENT_IN, SurgeryStatus.SURGERY_ENDED);
      expect(path).toEqual([
        SurgeryStatus.PATIENT_IN,
        SurgeryStatus.ANESTHESIA_INDUCING,
        SurgeryStatus.SURGERY_IN_PROGRESS,
        SurgeryStatus.SURGERY_ENDED,
      ]);
    });

    it('should return null for unreachable path', () => {
      const path = stateMachine.getTransitionPath(SurgeryStatus.PATIENT_OUT, SurgeryStatus.SCHEDULED);
      expect(path).toBeNull();
    });
  });
});
