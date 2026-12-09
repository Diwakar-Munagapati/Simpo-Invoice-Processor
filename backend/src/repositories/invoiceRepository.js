export function mapInvoiceRow(row) {
  if (!row) return null;
  return {
    id: Number(row.id),
    fileName: row.file_name,
    vendorName: row.vendor_name,
    vendorConfidence: Number(row.vendor_confidence),
    invoiceAmount: Number(Number(row.invoice_amount).toFixed(2)),
    amountConfidence: Number(row.amount_confidence),
    invoiceDate: row.invoice_date,
    dateConfidence: Number(row.date_confidence),
    status: row.status,
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : row.created_at,
    updatedAt: row.updated_at instanceof Date ? row.updated_at.toISOString() : row.updated_at
  };
}

export function createInvoiceRepository(pool) {
  return {
    async create(invoice) {
      const sql = `
        INSERT INTO invoices (
          file_name,
          vendor_name,
          vendor_confidence,
          invoice_amount,
          amount_confidence,
          invoice_date,
          date_confidence,
          status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `;
      const params = [
        invoice.fileName,
        invoice.vendorName,
        invoice.vendorConfidence,
        Number(Number(invoice.invoiceAmount).toFixed(2)),
        invoice.amountConfidence,
        invoice.invoiceDate,
        invoice.dateConfidence,
        'PENDING_REVIEW'
      ];
      const [result] = await pool.execute(sql, params);
      return this.findById(result.insertId);
    },

    async findAll() {
      const [rows] = await pool.query(
        'SELECT * FROM invoices ORDER BY created_at DESC, id DESC'
      );
      return rows.map(mapInvoiceRow);
    },

    async findById(id) {
      const [rows] = await pool.execute(
        'SELECT * FROM invoices WHERE id = ?',
        [id]
      );
      return rows.length > 0 ? mapInvoiceRow(rows[0]) : null;
    },

    async approve(id, { vendorName, invoiceAmount, invoiceDate }) {
      const [result] = await pool.execute(
        `
          UPDATE invoices
          SET vendor_name = ?,
              invoice_amount = ?,
              invoice_date = ?,
              status = 'APPROVED'
          WHERE id = ?
        `,
        [vendorName, Number(Number(invoiceAmount).toFixed(2)), invoiceDate, id]
      );
      if (result.affectedRows === 0) {
        return null;
      }
      return this.findById(id);
    }
  };
}
