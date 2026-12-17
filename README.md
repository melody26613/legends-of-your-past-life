# 你的前世傳奇（Legends of Your Past Life）

> 透過一場輕鬆的性格測驗，遇見與你靈魂共振的歷史傳奇人物，並走進她的關鍵抉擇，親身體驗 5–10 分鐘的互動式歷史文字小說。

本專案為**完全免建置（No-Build）**的純靜態網頁遊戲，專為 **GitHub Pages** 部署與多人協作編寫故事而設計，支援電腦與手機瀏覽器遊玩。

---

## ✨ 規劃特色

- **雙入口體驗**：
  - **前世心理測驗**：12 道情境題（4 大維度各 3 題），配對目前主題中最契合的 1～2 位歷史人物；支援一鍵產生並下載 PNG 結果分享圖。（*註：測驗僅供娛樂與歷史探索參考，不具任何心理專業背書。*）
  - **傳奇故事圖鑑**：自由瀏覽已開放人物，直接進入 5–10 分鐘的分支互動小說，體驗不同歷史抉擇與多結局。
- **主題分類 Tabs（可擴充架構）**：
  - 目前開放：**女性傳奇**（試點角色：聖女貞德、埃及豔后克麗奧佩脫拉、武則天；後續擴充至完整名單）。
  - 預留擴充：**男性傳奇**、**神話人物**（未開放前點擊顯示「敬請期待」提示；未來開放後，MBTI 測驗會自動對應當前所選主題的人物池）。
- **三種介面外觀（含上班／公共場合隱私模式）**：
  1. **典雅羊皮紙史書風**（預設）
  2. **仿 Gmail 風格**（隱私模式）
  3. **仿 Outlook 風格**（隱私模式）
  - 切換至 Gmail / Outlook 模式時，自動啟動隱私保護：**背景音樂自動靜音、分頁標題偽裝為工作信箱、人物插畫自動縮圖或隱藏**。
- **多語系支援（預設繁體中文 + 英文版）**：
  - 介面、題庫與故事皆可切換 `繁體中文` / `English`。若某位人物尚未完成英文翻譯，系統會提示並優雅退回顯示中文原文。
- **零門檻故事編輯與擴充**：
  - 故事採用「YAML Frontmatter + 段落式 Markdown（`.md`）」格式，協作者無需懂程式即可撰寫故事、清楚檢視分支節點，並自訂角色頭像與背景音樂。

---

## 📁 專案檔案結構藍圖

```text
legends-of-your-past-life/
├── README.md                   # 本專案說明與本機測試指南
├── index.html                  # 主入口（免建置單頁應用）
├── preview.bat                 # Windows 一鍵啟動本機預覽伺服器腳本
├── preview.sh                  # macOS / Linux 一鍵啟動本機預覽伺服器腳本
│
├── css/
│   ├── base.css                # 共用排版、RWD（電腦/手機自適應）、閱讀動畫
│   ├── theme-parchment.css     # 外觀 1：典雅羊皮紙史書風（預設）
│   ├── theme-gmail.css         # 外觀 2：仿 Gmail 隱私模式
│   └── theme-outlook.css       # 外觀 3：仿 Outlook 隱私模式
│
├── js/
│   ├── app.js                  # 主流程、Hash 路由、外觀與語系切換、隱私偽裝控制
│   ├── i18n.js                 # 中英文語系切換引擎
│   ├── quiz.js                 # 12 題 MBTI 測驗與主題人物相似度配對演算法
│   ├── story-parser.js         # Markdown 故事解析器（YAML + 分支節點解析與錯誤提示）
│   ├── story-engine.js         # 互動小說引擎、已解鎖結局紀錄（localStorage）
│   ├── share-card.js           # HTML5 Canvas 繪製與下載 PNG 分享圖
│   └── audio.js                # 背景音樂控制器（Web Audio 合成配樂 / 音檔播放 + 隱私靜音）
│
├── data/
│   ├── i18n.json               # 雙語介面文字對照表（zh-TW / en）
│   ├── themes.json             # 主題 Tabs 設定（女性傳奇 / 男性傳奇 / 神話人物）
│   ├── mbti-questions.json     # 12 題趣味情境題庫（含中英文與免責聲明）
│   └── stories-index.json      # 人物目錄清單（新增人物時只需在此註冊 ID）
│
├── stories/
|   └── female/                 # 女性傳奇
│       ├── zh/                     # 繁體中文版故事文本（預設）
│       │   ├── joan-of-arc.md      # 試點 1：聖女貞德
│       │   ├── cleopatra.md        # 試點 2：埃及豔后克麗奧佩脫拉
│       │   └── wu-zetian.md        # 試點 3：武則天
│       └── en/                     # 英文版故事文本（選填，未翻譯時自動退回 zh）
│           ├── joan-of-arc.md
│           ├── cleopatra.md
│           └── wu-zetian.md
│
└── assets/
    ├── images/                 # 人物頭像與插畫（未提供時自動套用預設 SVG 徽章）
    └── audio/                  # 自訂背景音樂檔（可選，預設提供無版權問題的程式合成環境音）
```

---

## 💻 本機測試步驟（免建置、免安裝 Node.js）

### 為什麼不能直接雙擊 `index.html`？
由於本專案使用 `fetch()` 讀取 `stories/` 下的 `.md` 故事檔與 `data/` 下的 `.json` 設定檔，且分享圖功能會使用 Canvas 匯出 PNG；基於瀏覽器安全政策（CORS），直接以 `file://` 協定開啟 `index.html` 會被瀏覽器阻擋讀取本機檔案。

只要透過系統內建的簡易 HTTP 伺服器在 `http://localhost:8000` 開啟即可正常測試，**完全不需要任何建置（build）步驟**。

---

### Windows 測試步驟

#### 方法一：一鍵啟動腳本（規劃完成後提供）
在專案根目錄雙擊 `preview.bat`，系統會自動啟動本機預覽伺服器並開啟瀏覽器。

#### 方法二：使用 Python（若有安裝 Python 3）
1. 在專案資料夾按住 `Shift + 右鍵` → 選擇「在終端機中開啟」（或開啟 PowerShell 並 `cd` 到專案資料夾）。
2. 執行以下指令：
   ```powershell
   python -m http.server 8000
   ```
   （若為較舊環境或需指定 `py` 指令，可改用 `py -3 -m http.server 8000`）
3. 打開瀏覽器前往：`http://localhost:8000`

#### 方法三：純 Windows PowerShell / VS Code
- 若使用 **VS Code**：安裝 **Live Server** 擴充套件後，右鍵點選 `index.html` → 選擇 **Open with Live Server**。
- 若完全沒裝 Python 也不想裝 IDE：可使用 Node 的免安裝指令（若有裝 Node）`npx --yes serve -l 8000`，或執行專案附帶的 `preview.bat`（將內建 PowerShell 輕量伺服器 fallback）。

---

### Unix-like（macOS / Linux）測試步驟

#### 方法一：使用系統內建 Python 3（macOS 與多數 Linux 發行版皆內建）
1. 開啟 Terminal，切換至專案目錄：
   ```bash
   cd /path/to/legends-of-your-past-life
   ```
2. 啟動本機伺服器：
   ```bash
   python3 -m http.server 8000
   ```
3. 打開瀏覽器前往：`http://localhost:8000`

#### 方法二：一鍵啟動腳本（規劃完成後提供）
```bash
chmod +x preview.sh
./preview.sh
```

#### 方法三：其他單行指令替代方案
- 使用 Node.js：`npx --yes serve -l 8000`
- 使用 PHP：`php -S localhost:8000`
- 使用 Ruby：`ruby -run -e httpd . -p 8000`

> **💡 手機實機測試小技巧**：  
> 讓手機與電腦連上同一個 Wi-Fi，將啟動指令改為允許區網連線（例如 `python3 -m http.server 8000 --bind 0.0.0.0`），再用手機瀏覽器打開 `http://<電腦的區網IP>:8000` 即可直接測試手機版排版與觸控手感！

---

## 🚀 GitHub Pages 部署方式

1. 將專案推送到 GitHub Repository（建議設為 Public）。
2. 前往 GitHub Repo 的 **Settings → Pages**。
3. **Source** 選擇 `Deploy from a branch`，Branch 選擇 `main`（或你的預設分支）、資料夾選擇 `/ (root)`，點擊 **Save**。
4. 等待約 1 分鐘即可透過 `https://<你的帳號>.github.io/<repo名稱>/` 遊玩，無需設定任何 CI/CD 建置腳本。

---

## ✍️ 故事模板預覽（給未來的協作者）

每位人物對應一個 `.md` 檔，上方為角色設定（YAML），下方用 `## 節點ID` 與 `- [選項] -> 目標節點ID` 串接劇情分支：

```markdown
---
id: joan-of-arc
name: 聖女貞德
title: 奧爾良的少女
theme: female-legends
era: 1412–1431｜百年戰爭・法國
mbti: ENFJ
traits: [堅定信念, 行動派, 感召力]
avatar: assets/images/joan-of-arc.png
summary: 十七歲率軍解圍奧爾良的農家少女，以信仰與勇氣改寫百年戰爭局勢。
quote: "我不怕，我就是為此而生的。"
estimatedMinutes: 7
---

## start
### 奧爾良的呼喚
1429 年的法國風雨飄搖...

- [用堅定的信念說服王儲交出兵權] -> persuade_prince
- [先向將領證明自己的膽識] -> prove_soldiers
```

---

## 📚 靈感來源與參考資料

- 本遊戲靈感啟發自書籍：**《玫瑰與利劍》**（[博客來書籍介紹](https://www.books.com.tw/products/0010991847)）。
- 本專案定位為歷史科普與互動娛樂體驗，非專業心理測評工具；各人物故事雖以史實為骨幹，部分內心獨白與分支「如果線（If Route）」為互動敘事之戲劇化創作。
