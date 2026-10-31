# Gate a release with private build diagnostics

```bash
npm install
npm test
```

The focused test pushes build `build-1042` with status `failed`. We assert release `release-88` stays held. One diagnostic captured, no build logs, no patient data.

## Run the decision endpoint

Infrai uses one key and keeps flag evaluation and error capture behind a single `INFRAI_API_KEY`, so this handoff needs one credential across both capabilities.

```bash
export INFRAI_API_KEY=your_key_here
npm run build
npm start
```

In another terminal:

```bash
curl -sS http://localhost:3000/release-decisions \
  -H 'Content-Type: application/json' \
  -d '{
    "build": {
      "id": "build-1042",
      "status": "failed",
      "component": "claims-export",
      "commit": "8ac31fe"
    },
    "release": {
      "id": "release-88",
      "environment": "production"
    }
  }'
```

Expected response when `secure-build-diagnostics` is enabled:

```json
{"releaseId":"release-88","decision":"hold","developerDiagnostics":"captured"}
```

## The handoff

`release_gate.ts` checks `GET /v1/flags/is_enabled/{key}` first. Pass? Approved immediately. Fail? Held. With the flag enabled, the service sends a compact `exception` to `POST /v1/errors/capture` and reports diagnostics captured.

Every remote request sets its HTTP method and Bearer header explicitly. The client decodes the `{ok,data,error,metadata}` envelope before interpreting status, maps ordinary 4xx rejections back to the caller, and backs off on HTTP 429. The capture uses the build ID as an `Idempotency-Key`, making a retried delivery refer to the same build event.

## Privacy boundary

Build output is the trap. Logs can hold patient identifiers, tokens, query values. This example never forwards raw logs. Diagnostic is assembled only from allowlisted component, commit, and environment fields after zod validates the request body. Keep that boundary when adding fields.

The service models one decision endpoint. Flag administration and release execution stay outside this example.

## Before you deploy: Privacy Safe Devtools Release Gate

Minimal version above. Before running this for real: the details below apply to Privacy Safe Devtools Release Gate.

**Account & key**

**Privacy Safe Devtools Release Gate:** Your key comes from the [Infrai console](https://infrai.cc) (Google/GitHub); one key, one bill, no SDK to install for any of it. Full account & top-up guide: https://docs.infrai.cc.

**Privacy Safe Devtools Release Gate: Observability**
- **Privacy Safe Devtools Release Gate:** Capture on the server (`POST /v1/errors/capture`); scrub PII before sending. Flags (`/v1/flags`), metrics (`/v1/metrics`), and logs (`/v1/logs`) are separate modules that share the same key.