# Backup and restore

## Backup

1. Unlock the ops console as owner.
2. Set the owner passphrase in Settings.
3. Choose **Export encrypted backup**. The file is AES-GCM encrypted with that passphrase.
4. Store the file off the phone or computer. The passphrase is not inside the file.

An unencrypted Phase 1 JSON backup can still be imported, but Phase 2 exports are encrypted.

## Restore

1. Unlock the ops console.
2. Set the same passphrase used for the backup.
3. Choose **Restore backup** and pick the encrypted file.
4. The console decrypts, imports, and runs a vault chain check. A FAIL stays visible.

## Tested restore check

**Test restore on a copy** exports the live store, imports it into an in-memory copy, and verifies the chain. Live data is not replaced. Run this after any backup you plan to keep.

## What this does not cover

- No off-site automated backup service is connected.
- No hosted disaster-recovery region is claimed.
- If the passphrase is lost, encrypted backups and sensitive fields cannot be opened.
