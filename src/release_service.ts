import { createServer } from "node:http";
import { createInfraiClient, InfraiError } from "./infrai_client.js";
import { decideRelease, releaseRequestSchema } from "./release_gate.js";

const apiKey = process.env.INFRAI_API_KEY;
if (!apiKey) throw new Error("Set INFRAI_API_KEY before starting the service");

const infrai = createInfraiClient(apiKey);
const port = Number(process.env.PORT ?? "3000");

const server = createServer(async (request, response) => {
  response.setHeader("Content-Type", "application/json");
  if (request.method !== "POST" || request.url !== "/release-decisions") {
    response.writeHead(404).end(JSON.stringify({ error: "not_found" }));
    return;
  }

  try {
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(Buffer.from(chunk));
    const parsed = releaseRequestSchema.safeParse(JSON.parse(Buffer.concat(chunks).toString("utf8")));
    if (!parsed.success) {
      response.writeHead(400).end(JSON.stringify({ error: "invalid_request", issues: parsed.error.issues }));
      return;
    }
    const decision = await decideRelease(parsed.data, infrai);
    response.writeHead(200).end(JSON.stringify(decision));
  } catch (error) {
    if (error instanceof InfraiError && error.status >= 400 && error.status < 500) {
      response.writeHead(error.status).end(JSON.stringify({ error: error.code, message: error.message }));
      return;
    }
    if (error instanceof SyntaxError) {
      response.writeHead(400).end(JSON.stringify({ error: "invalid_json" }));
      return;
    }
    response.writeHead(502).end(JSON.stringify({ error: "dependency_error" }));
  }
});

server.listen(port, () => console.log(`release decision service listening on http://localhost:${port}`));
