import path from 'node:path';
import express from 'express';
import multer from 'multer';
import { ExtractionError } from '../services/extractionService.js';

const ALLOWED_EXTENSIONS = new Set(['.pdf', '.png', '.jpg', '.jpeg', '.txt']);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024
  },
  fileFilter(_req, file, cb) {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      const err = new Error('Unsupported file type. Allowed formats: PDF, PNG, JPG, JPEG, TXT.');
      err.statusCode = 400;
      err.errorCode = 'UNSUPPORTED_FILE_TYPE';
      return cb(err);
    }
    return cb(null, true);
  }
});

export function createInvoiceRouter({ invoiceRepository, extractionService }) {
  const router = express.Router();

  router.post('/extract', upload.single('file'), async (req, res, next) => {
    try {
      if (!req.file) {
        return res.status(400).json({
          errorCode: 'FILE_REQUIRED',
          message: 'Please attach an invoice file (PDF, PNG, JPG, or TXT).'
        });
      }

      const mode = req.query.mode ?? req.body?.mode ?? 'normal';
      const extracted = await extractionService.extract({
        file: req.file,
        mode
      });

      const saved = await invoiceRepository.create({
        fileName: req.file.originalname,
        ...extracted
      });

      return res.status(200).json(saved);
    } catch (err) {
      return next(err);
    }
  });

  router.get('/', async (_req, res, next) => {
    try {
      const invoices = await invoiceRepository.findAll();
      return res.status(200).json(invoices);
    } catch (err) {
      return next(err);
    }
  });

  router.get('/:id', async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({
          errorCode: 'INVALID_ID',
          message: 'Invoice ID must be a positive integer.'
        });
      }

      const invoice = await invoiceRepository.findById(id);
      if (!invoice) {
        return res.status(404).json({
          errorCode: 'NOT_FOUND',
          message: `Invoice ${id} was not found.`
        });
      }

      return res.status(200).json(invoice);
    } catch (err) {
      return next(err);
    }
  });

  router.put('/:id/approve', async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({
          errorCode: 'INVALID_ID',
          message: 'Invoice ID must be a positive integer.'
        });
      }

      const vendorName = typeof req.body?.vendorName === 'string' ? req.body.vendorName.trim() : '';
      const invoiceDate = typeof req.body?.invoiceDate === 'string' ? req.body.invoiceDate.trim() : '';
      const rawAmount = req.body?.invoiceAmount;
      const invoiceAmount = typeof rawAmount === 'number' ? rawAmount : Number(rawAmount);

      if (!vendorName) {
        return res.status(400).json({
          errorCode: 'VALIDATION_ERROR',
          message: 'Vendor name is required.'
        });
      }

      if (!Number.isFinite(invoiceAmount) || invoiceAmount <= 0) {
        return res.status(400).json({
          errorCode: 'VALIDATION_ERROR',
          message: 'Invoice amount must be a positive number.'
        });
      }

      if (!invoiceDate) {
        return res.status(400).json({
          errorCode: 'VALIDATION_ERROR',
          message: 'Invoice date is required.'
        });
      }

      const updated = await invoiceRepository.approve(id, {
        vendorName,
        invoiceAmount: Number(invoiceAmount.toFixed(2)),
        invoiceDate
      });

      if (!updated) {
        return res.status(404).json({
          errorCode: 'NOT_FOUND',
          message: `Invoice ${id} was not found.`
        });
      }

      return res.status(200).json(updated);
    } catch (err) {
      return next(err);
    }
  });

  router.use((err, _req, res, _next) => {
    if (err instanceof ExtractionError) {
      return res.status(err.statusCode).json({
        errorCode: err.errorCode,
        message: err.message
      });
    }

    if (err?.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({
        errorCode: 'FILE_TOO_LARGE',
        message: 'Uploaded file exceeds the 10 MB limit.'
      });
    }

    if (err?.statusCode === 400) {
      return res.status(400).json({
        errorCode: err.errorCode || 'BAD_REQUEST',
        message: err.message
      });
    }

    console.error('Unhandled API error:', err);
    return res.status(500).json({
      errorCode: 'INTERNAL_ERROR',
      message: 'An unexpected server error occurred.'
    });
  });

  return router;
}
