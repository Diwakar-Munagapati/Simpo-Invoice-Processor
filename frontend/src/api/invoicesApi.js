const API_BASE = import.meta.env.VITE_API_BASE_URL || '';

async function parseJsonResponse(response) {
  const text = await response.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    const error = new Error(data?.message || `Request failed with status ${response.status}`);
    error.status = response.status;
    error.errorCode = data?.errorCode || 'REQUEST_FAILED';
    throw error;
  }

  return data;
}

export async function extractInvoice(file, mode = 'normal') {
  const formData = new FormData();
  formData.append('file', file);

  const response = await fetch(
    `${API_BASE}/api/invoices/extract?mode=${encodeURIComponent(mode)}`,
    {
      method: 'POST',
      body: formData
    }
  );

  return parseJsonResponse(response);
}

export async function fetchInvoices() {
  const response = await fetch(`${API_BASE}/api/invoices`);
  return parseJsonResponse(response);
}

export async function fetchInvoiceById(id) {
  const response = await fetch(`${API_BASE}/api/invoices/${id}`);
  return parseJsonResponse(response);
}

export async function approveInvoice(id, payload) {
  const response = await fetch(`${API_BASE}/api/invoices/${id}/approve`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(payload)
  });

  return parseJsonResponse(response);
}
