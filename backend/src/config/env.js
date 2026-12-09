import dotenv from 'dotenv';

dotenv.config();

export function getConfig() {
  return {
    port: Number(process.env.PORT || 8080),
    corsOrigins: (process.env.CORS_ORIGIN || 'http://localhost:5173,http://localhost:4173,http://localhost:4200')
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
    db: {
      url: process.env.DB_URL || '',
      host: process.env.DB_HOST || 'localhost',
      port: Number(process.env.DB_PORT || 3306),
      database: process.env.DB_NAME || 'simpo_invoices',
      user: process.env.DB_USER || 'root',
      password: process.env.DB_PASSWORD ?? ''
    },
    geminiApiKey: process.env.GEMINI_API_KEY || ''
  };
}
