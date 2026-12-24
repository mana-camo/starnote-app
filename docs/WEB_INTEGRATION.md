# StarNote Web 側との連携ガイド

`starnote-desktop` は公開中の `https://starnote-83w.pages.dev` をそのまま読み込むため、通常の Wiki・ツール更新は Web 側だけで即時反映されます。アプリ版専用のUIやログイン連携を有効にする場合のみ、Web 側（`U:\StarNote`）で以下を追加します。

## 1. 型定義をコピー

このリポジトリの `types/starnote-desktop.d.ts` を、StarNote Web 側の `src/types/starnote-desktop.d.ts` に配置します。

## 2. アプリ版判定

```ts
const desktop = typeof window !== "undefined" ? window.starnoteDesktop : undefined;
const isDesktopApp = Boolean(desktop?.isDesktop);
```

- `isDesktopApp === true` のときだけ、初回セットアップ画面に「トレイ常駐」「起動時自動起動」「グローバルショートカット」「OS通知」のステップを表示できます。
- ブラウザ版ユーザーには一切影響しません。

## 3. Discord ログイン（外部ブラウザ + `starnote://`）

`starnote-desktop` は次の 2 方式をどちらも備えています。

1. **外部ブラウザ方式（推奨）**: `desktop.startExternalAuth("/?step=3")`
   - Web 側の `/api/auth/login` で `source=desktop` を受け取ったら、OAuth `state` にデスクトップフラグを含めます。
   - `/api/auth/callback` 完了時、デスクトップフラグが立っていれば **短命ワンタイムコード**（KV に TTL 120 秒などで保存）を発行し、ブラウザから `starnote://auth?code=<ONE_TIME_CODE>&return=<RETURN_PATH>` にリダイレクトします。
   - Electron がその URL を受け取ると、アプリ内で `/api/auth/desktop-callback?code=<ONE_TIME_CODE>&return=<RETURN_PATH>` を開き、KV でコードを検証＆削除してから **Electron 側の HttpOnly Cookie** をセットします。
2. **アプリ内ウィンドウ方式（Web 無改造フォールバック）**: `desktop.startInAppAuth("/?step=3")`
   - Linux の `.AppImage` などカスタム URL スキームが登録されない環境でもそのまま動作します。
