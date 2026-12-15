/**
 * Parses a character story markdown file with YAML frontmatter and `## node_id` scenes.
 * Choice syntax: `- [Choice label] -> target_node_id`
 */

function stripQuotes(val) {
  const trimmed = val.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

function parseFrontmatter(rawYaml) {
  const meta = {};
  const lines = rawYaml.split(/\r?\n/);

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    const colonIdx = trimmed.indexOf(':');
    if (colonIdx === -1) continue;

    const key = trimmed.slice(0, colonIdx).trim();
    let rawVal = trimmed.slice(colonIdx + 1).trim();

    if (rawVal.startsWith('[') && rawVal.endsWith(']')) {
      const inner = rawVal.slice(1, -1).trim();
      meta[key] = inner
        ? inner.split(',').map((item) => stripQuotes(item))
        : [];
    } else if (rawVal === 'true' || rawVal === 'false') {
      meta[key] = rawVal === 'true';
    } else if (/^\d+$/.test(rawVal)) {
      meta[key] = Number(rawVal);
    } else {
      meta[key] = stripQuotes(rawVal);
    }
  }
  return meta;
}

function parseEndingDirective(line) {
  // e.g. <!-- ending: true, badge: 歷史主線, historical: false -->
  const match = line.match(/<!--\s*(.*?)\s*-->/);
  if (!match) return null;
  const content = match[1];
  const info = { isEnding: false, badge: '', isHistorical: true };
  for (const part of content.split(',')) {
    const [k, ...rest] = part.split(':');
    if (!k || rest.length === 0) continue;
    const key = k.trim().toLowerCase();
    const val = stripQuotes(rest.join(':').trim());
    if (key === 'ending') {
      info.isEnding = val === 'true';
    } else if (key === 'badge') {
      info.badge = val;
    } else if (key === 'historical') {
      info.isHistorical = val !== 'false';
    }
  }
  return info.isEnding ? info : null;
}

function isHistoryHeading(text) {
  const normalized = text.trim().toLowerCase();
  return (
    normalized === 'history' ||
    normalized.includes('塑造歷史') ||
    normalized.includes('shaped history') ||
    normalized.includes('歷史小知識') ||
    normalized.includes('historical note')
  );
}

function isReferencesHeading(text) {
  const normalized = text.trim().toLowerCase();
  return (
    normalized === 'references' ||
    normalized.includes('延伸閱讀') ||
    normalized.includes('參考') ||
    normalized.includes('further reading')
  );
}

export function parseStoryMarkdown(markdownText, storyIdFallback = '') {
  const normalized = markdownText.replace(/^\uFEFF/, '');
  const fmMatch = normalized.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);

  if (!fmMatch) {
    throw new Error('Missing YAML frontmatter delimited by ---');
  }

  const meta = parseFrontmatter(fmMatch[1]);
  if (!meta.id && storyIdFallback) {
    meta.id = storyIdFallback;
  }

  const body = fmMatch[2];
  const lines = body.split(/\r?\n/);

  const nodes = {};
  let currentNode = null;
  let sectionMode = 'body'; // 'body' | 'history' | 'references'

  const flushNode = () => {
    if (!currentNode) return;
    currentNode.paragraphs = currentNode.bodyLines
      .join('\n')
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);
    currentNode.historyNote = currentNode.historyLines
      .join('\n')
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);
    currentNode.references = currentNode.referenceLines
      .map((l) => l.replace(/^[-*]\s+/, '').trim())
      .filter(Boolean);

    delete currentNode.bodyLines;
    delete currentNode.historyLines;
    delete currentNode.referenceLines;

    if (!currentNode.isEnding && currentNode.choices.length === 0) {
      // Auto-mark dead-end without choices as ending so engine never traps player
      currentNode.isEnding = true;
    }
    nodes[currentNode.id] = currentNode;
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();

    // New scene heading: ## node_id
    const sceneMatch = rawLine.match(/^##\s+([A-Za-z0-9_-]+)\s*$/);
    if (sceneMatch) {
      flushNode();
      currentNode = {
        id: sceneMatch[1],
        title: '',
        bodyLines: [],
        historyLines: [],
        referenceLines: [],
        choices: [],
        isEnding: false,
        endingBadge: '',
        isHistorical: true,
      };
      sectionMode = 'body';
      continue;
    }

    if (!currentNode) continue;

    // Scene display title: ### Title
    const titleMatch = rawLine.match(/^###\s+(.+)$/);
    if (titleMatch && !currentNode.title) {
      currentNode.title = titleMatch[1].trim();
      continue;
    }

    // Sub-section inside ending: #### History / #### References
    const subMatch = rawLine.match(/^####\s+(.+)$/);
    if (subMatch) {
      const headingText = subMatch[1].trim();
      if (isHistoryHeading(headingText)) {
        sectionMode = 'history';
      } else if (isReferencesHeading(headingText)) {
        sectionMode = 'references';
      } else {
        sectionMode = 'body';
        currentNode.bodyLines.push(`**${headingText}**`);
      }
      continue;
    }

    // Ending HTML comment directive
    if (trimmed.startsWith('<!--')) {
      const directive = parseEndingDirective(trimmed);
      if (directive) {
        currentNode.isEnding = true;
        currentNode.endingBadge = directive.badge;
        currentNode.isHistorical = directive.isHistorical;
      }
      continue;
    }

    // Choice line: - [Choice label] -> target_id
    const choiceMatch = trimmed.match(/^[-*]\s+\[(.+?)\]\s*->\s*([A-Za-z0-9_-]+)\s*$/);
    if (choiceMatch) {
      currentNode.choices.push({
        label: choiceMatch[1].trim(),
        target: choiceMatch[2].trim(),
      });
      continue;
    }

    if (sectionMode === 'history') {
      currentNode.historyLines.push(rawLine);
    } else if (sectionMode === 'references') {
      if (trimmed) currentNode.referenceLines.push(trimmed);
    } else {
      currentNode.bodyLines.push(rawLine);
    }
  }

  flushNode();

  const endingIds = Object.values(nodes)
    .filter((n) => n.isEnding)
    .map((n) => n.id);

  // Basic integrity warnings in console for story editors
  for (const node of Object.values(nodes)) {
    for (const ch of node.choices) {
      if (!nodes[ch.target]) {
        console.warn(`[Story "${meta.id}"] Missing target node "${ch.target}" referenced in "${node.id}"`);
      }
    }
  }

  return {
    meta,
    nodes,
    endingIds,
    startNodeId: nodes.start ? 'start' : Object.keys(nodes)[0] || '',
  };
}

/**
 * Render safe inline markdown (escaped HTML + **bold**, *italic*, > blockquote, [text](url)).
 */
export function renderStoryParagraphHtml(blockText) {
  const escaped = blockText
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  const formatInline = (text) =>
    text
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.+?)\*/g, '<em>$1</em>')
      .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');

  const lines = escaped.split(/\r?\n/);
  const isQuote = lines.every((l) => l.trim().startsWith('&gt;'));
  if (isQuote) {
    const quoteBody = lines
      .map((l) => l.trim().replace(/^&gt;\s?/, ''))
      .map(formatInline)
      .join('<br>');
    return `<blockquote class="story-quote">${quoteBody}</blockquote>`;
  }

  return `<p>${lines.map(formatInline).join('<br>')}</p>`;
}
