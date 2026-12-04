# Rolesetu marketing agent

Writes, fact-checks, renders and publishes Rolesetu's daily posts:

| Channel | Every day | How |
|---|---|---|
| Instagram Reels | 1 | 30–55 s vertical video with voice and captions |
| YouTube Shorts | 1 | The same video, its own title and description |
| LinkedIn | 1 | Founder post with an image card |
| Reddit | up to 3 replies (+1 post on Sundays) | Helpful answers in job-search threads |

Nothing is published until you approve it (Telegram buttons or the dashboard), unless
you turn on auto-approve for a channel. Reddit always asks.

```
uv sync && (cd studio && pnpm install)
cp .env.example .env            # add at least LLM_API_KEY_1
uv run marketing web            # live dashboard at http://127.0.0.1:8765
uv run marketing install-schedule
```

Setup for each platform: [docs/runbooks/marketing-agent.md](../docs/runbooks/marketing-agent.md).
Why it is built this way: [docs/adr/0019-marketing-agent.md](../docs/adr/0019-marketing-agent.md).

## Layout

| Path | What |
|---|---|
| `brand/facts.md` | The only claims posts may make about Rolesetu |
| `brand/voice.md` | Tone, audience, content pillars |
| `brand/reddit.json` | Subreddits to help in, and where mentioning Rolesetu is allowed |
| `src/marketing/agent.py` | The LangGraph pipeline: gather → plan → write → check → revise → produce → queue |
| `src/marketing/prompts/` | Versioned prompts |
| `src/marketing/channels/` | Instagram, YouTube, LinkedIn, Reddit clients |
| `src/marketing/runner.py` | `tick`: approvals, publishing, planning, metrics |
| `src/marketing/web.py` | The dashboard |
| `studio/` | Remotion: the Short (1080×1920) and the LinkedIn card (1080×1350) |
| `data/` | Local state, rendered media, logs (not committed) |

## Checks

```bash
uv run ruff check . && uv run ruff format --check . && uv run mypy src && uv run pytest
cd studio && pnpm typecheck
```
