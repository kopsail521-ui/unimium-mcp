# Unimium MCP Server, CLI & Agent Skills

[中文文档](./README.zh-CN.md) · [Official MCP Landing Page](https://unimium.com/mcp) · [Unimium Studio](https://unimium.com)

Connect **ChatGPT, Claude, Claude Code, Cursor, Grok, and Gemini** directly to [Unimium](https://unimium.com) over **Streamable HTTP MCP + OAuth 2.1** — **no API keys required**.

Generate and edit AI images and videos (1–12 tasks in one batch), upscale images, remove backgrounds, erase video watermarks/subtitles, enhance video quality, and upload local files straight from chat or terminal.

---

## Remote MCP Endpoint

```text
https://mcp.unimium.com/mcp
```

- **Authentication**: Browser-based OAuth 2.1 with PKCE (Dynamic Client Registration supported). No API keys to create or manage.
- **Billing**: Shares your existing [Unimium](https://unimium.com/pricing) credit balance and membership benefits. Failed or timed-out tasks (>1h) are automatically refunded.

---

## Quick Setup by Client

### Claude
1. Open [Add Custom Connector in Claude](https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=Unimium&connectorUrl=https%3A%2F%2Fmcp.unimium.com%2Fmcp)
2. Sign in to your Unimium account when prompted and approve access.

### ChatGPT
1. Go to **Settings → Apps / Connectors → Add custom MCP connector**.
2. Paste `https://mcp.unimium.com/mcp` with OAuth authentication and complete sign-in.

### Claude Code
```bash
claude mcp add --transport http unimium https://mcp.unimium.com/mcp
```
Then run `/mcp` inside Claude Code and approve browser sign-in.

### Cursor
Add to `~/.cursor/mcp.json` (or Cursor Settings → MCP & Integrations):
```json
{
  "mcpServers": {
    "unimium": {
      "url": "https://mcp.unimium.com/mcp"
    }
  }
}
```

### Grok & Gemini
- **Grok**: Open `https://grok.com/connectors` → New Connector → Custom → `https://mcp.unimium.com/mcp`
- **Gemini**: Open `https://gemini.google.com/customize/connectors` → Custom → `https://mcp.unimium.com/mcp`

---

## Agent Skills & CLI

Install the Agent Skill for Claude Code / Codex / Cursor:
```bash
npx skills add kopsail521-ui/unimium-mcp
```

Use the zero-dependency CLI (`cli/bin/unimium.mjs`):
```bash
node cli/bin/unimium.mjs auth login
node cli/bin/unimium.mjs account status
node cli/bin/unimium.mjs image "minimalist matte coffee cup studio lighting" --count 4
node cli/bin/unimium.mjs video "cinematic neon rain drift" --model seedance-2.5 --seconds 5 --resolution 1080p
node cli/bin/unimium.mjs upload ./local-photo.png
```

---

## Available MCP Tools (11)

| Tool | Description |
|---|---|
| `get_account_credits` | Query current available credits and membership status |
| `list_models` | List enabled image, video, and media processing models with live pricing |
| `estimate_cost` | Estimate credit cost upfront for 1–12 batch jobs (does not deduct credits) |
| `generate_images` | Batch generate 1–12 images with up to 16 reference image URLs |
| `process_image` | Prompt-based edit, RMBG-2.0 background removal, Real-ESRGAN / AnimeSharp upscaling |
| `generate_video` | Batch generate 1–12 videos (text, image, first/last frame, multi-reference) |
| `process_video` | AI watermark removal (free for members), subtitle removal, 1080p/4K video enhancement |
| `create_upload_session` | Create a secure one-time browser upload link for local images/videos (up to 100MB) |
| `get_upload_status` | Retrieve the signed URL for a completed local file upload |
| `get_task_status` | Poll progress, refund status, and signed download URLs for a `job_id` |
| `list_recent_tasks` | List recent tasks across Web and MCP to reuse existing generated assets |

---

## Links

- Official MCP Page: https://unimium.com/mcp
- Unimium Web Studio: https://unimium.com
- Pricing & Credits: https://unimium.com/pricing
- License: [MIT](./LICENSE)
