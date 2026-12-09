import { useRef } from 'react';

const SIMULATION_MODES = [
  { value: 'normal', label: 'Normal (3s AI)' },
  { value: 'slow', label: 'Slow Response (7s)' },
  { value: 'fail', label: 'Simulate Failure' }
];

function formatCurrency(amount) {
  const num = Number(amount);
  if (!Number.isFinite(num)) return '$0.00';
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD'
  }).format(num);
}

export default function UploadQueuePanel({
  selectedFile,
  simulationMode,
  isExtracting,
  extractionError,
  invoices,
  selectedInvoiceId,
  isLoadingList,
  onSelectFile,
  onChangeMode,
  onExtract,
  onRetry,
  onSelectInvoice
}) {
  const fileInputRef = useRef(null);

  const handleFileChange = (event) => {
    const file = event.target.files?.[0] || null;
    onSelectFile(file);
  };

  const handleDrop = (event) => {
    event.preventDefault();
    const file = event.dataTransfer.files?.[0] || null;
    if (file) {
      onSelectFile(file);
    }
  };

  return (
    <aside className="left-panel">
      <section className="card upload-card">
        <div className="card-header">
          <div>
            <h2>Upload Invoice</h2>
            <p className="muted">PDF, PNG, JPG, or TXT up to 10 MB</p>
          </div>
          {isExtracting && (
            <span className="inline-badge inline-badge--info">Active</span>
          )}
        </div>

        <div
          className="dropzone"
          onDragOver={(e) => e.preventDefault()}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.png,.jpg,.jpeg,.txt"
            onChange={handleFileChange}
            className="sr-only"
          />
          {selectedFile ? (
            <div className="file-selected">
              <span className="file-name">{selectedFile.name}</span>
              <span className="file-meta">
                {(selectedFile.size / 1024).toFixed(1)} KB — Click to change file
              </span>
            </div>
          ) : (
            <div className="file-placeholder">
              <span className="upload-cta">Choose an invoice file</span>
              <span className="muted">or drag and drop here</span>
            </div>
          )}
        </div>

        <div className="mode-group">
          <label htmlFor="sim-mode" className="field-label">
            Simulation Mode
          </label>
          <select
            id="sim-mode"
            className="select-input"
            value={simulationMode}
            onChange={(e) => onChangeMode(e.target.value)}
          >
            {SIMULATION_MODES.map((mode) => (
              <option key={mode.value} value={mode.value}>
                {mode.label}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          className="btn btn-primary btn-full"
          disabled={!selectedFile || isExtracting}
          onClick={onExtract}
        >
          {isExtracting ? 'Extracting...' : 'Extract Invoice Fields'}
        </button>

        {isExtracting && (
          <div className="nonblocking-status" role="status" aria-live="polite">
            <span className="spinner" aria-hidden="true" />
            <div>
              <strong>Extracting invoice fields...</strong>
              <p className="muted">
                You can browse or review other invoices while this finishes.
              </p>
            </div>
          </div>
        )}

        {extractionError && (
          <div className="error-banner" role="alert">
            <div className="error-banner-text">
              <strong>Extraction Failed</strong>
              <p>{extractionError}</p>
            </div>
            <button
              type="button"
              className="btn btn-danger-outline"
              disabled={!selectedFile || isExtracting}
              onClick={onRetry}
            >
              Retry Extraction
            </button>
          </div>
        )}
      </section>

      <section className="card history-card">
        <div className="card-header">
          <div>
            <h2>Recent Invoices</h2>
            <p className="muted">{invoices.length} stored in MySQL</p>
          </div>
        </div>

        {isLoadingList ? (
          <p className="muted empty-copy">Loading invoice history...</p>
        ) : invoices.length === 0 ? (
          <p className="muted empty-copy">
            No invoices yet. Upload a sample invoice above to begin.
          </p>
        ) : (
          <ul className="invoice-list">
            {invoices.map((invoice) => {
              const isSelected = invoice.id === selectedInvoiceId;
              const isApproved = invoice.status === 'APPROVED';
              return (
                <li key={invoice.id}>
                  <button
                    type="button"
                    className={`invoice-row ${isSelected ? 'invoice-row--active' : ''}`}
                    onClick={() => onSelectInvoice(invoice)}
                  >
                    <div className="invoice-row-top">
                      <span className="invoice-row-vendor">{invoice.vendorName}</span>
                      <span
                        className={`status-pill ${
                          isApproved ? 'status-pill--approved' : 'status-pill--pending'
                        }`}
                      >
                        {invoice.status}
                      </span>
                    </div>
                    <div className="invoice-row-bottom">
                      <span className="invoice-row-file">
                        #{invoice.id} · {invoice.fileName}
                      </span>
                      <span className="invoice-row-amount">
                        {formatCurrency(invoice.invoiceAmount)}
                      </span>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </aside>
  );
}
