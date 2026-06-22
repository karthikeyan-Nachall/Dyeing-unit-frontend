import type { LabCard } from '../types/types';
import './lab-card.css';
import { useCompanySettings } from '../contexts/CompanySettingsContext';
import {
  companyFromAddress,
  parseTermsLines,
  resolveCompanyAssetUrl,
} from '../utils/companyBranding';

function formatEnquiryIdDisplay(enquiryId: number): string {
  return `ENQ${10000 + enquiryId}`;
}

function formatDate(val?: string): string {
  if (!val) return '—';
  try {
    const d = new Date(val);
    if (isNaN(d.getTime())) return '—';
    return d.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return '—';
  }
}

export interface LabCardDocumentProps {
  card: LabCard;
  printMode?: boolean;
  id?: string;
}

export default function LabCardDocument({ card, printMode, id }: LabCardDocumentProps) {
  const { settings } = useCompanySettings();
  const sampleSrc = resolveCompanyAssetUrl(card.sampleImageUrl);
  const signatureSrc = resolveCompanyAssetUrl(card.signatureImageUrl);
  const logoSrc = resolveCompanyAssetUrl(settings.logoUrl);
  const enquiryIdDisplay = formatEnquiryIdDisplay(card.enquiryId);
  const terms = parseTermsLines(settings.termsAndConditions);
  const fromAddress = companyFromAddress(settings);

  return (
    <div
      id={id}
      className={`lab-card-sheet${printMode ? ' lab-card-sheet--print' : ''}`}
    >
      <div className="lab-card-frame">
        <header className="lab-card-header">
          {logoSrc ? (
            <img
              src={logoSrc}
              alt=""
              style={{ maxHeight: 48, marginBottom: 6, objectFit: 'contain' }}
            />
          ) : null}
          <h1 className="lab-card-header__company">{settings.companyName}</h1>
          <p className="lab-card-header__title">LAB CARD</p>
        </header>

        <table className="lab-card-grid">
          <tbody>
            <tr>
              <td colSpan={2}>
                <span className="lab-card-grid__label">FROM: </span>
                <span className="lab-card-grid__value">{fromAddress}</span>
              </td>
              <td colSpan={2}>
                <span className="lab-card-grid__label">TO: </span>
                <span className="lab-card-grid__value">{card.customerName || 'Customer Name'}</span>
              </td>
            </tr>
            <tr>
              <td colSpan={2} />
              <td colSpan={2}>
                <span className="lab-card-grid__label">ADDRESS: </span>
                <span className="lab-card-grid__value">{card.customerAddress || '—'}</span>
              </td>
            </tr>
            <tr>
              <td>
                <span className="lab-card-grid__label">P.O. NO: </span>
                <span className="lab-card-grid__value">{card.poNo || 'LOT'}</span>
              </td>
              <td colSpan={3}>
                <span className="lab-card-grid__label">ENQ ID: </span>
                <span className="lab-card-grid__value">{enquiryIdDisplay}</span>
              </td>
            </tr>
            <tr>
              <td>
                <span className="lab-card-grid__label">DC NO: </span>
                <span className="lab-card-grid__value">{card.dcNo || '—'}</span>
              </td>
              <td colSpan={3}>
                <span className="lab-card-grid__label">ENQ SUB ID: </span>
                <span className="lab-card-grid__value">{card.enquirySubRef}</span>
              </td>
            </tr>
            <tr>
              <td>
                <span className="lab-card-grid__label">DC Date: </span>
                <span className="lab-card-grid__value">{formatDate(card.dcDate)}</span>
              </td>
              <td colSpan={3}>
                <span className="lab-card-grid__label">Created Date: </span>
                <span className="lab-card-grid__value">{formatDate(card.createdAt)}</span>
              </td>
            </tr>
            <tr>
              <td>
                <span className="lab-card-grid__label">FABRIC: </span>
                <span className="lab-card-grid__value">{card.fabric || '—'}</span>
              </td>
              <td colSpan={3}>
                <span className="lab-card-grid__label">COLOR: </span>
                <span className="lab-card-grid__value">{card.color || '—'}</span>
              </td>
            </tr>
            {card.mlrCode ? (
              <tr>
                <td colSpan={4}>
                  <span className="lab-card-grid__label">MLR REF: </span>
                  <span className="lab-card-grid__value">{card.mlrCode}</span>
                </td>
              </tr>
            ) : null}
            <tr className="lab-card-body-row">
              <td colSpan={4} style={{ padding: 0 }}>
                <div style={{ display: 'flex', width: '100%' }}>
                  <div className="lab-card-sample">
                    <div className="lab-card-sample__label">SAMPLE FABRIC</div>
                    <div className="lab-card-sample__image-wrap">
                      {sampleSrc ? (
                        <img
                          src={sampleSrc}
                          alt="Fabric swatch"
                          className="lab-card-sample__image"
                          crossOrigin="anonymous"
                        />
                      ) : (
                        <span className="lab-card-sample__placeholder">
                          Actual Swatch Attached
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="lab-card-observation">
                    <div className="lab-card-observation__label">OBSERVATION</div>
                    <div className="lab-card-observation__text">
                      {card.observation?.trim() || 'Actual Swatch Attached.'}
                    </div>
                  </div>
                </div>
              </td>
            </tr>
          </tbody>
        </table>

        <table className="lab-card-approval" style={{ marginTop: 0 }}>
          <tbody>
            <tr>
              <td>
                <div className="lab-card-approval__label">APPROVED BY</div>
                <div>{card.approvedBy || '—'}</div>
              </td>
              <td>
                <div className="lab-card-approval__label">SIGNATURE &amp; DATE</div>
                {signatureSrc ? (
                  <img
                    src={signatureSrc}
                    alt="Signature"
                    className="lab-card-approval__signature"
                    crossOrigin="anonymous"
                  />
                ) : null}
                <div style={{ marginTop: signatureSrc ? 4 : 0 }}>
                  {formatDate(card.approvalDate)}
                </div>
              </td>
            </tr>
          </tbody>
        </table>

        <footer className="lab-card-terms">
          <div className="lab-card-terms__title">TERMS AND CONDITIONS</div>
          <ol>
            {terms.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ol>
        </footer>
      </div>
    </div>
  );
}

export { resolveCompanyAssetUrl as resolveImageUrl, formatEnquiryIdDisplay };
