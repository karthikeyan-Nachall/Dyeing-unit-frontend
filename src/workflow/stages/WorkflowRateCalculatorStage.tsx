import { useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import RateCalculator from '../../pages/RateCalculator';

type Props = {
  enquiryId: number;
  enquiryItemId: number;
};

export default function WorkflowRateCalculatorStage({ enquiryId, enquiryItemId }: Props) {
  const [, setSearchParams] = useSearchParams();
  const primedRef = useRef(false);

  useEffect(() => {
    if (primedRef.current) return;
    primedRef.current = true;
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
        <h4>Rate Calculator</h4>
        <p>Calculate recipe cost, review breakdown, save MLR, and submit to advance the pipeline.</p>
      </div>
      <RateCalculator embedded />
    </div>
  );
}
