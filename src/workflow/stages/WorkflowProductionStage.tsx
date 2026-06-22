import { useMemo, useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import BatchManagementPanel from '../../components/BatchManagementPanel';
import BatchProductionTable from '../../components/BatchProductionTable';
import LoadingSpinner from '../../components/LoadingSpinner';
import { useToast } from '../../components/Toast';
import { batchService, enquiryService } from '../../services/api';
import type { EnquiryItem, Order } from '../../types/types';
import { formatEnquiryRef } from '../workflowStages';
import { getApiErrorMessage } from '../../utils/utils';
import { AlertCircle, Factory, Package } from 'lucide-react';

type Props = {
  enquiryId: number;
  enquiryItemId: number;
  item: EnquiryItem;
  productionOrder?: Order | null;
  productionOrderConfirmed?: boolean;
  onRefresh: () => void;
  onGoToDelivery?: () => void;
};

export default function WorkflowProductionStage({
  enquiryId,
  enquiryItemId,
  item,
  productionOrder,
  productionOrderConfirmed = false,
  onRefresh,
  onGoToDelivery,
}: Props) {
  const { addToast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [savingLot, setSavingLot] = useState(false);
  const [lotNumber, setLotNumber] = useState('');
  const [lotDate, setLotDate] = useState(new Date().toISOString().slice(0, 10));
  const [lotQty, setLotQty] = useState('');
  const [lotRemarks, setLotRemarks] = useState('');

  const lotRegistered = item.lotStatus === 'Lot In' || Number(item.status) >= 9;
  const subRef = formatEnquiryRef(enquiryId, item.lineNo);
  const [lotSplitComplete, setLotSplitComplete] = useState(false);

  const lotInwardKg = Number(productionOrder?.inwardWeight ?? item.weight ?? 0);

  useEffect(() => {
    if (!lotRegistered || !enquiryItemId) return;
    void batchService.listSummaries(enquiryItemId).then((rows) => {
      const list = (Array.isArray(rows) ? rows : []) as Array<{ quantity?: number }>;
      const allocated = list.reduce((s, r) => s + Number(r.quantity ?? 0), 0);
      const total = lotInwardKg;
      if (list.length > 0 && total > 0 && allocated >= total - 0.01) {
        setLotSplitComplete(true);
      }
    }).catch(() => undefined);
  }, [lotRegistered, enquiryItemId, lotInwardKg]);

  const handleRegisterLot = async () => {
    const inwardDcNumber = lotNumber.trim();
    const inwardWeight = Number(lotQty);
    if (!inwardDcNumber || !inwardWeight || inwardWeight <= 0) {
      addToast('error', 'Lot number and quantity are required');
      return;
    }
    setSavingLot(true);
    try {
      await enquiryService.patchItemLotStatus(enquiryId, enquiryItemId, {
        lotStatus: 'Lot In',
        inwardDcNumber,
        inwardWeight,
      });
      addToast('success', 'Lot registered successfully');
      onRefresh();
    } catch (err: unknown) {
      addToast('error', getApiErrorMessage(err, 'Failed to register lot'));
    } finally {
      setSavingLot(false);
    }
  };

  const openBatchDetail = (batchId: string) => {
    const params = new URLSearchParams({
      from: 'production',
      enquiryId: String(enquiryId),
      itemId: String(enquiryItemId),
      stage: searchParams.get('stage') ?? 'production',
    });
    navigate(`/batch-details/${batchId}?${params.toString()}`);
  };

  const batchesLink = useMemo(
    () => (
      <button
        type="button"
        className="btn btn-secondary btn-sm"
        onClick={async () => {
          try {
            const batches = await batchService.list(enquiryItemId);
            if (batches.length > 0 && batches[0].batchId) {
              openBatchDetail(batches[0].batchId);
            } else {
              addToast('info', 'Create a batch below to open production detail');
            }
          } catch {
            addToast('error', 'Failed to load batches');
          }
        }}
      >
        Open batch detail
      </button>
    ),
    [enquiryItemId, enquiryId, searchParams, addToast],
  );

  if (!productionOrder) {
    return (
      <div className="workflow-stage-panel">
        <div className="workflow-info-banner workflow-info-banner--warn">
          <AlertCircle size={18} />
          Complete Convert to Order before production.
        </div>
      </div>
    );
  }

  if (!productionOrderConfirmed) {
    return (
      <div className="workflow-stage-panel">
        <div className="workflow-info-banner workflow-info-banner--warn">
          <AlertCircle size={18} />
          Confirm the production order in Convert to Order before starting production.
        </div>
      </div>
    );
  }

  return (
    <div className="workflow-stage-panel workflow-production-stage">
      <div className="workflow-stage-panel__intro">
        <h4>Production</h4>
        <p>Register inward lot, then split batches and assign machines.</p>
      </div>

      <section className="workflow-lot-registration">
        <div className="workflow-lot-registration__head">
          <Package size={20} />
          <div>
            <h5>Lot registration</h5>
            <p>Maps to existing Lot In workflow (inward DC + weight).</p>
          </div>
        </div>

        {lotRegistered ? (
          <div className="workflow-info-banner workflow-info-banner--success">
            Lot registered · {item.lotStatus} · Production enabled
          </div>
        ) : (
          <>
            <div className="workflow-info-banner workflow-info-banner--warn">
              <AlertCircle size={18} />
              Production cannot start until a lot is registered.
            </div>
            <div className="workflow-lot-form">
              <div className="form-group">
                <label className="form-label">Lot number</label>
                <input className="form-input" value={lotNumber} onChange={(e) => setLotNumber(e.target.value)} placeholder="LOT-DC10001" />
              </div>
              <div className="form-group">
                <label className="form-label">Lot date</label>
                <input type="date" className="form-input" value={lotDate} onChange={(e) => setLotDate(e.target.value)} />
              </div>
              <div className="form-group">
                <label className="form-label">Quantity (kg)</label>
                <input type="number" className="form-input" value={lotQty} onChange={(e) => setLotQty(e.target.value)} min="0.01" step="0.01" />
              </div>
              <div className="form-group">
                <label className="form-label">Remarks</label>
                <input className="form-input" value={lotRemarks} onChange={(e) => setLotRemarks(e.target.value)} placeholder="Optional notes" />
              </div>
              <button type="button" className="btn btn-primary" disabled={savingLot} onClick={() => void handleRegisterLot()}>
                {savingLot ? <LoadingSpinner size={16} /> : 'Register lot'}
              </button>
            </div>
          </>
        )}
      </section>

      <section className={`workflow-production-actions ${lotRegistered ? '' : 'workflow-production-actions--disabled'}`}>
        <div className="workflow-production-actions__head">
          <Factory size={20} />
          <h5>Batch production</h5>
          {batchesLink}
        </div>

        {!lotRegistered ? (
          <p className="workflow-muted">Register lot to enable batch creation and machine assignment.</p>
        ) : lotSplitComplete ? (
          <>
            <div className="workflow-info-banner workflow-info-banner--success" style={{ marginBottom: 16 }}>
              Lot fully split. Manage batch production below — move to delivery when routes are complete.
            </div>
            <BatchProductionTable
              enquiryId={enquiryId}
              enquiryItemId={enquiryItemId}
              onRefresh={onRefresh}
              onGoToDelivery={onGoToDelivery}
              returnTo="production"
            />
          </>
        ) : (
          <BatchManagementPanel
            onClose={() => undefined}
            enquiryId={enquiryId}
            enquiryItemId={enquiryItemId}
            jobId={subRef}
            orderNo={productionOrder.orderNo}
            enquiryRef={subRef}
            fabricName={item.fabric?.fabricName}
            inwardDcNumber={productionOrder?.inwardDcNumber}
            lotTotalKg={lotInwardKg}
            onBatchesChanged={onRefresh}
            onLotSplitComplete={() => setLotSplitComplete(true)}
          />
        )}
      </section>
    </div>
  );
}
