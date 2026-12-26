import { readFile } from "node:fs/promises";

const webhookUrl = process.env.DISCORD_RELEASE_WEBHOOK_URL;
const version = process.env.RELEASE_VERSION;
const repositoryUrl = process.env.REPOSITORY_URL;
const releaseChannelId = "1547308531210920057";
if (!webhookUrl) throw new Error("缺少 DISCORD_RELEASE_WEBHOOK_URL");
if (!URL.canParse(webhookUrl)) throw new Error("Discord webhook 網址無效");

const notes = await readFile(new URL("../.release-notes.md", import.meta.url), "utf8");
const description = notes.length > 3600 ? `${notes.slice(0, 3597)}...` : notes;
const endpoint = new URL(webhookUrl);

// Check the destination before posting. Never print the webhook URL or token.
const lookup = await fetch(endpoint, { redirect: "error" });
if (!lookup.ok) throw new Error(`無法確認 Discord 公告頻道，HTTP ${lookup.status}`);
const destination = await lookup.json();
if (destination.channel_id !== releaseChannelId || endpoint.searchParams.has("thread_id")) {
  throw new Error("Discord webhook 的目標不是 release-notes，已取消發送");
}

// Request the created message so that a successful run has a verifiable receipt.
endpoint.searchParams.set("wait", "true");
const response = await fetch(endpoint, {
  method: "POST",
  redirect: "error",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({
    username: "YOU LIAN Release Notes",
    allowed_mentions: { parse: [] },
    embeds: [{
      title: `有練 YOU LIAN · ${version}`,
      description,
      color: 13041408,
      url: `${repositoryUrl}/releases/tag/${version}`,
      footer: { text: "已完成測試、部署與 GitHub 推送" },
      timestamp: new Date().toISOString(),
    }],
  }),
});

if (!response.ok) throw new Error(`Discord 通知失敗：HTTP ${response.status}`);
const message = await response.json().catch(() => null);
if (message?.channel_id !== releaseChannelId || !/^\d{17,20}$/.test(message?.id)) {
  throw new Error("無法確認 Discord 公告回執，重送前請先核對 release-notes 頻道");
}
console.log(`Discord release notification sent for ${version} (message ${message.id})`);
