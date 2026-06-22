import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Header from '../../components/Header';
import LoadingSpinner from '../../components/LoadingSpinner';
import { enquiryService } from '../../services/api';
import type { Enquiry } from '../../types/types';
import { ENQUIRY_STATUS } from '../../types/types';
import { ChevronLeft, ChevronRight, MessageSquare, Plus } from 'lucide-react';
import { formatEnquiryRef } from '../../workflow/workflowStages';

const PAGE_SIZE = 12;

function headerStatus(enquiry: Enquiry): string {
  const items = enquiry.items ?? [];
  if (items.length === 0) return 'Open';
  const max = Math.max(...items.map((i) => Number(i.status ?? 0)));
  if (max >= 12) return 'Delivered';
  if (max >= 7) return 'Quotation';
  if (max >= 4) return 'In Progress';
  return ENQUIRY_STATUS[max as keyof typeof ENQUIRY_STATUS] ?? 'In Progress';
}

export default function EnquiryListPage() {
  const navigate = useNavigate();
  const [rows, setRows] = useState<Enquiry[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);

  const fetchList = useCallback(async () => {
    setLoading(true);
    try {
      const data = await enquiryService.getAll({
        limit: PAGE_SIZE,
        skip: page * PAGE_SIZE,
        order: ['updatedAt DESC'],
        include: [{ relation: 'items' }],
      });
      setRows(Array.isArray(data) ? data : []);
      const countRes = await enquiryService.count();
      setTotal(typeof countRes === 'number' ? countRes : Number((countRes as { count?: number })?.count ?? 0));
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => {
    void fetchList();
  }, [fetchList]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <>
      <Header
        breadcrumbs={[{ label: 'Enquiry', active: true }]}
        showSearch={false}
        actions={
          <button type="button" className="btn btn-primary" onClick={() => navigate('/enquiry/new')}>
            <Plus size={16} /> New enquiry
          </button>
        }
      />
      <div className="page-content workflow-page">
        <div className="workflow-page__title-row">
          <div>
            <h2>Enquiries</h2>
            <p>Select an enquiry to view sub IDs and open the workflow pipeline.</p>
          </div>
          <span className="erp-pill">
            <MessageSquare size={14} /> {total} enquiries
          </span>
        </div>

        {loading && rows.length === 0 ? (
          <LoadingSpinner />
        ) : (
          <div className="erp-table-shell">
            <div className="erp-table-scroll">
              <table className="data-table erp-data-table">
                <thead>
                  <tr>
                    <th>Enquiry ID</th>
                    <th>Customer</th>
                    <th>Date</th>
                    <th>Status</th>
                    <th>Lines</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="empty-state">
                        No enquiries found.
                      </td>
                    </tr>
                  ) : (
                    rows.map((e) => (
                      <tr
                        key={e.id}
                        className="workflow-clickable-row"
                        onClick={() => navigate(`/enquiry/${e.id}`)}
                      >
                        <td style={{ fontWeight: 700, color: 'var(--color-primary)' }}>
                          {formatEnquiryRef(Number(e.id))}
                        </td>
                        <td>{e.companyName || e.customerName || '—'}</td>
                        <td>
                          {e.createdAt
                            ? new Date(e.createdAt).toLocaleDateString('en-GB', {
                                day: '2-digit',
                                month: 'short',
                                year: 'numeric',
                              })
                            : '—'}
                        </td>
                        <td>
                          <span className="badge badge-info">{headerStatus(e)}</span>
                        </td>
                        <td>{e.items?.length ?? 0}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {totalPages > 1 && (
          <div className="table-pagination">
            <span className="table-pagination-info">
              Page {page + 1} of {totalPages}
            </span>
            <div className="table-pagination-btns">
              <button type="button" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
                <ChevronLeft size={14} />
              </button>
              <button type="button" disabled={page >= totalPages - 1} onClick={() => setPage((p) => p + 1)}>
                <ChevronRight size={14} />
              </button>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
