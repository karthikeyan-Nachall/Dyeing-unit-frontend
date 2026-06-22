import Modal from './Modal';

type Props = {
  open: boolean;
  onClose: () => void;
  onSubmit: (inwardDcNumber: string, inwardWeight: number) => void;
  saving?: boolean;
  title?: string;
};

export default function LotInwardModal({
  open,
  onClose,
  onSubmit,
  saving,
  title = 'Lot In — Inward details',
}: Props) {
  return (
    <Modal isOpen={open} onClose={onClose} title={title} width="440px">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          const inwardDcNumber = String(fd.get('inwardDcNumber') ?? '').trim();
          const inwardWeight = Number(fd.get('inwardWeight'));
          onSubmit(inwardDcNumber, inwardWeight);
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="form-group">
            <label className="form-label">
              Inward DC Number <span style={{ color: '#dc2626' }}>*</span>
            </label>
            <input
              name="inwardDcNumber"
              className="form-input"
              placeholder="LOT-DC10001"
              required
            />
          </div>
          <div className="form-group">
            <label className="form-label">
              Inward Weight (KG) <span style={{ color: '#dc2626' }}>*</span>
            </label>
            <input
              name="inwardWeight"
              type="number"
              min="0.01"
              step="0.01"
              className="form-input"
              placeholder="1000"
              required
            />
          </div>
          <div style={{ display: 'flex', gap: 12, marginTop: 8 }}>
            <button type="button" className="btn btn-secondary btn-full" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary btn-full" disabled={saving}>
              {saving ? 'Saving…' : 'Save Lot In'}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
