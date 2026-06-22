import { useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import LabCardManagement from '../../pages/LabCardManagement';

type Props = {
  enquiryId: number;
  enquiryItemId: number;
};

export default function WorkflowLabCardStage({ enquiryId, enquiryItemId }: Props) {
  const [, setSearchParams] = useSearchParams();

  useEffect(() => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set('enquiryId', String(enquiryId));
        next.set('enquiryItemId', String(enquiryItemId));
        return next;
      },
      { replace: true },
    );
  }, [enquiryId, enquiryItemId, setSearchParams]);

  return (
    <div className="workflow-stage-panel">
      <div className="workflow-stage-panel__intro">
        <h4>Lab Card</h4>
        <p>Create, review, and select a lab card. Quotation unlocks when status is Selected.</p>
      </div>
      <LabCardManagement embedded />
    </div>
  );
}
