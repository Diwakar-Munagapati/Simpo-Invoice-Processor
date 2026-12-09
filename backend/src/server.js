import { getConfig } from './config/env.js';
import { createDbPool } from './db/pool.js';
import { createInvoiceRepository } from './repositories/invoiceRepository.js';
import { createExtractionService } from './services/extractionService.js';
import { createApp } from './app.js';

const config = getConfig();
const pool = createDbPool(config.db);
const invoiceRepository = createInvoiceRepository(pool);
const extractionService = createExtractionService({
  geminiApiKey: config.geminiApiKey
});

const app = createApp({
  invoiceRepository,
  extractionService,
  corsOrigins: config.corsOrigins
});

app.listen(config.port, () => {
  console.log(`Simpo Invoice API listening on http://localhost:${config.port}`);
});
