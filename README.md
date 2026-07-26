# Rival Executor

Authenticated patch-generation worker used by Rival's Supabase Edge Function.

## What is implemented

- `GET /healthz` — Render health check.
- `POST /v1/jobs` — generates a validated structured patch from a request and
  an authorized project-file snapshot.
- Constant-time shared-secret authentication.
- Request, file, path, and output limits.
- Secret-file and path-traversal filtering.

The worker deliberately does not execute arbitrary client code. It currently
returns `applied: false`. Automatic application and builds require an authorized
project storage/build adapter.

## Required environment variables

```text
WORKER_SHARED_SECRET
QUATARLY_API_KEY
QUATARLY_BASE_URL=https://api.quatarly.cloud/v1
QUATARLY_MODEL=claude-sonnet-4-6-20250929
```

The existing Supabase variables may also be configured for the upcoming job and
project adapter:

```text
SUPABASE_URL
SUPABASE_SERVICE_ROLE_KEY
```

Never commit `.env` files or credentials.

## Local test

```bash
npm test
npm start
```

## Render settings

```text
Runtime: Node
Build command: npm install
Start command: npm start
Health check: /healthz
```

## Job request

```http
POST /v1/jobs
Content-Type: application/json
X-Worker-Secret: <shared secret>
```

```json
{
  "project_id": "project-123",
  "message": "Fix the broken mobile menu",
  "files": [
    {
      "path": "src/App.tsx",
      "content": "..."
    }
  ]
}
```

The response contains a `changes` array with complete contents for each created
or updated file. The caller must apply those changes through an authorized
project API.
