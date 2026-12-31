import { ArrowRight, HardDrive } from "lucide-react";
import type { AppConfig } from "../types";
import { Brand } from "./Brand";

import { ClubPhoto, Credit } from "./ClubPhoto";

type LoginScreenProps = {
  config: AppConfig;
  authError: string | null;
  onGuest: () => void;
};

const errorMessages: Record<string, string> = {
  discord_not_configured: "Discord 應用尚未完成設定。",
  invalid_oauth_state: "登入驗證已過期，請重新嘗試。",
  token_exchange_failed: "Discord 登入交換失敗，請稍後再試。",
  discord_profile_failed: "無法取得 Discord 身分資料。",
  not_in_rep_club: "這個帳號尚未加入 YOU LIAN 伺服器。",
};

export function LoginScreen({ config, authError, onGuest }: LoginScreenProps) {
  return (
    <main className="login-screen">
      <section className="login-hero">
        <header className="login-header"><Brand /><span>私人運動日誌</span></header>
        <figure>
          <ClubPhoto name="gym" sizes="(max-width: 820px) 72vw, (max-width: 1350px) 38vw, 515px" priority />
          <h1>今天，有練<span>。</span></h1>
          <figcaption><Credit name="gym" /></figcaption>
        </figure>
        <div className="login-hero__copy">
          <p>排一張自己的課表，<br />把每次練習記在日曆上。</p>
          {authError && <p className="login-error" role="alert">{errorMessages[authError] ?? "登入失敗，請再試一次。"}</p>}
          {!config.demo && !config.configured && <p className="login-error" role="alert">站主尚未完成 Discord OAuth 設定。</p>}
          <div className="login-actions">
            <a className="primary-button" href="/api/auth/login">
              {config.demo ? "進入本機示範" : "使用 Discord 登入"}<ArrowRight size={20} />
            </a>
            <p>「今天有練」成員可同步紀錄，與朋友分享。</p>
            <button className="guest-button" onClick={onGuest}>以訪客模式使用<HardDrive size={18} /></button>
            <p>訪客紀錄與照片只存於此瀏覽器，不會公開。</p>
          </div>
        </div>
      </section>
      <footer className="site-footer"><Credit /></footer>
    </main>
  );
}
