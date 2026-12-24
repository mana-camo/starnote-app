# StarNote Desktop

『学園アイドルマスター』非公式データベース・ツールサイト **StarNote**（`https://starnote-83w.pages.dev`）のデスクトップアプリ版です。  
Windows / macOS / Linux に対応し、公開中の Web 版を常に最新の状態で利用できます。

## 主な機能

- **常時最新の Web 版を表示**: 公開 URL を読み込むため、Wiki・ツールの更新は即時反映されます。
- **ダークマット起動**: 背景色 `#111111` で起動時の白画面ちらつきを防止します。
- **システムトレイ常駐**: ウィンドウを閉じてもトレイに格納でき、右クリックメニューから「開く」「再読み込み」「更新を確認」「終了」を行えます。
- **グローバルショートカット**: 既定で `Ctrl+Shift+S`（macOS は `Cmd+Shift+S`）で表示・非表示を切り替えられます。
- **ウィンドウ状態記憶**: 前回のサイズ・位置・最大化状態を復元します。
- **OS 起動時の自動起動**: Windows / macOS で設定からオン・オフできます。
- **デスクトップ通知**: アプリ版ブリッジ経由でネイティブ通知を表示できます。
- **外部リンク分離**: StarNote 以外のリンクは既定のブラウザで開きます。
- **Discord ログイン連携**: 外部ブラウザ + `starnote://` コールバックと、アプリ内ウィンドウのフォールバックに対応しています。
- **更新通知**: GitHub Releases を確認し、新しいバージョンが公開されていると通知します。

## ローカル実行

```bash
npm install
npm start
```

## リリース手順（GitHub Actions 自動ビルド）

タグを push すると、GitHub Actions が Windows（`.exe`）・macOS（`.dmg` / `.zip` の `arm64`・`x64`）・Linux（`.AppImage` / `.deb`）を並列ビルドし、GitHub Releases に自動アップロードします。

```bash
git tag v1.0.0
git push origin v1.0.0
```

> **Note:** Private リポジトリの場合、macOS ランナーは Actions 無料枠を 10 倍消費します。毎回の push ではなく、リリースタグ時と手動実行時のみ動作する設定にしてあります。

## 初回起動時の警告について（署名なしビルド）

- **Windows**: SmartScreen の警告が出た場合は「詳細情報」をクリックし、「実行」を選択してください。
- **macOS**: 「開発元を確認できない」と表示される場合は、「システム設定」の「プライバシーとセキュリティ」から許可するか、以下を実行してください。
  ```bash
  xattr -cr /Applications/StarNote.app
  ```
- **Linux**: 外部ブラウザからの `starnote://` 連携を使う場合は `.deb` 版の利用を推奨します（`.AppImage` 単体ではプロトコルが OS に自動登録されない環境があります）。

## Web 側との連携仕様

`types/starnote-desktop.d.ts` および `docs/WEB_INTEGRATION.md` を参照してください。
