const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

/**
 * Automated Database Backup Script (SQLite or PostgreSQL)
 * Usage:
 *   node backend/scripts/backup-db.js [--keep=14]
 *
 * Reads DATABASE_URL (and optional BACKUP_DIR) from environment / .env.
 * - For SQLite (`file:...`): copies DB file cleanly with UTC timestamp.
 * - For PostgreSQL (`postgres://` / `postgresql://`): invokes `pg_dump`.
 * - Prunes backups older than `--keep` files (default: 14).
 */
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const keepArg = process.argv.find((a) => a.startsWith('--keep='));
const keepCount = Math.max(1, parseInt(keepArg ? keepArg.split('=')[1] : '14', 10) || 14);
const backupDir = path.resolve(process.env.BACKUP_DIR || path.join(__dirname, '../backups'));
const dbUrl = process.env.DATABASE_URL || '';

if (!dbUrl) {
  console.error('ERROR: DATABASE_URL is not set.');
  process.exit(1);
}

fs.mkdirSync(backupDir, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, '-');

try {
  let outFile;

  if (dbUrl.startsWith('file:')) {
    const relPath = dbUrl.slice('file:'.length);
    const sourcePath = path.isAbsolute(relPath)
      ? relPath
      : path.resolve(__dirname, '../prisma', relPath);

    if (!fs.existsSync(sourcePath)) {
      throw new Error(`SQLite database file not found at ${sourcePath}`);
    }

    outFile = path.join(backupDir, `foodcircle-sqlite-${stamp}.db`);
    fs.copyFileSync(sourcePath, outFile);
  } else if (dbUrl.startsWith('postgres://') || dbUrl.startsWith('postgresql://')) {
    outFile = path.join(backupDir, `foodcircle-pg-${stamp}.sql`);
    execFileSync('pg_dump', ['--no-owner', '--no-privileges', '-f', outFile, dbUrl], {
      stdio: 'inherit',
    });
  } else {
    throw new Error('Unsupported DATABASE_URL protocol. Expected file: or postgresql://');
  }

  console.log(`Backup created: ${outFile}`);

  // Retention pruning
  const entries = fs
    .readdirSync(backupDir)
    .filter((f) => f.startsWith('foodcircle-') && (f.endsWith('.db') || f.endsWith('.sql')))
    .map((f) => ({ name: f, fullPath: path.join(backupDir, f), mtime: fs.statSync(path.join(backupDir, f)).mtimeMs }))
    .sort((a, b) => b.mtime - a.mtime);

  const stale = entries.slice(keepCount);
  for (const file of stale) {
    fs.unlinkSync(file.fullPath);
    console.log(`Pruned old backup: ${file.name}`);
  }
} catch (err) {
  console.error(`Backup failed: ${err.message}`);
  process.exit(1);
}
