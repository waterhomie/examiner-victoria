# Say It Again · IELTS Speaking Practice

> **V4 | AI IELTS Speaking Coach** — current `main` release line ([PR #61](https://github.com/waterhomie/say-it-again/pull/61)).

V4 replaces the chat-stream UI with a screen-based coach flow (call → question → marking → review → retake → recap), adds a structured `feedback` object to `/api/answer`, and keeps the mature V3 mechanisms (recording, STT fallback, TTS, question bank, Prompt, scoring, Practice/Mock rules). See [V4 Handoff](docs/V4_HANDOFF.md).

Say It Again is an IELTS Speaking practice app with Clara as your examiner. It combines structured Practice and Mock flows with recording, transcription, AI feedback, spoken examiner prompts, reports, and lightweight anonymous feedback.

## Current status

V4 is the current product line on the default branch, `main`. Five anonymous testers (T001–T005) completed the earlier invitation round, producing feedback records F001–F016. The next step is targeted V4 follow-up validation; this is not a broad public release or a claim of market validation.

- Current repository: [waterhomie/say-it-again](https://github.com/waterhomie/say-it-again)
- Default and development branch: `main`
- Current V4 entry: [Open Say It Again](https://examiner-victoria-v3-320075-7-1330057446.sh.run.tcloudbase.com/)
- Health check: [`/api/health`](https://examiner-victoria-v3-320075-7-1330057446.sh.run.tcloudbase.com/api/health)
- Current release line: V4 on `main` ([PR #61](https://github.com/waterhomie/say-it-again/pull/61)); the [V3 beta tag](https://github.com/waterhomie/say-it-again/releases/tag/v3.0.0-beta.1) is historical.
- V4 implementation and follow-up: [V4 Handoff](docs/V4_HANDOFF.md)
- Frozen V2 Railway reference: [Examiner Victoria V2](https://examiner-victoria-v2-production.up.railway.app)

The GitHub repository was renamed from `waterhomie/examiner-victoria-v2` to `waterhomie/examiner-victoria` on 2026-07-13, then to `waterhomie/say-it-again`. The canonical local worktree folder keeps its historical name. The active runtime and tooling now live in top-level `frontend/`, `backend/`, and `scripts/`. Current operating guides live in `docs/`; `v2/` contains frozen V2 historical evidence. See the [project archives](archive/README.md) for the original prototype and the Python/API exercises.

## Practice features

- Practice and Mock modes
- IELTS Speaking Part 1, Part 2, Part 3, and Full flows
- voice-first Mock experience
- direct-topic Part 1 practice with up to four non-duplicate questions
- browser recording and server-side transcription
- AI examiner questions and feedback
- configurable OpenAI-compatible or Tencent Cloud TTS
- text fallback when TTS is unavailable
- reports, transcripts, practice records, export, and download
- runtime/build diagnostics and a user-facing System check
- mobile H5 support and anonymous tester feedback

## Architecture

- React 19 + Vite + pnpm frontend
- FastAPI + Pydantic backend
- a single Docker container
- FastAPI serves both the built frontend and `/api`
- frontend-held sessions passed through API requests
- no account system or application database

Active React code lives in `frontend/`, active FastAPI code and question-bank data live in `backend/`, and current PowerShell tooling lives in `scripts/`. The question bank is exposed by `backend/question_bank/`; the production entrypoint is `backend.app:app`, and the built frontend is served from `frontend/dist`.

Phase 0 audit, Phase 1 runtime paths, Phase 3 scripts/documents, and Phase 2 question-bank packaging are complete. The root `validate_question_bank.py` remains the stable validation command; no further repository-structure refactor is currently planned.

## Deployment and providers

The current domestic V4 entry is the CloudBase URL listed above, as supplied by the project owner. The earlier V3 beta service is no longer available; see the [Deployment Guide](docs/DEPLOYMENT.md). The V4 service's CloudBase build branch and port have not been reconfirmed.

The earlier V3 validation covered iPhone Wi-Fi, iPhone 4G, Safari, the WeChat embedded browser, HTTPS, microphone recording, local playback, and the transcribe/answer/TTS API chain with VPN disabled. It does not establish V4-specific device coverage or universal Android, carrier, 5G, concurrency, or broad-public coverage.

Railway remains historical deployment and rollback context:

- the V2 Railway deployment represents the frozen V2 baseline
- the V3 Railway beta was an overseas test baseline
- Railway is not the current domestic V4 entry

Provider positioning:

- LLM: existing OpenAI-compatible provider
- STT: existing server transcription path, with browser capability checks and fallback behavior
- TTS: OpenAI-compatible Audio Speech API using the existing provider key, or Tencent Cloud TextToVoice as rollback
- gTTS: explicit local/legacy provider only
- voice degradation: written feedback and the next question remain available if TTS fails

## Product boundaries

Practice sessions and refresh recovery are device-local. Feedback is based on the submitted answer and available timing information.

## Version history

| Version | Status | Reference |
| --- | --- | --- |
| V1 | Historical Streamlit prototype | Repository history |
| V2 | Frozen stable baseline | tag `v2.0.0`, commit `d592900` |
| V3 Beta | Historical release line | tag `v3.0.0-beta.1`, former CloudBase Run service |
| V4 | Current `main` release line | [PR #61](https://github.com/waterhomie/say-it-again/pull/61) |

## Documentation

- [V4 Handoff](docs/V4_HANDOFF.md) — V4 coach UI scope, API changes, open decisions
- [V3 Current Status](docs/V3_CURRENT_STATUS.md) — historical V3 snapshot; online entry has changed
- [User Feedback Log](docs/USER_FEEDBACK_LOG.md) — tester evidence and decisions
- [V3 Beta Constraints](docs/V3_BETA_CONSTRAINTS.md) — historical V3 scope and cost boundaries
- [Runtime Dependencies](docs/V3_RUNTIME_DEPENDENCIES.md) — historical V3 provider and environment-variable reference
- [Runtime Diagnostics](docs/V3_RUNTIME_DIAGNOSTICS.md) — historical V3 diagnostics reference
- [Manual Test Checklist](docs/V3_MANUAL_TEST_CHECKLIST.md) — historical V3 acceptance coverage
- [Local Run Guide](docs/RUN_LOCAL.md) — current local commands and safe environment boundaries
- [Deployment Guide](docs/DEPLOYMENT.md) — current CloudBase/container contract and rollback context
- [Development Workflow](docs/DEVELOPMENT_WORKFLOW.md) — branch, release, and rollback workflow
- [AGENTS.md](AGENTS.md) — project-level AI collaboration rules

Older V3 migration, audit, and access-test documents remain as historical evidence. Use this README and the [Deployment Guide](docs/DEPLOYMENT.md) for the current entry.
