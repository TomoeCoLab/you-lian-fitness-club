import { beginLogin, completeLogin, getSession, logout } from "./auth";
import { appLoginTestPage } from "./app-login-test";
import { deleteCheckin, getPhoto, getProgressOverview, listMonth, listUserHistory, parseCheckinInput, parseReaction, saveCheckin, setReaction } from "./checkins";
import { findSubmission, SubmissionConflict } from "./checkins";
import { deliverNotification, listNotifications, retryNotifications } from "./notifications";
import { assertSameOrigin, json } from "./http";
import { reservePhotoRead, reservePhotoUpload } from "./r2-quota";
import { createTemplate, deleteTemplate, listTemplates, parseTemplateInput, updateTemplate } from "./templates";
import { createCustomExercise, listCustomExercises, parseCustomExercise } from "./custom-exercises";
import { publicAiResponse } from './ai-docs';

async function handleApi(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  const url = new URL(request.url);
  if (request.method === "GET" && url.pathname === "/api/auth/app-test") return appLoginTestPage();
  if (request.method === "POST" && url.pathname === "/api/auth/app-test/prepare") return beginLogin(request, env, true);

  if (request.method === "GET" && url.pathname === "/api/config") {
    return json({
      configured: Boolean(env.DISCORD_CLIENT_ID && env.DISCORD_CLIENT_SECRET && env.SESSION_SECRET),
      demo: env.LOCAL_DEMO === "true",
      guildId: env.DISCORD_GUILD_ID,
      channelId: env.DISCORD_CHANNEL_ID,
    });
  }
  if (request.method === "GET" && url.pathname === "/api/auth/login") return beginLogin(request, env);
  if (request.method === "GET" && url.pathname === "/api/auth/callback") return completeLogin(request, env);

  if (request.method === "POST" && url.pathname === "/api/auth/logout") {
    if (!assertSameOrigin(request)) return json({ error: "Invalid origin" }, 403);
    return logout(request);
  }

  const user = await getSession(request, env);
  if (!user) return json({ error: "Unauthorized" }, 401);

  if (request.method === "GET" && url.pathname === "/api/me") return json({ user });
  if (request.method === "GET" && url.pathname === "/api/notifications") return json({ notifications: await listNotifications(env, user.id) });
  if (request.method === "GET" && url.pathname.startsWith("/api/submissions/")) {
    const id = url.pathname.slice("/api/submissions/".length);
    if (!/^[\da-f-]{36}$/i.test(id)) return json({ error: "Invalid submission ID" }, 400);
    const prior = await findSubmission(env, user.id, id);
    return json({ record: prior?.record ?? null, created: false, notificationQueued: Boolean(env.DISCORD_WEBHOOK_URL) });
  }

  if (request.method === "GET" && url.pathname.startsWith("/api/photos/")) {
    const checkinId = decodeURIComponent(url.pathname.slice("/api/photos/".length));
    if (!(await reservePhotoRead(env))) return json({ error: "本月照片讀取額度已達安全上限" }, 429);
    const object = await getPhoto(env, checkinId);
    if (!object) return json({ error: "Photo not found" }, 404);
    const headers = new Headers();
    object.writeHttpMetadata(headers);
    headers.set("ETag", object.httpEtag);
    headers.set("Cache-Control", "private, max-age=3600");
    return new Response(object.body, { headers });
  }

  if (request.method === "GET" && url.pathname === "/api/calendar") {
    const month = url.searchParams.get("month") ?? "";
    const checkins = await listMonth(env, month, user.id);
    return checkins ? json({ checkins }) : json({ error: "Invalid month" }, 400);
  }

  if (request.method === "GET" && url.pathname === "/api/progress") {
    const [checkins, overview] = await Promise.all([listUserHistory(env, user.id), getProgressOverview(env, user.id)]);
    return json({ checkins, overview, historyLimit: 120 });
  }

  if (request.method === "GET" && url.pathname === "/api/templates") {
    return json({ templates: await listTemplates(env, user.id) });
  }

  if (request.method === "GET" && url.pathname === "/api/custom-exercises") {
    return json({ exercises: await listCustomExercises(env, user.id) });
  }

  if (request.method === "POST" && url.pathname === "/api/custom-exercises") {
    if (!assertSameOrigin(request)) return json({ error: "Invalid origin" }, 403);
    const input = parseCustomExercise(await request.json().catch(() => null));
    if (!input) return json({ error: "Invalid custom exercise" }, 400);
    return json({ exercise: await createCustomExercise(env, user.id, input) }, 201);
  }

  if (request.method === "POST" && url.pathname === "/api/templates") {
    if (!assertSameOrigin(request)) return json({ error: "Invalid origin" }, 403);
    const body = await request.json().catch(() => null);
    const input = parseTemplateInput(body);
    if (!input) return json({ error: "Invalid workout template" }, 400);
    return json({ template: await createTemplate(env, user.id, input) }, 201);
  }

  const reactionMatch = url.pathname.match(/^\/api\/checkins\/([^/]+)\/reaction$/u);
  if (request.method === "PUT" && reactionMatch) {
    if (!assertSameOrigin(request)) return json({ error: "Invalid origin" }, 403);
    const body: unknown = await request.json().catch(() => null);
    const reaction = parseReaction(body && typeof body === "object" ? (body as Record<string, unknown>).reaction : undefined);
    if (reaction === undefined) return json({ error: "Invalid reaction" }, 400);
    const reactions = await setReaction(env, user.id, decodeURIComponent(reactionMatch[1]), reaction);
    return reactions ? json({ reactions }) : json({ error: "Check-in not found" }, 404);
  }

  if (request.method === "PUT" && url.pathname.startsWith("/api/templates/")) {
    if (!assertSameOrigin(request)) return json({ error: "Invalid origin" }, 403);
    const templateId = decodeURIComponent(url.pathname.slice("/api/templates/".length));
    const body = await request.json<{ updatedAt?: string }>().catch(() => null);
    const input = parseTemplateInput(body);
    if (!input || typeof body?.updatedAt !== "string" || !Number.isFinite(new Date(Date.parse(body.updatedAt) + 1).getTime())) {
      return json({ error: "請檢查課表名稱、組數和每組數值。" }, 400);
    }
    const template = await updateTemplate(env, user.id, templateId, body.updatedAt, input);
    return template ? json({ template }) : json({ error: "原課表已變更或刪除，請另存副本或重新整理。" }, 409);
  }

  if (request.method === "DELETE" && url.pathname.startsWith("/api/templates/")) {
    if (!assertSameOrigin(request)) return json({ error: "Invalid origin" }, 403);
    const templateId = decodeURIComponent(url.pathname.slice("/api/templates/".length));
    const deleted = await deleteTemplate(env, user.id, templateId);
    return deleted ? new Response(null, { status: 204 }) : json({ error: "Workout template not found" }, 404);
  }

  if (request.method === "POST" && url.pathname === "/api/checkins") {
    if (!assertSameOrigin(request)) return json({ error: "Invalid origin" }, 403);
    const contentLength = Number(request.headers.get("Content-Length") ?? "0");
    if (contentLength > 6_000_000) return json({ error: "Request too large" }, 413);
    const contentType = request.headers.get("Content-Type") ?? "";
    let body: unknown = null;
    let photoFile: File | null = null;
    if (contentType.includes("multipart/form-data")) {
      const form = await request.formData();
      const payload = form.get("payload");
      const photo = form.get("photo");
      if (typeof payload === "string") {
        try {
          body = JSON.parse(payload);
        } catch {
          return json({ error: "Invalid check-in payload" }, 400);
        }
      }
      if (photo instanceof File && photo.size > 0) photoFile = photo;
    } else {
      body = await request.json().catch(() => null);
    }
    const input = parseCheckinInput(body);
    if (!input) return json({ error: "Invalid check-in" }, 400);

    if (photoFile && (photoFile.size > 5_000_000 || !["image/jpeg", "image/png", "image/webp"].includes(photoFile.type))) return json({ error: "照片必須為 JPEG、PNG 或 WebP，且不超過 5 MB。" }, 400);
    const requestId = request.headers.get("Idempotency-Key");
    if (requestId && !/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(requestId)) return json({ error: "Invalid submission ID" }, 400);
    const hex = (value: ArrayBuffer) => [...new Uint8Array(value)].map(n => n.toString(16).padStart(2, "0")).join("");
    const photoHash = photoFile ? hex(await crypto.subtle.digest("SHA-256", await photoFile.arrayBuffer())) : null;
    const hash = hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify({ input, photoHash }))));
    if (requestId) {
      const prior = await findSubmission(env, user.id, requestId);
      if (prior) {
        if (prior.hash !== hash) throw new SubmissionConflict();
        return json({ record: prior.record, created: false, notificationQueued: Boolean(env.DISCORD_WEBHOOK_URL) });
      }
    }

    let storedPhoto: { key: string; contentType: string; size: number } | null = null;
    if (photoFile) {
      const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
      if (!allowedTypes.has(photoFile.type) || photoFile.size > 5_000_000) {
        return json({ error: "Photo must be JPEG, PNG, or WebP and at most 5 MB" }, 400);
      }
      const quota = await reservePhotoUpload(env, photoFile.size);
      if (quota === "storage-limit") return json({ error: "照片儲存量已達免費額度安全上限" }, 507);
      if (quota === "operation-limit") return json({ error: "本月照片上傳額度已達安全上限" }, 429);
      const extension = photoFile.type === "image/png" ? "png" : photoFile.type === "image/webp" ? "webp" : "jpg";
      const key = `${user.id}/${input.date}/${crypto.randomUUID()}.${extension}`;
      await env.PHOTOS.put(key, photoFile.stream(), { httpMetadata: { contentType: photoFile.type } });
      storedPhoto = { key, contentType: photoFile.type, size: photoFile.size };
    }

    let result: Awaited<ReturnType<typeof saveCheckin>>;
    try {
      result = await saveCheckin(env, user, input, storedPhoto, requestId ? { id: requestId, hash } : undefined);
    } catch (error) {
      if (storedPhoto) await env.PHOTOS.delete(storedPhoto.key).catch(() => undefined);
      throw error;
    }
    if (!result.created && storedPhoto) await env.PHOTOS.delete(storedPhoto.key);
    if (env.DISCORD_WEBHOOK_URL) ctx.waitUntil(deliverNotification(env, result.record.id));
    return json({ ...result, notificationQueued: Boolean(env.DISCORD_WEBHOOK_URL) }, result.created ? 201 : 200);
  }

  if (request.method === "DELETE" && url.pathname.startsWith("/api/checkins/")) {
    if (!assertSameOrigin(request)) return json({ error: "Invalid origin" }, 403);
    const checkinId = decodeURIComponent(url.pathname.slice("/api/checkins/".length));
    const deleted = await deleteCheckin(env, user.id, checkinId);
    return deleted ? new Response(null, { status: 204 }) : json({ error: "Check-in not found" }, 404);
  }

  return json({ error: "Not found" }, 404);
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === 'GET' || request.method === 'HEAD') {
      const docs = publicAiResponse(url.pathname, url.origin);
      if (docs) return request.method === 'HEAD' ? new Response(null, { headers: docs.headers }) : docs;
    }
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(request);
    try {
      return await handleApi(request, env, ctx);
    } catch (error) {
      if (error instanceof SubmissionConflict) return json({ error: error.message }, 409);
      console.error(JSON.stringify({
        message: "request_failed",
        method: request.method,
        path: url.pathname,
        error: error instanceof Error ? error.message : String(error),
      }));
      return json({ error: "Internal server error" }, 500);
    }
  },
  async scheduled(_controller: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(retryNotifications(env));
  },
} satisfies ExportedHandler<Env>;
