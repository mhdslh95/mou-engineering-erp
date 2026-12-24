# Document file storage (23 December 2026)

Status: implemented on its own branch with a pull request to `develop`,
awaiting Mo's review. Not merged, not deployed.

## What changed

- `StorageAdapter` (`put/get(stream)/delete/exists/stat`) with one
  implementation: local disk. No cloud provider, key or cost. Root from
  `STORAGE_ROOT` (default `./storage` for development); startup fails fast if
  the root is unusable or `MAX_UPLOAD_BYTES` / `ALLOWED_UPLOAD_MIME_TYPES`
  are malformed.
- Keys are server-generated UUIDs, unrelated to the user's file name or path.
  Any key outside the UUID pattern is rejected, so path traversal is
  impossible by construction. The uploaded name is sanitized and stored for
  display only.
- Upload: `POST /documents/:id/versions/upload?legalEntityId=…` (multipart,
  `documents.write`). Bytes are read, SHA-256 computed server-side, the file
  stored through the adapter, and the version row recorded with the key.
  Limits: `MAX_UPLOAD_BYTES` (default 25 MiB, 413 above it), mime allowlist
  from `ALLOWED_UPLOAD_MIME_TYPES` (415 outside it), plus the existing
  per-entity upload policy.
- Download: `GET /documents/:id/versions/:versionId/download?legalEntityId=…`
  (`documents.read`, legal-entity isolation like every other module), with
  `Content-Type`, `Content-Length` and `Content-Disposition: attachment`.
  No public link and no direct file path.
- Delete: `DELETE /documents/:id/versions/:versionId?legalEntityId=…`
  (`documents.write`), hard delete with an audit event.
- Web: file upload and download on the existing documents screen, no new
  dependency.

## Consistency and delete policy

Upload writes the file first under a fresh key, then creates the version row
in a transaction; if row creation fails the file is deleted, so no orphan
file survives and no row points at a file that was not written.

Delete is a hard delete: the row and its audit event are removed/written in
one transaction first (the database is the source of truth), then the file is
removed. If file removal fails, the response states `storageRemoved: false`
explicitly instead of leaving a silent orphan; such files can be swept by
comparing the storage root against `document_versions.storage_key`.

## Decisions for Mo

1. Size limit: 25 MiB default (`MAX_UPLOAD_BYTES`) — confirm or set another.
2. Allowed types: the default allowlist (PDF, common images, text/CSV,
   Word/Excel, ZIP) via `ALLOWED_UPLOAD_MIME_TYPES` — confirm or amend.
3. Delete policy: hard delete as above — or soft delete with a grace period
   before the file itself is removed?
4. Production storage root: where `STORAGE_ROOT` points in production
   (persistent volume path, backup policy) is a hosting decision, not made
   here. Local disk also means one API instance owns the files until an
   S3-compatible adapter is approved.
