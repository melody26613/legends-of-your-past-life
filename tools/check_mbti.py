#!/usr/bin/env python3
"""
檢查 stories 目錄下所有子目錄的 .md 檔：
1. 嚴格檢查小寫前綴 "mbti: " 是否存在且格式正確。
2. 確認 MBTI 值屬於標準 16 型。
3. 確認每個子目錄（含未來新增的分類或語系資料夾）皆完整涵蓋 16 型 MBTI。
"""

from __future__ import annotations

import argparse
import re
import sys
from collections import defaultdict
from pathlib import Path

# 標準 16 型 MBTI（固定順序，方便閱讀）
ALL_MBTI_TYPES: tuple[str, ...] = (
    # NT
    "INTJ", "INTP", "ENTJ", "ENTP",
    # NF
    "INFJ", "INFP", "ENFJ", "ENFP",
    # SJ
    "ISTJ", "ISFJ", "ESTJ", "ESFJ",
    # SP
    "ISTP", "ISFP", "ESTP", "ESFP",
)
VALID_MBTI_SET: frozenset[str] = frozenset(ALL_MBTI_TYPES)

# 嚴格比對行首為小寫 "mbti: "（不允許縮排、大寫或缺少空白；支援行尾 YAML 註解）
STRICT_MBTI_RE = re.compile(r"^mbti: ([^\r\n#]*)(?:#.*)?$")
# 偵測大小寫、縮排或冒號後缺空白等誤寫（例如 "MBTI: INTJ"、"mbti:INTJ"）
LOOSE_MBTI_RE = re.compile(r"^\s*mbti\s*:", re.IGNORECASE)

# 忽略的檔名（小寫比對）與資料夾名稱，可依需求自行擴充
IGNORE_FILES: frozenset[str] = frozenset({"readme.md"})
IGNORE_DIRS: frozenset[str] = frozenset({"__pycache__", ".git"})


def extract_search_lines(text: str) -> list[tuple[int, str]]:
    """
    若檔案開頭為 YAML frontmatter（以 --- 包裹），僅回傳 frontmatter 內容（保留原始行號）；
    否則回傳整份檔案每一行。
    """
    lines = text.splitlines()
    if lines and lines[0].strip() == "---":
        for idx in range(1, len(lines)):
            if lines[idx].strip() == "---":
                return [(i + 1, lines[i]) for i in range(1, idx)]
    return [(i + 1, line) for i, line in enumerate(lines)]


def parse_mbti_from_file(md_path: Path) -> tuple[str | None, list[str], list[str]]:
    """
    解析單一 .md 檔中的 mbti 值。
    回傳: (mbti_value, errors, warnings)
    """
    errors: list[str] = []
    warnings: list[str] = []

    try:
        # 使用 utf-8-sig 自動相容 Windows 產生的 UTF-8 BOM
        content = md_path.read_text(encoding="utf-8-sig")
    except OSError as exc:
        return None, [f"無法讀取檔案：{exc}"], warnings
    except UnicodeDecodeError as exc:
        return None, [f"編碼錯誤（請確認為 UTF-8）：{exc}"], warnings

    matches: list[tuple[int, str]] = []
    bad_format_lines: list[tuple[int, str]] = []

    for lineno, line in extract_search_lines(content):
        strict_match = STRICT_MBTI_RE.match(line)
        if strict_match:
            raw_value = strict_match.group(1).strip()
            # 去除可能包裹的單引號或雙引號，例如 mbti: "INTJ"
            if len(raw_value) >= 2 and raw_value[0] == raw_value[-1] and raw_value[0] in ('"', "'"):
                raw_value = raw_value[1:-1].strip()
            matches.append((lineno, raw_value))
        elif LOOSE_MBTI_RE.match(line):
            bad_format_lines.append((lineno, line))

    for lineno, line in bad_format_lines:
        errors.append(
            f"第 {lineno} 行格式錯誤：發現 {line!r}，必須嚴格為小寫 'mbti: <值>'（行首不可縮排，冒號後須有空白）"
        )

    if not matches:
        if not bad_format_lines:
            errors.append("找不到 'mbti: <值>' 欄位")
        return None, errors, warnings

    if len(matches) > 1:
        matched_desc = ", ".join(f"第 {ln} 行 ({val})" for ln, val in matches)
        errors.append(f"出現多個 'mbti: ' 欄位：{matched_desc}")

    lineno, raw_value = matches[0]
    if not raw_value:
        errors.append(f"第 {lineno} 行 'mbti: ' 後方為空值")
        return None, errors, warnings

    normalized = raw_value.upper()
    if normalized not in VALID_MBTI_SET:
        errors.append(f"第 {lineno} 行 MBTI 值無效：{raw_value!r}（非標準 16 型）")
        return None, errors, warnings

    if raw_value != normalized:
        warnings.append(f"第 {lineno} 行 MBTI 值為 {raw_value!r}，建議統一為大寫 {normalized!r}")

    return normalized, errors, warnings


def discover_target_dirs(stories_root: Path) -> list[Path]:
    """
    動態探索 stories_root 底下所有需檢查的子目錄：
    - 含有 .md 檔的任一子目錄（不含 stories 根目錄與 IGNORE_FILES）
    - 沒有子目錄的空末端資料夾（避免新增分類或語系資料夾後被忽略）
    """
    target_dirs: list[Path] = []

    def walk(current: Path) -> None:
        subdirs = sorted(
            p for p in current.iterdir()
            if p.is_dir() and not p.name.startswith(".") and p.name not in IGNORE_DIRS
        )
        if current != stories_root:
            has_md = any(
                p.is_file() and p.name.lower() not in IGNORE_FILES
                for p in current.glob("*.md")
            )
            if has_md or not subdirs:
                target_dirs.append(current)
        for subdir in subdirs:
            walk(subdir)

    walk(stories_root)
    return target_dirs


def check_stories(stories_root: Path, verbose: bool = False) -> bool:
    if not stories_root.exists() or not stories_root.is_dir():
        print(f"[FAIL] 找不到目錄：{stories_root}")
        return False

    target_dirs = discover_target_dirs(stories_root)
    if not target_dirs:
        print(f"[FAIL] {stories_root} 底下找不到任何子目錄")
        return False

    print(f"掃描根目錄：{stories_root.resolve()}")
    print(f"共發現 {len(target_dirs)} 個子目錄\n")

    all_passed = True
    failed_dirs: list[str] = []

    for target_dir in target_dirs:
        rel_dir = target_dir.relative_to(stories_root).as_posix()
        md_files = sorted(
            p for p in target_dir.glob("*.md")
            if p.is_file() and p.name.lower() not in IGNORE_FILES
        )

        mbti_to_files: dict[str, list[str]] = defaultdict(list)
        file_errors: list[tuple[str, list[str]]] = []
        file_warnings: list[tuple[str, list[str]]] = []
        file_results: list[tuple[str, str | None]] = []

        for md_file in md_files:
            mbti, errors, warnings = parse_mbti_from_file(md_file)
            file_results.append((md_file.name, mbti))
            if mbti:
                mbti_to_files[mbti].append(md_file.name)
            if errors:
                file_errors.append((md_file.name, errors))
            if warnings:
                file_warnings.append((md_file.name, warnings))

        missing_types = [t for t in ALL_MBTI_TYPES if t not in mbti_to_files]
        covered_count = len(ALL_MBTI_TYPES) - len(missing_types)
        duplicate_types = {
            t: mbti_to_files[t] for t in ALL_MBTI_TYPES if len(mbti_to_files[t]) > 1
        }

        dir_passed = bool(md_files) and not file_errors and not missing_types
        status = "PASS" if dir_passed else "FAIL"
        if not dir_passed:
            all_passed = False
            failed_dirs.append(rel_dir)

        print(f"[{status}] {rel_dir}  (檔案數: {len(md_files)} | MBTI 涵蓋: {covered_count}/16)")

        if not md_files:
            print("  - [ERROR] 此目錄下沒有任何 .md 檔")

        if verbose and file_results:
            print("  [明細]")
            for fname, mbti in file_results:
                print(f"    - {fname}: {mbti if mbti else '(未取得)'}")

        for fname, errs in file_errors:
            for err in errs:
                print(f"  - [ERROR] {fname}: {err}")

        for fname, warns in file_warnings:
            for warn in warns:
                print(f"  - [WARN]  {fname}: {warn}")

        if missing_types:
            print(f"  - [MISSING] 缺少 MBTI ({len(missing_types)}): {', '.join(missing_types)}")

        if duplicate_types:
            dup_desc = ", ".join(
                f"{mbti} ({len(files)} 篇: {', '.join(files)})"
                for mbti, files in duplicate_types.items()
            )
            print(f"  - [INFO]  重複出現的 MBTI: {dup_desc}")

        print()

    print("=" * 60)
    if all_passed:
        print(f"[PASS] 全部 {len(target_dirs)} 個子目錄皆通過檢查，且均涵蓋 16 型 MBTI。")
    else:
        print(
            f"[FAIL] {len(failed_dirs)} / {len(target_dirs)} 個子目錄未通過："
            f"{', '.join(failed_dirs)}"
        )
    return all_passed


def main() -> int:
    parser = argparse.ArgumentParser(
        description="掃描 stories 底下所有子目錄的 .md 檔，驗證 mbti 欄位格式與 16 型涵蓋率。"
    )
    parser.add_argument(
        "stories_dir",
        nargs="?",
        default="stories",
        type=Path,
        help="stories 目錄路徑（預設：./stories）",
    )
    parser.add_argument(
        "-v", "--verbose",
        action="store_true",
        help="列出每個 .md 檔抓到的 MBTI 值明細",
    )
    args = parser.parse_args()

    passed = check_stories(args.stories_dir, verbose=args.verbose)
    return 0 if passed else 1


if __name__ == "__main__":
    sys.exit(main())