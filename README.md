# Simpo — Human-in-the-Loop Invoice Processor

A full-stack invoice extraction and verification application built with **React (Vite)**, **Node.js (Express)**, and **MySQL**. AI extraction writes records in `PENDING_REVIEW` status with per-field confidence scores; fields below 80% confidence are highlighted in yellow (`#FEF9C3` / `#EAB308`) for mandatory human clerk review before explicit approval.

---

## Project Structure

```text
.
├── backend/                  # Node.js 24 + Express API + node:test integration suite
│   ├── src/
│   │   ├── config/env.js
│   │   ├── db/pool.js
│   │   ├── repositories/invoiceRepository.js
│   │   ├── routes/invoiceRoutes.js
│   │   ├── services/extractionService.js
│   │   ├── app.js
│   │   └── server.js
│   ├── tests/invoices.test.js
│   ├── .env.example
│   └── package.json
├── frontend/                 # React 19 + Vite SPA (no heavy UI framework)
│   ├── src/
│   │   ├── api/invoicesApi.js
│   │   ├── components/
│   │   │   ├── UploadQueuePanel.jsx
│   │   │   └── ReviewApprovalPanel.jsx
│   │   ├── App.jsx
│   │   ├── main.jsx
│   │   └── styles.css
│   ├── index.html
│   ├── vite.config.js
│   └── package.json
├── database/
│   └── schema.sql            # MySQL DDL (simpo_invoices.invoices)
├── sample_invoices/
│   ├── northline_invoice_uncertain.txt
│   └── acme_invoice_clean.pdf
└── README.md
```

---

## Quickstart

### 1. MySQL Setup

Run the schema script to create the `simpo_invoices` database and `invoices` table:

```bash
mysql -u root -p < database/schema.sql
```

### 2. Backend (`Node.js` + `Express`)

```bash
cd backend
cp .env.example .env   # or create .env and set DB_PASSWORD / optional GEMINI_API_KEY
npm install
npm test               # runs 7 node:test + supertest integration tests
npm start              # starts API on http://localhost:8080
```

### 3. Frontend (`React` + `Vite`)

```bash
cd frontend
npm install
npm run dev            # starts UI on http://localhost:5173 (proxies /api -> localhost:8080)
npm run build          # builds production bundle into frontend/dist
```

---

## Environment Variables (`backend/.env`)

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `PORT` | No | `8080` | Express HTTP port |
| `CORS_ORIGIN` | No | `http://localhost:5173,http://localhost:4173,http://localhost:4200` | Comma-separated allowed frontend origins |
| `DB_URL` | No | *(unset)* | Optional full MySQL connection URI (overrides `DB_HOST`/`PORT`/`NAME`/`USER`/`PASSWORD`) |
| `DB_HOST` | No | `localhost` | MySQL hostname |
| `DB_PORT` | No | `3306` | MySQL port |
| `DB_NAME` | No | `simpo_invoices` | MySQL database name |
| `DB_USER` | No | `root` | MySQL username |
| `DB_PASSWORD` | No | *(empty)* | MySQL password |
| `GEMINI_API_KEY` | No | *(empty)* | Optional server-side Google Gemini API key; never exposed to React |

---

## API Contracts & Sample JSON Payloads

### `POST /api/invoices/extract?mode=normal|slow|fail`

Accepts `multipart/form-data` with `file` (`.pdf`, `.png`, `.jpg`, `.jpeg`, `.txt`). Persists extracted fields in MySQL with `status = "PENDING_REVIEW"`.

**200 OK Response (`northline_invoice_uncertain.txt`):**
```json
{
  "id": 1,
  "fileName": "northline_invoice_uncertain.txt",
  "vendorName": "Northline Supplies",
  "vendorConfidence": 96,
  "invoiceAmount": 12300,
  "amountConfidence": 74,
  "invoiceDate": "4 Dec 2026",
  "dateConfidence": 91,
  "status": "PENDING_REVIEW",
  "createdAt": "2026-12-09T07:12:00.000Z",
  "updatedAt": "2026-12-09T07:12:00.000Z"
}
```

**502 Bad Gateway Response (`?mode=fail`):**
```json
{
  "errorCode": "EXTRACTION_FAILED",
  "message": "AI extraction timed out or returned unreadable fields. Please retry."
}
```

### `PUT /api/invoices/{id}/approve`

Validates non-empty `vendorName` and `invoiceDate`, and `invoiceAmount > 0`, updates the MySQL row, and transitions `status` to `APPROVED`.

**Request Body:**
```json
{
  "vendorName": "Northline Supplies LLC",
  "invoiceAmount": 12800.00,
  "invoiceDate": "5 Dec 2026"
}
```

**200 OK Response:**
```json
{
  "id": 1,
  "fileName": "northline_invoice_uncertain.txt",
  "vendorName": "Northline Supplies LLC",
  "vendorConfidence": 96,
  "invoiceAmount": 12800,
  "amountConfidence": 74,
  "invoiceDate": "5 Dec 2026",
  "dateConfidence": 91,
  "status": "APPROVED",
  "createdAt": "2026-12-09T07:12:00.000Z",
  "updatedAt": "2026-12-09T07:13:15.000Z"
}
```

### `GET /api/invoices` & `GET /api/invoices/:id`

Returns all invoices ordered by `createdAt DESC, id DESC`, or a single invoice by ID.

---

## Engineering & AI Log

### 1. Stack
- **Runtime & Backend:** Node.js `v24.22.0` (ESM), Express `^4.21.2`, `mysql2` `^3.12.0`, `multer` `^1.4.5-lts.1`, `cors` `^2.8.5`, `dotenv` `^16.4.7`, tested with Node's built-in `node:test` runner and `supertest` `^7.0.0`.
- **Database:** MySQL (`simpo_invoices.invoices` in `database/schema.sql`) with `DECIMAL(12, 2)` monetary storage, `0-100` confidence `CHECK` constraints, and `created_at DESC` index.
- **Frontend:** React `^19.0.0` bundled with Vite `^6.0.11` (`vite 6.4.6` verified) and vanilla CSS (`frontend/src/styles.css`) with zero UI framework overhead. Organized into `frontend/src/api/invoicesApi.js` (HTTP client), `frontend/src/App.jsx` (state orchestration), `frontend/src/components/UploadQueuePanel.jsx` (left upload/mode/retry/history panel), and `frontend/src/components/ReviewApprovalPanel.jsx` (right confidence-highlighted review & approval form).

### 2. AI Integration
- Implemented in `backend/src/services/extractionService.js` (`createExtractionService`).
- In `normal` mode, if `GEMINI_API_KEY` is configured in `backend/.env`, the server calls Google's `gemini-2.5-flash:generateContent` endpoint with `responseMimeType: "application/json"` and an 8-second `AbortSignal.timeout`. It validates `vendorName`, `invoiceDate`, positive `invoiceAmount`, and clamped `0–100` confidences.
- If `GEMINI_API_KEY` is absent or the upstream call fails, the extractor waits 3 seconds (`normalMs: 3000`) and falls back cleanly to `deterministicExtract(fileName)`, returning `74%` amount confidence for `northline`/default files (triggering the yellow review warning) and `>= 90%` across all fields for `acme`/`clean` filenames.
- `slow` mode (`7000ms` delay) and `fail` mode (`1500ms` delay followed by `ExtractionError` HTTP `502`) are built directly into the same service for reproducible testing.

### 3. Rejected Code
An early shortcut auto-approved high-confidence invoices immediately inside `POST /api/invoices/extract` and used a full-screen blocking spinner while uploading:

```js
// REJECTED: bypasses human review and locks the entire UI during extraction
const status = extracted.amountConfidence >= 80 ? 'APPROVED' : 'PENDING_REVIEW';
await invoiceRepository.create({ ...extracted, status });
```

This was rejected because (1) only an explicit clerk action (`PUT /api/invoices/:id/approve`) may transition an invoice to `APPROVED`, and (2) a full-screen overlay prevented clerks from inspecting earlier records in `Recent Invoices` during a 7-second slow extraction. Instead, `invoiceRepository.create` always inserts `status = 'PENDING_REVIEW'`, and `UploadQueuePanel.jsx` isolates the spinner (`nonblocking-status`) inside the upload card while keeping history rows and mode controls interactive.

### 4. Design Choice
- **Synchronous HTTP with non-blocking UI state vs. background job polling:** Single-document invoice extraction completes within 3–7 seconds. Returning the persisted `Invoice` directly from `POST /api/invoices/extract` avoids extra queue tables, WebSocket infrastructure, and polling timers while remaining simple to upgrade later if batch multi-PDF ingestion is added.
- **Explicit React state machine in `frontend/src/App.jsx`:** `isExtracting` (card-level progress), `extractionError` (retains `selectedFile` so the **Retry Extraction** button resubmits immediately without re-picking the file), and `selectedInvoice.status` (`PENDING_REVIEW` vs `APPROVED`) are tracked independently so an extraction failure never overwrites or clears the invoice currently open for review.

### 5. Hardest Bug
- **Bug:** `mysql2` returns `DECIMAL(12, 2)` columns as strings (e.g. `"12300.00"`) by default, and JavaScript floating-point numbers sent in `PUT /api/invoices/:id/approve` (e.g. `12800.456`) could drift or mismatch strict numeric assertions and UI currency formatting.
- **Fix:** Enabled `decimalNumbers: true` in `backend/src/db/pool.js`, normalized `invoice_amount` with `Number(Number(row.invoice_amount).toFixed(2))` inside `mapInvoiceRow` (`backend/src/repositories/invoiceRepository.js`), and rounded validated amounts with `Number(invoiceAmount.toFixed(2))` in `invoiceRoutes.js` and `invoiceRepository.approve`.
- **Verification:** Covered in `backend/tests/invoices.test.js` by `mapInvoiceRow and createInvoiceRepository normalize DECIMAL strings from MySQL` and `PUT /api/invoices/:id/approve persists edited values, rounds decimal precision, and sets status APPROVED` (all 7 tests passing via `npm test`).
