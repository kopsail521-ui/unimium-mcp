#!/usr/bin/env node
import { createHash, randomBytes } from "node:crypto";
import { execFile } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";

const MCP_ORIGIN = (process.env.UNIMIUM_MCP_ORIGIN || "https://mcp.unimium.com").replace(/\/+$/, "");
const WEB_ORIGIN = (process.env.UNIMIUM_WEB_ORIGIN || "https://unimium.com").replace(/\/+$/, "");
const AUTH_DIR = path.join(os.homedir(), ".unimium");
const AUTH_FILE = path.join(AUTH_DIR, "auth.json");

function openBrowser(url) {
    const cmd = process.platform === "darwin" ? "open" : process.platform === "win32" ? "cmd" : "xdg-open";
    const args = process.platform === "win32" ? ["/c", "start", "", url] : [url];
    execFile(cmd, args, () => {});
}

function loadAuth() {
    if (!existsSync(AUTH_FILE)) return null;
    try { return JSON.parse(readFileSync(AUTH_FILE, "utf8")); } catch { return null; }
}

function saveAuth(data) {
    mkdirSync(AUTH_DIR, { recursive: true });
    writeFileSync(AUTH_FILE, JSON.stringify(data, null, 2), { mode: 0o600 });
}

async function login() {
    const verifier = randomBytes(32).toString("base64url");
    const challenge = createHash("sha256").update(verifier).digest("base64url");
    const state = randomBytes(16).toString("base64url");

    const server = http.createServer();
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const port = server.address().port;
    const redirectUri = `http://127.0.0.1:${port}/callback`;

    const regRes = await fetch(`${MCP_ORIGIN}/oauth/register`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ client_name: `Unimium CLI (${os.hostname()})`, redirect_uris: [redirectUri] }),
    });
    const client = await regRes.json();
    if (!regRes.ok || !client.client_id) throw new Error(client.error_description || "OAuth 客户端注册失败");

    const authUrl = new URL(`${WEB_ORIGIN}/oauth/authorize`);
    authUrl.searchParams.set("client_id", client.client_id);
    authUrl.searchParams.set("redirect_uri", redirectUri);
    authUrl.searchParams.set("response_type", "code");
    authUrl.searchParams.set("code_challenge", challenge);
    authUrl.searchParams.set("code_challenge_method", "S256");
    authUrl.searchParams.set("state", state);
    authUrl.searchParams.set("scope", "mcp:tools");

    console.log("正在打开浏览器进行 Unimium OAuth 登录授权...");
    console.log(`如浏览器未自动打开，请手动访问：\n${authUrl.toString()}\n`);
    openBrowser(authUrl.toString());

    const code = await new Promise((resolve, reject) => {
        const timer = setTimeout(() => { server.close(); reject(new Error("登录超时（5 分钟）")); }, 5 * 60_000);
        server.on("request", (req, res) => {
            const u = new URL(req.url || "/", `http://127.0.0.1:${port}`);
            if (u.pathname !== "/callback") { res.writeHead(404).end(); return; }
            clearTimeout(timer);
            const err = u.searchParams.get("error");
            const gotState = u.searchParams.get("state");
            const gotCode = u.searchParams.get("code");
            if (err || gotState !== state || !gotCode) {
                res.writeHead(400, { "content-type": "text/html; charset=utf-8" }).end("<h2>授权已取消或失败，可关闭此页面。</h2>");
                server.close();
                reject(new Error(err || "授权失败"));
                return;
            }
            res.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end("<h2>Unimium CLI 登录成功，请返回终端。</h2>");
            server.close();
            resolve(gotCode);
        });
    });

    const tokRes = await fetch(`${MCP_ORIGIN}/oauth/token`, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
            grant_type: "authorization_code",
            code,
            client_id: client.client_id,
            redirect_uri: redirectUri,
            code_verifier: verifier,
        }),
    });
    const tokens = await tokRes.json();
    if (!tokRes.ok || !tokens.access_token) throw new Error(tokens.error_description || "换取访问令牌失败");

    saveAuth({
        client_id: client.client_id,
        access_token: tokens.access_token,
        refresh_token: tokens.refresh_token,
        expires_at: Date.now() + (Number(tokens.expires_in) || 86400) * 1000,
    });
    console.log("登录成功！已保存 OAuth 凭证到 ~/.unimium/auth.json");
}

async function getAccessToken() {
    let auth = loadAuth();
    if (!auth?.access_token) throw new Error("尚未登录，请先运行：unimium auth login");
    if (auth.expires_at && auth.expires_at - Date.now() < 60_000 && auth.refresh_token) {
        const res = await fetch(`${MCP_ORIGIN}/oauth/token`, {
            method: "POST",
            headers: { "content-type": "application/x-www-form-urlencoded" },
            body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: auth.refresh_token, client_id: auth.client_id || "" }),
        });
        const next = await res.json().catch(() => ({}));
        if (res.ok && next.access_token) {
            auth = { ...auth, access_token: next.access_token, refresh_token: next.refresh_token || auth.refresh_token, expires_at: Date.now() + (Number(next.expires_in) || 86400) * 1000 };
            saveAuth(auth);
        }
    }
    return auth.access_token;
}

async function callTool(name, args = {}) {
    const token = await getAccessToken();
    const res = await fetch(`${MCP_ORIGIN}/mcp`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }),
    });
    if (res.status === 401) throw new Error("登录已失效或已被撤销，请重新运行：unimium auth login");
    const body = await res.json();
    if (body.error) throw new Error(body.error.message || "MCP 请求失败");
    if (body.result?.isError) throw new Error(body.result?.content?.[0]?.text || "工具调用失败");
    return body.result?.structuredContent ?? JSON.parse(body.result?.content?.[0]?.text || "{}");
}

async function uploadLocalFile(filePath) {
    if (!existsSync(filePath)) throw new Error(`找不到本地文件：${filePath}`);
    const token = await getAccessToken();
    const bytes = readFileSync(filePath);
    const name = path.basename(filePath);
    const res = await fetch(`${MCP_ORIGIN}/api/mcp/uploads/file?name=${encodeURIComponent(name)}`, {
        method: "POST",
        headers: { authorization: `Bearer ${token}`, "content-type": "application/octet-stream" },
        body: bytes,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `上传失败（HTTP ${res.status}）`);
    return data;
}

async function resolveMedia(input) {
    if (!input) return undefined;
    if (/^https?:\/\//i.test(input)) return input;
    const uploaded = await uploadLocalFile(input);
    return uploaded.fileUrl;
}

function parseFlags(argv) {
    const pos = [];
    const flags = {};
    for (let i = 0; i < argv.length; i++) {
        const a = argv[i];
        if (a.startsWith("--")) {
            const key = a.slice(2);
            const next = argv[i + 1];
            if (next !== undefined && !next.startsWith("--")) {
                if (flags[key] !== undefined) flags[key] = Array.isArray(flags[key]) ? [...flags[key], next] : [flags[key], next];
                else flags[key] = next;
                i++;
            } else {
                flags[key] = true;
            }
        } else {
            pos.push(a);
        }
    }
    return { pos, flags };
}

function printHelp() {
    console.log(`Unimium CLI - 无需 API Key，浏览器 OAuth 2.1 一键接入 Unimium MCP

用法:
  unimium auth login                       打开浏览器完成 OAuth 登录
  unimium auth logout                      清除本地登录凭证
  unimium account status                   查看当前积分余额与会员状态
  unimium models [category]                列出已上架模型 (all|image|video|image_process|video_process)
  unimium upload <local_file>              上传本地图片/视频并获取安全 URL
  unimium image "<prompt>" [选项]          批量生图 (--model --count 1-12 --size --scale --ref <url|file>)
  unimium video "<prompt>" [选项]          批量生视频 (--model --count 1-12 --seconds --resolution --size --first-frame --last-frame --ref)
  unimium process-image <op> <url|file>    图片处理 (edit|upscale|upscale_anime|remove_background) [--prompt]
  unimium process-video <op> <url|file>    视频处理 (remove_watermark|remove_subtitles|enhance) [--resolution] [--version]
  unimium status <job_id>                  查询任务进度与下载链接
  unimium tasks [--limit 10] [--kind]      列出最近任务`);
}

async function main() {
    const { pos, flags } = parseFlags(process.argv.slice(2));
    const [cmd, sub, ...rest] = pos;
    if (!cmd || cmd === "help" || flags.help) { printHelp(); return; }

    if (cmd === "auth" && sub === "login") { await login(); return; }
    if (cmd === "auth" && sub === "logout") { if (existsSync(AUTH_FILE)) rmSync(AUTH_FILE); console.log("已清除本地凭证。"); return; }
    if (cmd === "account" && sub === "status") { console.log(JSON.stringify(await callTool("get_account_credits"), null, 2)); return; }
    if (cmd === "models") { console.log(JSON.stringify(await callTool("list_models", { category: sub || "all" }), null, 2)); return; }
    if (cmd === "upload") { if (!sub) throw new Error("请提供本地文件路径"); console.log(JSON.stringify(await uploadLocalFile(sub), null, 2)); return; }
    if (cmd === "status") { if (!sub) throw new Error("请提供 job_id"); console.log(JSON.stringify(await callTool("get_task_status", { job_id: sub }), null, 2)); return; }
    if (cmd === "tasks") { console.log(JSON.stringify(await callTool("list_recent_tasks", { ...(flags.limit ? { limit: Number(flags.limit) } : {}), ...(flags.kind ? { kind: String(flags.kind) } : {}) }), null, 2)); return; }

    if (cmd === "image") {
        const prompt = [sub, ...rest].filter(Boolean).join(" ").trim();
        if (!prompt) throw new Error("请提供生图提示词");
        const rawRefs = flags.ref ? (Array.isArray(flags.ref) ? flags.ref : [flags.ref]) : [];
        const reference_urls = [];
        for (const r of rawRefs) reference_urls.push(await resolveMedia(String(r)));
        const out = await callTool("generate_images", {
            prompt,
            ...(flags.model ? { model: String(flags.model) } : {}),
            ...(flags.count ? { count: Number(flags.count) } : {}),
            ...(flags.size ? { size: String(flags.size) } : {}),
            ...(flags.scale ? { image_scale: String(flags.scale) } : {}),
            ...(flags.quality ? { quality: String(flags.quality) } : {}),
            ...(reference_urls.length ? { reference_urls } : {}),
        });
        console.log(JSON.stringify(out, null, 2));
        return;
    }

    if (cmd === "video") {
        const prompt = [sub, ...rest].filter(Boolean).join(" ").trim();
        if (!prompt) throw new Error("请提供视频提示词");
        const rawRefs = flags.ref ? (Array.isArray(flags.ref) ? flags.ref : [flags.ref]) : [];
        const reference_urls = [];
        for (const r of rawRefs) reference_urls.push(await resolveMedia(String(r)));
        const first_frame_url = flags["first-frame"] ? await resolveMedia(String(flags["first-frame"])) : undefined;
        const last_frame_url = flags["last-frame"] ? await resolveMedia(String(flags["last-frame"])) : undefined;
        const out = await callTool("generate_video", {
            prompt,
            ...(flags.model ? { model: String(flags.model) } : {}),
            ...(flags.count ? { count: Number(flags.count) } : {}),
            ...(flags.seconds ? { seconds: Number(flags.seconds) } : {}),
            ...(flags.resolution ? { resolution: String(flags.resolution) } : {}),
            ...(flags.size ? { size: String(flags.size) } : {}),
            ...(flags.mode ? { mode: String(flags.mode) } : {}),
            ...(first_frame_url ? { first_frame_url } : {}),
            ...(last_frame_url ? { last_frame_url } : {}),
            ...(reference_urls.length ? { reference_urls } : {}),
        });
        console.log(JSON.stringify(out, null, 2));
        return;
    }

    if (cmd === "process-image") {
        const [op, target] = [sub, rest[0]];
        if (!op || !target) throw new Error("用法: unimium process-image <edit|upscale|upscale_anime|remove_background> <url|file>");
        const image_url = await resolveMedia(target);
        const out = await callTool("process_image", {
            operation: op,
            image_url,
            ...(flags.prompt ? { prompt: String(flags.prompt) } : {}),
            ...(flags.model ? { model: String(flags.model) } : {}),
            ...(flags.size ? { size: String(flags.size) } : {}),
        });
        console.log(JSON.stringify(out, null, 2));
        return;
    }

    if (cmd === "process-video") {
        const [op, target] = [sub, rest[0]];
        if (!op || !target) throw new Error("用法: unimium process-video <remove_watermark|remove_subtitles|enhance> <url|file>");
        const video_url = await resolveMedia(target);
        const out = await callTool("process_video", {
            operation: op,
            video_url,
            ...(flags.resolution ? { resolution: String(flags.resolution) } : {}),
            ...(flags.version ? { version: String(flags.version) } : {}),
        });
        console.log(JSON.stringify(out, null, 2));
        return;
    }

    throw new Error(`未知命令：${cmd}，运行 unimium --help 查看用法`);
}

main().catch((err) => {
    console.error("错误:", err instanceof Error ? err.message : String(err));
    process.exit(1);
});
