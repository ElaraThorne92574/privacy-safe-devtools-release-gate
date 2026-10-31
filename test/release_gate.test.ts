import assert from "node:assert/strict";
import test from "node:test";
import type { InfraiClient } from "../src/infrai_client.js";
import { decideRelease } from "../src/release_gate.js";

test("a failed build is held and emits a privacy-safe diagnostic when enabled", async () => {
  const captured: Array<{ exception: string; key: string }> = [];
  const infrai = {
    flags: { is_enabled: async () => true },
    errors: {
      capture: async (exception: string, key: string) => {
        captured.push({ exception, key });
        return {};
      },
    },
  } as InfraiClient;

  const result = await decideRelease({
    build: { id: "build-1042", status: "failed", component: "claims-export", commit: "8ac31fe" },
    release: { id: "release-88", environment: "production" },
  }, infrai);

  assert.deepEqual(result, {
    releaseId: "release-88",
    decision: "hold",
    developerDiagnostics: "captured",
  });
  assert.deepEqual(captured, [{
    exception: "BuildFailed component=claims-export commit=8ac31fe environment=production",
    key: "build-build-1042",
  }]);
});
