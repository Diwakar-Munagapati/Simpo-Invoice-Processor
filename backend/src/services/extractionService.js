export class ExtractionError extends Error {
  constructor(errorCode, message, statusCode = 502) {
    super(message);
    this.name = 'ExtractionError';
    this.errorCode = errorCode;
    this.statusCode = statusCode;
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function clampConfidence(value, fallback = 85) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(0, Math.min(100, Math.round(num)));
}

export function deterministicExtract(fileName = '') {
  const lower = fileName.toLowerCase();
  if (lower.includes('acme') || lower.includes('clean')) {
    return {
      vendorName: 'Acme Industrial Corp',
      vendorConfidence: 97,
      invoiceAmount: 4850.0,
      amountConfidence: 94,
      invoiceDate: '15 Nov 2026',
      dateConfidence: 95
    };
  }

  return {
    vendorName: 'Northline Supplies',
    vendorConfidence: 96,
    invoiceAmount: 12300.0,
    amountConfidence: 74,
    invoiceDate: '4 Dec 2026',
    dateConfidence: 91
  };
}

async function callGeminiExtractor({ file, geminiApiKey }) {
  const isText = file.mimetype === 'text/plain' || file.originalname.toLowerCase().endsWith('.txt');
  const prompt =
    'Extract invoice fields from this document and return ONLY valid JSON with keys: ' +
    'vendorName (string), vendorConfidence (integer 0-100), invoiceAmount (number), ' +
    'amountConfidence (integer 0-100), invoiceDate (string), dateConfidence (integer 0-100).';

  const parts = [{ text: prompt }];
  if (isText) {
    parts.push({ text: file.buffer.toString('utf8').slice(0, 12000) });
  } else {
    parts.push({
      inline_data: {
        mime_type: file.mimetype || 'application/pdf',
        data: file.buffer.toString('base64')
      }
    });
  }

  const endpoint =
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(geminiApiKey)}`;

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(8000),
    body: JSON.stringify({
      contents: [{ parts }],
      generationConfig: {
        responseMimeType: 'application/json'
      }
    })
  });

  if (!response.ok) {
    throw new Error(`Gemini API responded with status ${response.status}`);
  }

  const payload = await response.json();
  const rawText = payload?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) {
    throw new Error('Empty Gemini response');
  }

  const parsed = JSON.parse(rawText);
  const amount = Number(parsed.invoiceAmount);
  if (!parsed.vendorName || !parsed.invoiceDate || !Number.isFinite(amount) || amount <= 0) {
    throw new Error('Incomplete Gemini extraction payload');
  }

  return {
    vendorName: String(parsed.vendorName).trim(),
    vendorConfidence: clampConfidence(parsed.vendorConfidence, 90),
    invoiceAmount: Number(amount.toFixed(2)),
    amountConfidence: clampConfidence(parsed.amountConfidence, 85),
    invoiceDate: String(parsed.invoiceDate).trim(),
    dateConfidence: clampConfidence(parsed.dateConfidence, 90)
  };
}

export function createExtractionService(options = {}) {
  const {
    geminiApiKey = '',
    delays = { normalMs: 3000, slowMs: 7000, failMs: 1500 }
  } = options;

  return {
    async extract({ file, mode = 'normal' }) {
      const normalizedMode = String(mode || 'normal').toLowerCase();

      if (!['normal', 'slow', 'fail'].includes(normalizedMode)) {
        throw new ExtractionError(
          'INVALID_MODE',
          `Unsupported simulation mode "${mode}". Allowed values: normal, slow, fail.`,
          400
        );
      }

      if (normalizedMode === 'fail') {
        await sleep(delays.failMs);
        throw new ExtractionError(
          'EXTRACTION_FAILED',
          'AI extraction timed out or returned unreadable fields. Please retry.',
          502
        );
      }

      if (normalizedMode === 'slow') {
        await sleep(delays.slowMs);
        return deterministicExtract(file.originalname);
      }

      if (geminiApiKey) {
        try {
          return await callGeminiExtractor({ file, geminiApiKey });
        } catch (err) {
          console.warn('Gemini extraction fallback triggered:', err.message);
        }
      }

      await sleep(delays.normalMs);
      return deterministicExtract(file.originalname);
    }
  };
}
