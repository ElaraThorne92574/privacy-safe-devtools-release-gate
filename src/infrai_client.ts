export type Envelope<T> = {
  ok: boolean;
  data?: T;
  error?: { code?: string; message?: string; hint?: string };
  metadata?: unknown;
};

export class InfraiError extends Error {
  readonly code: string;
  readonly detail: Envelope<unknown>["error"];
  readonly status: number;

  constructor(
    code: string,
    detail: Envelope<unknown>["error"],
    status: number,
  ) {
    super(detail?.message ?? detail?.hint ?? code);
    this.name = "InfraiError";
    this.code = code;
    this.detail = detail;
    this.status = status;
  }
}

type Fetch = typeof fetch;

export function createInfraiClient(apiKey: string, request: Fetch = fetch) {
  const call = async <T>(
    method: "GET" | "POST",
    path: string,
    body?: unknown,
    idempotencyKey?: string,
  ): Promise<T> => {
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const response = await request(`https://api.infrai.cc${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });

      let envelope: Envelope<T>;
      try {
        envelope = (await response.json()) as Envelope<T>;
      } catch {
        throw new Error(`Infrai transport response was not JSON (HTTP ${response.status})`);
      }

      if (response.status === 429 && attempt < 3) {
        const retryAfter = Number(response.headers.get("Retry-After"));
        const delayMs = Number.isFinite(retryAfter) && retryAfter > 0
          ? retryAfter * 1000
          : 250 * 2 ** attempt;
        await new Promise((resolve) => setTimeout(resolve, delayMs));
        continue;
      }

      if (!envelope.ok) {
        throw new InfraiError(envelope.error?.code ?? "INFRAI_REJECTED", envelope.error, response.status);
      }
      if (response.status >= 500) {
        throw new Error(`Infrai transport failed with HTTP ${response.status}`);
      }
      return envelope.data as T;
    }
    throw new Error("Infrai retry budget exhausted");
  };

  return {
    flags: {
      is_enabled: (key: string) =>
        call<boolean>("GET", `/v1/flags/is_enabled/${encodeURIComponent(key)}`),
    },
    errors: {
      capture: (exception: string, idempotencyKey: string) =>
        call<unknown>("POST", "/v1/errors/capture", { exception }, idempotencyKey),
    },
  };
}

export type InfraiClient = ReturnType<typeof createInfraiClient>;
