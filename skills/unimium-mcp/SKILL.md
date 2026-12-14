---
name: unimium-mcp
description: Generate and edit AI images and videos (1-12 batch jobs), upscale/remove backgrounds, remove video watermarks/subtitles, enhance video quality, and upload local media using Unimium MCP or Unimium CLI.
---

# Unimium MCP & CLI Skill

Use this skill whenever the user wants to generate or process images/videos with Unimium (`https://mcp.unimium.com/mcp`) via MCP tools or the `unimium` CLI.

## Connection & Auth

- **Remote MCP (Claude / ChatGPT / Cursor / Grok / Gemini / Claude Code)**:
  - Endpoint: `https://mcp.unimium.com/mcp`
  - Auth: OAuth 2.1 browser sign-in (no API key required).
  - Claude Code one-liner: `claude mcp add --transport http unimium https://mcp.unimium.com/mcp`
- **Local CLI (`unimium`)**:
  - Check auth & balance: `unimium account status`
  - If unauthenticated: run `unimium auth login` (opens browser for one-time OAuth sign-in).

## Standard Workflow

1. **Check models & estimate before large batches**:
   - Call `list_models` to inspect currently enabled image/video models and pricing.
   - Call `estimate_cost` (supports `count` 1–12) and `get_account_credits` before submitting paid batches.
2. **Handle local files**:
   - In Remote MCP: call `create_upload_session` and share `upload_url` with the user; once uploaded, call `get_upload_status` to retrieve the signed `file_url`.
   - In CLI: pass local paths directly to `--ref`, `--first-frame`, `--last-frame`, or `unimium upload <path>`.
3. **Submit tasks (1–12 per batch)**:
   - Images: `generate_images` (`count`: 1–12, up to 16 `reference_urls`).
   - Image processing: `process_image` (`edit` / `upscale` / `upscale_anime` / `remove_background`).
   - Videos: `generate_video` (`count`: 1–12, supports `first_frame_url`, `last_frame_url`, `reference_urls`).
   - Video processing: `process_video` (`remove_watermark` / `remove_subtitles` / `enhance`).
4. **Poll status & reuse assets**:
   - Poll `get_task_status` every 5–10s for images and 10–15s for videos.
   - **Never resubmit** a paid generation while a task is still `pending`. Failed or timed-out (>1h) tasks are refunded automatically.
   - Use `list_recent_tasks` to reuse outputs created on either Web or MCP.
