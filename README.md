# labelwick-api

The Labelwick API service: shipments, rates, labels and webhooks. Labelwick is a fictional shipping-label company; this repository is demo data for the Topicary product tour.

The public API reference lives in the docs, not here. `openapi.yaml` is the contract the service implements.

## Run it

Requires Node.js 22 or later.

```bash
npm install
npm run dev        # http://localhost:4010
npm test
npm run typecheck
```

Local runs accept any well-formed test key, for example `lw_test_9fK2xR7mQp4LtV8nWc3s`, and use the sandbox carrier, which never leaves the process.

```bash
curl http://localhost:4010/v1/shipments -H "Authorization: Bearer lw_test_9fK2xR7mQp4LtV8nWc3s"
```

## Layout

| Path | What it holds |
| --- | --- |
| `src/app.ts` | Express app: auth, rate limits, routes, error handler |
| `src/routes/` | One router per resource |
| `src/carriers/` | Carrier adapter interface and the sandbox carrier |
| `src/webhooks/` | Event types, signing and the outbox |
| `src/config/limits.ts` | Rate limits per mode |
| `src/lib/version.ts` | API versions |
| `openapi.yaml` | The API contract |

## Changing the API

A change that breaks integrations ships in a new dated API version (`src/lib/version.ts`). Update `openapi.yaml` in the same pull request. The docs team is notified of merged pull requests automatically.
