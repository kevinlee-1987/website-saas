// 多语言公共工具:语言显示名 + 前台语言选择持久化。
// 站点语言配置在 SiteDto.{defaultLocale, locales}(空 defaultLocale 视为 "en",
// 与后端 theme.service 的 DEFAULT_LOCALE 对齐——所有模板/新站点默认英文)。

// 常用语言显示名(BCP-47 简码 -> 中文名 + 本地名)。表外的简码回退展示码本身。
export const LOCALE_NAMES: Record<string, string> = {
  zh: "中文",
  en: "English",
  ja: "日本語",
  es: "Español",
  de: "Deutsch",
  fr: "Français",
  ar: "العربية",
  ru: "Русский",
  pt: "Português",
  ko: "한국어",
  it: "Italiano",
  vi: "Tiếng Việt",
  th: "ไทย",
  id: "Bahasa Indonesia",
  nl: "Nederlands",
  tr: "Türkçe",
};

// 后台「站点语言」卡片里的常用候选(去重后再附加自定义输入)。
export const COMMON_LOCALES: string[] = [
  "zh", "en", "ja", "es", "de", "fr", "ar", "ru", "pt", "ko", "it", "vi",
];

export function localeLabel(code: string): string {
  return LOCALE_NAMES[code] ?? code;
}

// 默认语言:空/缺省视为 en(与后端 DEFAULT_LOCALE 对齐;所有模板默认英文)。
export function effectiveDefaultLocale(defaultLocale?: string): string {
  return defaultLocale?.trim() || "en";
}

// 启用语言列表:确保包含默认语言、去重、保持顺序(默认语言排首位)。
export function effectiveLocales(locales: string[] | undefined, defaultLocale?: string): string[] {
  const def = effectiveDefaultLocale(defaultLocale);
  const list = (locales && locales.length ? locales : [def]).map((l) => l.trim()).filter(Boolean);
  const set = [def, ...list];
  return Array.from(new Set(set));
}

// 是否启用了多语言(启用语言 > 1)。仅默认语言时,后台译文块与前台切换器都隐藏。
export function isMultiLocale(locales: string[] | undefined, defaultLocale?: string): boolean {
  return effectiveLocales(locales, defaultLocale).length > 1;
}

// 简易 BCP-47 简码校验:2-3 位语言主码,可选 -地区(如 zh-CN / pt-BR)。
export function isValidLocaleCode(code: string): boolean {
  return /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})?$/.test(code.trim());
}

// ---- 前台语言选择持久化(localStorage,按租户隔离;支持 ?lang= 覆写) ----
const LANG_KEY_PREFIX = "sb.site.lang.";

export function readStoredLang(tenantSlug: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(LANG_KEY_PREFIX + tenantSlug);
  } catch {
    return null;
  }
}

export function writeStoredLang(tenantSlug: string, lang: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LANG_KEY_PREFIX + tenantSlug, lang);
  } catch {
    /* ignore quota / privacy mode */
  }
}
