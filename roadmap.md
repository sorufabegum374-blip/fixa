# Minecraft knowledge system

# Current media connections
- [ ] Connect user-owned Runway slots to video generation and task status.
- [ ] Connect user-owned ElevenLabs slots to speech generation and playback.
- [ ] Verify authenticated media screens and provider handling; live generation requires saved valid keys.

- [x] Review and approve the knowledge and live-research plan.
- [x] Add structured, attributable Bedrock knowledge storage and version-aware search.
- [x] Add secure live research of official documentation and Minecraft Wiki.
- [x] Integrate internal-first retrieval and citations into Minecraft chat and generated documentation.
- [x] Verify public search, semantic indexing, live research, source handling, desktop/mobile layout, and focused tests.
- [ ] Verify signed-in Minecraft chat, follow-up and documentation download through the UI — blocked: the project has no signed-up accounts; a user must sign up and sign in first. Server-side answer/research paths were tested directly, not as a signed-in UI flow.
# Nova upgrade
- [x] Google sign-in on login/sign-up
- [x] Free live tools: weather, Wikipedia, web search, Minecraft server status
- [x] Live voice call (/voice) with lookup tools
- [x] Pack Creator: resource, behavior, add-on, shader packs (.mcpack/.mcaddon)
- [x] Starter Minecraft Bedrock knowledge entries
- [ ] Test a real voice call in the browser (needs a microphone)
# Phase 8 – Saved Projects
- [x] Per-user saved projects with version history (Cloud tables + private file storage, owner-only access)
- [x] Save / save-as-new-version from Pack Creator
- [x] Saved projects section in Minecraft Mode: rename, duplicate, delete, download any version
- [x] Tests for saving, versions, duplicate, delete, naming
- [x] Try the signed-in save/download flow in the browser — verified in the earlier auth upgrade.
- [ ] Re-link Firecrawl connection — waiting on owner connection approval; OpenRouter key is configured.

# Auth, tool access and free AI models
- [x] Correct verified free model IDs and verify a signed-in free chat reply (Groq GPT-OSS 120B returned 51).
- [x] Fix stream completion/cancellation and test quota/provider fallback without paid usage (simulated failures; 45 tests pass).
- [x] Email sign-up/sign-in errors, session refresh, sign-out, return-to-page after login
- [x] Forgot password + reset password pages
- [x] All tools behind sign-in; all /api routes check the user
- [x] Memories are per user (were shared by everyone)
- [x] Multi-provider free model registry, picker, fallback, streaming, image attach
- [x] Add free provider keys (GEMINI_API_KEY / GROQ_API_KEY / OPENROUTER_API_KEY)
- [ ] Re-link Firecrawl for live Minecraft web research — waiting on user
- [ ] Click a real password-reset email end to end — needs a real inbox

# Part 2 – Pack Creator Studio engine
- [x] Import project into new Lovable Cloud (schema, starter library, saved-projects storage, email + Google sign-in)
- [x] Quality gate, performance profile, auto repair, Android device testing, CurseForge export, in-app file editor
- [ ] Re-add AI provider keys (GEMINI/GROQ/OPENROUTER) and re-link Firecrawl — waiting on user
- [ ] Bring over old users, memories and saved projects — waiting on user exports
- [ ] Try signed-in Pack Creator flow — needs an account

# Requested Vibrant Visuals v3.1 patch
- [x] Add format guide/schema and merge only prompt and warning validation changes; retain existing implementation.
- [x] Run patch and regression tests: 132/133 pass, including all 16 guide/Vibrant Visuals tests; existing math.foo error-versus-warning assertion still fails and is unchanged as requested. Automatic build reports OK.
- [ ] Confirm a separately reported type-check result — blocked: the harness does not expose a distinct type-check result and manual project typechecks are disabled by workspace instructions.

# v3.2 patch + API slots
- [x] Apply v3.2 refs patch and run tests (134/134 pass)
- [x] API slots: Runway key valid but account has 0 credits; clear no-credits message added
- [x] Added Mistral/DeepSeek/Grok/Together chat, Stability images, and a key Test button on API Slots

# Pack creator and chat usability fixes
- [ ] Audit and fix confirmed Minecraft pack creator workflow bugs.
- [ ] Add animated, accurate chat activity indicators and restore reliable touch scrolling during streaming.
- [ ] Verify focused and full tests plus the signed-in chat/pack creator flows.
