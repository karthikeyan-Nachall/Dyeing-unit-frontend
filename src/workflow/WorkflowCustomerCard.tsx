import type { Enquiry, EnquiryItem } from '../types/types';
import { ENQUIRY_STATUS } from '../types/types';
import { formatEnquiryRef } from './workflowStages';

type Props = {
  enquiry: Enquiry;
  item: EnquiryItem;
};

export default function WorkflowCustomerCard({ enquiry, item }: Props) {
  return (
    <section className="workflow-customer-card">
      <h3 className="workflow-customer-card__title">Customer information</h3>
      <div className="workflow-customer-card__grid">
        <div>
          <span>Customer</span>
          <strong>{enquiry.companyName || enquiry.customerName || '—'}</strong>
        </div>
        <div>
          <span>Contact</span>
          <strong>{enquiry.phone || enquiry.email || '—'}</strong>
        </div>
        <div>
          <span>Enquiry sub ID</span>
          <strong>{formatEnquiryRef(Number(enquiry.id), item.lineNo)}</strong>
        </div>
        <div>
          <span>Line weight</span>
          <strong>{item.weight != null ? `${item.weight} kg` : '—'}</strong>
        </div>
        <div>
          <span>Workflow status</span>
          <strong>{ENQUIRY_STATUS[item.status as keyof typeof ENQUIRY_STATUS] ?? '—'}</strong>
        </div>
        <div>
          <span>Lot status</span>
          <strong>{item.lotStatus || 'Lot Not Received'}</strong>
        </div>
      </div>
    </section>
  );
}
