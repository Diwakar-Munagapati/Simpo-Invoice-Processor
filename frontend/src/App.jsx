import { useCallback, useEffect, useState } from 'react';
import {
  approveInvoice,
  extractInvoice,
  fetchInvoices
} from './api/invoicesApi.js';
import UploadQueuePanel from './components/UploadQueuePanel.jsx';
import ReviewApprovalPanel from './components/ReviewApprovalPanel.jsx';

export default function App() {
  const [selectedFile, setSelectedFile] = useState(null);
  const [simulationMode, setSimulationMode] = useState('normal');
  const [isExtracting, setIsExtracting] = useState(false);
  const [extractionError, setExtractionError] = useState('');

  const [invoices, setInvoices] = useState([]);
  const [isLoadingList, setIsLoadingList] = useState(true);
  const [selectedInvoice, setSelectedInvoice] = useState(null);

  const [isApproving, setIsApproving] = useState(false);
  const [approveError, setApproveError] = useState('');
  const [toastMessage, setToastMessage] = useState('');

  const loadInvoices = useCallback(async () => {
    try {
      const list = await fetchInvoices();
      setInvoices(list);
    } catch (err) {
      console.error('Failed to load invoices:', err);
    } finally {
      setIsLoadingList(false);
    }
  }, []);

  useEffect(() => {
    loadInvoices();
  }, [loadInvoices]);

  const runExtraction = async () => {
    if (!selectedFile || isExtracting) return;

    setIsExtracting(true);
    setExtractionError('');
    setToastMessage('');

    try {
      const created = await extractInvoice(selectedFile, simulationMode);
      setInvoices((prev) => [created, ...prev.filter((item) => item.id !== created.id)]);
      setSelectedInvoice(created);
      setApproveError('');
    } catch (err) {
      setExtractionError(
        err.message || 'AI extraction timed out or returned unreadable fields. Please retry.'
      );
    } finally {
      setIsExtracting(false);
    }
  };

  const handleSelectFile = (file) => {
    setSelectedFile(file);
    setExtractionError('');
  };

  const handleSelectInvoice = (invoice) => {
    setSelectedInvoice(invoice);
    setApproveError('');
    setToastMessage('');
  };

  const handleApprove = async (id, payload) => {
    setIsApproving(true);
    setApproveError('');
    setToastMessage('');

    try {
      const updated = await approveInvoice(id, payload);
      setSelectedInvoice(updated);
      setInvoices((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      await loadInvoices();
      setToastMessage(`Invoice #${updated.id} approved and saved to MySQL.`);
    } catch (err) {
      setApproveError(err.message || 'Failed to approve invoice.');
    } finally {
      setIsApproving(false);
    }
  };

  return (
    <div className="app-shell">
      <header className="top-bar">
        <div className="top-bar-inner">
          <div>
            <h1>Human-in-the-Loop Invoice Processor</h1>
            <p className="muted">
              AI-assisted field extraction with confidence-gated clerk verification
            </p>
          </div>
          <div className="legend">
            <span className="legend-item">
              <span className="legend-dot legend-dot--low" /> &lt;80% Needs Review
            </span>
            <span className="legend-item">
              <span className="legend-dot legend-dot--ok" /> &ge;80% Confident
            </span>
          </div>
        </div>
      </header>

      <main className="dashboard-grid">
        <UploadQueuePanel
          selectedFile={selectedFile}
          simulationMode={simulationMode}
          isExtracting={isExtracting}
          extractionError={extractionError}
          invoices={invoices}
          selectedInvoiceId={selectedInvoice?.id ?? null}
          isLoadingList={isLoadingList}
          onSelectFile={handleSelectFile}
          onChangeMode={setSimulationMode}
          onExtract={runExtraction}
          onRetry={runExtraction}
          onSelectInvoice={handleSelectInvoice}
        />

        <ReviewApprovalPanel
          invoice={selectedInvoice}
          isApproving={isApproving}
          approveError={approveError}
          toastMessage={toastMessage}
          onApprove={handleApprove}
        />
      </main>
    </div>
  );
}
