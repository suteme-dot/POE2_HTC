# POE2HTC 英日対応表（ゲーム用語）

POE2HTC の画面に出るゲーム用語（Mod の本文・Tier 名・ベース名・アイテムクラス名・通貨名）の英語→日本語対応表です。

- 対象データ：POE2_HTC `data/patches/0.5.0`（commit `8485bdd`）
- 作成日：2026-12-05
- **出典：PoE2DB（https://poe2db.tw/ ）**。英語ページ（`/us/`）と日本語ページ（`/jp/`）の同じページを突き合わせて作成しています。PoE2DB のコンテンツは **CC BY-NC-SA 3.0** で提供されているため、このフォルダも同じ条件（表示・非営利・継承）で扱ってください。
- 日本語訳はすべて PoE2DB に載っている表記をそのまま使っています。機械翻訳や推測による訳は含みません。

## 収録数

| 内容 | 収録 | 全体 |
|---|---|---|
| Mod 本文（`mods.json` の `text`） | 2,693 | 2,965（91%） |
| Tier 名（`mods.json` の `tiers`） | 8,603 | 9,377（92%） |
| ベース名（`bases.json` の `bases`） | 1,551 | 1,551（100%） |
| アイテムクラス名（`bases.json` の `itemClasses`） | 62 | アプリが使う55件はすべて収録 |
| 通貨名（`currencies.json` の `names`） | 286 | アプリが使う157件はすべて収録 |

## ファイル

| ファイル | キー | 値 |
|---|---|---|
| `mods.json` | アプリの `mods[].id`（例：`Amulets/AllAttributes`） | `text`：日本語本文（`#` の数は英語と同じ）、`tiers`：英語の Tier 名 → 日本語 |
| `bases.json` | `bases`：英語のベース名 ／ `itemClasses`：英語のクラス名（`Body Armours`）とアプリのベースID（`Body_Armours_dex`）の両方 | 日本語名 |
| `currencies.json` | 英語のアイテム名（オーブ・お告げ・エッセンス・合金・ルーン・骨・カタリストなど） | 日本語名 |
| `unmatched.json` | — | 対応が取れなかったものの一覧（下記） |

## 英語のまま残るもの（`unmatched.json`）

- **ルーンで付く Mod（271件、文面は33種類）**：「Can roll ○○ modifiers」系のルーンを使ったときだけ付く Mod です（ID が `.../Rune_destruction_...` などのもの）。PoE2DB のどのページにも日本語訳が見当たらなかったため、英語のまま表示されます。
- **1件**：`Crossbows/...` の「Loads an additional bolt」。英語には数値が無く、日本語には数値が入るため（`#` の数が合わない）、英語のままにしています。
- **一部の Tier 名**：PoE2DB 側で同じ名前が複数あって一意に決まらなかったもの。Mod 本文は日本語になります。

## 組み込むときの注意（作業エージェント向け）

1. **このフォルダのファイルは書き換えない。** 誤りを見つけたら報告してください。
2. **改行の位置や順番が英語と違うことがある。** 複数行の Mod（例：「#% increased Armour\n+# to Armour」）は、日本語側の行の順番がゲームの表示順になっていて、英語と逆のことがあります。行ごとに英語と対応させる処理はしないでください。
3. **数値が固定の Mod**（例：「5% increased Light Radius」→「光半径が5%増加する」）は、英語と同じく数字がそのまま入っています。
4. **別名**：アプリのデータ上の名前がゲームの名前と違う通貨は、実在するアイテムの訳を指す別名として収録しています。
   - `Lesser / Greater / Perfect Essence of Hysteria` など（錯乱・恐怖・ヒステリー・狂気・アビス・ブリーチ）→ 実際のアイテムは1段階だけなので、すべて「ヒステリーのエッセンス」などに対応
   - アポストロフィを省いた表記（`The Runebinders Alloy` → `The Runebinder's Alloy` の訳）
5. **組み立てた表示名**：アプリはお告げなどを `Chaos + Omen of Whittling`、`Desecrate (Ancient, Dextral, Omen of Abyssal Echoes)` のように文字列を組み立てて表示しています（`src/lib/engineMap.ts`）。文字列全体を `currencyJa()` に通しても見つからないので、**組み立てる前の部品（`Omen of Whittling` など）ごとに `currencyJa()` を通してから組み立ててください。**
6. お告げの ID（`prices.json` の `OmenofWhittling` など）は、アプリの `omenLabel()` で `Omen of Whittling` の形にしてから引いてください。
