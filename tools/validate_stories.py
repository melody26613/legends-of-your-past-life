"""Validate story markdown files, branch targets, and JSON data integrity."""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CHOICE_RE = re.compile(r"^[-*]\s+\[(.+?)\]\s*->\s*([A-Za-z0-9_-]+)\s*$")
SCENE_RE = re.compile(r"^##\s+([A-Za-z0-9_-]+)\s*$")


def parse_story(path: Path) -> tuple[dict[str, str], dict[str, dict]]:
    text = path.read_text(encoding="utf-8-sig")
    fm_match = re.match(r"^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$", text)
    if not fm_match:
        raise ValueError(f"{path}: Missing YAML frontmatter")

    meta: dict[str, str] = {}
    for line in fm_match.group(1).splitlines():
        s = line.strip()
        if not s or s.startswith("#") or ":" not in s:
            continue
        k, v = s.split(":", 1)
        meta[k.strip()] = v.strip().strip('"').strip("'")

    nodes: dict[str, dict] = {}
    cur_id: str | None = None
    for raw_line in fm_match.group(2).splitlines():
        m_scene = SCENE_RE.match(raw_line)
        if m_scene:
            cur_id = m_scene.group(1)
            if cur_id in nodes:
                raise ValueError(f"{path}: Duplicate scene id '{cur_id}'")
            nodes[cur_id] = {"choices": [], "is_ending": False}
            continue
        if not cur_id:
            continue
        trimmed = raw_line.strip()
        if "ending: true" in trimmed:
            nodes[cur_id]["is_ending"] = True
            if "historical:" not in trimmed:
                raise ValueError(
                    f"{path}: Ending '{cur_id}' must explicitly specify historical: true or historical: false"
                )
        m_choice = CHOICE_RE.match(trimmed)
        if m_choice:
            nodes[cur_id]["choices"].append(m_choice.group(2))

    return meta, nodes


def validate_story_file(path: Path) -> set[str]:
    meta, nodes = parse_story(path)
    required_keys = ["id", "name", "theme", "mbti"]
    for key in required_keys:
        if not meta.get(key):
            raise ValueError(f"{path}: Missing required frontmatter key '{key}'")

    if "start" not in nodes:
        raise ValueError(f"{path}: Missing '## start' scene")

    # Check broken links
    for nid, n in nodes.items():
        for target in n["choices"]:
            if target not in nodes:
                raise ValueError(f"{path}: Broken link '{target}' in scene '{nid}'")
        if not n["choices"] and not n["is_ending"]:
            raise ValueError(f"{path}: Scene '{nid}' has no choices and is not marked ending")

    # Check reachability from start
    visited: set[str] = set()
    stack = ["start"]
    while stack:
        cur = stack.pop()
        if cur in visited:
            continue
        visited.add(cur)
        for nxt in nodes[cur]["choices"]:
            stack.append(nxt)

    unreachable = set(nodes.keys()) - visited
    if unreachable:
        raise ValueError(f"{path}: Unreachable scenes: {sorted(unreachable)}")

    endings = [nid for nid, n in nodes.items() if n["is_ending"]]
    if not endings:
        raise ValueError(f"{path}: No ending scenes found")

    print(
        f"[OK] {path.relative_to(ROOT)} -> id={meta['id']}, mbti={meta['mbti']}, "
        f"scenes={len(nodes)}, endings={len(endings)}"
    )
    return set(nodes.keys())


def main() -> int:
    for json_file in ["themes.json", "i18n.json", "mbti-questions.json", "stories-index.json"]:
        p = ROOT / "data" / json_file
        data = json.loads(p.read_text(encoding="utf-8"))
        if json_file == "mbti-questions.json":
            qs = data["questions"]
            assert len(qs) == 12, f"Expected 12 MBTI questions, got {len(qs)}"
        print(f"[OK] data/{json_file}")

    index_data = json.loads((ROOT / "data" / "stories-index.json").read_text(encoding="utf-8"))
    for story_id in index_data["stories"]:
        zh_path = ROOT / "stories" / "zh" / f"{story_id}.md"
        en_path = ROOT / "stories" / "en" / f"{story_id}.md"
        if not zh_path.exists():
            raise FileNotFoundError(f"Missing ZH story: {zh_path}")
        zh_nodes = validate_story_file(zh_path)
        if en_path.exists():
            en_nodes = validate_story_file(en_path)
            if zh_nodes != en_nodes:
                raise ValueError(
                    f"Node mismatch between ZH and EN for '{story_id}': "
                    f"zh-only={zh_nodes - en_nodes}, en-only={en_nodes - zh_nodes}"
                )

    print("All stories and JSON files passed validation!")
    return 0


if __name__ == "__main__":
    sys.exit(main())
