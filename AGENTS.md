<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Nova AI server logic (chat, images, memories) lives in `src/lib/nova.server.ts`, exposed through `/api/*` server routes so the browser keeps calling the same paths the original app used.
- Image generation calls the Lovable AI Gateway (`LOVABLE_API_KEY`); never reintroduce a direct Gemini image call.
- Chat models live in one registry (`src/lib/ai/registry.ts`) and are called through `src/lib/ai/providers.server.ts` (Chat Completions for OpenAI-compatible models, the Messages API for Claude via `src/lib/ai/anthropic.ts`, streamed NDJSON to the browser); built-in Claude calls go through the `@lovable.dev/ai-gateway` SDK; personal OpenAI/Anthropic keys are optional paid providers; automatic fallback only uses no-payment providers with a configured key, and the built-in paid provider is used only when the user picks it, so usage is never silently billed.
- Chat streams finish on the provider's SSE completion marker and propagate explicit user cancellation upstream; NDJSON activity events mirror actual tool calls, and the client follows streamed text only while the reader stays near the bottom so touch scrolling remains usable; never add timer aborts to AI generation.
- Every `/api/*` route that reads user data or spends AI quota calls `requireUser` (`src/lib/api-auth.server.ts`) and uses the user-scoped client, so RLS — not app code — enforces per-user access; browser calls attach the token with `authHeaders()`.
- Signed-in pages live under `src/routes/_authenticated/` (client-only gate redirecting to `/login?redirect=…`); post-login destinations pass through `safeRedirect` to block open redirects.
- Minecraft knowledge uses dedicated source/entry/vector tables and helpers under `src/lib/minecraft`; public library reads use a publishable client, while paid retrieval requires authenticated server functions, so the shared memory access pattern is never copied.
- Minecraft evidence is passed to Nova chat only through a trusted server argument, never a client request field, to keep retrieval separate from user instructions.
- Firecrawl research uses the linked gateway-backed connection on the server; embeddings retain the assigned model's full dimensions, so source credentials and vector contracts remain isolated from the UI.
- Pack generation goes through finalizePack (src/lib/minecraft/pack.ts) so manifests, UUIDs and versions are server-controlled, never trusted from AI output.
- Saved projects (Phase 8) store pack files as JSON snapshots in the private `saved-projects` bucket under `<user_id>/<project_id>/v<n>.json`, with metadata in `saved_projects`/`saved_project_versions`; archives are rebuilt client-side with buildArchive so stored data stays editable and owner-scoped by RLS.
- Pack quality, performance profiling, auto-repair and CurseForge export are pure browser-safe modules in `src/lib/minecraft/` (quality-gate, performance, repair, curseforge) so they run client-side on the in-editor pack and stay unit-testable; `finalizePack` must preserve `encoding` so repaired PNG textures stay binary.
- Pack Creator model choice is validated server-side against the built-in model list (`packModel`); Auto keeps the Gemini retry chain, while a picked model is used alone so a choice is never silently swapped. Each generated pack keeps its original kind and target version so validation, saving and export cannot drift when the next-generation form changes.
- Runway video and ElevenLabs speech use only authenticated user-owned API slots via media server modules; video task proofs bind IDs to the user and key to prevent cross-user polling, and neither service silently falls back to billed built-in AI.

- Vibrant Visuals format references live in browser-safe guide/schema modules; shader planning receives the full guide, file writing receives path-specific sections, and unknown schema keys only warn because the reference is not exhaustive.
- API slot keys are verified by `src/lib/slot-check.server.ts` (read-only provider calls, never returns the key) so users see why a key fails; Stability images use only the user's slot key.
