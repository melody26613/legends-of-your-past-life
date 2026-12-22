import {
  GITHUB_REPO_URL,
  BOOK_URL,
  DEFAULT_THEME,
  DEFAULT_SKIN,
} from './config.js';
import { initAnalytics, trackEvent, trackPageView } from './analytics.js';
import { I18n } from './i18n.js';
import { parseStoryMarkdown, renderStoryParagraphHtml } from './story-parser.js';
import {
  calculateMbtiResult,
  matchCharactersByTheme,
  saveQuizResult,
  loadQuizResult,
  clearQuizResult,
} from './quiz.js';
import { StoryEngine } from './story-engine.js';
import { AmbientAudioController } from './audio.js';
import { buildQuizSharePayload, renderMbtiShareCardPreview } from './share-card.js';

const FAVICONS = {
  parchment:
    "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'><rect width='64' height='64' rx='14' fill='%236b2737'/><text x='32' y='44' font-size='34' text-anchor='middle' fill='%23f5ebd6' font-family='serif'>✦</text></svg>",
  gmail:
    "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'><rect width='64' height='64' rx='12' fill='%23ffffff' stroke='%23dadce0' stroke-width='4'/><path d='M12 20l20 15 20-15v26H12z' fill='%23ea4335'/></svg>",
  outlook:
    "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'><rect width='64' height='64' rx='12' fill='%230f6cbd'/><text x='32' y='44' font-size='34' text-anchor='middle' fill='%23ffffff' font-family='sans-serif' font-weight='bold'>O</text></svg>",
};

const SKINS = ['parchment', 'gmail', 'outlook'];

const state = {
  i18n: null,
  themes: [],
  storyIds: [],
  stories: {}, // id -> parsed story
  questionsData: null,
  activeTheme: DEFAULT_THEME,
  skin: localStorage.getItem('lpl_skin') || DEFAULT_SKIN,
  route: { name: 'home', storyId: '' },
  quiz: {
    step: 0,
    answers: [],
    result: null,
    matches: [],
    sharePreviewUrl: '',
    showShareBox: false,
  },
  engine: new StoryEngine(),
  audio: new AmbientAudioController(),
  showJourneyLog: false,
  outlookMobilePane: 'detail', // 'list' | 'detail'
  historyBackStack: [],
};

if (!SKINS.includes(state.skin)) {
  state.skin = DEFAULT_SKIN;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function showToast(message) {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const toast = document.createElement('div');
  toast.className = 'toast-item';
  toast.textContent = message;
  container.appendChild(toast);
  requestAnimationFrame(() => toast.classList.add('is-visible'));
  setTimeout(() => {
    toast.classList.remove('is-visible');
    setTimeout(() => toast.remove(), 260);
  }, 2600);
}

async function copyTextToClipboard(text) {
  // 1. use modern Clipboard API first (for HTTPS / localhost)
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // go to fallback
    }
  }

  // 2. Fallback: use textarea + execCommand('copy') (for HTTP and iOS Safari)
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.position = 'fixed';
  ta.style.top = '-9999px';
  ta.style.left = '-9999px';
  ta.style.opacity = '0';
  document.body.appendChild(ta);

  // iOS Safari need to set range
  ta.focus();
  ta.select();
  ta.setSelectionRange(0, text.length);

  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  document.body.removeChild(ta);
  return ok;
}

function resolveSiteUrl(path) {
  return new URL(path, document.baseURI).toString();
}

async function fetchJson(path) {
  const resolvedPath = resolveSiteUrl(path);
  const res = await fetch(resolvedPath);
  if (!res.ok) throw new Error(`Failed to fetch ${path}: ${res.status}`);
  return res.json();
}

async function loadStoryForLang(storyId, lang, category) {
  const tryOrder = lang === 'en' ? ['en', 'zh'] : ['zh'];
  for (const l of tryOrder) {
    try {
      const res = await fetch(resolveSiteUrl(`stories/${category}/${l}/${storyId}.md`));
      if (res.ok) {
        const text = await res.text();
        const parsed = parseStoryMarkdown(text, storyId);
        parsed.isFallbackLang = lang === 'en' && l !== 'en';
        parsed.loadedLang = l;
        return parsed;
      }
    } catch {
      // Try fallback language
    }
  }
  return null;
}

async function loadAllStories() {
  const lang = state.i18n.getLang();
  const entries = await Promise.all(
    state.storyIds.map(async ({ id, category }) => {
      const parsed = await loadStoryForLang(id, lang, category);
      return [id, parsed];
    })
  );
  const nextMap = {};
  for (const [id, parsed] of entries) {
    if (parsed) nextMap[id] = parsed;
  }
  state.stories = nextMap;
}

function parseHashRoute() {
  const fullHash = window.location.hash.replace(/^#\/?/, '');
  const [rawPath, rawQuery = ''] = fullHash.split('?');
  const params = new URLSearchParams(rawQuery);
  if (!rawPath) return { name: 'home', storyId: '', params };
  const parts = rawPath.split('/').filter(Boolean);
  if (parts[0] === 'quiz') return { name: 'quiz', storyId: '', params };
  if (parts[0] === 'stories') return { name: 'stories', storyId: '', params };
  if (parts[0] === 'about') return { name: 'about', storyId: '', params };
  if (parts[0] === 'story' && parts[1]) return { name: 'story', storyId: parts[1], params };
  return { name: 'home', storyId: '', params };
}

function navigate(hashPath) {
  if (window.location.hash === hashPath) {
    handleRouteChange();
  } else {
    window.location.hash = hashPath;
  }
}

function isStealthSkin() {
  return state.skin === 'gmail' || state.skin === 'outlook';
}

function applySkinEffects(announceMute = false) {
  document.documentElement.setAttribute('data-skin', state.skin);
  localStorage.setItem('lpl_skin', state.skin);

  const favicon = document.getElementById('dynamic-favicon');
  if (favicon) {
    favicon.href = FAVICONS[state.skin] || FAVICONS.parchment;
  }

  if (state.i18n) {
    document.title = state.i18n.t(`stealthTitles.${state.skin}`);
  }

  const stealth = isStealthSkin();
  const wasPlaying = state.audio.isPlaying();
  state.audio.setStealthMuted(stealth);

  if (announceMute && stealth && wasPlaying && state.i18n) {
    showToast(state.i18n.t('skins.stealthMutedToast'));
  }
}

function setSkin(nextSkin) {
  if (!SKINS.includes(nextSkin)) return;
  const prevStealth = isStealthSkin();
  state.skin = nextSkin;
  applySkinEffects(!prevStealth && isStealthSkin());
  trackEvent('skin_change', { skin: nextSkin });
  render();

  if (!isStealthSkin() && state.quiz.result && !state.quiz.sharePreviewUrl) {
    generateShareCardPreviewIfNeeded();
  }
}

function renderPortraitHtml(story, sizeClass = 'portrait-md') {
  const meta = story.meta;
  const initial = escapeHtml((meta.name || '?').slice(0, 1));
  if (isStealthSkin()) {
    return `<div class="stealth-avatar ${sizeClass}" aria-hidden="true">${initial}</div>`;
  }
  if (meta.avatar) {
    return `
      <div class="portrait-frame ${sizeClass}">
        <img src="${escapeHtml(resolveSiteUrl(meta.avatar))}" alt="${escapeHtml(meta.name)}" loading="lazy"
             onerror="this.style.display='none';this.nextElementSibling.style.display='flex';" />
        <div class="portrait-fallback" style="display:none;">${initial}</div>
      </div>
    `;
  }
  return `
    <div class="portrait-frame ${sizeClass}">
      <div class="portrait-fallback">${initial}</div>
    </div>
  `;
}

function renderThemeTabsHtml() {
  const t = (k, p) => state.i18n.t(k, p);
  return `
    <div class="theme-tabs" role="tablist" aria-label="${escapeHtml(t('home.themeSectionTitle'))}">
      ${state.themes
        .map((theme) => {
          const active = theme.id === state.activeTheme;
          const label = escapeHtml(state.i18n.pick(theme.label));
          const badge = !theme.enabled
            ? `<span class="tab-badge">${escapeHtml(t('home.comingSoonBadge'))}</span>`
            : '';
          return `
            <button
              type="button"
              role="tab"
              aria-selected="${active ? 'true' : 'false'}"
              class="theme-tab ${active ? 'is-active' : ''} ${!theme.enabled ? 'is-locked' : ''}"
              data-theme-id="${escapeHtml(theme.id)}"
            >
              <span>${label}</span>
              ${badge}
            </button>
          `;
        })
        .join('')}
    </div>
  `;
}

function renderStoryCardHtml(story) {
  const t = (k, p) => state.i18n.t(k, p);
  const meta = story.meta;
  const unlocked = state.engine.getUnlockedCount(meta.id);
  const totalEndings = story.endingIds.length || 1;
  const traits = Array.isArray(meta.traits) ? meta.traits.slice(0, 3) : [];

  return `
    <article class="legend-card" data-open-story="${escapeHtml(meta.id)}">
      <div class="legend-card-head">
        ${renderPortraitHtml(story, 'portrait-md')}
        <div class="legend-card-meta">
          <div class="legend-card-toprow">
            <span class="pill-mbti">${escapeHtml(meta.mbti || '')}</span>
            <span class="pill-time">${escapeHtml(meta.estimatedMinutes || 7)} ${escapeHtml(t('home.minutesUnit'))}</span>
          </div>
          <h3 class="legend-name">${escapeHtml(meta.name)}</h3>
          <p class="legend-title">${escapeHtml(meta.title || '')}</p>
        </div>
      </div>
      <p class="legend-era">${escapeHtml(meta.era || '')}</p>
      <p class="legend-summary">${escapeHtml(meta.summary || '')}</p>
      <div class="legend-traits">
        ${traits.map((tr) => `<span class="trait-chip">${escapeHtml(tr)}</span>`).join('')}
      </div>
      <div class="legend-card-foot">
        <span class="ending-progress">${escapeHtml(t('home.endingsProgress'))} ${unlocked}/${totalEndings}</span>
        <button type="button" class="btn btn-primary btn-sm" data-open-story="${escapeHtml(meta.id)}">
          ${escapeHtml(unlocked > 0 ? t('stories.continueBtn') : t('stories.playBtn'))}
        </button>
      </div>
    </article>
  `;
}

function renderHomeView() {
  const t = (k, p) => state.i18n.t(k, p);
  const activeThemeObj = state.themes.find((th) => th.id === state.activeTheme);
  const themeDesc = activeThemeObj ? state.i18n.pick(activeThemeObj.description) : '';
  const themeStories = Object.values(state.stories).filter(
    (s) => s.meta.theme === state.activeTheme
  );

  const stealthHeader = isStealthSkin()
    ? `
      <div class="mail-thread-header">
        <div class="mail-subject">${escapeHtml(t('stealth.homeSubject'))}</div>
        <div class="mail-meta-row">
          <span><strong>${escapeHtml(t('stealth.fromLabel'))}</strong>Historical Research Desk &lt;archive@company.com&gt;</span>
          <span class="mail-date">Today, 09:30</span>
        </div>
        <div class="mail-to">${escapeHtml(t('stealth.toLabel'))}</div>
      </div>
    `
    : '';

  return `
    ${stealthHeader}
    <section class="hero-panel">
      <div class="hero-copy">
        <p class="hero-eyebrow">${escapeHtml(t('home.eyebrow'))}</p>
        <h1 class="hero-title">${escapeHtml(t('home.heroTitle'))}</h1>
        <p class="hero-desc">${escapeHtml(t('home.heroDesc'))}</p>
        <div class="hero-theme-picker">
          <div class="hero-theme-row">
            <span class="hero-theme-label">${escapeHtml(t('home.themePickerLabel'))}</span>
            ${renderThemeTabsHtml()}
          </div>
          ${themeDesc ? `<p class="theme-active-desc">${escapeHtml(themeDesc)}</p>` : ''}
        </div>
        <div class="hero-actions">
          <button type="button" class="btn btn-primary btn-lg" data-nav="#/quiz">
            <span class="btn-main-text">${escapeHtml(t('home.ctaQuiz'))}</span>
            <span class="btn-sub-text">${escapeHtml(t('home.ctaQuizSub'))}</span>
          </button>
          <button type="button" class="btn btn-secondary btn-lg" data-nav="#/stories">
            <span class="btn-main-text">${escapeHtml(t('home.ctaStories'))}</span>
            <span class="btn-sub-text">${escapeHtml(t('home.ctaStoriesSub'))}</span>
          </button>
        </div>
      </div>
      ${
        !isStealthSkin() && themeStories.length
          ? `<div class="hero-visual" aria-label="${escapeHtml(t('home.featuredTitle'))}">
              ${themeStories
                .slice(0, 3)
                .map(
                  (story, index) => `
                    <div class="hero-portrait-card hero-portrait-card-${index + 1}">
                      ${renderPortraitHtml(story, 'portrait-md')}
                      <div>
                        <strong>${escapeHtml(story.meta.name)}</strong>
                        <span>${escapeHtml(story.meta.era || '')}</span>
                      </div>
                    </div>
                  `
                )
                .join('')}
            </div>`
          : ''
      }
    </section>

    <section class="featured-section">
      <div class="section-head">
        <h2>${escapeHtml(t('home.featuredTitle'))}</h2>
        <button type="button" class="btn-link" data-nav="#/stories">${escapeHtml(t('home.featuredMore'))}</button>
      </div>
      <div class="legend-grid">
        ${themeStories.map(renderStoryCardHtml).join('')}
      </div>
    </section>
  `;
}

function renderStoriesView() {
  const t = (k, p) => state.i18n.t(k, p);
  const themeStories = Object.values(state.stories).filter(
    (s) => s.meta.theme === state.activeTheme
  );

  return `
    <section class="page-header">
      <h1>${escapeHtml(t('stories.title'))}</h1>
      <p class="page-sub">${escapeHtml(t('stories.subtitle'))}</p>
      ${renderThemeTabsHtml()}
    </section>
    <section class="legend-grid">
      ${
        themeStories.length > 0
          ? themeStories.map(renderStoryCardHtml).join('')
          : `<div class="empty-box">${escapeHtml(t('stories.emptyTheme'))}</div>`
      }
    </section>
  `;
}

function renderQuizView() {
  const t = (k, p) => state.i18n.t(k, p);
  const lang = state.i18n.getLang();
  const questions = state.questionsData.questions;

  if (state.quiz.result) {
    return renderQuizResultView();
  }

  const step = state.quiz.step;
  const q = questions[step];
  const localized = q[lang] || q.zh;
  const pct = Math.round(((step + 1) / questions.length) * 100);
  const selected = state.quiz.answers[step];

  const stealthHeader = isStealthSkin()
    ? `
      <div class="mail-thread-header">
        <div class="mail-subject">${escapeHtml(t('stealth.quizSubject'))}</div>
        <div class="mail-meta-row">
          <span><strong>${escapeHtml(t('stealth.fromLabel'))}</strong>People Analytics &lt;survey@company.com&gt;</span>
          <span class="mail-date">${escapeHtml(t('quiz.progress', { current: step + 1, total: questions.length }))}</span>
        </div>
      </div>
    `
    : '';

  return `
    ${stealthHeader}
    <section class="quiz-container">
      <div class="quiz-header">
        <h1>${escapeHtml(t('quiz.title'))}</h1>
        <p class="quiz-subtitle">${escapeHtml(t('quiz.subtitle'))}</p>
        <div class="disclaimer-banner">${escapeHtml(t('quiz.disclaimer'))}</div>
      </div>

      <div class="quiz-progress-wrap">
        <div class="quiz-progress-meta">
          <span>${escapeHtml(t('quiz.progress', { current: step + 1, total: questions.length }))}</span>
          <span>${pct}%</span>
        </div>
        <div class="progress-bar">
          <div class="progress-fill" style="width:${pct}%"></div>
        </div>
      </div>

      <div class="quiz-card">
        <p class="quiz-context">${escapeHtml(localized.context)}</p>
        <h2 class="quiz-prompt">${escapeHtml(localized.prompt)}</h2>

        <div class="quiz-options" data-step="${step}">
          <button type="button" id="quiz-q${step}-a" class="quiz-option ${selected === 'a' ? 'is-selected' : ''}" data-quiz-choice="a">
            <span class="option-key">A</span>
            <span class="option-text">${escapeHtml(localized.a)}</span>
          </button>
          <button type="button" id="quiz-q${step}-b" class="quiz-option ${selected === 'b' ? 'is-selected' : ''}" data-quiz-choice="b">
            <span class="option-key">B</span>
            <span class="option-text">${escapeHtml(localized.b)}</span>
          </button>
        </div>

        <div class="quiz-nav-row">
          <button type="button" class="btn btn-secondary btn-sm" id="quiz-prev-btn" ${step === 0 ? 'disabled' : ''}>
            ${escapeHtml(t('quiz.prevBtn'))}
          </button>
          <button type="button" class="btn-link" id="quiz-restart-btn">
            ${escapeHtml(t('quiz.restartBtn'))}
          </button>
        </div>
      </div>
    </section>
  `;
}

function renderQuizResultView() {
  const t = (k, p) => state.i18n.t(k, p);
  const lang = state.i18n.getLang();
  const res = state.quiz.result;
  const matches = state.quiz.matches;
  const themeObj = state.themes.find((th) => th.id === state.activeTheme);
  const themeLabel = themeObj ? state.i18n.pick(themeObj.label) : '';
  const descObj = state.questionsData.mbtiDescriptions[res.type]?.[lang] || {
    title: res.type,
    desc: '',
  };

  const axisPairs = [
    ['E', 'I'],
    ['S', 'N'],
    ['T', 'F'],
    ['J', 'P'],
  ];
  const dimLabels = t('quiz.resultDimensionLabels');
  const stealth = isStealthSkin();

  const sharePayload = buildQuizSharePayload({
    translate: (key, params) => state.i18n.t(key, params),
    mbtiResult: res,
    mbtiDesc: descObj,
    primaryMatch: matches[0],
  });

  // 非隱私模式直接顯示圖卡；隱私模式需按按鈕產生 sharePreviewUrl 後才顯示
  const shouldShowCard = !stealth || Boolean(state.quiz.sharePreviewUrl);
  const cardPreviewHtml = shouldShowCard
    ? `
      <div class="share-preview-box">
        ${
          state.quiz.sharePreviewUrl
            ? `<div class="share-card-img-wrap"><img src="${state.quiz.sharePreviewUrl}" alt="Result Share Card" class="share-card-preview-img" /></div>`
            : `<p class="share-card-loading">正在產生圖卡預覽…</p>`
        }
        ${
          state.quiz.showShareBox
            ? `<textarea class="share-text-preview" readonly rows="4">${escapeHtml(sharePayload.text)}</textarea>`
            : ''
        }
      </div>
    `
    : state.quiz.showShareBox
      ? `
      <div class="share-preview-box">
        <textarea class="share-text-preview" readonly rows="4">${escapeHtml(sharePayload.text)}</textarea>
      </div>
    `
      : '';

  return `
    <section class="result-container">
      <div class="result-summary-card">
        <p class="result-eyebrow">${escapeHtml(t('quiz.resultEyebrow', { theme: themeLabel }))}</p>
        <div class="result-type-row">
          <span class="result-mbti-badge">${escapeHtml(res.type)}</span>
          <div>
            <p class="result-type-label">${escapeHtml(t('quiz.resultYourType'))}</p>
            <h1 class="result-archetype-title">${escapeHtml(descObj.title)}</h1>
          </div>
        </div>
        <p class="result-archetype-desc">${escapeHtml(descObj.desc)}</p>

        <div class="axis-bars">
          ${axisPairs
            .map(([pos, neg]) => {
              const posPct = res.percentages[pos];
              const negPct = res.percentages[neg];
              const dominant = posPct >= negPct ? pos : neg;
              return `
                <div class="axis-row">
                  <span class="axis-label ${dominant === pos ? 'is-dom' : ''}">${escapeHtml(dimLabels[pos])} ${posPct}%</span>
                  <div class="axis-track">
                    <div class="axis-fill axis-fill-left ${dominant === pos ? 'is-dom' : ''}" style="width:${posPct / 2}%"></div>
                    <div class="axis-fill axis-fill-right ${dominant === neg ? 'is-dom' : ''}" style="width:${negPct / 2}%"></div>
                    <span class="axis-center-line" aria-hidden="true"></span>
                  </div>
                  <span class="axis-label right ${dominant === neg ? 'is-dom' : ''}">${negPct}% ${escapeHtml(dimLabels[neg])}</span>
                </div>
              `;
            })
            .join('')}
        </div>

        <div class="share-actions">
          <button type="button" class="btn btn-primary" id="copy-share-all-btn">
            ${escapeHtml(t('quiz.shareCopyAllBtn'))}
          </button>
          ${
            stealth && !state.quiz.sharePreviewUrl
              ? `
                <button type="button" class="btn btn-secondary" id="preview-share-card-btn">
                  ${escapeHtml(t('quiz.shareNativeBtn'))}
                </button>
              `
              : ''
          }
        </div>
        ${cardPreviewHtml}
        <p class="disclaimer-inline">${escapeHtml(t('quiz.disclaimer'))}</p>
      </div>

      <div class="matched-section">
        <div class="result-matched-head">
          <h2>${escapeHtml(t('quiz.resultMatchedTitle'))}</h2>
          <div class="result-theme-switcher">
            <span class="result-theme-label">${escapeHtml(t('home.themePickerLabel'))}</span>
            ${renderThemeTabsHtml()}
          </div>
        </div>
        <div class="matched-grid">
          ${matches
            .map(({ story, matchKind }) => {
              const meta = story.meta;
              const badgeText =
                matchKind === 'exact' ? t('quiz.resultExactMatch') : t('quiz.resultCloseMatch');
              return `
                <article class="matched-card">
                  <div class="matched-card-top">
                    ${renderPortraitHtml(story, 'portrait-lg')}
                    <div class="matched-info">
                      <div class="matched-badges">
                        <span class="match-tag is-${matchKind}">${escapeHtml(badgeText)}</span>
                        <span class="pill-mbti">${escapeHtml(meta.mbti)}</span>
                      </div>
                      <h3>${escapeHtml(meta.name)}</h3>
                      <p class="legend-title">${escapeHtml(meta.title || '')}</p>
                      <p class="legend-era">${escapeHtml(meta.era || '')}</p>
                    </div>
                  </div>
                  ${
                    meta.quote
                      ? `<blockquote class="matched-quote">「${escapeHtml(meta.quote)}」</blockquote>`
                      : ''
                  }
                  <p class="legend-summary">${escapeHtml(meta.summary || '')}</p>
                  <button type="button" class="btn btn-primary btn-block" data-open-story="${escapeHtml(meta.id)}">
                    ${escapeHtml(t('quiz.playStoryBtn'))}
                  </button>
                </article>
              `;
            })
            .join('')}
        </div>
      </div>

      <div class="result-footer-actions">
        <button type="button" class="btn btn-secondary" id="retake-quiz-btn">${escapeHtml(t('quiz.retakeBtn'))}</button>
        <button type="button" class="btn-link" data-nav="#/stories">${escapeHtml(t('quiz.browseAllBtn'))}</button>
      </div>
    </section>
  `;
}

async function generateShareCardPreviewIfNeeded(force = false) {
  const res = state.quiz.result;
  const primaryMatch = state.quiz.matches[0];
  if (!res || !primaryMatch) return;
  if (!force && (isStealthSkin() || state.quiz.sharePreviewUrl)) return;

  const lang = state.i18n.getLang();
  const themeObj = state.themes.find((th) => th.id === state.activeTheme);
  const themeLabel = themeObj ? state.i18n.pick(themeObj.label) : '';
  const mbtiDesc = state.questionsData.mbtiDescriptions[res.type]?.[lang] || {
    title: res.type,
  };

  try {
    const { dataUrl, blob } = await renderMbtiShareCardPreview({
      translate: (key, params) => state.i18n.t(key, params),
      themeLabel,
      mbtiResult: res,
      mbtiDesc,
      primaryMatch,
    });
    state.quiz.sharePreviewUrl = dataUrl;
    render();
    return { dataUrl, blob };
  } catch (err) {
    console.error(err);
    return null;
  }
}

function renderStoryReaderView() {
  const t = (k, p) => state.i18n.t(k, p);
  const story = state.engine.story;
  const node = state.engine.getCurrentNode();

  if (!story || !node) {
    return `
      <div class="empty-box">
        <p>${escapeHtml(t('reader.parseError'))}</p>
        <button type="button" class="btn btn-primary" data-nav="#/stories">${escapeHtml(t('reader.backToList'))}</button>
      </div>
    `;
  }

  const meta = story.meta;
  const stepNum = state.engine.history.length;
  const unlocked = state.engine.getUnlockedCount(meta.id);
  const totalEndings = story.endingIds.length || 1;

  const stealthHeader = isStealthSkin()
    ? `
      <div class="mail-thread-header">
        <div class="mail-subject">${escapeHtml(t('stealth.storySubjectPrefix') + meta.name + ' — ' + (node.title || meta.title || ''))}</div>
        <div class="mail-meta-row">
          <span><strong>${escapeHtml(t('stealth.fromLabel'))}</strong>${escapeHtml(meta.name)} &lt;case-${escapeHtml(meta.id)}@archive.org&gt;</span>
          <span class="mail-date">${escapeHtml(t('reader.stepCount', { n: stepNum }))}</span>
        </div>
        <div class="mail-attachment-note">${escapeHtml(t('stealth.attachmentHidden'))}</div>
      </div>
    `
    : '';

  const fallbackBanner = story.isFallbackLang
    ? `<div class="notice-banner">${escapeHtml(t('reader.fallbackNotice'))}</div>`
    : '';

  const journeyDrawer = state.showJourneyLog
    ? `
      <aside class="journey-drawer">
        <h4>${escapeHtml(t('reader.historyToggle'))}</h4>
        <ol>
          ${state.engine.history
            .map((h) => {
              const nObj = story.nodes[h.nodeId];
              const choiceHtml = h.choiceLabel
                ? `<span class="journey-choice">↳ ${escapeHtml(h.choiceLabel)}</span>`
                : '';
              return `<li>${choiceHtml}<strong>${escapeHtml(nObj?.title || h.nodeId)}</strong></li>`;
            })
            .join('')}
        </ol>
      </aside>
    `
    : '';

  const nonHistoricalBadgeHtml =
    node.isHistorical === false
      ? `<span class="non-historical-badge">${escapeHtml(t('reader.nonHistoricalBadge'))}</span>`
      : '';

  const nonHistoricalNoticeHtml =
    node.isHistorical === false
      ? `<div class="non-historical-notice">${escapeHtml(t('reader.nonHistoricalNotice'))}</div>`
      : '';

  const choicesOrEnding = node.isEnding
    ? `
      <div class="ending-panel ${node.isHistorical === false ? 'is-non-historical' : ''}">
        <div class="ending-header">
          <div class="ending-badges-group">
            <span class="ending-badge">${escapeHtml(node.endingBadge || t('reader.endingLabel'))}</span>
            ${nonHistoricalBadgeHtml}
          </div>
          <span class="ending-unlock-note">${escapeHtml(t('reader.unlockCount', { unlocked, total: totalEndings }))}</span>
        </div>
        ${nonHistoricalNoticeHtml}

        ${
          node.historyNote && node.historyNote.length > 0
            ? `
          <div class="history-echo-box">
            <h3>${escapeHtml(t('reader.historyNoteTitle'))}</h3>
            ${node.historyNote.map(renderStoryParagraphHtml).join('')}
          </div>
        `
            : ''
        }

        ${
          node.references && node.references.length > 0
            ? `
          <div class="references-box">
            <h4>${escapeHtml(t('reader.referencesTitle'))}</h4>
            <ul>
              ${node.references.map((r) => `<li>${renderStoryParagraphHtml(r)}</li>`).join('')}
            </ul>
          </div>
        `
            : ''
        }

        <div class="ending-actions">
          <button type="button" class="btn btn-primary" id="story-replay-btn">
            ${escapeHtml(t('reader.replayForOtherEndings'))}
          </button>
          <button type="button" class="btn btn-secondary" data-nav="#/stories">
            ${escapeHtml(t('reader.backToList'))}
          </button>
          <button type="button" class="btn-link" data-nav="#/quiz">
            ${escapeHtml(t('reader.goQuiz'))}
          </button>
        </div>
      </div>
    `
    : `
      <div class="choices-panel">
        ${isStealthSkin() ? `<p class="stealth-reply-hint">${escapeHtml(t('stealth.replyHint'))}</p>` : ''}
        <div class="choices-list">
          ${node.choices
            .map(
              (ch, idx) => `
            <button type="button" class="choice-btn" data-story-choice="${idx}">
              <span>${escapeHtml(ch.label)}</span>
            </button>
          `
            )
            .join('')}
        </div>
      </div>
    `;

  return `
    ${stealthHeader}
    <article class="reader-container">
      <div class="reader-topbar">
        <button type="button" class="btn-link" data-nav="#/stories">${escapeHtml(t('reader.backToList'))}</button>
        <div class="reader-controls">
          <span class="reader-step-badge">${escapeHtml(t('reader.stepCount', { n: stepNum }))}</span>
          <button type="button" class="btn-link" id="toggle-journey-btn">${escapeHtml(t('reader.historyToggle'))}</button>
          <button type="button" class="btn-link" id="story-restart-btn">${escapeHtml(t('reader.restartStory'))}</button>
        </div>
      </div>

      ${fallbackBanner}

      <header class="reader-character-banner">
        ${renderPortraitHtml(story, 'portrait-sm')}
        <div>
          <span class="reader-char-name">${escapeHtml(meta.name)}</span>
          <span class="reader-char-era">${escapeHtml(meta.era || '')}</span>
        </div>
      </header>

      ${journeyDrawer}

      <div class="story-scene" key="${escapeHtml(node.id)}">
        ${node.title ? `<h1 class="scene-title">${escapeHtml(node.title)}</h1>` : ''}
        <div class="scene-prose">
          ${node.paragraphs.map(renderStoryParagraphHtml).join('')}
        </div>
      </div>

      ${choicesOrEnding}
    </article>
  `;
}

function renderAboutView() {
  const t = (k, p) => state.i18n.t(k, p);
  return `
    <section class="about-container">
      <h1>${escapeHtml(t('about.title'))}</h1>

      <div class="about-card">
        <h2>${escapeHtml(t('about.inspirationTitle'))}</h2>
        <p>${escapeHtml(t('about.inspirationText'))}</p>
        <p>
          <a class="btn btn-primary" href="${BOOK_URL}" target="_blank" rel="noopener noreferrer">
            ${escapeHtml(t('about.bookLinkText'))}
          </a>
        </p>
      </div>

      <div class="about-card">
        <h2>${escapeHtml(t('about.disclaimerTitle'))}</h2>
        <p>${escapeHtml(t('about.disclaimerText'))}</p>
      </div>

      <div class="about-card">
        <h2>${escapeHtml(t('about.contributeTitle'))}</h2>
        <p>${escapeHtml(t('about.contributeText'))}</p>
        <p>
          <a class="btn btn-secondary" href="${GITHUB_REPO_URL}" target="_blank" rel="noopener noreferrer">
            ${escapeHtml(t('about.githubLinkText'))}
          </a>
        </p>
      </div>
    </section>
  `;
}

function renderActiveMainView() {
  switch (state.route.name) {
    case 'quiz':
      return renderQuizView();
    case 'stories':
      return renderStoriesView();
    case 'story':
      return renderStoryReaderView();
    case 'about':
      return renderAboutView();
    case 'home':
    default:
      return renderHomeView();
  }
}

function renderToolbarControlsHtml() {
  const t = (k, p) => state.i18n.t(k, p);
  const stealth = isStealthSkin();
  const audioPlaying = state.audio.isPlaying();

  return `
    <div class="toolbar-controls">
      <div class="skin-switcher" title="${escapeHtml(t('skins.stealthHint'))}">
        ${SKINS.map(
          (sk) => `
          <button type="button" class="skin-btn ${state.skin === sk ? 'is-active' : ''}" data-set-skin="${sk}">
            ${escapeHtml(t(`skins.${sk}`))}
          </button>
        `
        ).join('')}
      </div>
      <button
        type="button"
        id="audio-toggle-btn"
        class="control-pill ${audioPlaying ? 'is-playing' : ''} ${stealth ? 'is-disabled' : ''}"
        title="${escapeHtml(stealth ? t('audio.mutedByStealth') : '')}"
      >
        <span>${escapeHtml(stealth ? t('audio.mutedByStealth') : audioPlaying ? t('audio.on') : t('audio.off'))}</span>
      </button>
      <button type="button" id="lang-toggle-btn" class="control-pill" title="${escapeHtml(t('lang.label'))}">
        ${escapeHtml(t('lang.toggle'))}
      </button>
    </div>
  `;
}

function renderParchmentShell(mainHtml) {
  const t = (k, p) => state.i18n.t(k, p);
  const r = state.route.name;

  return `
    <div class="parchment-shell">
      <header class="site-header">
        <div class="header-inner">
          <a href="#/" class="brand-link" data-nav="#/">
            <span class="brand-crest" aria-hidden="true">✦</span>
            <span class="brand-text">
              <strong>${escapeHtml(t('siteTitle'))}</strong>
              <small>${escapeHtml(t('siteSubtitle'))}</small>
            </span>
          </a>

          <nav class="main-nav" aria-label="Primary">
            <button type="button" class="nav-btn ${r === 'home' ? 'is-active' : ''}" data-nav="#/">${escapeHtml(t('nav.home'))}</button>
            <button type="button" class="nav-btn ${r === 'quiz' ? 'is-active' : ''}" data-nav="#/quiz">${escapeHtml(t('nav.quiz'))}</button>
            <button type="button" class="nav-btn ${r === 'stories' || r === 'story' ? 'is-active' : ''}" data-nav="#/stories">${escapeHtml(t('nav.stories'))}</button>
            <button type="button" class="nav-btn ${r === 'about' ? 'is-active' : ''}" data-nav="#/about">${escapeHtml(t('nav.about'))}</button>
          </nav>

          ${renderToolbarControlsHtml()}
        </div>
      </header>

      <main class="main-content">${mainHtml}</main>

      <footer class="site-footer">
        <p>
          ${escapeHtml(t('footer.inspiredBy'))} ·
          <a href="${BOOK_URL}" target="_blank" rel="noopener noreferrer">${escapeHtml(t('footer.bookLink'))}</a>
          · <a href="${GITHUB_REPO_URL}" target="_blank" rel="noopener noreferrer">${escapeHtml(t('footer.githubLink'))}</a>
          · ${escapeHtml(t('footer.disclaimerShort'))}
        </p>
      </footer>
    </div>
  `;
}

function renderStealthSidebarItemsHtml() {
  const t = (k, p) => state.i18n.t(k, p);
  const r = state.route.name;
  const count = Object.values(state.stories).filter((s) => s.meta.theme === state.activeTheme).length;

  return `
    <button type="button" class="mail-compose-btn" data-nav="#/quiz">${escapeHtml(t('stealth.compose'))}</button>
    <ul class="mail-folders">
      <li>
        <button type="button" class="mail-folder-btn ${r === 'home' ? 'is-active' : ''}" data-nav="#/">
          <span>${escapeHtml(t('stealth.inbox'))}</span>
          <span class="folder-count">${count}</span>
        </button>
      </li>
      <li>
        <button type="button" class="mail-folder-btn ${r === 'quiz' ? 'is-active' : ''}" data-nav="#/quiz">
          <span>${escapeHtml(t('stealth.starred'))}</span>
        </button>
      </li>
      <li>
        <button type="button" class="mail-folder-btn ${r === 'stories' || r === 'story' ? 'is-active' : ''}" data-nav="#/stories">
          <span>${escapeHtml(t('stealth.archive'))}</span>
        </button>
      </li>
      <li>
        <button type="button" class="mail-folder-btn ${r === 'about' ? 'is-active' : ''}" data-nav="#/about">
          <span>${escapeHtml(t('stealth.drafts'))}</span>
        </button>
      </li>
    </ul>
  `;
}

function renderOutlookMessageListHtml() {
  const t = (k, p) => state.i18n.t(k, p);
  const themeStories = Object.values(state.stories).filter(
    (s) => s.meta.theme === state.activeTheme
  );

  return `
    <div class="outlook-list-head">${escapeHtml(t('stealth.mailListTitle'))}</div>
    <div class="outlook-items">
      <button type="button" class="outlook-msg-item ${state.route.name === 'home' ? 'is-active' : ''}" data-nav="#/">
        <div class="msg-sender">Research Desk</div>
        <div class="msg-subject">${escapeHtml(t('stealth.homeSubject'))}</div>
        <div class="msg-snippet">${escapeHtml(t('home.heroDesc').slice(0, 56))}…</div>
      </button>
      <button type="button" class="outlook-msg-item ${state.route.name === 'quiz' ? 'is-active' : ''}" data-nav="#/quiz">
        <div class="msg-sender">People Analytics</div>
        <div class="msg-subject">${escapeHtml(t('stealth.quizSubject'))}</div>
        <div class="msg-snippet">${escapeHtml(t('quiz.subtitle').slice(0, 56))}…</div>
      </button>
      ${themeStories
        .map((st) => {
          const active = state.route.name === 'story' && state.route.storyId === st.meta.id;
          return `
            <button type="button" class="outlook-msg-item ${active ? 'is-active' : ''}" data-open-story="${escapeHtml(st.meta.id)}">
              <div class="msg-sender">${escapeHtml(st.meta.name)}</div>
              <div class="msg-subject">[${escapeHtml(st.meta.mbti)}] ${escapeHtml(st.meta.title || st.meta.name)}</div>
              <div class="msg-snippet">${escapeHtml((st.meta.summary || '').slice(0, 58))}…</div>
            </button>
          `;
        })
        .join('')}
    </div>
  `;
}

function renderGmailShell(mainHtml) {
  const t = (k, p) => state.i18n.t(k, p);
  return `
    <div class="gmail-shell">
      <header class="gmail-topbar">
        <div class="gmail-brand" data-nav="#/">
          <span class="gmail-logo">M</span>
          <span class="gmail-wordmark">Mail</span>
        </div>
        <div class="gmail-search">
          <span>🔍</span>
          <input type="text" readonly value="${escapeHtml(t('stealth.searchPlaceholder'))}" aria-label="Search" />
        </div>
        ${renderToolbarControlsHtml()}
      </header>
      <div class="gmail-body">
        <aside class="gmail-sidebar">
          ${renderStealthSidebarItemsHtml()}
        </aside>
        <main class="gmail-main">
          <div class="gmail-toolbar-row">
            <button type="button" class="mail-action-chip" data-nav="#/">${escapeHtml(t('nav.home'))}</button>
            <button type="button" class="mail-action-chip" data-nav="#/quiz">${escapeHtml(t('nav.quiz'))}</button>
            <button type="button" class="mail-action-chip" data-nav="#/stories">${escapeHtml(t('nav.stories'))}</button>
            <button type="button" class="mail-action-chip" data-nav="#/about">${escapeHtml(t('nav.about'))}</button>
          </div>
          <div class="gmail-paper">${mainHtml}</div>
        </main>
      </div>
    </div>
  `;
}

function renderOutlookShell(mainHtml) {
  const t = (k, p) => state.i18n.t(k, p);
  const paneClass = state.outlookMobilePane === 'list' ? 'mobile-show-list' : 'mobile-show-detail';

  return `
    <div class="outlook-shell ${paneClass}">
      <header class="outlook-topbar">
        <div class="outlook-brand" data-nav="#/">
          <span class="outlook-grid-icon">⊞</span>
          <strong>Outlook</strong>
        </div>
        <div class="outlook-search">
          <span>🔍</span>
          <span>${escapeHtml(t('stealth.searchPlaceholder'))}</span>
        </div>
        ${renderToolbarControlsHtml()}
      </header>
      <div class="outlook-body">
        <aside class="outlook-folders">
          ${renderStealthSidebarItemsHtml()}
        </aside>
        <section class="outlook-list-pane">
          ${renderOutlookMessageListHtml()}
        </section>
        <main class="outlook-reading-pane">
          <div class="outlook-mobile-bar">
            <button type="button" class="btn-link" id="outlook-back-list-btn">${escapeHtml(t('stealth.mobileBackInbox'))}</button>
          </div>
          <div class="outlook-paper">${mainHtml}</div>
        </main>
      </div>
    </div>
  `;
}

function render() {
  const root = document.getElementById('app');
  if (!root) return;

  const mainHtml = renderActiveMainView();

  if (state.skin === 'gmail') {
    root.innerHTML = renderGmailShell(mainHtml);
  } else if (state.skin === 'outlook') {
    root.innerHTML = renderOutlookShell(mainHtml);
  } else {
    root.innerHTML = renderParchmentShell(mainHtml);
  }

  bindEvents();
}

function bindEvents() {
  const root = document.getElementById('app');
  if (!root) return;

  root.querySelectorAll('[data-nav]').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.preventDefault();
      state.outlookMobilePane = 'detail';
      navigate(el.getAttribute('data-nav'));
    });
  });

  root.querySelectorAll('[data-set-skin]').forEach((el) => {
    el.addEventListener('click', () => {
      setSkin(el.getAttribute('data-set-skin'));
    });
  });

  root.querySelectorAll('[data-theme-id]').forEach((el) => {
    el.addEventListener('click', () => {
      const id = el.getAttribute('data-theme-id');
      const theme = state.themes.find((th) => th.id === id);
      if (!theme) return;
      if (!theme.enabled) {
        showToast(state.i18n.pick(theme.comingSoonText));
        return;
      }
      state.activeTheme = id;
      if (state.quiz.result) {
        state.quiz.matches = matchCharactersByTheme(
          state.quiz.result,
          state.stories,
          state.activeTheme
        );
        state.quiz.sharePreviewUrl = '';
        if (!isStealthSkin()) {
          generateShareCardPreviewIfNeeded();
        }
      }
      render();
    });
  });

  root.querySelectorAll('[data-open-story]').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = el.getAttribute('data-open-story');
      state.outlookMobilePane = 'detail';
      navigate(`#/story/${id}`);
    });
  });

  const audioBtn = document.getElementById('audio-toggle-btn');
  if (audioBtn) {
    audioBtn.addEventListener('click', () => {
      if (isStealthSkin()) {
        showToast(state.i18n.t('audio.mutedByStealth'));
        return;
      }
      state.audio.toggleUserAudio();
      render();
    });
  }

  const langBtn = document.getElementById('lang-toggle-btn');
  if (langBtn) {
    langBtn.addEventListener('click', async () => {
      const nextLang = state.i18n.toggleLang();
      trackEvent('lang_change', { lang: nextLang });
      await loadAllStories();
      if (state.route.name === 'story' && state.route.storyId && state.stories[state.route.storyId]) {
        const curNodeId = state.engine.currentNodeId;
        const prevHistory = [...state.engine.history];
        const nextStory = state.stories[state.route.storyId];
        state.engine.startStory(nextStory);
        if (curNodeId && nextStory.nodes[curNodeId]) {
          state.engine.currentNodeId = curNodeId;
          state.engine.history = prevHistory;
        }
      }
      if (state.quiz.result) {
        state.quiz.matches = matchCharactersByTheme(
          state.quiz.result,
          state.stories,
          state.activeTheme
        );
      }
      document.title = state.i18n.t(`stealthTitles.${state.skin}`);
      render();
      if (nextLang) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    });
  }

  const outlookBackBtn = document.getElementById('outlook-back-list-btn');
  if (outlookBackBtn) {
    outlookBackBtn.addEventListener('click', () => {
      state.outlookMobilePane = 'list';
      render();
    });
  }

  // Quiz interactions
  root.querySelectorAll('[data-quiz-choice]').forEach((el) => {
    el.addEventListener('click', () => {
      el.blur();
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      const choice = el.getAttribute('data-quiz-choice');
      const questions = state.questionsData.questions;
      state.quiz.answers[state.quiz.step] = choice;

      if (state.quiz.step < questions.length - 1) {
        state.quiz.step += 1;
      } else {
        const res = calculateMbtiResult(questions, state.quiz.answers);
        state.quiz.result = res;
        saveQuizResult(res);
        trackEvent('quiz_complete', {
          mbti_type: res.type,
          theme: state.activeTheme,
          skin: state.skin,
        });
        state.quiz.matches = matchCharactersByTheme(
          res,
          state.stories,
          state.activeTheme
        );
        state.quiz.sharePreviewUrl = '';
        generateShareCardPreviewIfNeeded();
      }
      render();
      if (document.activeElement instanceof HTMLElement && document.activeElement.closest('.quiz-options')) {
        document.activeElement.blur();
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });

  const prevBtn = document.getElementById('quiz-prev-btn');
  if (prevBtn) {
    prevBtn.addEventListener('click', () => {
      if (state.quiz.step > 0) {
        prevBtn.blur();
        state.quiz.step -= 1;
        render();
        if (document.activeElement instanceof HTMLElement && document.activeElement.closest('.quiz-options')) {
          document.activeElement.blur();
        }
      }
    });
  }

  const resetQuiz = () => {
    clearQuizResult();
    state.quiz = {
      step: 0,
      answers: [],
      result: null,
      matches: [],
      sharePreviewUrl: '',
      showShareBox: false,
    };
    if (window.location.hash.includes('?')) {
      window.location.hash = '#/quiz';
      return;
    }
    render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const restartBtn = document.getElementById('quiz-restart-btn');
  if (restartBtn) restartBtn.addEventListener('click', resetQuiz);
  const retakeBtn = document.getElementById('retake-quiz-btn');
  if (retakeBtn) retakeBtn.addEventListener('click', resetQuiz);

  // Share buttons (text only, no links)
  const getShareContext = () => {
    const lang = state.i18n.getLang();
    const res = state.quiz.result;
    const primaryMatch = state.quiz.matches[0];
    if (!res || !primaryMatch) return null;
    const themeObj = state.themes.find((th) => th.id === state.activeTheme);
    const themeLabel = themeObj ? state.i18n.pick(themeObj.label) : '';
    const mbtiDesc = state.questionsData.mbtiDescriptions[res.type]?.[lang] || {
      title: res.type,
    };
    const payload = buildQuizSharePayload({
      translate: (key, params) => state.i18n.t(key, params),
      mbtiResult: res,
      mbtiDesc,
      primaryMatch,
    });
    return { lang, res, primaryMatch, themeLabel, mbtiDesc, payload };
  };

  const copyAllBtn = document.getElementById('copy-share-all-btn');
  if (copyAllBtn) {
    copyAllBtn.addEventListener('click', async () => {
      const ctx = getShareContext();
      if (!ctx) return;
      state.quiz.showShareBox = true;
      const copied = await copyTextToClipboard(ctx.payload.text);
      if (copied) {
        showToast(state.i18n.t('quiz.shareCopied'));
        trackEvent('share_result', {
          method: 'copy_text',
          mbti_type: ctx.res.type,
        });
      }
      render();
    });
  }

  const previewCardBtn = document.getElementById('preview-share-card-btn');
  if (previewCardBtn) {
    previewCardBtn.addEventListener('click', async () => {
      const ctx = getShareContext();
      if (!ctx) return;
      const result = await generateShareCardPreviewIfNeeded(true);
      if (!result) {
        showToast(state.i18n.t('quiz.shareError'));
        return;
      }
      state.quiz.showShareBox = true;
      render();

      trackEvent('share_result', {
        method: 'native_share_card',
        mbti_type: ctx.res.type,
      });

      if (navigator.share) {
        const shareData = {
          title: state.i18n.t('siteTitle'),
          text: ctx.payload.text,
        };
        if (result.blob && navigator.canShare) {
          const file = new File([result.blob], `legends-${ctx.res.type}.png`, { type: 'image/png' });
          if (navigator.canShare({ files: [file] })) {
            shareData.files = [file];
          }
        }
        try {
          await navigator.share(shareData);
        } catch {
          // User dismissed native share sheet; preview box stays visible
        }
      } else {
        showToast(state.i18n.t('quiz.sharePreviewReady'));
      }
    });
  }

  // Story reader interactions
  root.querySelectorAll('[data-story-choice]').forEach((el) => {
    el.addEventListener('click', () => {
      const idx = Number(el.getAttribute('data-story-choice'));
      state.engine.choose(idx);

      const nextNode = state.engine.getCurrentNode();
      if (nextNode?.isEnding) {
        trackEvent('story_ending', {
          story_id: state.engine.story.meta.id,
          ending_id: nextNode.id,
          is_historical: nextNode.isHistorical !== false,
        });
      }

      state.showJourneyLog = false;
      render();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });

  const replayBtn = document.getElementById('story-replay-btn');
  if (replayBtn) {
    replayBtn.addEventListener('click', () => {
      if (state.engine.story) {
        state.engine.startStory(state.engine.story);
        state.showJourneyLog = false;
        render();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    });
  }

  const restartStoryBtn = document.getElementById('story-restart-btn');
  if (restartStoryBtn) {
    restartStoryBtn.addEventListener('click', () => {
      if (state.engine.story) {
        state.engine.startStory(state.engine.story);
        state.showJourneyLog = false;
        render();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    });
  }

  const toggleJourneyBtn = document.getElementById('toggle-journey-btn');
  if (toggleJourneyBtn) {
    toggleJourneyBtn.addEventListener('click', () => {
      state.showJourneyLog = !state.showJourneyLog;
      render();
    });
  }
}

function handleRouteChange() {
  state.route = parseHashRoute();
  state.showJourneyLog = false;

  if (state.route.name === 'quiz' && state.route.params) {
    const typeParam = (state.route.params.get('type') || '').toUpperCase();
    const themeParam = state.route.params.get('theme') || '';
    const pParam = state.route.params.get('p') || '';

    if (/^[EI][SN][TF][JP]$/.test(typeParam)) {
      if (themeParam && state.themes.some((th) => th.id === themeParam && th.enabled)) {
        state.activeTheme = themeParam;
      }
      const pNums = pParam.split(',').map((n) => Math.max(0, Math.min(100, Number(n) || 50)));
      const ePct = pNums.length === 4 ? pNums[0] : typeParam[0] === 'E' ? 67 : 33;
      const sPct = pNums.length === 4 ? pNums[1] : typeParam[1] === 'S' ? 67 : 33;
      const tPct = pNums.length === 4 ? pNums[2] : typeParam[2] === 'T' ? 67 : 33;
      const jPct = pNums.length === 4 ? pNums[3] : typeParam[3] === 'J' ? 67 : 33;
      const restoredResult = {
        type: typeParam,
        counts: {},
        percentages: {
          E: ePct,
          I: 100 - ePct,
          S: sPct,
          N: 100 - sPct,
          T: tPct,
          F: 100 - tPct,
          J: jPct,
          P: 100 - jPct,
        },
      };
      state.quiz.result = restoredResult;
      state.quiz.matches = matchCharactersByTheme(
        restoredResult,
        state.stories,
        state.activeTheme
      );
      state.quiz.showShareBox = false;
      state.quiz.sharePreviewUrl = '';
    }
  }

  if (state.route.name === 'story') {
    const story = state.stories[state.route.storyId];
    if (story) {
      if (!state.engine.story || state.engine.story.meta.id !== story.meta.id) {
        state.engine.startStory(story);
        trackEvent('story_start', {
          story_id: story.meta.id,
          theme: story.meta.theme,
          skin: state.skin,
        });
      }
      state.audio.setMood(story.meta.mood || 'default', story.meta.bgm || '');
    }
  } else {
    state.audio.setMood('default', '');
  }

  render();
  trackPageView();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function init() {
  try {
    const [i18nDict, themes, indexData, questionsData] = await Promise.all([
      fetchJson('data/i18n.json'),
      fetchJson('data/themes.json'),
      fetchJson('data/stories-index.json'),
      fetchJson('data/mbti-questions.json'),
    ]);

    state.i18n = new I18n(i18nDict);
    state.i18n.setLang(state.i18n.getLang());
    state.themes = themes;
    state.storyIds = Object.entries(indexData).flatMap(([category, ids]) =>
      Array.isArray(ids) ? ids.map((id) => ({ id, category })) : []
    );
    state.questionsData = questionsData;

    await loadAllStories();

    const savedQuiz = loadQuizResult();
    if (savedQuiz) {
      state.quiz.result = savedQuiz;
      state.quiz.matches = matchCharactersByTheme(
        savedQuiz,
        state.stories,
        state.activeTheme
      );
      if (!isStealthSkin()) {
        generateShareCardPreviewIfNeeded();
      }
    }

    applySkinEffects(false);

    initAnalytics();

    window.addEventListener('hashchange', handleRouteChange);
    window.addEventListener('keydown', (e) => {
      if (e.altKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        const nextIdx = (SKINS.indexOf(state.skin) + 1) % SKINS.length;
        setSkin(SKINS[nextIdx]);
      }
    });

    handleRouteChange();
  } catch (err) {
    console.error(err);
    const root = document.getElementById('app');
    if (root) {
      root.innerHTML = `
        <div style="max-width:600px;margin:4rem auto;padding:2rem;border:1px solid #d4c4a8;border-radius:12px;background:#faf4e6;font-family:sans-serif;line-height:1.6;">
          <h2>無法載入遊戲資料 / Failed to Load Game Data</h2>
          <p>如果您是直接雙擊 <code>index.html</code>（<code>file://</code> 協定）開啟網頁，瀏覽器安全限制會阻擋讀取本機故事檔。</p>
          <p>請在專案資料夾執行 <code>preview.bat</code>（Windows）或 <code>python3 -m http.server 8000</code> 後，於瀏覽器開啟 <code>http://localhost:8000</code>。</p>
          <pre style="font-size:12px;color:#6b2737;overflow:auto;">${escapeHtml(err.message)}</pre>
        </div>
      `;
    }
  }
}

init();