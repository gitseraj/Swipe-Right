# swipe/right

**Job hunting, but make it a match.** Upload a resume and get a game-style "dev card". Then swipe through real tech jobs from hirist. At the end of each week you get a Spotify-Wrapped-style recap of how you hunted.

Built for hirist Techground 2026.

## Run it

```bash
# 1. Put your hirist key in .env at the repo root (gitignored)
cat > .env <<'EOF'
HIRIST_MCP_URL=https://www.hirist.com/hiristTechground/mcp
HIRIST_KEY=tg_your_key_here
EOF

# 2. Install and start (API on :8787, web on :5173)
cd web && npm install && npm run dev
```

Open http://localhost:5173. Pick **Try a demo profile** for a stage-safe run, or drop in a PDF or text resume.

Keys: `←` pass · `→` apply · `↑` super-apply · `Esc` close. In the Wrapped, click or tap anywhere to advance.

Production build: `npm run build && npm start`. The Express server then serves `dist/`.

## The flow

1. **Resume → dev card.** The resume text is parsed into skills, years of experience, city and title. Skills are normalised against hirist's own skill catalogue. The card shows an archetype (Pixel Wizard, API Whisperer, Prompt Sorcerer…), a level, stat bars and a rarity tier. Rarity comes from the real candidates-per-job ratio for your top skill.
2. **Swipe deck.** Active jobs ranked by how many of your skills they need, your experience fit, your city and how recently they were posted. Each card shows a match score with reasons, the salary band, a competition meter (the real applicant count) and the full listing on tap.
3. **It's a Match!** A high-score right swipe or any super-apply triggers the match screen.
4. **Their dating profile.** Tap ⓘ on any card to see a **ghost meter** (the share of applicants the company ever responds to), red and green flags (pay versus market, hiring activity, Tier-1 crowd, where alumni went) and **your competition**: hirist's top-ranked real applicants for that job, compared skill by skill with you.
5. **⚔️ Salary Boss Fight.** After a match, negotiate with the recruiter in a turn-based mini-game. Every move uses real data: market pay for your skill in your city, how rare your skill is (candidates per job), how many other matches you have, and the job's real applicant count. Bluffing can backfire. The recruiter's replies are written live by Divyam and spoken by ElevenLabs.
6. **The deck learns your type.** Each swipe updates a small preference model (work mode, pay band, skills). Unseen cards re-rank live, and a chip shows what it has learned.
7. **🔮 Twin picks.** We find your closest real "twin" among hirist's 1 lakh candidates and mix hirist's own matcher picks for them into your deck.
8. **Weekly Wrapped.** After 15 swipes (or any time from the Week pill) you get 10 story slides. They cover swipe count, how picky you were, "your type", top skills, your #1 crush, recruiters who swiped back, live market numbers, your peak swiping hour and a shareable summary card.

## The narrator (ElevenLabs)

A flirty dating-show narrator with live captions. It speaks in these places:
- **🎙️ Hear pitch** on each card: the job delivers a pickup line built from its real data (company, salary, location, shared skills). It only plays when clicked.
- **It's a Match!** and super-likes.
- Occasional teasing comments: 3 passes in a row, your first apply, 10 swipes, week complete. At most one every 4 swipes.
- **Wrapped:** a narrated intro and outro.

Setup: add `ELEVENLABS_API_KEY=...` to `.env` (optional: `ELEVENLABS_VOICE_ID`, `ELEVENLABS_MODEL`, default `eleven_v4_turbo`, with `eleven_flash_v2_5` as fallback). Generated audio is cached in `web/.voice-cache/`, so repeated demo runs use no credits. With no key, the browser's built-in voice takes over. The 🔊 button in the header mutes it. The lines live in `web/src/lines.ts`.

## How it uses the hirist MCP

All MCP calls go through `web/server/mcp.ts`, a small JSON-RPC-over-HTTP client. It keeps the key on the server and caches answers for 30 minutes.

| Feature | MCP tool | What we use |
|---|---|---|
| Skill extraction | `list_reference_data` (`type=skills`) | The 500 most common hirist skill names, used as the dictionary for parsing resumes |
| Swipe deck | `run_sql` | A custom ranking query: jobs × `job_skills` overlap with the user's skills, with experience fit, city fit (`job_locations`/`cities`), recency, and each job's **real recruiter shortlist rate** from `applications` |
| Card details | `get_job` | Full description and the application funnel |
| Dev card market panel | `skill_market_insights` | Open roles, salary band, candidates per job, monthly posting trend, frequently paired skills ("unlock next") |
| Wrapped: market slide | `hiring_trends` + `skill_market_insights` | Open roles and applications for your top skill, and the fastest-rising skill in your city |
| Ghost meter + red/green flags | `get_company`, `talent_flow` | Company-wide application funnel, salary bands, posting activity, education tiers, where alumni came from and went |
| Your competition | `match_candidates_to_job` (`only_applicants=true`) | hirist's ranking of the real applicant pool, compared with your skill overlap |
| Your twin | `search_candidates` → `get_candidate` | Closest real candidate: work history, expected CTC, 70+ applications and their outcomes (a Wrapped slide) |
| Twin picks in the deck | `match_jobs_to_candidate` | hirist's own matcher, run for your twin, so new users benefit from it too |
| Salary Boss Fight | `skill_market_insights`, `get_company` | Market pay and rarity for each skill you share with the job (in your city), plus the company's pay bands |
| Wrapped: recruiter swipe-backs | (from the `run_sql` deck data) | Outcomes are simulated per job from that job's real shortlist rate on hirist |

`match_jobs_to_candidate` needs an existing hirist `candidate_id`, so it can't score a new user directly. The deck uses our own `run_sql` ranking, and we reach hirist's matcher through the user's twin.

## What's real and what's mock

- **Real (from hirist):** jobs, companies, salaries, skills, cities, applicant counts, shortlist rates, market stats, rising skills.
- **Simulated:** recruiter responses to *your* applications (drawn from each job's real shortlist rate). The "pickier than X% of techies" line. If you made fewer than 12 swipes, extra swipes are added to the week from your deck so the Wrapped always has a story.

## Divyam.ai (LLM routing)

All AI-model calls go through Divyam's OpenAI-compatible endpoint (`web/server/llm.ts`) in two tiers:
- **smart:** resume → structured profile, with skills mapped onto hirist's exact skill names (`web/server/resume.ts`)
- **fast:** high-volume, low-stakes lines. That's each job's pickup line, written from the real `get_job` description and prefetched for the top card, plus the recruiter's comebacks in the Boss Fight.

Set `DIVYAM_API_KEY` in `.env` (optional: `DIVYAM_MODEL_SMART`, `DIVYAM_MODEL_FAST`). Both tiers default to `divyam-as/claude-opus-5-5`, the one routed model on our account. Divyam picks the backing model per request. Without a key, everything falls back: the regex resume parser and template lines.

## Layout



```
web/
  server/
    index.ts     Express API: /api/resume, /api/demo, /api/deck, /api/job/:id, /api/wrapped-market
    mcp.ts       hirist MCP client + cache
    resume.ts    resume → profile (Divyam LLM, with a heuristic fallback)
    llm.ts       Divyam client (smart/fast tiers)
    insights.ts  flags, competition, twin, pitch lines, boss-fight data
    voice.ts     ElevenLabs TTS + disk cache
    persona.ts   profile → archetype, stats, rarity, market data
  src/
    App.tsx                  stage machine (landing → building → profile → swipe ⇄ wrapped)
    components/Landing.tsx   hero + resume drop zone
    components/ProfileReveal.tsx  holo dev card + live market panel
    components/SwipeScreen.tsx    deck, week tracker, controls, keyboard
    components/JobCard.tsx        draggable card with stamps and match ring
    components/Overlays.tsx       match screen, job details sheet, matches drawer
    components/Wrapped.tsx        weekly stories
    components/BossFight.tsx      salary negotiation mini-game
    taste.ts                      live preference learning for the deck
```

State (profile, swipes, week) lives in `localStorage`. Click the logo in the swipe screen to start over.
