## ✍️ Adding Stories Guide (For Future Collaborators)

[繁體中文](adding-stories.md) | **English**

This project uses a zero-code expansion design powered by a "Registry List + Markdown Scripts." Before you start writing, please make sure the historical figure you plan to add meets the inclusion guidelines below.

### 📌 Character Inclusion Guidelines

* **Era & Subject Restrictions**: Included figures **must be deceased** historical figures, allowing future generations to evaluate and discuss them freely and objectively.
* **No Promotional Placement**: Contemporary figures or individuals who still hold significant real-world political or commercial influence (e.g., living politicians, entertainers, public opinion leaders) are not accepted, to avoid promotional placement or controversy.

---

### 🚀 4 Steps to Add a New Character

Once you confirm the figure meets the guidelines, simply follow these **4 steps**:

### Step 1: Register the Character ID in the Index

Open `data/stories-index.json` and add the character's English ID to the corresponding theme array (e.g., `"female"`). Use lowercase letters separated by hyphens (kebab-case), such as `"new-hero"`:

```json
{
  "female": [
    "joan-of-arc",
    "cleopatra",
    "wu-zetian",
    "new-hero"
  ]
}
```

> **Tip**: When the app starts, it uses the category and ID defined here to automatically fetch the story file from `stories/<category>/<lang>/<ID>.md`.

### Step 2: Create the Story Markdown File

Create `<ID>.md` inside the corresponding folder (the filename must match the ID registered in Step 1 exactly):

* **Traditional Chinese (Required)**: `stories/<category>/zh/<ID>.md`
* **English (Optional)**: `stories/<category>/en/<ID>.md` (if untranslated, the app will gracefully fall back to the Chinese text with a notice when a player switches to English)

### Step 3: Prepare Avatar & Background Music (Optional)

* **Avatar Illustration**: Place your image in `assets/images/` and specify its path in the `avatar` field of the story file (e.g., `assets/images/new-hero.svg` or `.png`). If omitted or if the image fails to load, the system will automatically display a default badge with the first character of the figure's name.
* **Background Music**: You can switch the built-in ambient music mood via the `mood` field in YAML (e.g., `heroic`), or specify a custom audio file path using `bgm`.

### Step 4: Write the Script & Test Locally

Once finished, start a local HTTP server (e.g., `python3 -m http.server 8000`), open `http://localhost:8000`, and check your browser's Developer Tools (Console). If any choice links to a non-existent node, the parser will log a warning in the Console: `[Story "<id>"] Missing target node ...`.

---

### 📝 Story File Format & Syntax Guide

Each character's `.md` file consists of two parts: **YAML Frontmatter (top)** and **Story Nodes (bottom)**.

#### 1. YAML Character Settings (Top of file, wrapped in `---`)

| Field | Required | Description & Example |
| :--- | :---: | :--- |
| `id` | Yes | Must match the filename and `stories-index.json`, e.g., `joan-of-arc` |
| `name` | Yes | Character name, e.g., `Joan of Arc` |
| `title` | Recommended | Epithet / subtitle, e.g., `The Maid of Orléans` |
| `theme` | Yes | Theme ID matching `themes.json`, e.g., `female-legends` |
| `era` | Recommended | Time period and location, e.g., `1412–1431｜Hundred Years' War・France` |
| `mbti` | Yes | Primary MBTI match type, e.g., `ENFJ` |
| `secondaryMbti` | Optional | Array of similar secondary MBTI types, e.g., `[INFJ, ENFP]` |
| `traits` | Recommended | Array of 3 key trait tags, e.g., `[Unwavering Faith, Charismatic, Fearless]` |
| `avatar` | Optional | Path to avatar image, e.g., `assets/images/joan-of-arc.svg` |
| `mood` | Optional | Ambient audio mood (defaults to `default`), e.g., `heroic` |
| `bgm` | Optional | Custom background music file path |
| `estimatedMinutes` | Recommended | Estimated reading time in minutes (integer), e.g., `7` |
| `summary` | Recommended | Short card bio (1–2 sentences) |
| `quote` | Optional | Signature quote (displayed on the quiz result match card) |

#### 2. Story Nodes & Choice Syntax

* **Node ID**: Use `## node_id` (alphanumeric characters, underscores `_`, or hyphens `-` only). **The starting node should be named `## start`** (if `start` is missing, the engine defaults to the first node).
* **Scene Title**: Place `### Scene Title` directly below the node ID.
* **Branching Choices**: Use `- [Choice label] -> target_node_id` (`*` is also supported).
* **Inline Formatting**: Body text supports `**bold**`, `*italic*`, `> blockquotes`, and `[link text](https://...)` hyperlinks.

#### 3. Ending Node Syntax

Any node without choices is automatically treated as an ending. However, we recommend adding an HTML comment directive to customize the badge and indicate whether the route is historical:

* **Ending Directive**: `<!-- ending: true, badge: Historical Route, historical: true -->`
  * `badge`: Text shown on the ending badge (e.g., `Historical Route`, `What-If Route`).
  * `historical`: Set to `true` (default) for historical endings; set to `false` to display the "Non-historical / Fictional" notice style.
* **Historical Note Section**: Use `#### How She Shaped History` (any heading containing `history`, `shaped history`, or `historical note` works). Content here appears inside a dedicated recap box.
* **References Section**: Use `#### Further Reading & References` (any heading containing `references` or `further reading` works). List sources and links as bullet points below.

---

### 💡 Complete Minimal Template

```markdown
---
id: new-hero
name: Character Name
title: Character Title
theme: female-legends
era: Era｜Location
mbti: ENFJ
secondaryMbti: [INFJ, ENFP]
traits: [Trait 1, Trait 2, Trait 3]
avatar: assets/images/new-hero.svg
mood: heroic
estimatedMinutes: 7
summary: Write a 1–2 sentence summary displayed on the gallery card.
quote: Write the character's most iconic quote here.
---

## start
### Act I: The Beginning
Write the opening scene here. Supports **bold** and *italic* text.

> This is a blockquote or inner monologue.

- [Choice 1: Take Route A] -> branch_a
- [Choice 2: Take Route B] -> branch_b

## branch_a
### Act II: The Crossroads
Write the plot development for Route A here...

- [Stay true to the original path] -> ending_history
- [Make a different choice] -> ending_if

## branch_b
### Act II: Another Possibility
Write the plot development for Route B here...

- [Face your final destiny] -> ending_history

## ending_history
### Ending: Echoes of History
<!-- ending: true, badge: Historical Route, historical: true -->
Write the conclusion for the historical ending here...

#### How She Shaped History
- **Historical Impact 1**: Briefly explain her lasting impact on the world.
- **Historical Impact 2**: You can list multiple bullet points.

#### Further Reading & References
- Reference book or website: [Link Text](https://example.com)

## ending_if
### Ending: An Alternate Future (What-If)
<!-- ending: true, badge: What-If Route, historical: false -->
Write the conclusion for the alternate "What-If" ending here...

#### How She Shaped History
- Briefly explain how this hypothetical route differs from real history and why it matters.
```