#!/bin/bash
# Backup PriceFighter database from Render
# Usage: ./backup-db.sh

DB_URL="postgresql://pricefighter:YOUR_DB_PASSWORD@YOUR_DB_HOST:5432/pricefighter"
BACKUP_DIR="./backups"
DATE=$(date +%Y%m%d_%H%M%S)

mkdir -p "$BACKUP_DIR"

echo "Backing up PriceFighter database..."
pg_dump "$DB_URL" --format=plain --no-owner --no-privileges > "$BACKUP_DIR/backup_$DATE.sql"

if [ $? -eq 0 ]; then
  echo "Backup saved: $BACKUP_DIR/backup_$DATE.sql"
  echo "Size: $(du -h "$BACKUP_DIR/backup_$DATE.sql" | cut -f1)"
else
  echo "Backup FAILED!"
  exit 1
fi

# Keep only last 10 backups
ls -t "$BACKUP_DIR"/backup_*.sql | tail -n +11 | xargs rm -f 2>/dev/null
echo "Done. Older backups cleaned (keeping last 10)."
