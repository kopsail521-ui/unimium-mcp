# Unimium MCP 服务、CLI 与 Agent Skills

[English](./README.md) · [官方 MCP 页面](https://unimium.com/mcp) · [Unimium 官网](https://unimium.com)

无需 API Key。通过标准 **Streamable HTTP MCP + OAuth 2.1** 浏览器登录，将 [Unimium](https://unimium.com) 的批量生图（1–12 张）、图片精修、批量生视频（1–12 条）、视频去水印/去字幕/画质增强与本地文件上传能力直接接入 **ChatGPT、Claude、Claude Code、Cursor、Grok 与 Gemini**。

- **远程 MCP 端点**：`https://mcp.unimium.com/mcp`
- **认证方式**：OAuth 2.1 + PKCE 浏览器一键授权，随时可在 [Unimium 账号中心](https://unimium.com/account) 撤销。
- **积分计费**：直接共用账号积分余额与会员权益（会员 AI 去水印免费），失败或超时（>1 小时）自动退回积分。

## 快速接入

- **Claude**：[一键添加连接器](https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=Unimium&connectorUrl=https%3A%2F%2Fmcp.unimium.com%2Fmcp)
- **Claude Code**：`claude mcp add --transport http unimium https://mcp.unimium.com/mcp`
- **Cursor**：在 `mcp.json` 中添加 `"unimium": { "url": "https://mcp.unimium.com/mcp" }`
- **Agent Skills**：`npx skills add kopsail521-ui/unimium-mcp`
