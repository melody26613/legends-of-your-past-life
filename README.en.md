# Legends of Your Past Life

[繁體中文](README.md) | **English**

> Take a lighthearted personality quiz to meet the historical legend who resonates with your soul, step into her defining choices, and experience a 5–10 minute interactive historical text adventure.

This project is a **completely No-Build** static web game designed for **GitHub Pages** deployment and collaborative storytelling, playable on both desktop and mobile browsers.

---

## ✨ Planned Features

- **Dual-Entry Experience**:
  - **Past Life Personality Quiz**: 12 scenario-based questions (3 per dimension across 4 dimensions) that match you with the 1–2 best-fitting historical figures in the current theme; supports one-click generation and download of a PNG result share card. (*Note: This quiz is for entertainment and historical exploration only, with no professional psychological endorsement.*)
  - **Legends Story Gallery**: Freely browse unlocked figures and jump straight into a 5–10 minute branching interactive novel to explore different historical choices and multiple endings.
- **Theme Category Tabs (Extensible Architecture)**:
  - Currently open: **Female Legends** (Pilot characters: Joan of Arc, Cleopatra, Wu Zetian; to be expanded to a full roster later).
  - Reserved for expansion: **Male Legends**, **Mythological Figures** (clicking before launch shows a "Coming Soon" prompt; once opened, the MBTI quiz will automatically map to the character pool of the currently selected theme).
- **Three UI Skins (Including Work / Public Privacy Modes)**:
  1. **Classic Parchment Chronicle Style** (Default)
  2. **Gmail-Inspired Style** (Privacy Mode)
  3. **Outlook-Inspired Style** (Privacy Mode)
  - Switching to Gmail / Outlook mode automatically activates privacy protection: **background music is muted, the browser tab title is disguised as a work inbox, and character illustrations are automatically resized to thumbnails or hidden.**
- **Multi-Language Support (Default Traditional Chinese + English)**:
  - UI, question bank, and stories can all be toggled between `繁體中文` / `English`. If a character's English translation is not yet completed, the system will display a notice and gracefully fall back to the original Chinese text.
- **Zero-Barrier Story Editing & Expansion**:
  - Stories use a "YAML Frontmatter + Sectioned Markdown (`.md`)" format. Collaborators need no coding experience to write stories, clearly inspect branching nodes, and customize character avatars and background music.

---

## 📁 Project File Structure Blueprint

```text
legends-of-your-past-life/
├── README.md                   # Project overview and local testing guide
├── index.html                  # Main entry point (no-build single-page app)
├── preview.bat                 # Windows one-click local preview server script
├── preview.sh                  # macOS / Linux one-click local preview server script
│
├── css/
│   ├── base.css                # Shared layout, RWD (desktop/mobile), reading animations
│   ├── theme-parchment.css     # Skin 1: Classic Parchment Chronicle style (default)
│   ├── theme-gmail.css         # Skin 2: Gmail-inspired privacy mode
│   └── theme-outlook.css       # Skin 3: Outlook-inspired privacy mode
│
├── js/
│   ├── app.js                  # Main flow, hash routing, skin & language toggle, privacy disguise control
│   ├── i18n.js                 # Chinese/English localization switching engine
│   ├── quiz.js                 # 12-question MBTI quiz and theme-based character similarity matching algorithm
│   ├── story-parser.js         # Markdown story parser (YAML + branching node parsing & error hints)
│   ├── story-engine.js         # Interactive fiction engine & unlocked endings tracker (localStorage)
│   ├── share-card.js           # HTML5 Canvas rendering and PNG share card download
│   └── audio.js                # Background music controller (Web Audio synthesized music / audio file playback + privacy mute)
│
├── data/
│   ├── i18n.json               # Bilingual UI string lookup table (zh-TW / en)
│   ├── themes.json             # Theme Tabs config (Female Legends / Male Legends / Mythological Figures)
│   ├── mbti-questions.json     # 12 fun scenario questions (bilingual + disclaimer)
│   └── stories-index.json      # Character directory list (just register the ID here when adding a new character)
│
├── stories/
│   └── female/                 # Female Legends
│       ├── zh/                     # Traditional Chinese story texts (default)
│       │   ├── joan-of-arc.md      # Pilot 1: Joan of Arc
│       │   ├── cleopatra.md        # Pilot 2: Cleopatra
│       │   └── wu-zetian.md        # Pilot 3: Wu Zetian
│       └── en/                     # English story texts (optional; falls back to zh if untranslated)
│           ├── joan-of-arc.md
│           ├── cleopatra.md
│           └── wu-zetian.md
│
├── assets/
│   ├── images/                 # Character avatars & illustrations (falls back to default SVG badge if omitted)
│   └── audio/                  # Custom background music files (optional; defaults to royalty-free synthesized ambient audio)
│
└── docs/                       # Project documentation
```

---

## 💻 Local Testing Steps (No-Build, No Node.js Required)

### Why can't I just double-click `index.html`?
This project uses `fetch()` to load `.md` story files under `stories/` and `.json` config files under `data/`, and the share card feature uses Canvas to export PNGs. Due to browser security policies (CORS), opening `index.html` directly via the `file://` protocol will block the browser from reading local files.

Simply serve the folder via a lightweight built-in HTTP server and open `http://localhost:8000`—**no build step is required at all**.

---

### Windows Testing Steps

#### Method 1: One-Click Launch Script (available once planned features are ready)
Double-click `preview.bat` in the project root directory. It will automatically start a local preview server and open your browser.

#### Method 2: Using Python (if Python 3 is installed)
1. Hold `Shift + Right-click` inside the project folder and select "Open in Terminal" (or open PowerShell and `cd` into the project directory).
2. Run the following command:
   ```powershell
   python -m http.server 8000
   ```
   (On older setups or if you need to specify the launcher, use `py -3 -m http.server 8000`.)
3. Open your browser and go to: `http://localhost:8000`

#### Method 3: Pure Windows PowerShell / VS Code
- If using **VS Code**: Install the **Live Server** extension, right-click `index.html` and select **Open with Live Server**.
- If you have neither Python nor an IDE: You can run the zero-install Node command (if Node is installed) `npx --yes serve -l 8000`, or run the included `preview.bat` (which will include a lightweight PowerShell server fallback).

---

### Unix-like (macOS / Linux) Testing Steps

#### Method 1: Using Built-in Python 3 (preinstalled on macOS and most Linux distributions)
1. Open Terminal and navigate to the project directory:
   ```bash
   cd /path/to/legends-of-your-past-life
   ```
2. Start the local server:
   ```bash
   python3 -m http.server 8000
   ```
3. Open your browser and go to: `http://localhost:8000`

#### Method 2: One-Click Launch Script (available once planned features are ready)
```bash
chmod +x preview.sh
./preview.sh
```

#### Method 3: Other One-Line Alternatives
- Using Node.js: `npx --yes serve -l 8000`
- Using PHP: `php -S localhost:8000`
- Using Ruby: `ruby -run -e httpd . -p 8000`

> **💡 Tip for Testing on a Real Phone**:  
> Connect your phone and computer to the same Wi-Fi network, change the command to bind to your local network (e.g., `python3 -m http.server 8000 --bind 0.0.0.0`), and open `http://<YOUR_COMPUTER_LAN_IP>:8000` on your mobile browser to test the responsive layout and touch feel directly!

---

## 🚀 GitHub Pages Deployment

1. Push the project to a GitHub Repository (Public recommended).
2. Go to your GitHub Repo's **Settings**, then **Pages**.
3. Under **Source**, select `Deploy from a branch`, choose the `main` branch (or your default branch) and `/ (root)` folder, then click **Save**.
4. Wait about 1 minute and play at `https://<your-username>.github.io/<repo-name>/`—no CI/CD build scripts needed.

---

## ✍️ Story Template Preview (For Future Collaborators)

For detailed instructions, YAML field descriptions, and the full template, please refer to: [Adding Stories Guide](docs/adding-stories.en.md)

---

## 📚 Inspiration & References

- Inspired by the book: ***The Rose and the Sword*** (《玫瑰與利劍》, [Books.com.tw listing](https://www.books.com.tw/products/0010991847)).
- This project is positioned as historical popularization and interactive entertainment, not a professional psychological assessment tool. While each character's story is grounded in historical fact, some inner monologues and branching "If Routes" are dramatized creative fiction for interactive storytelling.


---

## Test whether all MBTI types are covered

```bash
python -m tools.check_mbti
```