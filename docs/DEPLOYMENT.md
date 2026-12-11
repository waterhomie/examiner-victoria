# Examiner Victoria V4 deployment

> Active runtime source and tooling are in top-level `frontend/`, `backend/`, and `scripts/`. The `v2/` directory contains frozen historical evidence only. [V3 Current Status](V3_CURRENT_STATUS.md) is a historical snapshot; its online entry has changed.

The GitHub source repository is [`waterhomie/examiner-victoria`](https://github.com/waterhomie/examiner-victoria). Examiner Victoria uses one Docker container: Vite builds the React frontend, FastAPI serves the resulting static files, and the same HTTPS origin exposes `/api`. This deployment shape is supported on CloudBase Run and remains compatible with Railway.

## Current deployment roles

### CloudBase Run — current domestic V4 entry

- Public URL: <https://examiner-victoria-v3-320075-7-1330057446.sh.run.tcloudbase.com/>
- Health: `/api/health`
- Runtime diagnostics: `/api/diagnostics/runtime`

The project owner identified this as the V4 deployment. Its CloudBase service name and configuration have not yet been reconfirmed. CloudBase deployment and source-branch selection remain human-controlled. Do not assume automatic deployment, switch branches, create resources, or publish a new version without explicit authorization.

### Former V3 beta CloudBase service — historical and rollback context

- Service: `examiner-victoria-v3-beta`
- Former public URL: <https://examiner-victoria-v3-beta-281197-7-1330057446.sh.run.tcloudbase.com>
- Status: `INVALID_HOST`, confirmed 2026-11-24; this is not an active entry or a currently usable rollback URL.

The former V3 configuration recorded Shanghai as the region, `main` as the source branch, and `8080` as the container port. These values have not been reconfirmed for the V4 service. The first V3 main-based deployment and core product flow had been manually verified by the project owner.

### Railway — historical and rollback context

- The original V2 Railway service represents the frozen V2 baseline.
- The V3 Railway beta was an overseas test baseline.
- Railway is not the current domestic V4 entry.
- Keep the Railway files and instructions below for reproducibility, rollback context, and overseas checks; do not treat them as the default V4 deployment path.

## Container contract

The repository root contains the deployable files:

```text
Dockerfile
.dockerignore
railway.json
render.yaml
scripts/check_deploy_config.ps1
```

The root Dockerfile builds `frontend` with pnpm, copies the React `dist` into the Python image, installs `backend/requirements.txt`, copies `backend/` including `backend/question_bank/`, and starts the FastAPI application. The root validator is not a production runtime dependency and is not copied into the image. The hosting platform supplies `PORT`; the V4 CloudBase port has not been reconfirmed.

FastAPI serves:

```text
https://your-public-domain/
https://your-public-domain/api/health
https://your-public-domain/api/diagnostics/runtime
```

## CloudBase configuration

Configure non-sensitive settings and secrets in the CloudBase console. Never commit real values or paste them into documentation.

Core provider and safety variable names are documented in [V3 Runtime Dependencies](V3_RUNTIME_DEPENDENCIES.md). The OpenAI-compatible TTS path reuses `API_KEY` and `BASE_URL` and adds:

```text
TTS_PROVIDER
TTS_MODEL
TTS_VOICE
TTS_RESPONSE_FORMAT
TTS_SPEED
```

The retained Tencent TTS rollback path uses:

```text
TTS_PROVIDER
TENCENTCLOUD_SECRET_ID
TENCENTCLOUD_SECRET_KEY
TENCENT_TTS_REGION
TENCENT_TTS_VOICE_TYPE
TENCENT_TTS_CODEC
TENCENT_TTS_SAMPLE_RATE
TENCENT_TTS_SPEED
TENCENT_TTS_VOLUME
```

Use `TTS_PROVIDER=openai_compatible` to route speech through the existing OpenAI-compatible provider, or `TTS_PROVIDER=tencent` to retain the Tencent Cloud rollback path. Credential values belong only in the deployment secret store.

Optional build identity uses:

```text
APP_GIT_SHA
APP_BUILD_TIME
APP_DEPLOY_TARGET
APP_SOURCE_BRANCH
APP_VERSION
```

See [Build Version Diagnostics](V3_BUILD_VERSION_DIAGNOSTICS.md) for safe placeholder examples.

Other backend settings include the existing LLM/STT provider variables, CORS, upload limits, answer/session limits, rate limits, TTS limits, and telemetry protection. Refer to the runtime dependency document and environment examples for names; do not copy real environment values into Git.

## Provider behavior

- LLM uses the existing OpenAI-compatible provider adapter.
- STT uses the existing server transcription path.
- TTS supports the OpenAI-compatible Audio Speech API through the existing provider key and Tencent Cloud TextToVoice as a rollback provider.
- gTTS is an explicit local/legacy option only.
- If TTS is unconfigured, times out, or fails, written feedback and the next question remain available.
- Runtime logs and diagnostics must not contain credentials, complete environment dumps, recordings, full user answers, or transcripts.

## CloudBase release checklist

Record the intended commit and retain a known-good CloudBase version for rollback.

Before a human-triggered deployment:

1. Confirm the intended Git commit and source branch.
2. Review the root `Dockerfile` and deployment diff.
3. Confirm required variable names are present in the CloudBase configuration without exposing values.
4. Set non-sensitive build identity fields for the intended build.
5. Deploy from the selected source branch.
6. Verify the exact deployed build with runtime diagnostics.
7. Check the frontend, `/api/health`, and `/api/diagnostics/runtime`.
8. Run one controlled manual flow only when provider calls are explicitly authorized.
9. Record non-sensitive results and observed timing/cost.
10. Retain the previous CloudBase version for rollback.

## Local deployment checks

Run the repository deployment check before a hosting change:

```powershell
powershell.exe -ExecutionPolicy Bypass -File .\scripts\check_deploy_config.ps1
```

If Docker Desktop is available:

```powershell
powershell.exe -ExecutionPolicy Bypass -File .\scripts\check_deploy_config.ps1 -BuildDockerImage
```

The local full-stack preview is documented in [RUN_LOCAL.md](RUN_LOCAL.md).

## Public smoke check

For the one-service architecture, use the same origin for frontend and backend:

```powershell
powershell.exe -ExecutionPolicy Bypass -File .\scripts\check_deployed_app.ps1 `
  -BackendUrl "https://your-public-domain" `
  -FrontendUrl "https://your-public-domain"
```

Use protected/admin checks only with explicit authorization, and never print the token.

The script checks the homepage, health, diagnostics, CORS, and the default season from `/api/practice-options`. It writes a test telemetry event, starts Part 1 Practice and a full Mock, and submits a synthetic identity response to the Mock. Pass `-QuestionBankSeason may-aug` to check the archive instead. These flows use the question bank and do not require a paid model call.

## Railway historical path

For reproducing the historical Railway shape:

1. Connect Railway to the repository root.
2. Select the intended historical or rollback branch explicitly.
3. Build the root Dockerfile or use `railway.json`.
4. configure variables in the Railway dashboard without committing values.
5. deploy and verify the generated HTTPS domain.
6. check the homepage, `/api/health`, and safe diagnostics.

The committed Railway configuration is retained, but ordinary V4 domestic deployment work should not modify Railway.

## Other compatible hosting paths

The Docker image can also run on Render, Fly.io, or the prepared VPS setup. Those are compatibility options, not the current V4 release target.

VPS support files remain under:

```text
deploy/vps/docker-compose.yml
deploy/vps/Caddyfile
deploy/vps/.env.example
deploy/vps/README.md
```

Before using another platform, review domestic accessibility, HTTPS, filing and domain requirements, provider egress, privacy, cost, and rollback using current official sources.

## Phone verification order

Use the maintained [V3 Manual Test Checklist](V3_MANUAL_TEST_CHECKLIST.md). A minimal controlled sequence is:

1. Open the HTTPS page and run System check.
2. Confirm secure context, storage, microphone availability, recording, and local playback.
3. Test written interaction without provider calls when possible.
4. With explicit authorization, record one short answer and confirm transcription.
5. Confirm written feedback and the next question remain visible.
6. Test TTS playback from a user gesture on iOS or WeChat.
7. Confirm a TTS failure degrades to text without a cold-start error.
8. Recheck health and non-sensitive runtime diagnostics.

Do not generalize a successful iPhone or WeChat check to all Android devices, carriers, 5G networks, or concurrency levels.

## Rollback

- CloudBase: select a previously verified version or traffic target through the console.
- Git: revert the faulty change; do not rewrite history.
- V2 baseline: preserve tag `v2.0.0`, its frozen commit, and the frozen V2 Railway service.
- V3 Beta: preserve tag `v3.0.0-beta.1`, its GitHub Pre-release, and verified CloudBase versions.

Repository/default-branch changes, tag or Release deletion, remote changes, and CloudBase source-branch changes require explicit human confirmation; they are not routine deployment steps.
