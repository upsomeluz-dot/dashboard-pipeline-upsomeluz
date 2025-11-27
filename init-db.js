import Database from 'better-sqlite3';

const db = new Database('./data.db');

// Create settings table
db.exec(`
  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT
  )
`);

console.log('✅ Database initialized successfully!');
db.close();
