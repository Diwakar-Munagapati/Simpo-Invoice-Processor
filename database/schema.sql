CREATE DATABASE IF NOT EXISTS simpo_invoices
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE simpo_invoices;

CREATE TABLE IF NOT EXISTS invoices (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    file_name VARCHAR(255) NOT NULL,
    vendor_name VARCHAR(255) NOT NULL,
    vendor_confidence INT NOT NULL,
    invoice_amount DECIMAL(12, 2) NOT NULL,
    amount_confidence INT NOT NULL,
    invoice_date VARCHAR(50) NOT NULL,
    date_confidence INT NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'PENDING_REVIEW',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT chk_vendor_confidence CHECK (vendor_confidence BETWEEN 0 AND 100),
    CONSTRAINT chk_amount_confidence CHECK (amount_confidence BETWEEN 0 AND 100),
    CONSTRAINT chk_date_confidence CHECK (date_confidence BETWEEN 0 AND 100),
    CONSTRAINT chk_invoice_status CHECK (status IN ('PENDING_REVIEW', 'APPROVED', 'FAILED'))
);

CREATE INDEX idx_invoices_created_at ON invoices (created_at DESC);
