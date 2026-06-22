import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import LoadingSpinner from '../../components/LoadingSpinner';
import { Select } from '../../components/ui/select';
import { useToast } from '../../components/Toast';
import { lotService, orderService } from '../../services/api';
import type { Enquiry, EnquiryItem, Lot, Order } from '../../types/types';
import { formatEnquiryRef } from '../workflowStages';
import { getApiErrorMessage } from '../../utils/utils';
import { AlertCircle, Factory, Package } from 'lucide-react';

type Props = {
  enquiryId: number;
  enquiryItemId: number;
  enquiry?: Enquiry | null;
  item?: EnquiryItem | null;
  productionOrder?: Order | null;
  onConverted: () => void;
};

const ORDER_STATUS_OPTIONS = [
  { value: 'PENDING', label: 'Pending' },
  { value: 'CONFIRMED', label: 'Confirmed' },
] as const;

function formatCurrency(amount?: number | null): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
  }).format(Number(amount) || 0);
}

function formatDate(val?: string | null): string {
  if (!val) return '—';
  try {
    return new Date(val).toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return '—';
  }
}

export default function WorkflowConvertOrderStage({
  enquiryId,
  enquiryItemId,
  enquiry,
  item,
  productionOrder,
  onConverted,
}: Props) {
  const { addToast } = useToast();
  const navigate = useNavigate();
  const [statusUpdating, setStatusUpdating] = useState(false);
  const [lots, setLots] = useState<Lot[]>([]);
  const [lotsLoading, setLotsLoading] = useState(false);
  const [savingLot, setSavingLot] = useState(false);
  const [mappingLotId, setMappingLotId] = useState<number | null>(null);
  const [lotForm, setLotForm] = useState({
    inwardDcNumber: '',
    inwardWeight: '',
    lotFrom: 'Direct',
    remarks: 'Lot Received With Quotation',
  });

  const subRef = formatEnquiryRef(enquiryId, item?.lineNo);
  const customer = enquiry?.companyName || enquiry?.customerName || '—';
  const fabric = item?.fabric?.fabricName || productionOrder?.fabricType || '—';
  const color = item?.color?.colorName || '—';
  const qty = item?.weight != null ? `${item.weight} kg` : '—';
  const orderStatus = (productionOrder?.status || 'PENDING').toUpperCase();
  const isConfirmed = orderStatus === 'CONFIRMED';

  const loadLots = useCallback(async () => {
    setLotsLoading(true);
    try {
      const data = await lotService.getAll({
        where: { enquiryId },
        order: ['createdAt DESC'],
      });
      setLots(Array.isArray(data) ? data : []);
    } catch {
      setLots([]);
    } finally {
      setLotsLoading(false);
    }
  }, [enquiryId]);

  useEffect(() => {
    void loadLots();
  }, [loadLots]);

  const mappedLot = useMemo(
    () =>
      lots.find(
        (l) =>
          Number(l.productionOrderId) === Number(productionOrder?.id) &&
          Number(l.enquiryItemId) === enquiryItemId,
      ) ??
      lots.find((l) => Number(l.enquiryItemId) === enquiryItemId && l.lotStatus === 'Lot In'),
    [lots, productionOrder?.id, enquiryItemId],
  );

  const handleStatusChange = async (nextStatus: string) => {
    if (!productionOrder?.id) return;
    const normalized = nextStatus.toUpperCase();
    if (normalized === orderStatus) return;
    setStatusUpdating(true);
    try {
      await orderService.patch(productionOrder.id, { status: normalized });
      addToast(
        'success',
        normalized === 'CONFIRMED'
          ? 'Order confirmed — production stage is now available'
          : 'Order status updated to Pending',
      );
      onConverted();
    } catch (err: unknown) {
      addToast('error', getApiErrorMessage(err, 'Failed to update order status'));
    } finally {
      setStatusUpdating(false);
    }
  };

  const handleAddLot = async () => {
    if (!productionOrder?.id) {
      addToast('error', 'Create a production order from the Quotation stage first');
      return;
    }
    const inwardDcNumber = lotForm.inwardDcNumber.trim();
    const inwardWeight = Number(lotForm.inwardWeight);
    if (!inwardDcNumber || !inwardWeight || inwardWeight <= 0) {
      addToast('error', 'Lot number and weight are required');
      return;
    }
    setSavingLot(true);
    try {
      await lotService.create({
        enquiryId,
        enquiryItemId,
        productionOrderId: productionOrder.id,
        customerId: productionOrder.customerId,
        quotationId: productionOrder.parentQuotationOrderId,
        mlrId: productionOrder.mlrId,
        lotStatus: 'Lot In',
        lotFrom: lotForm.lotFrom,
        remarks: lotForm.remarks,
        inwardDcNumber,
        inwardWeight,
      });
      addToast('success', 'Lot mapped — status set to Lot In');
      setLotForm((prev) => ({ ...prev, inwardDcNumber: '', inwardWeight: '' }));
      onConverted();
      void loadLots();
    } catch (err: unknown) {
      addToast('error', getApiErrorMessage(err, 'Failed to add lot'));
    } finally {
      setSavingLot(false);
    }
  };

  const handleCreateEnquiryLot = async () => {
    const inwardDcNumber = lotForm.inwardDcNumber.trim();
    const inwardWeight = Number(lotForm.inwardWeight);
    if (!inwardDcNumber || !inwardWeight || inwardWeight <= 0) {
      addToast('error', 'Lot number and weight are required');
      return;
    }
    setSavingLot(true);
    try {
      await lotService.create({
        enquiryId,
        customerId: enquiry?.customerMasterId ?? productionOrder?.customerId,
        lotStatus: 'Lot Not Received',
        lotFrom: lotForm.lotFrom,
        remarks: lotForm.remarks,
        inwardDcNumber,
        inwardWeight,
      });
      addToast('success', 'Lot created for enquiry — map to this order when ready');
      setLotForm((prev) => ({ ...prev, inwardDcNumber: '', inwardWeight: '' }));
      void loadLots();
    } catch (err: unknown) {
      addToast('error', getApiErrorMessage(err, 'Failed to create lot'));
    } finally {
      setSavingLot(false);
    }
  };

  const handleMapLot = async (lotId: number) => {
    if (!productionOrder?.id) return;
    setMappingLotId(lotId);
    try {
      await lotService.mapProductionOrder(lotId, {
        productionOrderId: productionOrder.id,
        enquiryId,
        enquiryItemId,
      });
      addToast('success', 'Lot mapped — status set to Lot In');
      onConverted();
      void loadLots();
    } catch (err: unknown) {
      addToast('error', getApiErrorMessage(err, 'Failed to map lot'));
    } finally {
      setMappingLotId(null);
    }
  };

  return (
    <div className="workflow-stage-panel">
      <div className="workflow-stage-panel__intro">
        <h4>Convert to order</h4>
        <p>
          Review the production order, confirm when ready for manufacturing, and map inward lots to this
          enquiry line.
        </p>
      </div>

      {!productionOrder ? (
        <div className="workflow-info-banner workflow-info-banner--warn">
          <AlertCircle size={18} />
          No production order yet. Approve the quotation and use Move to order in the Quotation stage.
        </div>
      ) : (
        <>
          <div className="wf-xls-table-wrap">
            <div className="wf-xls-table-scroll">
              <table className="wf-xls-table workflow-convert-table">
                <thead>
                  <tr>
                    <th>Order no</th>
                    <th>Enquiry ID</th>
                    <th>Customer</th>
                    <th>Fabric</th>
                    <th>Color</th>
                    <th>Qty</th>
                    <th>Total rate</th>
                    <th>Customer DC</th>
                    <th>PO no</th>
                    <th>Lot / inward</th>
                    <th>Status</th>
                    <th>Created</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="active-row">
                    <td style={{ fontWeight: 700, color: 'var(--color-primary)' }}>
                      {productionOrder.orderNo || '—'}
                    </td>
                    <td style={{ fontWeight: 600 }}>{subRef}</td>
                    <td>{customer}</td>
                    <td>{fabric}</td>
                    <td>{color}</td>
                    <td>{qty}</td>
                    <td>
                      {formatCurrency(
                        productionOrder.calculatedRate ?? productionOrder.totalCost,
                      )}
                    </td>
                    <td>{productionOrder.custDcNo || '—'}</td>
                    <td>{productionOrder.purchaseOrderNumber || '—'}</td>
                    <td>{mappedLot?.inwardDcNumber || productionOrder.inwardDcNumber || item?.lotStatus || '—'}</td>
                    <td>
                      <Select
                        value={orderStatus === 'CONFIRMED' ? 'CONFIRMED' : 'PENDING'}
                        onValueChange={(val) => void handleStatusChange(String(val))}
                        disabled={statusUpdating}
                        options={ORDER_STATUS_OPTIONS.map((o) => ({
                          value: o.value,
                          label: o.label,
                        }))}
                      />
                    </td>
                    <td>{formatDate(productionOrder.createdAt)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {isConfirmed ? (
            <div className="workflow-info-banner workflow-info-banner--success" style={{ marginTop: 16 }}>
              Order confirmed. Continue to Production to create batches.
              <button
                type="button"
                className="btn btn-primary btn-sm"
                style={{ marginLeft: 12 }}
                onClick={() =>
                  navigate(`/enquiry/${enquiryId}/items/${enquiryItemId}?stage=production`)
                }
              >
                <Factory size={14} /> Go to production
              </button>
            </div>
          ) : (
            <div className="workflow-info-banner workflow-info-banner--warn" style={{ marginTop: 16 }}>
              Set status to Confirmed when the order is ready for production.
            </div>
          )}
        </>
      )}

      <section className="workflow-lot-registration" style={{ marginTop: 24 }}>
        <div className="workflow-lot-registration__head">
          <Package size={20} />
          <div>
            <h5>Lot mapping</h5>
            <p>
              Add a lot mapped to this order and enquiry sub ID, or create an enquiry lot and map it later.
              When mapping is complete, lot status becomes Lot In automatically.
            </p>
          </div>
        </div>

        <div className="workflow-lot-form">
          <div className="form-group">
            <label className="form-label">Lot / inward DC</label>
            <input
              className="form-input"
              value={lotForm.inwardDcNumber}
              onChange={(e) => setLotForm((p) => ({ ...p, inwardDcNumber: e.target.value }))}
              placeholder="LOT-DC10001"
            />
          </div>
          <div className="form-group">
            <label className="form-label">Weight (kg)</label>
            <input
              type="number"
              className="form-input"
              value={lotForm.inwardWeight}
              onChange={(e) => setLotForm((p) => ({ ...p, inwardWeight: e.target.value }))}
              min="0.01"
              step="0.01"
            />
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'flex-end' }}>
            <button
              type="button"
              className="btn btn-primary"
              disabled={savingLot || !productionOrder?.id}
              onClick={() => void handleAddLot()}
            >
              {savingLot ? <LoadingSpinner size={16} /> : 'Add mapped lot'}
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={savingLot}
              onClick={() => void handleCreateEnquiryLot()}
            >
              Add enquiry lot (map later)
            </button>
          </div>
        </div>

        {lotsLoading ? (
          <LoadingSpinner />
        ) : lots.length > 0 ? (
          <div className="erp-table-shell" style={{ marginTop: 16 }}>
            <table className="data-table erp-data-table">
              <thead>
                <tr>
                  <th>Lot / DC</th>
                  <th>Enquiry sub</th>
                  <th>Order</th>
                  <th>Weight</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {lots.map((lot) => {
                  const mapped =
                    Number(lot.productionOrderId) === Number(productionOrder?.id) &&
                    Number(lot.enquiryItemId) === enquiryItemId;
                  return (
                    <tr key={lot.id}>
                      <td>{lot.inwardDcNumber || '—'}</td>
                      <td>{lot.enquiryItemId ? formatEnquiryRef(enquiryId, item?.lineNo) : '—'}</td>
                      <td>{lot.productionOrderId ? `#${lot.productionOrderId}` : '—'}</td>
                      <td>{lot.inwardWeight != null ? `${lot.inwardWeight} kg` : '—'}</td>
                      <td>{lot.lotStatus}</td>
                      <td>
                        {!mapped && productionOrder?.id && lot.id ? (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            disabled={mappingLotId === lot.id}
                            onClick={() => void handleMapLot(lot.id!)}
                          >
                            {mappingLotId === lot.id ? <LoadingSpinner size={14} /> : 'Map to order'}
                          </button>
                        ) : mapped ? (
                          <span className="badge badge-success">Mapped</span>
                        ) : (
                          '—'
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>
    </div>
  );
}
