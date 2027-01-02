# Freight Greatz local API schema

This document describes the on-device record shapes used by the ops console. There is no public hosted API in this build. Nothing here claims a live server.

## Load

```json
{
  "id": "LD-…",
  "client": "string",
  "from": "string",
  "to": "string",
  "weightLb": 400,
  "volumeCuFt": 12,
  "revenue": 150,
  "miles": 18,
  "bolNumber": "BOL-100",
  "cargo": "HVAC motor",
  "dot": "",
  "mc": "",
  "needsTrailer": false,
  "medical": false,
  "insuranceCert": true,
  "status": "requested|quoted|accepted|assigned|picked_up|in_transit|delivered|invoiced|rejected",
  "driverId": "drv-owner",
  "podSealed": false,
  "version": 1,
  "updatedAt": "ISO-8601",
  "updatedBy": "owner|dispatcher|driver"
}
```

Rules: cargo over about 1,150 lb, trailer, medical courier, or semi loads are rejected.

## Vault record

```json
{
  "id": "POD-…",
  "type": "bol|pod|rate_con|insurance|signature|photo|doc|compliance|ai",
  "loadId": "LD-…",
  "at": "ISO-8601",
  "actor": "owner",
  "publicPayload": {},
  "encrypted": { "alg": "AES-GCM", "salt": "…", "iv": "…", "ct": "…" },
  "fileHashes": [{ "name": "pod.jpg", "sha256": "…" }],
  "digest": "sha256",
  "prevHash": "GENESIS or prior chainHash",
  "chainHash": "sha256",
  "version": 1,
  "supersedes": null,
  "retention": "keep-7y",
  "worm": true,
  "anchored": false,
  "mintedOnChain": false
}
```

A correction creates a new record with `supersedes` set to the original id. The original is not deleted.

## Audit event

```json
{
  "id": "AUD-…",
  "at": "ISO-8601",
  "actor": "owner",
  "role": "owner",
  "action": "vault.seal",
  "ref": "POD-…",
  "detail": {},
  "digest": "sha256",
  "prevHash": "…",
  "chainHash": "…"
}
```

## Outbox / conflict

Outbox rows stay `queued` until a peer pack or a future hosted sync accepts them. Conflicts stay `open` until a human chooses `local`, `remote`, or `both`.

## Webhook payload

```json
{ "id": "WH-…", "at": "ISO-8601", "event": { "type": "test" } }
```

Header `X-FG-Signature` is HMAC-SHA-256 of the raw body. Without a URL and secret the client returns `NEEDS_KEY` and sends nothing.

## External clients

| Client | Endpoint | Missing credential |
|---|---|---|
| FMCSA QCMobile | `https://mobile.fmcsa.dot.gov/qc/services/` | `NEEDS_KEY` |
| Samsara | `https://api.samsara.com/fleet/vehicles` | `NEEDS_KEY` |
| Motive | `https://api.gomotive.com/v1/vehicles` | `NEEDS_KEY` |
| Local AI | `http://127.0.0.1:8080/v1/chat/completions` | rules fallback, no invented model fields |
| Timestamp hook | owner-configured URL | `NEEDS_KEY` |
