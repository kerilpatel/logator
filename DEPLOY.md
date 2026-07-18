# Deploying Logator to Azure (free tier)

## Currently deployed

| | |
|---|---|
| **Dashboard** | https://logator.kerilpatel.com (also https://victorious-rock-0de65e900.7.azurestaticapps.net) |
| **API** | https://logator-api.thankfulriver-47c6d69b.centralindia.azurecontainerapps.io |
| **API docs** | https://logator-api.thankfulriver-47c6d69b.centralindia.azurecontainerapps.io/api/docs/ |
| **Sign in** | `demo` / `logator-demo-2026` |

Resource group `personal-website-and-projects`. Container app `logator-api` and
environment `logator-env` in Central India; static web app `logator-dashboard`
in East Asia (Static Web Apps is not offered in the India regions). Image at
`ghcr.io/kerilpatel/logator-api:v1`.

The rest of this document is the general guide, written so the deployment can be
reproduced from scratch or torn down.


Frontend on **Azure Static Web Apps (Free)**, API on **Azure Container Apps**
(consumption, inside the monthly free grant), image on **GitHub Container
Registry** (free for public images).

Total running cost: **£0**, provided the guardrails below are respected.

---

## The two constraints that shape this deployment

Read these before running anything; they explain choices that otherwise look
arbitrary.

**1. The database is ephemeral, and it has to be.**

Azure's persistent storage for Container Apps is an Azure Files (SMB) mount, and
SQLite must not run there. Both vendors say so directly:

> All processes using a database must be on the same host computer; WAL does not
> work over a network filesystem.
> — [SQLite WAL documentation](https://www.sqlite.org/wal.html)

> Don't use storage mounts for local databases, such as SQLite, or for any other
> applications and components that rely on file handles and locks.
> — [Azure App Service storage docs](https://learn.microsoft.com/en-us/azure/app-service/configure-connect-to-azure-storage)

So the database lives on the container's own local disk and is rebuilt from
`seed_demo` on every cold start. An ephemeral database is a demo limitation; a
corrupted one would be a bug. If you want real persistence, move to Postgres —
that is the change the main README already names.

**2. Scale-to-zero is what keeps it free.**

The Container Apps free grant is 180,000 vCPU-seconds per subscription per
month. At the minimum 0.25 vCPU, running always-on for a 730-hour month would
need roughly 657,000 — about 3.6× over. With `--min-replicas 0` you only consume
the grant while actually serving requests, which is far inside it.

The cost of that: the first request after an idle period takes a few seconds to
cold-start, and it wipes the database. The dashboard shows a banner saying so.

**`--max-replicas 1` is not optional.** Each replica gets its own local SQLite
file, so two replicas means two divergent databases and responses that change
depending on which one you hit.

---

## Prerequisites

```bash
# Azure CLI
brew install azure-cli          # macOS; see docs for other platforms
az login
az account set --subscription "<your-subscription-name-or-id>"

# Docker Desktop must be installed and running
docker info > /dev/null && echo "docker ok"
```

Register the resource providers once per subscription:

```bash
az provider register --namespace Microsoft.App --wait
az provider register --namespace Microsoft.OperationalInsights --wait
```

---

## Step 1 — Build and publish the API image

GitHub Container Registry is free for public images, and a public image means
Container Apps can pull it with no registry credentials to manage.

```bash
export GH_USER=<your-github-username>
export IMAGE=ghcr.io/$GH_USER/logator-api:v1

# A classic PAT with write:packages scope
echo $GHCR_TOKEN | docker login ghcr.io -u $GH_USER --password-stdin

# --platform matters on Apple silicon: Container Apps runs amd64, and an arm64
# image will build fine here and then fail to start in Azure.
docker build --platform linux/amd64 -t $IMAGE logator_backend
docker push $IMAGE
```

Then open `https://github.com/users/$GH_USER/packages/container/logator-api/settings`
and set visibility to **Public**. Skipping this is the most common failure: the
container app will report an image-pull error.

Check it locally first — a broken image is much cheaper to find here:

```bash
docker run --rm -p 8000:8000 \
  -e DJANGO_SECRET_KEY=local-test-key-please-change \
  -e DJANGO_ALLOWED_HOSTS=localhost,127.0.0.1 \
  -e DJANGO_SECURE_SSL_REDIRECT=False \
  $IMAGE

curl http://localhost:8000/healthz                    # {"status": "ok"}
curl -X POST http://localhost:8000/api/v1/auth/login/ \
  -H "Content-Type: application/json" \
  -d '{"username":"demo","password":"logator-demo-2026"}'
```

`DJANGO_SECURE_SSL_REDIRECT=False` is needed **only for this local check**.
Production settings redirect every plain-HTTP request to HTTPS, which is right
behind the Container Apps ingress but means every local call returns a bare 301
otherwise. `/healthz` is exempt either way, so a health check alone would look
fine while the rest of the API appeared broken. Do not set this in Azure.

---

## Step 2 — Create the Container App

```bash
export RG=logator-rg
export LOCATION=eastus
export ACA_ENV=logator-env
export APP=logator-api

az group create -n $RG -l $LOCATION

az containerapp env create -n $ACA_ENV -g $RG -l $LOCATION

export DJANGO_SECRET=$(python3 -c "import secrets; print(secrets.token_urlsafe(64))")

az containerapp create \
  -n $APP -g $RG --environment $ACA_ENV \
  --image $IMAGE \
  --target-port 8000 --ingress external \
  --cpu 0.25 --memory 0.5Gi \
  --min-replicas 0 --max-replicas 1 \
  --secrets django-secret="$DJANGO_SECRET" \
  --env-vars \
    DJANGO_SETTINGS_MODULE=logator_backend.settings.prod \
    DJANGO_SECRET_KEY=secretref:django-secret \
    DJANGO_DEBUG=False \
    LOGATOR_SEED_DEMO=true
```

Capture the hostname it was given:

```bash
export API_FQDN=$(az containerapp show -n $APP -g $RG \
  --query properties.configuration.ingress.fqdn -o tsv)
echo "https://$API_FQDN"
```

`ALLOWED_HOSTS` cannot be set before this point, because the hostname does not
exist until the app does. Set it now:

```bash
az containerapp update -n $APP -g $RG \
  --set-env-vars DJANGO_ALLOWED_HOSTS="$API_FQDN"

curl "https://$API_FQDN/healthz"            # {"status": "ok"}
```

---

## Step 3 — Build and deploy the dashboard

Static Web Apps' **Free** plan cannot proxy `/api` to a Container App —
["Bring your own APIs is only available in the Standard plan"](https://learn.microsoft.com/en-us/azure/static-web-apps/apis-overview).
So the dashboard calls the API cross-origin, and its absolute URL is baked in at
build time.

```bash
cd logator_dashboard

VITE_API_BASE_URL="https://$API_FQDN/api/v1" \
VITE_DEMO_MODE=true \
npm run build

az staticwebapp create -n logator-dashboard -g $RG -l eastus2 --sku Free

export SWA_TOKEN=$(az staticwebapp secrets list \
  -n logator-dashboard -g $RG --query properties.apiKey -o tsv)

npx @azure/static-web-apps-cli deploy ./dist \
  --deployment-token "$SWA_TOKEN" --env production

export SWA_URL=$(az staticwebapp show -n logator-dashboard -g $RG \
  --query defaultHostname -o tsv)
echo "https://$SWA_URL"
cd ..
```

Static Web Apps is only offered in a few regions; `eastus2` works regardless of
where the resource group lives.

---

## Step 4 — Let the API accept the dashboard's origin

The last link in the loop. Until this runs, the browser blocks every API call.

```bash
az containerapp update -n $APP -g $RG \
  --set-env-vars \
    DJANGO_CORS_ALLOWED_ORIGINS="https://$SWA_URL" \
    DJANGO_CSRF_TRUSTED_ORIGINS="https://$SWA_URL"
```

Verify the preflight is accepted:

```bash
curl -si -X OPTIONS "https://$API_FQDN/api/v1/auth/login/" \
  -H "Origin: https://$SWA_URL" \
  -H "Access-Control-Request-Method: POST" | grep -i access-control-allow-origin
```

Then open `https://$SWA_URL` and sign in as **`demo` / `logator-demo-2026`**.

---

## Staying free

| Resource | Plan | Cost |
|---|---|---|
| Container Apps | Consumption, 0.25 vCPU, min-replicas 0 | £0 inside the 180k vCPU-s/month grant |
| Static Web Apps | Free | £0 |
| GitHub Container Registry | Public image | £0 |
| Log Analytics workspace | Created automatically by the ACA environment | £0 inside 5 GB/month ingestion |

Things that would start charging:

- **`--min-replicas 1`.** Always-on exceeds the grant roughly 3.6× over.
- **Azure Container Registry.** Basic is about $5/month; GHCR is why this guide
  avoids it.
- **Log Analytics above 5 GB/month.** Gunicorn access logs are the main source.
  Cap retention if it grows: `az monitor log-analytics workspace update -g $RG -n <ws> --retention-time 30`.

Check what is actually running:

```bash
az containerapp replica list -n $APP -g $RG -o table   # empty when idle: correct
az consumption usage list --top 20 -o table
```

Tear everything down — this deletes the resource group and everything in it:

```bash
az group delete -n $RG --yes --no-wait
```

---

## Redeploying

```bash
# API
docker build --platform linux/amd64 -t ghcr.io/$GH_USER/logator-api:v2 logator_backend
docker push ghcr.io/$GH_USER/logator-api:v2
az containerapp update -n $APP -g $RG --image ghcr.io/$GH_USER/logator-api:v2

# Dashboard
cd logator_dashboard
VITE_API_BASE_URL="https://$API_FQDN/api/v1" VITE_DEMO_MODE=true npm run build
npx @azure/static-web-apps-cli deploy ./dist --deployment-token "$SWA_TOKEN" --env production
```

Use a new image tag rather than reusing `:v1`. Container Apps creates a revision
per image reference, and pushing new bytes to the same tag does not reliably
trigger one.

---

## Troubleshooting

**Container never becomes ready.** Check the logs first:

```bash
az containerapp logs show -n $APP -g $RG --tail 100
```

- `exec format error` — the image was built for arm64. Rebuild with
  `--platform linux/amd64`.
- `denied` / `unauthorized` on pull — the GHCR package is still private.
- `DisallowedHost` — `DJANGO_ALLOWED_HOSTS` does not match the FQDN.

**Dashboard loads but every API call fails.** Open the browser console. A CORS
error means Step 4 has not run, or `SWA_URL` was recorded with a trailing slash
or a `https://` prefix duplicated. The value must be exactly
`https://<hostname>`, no trailing slash.

**Everything worked, then the data disappeared.** Working as designed — the app
scaled to zero and the database was rebuilt from seed. See constraint 1.
