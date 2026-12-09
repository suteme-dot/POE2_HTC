# PoE2 クラフト計算（日本語版）

Path of Exile 2 のクラフト計算ツール [POE2 How To Craft](https://github.com/Dboire9/POE2_HTC) を、日本語で
使えるようにした非公式の改造版です。ベースと欲しい Mod を選ぶと、クラフトのルート・成功率・期待コストを計算します。
計算はすべてブラウザの中で行い、このサイトからどこかへデータを送ることはありません。

- **ライセンス**：元のアプリと同じ **AGPL-3.0**（[LICENSE](LICENSE)）。改造版をサイトで公開する場合、使う人全員が
  ソースコードを見られるようにする必要があります。このリポジトリを公開にしているのはそのためです。
- **ゲーム用語の日本語**：[PoE2DB](https://poe2db.tw/) の日本語ページから作った対応表（`data/i18n/ja/`、
  ルーンは `data/i18n/ja-extra/`）を使っています。PoE2DB のコンテンツは **CC BY-NC-SA 3.0**（非営利）なので、
  **このサイトに広告や寄付リンクは置けません。**
- Grinding Gear Games とは関係のない、非公式のファンサイトです。

この文書は、サイトを管理する人向けです。使う人は、公開されたサイトを開くだけで使えます。

---

## 1. 公開の手順（最初の 1 回だけ）

### 1-1. 日本語版を `main` に入れる

GitHub の Pull Request #1（`ja` → `main`）を開き、**Merge pull request** を押します。公開されるのは `main` です。

### 1-2. GitHub Actions を有効にする（毎日の価格更新のため）

このリポジトリは GitHub のフォークなので、自動実行（Actions）が最初は止まっています。

1. リポジトリの **Actions** タブを開き、緑のボタン（「I understand my workflows, go ahead and enable them」）を押す
2. **Settings → Actions → General** の一番下、**Workflow permissions** で
   - **Read and write permissions** を選ぶ
   - **Allow GitHub Actions to create and approve pull requests** にチェックを入れる
   - **Save** を押す
3. Actions タブの左の一覧から **Refresh prices** を選び、**Run workflow** を押して一度動かしてみる
   （成功すると、価格を更新する Pull Request が自動で作られてマージされます）

これで毎日 06:00 UTC（日本時間 15:00）に poe.ninja から価格が取り直されます。公開リポジトリなので無料です。

### 1-3. Vercel でサイトを公開する

1. https://vercel.com を開き、**Sign Up** → **Continue with GitHub** でアカウントを作る（無料の Hobby プラン。
   個人・非営利の利用に限られます）
2. **Add New… → Project** を選び、`suteme-dot/poe2_htc` の **Import** を押す
3. 設定はそのままで **Deploy** を押す（Vite のプロジェクトとして自動で認識されます）
4. 数分で `https://<プロジェクト名>.vercel.app` の URL が発行されます。これがサイトのアドレスです

以後は、`main` が更新されるたび（毎日の価格更新も含む）に、Vercel が自動でサイトを作り直します。

### 1-4. 公開後にやること

- **サイトの URL を Claude に伝える**：リンクを SNS などに貼ったときのプレビュー（`og:url` など）と、検索エンジン向けの
  `canonical` を、そのアドレスで入れ直します。元のアプリのアドレスを指したままだと検索結果が元のアプリに流れるため、
  今は外してあります。
- **ご意見フォームを作る**（次の節）。

---

## 2. サイトの設定を変える

設定は `src/siteConfig.ts` の 1 か所にまとまっています。

| 項目 | 内容 |
|---|---|
| `name` | サイト名。ヘッダーに出ます。`index.html` の `<title>` と `og:title` なども同じ名前にそろえてください |
| `feedbackUrl` | 「ご意見・要望」ボタンの行き先。**空の間はボタンが出ません** |
| `sourceUrl` | このサイトのソースコード（AGPL のため、全員が見られる場所） |
| `original` | 元のアプリの名前・URL・ライセンス（ライセンス上、消さないでください） |

### ご意見フォーム（Google フォーム）の作り方

1. https://forms.google.com で新しいフォームを作る（例：「ご意見・要望」の段落の質問 1 つと、任意で返信先）
2. 右上の **送信** → リンクのアイコン → **URL を短縮** にチェック → **コピー**
3. その URL を `feedbackUrl` に入れる（Claude に渡してもらえれば入れます）
4. 回答は、フォームの **回答** タブで見られます。⋮ メニューの「新しい回答についてのメール通知を受け取る」を
   オンにすると、届くたびにメールが来ます

アプリからは何も送信しません。ボタンはフォームを新しいタブで開くだけなので、メールアドレスがサイトに出ることもありません。

---

## 3. 毎日の価格更新

- 自動です。毎日 06:00 UTC に `.github/workflows/refresh-prices.yml` が poe.ninja から価格を取り、全テストを
  通したうえで Pull Request を作ってマージします。マージされると Vercel がサイトを作り直します。
- テストが落ちたときや、リーグ開始直後で相場がまだ薄いときは、PR は **「REVIEW NEEDED」** の名前で止まります。
  中身を確認してから手でマージしてください（分からなければ Claude に見せてください）。
- 配信者向け装備のデータも、毎週月曜に同じ仕組みで更新されます（`refresh-streamers.yml`）。
- 手元で価格だけ更新したいときは `npm run update-prices` です。

---

## 4. 元のアプリの更新の取り込み

元のアプリにバグ修正や新リーグのデータが出たときに、管理する人だけが行う作業です。使う人は何もしません。
Claude に「本家の更新を取り込んで」と頼めば、次の流れで行います。

```bash
git remote add upstream https://github.com/Dboire9/POE2_HTC.git   # 最初の 1 回だけ
git fetch upstream
git checkout ja
git merge upstream/main          # rebase ではなく merge
```

- 衝突はほとんどが `t()` で包んだ行で起きます。元のアプリの新しい英語を採用して包み直し、足りない訳を追加します。
- 新しいリーグで `data/patches/<新パッチ>/` が増えたら、対応表（`data/i18n/ja/`）も作り直しが必要です。届くまで、
  新しい Mod は英語のまま表示されます（壊れはしません）。
- 取り込んだら下の「確認」を最後まで通し、`ja` → `main` の Pull Request をマージすると、サイトに反映されます。

---

## 5. 手元で動かす・確認する

```bash
npm ci
npm run dev          # http://localhost:5173 で開発用サーバー
npm run build && npm run preview   # 公開されるものと同じものを http://localhost:4173 で
```

変更を入れる前の確認（すべて通ること）：

```bash
npm run lint && npm run type-check && npm run type-check:engine && npm run type-check:optimizer \
  && npm test -- --run && npm run build && npm run test:e2e
```

---

## 6. 日本語化の仕組み（改造する人向け）

| 場所 | 中身 |
|---|---|
| `src/i18n/index.ts`, `tx.ts` | 画面の文言を英語の原文をキーにして訳す仕組み（`t()`、`tx()`） |
| `src/i18n/ja.ts` | 訳の辞書。`tools/i18n/cache/ja.json` から `node tools/i18n/write.mjs` で生成 |
| `src/i18n/gameTerms.ts` | Mod 名・ベース名・通貨名などのゲーム用語を、対応表から表示の直前で日本語にする |
| `data/i18n/ja/`, `data/i18n/ja-extra/` | ゲーム用語の対応表（PoE2DB）。中身は書き換えない |
| `docs/USER_GUIDE.ja.md` | アプリ内のガイド（英語版 `docs/USER_GUIDE.md` の翻訳） |

計算（`packages/`）は元のアプリのままで、日本語の名前は一切読みません。開発のルールは [CLAUDE.md](CLAUDE.md) にあります。
