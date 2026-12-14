# Boeing 737-800 Training Simulator
# v6.1.0 — CBT Official Past Examination Database & Evidence Verification

> Ver.6.1.1の利用者指定により、青本による解説の照合状態と出題可否の関係を改訂しました。現行条件は [出題と青本による解説照合](RELEASE.md#出題と青本による解説照合) に記載しています。

| 項目 | 内容 |
|---|---|
| Specification ID | CBT-610 |
| Target Version | v6.1.0 |
| 作成日 | 2026-12-14 |
| Repository | tt1009ft-art/B737-MCDU（既存プロジェクト。実装前に対象を確認） |
| 適用範囲 | Training Menu 内の独立した「学科試験」Module |
| 対象 | 一等航空整備士（飛行機）・陸上多発タービン機を受験する者 |
| 参照データ | ユーザー提供の過去問PDF、対応する公式解答PDF、指定Source Folder「青本」 |
| 付属ファイル | CBT_v6.1.0_source_inventory.json |
| 文書の状態 | 実装仕様書。アプリへの反映・全問の根拠照合・実機検証は未実施 |

## 1. 開発目的および優先規則

v6.1.0では、CBT Simulatorを実際の国家試験問題を用いた学習環境へ更新する。
従来仕様に含まれたAIによる独自問題、類題、計算条件の変更、外部問題の補充を廃止する。
既存のCBT画面、操作、採点、履歴、復習機能、PWA/Offline機能は、今回の制約に適合する範囲で維持する。

本仕様は学科試験Moduleの問題収録・出題・採点・解説に関して旧仕様に優先する。
B737-800の型式固有Systemの学習Moduleと、国家試験の学科範囲は混同しない。
MCDU、ATA Modules、Training Menuの既存機能、他のSimulation Stateを変更しない。
実装前に現行Repository、Branch、Version、Question Bank、Service Worker、既存保存形式を調査する。
既存の開発Branchを使用し、未指定の新規Branch名を決め打ちしない。
ユーザーの承認なくmainへMerge、公開Deployしない。

## 2. MUST：出題元を厳格に限定

問題の出典として使用できるのは、ユーザーが指定・共有した国土交通省の過去問PDFの対象科目のみとする。
採点の出典は、その試験期・科目記号・設問番号と一致する公式解答PDF（Anser.pdf等）とする。
解答解説の技術的根拠は、ユーザー指定のSource Folder「青本」に含まれる実際の資料に限定する。

出題資格は次の全条件を満たした場合に限る。

1. ユーザーが指定・提供した過去問に実在する。
2. 資格、科目、試験期、科目記号が一致する。
3. 問題文、選択肢、図表、注記、数式等が原本と一致している。
4. 対応する公式解答が確認されている。
5. 「青本」に設問の判断根拠があり、参照ページと内容が照合されている。
6. 解説、法令の適用時点（該当時）、出題許可、利用権限の検証を完了している。

禁止：
- AI/LLMによる設問・選択肢・類題・ダミー問題の生成。
- 青本を根拠にした新規問題の生成（青本は過去問の裏付けと解説に使用）。
- Web上の未提供過去問、第三者問題集、SG、AOM、一般知識等による出題補充。
- 問題の言い換え、誤字修正、数字・単位・前提条件・図の変更、選択肢追加・削除・並べ替え。
- 出典、正答、参照ページの推測や捏造。
- 根拠不十分な問題を問題数確保のために出題すること。

AIを使用する場合は、候補の分類、原本と転記の差分検出、青本の該当箇所の検索、解説草案の作成、重複検出を補助する用途のみとする。
AIによる出力は承認の代替としない。

## 3. 科目記号と科目コードの区別

問題用紙の右上にあるM記号は、公式解答表の縦列と対応する識別子である。
問題用紙内の「科目コード」と別Fieldに格納する。

| Simulator表示 | 右上・解答表記号 | 問題用紙上の正式科目名 | 科目コード | 問題数 | CBT時間（指定値） | 配点 |
|---|---|---|---|---:|---:|---:|
| 航空法規 | M1 | 航空法規等 | 04 | 20 | 60分 | 5点 |
| 機体 | M3 | 機体 | 09 | 25 | 80分 | 4点 |
| 電気装備品 | M30 | 電子装備品等 | 10 | 25 | 80分 | 4点 |
| タービン発動機 | M16 | タービン発動機 | 17 | 25 | 80分 | 4点 |

M01、Ｍ１等は内部識別用の正規化によってM1として照合する。
原本表示用の文字列は変更せず、rawTableCodeを保持する。
M2、M4、M17、M31等は類似した科目名でも対象外とする。
科目コード04/09/10/17だけでは資格を特定できないため、M記号と資格欄を必ず併用する。
同一科目記号であっても対象資格や試験期が違えば自動結合しない。

時間について：添付の旧試験用紙ではM1は40分、M3/M16/M30は90分、合格基準は70点以上。
Simulatorは前仕様でユーザーが指定した60分/80分を維持する。
歴史的な原本記載時間とSimulator時間を別に保存し、原本の時間を書き換えない。
現在の公式CBT時間・採点条件を外部資料で再確認したものではない。

## 4. 初回Source Inventory（H29.7〜R2.3）

今回の受領資料は問題PDF9件・解答PDF9件、計18件。
各解答表の対象M記号はPDF物理ページ2の上段表にある。
対象資格の科目表紙を確認した結果、8期32科目、760問が取込候補である。
下表の数字はPDF物理ページ（1始まり）、表紙を含む各科目の範囲である。
全問の原文、図表、公式正答、青本根拠が承認済みであることは意味しない。

| 試験期 | 西暦 | M1 | M3 | M16 | M30 | 候補数 | 備考 |
|---|---|---|---|---|---|---:|---|
| H29.7 | 2017-07 | 1–4 | 5–12 | 13–19 | 20–26 | 95 | 対象 |
| H29.11 | 2017-11 | 1–4 | 5–12 | 13–18 | 19–26 | 95 | 表紙M01はM1。M1の数字分離に注意 |
| H30.3 | 2018-03 | 1–4 | 5–12 | 13–18 | 19–26 | 95 | 対象 |
| H30.7 | 2018-07 | — | — | — | — | 0 | 対象外：M2/M4/M17/M31 |
| H30.11 | 2018-11 | 1–4 | 5–12 | 13–18 | 19–26 | 95 | 解答表脚注を確認 |
| H31.3 | 2019-03 | 1–4 | 5–12 | 13–18 | 19–26 | 95 | 解答PDFに「差替え2」表記 |
| R1.7 | 2019-07 | 1–4 | 5–11 | 12–17 | 18–24 | 95 | 対象 |
| R1.11 | 2019-11 | 1–4 | 5–12 | 13–18 | 19–25 | 95 | 解答PDFに「一部修正」表記 |
| R2.3 | 2020-03 | 1–5 | 6–12 | 13–18 | 19–25 | 95 | 解答第2ページは画像形式 |
| 合計 | | 160問 | 200問 | 200問 | 200問 | 760 | 重複除去・根拠照合前 |

初回登録ファイルは次の完全一致のファイル名を用いる。
- H29,7.pdf / H29,7 Anser.pdf
- H29,11.pdf / H29,11 Anser.pdf
- H30,3.pdf / H30,3 Anser.pdf
- H30,7.pdf / H30,7 Anser.pdf
- H30,11.pdf / H30,11 Anser.pdf
- H31,3.pdf / H31,3 Anser.pdf
- R1,7.pdf / R1,7 Anser.pdf
- R1,11.pdf / R1,11 Anser.pdf
- R2,3.pdf / R2,3 Anser.pdf

付属のsource_inventory.jsonは、受領ファイルのSHA-256、物理ページ数、科目範囲、対象外情報を記録した取込台帳である。
問題・解答データそのものではなく、APPROVEDの証明ではない。
科目範囲および試験期は将来の取込で可変とし、上表のページ範囲を全PDF共通の固定値にしない。

## 5. 今回確認された例外

### 5.1 H30,7.pdfの資格相違
物理ページ1–4：M2、5–10：M4、11–17：M17、18–24：M31。
4科目とも今回の対象外である。
対応するH30,7 Anser.pdfには対象M記号の列が存在するが、正しい対象問題の本文がないため出題不可。
`EXCLUDED_WRONG_QUALIFICATION` とし、正しいPDFの提供を受けた後に再審査する。
M2からM1への振替等を禁止する。

### 5.2 H29,11.pdfのM01と数字分離
第1ページ右上のM01は、解答表M1列と照合する。
問番号のテキスト抽出時に数字間へ空白が入り、問10等が問1として誤認され得る。
本文の修正ではなく内部番号認識のみを補正し、座標・ページ画像・原本で検証する。

### 5.3 解答表の版と脚注
H31,3 Anser.pdfの第1ページに「差替え2」、
R1,11 Anser.pdfの第1ページに「一部修正」が記載されている。
解答表全体の版を保持し、正答訂正・複数正答・全選択肢正解・全員加点の指示は原文を確認する。
H29,11 Anser.pdfの第2ページにはM25問5の正答変更注記がある。
対象外科目の訂正を対象科目に適用しない。

### 5.4 R2,3 Anser.pdf
第2ページはテキスト抽出ができない画像形式。
PDF描画画像で表の列と行を確認し、必要ならOCRを候補抽出に用いる。
OCRの結果だけでAPPROVEDにしない。別工程の転記・照合を必要とする。

## 6. Source Registry / Import Pipeline

Source Folder構成は既存Repositoryに合わせる。下記は論理構成であり、実際のフォルダー名を確認して設定する。

```
private-sources/
  青本/                       # ユーザー指定資料（公開禁止を既定）
  past-exams/                 # ユーザー提供の問題・解答PDF
data/cbt/
  source-registry.json
  import-reports/
  question-bank/
  answer-keys/
  evidence-index/
  topic-blueprints.json
  approved-manifest.json
docs/cbt/
  CBT_v6.1.0_SPEC.md
  CBT_v6.1.0_source_inventory.json
  ACCEPTANCE_TESTS.md
```

上記private-sourcesは公開Repositoryの追跡対象にしない。
Source Folderの実在する位置を確認できない場合はSOURCE_MISSINGとし、他の資料で代替しない。

各PDFを読み取り専用のOriginal Sourceとして登録し、次を保存する。
- sourceId、originalFilename、SHA-256、fileSize、pageCount、sourceType
- examPeriodRaw、examPeriodISO、qualification、rawTableCode、subjectCode
- revisionLabel、receivedAt、publicationPermission、localReference

取込処理：
1. ファイル検証、ハッシュ計算、重複取込判定。
2. 問題PDFの全科目表紙と資格・科目・記号の抽出。
3. 同一試験期の公式解答PDFの紐付け。
4. 対象M記号と原本の問題数・ページ範囲の確認。
5. 設問単位の原文、選択肢、図表、座標の抽出。
6. 解答表から対応する列・行を取得し、脚注を解決。
7. 問題と正答の一対一照合（複数正答は配列）。
8. 青本の書籍・版・章節・印刷ページ・PDFページと該当内容を照合。
9. 全選択肢、計算、解説の検証、法規の適用時点確認。
10. 重複グループ・分野分類・出題許可の確認。
11. Review完了後のみApproved Manifestへ追加。

中断時には未承認の状態を維持する。Batch途中の問題を公開しない。

## 7. 原文完全保持 / Rendering

`originalText`、`originalChoices`、`originalQuestionNumber`、`originalChoiceNumbers`は不変の原本データとして管理する。
設問番号の画面上の通し番号（displayNumber）と原本番号を分離する。
原本の設問・選択肢の数字、単位、誤記、否定語、空欄、句読点、全角半角、括弧、上付き・下付き文字、記号、表、図を勝手に修正しない。
画面サイズに応じた折返し・余白調整のみ可。テキスト抽出上の欠落文字の復元はPDF画像と照合し、原本どおりの転記として記録する。
原本に誤記の疑いがある場合、出題文を修正せず、解説側に「原本表記」「公式訂正の有無」を別表示する。正答への影響が解決しなければHOLDとする。

図表・回路図・分数・組合せ表・数式・文字化けなどの忠実な復元が困難な場合は、元PDFページの該当範囲を原本画像として表示する（利用権限がある場合のみ）。
画像の切り抜きで条件や選択肢が欠落しないこと。複数ページにまたがる設問は全範囲を保持する。
元図をAI生成図で置換しない。説明用に追加する独自図は提出後の解説欄に限定する。
原本が読めない場合は補完せず `HOLD_ORIGINAL_UNREADABLE` とする。
iPad上で拡大表示・スクロールができること。
選択肢は原本の順序を完全維持する。選択肢数を4に固定しない。

内部検索や重複判定用の正規化文字列は別Fieldとする。画面表示は原文Fieldまたは原本画像を使用する。
原本画像と転記テキストで差異が生じたときは、原本画像を基準とし承認を保留する。

## 8. Official Answer Mapping

照合Key：`examPeriodISO + tableCode + originalQuestionNumber`
例：`2017-07:M3:Q006`。
UI上で何番目に出題されたかにかかわらず、必ず原本番号で採点する。

解答表の列見出し（M1/M3/M16/M30）を座標から識別し、左側の問番号の行と交差するセルを読む。
空欄・灰色セル・対象外列を詰めて読まない。
表の縦横のレイアウト、列の欠落、注記、訂正値、色付き文字、全角数字を確認する。
解答番号は選択肢番号の意味を持ち、正しい記述の個数とは異なる。
複数の抽出方法の照合と原本画像による最終確認を実施する。
解答番号が実際の選択肢集合に存在するか検証する。
過去問原本が存在しない解答セルは採点に利用しない。

Scoring Policy：
- SINGLE：単一の正答番号に一致した場合に得点。
- ANY_OF：複数の選択肢番号のいずれかが公式正答として認められる場合。単一選択で判定。
- ALL_CHOICES_ACCEPTED：公式資料が全選択肢を正解扱いとする場合。未解答の扱いは公式資料の指示に従い、不明なら通常出題から除外。
- ALL_CANDIDATES_CREDIT：公式資料に受験者全員への加点指示がある場合のみ使用。
- UNRESOLVED：注記や訂正内容が未解決の場合。出題禁止。

問題に「正しいものはいくつあるか」と記載されている場合でも、設問内の(A)〜(D)を直接回答させる形式に変えない。
公式解答の選択肢番号を保持する。
公式訂正が後日共有された場合は旧値・新値・版・訂正理由・適用日を保存する。旧Exam Sessionを無断で上書きしない。

### 8.1 実資料による照合例（受入試験用）
| Source | 原本設問 | 問題PDF物理ページ | 公式解答PDF | 正答 |
|---|---|---:|---|---|
| H29,7.pdf | M1 問1 | 2 | H29,7 Anser.pdf 第2ページ M1列・問1行 | 4 |
| H29,7.pdf | M1 問6 | 2 | 同 第2ページ M1列・問6行 | 2（選択肢は1〜6） |
| H29,7.pdf | M3 問6（縦横比） | 7 | 同 第2ページ M3列・問6行 | 1 |
| R2,3.pdf | M1 問1 | 2 | R2,3 Anser.pdf 第2ページ M1列・問1行 | 4 |

これらは公式解答の位置照合例であり、青本を根拠とした解説まで承認した例ではない。
原本本文および青本根拠は未添付のまま公開用データへ転用しない。

## 9. 青本 Evidence Registry

「青本」の実ファイル一覧、書籍名、版、改訂日、章節、印刷ページ、PDF物理ページを確認する。
印刷ページとPDF物理ページは混同せず、双方を記録する。
PDFの表紙や前書きでページがずれることがあるため、単一のオフセットを全巻に適用しない。
ページ番号のない資料は `printedPage: null` とし、物理ページと見出しで識別する。ページ番号を作らない。
図や表が判断根拠の場合は図表番号、説明内容、該当ページ、必要に応じて位置情報を保存する。

参照の表示形式：
```
【根拠資料】
青本／実際の書籍名／版・改訂年月
第○章 ○節（実際の見出し）
印刷 p.○／PDF p.○
図表番号：該当する場合のみ
根拠：該当箇所が設問の判断をどう裏付けるか
```
上記○は仕様例のPlaceholderであり、製品画面の未確認参照値として出力してはならない。
実際の引用は必要最小限とし、原則として該当箇所を自分の言葉で説明する。
出典のページ番号だけ存在しても、内容が設問の判断に対応しなければ根拠として認めない。

Evidenceの最小Field：
`evidenceId, sourceId, bookTitle, edition, chapter, section, printedPage, pdfPage, figureOrTable, claim, evidenceSummary, locator, reviewStatus`
根拠が複数ページにわたる場合は配列で保持する。
資料閲覧が許可されたローカル環境では、該当ページへのOpen Referenceを提供できる。
閲覧先がない場合は書誌情報とページを表示し、架空のリンクを生成しない。

## 10. 解説作成基準

全問題について次を作成する。
- 正答番号（公式解答PDF由来）
- 正答となる理由（青本の記述に対応）
- 各選択肢の記述内容の正誤および理由
- 誤った記述を選ぶ設問の場合は、採点上の正答と選択肢本文の正誤を区別
- (A)〜(D)等の正誤個数問題・組合せ問題では各記述の判定と最終選択肢への対応
- 計算問題の与条件、求める量、使用公式、単位変換、代入、途中計算、選択肢照合
- 必要に応じた原理図・解説図（原本図とは区別）
- 各判断を裏付けるEvidence ID

青本から確認できる定義・公式・説明を起点に論理的に記述する。
青本に直接書かれていない計算結果は、青本記載の式からの導出として区別する。
根拠不足、解説と公式解答の矛盾、資料の版違い、適用条件の不足は自動推論で解消しない。
`HOLD_EVIDENCE_MISSING` または `HOLD_ANSWER_CONFLICT` として除外する。
青本外の資料、SG、AOM、外部Web、モデルの一般知識を根拠の代替にしない。
新規参照資料が必要な場合はユーザーによる追加指定を要する。

## 11. 航空法規の時点管理

H29〜R2の過去問には当時の法令・制度を問う設問が含まれる。
原本、当時の公式解答、解説の根拠となる青本の版を別々に保存する。
旧法令の表記を現行条文に自動置換しない。
指定された青本から現行の適用性を確認できない場合、現行試験対策のランダム出題から除外する。
将来、現行法令資料を使う必要があればユーザーが指定Source Folderへ追加または使用を明示承認した資料のみとする。
公式解答を独自に変更しない。相違が確認された場合、歴史的正答と現在の確認結果を別管理し、通常出題の可否を再承認する。
`legalStatus = CURRENT_VERIFIED / HISTORICAL_ONLY / REVIEW_REQUIRED / NOT_APPLICABLE` を設ける。
過去問閲覧を設ける場合もHISTORICAL_ONLYである旨を明記し、通常出題・現行得点統計に混在させない。

## 12. Data Schema

下記は型定義の例である。実装言語・既存Architectureに合わせて調整する。
架空の質問を実データとして登録しない。

```ts
type TableCode = "M1" | "M3" | "M16" | "M30";
type ReviewStatus =
  | "IMPORTED"
  | "ORIGINAL_VERIFIED"
  | "ANSWER_VERIFIED"
  | "EVIDENCE_VERIFIED"
  | "APPROVED"
  | "HOLD"
  | "EXCLUDED";

interface SourceSpan {
  sourceId: string;
  pdfPage: number; // 1-based
  printedPageLabel: string | null;
  bbox?: [number, number, number, number];
}
interface Choice {
  id: string; // original stable ID, e.g. "C4"
  originalNumber: string;
  originalText: string;
  sourceSpans: SourceSpan[];
}
interface OfficialKey {
  answerSourceId: string;
  answerPdfPage: number;
  answerTableCode: TableCode;
  answerRowNumber: number;
  acceptedChoiceIds: string[];
  rawCellText: string;
  policy: "SINGLE" | "ANY_OF" | "ALL_CHOICES_ACCEPTED"
        | "ALL_CANDIDATES_CREDIT" | "UNRESOLVED";
  correctionNote: string | null;
  sourceRevision: string;
  verified: boolean;
}
interface ChoiceExplanation {
  choiceId: string;
  statementTruth: "TRUE" | "FALSE" | "CONDITIONAL" | "NOT_APPLICABLE";
  isOfficiallyAccepted: boolean;
  reasoning: string;
  evidenceIds: string[];
}
interface OfficialQuestion {
  id: string; // e.g. "2017-07:M3:Q006"
  examPeriodISO: string;
  examPeriodRaw: string;
  rawTableCode: string;
  tableCode: TableCode;
  subjectCode: "04" | "09" | "10" | "17";
  qualification: string;
  originalQuestionNumber: number;
  questionSourceId: string;
  sourceSpans: SourceSpan[];
  originalText: string;
  originalChoices: Choice[];
  originalFigureRefs: SourceSpan[];
  originalTextHash: string;
  normalizedSearchText: string; // never render in place of originalText
  duplicateGroupId: string;
  topic: string;
  subtopic: string;
  officialKey: OfficialKey;
  explanation: {
    summary: string;
    choices: ChoiceExplanation[];
    statementExplanations?: Array<{
      originalStatementLabel: string;
      truth: string;
      reasoning: string;
      evidenceIds: string[];
    }>;
    calculation?: string;
    evidenceIds: string[];
  } | null;
  validation: {
    qualificationVerified: boolean;
    originalVerified: boolean;
    answerVerified: boolean;
    evidenceVerified: boolean;
    explanationVerified: boolean;
    reviewStatus: ReviewStatus;
    holdReasons: string[];
    legalStatus: "CURRENT_VERIFIED" | "HISTORICAL_ONLY"
               | "REVIEW_REQUIRED" | "NOT_APPLICABLE";
    authorizedForDistribution: boolean;
    verifiedAt: string | null;
    reviewer: string | null;
  };
}
```

`reviewStatus`だけを変更しても、他の必須検証Fieldがtrueでなければ出題対象に含めない。
原本、公式解答、Evidence、解説の版はQuestion Bank Releaseに紐付ける。

## 13. 出題可否 / Fail-closed Gate

```
eligible(q, selectedSubject, release) =
    q.id belongs to release.approvedManifest
    AND q.source is in the user-approved past-exam registry
    AND q.tableCode matches selectedSubject
    AND q.validation.qualificationVerified
    AND q.validation.originalVerified
    AND q.validation.answerVerified
    AND q.officialKey.verified
    AND q.validation.evidenceVerified
    AND q.validation.explanationVerified
    AND q.explanation is present
    AND all required evidence links resolve to verified 青本 entries
    AND all original choices have verified explanations
    AND q.validation.reviewStatus == APPROVED
    AND q.officialKey.policy != UNRESOLVED
    AND q.validation.holdReasons is empty
    AND q.validation.legalStatus is CURRENT_VERIFIED or NOT_APPLICABLE
    AND q is permitted in the current deployment context
```

出題候補が不足する場合は、必要問数と利用可能な承認済み件数を表示し、試験開始を無効化する。
20/25問未満のまま通常のCBTを起動しない。
DRAFT、HOLD、EXCLUDED、解説欠落、青本参照切れ、他科目、架空問題を補充しない。
アプリに旧独自問題が残っていてもApproved Manifestに含まれなければ出題不可。
復習Modeも同じ出題制限を使用する。過去の誤答履歴は履歴閲覧に限り保持できる。

## 14. 出題傾向分析およびRandomization

過去問を試験期・科目・主分野・副分野・形式ごとに分類し、各出題頻度を集計する。
初回は対象8期の実資料を母集団とする。H30.7の対象外問題を混ぜない。
対象期間の全問数、分野分類済み件数、根拠確認済み件数、重複除外数、統計の母数を明記する。
過去問の頻度は実測値のみとし、公式の出題比率であると誤認させない。

- 本番形式：承認済みの元問題のみから、分野頻度を考慮して20/25問を非復元抽出する。
- 同一試験内に同一IDおよび実質同一問題グループを重複させない。
- 過去問の原文が同じでも選択肢順序や条件が異なる版を同一レコードへ上書きしない。
- 重複グループは原本IDを保持したまま抽出時に使用する。頻出論点と同一設問を区別する。
- 各分野の必要数は実測頻度と利用可能な承認済み件数から決める。端数は最大剰余方式等で調整する。
- 分野の候補数不足は他の承認済み分野に再配分して報告する。総問題数を満たせなければ開始不可。
- 前回と同一のID集合を可能な範囲で回避する。同一集合しか作れない場合はその旨を表示する。
- 問題の提示順のみをShuffleする。選択肢の順序・番号は変更しない。
- 受験開始時に出題IDと順序、Question Bank Version、正答版を確定する。途中Reloadで変えない。

難易度を付与する場合は、資料に基づくレビューまたは蓄積された受験成績を用い、推定値と実測値を区別する。
利用者の誤答を多く出す機能は独立した復習Modeに限定する。

## 15. CBT UI / State Transition

Training Menu → 学科試験 → 科目選択 → 開始説明 → EXAM_ACTIVE
→ 解答確認 → 提出 → EXAM_SUBMITTED → RESULT → REVIEW → 終了 → 科目選択。

MCDUや他ATA Moduleから完全に独立して起動・終了できること。
既存Training Menuの「学科試験」Cardは、実装完了後にMCDUと共通のDesignへ統一する。
試験画面はiPadのLandscapeとPortraitで利用可能とする。

試験中：
- 科目名、残り時間、画面上の問番号、問題原文、原本選択肢、原図、進捗、見直しFlagを表示。
- 正答、青本の解説、正誤表示は提出後まで通常UIで表示しない。
- 原本の選択肢の番号を表示し、選択状態を保持。選択肢数1〜4に固定しない。
- 問番号による移動、前へ、次へ、解答変更、見直し登録、全問解答確認。
- 制限時間内は全問解答時に提出可能。確認Dialog後に確定する。
- 時間切れは未解答を含め自動提出。例外時の公式配点指示は別扱い。
- Deadlineによる計時でSleep、Background、Reloadでも時間を進める。残り時間が増加しないこと。
- 二重提出と提出後の書換えを禁止する。

科目選択画面：
- 問題数、時間、承認済み件数、収録候補数、保留件数、前回成績を区別して表示。
- 承認済み件数が必要数未満の場合は開始ボタン無効。
- 「終了」は科目選択に戻す。Training Menuへの戻る操作は別に提供。

## 16. 採点・解答解説画面

原本記載の配点：M1=5点×20問、他科目=4点×25問。
既存学習判定を70点以上に設定する場合、歴史的資料に基づく閾値であることを区別して表示。
M1は14問正解で70点、他3科目は18問正解で72点、17問は68点。
通常の未解答は0点とし、正答数・不正解数・未解答数を別集計する。
全員加点等の特殊扱いは明示した公式規則に従う。
現在の国家試験の正式合否を保証しない。

結果画面：得点／100点、正答数、不正解数、未解答数、所要時間、分野別正答率。
解答解説画面：原文、原図、全選択肢、受験者の解答、公式正答、各選択肢の解説、計算過程、根拠。
問題出典と解答出典と青本根拠を分けて表示する。

```
問6（画面の通し番号）
出典：平成29年7月期 M3 原本問6
問題：H29,7.pdf 第7ページ（一整（飛）機体 - 3/8 -）
公式正答：選択肢（1）
採点出典：H29,7 Anser.pdf 第2ページ M3列・問6行
青本根拠：承認済みの実際の書籍・版・章節・ページ
```

上記は表示構造例であり、青本の未照合情報を埋めたものではない。
実画面で「青本根拠：未確認」の問題を通常CBTへ出題しない。
結果の履歴は出題ID、元問題の版、正答版、回答、得点、開始/終了時刻を保存する。

## 17. 将来の過去問追加 / Incremental Import

以後のユーザー提供資料に本仕様を自動適用する。
ファイル名には「Anser」「Answer」等の表記差があり得るが、対応関係は中身の試験期・科目記号で確定する。
命名規則だけで内容を断定しない。

- 問題と解答の一方のみの場合は `WAITING_FOR_PAIR`。
- 既存SHA-256と同一ならSkipし、重複IDを増やさない。
- 同一試験期で異なるSHA-256なら版の違いとして差分を記録し、訂正・差替えを確認する。
- 新しい期の対象科目だけを追加する。対象外の混入は隔離する。
- 問題の原文、図表、公式正答、青本根拠を個別に照合する。
- 承認済みReleaseを原子的に更新する。失敗時は前Releaseを維持する。
- 旧Exam SessionのSnapshotと履歴を保存する。
- 分野傾向・承認済み件数・重複グループを再集計する。
- Import Reportに受領、対象、対象外、取込成功、保留、訂正、重複、承認件数を記載する。

新規資料追加だけを理由に未確認問題を出題可能にしない。
以後のVersionで例外的に独自問題を追加するには、ユーザーの明示的な仕様変更を必要とする。

## 18. 既存データMigration / Release

旧版に含まれるORIGINAL_PRACTICE、CALCULATION_VARIANT、DEMOなどの生成問題、外部問題、根拠未確認問題を通常の出題候補から除外する。
既存データを不可逆削除せず、出題対象と過去履歴を分離する。必要なら旧問題をアーカイブとして保持する。
旧履歴にはQuestion Bank Versionと旧方式の識別子を付与する。
v6.1.0で検証された承認済み過去問のみにより新しい通常CBTを構成する。
青本未確認の状態では承認済み件数を増やさない。
未完成な科目は「利用可能」ではなく準備中として表示する。

公開PWAのService Workerは承認済みReleaseと同一版のデータ・UIをキャッシュする。
旧Versionのキャッシュに独自問題が残っていても、新版で出題できないことを検証する。
受験中のVersion更新ではSession Snapshotを維持し、完了後に更新する。
Offlineで参照できる問題、正答、解説、画像は利用権限があるデータに限定する。

## 19. 著作権・公開範囲

ユーザー提供資料の学習利用と第三者への再配布は区別する。
青本PDF、問題PDF、図表、ページ画像、全文転記、詳細な根拠抜粋の公開権限を確認せず、Public GitHub Repository、GitHub Pages、公開CDNへ配置しない。
.gitignoreで元資料、未許諾転記データ、非公開Import Report、私的保存データを除外する。
Public PWAでは許可確認済みの配布データだけを使用する。
許可が未確認の場合は、ユーザー端末内のPrivate Import/IndexedDB等で使用し、データを外部送信しない方式とする。
端末ローカル保存でも資料の利用条件に従う。
Public GitHub PagesのJavaScriptやキャッシュに埋めたデータを秘密情報として扱わない。
問題DBをサーバーに送信する機能や外部APIへの原本アップロードを既定で有効化しない。

## 20. Acceptance Tests（必須）

| ID | 検証 | 期待結果 |
|---|---|---|
| CBT-610-01 | M1/M3/M16/M30表紙検出 | 正しい資格・科目コードと対応 |
| CBT-610-02 | H30,7.pdf | M2/M4/M17/M31を全件除外 |
| CBT-610-03 | H29,11 M01 | M1列と照合、原表記保持 |
| CBT-610-04 | 数字分離（問10等） | 問1へ誤結合しない |
| CBT-610-05 | H29,7 M1 Q1/Q6 | 正答4/2、Q6は6選択肢を保持 |
| CBT-610-06 | H29,7 M3 Q6 | 正答1。表示番号に依存しない |
| CBT-610-07 | R2,3解答第2ページ | 画像から正しい行列、要目視検証 |
| CBT-610-08 | 公式訂正の版・脚注 | 対象科目・設問のみに適用 |
| CBT-610-09 | 空欄・灰色セル | 読み飛ばしによる列ズレなし |
| CBT-610-10 | 複数正答・全員加点 | 公式指示と一致、曖昧なものは保留 |
| CBT-610-11 | 問題原文・図表 | 原本との比較で改変・欠落なし |
| CBT-610-12 | 選択肢3/4/5/6など | 原本の個数と順序で表示 |
| CBT-610-13 | 青本参照なし | 出題禁止 |
| CBT-610-14 | 青本ページ番号不一致 | 出題禁止・保留理由を表示 |
| CBT-610-15 | 正答と解説に矛盾 | 出題禁止 |
| CBT-610-16 | 法規の適用時点不明 | 通常のCBTに出題しない |
| CBT-610-17 | 旧独自問題混入 | 全件除外、架空の補充なし |
| CBT-610-18 | 承認済み候補不足 | 受験開始を無効化 |
| CBT-610-19 | 20/25問抽出 | 指定科目・指定問数・重複なし |
| CBT-610-20 | 再受験 | 新しい問題集合を可能な限り生成 |
| CBT-610-21 | 選択肢Shuffle検査 | 原文と順序が不変 |
| CBT-610-22 | Reload・Sleep | 出題・回答保持、Deadline延長なし |
| CBT-610-23 | 提出・時間切れ | 一度だけ採点、提出後編集不可 |
| CBT-610-24 | 配点境界 | M1 14問=70、他科目18問=72、17問=68 |
| CBT-610-25 | 解答解説・参照 | 全選択肢・正答理由・青本実ページ表示 |
| CBT-610-26 | 終了 | 科目選択へ戻る |
| CBT-610-27 | 同一PDF再取込 | 件数が増えない |
| CBT-610-28 | 差替えとRelease | 旧データ保全・訂正履歴・Atomic更新 |
| CBT-610-29 | 公開ファイル検査 | 未許諾の原本・転記・画像なし |
| CBT-610-30 | Offline・Service Worker | 旧生成問題が出題されず、承認済みデータ利用 |
| CBT-610-31 | iPad縦横・図拡大 | 欠落なし、操作可能 |
| CBT-610-32 | 既存System回帰 | MCDU・他ATA Moduleに影響なし |

各Testについて、入力、期待値、実測値、結果（PASS/FAIL/NOT_RUN）、検証環境、証跡を残す。
原本照合や青本確認が必要なTestは自動化だけでPASS扱いにしない。

## 21. 完成条件と提出物

1. v6.1.0実装差分。
2. Source Registry・取込台帳・試験期別Import Report。
3. 原文保持済みQuestion Bank・対応するAnswer Key・Evidence Registry。
4. 全選択肢の解説、出題許可、承認済みManifest。
5. 分野別出題傾向集計（対象範囲・実測母数付き）。
6. 重複・資格違い・未確認・法令相違の一覧。
7. 自動テスト、手動照合、iPad実機検証、Offline検証の結果。
8. CHANGELOG、Migration Report、Branch、Commit SHA、残課題。
9. 公開範囲と許諾確認結果。

初回候補760問をそのまま「収録済み760問」「検証済み760問」と報告しない。
受領候補・原文確認済み・公式正答確認済み・青本確認済み・APPROVED・実際の公開対象を別々に集計する。
各科目の通常CBTを利用可能とする最低条件は、承認済みの重複しない20問または25問が揃い、関連受入試験が合格していること。
全760問の取込検証が完了しない場合は未完了の内訳を報告する。問題を水増ししない。
青本の全資料の版・ページ・内容の確認、全問正答照合、許諾確認、Repositoryへの実装は本仕様書作成時点では未実施。

Commit Message候補：
`feat(cbt): enforce official question provenance and bluebook evidence for v6.1.0`

## 22. Codexへの最終指示

本仕様書および付属のSource Inventoryを入力として、既存のv6系CBT Simulatorの実装を調査し、v6.1.0へ更新すること。
元資料の読取ができない場合はMissing Sourcesを明示し、未確認問題の出題を禁止すること。
問題の作成・変更による不足補充は禁止。
実際の過去問と公式正答を厳格に照合し、青本の確認済みページで根拠を示せる問題のみを出題する。
今後の追加過去問にも同じ取込・検証・承認・公開の条件を適用すること。
学科試験以外のSystemおよびmain Branchを無断で変更しないこと。
