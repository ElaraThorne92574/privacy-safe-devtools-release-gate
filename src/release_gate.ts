import { z } from "zod";
import type { InfraiClient } from "./infrai_client.js";

export const releaseRequestSchema = z.object({
  build: z.object({
    id: z.string().min(1).max(120),
    status: z.enum(["passed", "failed"]),
    component: z.string().min(1).max(80),
    commit: z.string().regex(/^[a-f0-9]{7,40}$/),
  }),
  release: z.object({
    id: z.string().min(1).max(120),
    environment: z.enum(["staging", "production"]),
  }),
});

export type ReleaseRequest = z.infer<typeof releaseRequestSchema>;

export type ReleaseDecision = {
  releaseId: string;
  decision: "approve" | "hold";
  developerDiagnostics: "captured" | "disabled" | "not_needed";
};

export async function decideRelease(
  input: ReleaseRequest,
  infrai: InfraiClient,
): Promise<ReleaseDecision> {
  if (input.build.status === "passed") {
    return { releaseId: input.release.id, decision: "approve", developerDiagnostics: "not_needed" };
  }

  const diagnosticsEnabled = await infrai.flags.is_enabled("secure-build-diagnostics");
  if (!diagnosticsEnabled) {
    return { releaseId: input.release.id, decision: "hold", developerDiagnostics: "disabled" };
  }

  const exception = [
    "BuildFailed",
    `component=${input.build.component}`,
    `commit=${input.build.commit}`,
    `environment=${input.release.environment}`,
  ].join(" ");
  await infrai.errors.capture(exception, `build-${input.build.id}`);

  return { releaseId: input.release.id, decision: "hold", developerDiagnostics: "captured" };
}
