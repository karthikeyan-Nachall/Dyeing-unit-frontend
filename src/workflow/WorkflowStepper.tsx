import Stepper from '@mui/material/Stepper';
import Step from '@mui/material/Step';
import StepLabel from '@mui/material/StepLabel';
import StepButton from '@mui/material/StepButton';
import {
  WORKFLOW_STAGES,
  isStageUnlocked,
  type WorkflowSnapshot,
  type WorkflowStageId,
  getStageStatuses,
  stageStatusBadgeClass,
} from './workflowStages';

type Props = {
  activeStage: WorkflowStageId;
  snapshot: WorkflowSnapshot;
  onStageSelect: (stage: WorkflowStageId) => void;
};

export default function WorkflowStepper({ activeStage, snapshot, onStageSelect }: Props) {
  const statuses = getStageStatuses(snapshot);
  const activeIndex = WORKFLOW_STAGES.findIndex((s) => s.id === activeStage);

  return (
    <div className="workflow-stepper-shell">
      <Stepper
        activeStep={activeIndex >= 0 ? activeIndex : 0}
        alternativeLabel
        nonLinear
        sx={{
          '& .MuiStepLabel-label': { fontSize: 12, fontWeight: 600 },
          '& .MuiStepIcon-root.Mui-completed': { color: '#059669' },
          '& .MuiStepIcon-root.Mui-active': { color: '#2563eb' },
          '& .MuiStepIcon-root.Mui-disabled': { color: '#cbd5e1' },
          pb: 1,
        }}
      >
        {WORKFLOW_STAGES.map((stage) => {
          const unlocked = isStageUnlocked(stage.id, snapshot);
          const status = statuses[stage.id];
          const isActive = stage.id === activeStage;

          return (
            <Step key={stage.id} completed={status === 'completed'} disabled={!unlocked}>
              <StepButton disabled={!unlocked} onClick={() => unlocked && onStageSelect(stage.id)}>
                <StepLabel
                  optional={
                    <span className={`badge ${stageStatusBadgeClass(status)} workflow-step-badge`}>
                      {status === 'completed'
                        ? 'Completed'
                        : status === 'in_progress'
                          ? 'In Progress'
                          : unlocked
                            ? 'Pending'
                            : 'Locked'}
                    </span>
                  }
                >
                  <span className={isActive ? 'workflow-step-active-label' : undefined}>{stage.label}</span>
                </StepLabel>
              </StepButton>
            </Step>
          );
        })}
      </Stepper>
    </div>
  );
}
