# MobilityUM Production Deployment Environment Reference

Target stack:
- **Database:** Neon (PostgreSQL)
- **Backend API:** Azure Container Apps (`Backend/Dockerfile`, HTTP port `8080`)
- **Frontend SPA:** Vercel (`frontend/`, Vite React app with `frontend/vercel.json`)

> **Important:** ASP.NET Core converts double underscores (`__`) in environment variable names to colon-separated configuration keys (`:`). For example, `ConnectionStrings__DefaultConnection` maps to `ConnectionStrings:DefaultConnection`.

## 1. Azure Container Apps (Backend API)

Configure secrets using **Container Apps Secrets** and reference them from environment variables rather than storing plain-text values in configuration.

| Environment Variable | Maps To Config Key | Secret? | Notes |
| --- | --- | --- | --- |
| `ASPNETCORE_ENVIRONMENT` | Runtime environment | No | Set to `Production`. |
| `ASPNETCORE_HTTP_PORTS` | Kestrel HTTP listener | No | Set to `8080` (already set in `Backend/Dockerfile`). Container Apps terminates TLS at ingress. |
| `TZ` | OS / .NET timezone | No | Set to `Asia/Kuala_Lumpur` (already set in `Backend/Dockerfile` with `tzdata`). |
| `ConnectionStrings__DefaultConnection` | `ConnectionStrings:DefaultConnection` | Yes | Neon PostgreSQL Npgsql connection string (`SSL Mode=Require`). Pending EF Core migrations run automatically on startup. |
| `Jwt__Key` | `Jwt:Key` | Yes | Strong random HMAC-SHA256 signing key (at least 32 characters). |
| `Jwt__Issuer` | `Jwt:Issuer` | No | Default in `appsettings.json` is `MobilitySystem`. |
| `Jwt__Audience` | `Jwt:Audience` | No | Default in `appsettings.json` is `MobilitySystemUsers`. |
| `Jwt__ExpiryHours` | `Jwt:ExpiryHours` | No | Token lifetime in hours (default `8`). |
| `Google__ClientId` | `Google:ClientId` | No | Google OAuth 2.0 Web Client ID used to validate ID token `aud` for `POST /api/auth/google` (`@siswa.um.edu.my` only). |
| `Mail__From` | `Mail:From` | No | Sender email address for MailKit SMTP notifications. |
| `Mail__Host` | `Mail:Host` | No | SMTP host (e.g., `smtp.gmail.com`). |
| `Mail__Port` | `Mail:Port` | No | SMTP port (e.g., `587` with STARTTLS). |
| `Mail__Username` | `Mail:Username` | No | SMTP username. |
| `Mail__Password` | `Mail:Password` | Yes | SMTP password / app password. |
| `Azure__FormRecognizer__Endpoint` | `Azure:FormRecognizer:Endpoint` | No | Azure Document Intelligence endpoint URL. |
| `Azure__FormRecognizer__Key` | `Azure:FormRecognizer:Key` | Yes | Azure Document Intelligence key. (`OcrService` checks `Azure__FormRecognizer__ApiKey` first, then falls back to `Azure__FormRecognizer__Key`.) |
| `Azure__BlobStorage__ConnectionString` | `Azure:BlobStorage:ConnectionString` | Yes | Azure Storage Account connection string. |
| `Azure__BlobStorage__ContainerName` | `Azure:BlobStorage:ContainerName` | No | Blob container name (default `mobility-documents`). |
| `Cors__AllowedOrigins` | `Cors:AllowedOrigins` | No | Comma-separated frontend origins with no trailing slashes (e.g., `https://<your-app>.vercel.app`). Indexed array syntax (`Cors__AllowedOrigins__0`, `Cors__AllowedOrigins__1`, ...) is also supported. If omitted, defaults to `http://localhost:5173` and `http://127.0.0.1:5173`. |

### Optional / Built-in ASP.NET Keys
- `Logging__LogLevel__Default` (defaults to `Information` in `appsettings.json`)
- `Logging__LogLevel__Microsoft.AspNetCore` (defaults to `Warning` in `appsettings.json`)
- `AllowedHosts` (defaults to `*` in `appsettings.json`)

### Health Probe & Ingress
- **Target port:** `8080`
- **Health endpoint:** `GET /health` (returns HTTP `200` with `{ "status": "healthy" }`, unauthenticated)
- **Docker build context:** `Backend/` with Dockerfile `Backend/Dockerfile`

Example build command from the repository root:

```bash
docker build -f Backend/Dockerfile -t mobilityum-backend:latest Backend
```

## 2. Vercel (Frontend SPA)

Set **Root Directory** to `frontend` in Vercel project settings. `frontend/vercel.json` provides the SPA catch-all rewrite to `/index.html` so React Router paths do not return 404 on browser refresh.

| Environment Variable | Required | Notes |
| --- | --- | --- |
| `VITE_API_URL` | Yes | Full base URL of the Backend API including `/api` and no trailing slash (e.g., `https://<your-container-app>.azurecontainerapps.io/api`). If unset locally, `frontend/src/api/axios.js` falls back to `http://localhost:5001/api`. |
| `VITE_GOOGLE_CLIENT_ID` | Yes | Google OAuth 2.0 Web Client ID (must match Backend `Google__ClientId`). Used by `GoogleOAuthProvider` on `/login`. |

Note: `.gitignore` ignores `frontend/.env` and `frontend/.env.*`, so configure `VITE_API_URL` directly in the Vercel dashboard (Production and Preview environments). Keep any local `.env` untracked.
