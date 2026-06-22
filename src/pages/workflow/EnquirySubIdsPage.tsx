import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import Header from '../../components/Header';
import LoadingSpinner from '../../components/LoadingSpinner';
import { enquiryService, labCardService } from '../../services/api';
import type { Enquiry, EnquiryItem } from '../../types/types';
import { ENQUIRY_STATUS } from '../../types/types';
import { deriveItemStageLabel, formatEnquiryRef } from '../../workflow/workflowStages';

function lineStageLabel(item: EnquiryItem, labMap: Record<number, string | null>): string {
  return deriveItemStageLabel({
    itemStatus: Number(item.status ?? 0),
    labCardStatus: labMap[Number(item.id)] ?? item.labCardStatus,
  });
}

export default function EnquirySubIdsPage() {
  const { enquiryId } = useParams<{ enquiryId: string }>();
  const navigate = useNavigate();
  const [enquiry, setEnquiry] = useState<Enquiry | null>(null);
  const [labMap, setLabMap] = useState<Record<number, string | null>>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!enquiryId) return;
    void (async () => {
      setLoading(true);
      try {
        const data = await enquiryService.getById(Number(enquiryId), {
          include: [
            { relation: 'items', scope: { include: [{ relation: 'fabric' }, { relation: 'color' }] } },
          ],
        });
        setEnquiry(data);
        const items = (data.items ?? []) as EnquiryItem[];
        const itemIds = items.map((i) => Number(i.id)).filter((id) => !Number.isNaN(id));
        try {
          const map = itemIds.length ? await labCardService.getStatusMap(itemIds) : {};
          setLabMap(map ?? {});
        } catch {
          setLabMap({});
        }
      } finally {
        setLoading(false);
      }
    })();
  }, [enquiryId]);

  if (loading) return <LoadingSpinner />;
  if (!enquiry) {
    return <div className="page-content empty-state">Enquiry not found.</div>;
  }

  const ref = formatEnquiryRef(Number(enquiry.id));
  const items = enquiry.items ?? [];

  return (
    <>
      <Header
        breadcrumbs={[
          { label: 'Enquiry', onClick: () => navigate('/enquiry') },
          { label: ref, active: true },
        ]}
        showSearch={false}
      />
      <div className="page-content workflow-page">
        <div className="workflow-page__title-row">
          <div>
            <h2>{ref}</h2>
            <p>{enquiry.companyName || enquiry.customerName || 'Customer'} · {items.length} sub ID(s)</p>
          </div>
        </div>

        <div className="erp-table-shell">
          <div className="erp-table-scroll">
            <table className="data-table erp-data-table">
              <thead>
                <tr>
                  <th>Enquiry Sub ID</th>
                  <th>Fabric</th>
                  <th>Color</th>
                  <th>Status</th>
                  <th>Workflow</th>
                </tr>
              </thead>
              <tbody>
                {items.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="empty-state">
                      No line items on this enquiry.
                    </td>
                  </tr>
                ) : (
                  items.map((item) => (
                    <tr
                      key={item.id}
                      className="workflow-clickable-row"
                      onClick={() => navigate(`/enquiry/${enquiry.id}/items/${item.id}`)}
                    >
                      <td style={{ fontWeight: 700, color: 'var(--color-primary)' }}>
                        {formatEnquiryRef(Number(enquiry.id), item.lineNo)}
                      </td>
                      <td>{item.fabric?.fabricName || '—'}</td>
                      <td>{item.color?.colorName || '—'}</td>
                      <td>
                        <span className="badge badge-info">
                          {ENQUIRY_STATUS[item.status as keyof typeof ENQUIRY_STATUS] ?? '—'}
                        </span>
                      </td>
                      <td>{lineStageLabel(item, labMap)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </>
  );
}
