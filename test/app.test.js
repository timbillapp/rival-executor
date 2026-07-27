import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { createApp } from "../src/app.js";

const servers = [];

async function start(options = {}) {
  const server = createApp(options);
  servers.push(server);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  return `http://127.0.0.1:${port}`;
}

afterEach(async () => {
  await Promise.all(
    servers.splice(0).map((server) =>
      new Promise((resolve) => server.close(resolve))
    ),
  );
});

test("health check is public and reports configuration", async () => {
  const baseUrl = await start({
    env: { WORKER_SHARED_SECRET: "test-secret" },
  });
  const response = await fetch(`${baseUrl}/healthz`);
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.ok, true);
  assert.equal(data.service, "rival-executor");
  assert.equal(data.configured.worker_secret, true);
  assert.equal(data.configured.quatarly, false);
});

test("job endpoint rejects an invalid worker secret", async () => {
  const baseUrl = await start({
    env: { WORKER_SHARED_SECRET: "test-secret" },
  });
  const response = await fetch(`${baseUrl}/v1/jobs`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Worker-Secret": "wrong-secret",
    },
    body: JSON.stringify({ message: "Change the title", files: [] }),
  });
  assert.equal(response.status, 401);
});

test("job endpoint returns a validated structured patch", async () => {
  const fakeProvider = async () =>
    new Response(JSON.stringify({
      model: "test-model",
      choices: [{
        message: {
          content: JSON.stringify({
            summary: "Updated the title.",
            changes: [{
              path: "src/App.js",
              action: "update",
              content: "export default function App(){return 'New title'}",
            }],
            verification: ["Open the home page."],
          }),
        },
      }],
    }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });

  const baseUrl = await start({
    env: {
      WORKER_SHARED_SECRET: "test-secret",
      QUATARLY_API_KEY: "test-provider-key",
    },
    fetchImpl: fakeProvider,
  });
  const response = await fetch(`${baseUrl}/v1/jobs`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Worker-Secret": "test-secret",
    },
    body: JSON.stringify({
      message: "Change the title",
      files: [{ path: "src/App.js", content: "export default function App(){}" }],
    }),
  });
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.success, true);
  assert.equal(data.status, "patch_ready");
  assert.equal(data.applied, false);
  assert.equal(data.changes[0].path, "src/App.js");
});

test("job endpoint repairs a provider response that is not valid JSON", async () => {
  let providerCalls = 0;
  const fakeProvider = async () => {
    providerCalls += 1;
    const content = providerCalls === 1
      ? "Here is the change: update src/App.js to use the new title."
      : JSON.stringify({
        summary: "Updated the title.",
        changes: [{
          path: "src/App.js",
          action: "update",
          content: "export default function App(){return 'Repaired title'}",
        }],
        verification: [],
      });
    return new Response(JSON.stringify({
      model: "test-model",
      choices: [{ message: { content } }],
    }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };

  const baseUrl = await start({
    env: {
      WORKER_SHARED_SECRET: "test-secret",
      QUATARLY_API_KEY: "test-provider-key",
    },
    fetchImpl: fakeProvider,
  });
  const response = await fetch(`${baseUrl}/v1/jobs`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Worker-Secret": "test-secret",
    },
    body: JSON.stringify({
      message: "Change the title",
      files: [{ path: "src/App.js", content: "export default function App(){}" }],
    }),
  });
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.success, true);
  assert.equal(data.changes[0].content.includes("Repaired title"), true);
  assert.equal(providerCalls, 2);
});

test("job endpoint accepts a forced Quatarly tool call", async () => {
  const fakeProvider = async () =>
    new Response(JSON.stringify({
      model: "test-model",
      choices: [{
        message: {
          content: null,
          tool_calls: [{
            type: "function",
            function: {
              name: "submit_patch",
              arguments: JSON.stringify({
                summary: "Updated through a tool call.",
                changes: [{
                  path: "src/App.js",
                  action: "update",
                  content: "export default function App(){return 'Tool result'}",
                }],
                verification: [],
              }),
            },
          }],
        },
      }],
    }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });

  const baseUrl = await start({
    env: {
      WORKER_SHARED_SECRET: "test-secret",
      QUATARLY_API_KEY: "test-provider-key",
    },
    fetchImpl: fakeProvider,
  });
  const response = await fetch(`${baseUrl}/v1/jobs`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Worker-Secret": "test-secret",
    },
    body: JSON.stringify({
      message: "Change the title",
      files: [{ path: "src/App.js", content: "export default function App(){}" }],
    }),
  });
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.success, true);
  assert.equal(data.changes[0].content.includes("Tool result"), true);
});
