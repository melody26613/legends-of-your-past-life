/**
 * Builds shareable result links, text + image links, and renders an in-page
 * high-resolution PNG preview card without forcing a file download.
 */

function loadImageSafe(src) {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function wrapTextLines(ctx, text, maxWidth) {
  const chars = Array.from(text || '');
  const lines = [];
  let line = '';
  for (const ch of chars) {
    const test = line + ch;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = ch;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export function buildQuizSharePayload({
  lang,
  activeTheme,
  mbtiResult,
  mbtiDesc,
  primaryMatch,
}) {
  const baseHref = `${window.location.origin}${window.location.pathname}`;
  const pct = mbtiResult.percentages;
  const pStr = [pct.E, pct.S, pct.T, pct.J].join(',');
  const resultUrl = `${baseHref}#/quiz?type=${encodeURIComponent(mbtiResult.type)}&p=${encodeURIComponent(pStr)}&theme=${encodeURIComponent(activeTheme)}`;

  const avatarRel = primaryMatch?.story?.meta?.avatar || '';
  const imageUrl = avatarRel ? new URL(avatarRel, baseHref).href : baseHref;

  const charName = primaryMatch?.story?.meta?.name || '';
  const charTitle = primaryMatch?.story?.meta?.title || '';
  const quote = primaryMatch?.story?.meta?.quote || '';

  const text =
    lang === 'en'
      ? [
          `In "Legends of Your Past Life", my soul archetype is ${mbtiResult.type} (${mbtiDesc.title})!`,
          `Closest Historical Figure: ${charName}${charTitle ? ` — ${charTitle}` : ''}`,
          quote ? `"${quote}"` : '',
          `Result Link: ${resultUrl}`,
          `Portrait Image: ${imageUrl}`,
        ]
          .filter(Boolean)
          .join('\n')
      : [
          `我在《你的前世傳奇》測出前世原型是 ${mbtiResult.type}（${mbtiDesc.title}）！`,
          `靈魂最契合的歷史人物：【${charName}${charTitle ? ` — ${charTitle}` : ''}】`,
          quote ? `「${quote}」` : '',
          `測驗結果連結：${resultUrl}`,
          `人物圖片連結：${imageUrl}`,
        ]
          .filter(Boolean)
          .join('\n');

  return {
    text,
    resultUrl,
    imageUrl,
  };
}

export async function renderMbtiShareCardPreview({
  lang,
  themeLabel,
  mbtiResult,
  mbtiDesc,
  primaryMatch,
}) {
  const width = 1080;
  const height = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  // Background parchment gradient
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, '#f7f0df');
  bg.addColorStop(0.5, '#efe2c7');
  bg.addColorStop(1, '#e5d2af');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Subtle decorative border
  ctx.strokeStyle = '#9c7844';
  ctx.lineWidth = 4;
  ctx.strokeRect(42, 42, width - 84, height - 84);
  ctx.strokeStyle = 'rgba(156, 120, 68, 0.35)';
  ctx.lineWidth = 2;
  ctx.strokeRect(56, 56, width - 112, height - 112);

  const fontSerif = '"Noto Serif TC", "Georgia", "Times New Roman", serif';
  const fontSans = '"Noto Sans TC", "Segoe UI", system-ui, sans-serif';

  // Header
  ctx.fillStyle = '#6b2737';
  ctx.textAlign = 'center';
  ctx.font = `600 28px ${fontSans}`;
  ctx.fillText(
    lang === 'en' ? 'LEGENDS OF YOUR PAST LIFE' : '你的前世傳奇 · LEGENDS OF YOUR PAST LIFE',
    width / 2,
    120
  );

  ctx.fillStyle = '#755b3c';
  ctx.font = `500 24px ${fontSans}`;
  ctx.fillText(themeLabel, width / 2, 164);

  // Portrait circle
  const avatarImg = await loadImageSafe(primaryMatch.story.meta.avatar);
  const cx = width / 2;
  const cy = 350;
  const radius = 140;

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fillStyle = '#e7d5b5';
  ctx.fill();
  ctx.clip();

  if (avatarImg) {
    const scale = Math.max((radius * 2) / avatarImg.width, (radius * 2) / avatarImg.height);
    const dw = avatarImg.width * scale;
    const dh = avatarImg.height * scale;
    ctx.drawImage(avatarImg, cx - dw / 2, cy - dh / 2, dw, dh);
  } else {
    ctx.fillStyle = '#6b2737';
    ctx.font = `700 104px ${fontSerif}`;
    ctx.textBaseline = 'middle';
    ctx.fillText((primaryMatch.story.meta.name || '?')[0], cx, cy + 4);
  }
  ctx.restore();

  ctx.beginPath();
  ctx.arc(cx, cy, radius + 6, 0, Math.PI * 2);
  ctx.strokeStyle = '#9c7844';
  ctx.lineWidth = 4;
  ctx.stroke();

  // MBTI pill
  ctx.fillStyle = '#6b2737';
  ctx.beginPath();
  ctx.roundRect(width / 2 - 110, 524, 220, 56, 28);
  ctx.fill();

  ctx.fillStyle = '#fdf7eb';
  ctx.font = `700 32px ${fontSans}`;
  ctx.textBaseline = 'middle';
  ctx.fillText(mbtiResult.type, width / 2, 553);
  ctx.textBaseline = 'alphabetic';

  // Archetype & Character Name
  ctx.fillStyle = '#5c4328';
  ctx.font = `600 30px ${fontSans}`;
  ctx.fillText(mbtiDesc.title, width / 2, 632);

  ctx.fillStyle = '#2c1f14';
  ctx.font = `700 62px ${fontSerif}`;
  ctx.fillText(primaryMatch.story.meta.name, width / 2, 718);

  ctx.fillStyle = '#6b2737';
  ctx.font = `500 30px ${fontSerif}`;
  ctx.fillText(primaryMatch.story.meta.title || '', width / 2, 768);

  // Quote
  const quoteText = primaryMatch.story.meta.quote
    ? `「${primaryMatch.story.meta.quote}」`
    : primaryMatch.story.meta.summary || '';
  ctx.fillStyle = '#3f2e1e';
  ctx.font = `italic 28px ${fontSerif}`;
  const quoteLines = wrapTextLines(ctx, quoteText, 820).slice(0, 3);
  quoteLines.forEach((line, i) => {
    ctx.fillText(line, width / 2, 845 + i * 44);
  });

  // 4 Axis Bars
  const axisPairs = [
    ['E', 'I'],
    ['S', 'N'],
    ['T', 'F'],
    ['J', 'P'],
  ];
  const barStartY = 1010;
  const barWidth = 540;
  const barLeft = (width - barWidth) / 2;

  axisPairs.forEach(([pos, neg], idx) => {
    const y = barStartY + idx * 54;
    const posPct = mbtiResult.percentages[pos];
    const negPct = mbtiResult.percentages[neg];

    ctx.font = `700 22px ${fontSans}`;
    ctx.fillStyle = posPct >= negPct ? '#6b2737' : '#8a7356';
    ctx.textAlign = 'right';
    ctx.fillText(`${pos} ${posPct}%`, barLeft - 18, y + 16);

    ctx.fillStyle = negPct > posPct ? '#6b2737' : '#8a7356';
    ctx.textAlign = 'left';
    ctx.fillText(`${negPct}% ${neg}`, barLeft + barWidth + 18, y + 16);

    ctx.fillStyle = 'rgba(138, 115, 86, 0.22)';
    ctx.beginPath();
    ctx.roundRect(barLeft, y, barWidth, 18, 9);
    ctx.fill();

    ctx.fillStyle = '#6b2737';
    if (posPct >= negPct) {
      ctx.beginPath();
      ctx.roundRect(barLeft, y, (barWidth * posPct) / 100, 18, 9);
      ctx.fill();
    } else {
      const fillW = (barWidth * negPct) / 100;
      ctx.beginPath();
      ctx.roundRect(barLeft + barWidth - fillW, y, fillW, 18, 9);
      ctx.fill();
    }
  });

  ctx.textAlign = 'center';
  ctx.fillStyle = '#755b3c';
  ctx.font = `400 21px ${fontSans}`;
  ctx.fillText(
    lang === 'en'
      ? 'For entertainment & historical curiosity · Inspired by《玫瑰與利劍》'
      : '趣味歷史測驗・無專業心理背書 ｜ 靈感啟發自《玫瑰與利劍》',
    width / 2,
    1274
  );

  const dataUrl = canvas.toDataURL('image/png');
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  return { dataUrl, blob };
}
