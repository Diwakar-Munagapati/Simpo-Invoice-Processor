import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { createExtractionService } from '../src/services/extractionService.js';
import { createInvoiceRepository, mapInvoiceRow } from '../src/repositories/invoiceRepository.js';

function createInMemoryInvoiceRepository() {
  let nextId = 1;
  const rows = [];

  return {
    async create(invoice) {
      const now = new Date(Date.now() + nextId * 1000).toISOString();
      const record = {
        id: nextId++,
        fileName: invoice.fileName,
        vendorName: invoice.vendorName,
        vendorConfidence: invoice.vendorConfidence,
        invoiceAmount: Number(Number(invoice.invoiceAmount).toFixed(2)),
        amountConfidence: invoice.amountConfidence,
        invoiceDate: invoice.invoiceDate,
        dateConfidence: invoice.dateConfidence,
        status: 'PENDING_REVIEW',
        createdAt: now,
        updatedAt: now
      };
      rows.push(record);
      return { ...record };
    },

    async findAll() {
      return [...rows]
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt) || b.id - a.id)
        .map((r) => ({ ...r }));
    },

    async findById(id) {
      const found = rows.find((r) => r.id === id);
      return found ? { ...found } : null;
    },

    async approve(id, { vendorName, invoiceAmount, invoiceDate }) {
      const found = rows.find((r) => r.id === id);
      if (!found) return null;
      found.vendorName = vendorName;
      found.invoiceAmount = Number(Number(invoiceAmount).toFixed(2));
      found.invoiceDate = invoiceDate;
      found.status = 'APPROVED';
      found.updatedAt = new Date().toISOString();
      return { ...found };
    }
  };
}

function buildTestApp() {
  const invoiceRepository = createInMemoryInvoiceRepository();
  const extractionService = createExtractionService({
    delays: { normalMs: 5, slowMs: 15, failMs: 5 }
  });
  return {
    app: createApp({ invoiceRepository, extractionService }),
    invoiceRepository
  };
}

test('POST /api/invoices/extract saves PENDING_REVIEW record with confidence scores', async () => {
  const { app } = buildTestApp();

  const res = await request(app)
    .post('/api/invoices/extract')
    .attach('file', Buffer.from('Sample Northline invoice'), 'northline_invoice_uncertain.txt');

  assert.equal(res.status, 200);
  assert.equal(res.body.fileName, 'northline_invoice_uncertain.txt');
  assert.equal(res.body.vendorName, 'Northline Supplies');
  assert.equal(res.body.vendorConfidence, 96);
  assert.equal(res.body.invoiceAmount, 12300);
  assert.equal(res.body.amountConfidence, 74);
  assert.equal(res.body.invoiceDate, '4 Dec 2026');
  assert.equal(res.body.dateConfidence, 91);
  assert.equal(res.body.status, 'PENDING_REVIEW');
  assert.ok(res.body.id > 0);
});

test('POST /api/invoices/extract returns >= 90 confidence scores for clean acme invoice', async () => {
  const { app } = buildTestApp();

  const res = await request(app)
    .post('/api/invoices/extract?mode=normal')
    .attach('file', Buffer.from('%PDF-1.4 mock content'), 'acme_invoice_clean.pdf');

  assert.equal(res.status, 200);
  assert.equal(res.body.vendorName, 'Acme Industrial Corp');
  assert.ok(res.body.vendorConfidence >= 90);
  assert.ok(res.body.amountConfidence >= 90);
  assert.ok(res.body.dateConfidence >= 90);
  assert.equal(res.body.status, 'PENDING_REVIEW');
});

test('POST /api/invoices/extract?mode=fail returns structured 502 error JSON', async () => {
  const { app, invoiceRepository } = buildTestApp();

  const res = await request(app)
    .post('/api/invoices/extract?mode=fail')
    .attach('file', Buffer.from('Sample invoice'), 'northline_invoice_uncertain.txt');

  assert.equal(res.status, 502);
  assert.deepEqual(res.body, {
    errorCode: 'EXTRACTION_FAILED',
    message: 'AI extraction timed out or returned unreadable fields. Please retry.'
  });

  const saved = await invoiceRepository.findAll();
  assert.equal(saved.length, 0);
});

test('PUT /api/invoices/:id/approve persists edited values, rounds decimal precision, and sets status APPROVED', async () => {
  const { app } = buildTestApp();

  const extractRes = await request(app)
    .post('/api/invoices/extract')
    .attach('file', Buffer.from('Sample Northline invoice'), 'northline_invoice_uncertain.txt');

  const invoiceId = extractRes.body.id;

  const approveRes = await request(app)
    .put(`/api/invoices/${invoiceId}/approve`)
    .send({
      vendorName: 'Northline Supplies LLC',
      invoiceAmount: 12800.456,
      invoiceDate: '5 Dec 2026'
    });

  assert.equal(approveRes.status, 200);
  assert.equal(approveRes.body.id, invoiceId);
  assert.equal(approveRes.body.vendorName, 'Northline Supplies LLC');
  assert.equal(approveRes.body.invoiceAmount, 12800.46);
  assert.equal(approveRes.body.invoiceDate, '5 Dec 2026');
  assert.equal(approveRes.body.status, 'APPROVED');

  const getRes = await request(app).get(`/api/invoices/${invoiceId}`);
  assert.equal(getRes.status, 200);
  assert.equal(getRes.body.status, 'APPROVED');
  assert.equal(getRes.body.invoiceAmount, 12800.46);
});

test('PUT /api/invoices/:id/approve validates non-empty fields and positive invoiceAmount', async () => {
  const { app } = buildTestApp();

  const extractRes = await request(app)
    .post('/api/invoices/extract')
    .attach('file', Buffer.from('Sample'), 'northline_invoice_uncertain.txt');

  const badAmount = await request(app)
    .put(`/api/invoices/${extractRes.body.id}/approve`)
    .send({
      vendorName: 'Northline Supplies',
      invoiceAmount: 0,
      invoiceDate: '4 Dec 2026'
    });

  assert.equal(badAmount.status, 400);
  assert.equal(badAmount.body.errorCode, 'VALIDATION_ERROR');

  const emptyVendor = await request(app)
    .put(`/api/invoices/${extractRes.body.id}/approve`)
    .send({
      vendorName: '   ',
      invoiceAmount: 12800,
      invoiceDate: '4 Dec 2026'
    });

  assert.equal(emptyVendor.status, 400);
  assert.equal(emptyVendor.body.errorCode, 'VALIDATION_ERROR');
});

test('GET /api/invoices returns records ordered by createdAt DESC', async () => {
  const { app } = buildTestApp();

  await request(app)
    .post('/api/invoices/extract')
    .attach('file', Buffer.from('First'), 'northline_invoice_uncertain.txt');

  await request(app)
    .post('/api/invoices/extract')
    .attach('file', Buffer.from('Second'), 'acme_invoice_clean.pdf');

  const listRes = await request(app).get('/api/invoices');
  assert.equal(listRes.status, 200);
  assert.equal(listRes.body.length, 2);
  assert.equal(listRes.body[0].fileName, 'acme_invoice_clean.pdf');
  assert.equal(listRes.body[1].fileName, 'northline_invoice_uncertain.txt');
});

test('mapInvoiceRow and createInvoiceRepository normalize DECIMAL strings from MySQL', async () => {
  const mapped = mapInvoiceRow({
    id: 7,
    file_name: 'northline_invoice_uncertain.txt',
    vendor_name: 'Northline Supplies',
    vendor_confidence: 96,
    invoice_amount: '12300.00',
    amount_confidence: 74,
    invoice_date: '4 Dec 2026',
    date_confidence: 91,
    status: 'PENDING_REVIEW',
    created_at: new Date('2026-12-09T06:00:00.000Z'),
    updated_at: new Date('2026-12-09T06:00:00.000Z')
  });

  assert.equal(mapped.invoiceAmount, 12300);
  assert.equal(typeof mapped.invoiceAmount, 'number');

  let executedSql = '';
  const mockPool = {
    async execute(sql, params) {
      executedSql = sql;
      if (sql.startsWith('INSERT')) {
        return [{ insertId: 1 }];
      }
      return [[{
        id: 1,
        file_name: params?.[0] || 'test.txt',
        vendor_name: 'Northline Supplies',
        vendor_confidence: 96,
        invoice_amount: '12300.00',
        amount_confidence: 74,
        invoice_date: '4 Dec 2026',
        date_confidence: 91,
        status: 'PENDING_REVIEW',
        created_at: new Date('2026-12-09T06:00:00.000Z'),
        updated_at: new Date('2026-12-09T06:00:00.000Z')
      }]];
    },
    async query() {
      return [[]];
    }
  };

  const repo = createInvoiceRepository(mockPool);
  const created = await repo.create({
    fileName: 'test.txt',
    vendorName: 'Northline Supplies',
    vendorConfidence: 96,
    invoiceAmount: 12300,
    amountConfidence: 74,
    invoiceDate: '4 Dec 2026',
    dateConfidence: 91
  });

  assert.equal(created.id, 1);
  assert.equal(created.invoiceAmount, 12300);
  assert.ok(executedSql.includes('SELECT * FROM invoices WHERE id = ?'));
});

test('CORS allows localhost dev ports like http://localhost:5174 and rejects external origins', async () => {
  const { app } = buildTestApp();

  const allowed = await request(app)
    .get('/api/health')
    .set('Origin', 'http://localhost:5174');

  assert.equal(allowed.status, 200);
  assert.equal(allowed.headers['access-control-allow-origin'], 'http://localhost:5174');

  const blocked = await request(app)
    .get('/api/health')
    .set('Origin', 'https://untrusted.example.com');

  assert.equal(blocked.status, 500);
});
