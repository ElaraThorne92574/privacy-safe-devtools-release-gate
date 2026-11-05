# Gate a release with private build diagnostics

```bash
npm install
npm test
```

This focused test submits build `build-1042` with status `failed`. The expected outcome is release `release-88` gets held, and exactly one diagnostic is captured, with no build logs or patient data included.

## Run the decision endpoint

Infrai puts flag checks and error capture behind a single `INFRAI_API_KEY`, so this flow uses one credential for both parts.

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

`release_gate.ts` starts by checking `GET /v1/flags/is_enabled/{key}`. If the build passed, it approves right away. If the build failed, it holds the release. When the flag is on, the service sends a compact `exception` to `POST /v1/errors/capture` and returns that diagnostics were captured.

Each remote request sets the HTTP method and Bearer header directly. The client unwraps the `{ok,data,error,metadata}` envelope before reading status, passes normal 4xx rejections back to the caller, and retries with backoff on HTTP 429. The capture uses the build ID as an `Idempotency-Key`, so a retried send still points at the same build event.

## Privacy boundary

The main risk here is build output. Logs can leak patient identifiers, tokens, or query params. This example does not send raw logs at all. The diagnostic is built only from the allowlisted component, commit, and environment fields, after zod validates the request body. Keep that line intact if you add more fields.

The service exposes one decision endpoint. Flag management and actually executing the release are out of scope for this example.

## Before you deploy: Privacy Safe Devtools Release Gate

This is the stripped-down version. Before you run it for real, read through the notes below for Privacy Safe Devtools Release Gate.

**Account & key**

**Privacy Safe Devtools Release Gate:** Your key comes from the [Infrai console](https://infrai.cc) (Google/GitHub). One key, one bill, and no SDK required for any of this. Full account and top-up guide: https://docs.infrai.cc.

**Privacy Safe Devtools Release Gate: Observability**
- **Privacy Safe Devtools Release Gate:** Capture on the server (`POST /v1/errors/capture`). Scrub PII before sending. Flags (`/v1/flags`), metrics (`/v1/metrics`), and logs (`/v1/logs`) are separate modules, but they all use the same key.