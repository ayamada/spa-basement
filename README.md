# @tir.jp/spa-basement

SPA 用の `html/` の初期セットアップを配置する CLI と、初期表示の loading を消すライブラリ関数を提供します。

デプロイ時に [@tir.jp/spa-packager](https://github.com/ayamada/spa-packager) をかける構成を前提とします。

## セットアップ

```bash
# 初回(未導入時)
npx @tir.jp/spa-basement html/

# 依存として導入済みの場合
npm i @tir.jp/spa-basement
npx spa-basement html/
```

- `dependencies` に入れてください(`npm i -D` は使わない事)。利用側の JS が `removeInitialLoading` を import するため、本番 install にも必要です。
- 引数 `path` は省略時 `html/`。相対パスのみ指定できます(絶対パス、`..`、`.` は不可)。末尾の `/` の有無は問いません。
- 生成されるもの:

    ```text
    html/
    ├─ index.html        # 開発用: _main/ へのリダイレクト
    └─ _main/
        └─ index.html    # SPA 本体(_main/m.js を読み込む)
    ```

- 実行ディレクトリの `.gitignore` に `path`(`html/` 等)を登録します。無ければ作成し、既存なら追記します(登録済みなら重複しません)。
    **git 管理下の既存ファイルには効きません。** `html/` が既にコミット済みの場合は、別途追跡解除が必要です。
- テンプレートファイルが既に存在するディレクトリへの再実行は、何も書かずにエラー終了します。
    初期化し直す場合は対象ディレクトリを削除してから再実行してください。

## ビルド契約

- ビルドの成果物として `<path>/_main/m.js` が必須です。ビルド手法は問いません(例: `rolldown src/index.mjs --format esm --file html/_main/m.js`)。
- `_main/index.html` は `<script src="./m.js" type="module">` を固定で読み込みます。
- `_main/index.html` の `<head>` 内にあるインラインスクリプトは、spa-packager のシリアル化に対応するものです。
    URL を `..` に戻し、元のパスを `<base>` にして相対参照を解決することで、シリアル名を URL から隠します。
    - 既知の制約: この書き換え(およびルートからのリダイレクト)では URL のクエリ文字列とフラグメントが保持されません。
        クエリやフラグメントでルーティングする構成とは組み合わせられません(spa-packager 由来の仕様です)。
- ローカルの http 配信はこのツールの対象外です。`html/` をルートとして配信すれば、トップから `_main/` へリダイレクトされます。

## 初期 loading 表示を消す

テンプレートは起動前に `<div id="spa-basement-initial-loading" role="status">` を表示します。
自分の流儀で DOM を mount した後、起動成功が確定した時点で次の関数を呼んでください。

```js
import { removeInitialLoading } from "@tir.jp/spa-basement";

// 自分の DOM を mount する処理
// ...

removeInitialLoading(document);
```

- 対象要素が無い場合や `doc` が未定義の場合も、例外は投げません。
- テンプレートに `<title>` は含まれません。`document.title` は JS 側で設定してください(JS が動かない環境ではタイトルは設定されません)。

## 任意アセットと `<head>` タグ

### アセット(favicon.ico など)

- `favicon.ico` やビルド済みの `m.js` は同梱しません。
- 任意のアセットは `html/` および `html/_main/` 内に配置できます。ただし正本は `html/` の外(例: `assets/`)に置き、ビルド時に `html/` 内へ配置してください。
    `html/` は `.gitignore` 対象のため、正本を `html/` 内に置くと失われます。
- `html/favicon.ico` があれば、ブラウザは宣言 link が無くてもオリジンルートの `/favicon.ico` を要求します。
    ただし `html/` をサブパスで配信する場合はこの既定要求が届かないため、サーバ側でルートへの配置や転送が必要です。

### 宣言 link / meta の静的追加

`rel="icon"`(SVG / PNG)、`apple-touch-icon`、Web アプリマニフェスト、`theme-color` は初期 HTML に静的に入れてください。
JS から後付けしても効く保証はありません(Safari では JS による favicon の追加・変更が意図的にサポートされていません)。

テンプレートは変更せず、利用側のビルドで次の方法により挿入します。

1. 挿入タグの正本を `html/` 外に置きます(例: `assets/head-extra.html`)。

    ```html
    <link rel="icon" type="image/svg+xml" href="favicon.svg" />
    <link rel="apple-touch-icon" href="apple-touch-icon.png" />
    ```

    `href` は `<base>` 基準の相対で書きます。`href="favicon.svg"` は `html/_main/favicon.svg`、`href="../favicon.svg"` は `html/favicon.svg` を指します。
    参照先のファイルも、前節のとおり正本を `html/` 外に置いてビルド時に配置してください。

2. 注入スクリプト(例: `scripts/inject-head.mjs`)を作り、`html/` を生成するビルド手順の後段で実行します。

    ```js
    import * as Fs from "node:fs";
    import * as Url from "node:url";

    const targetPath = Url.fileURLToPath(new URL("../html/_main/index.html", import.meta.url));
    const fragmentPath = Url.fileURLToPath(new URL("../assets/head-extra.html", import.meta.url));

    const html = Fs.readFileSync(targetPath, "utf8");
    const fragment = Fs.readFileSync(fragmentPath, "utf8").trim();
    if (fragment === "") {
        throw new Error("head-extra fragment must not be empty");
    }
    const headClosings = html.split("</head>").length - 1;
    if (headClosings !== 1) {
        throw new Error(`</head> must occur exactly once (found ${headClosings})`);
    }
    if (!html.includes(fragment)) {
        // 置換は関数形式で渡し、fragment 中の $& 等を特殊パターンとして解釈させない。
        Fs.writeFileSync(targetPath, html.replace("</head>", () => `${fragment}\n</head>`), "utf8");
    }
    ```

    テンプレートに marker はありません。アンカーは `</head>` で、1 件であることを条件にします。
    件数が合わない場合はエラー終了し、何も書きません。同一の fragment が挿入済みの場合は何もせず成功します(ビルドを繰り返しても壊れないため)。

3. 注意点:
    - 生成物 `html/_main/index.html` を直接編集しないでください。再生成で消えます。
    - fragment を変更したら、`html/` を作り直してから注入し直してください。古い生成物に再注入すると、旧 fragment が残ったまま新しい fragment が入ります。
    - ローカル配信では、`.svg` / `.png` / `.webmanifest` 等を正しい MIME で返すようにしてください。
    - manifest を入れる場合、宣言 link だけでは不十分です。アイコンや service worker 等の PWA 要件が別途必要です。

## デプロイ例

デプロイ時は `html/` を一時ディレクトリへコピーしてから `spa-packager` をかけます。

```bash
mkdir -p deploy
cp -a html deploy/
npx @tir.jp/spa-packager deploy/html _main
# 出来上がった deploy/html/ をサーバーへアップロード
```

## ライセンス

Zlib License([LICENSE](LICENSE) を参照)
