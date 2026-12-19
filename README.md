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
4. **Weekly Wrapped.** After 15 swipes (or any time from the Week pill) you get 10 story slides. They cover swipe count, how picky you were, "your type", top skills, your #1 crush, recruiters who swiped back, live market numbers, your peak swiping hour and a shareable summary card.

## How it uses the hirist MCP

All MCP calls go through `web/server/mcp.ts`, a small JSON-RPC-over-HTTP client. It keeps the key on the server and caches answers for 30 minutes.

| Feature | MCP tool | What we use |
|---|---|---|
| Skill extraction | `list_reference_data` (`type=skills`) | The 500 most common hirist skill names, used as the dictionary for parsing resumes |
| Swipe deck | `run_sql` | A custom ranking query: jobs × `job_skills` overlap with the user's skills, with experience fit, city fit (`job_locations`/`cities`), recency, and each job's **real recruiter shortlist rate** from `applications` |
| Card details | `get_job` | Full description and the application funnel |
| Dev card market panel | `skill_market_insights` | Open roles, salary band, candidates per job, monthly posting trend, frequently paired skills ("unlock next") |
| Wrapped: market slide | `hiring_trends` + `skill_market_insights` | Open roles and applications for your top skill, and the fastest-rising skill in your city |
| Wrapped: recruiter swipe-backs | (from the `run_sql` deck data) | Outcomes are simulated per job from that job's real shortlist rate on hirist |

`match_jobs_to_candidate` needs an existing hirist `candidate_id`, so it can't score a new user. That is why the deck uses our own `run_sql` ranking instead.

## What's real and what's mock

- **Real (from hirist):** jobs, companies, salaries, skills, cities, applicant counts, shortlist rates, market stats, rising skills.
- **Simulated:** recruiter responses to *your* applications (drawn from each job's real shortlist rate). The "pickier than X% of techies" line. If you made fewer than 12 swipes, extra swipes are added to the week from your deck so the Wrapped always has a story.

## Resume parsing and vidya.ai

`web/server/resume.ts` has a `parseWithVidya()` hook. Set `VIDYA_API_URL` (and `VIDYA_API_KEY`) in `.env`, then map vidya's response fields in that function. Until then a local heuristic parser runs. It uses `unpdf` for PDF text, matches against the hirist skill dictionary plus aliases, and uses regexes for years, city and title.

## Layout

```
web/
  server/
    index.ts     Express API: /api/resume, /api/demo, /api/deck, /api/job/:id, /api/wrapped-market
    mcp.ts       hirist MCP client + cache
    resume.ts    resume → profile (vidya hook + heuristic parser)
    persona.ts   profile → archetype, stats, rarity, market data
  src/
    App.tsx                  stage machine (landing → building → profile → swipe ⇄ wrapped)
    components/Landing.tsx   hero + resume drop zone
    components/ProfileReveal.tsx  holo dev card + live market panel
    components/SwipeScreen.tsx    deck, week tracker, controls, keyboard
    components/JobCard.tsx        draggable card with stamps and match ring
    components/Overlays.tsx       match screen, job details sheet, matches drawer
    components/Wrapped.tsx        weekly stories
```

State (profile, swipes, week) lives in `localStorage`. Click the logo in the swipe screen to start over.
