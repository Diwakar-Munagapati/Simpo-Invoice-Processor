import { useEffect, useState } from 'react';

function ConfidenceField({
  id,
  label,
  type = 'text',
  step,
  value,
  confidence,
  onChange,
  placeholder
}) {
  const isLowConfidence = Number(confidence) < 80;

  return (
    <div className={`review-field ${isLowConfidence ? 'review-field--low' : ''}`}>
      <div className="review-field-header">
        <label htmlFor={id} className="field-label">
          {label}
        </label>
        <span
          className={`confidence-badge ${
            isLowConfidence ? 'confidence-badge--low' : 'confidence-badge--ok'
          }`}
        >
          {confidence}% confidence
        </span>
      </div>

      <input
        id={id}
        type={type}
        step={step}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={`text-input ${isLowConfidence ? 'text-input--low' : ''}`}
      />

      {isLowConfidence && (
        <p className="low-confidence-warning">
          Low confidence (&lt;80%) — Please verify
        </p>
      )}
    </div>
  );
}

export default function ReviewApprovalPanel({
  invoice,
  isApproving,
  approveError,
  toastMessage,
  onApprove
}) {
  const [vendorName, setVendorName] = useState('');
  const [invoiceAmount, setInvoiceAmount] = useState('');
  const [invoiceDate, setInvoiceDate] = useState('');
  const [validationError, setValidationError] = useState('');

  useEffect(() => {
    if (invoice) {
      setVendorName(invoice.vendorName ?? '');
      setInvoiceAmount(
        invoice.invoiceAmount !== undefined && invoice.invoiceAmount !== null
          ? String(invoice.invoiceAmount)
          : ''
      );
      setInvoiceDate(invoice.invoiceDate ?? '');
      setValidationError('');
    }
  }, [invoice]);

  if (!invoice) {
    return (
      <section className="card review-card review-card--empty">
        <div className="empty-state">
          <h2>Select or Upload an Invoice</h2>
          <p className="muted">
            Upload a file on the left or pick an existing record from Recent Invoices to review
            extracted fields, verify low-confidence highlights, and approve.
          </p>
        </div>
      </section>
    );
  }

  const isApproved = invoice.status === 'APPROVED';

  const handleSubmit = (event) => {
    event.preventDefault();
    const trimmedVendor = vendorName.trim();
    const trimmedDate = invoiceDate.trim();
    const numericAmount = Number(invoiceAmount);

    if (!trimmedVendor) {
      setValidationError('Vendor Name cannot be empty.');
      return;
    }
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setValidationError('Invoice Amount must be greater than 0.');
      return;
    }
    if (!trimmedDate) {
      setValidationError('Invoice Date cannot be empty.');
      return;
    }

    setValidationError('');
    onApprove(invoice.id, {
      vendorName: trimmedVendor,
      invoiceAmount: Number(numericAmount.toFixed(2)),
      invoiceDate: trimmedDate
    });
  };

  return (
    <section className="card review-card">
      <div className="review-header">
        <div>
          <span className="eyebrow">Invoice #{invoice.id}</span>
          <h2>{invoice.fileName}</h2>
        </div>
        <span
          className={`status-pill status-pill--lg ${
            isApproved ? 'status-pill--approved' : 'status-pill--pending'
          }`}
        >
          {invoice.status}
        </span>
      </div>

      {toastMessage && (
        <div className="success-banner" role="status">
          {toastMessage}
        </div>
      )}

      {(validationError || approveError) && (
        <div className="error-banner" role="alert">
          <div className="error-banner-text">
            <strong>Unable to Approve</strong>
            <p>{validationError || approveError}</p>
          </div>
        </div>
      )}

      <form className="review-form" onSubmit={handleSubmit}>
        <ConfidenceField
          id="vendor-name"
          label="Vendor Name"
          value={vendorName}
          confidence={invoice.vendorConfidence}
          onChange={setVendorName}
          placeholder="Enter vendor name"
        />

        <ConfidenceField
          id="invoice-amount"
          label="Invoice Amount (USD)"
          type="number"
          step="0.01"
          value={invoiceAmount}
          confidence={invoice.amountConfidence}
          onChange={setInvoiceAmount}
          placeholder="0.00"
        />

        <ConfidenceField
          id="invoice-date"
          label="Invoice Date"
          value={invoiceDate}
          confidence={invoice.dateConfidence}
          onChange={setInvoiceDate}
          placeholder="e.g. 4 Dec 2026"
        />

        <div className="review-footer">
          <div className="review-timestamps muted">
            <span>Created: {new Date(invoice.createdAt).toLocaleString()}</span>
            {invoice.updatedAt && (
              <span>Updated: {new Date(invoice.updatedAt).toLocaleString()}</span>
            )}
          </div>

          <button
            type="submit"
            className="btn btn-approve"
            disabled={isApproving}
          >
            {isApproving
              ? 'Saving Approval...'
              : isApproved
                ? 'Save Changes & Keep Approved'
                : 'Approve Invoice'}
          </button>
        </div>
      </form>
    </section>
  );
}
