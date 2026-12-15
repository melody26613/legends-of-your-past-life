/**
 * Lightweight bilingual i18n helper (zh-TW / en).
 */
export class I18n {
  constructor(dict) {
    this.dict = dict;
    this.lang = localStorage.getItem('lpl_lang') === 'en' ? 'en' : 'zh';
  }

  getLang() {
    return this.lang;
  }

  setLang(lang) {
    this.lang = lang === 'en' ? 'en' : 'zh';
    localStorage.setItem('lpl_lang', this.lang);
    document.documentElement.lang = this.lang === 'en' ? 'en' : 'zh-Hant';
    document.documentElement.setAttribute('data-lang', this.lang);
  }

  toggleLang() {
    this.setLang(this.lang === 'zh' ? 'en' : 'zh');
    return this.lang;
  }

  /**
   * Retrieve nested key using dot notation, e.g. t('quiz.progress', { current: 1, total: 12 })
   */
  t(key, params = {}) {
    const parts = key.split('.');
    let cur = this.dict[this.lang];
    for (const part of parts) {
      if (cur && typeof cur === 'object' && part in cur) {
        cur = cur[part];
      } else {
        cur = undefined;
        break;
      }
    }

    // Fallback to zh if missing in en
    if (cur === undefined && this.lang !== 'zh') {
      let fb = this.dict.zh;
      for (const part of parts) {
        if (fb && typeof fb === 'object' && part in fb) {
          fb = fb[part];
        } else {
          fb = undefined;
          break;
        }
      }
      cur = fb;
    }

    if (typeof cur !== 'string') {
      return cur !== undefined ? cur : key;
    }

    return cur.replace(/\{(\w+)\}/g, (_, k) =>
      params[k] !== undefined ? String(params[k]) : `{${k}}`
    );
  }

  /**
   * Pick localized field from an object like { zh: '...', en: '...' }
   */
  pick(obj, fallback = '') {
    if (!obj) return fallback;
    if (typeof obj === 'string') return obj;
    return obj[this.lang] ?? obj.zh ?? obj.en ?? fallback;
  }
}
