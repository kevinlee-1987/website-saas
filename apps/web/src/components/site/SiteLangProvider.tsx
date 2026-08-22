"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { api, getPublicTenantSlug } from "@/lib/api";
import type { SiteRuntimeConfig } from "@/lib/api";
import {
  effectiveDefaultLocale,
  effectiveLocales,
  readStoredLang,
  writeStoredLang,
} from "@/lib/site/locales";
import { st } from "@/lib/site/i18n";

interface SiteLangCtx {
  cfg: SiteRuntimeConfig | null;
  // 当前语言(始终是启用语言之一;默认语言时等于 defaultLocale)。
  lang: string;
  defaultLocale: string;
  locales: string[];
  // 公开读传给后端的 lang:默认语言时为 undefined(不带 ?lang=)。
  apiLang: string | undefined;
  setLang: (lang: string) => void;
  reloadConfig: () => void;
}

const Ctx = createContext<SiteLangCtx | null>(null);

// 前台语言上下文。来源:runtime-config.site.{locales,defaultLocale}。
// 选择优先级:?lang= 查询串 > localStorage(按租户) > 默认语言。
// initialCfg 由 /site 的 server layout 预取后注入。
//
// 不注入时会有一个不容易被发现的问题:cfg 只在客户端 useEffect 里取,
// 服务端渲染那一遍 cfg 是 null → defaultLocale 兜底成 "en" → **整个外壳先用英文渲染**,
// 水合之后才闪成租户的真实语言。对一个 defaultLocale=zh 的站点,
// 用户看到语言闪一下事小,爬虫抓到的那份 HTML 里导航、页脚、按钮全是英文事大。
export function SiteLangProvider({
  children,
  initialCfg = null,
}: {
  children: React.ReactNode;
  initialCfg?: SiteRuntimeConfig | null;
}) {
  const router = useRouter();
  const params = useSearchParams();
  const [cfg, setCfg] = useState<SiteRuntimeConfig | null>(initialCfg);
  // 首帧就用预取配置里的默认语言,而不是空串(空串会让 st() 落到英文)。
  const [lang, setLangState] = useState<string>(
    initialCfg?.site.defaultLocale?.trim() || "",
  );

  const tenant = getPublicTenantSlug();
  const queryLang = params.get("lang") ?? undefined;

  const defaultLocale = effectiveDefaultLocale(cfg?.site.defaultLocale);
  const locales = useMemo(
    () => effectiveLocales(cfg?.site.locales, cfg?.site.defaultLocale),
    [cfg?.site.locales, cfg?.site.defaultLocale],
  );

  const loadConfig = useCallback(async () => {
    try {
      setCfg(await api.getRuntimeConfig(getPublicTenantSlug()));
    } catch {
      /* keep defaults — UI 仍以设计系统皮肤渲染 */
    }
  }, []);

  useEffect(() => {
    // 已经有预取配置就不必在挂载时再拉一次(省一次往返);focus 时仍会刷新。
    if (!initialCfg) loadConfig();
    const onFocus = () => loadConfig(); // 返回页面时拾取后台语言/主题变化
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [loadConfig, initialCfg]);

  // 配置就绪后定下当前语言:?lang= > localStorage > 默认。落在启用列表内才采用。
  useEffect(() => {
    if (!locales.length) return;
    const stored = readStoredLang(tenant);
    const pick = [queryLang, stored, defaultLocale].find(
      (l): l is string => !!l && locales.includes(l),
    );
    setLangState(pick ?? defaultLocale);
  }, [locales, defaultLocale, queryLang, tenant]);

  const setLang = useCallback(
    (next: string) => {
      setLangState(next);
      writeStoredLang(tenant, next);
      // 同步到 ?lang=,让详情页(server component)读到当前语言。默认语言去掉该参数。
      const sp = new URLSearchParams(Array.from(params.entries()));
      if (next === defaultLocale) sp.delete("lang");
      else sp.set("lang", next);
      const qs = sp.toString();
      router.replace(qs ? `?${qs}` : "?", { scroll: false });
    },
    [tenant, defaultLocale, params, router],
  );

  const value: SiteLangCtx = {
    cfg,
    lang: lang || defaultLocale,
    defaultLocale,
    locales,
    apiLang: lang && lang !== defaultLocale ? lang : undefined,
    setLang,
    reloadConfig: loadConfig,
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

// 外壳文案翻译 hook:返回按当前前台语言取串的 t(key, vars?)。客户端组件用。
export function useT(): (key: string, vars?: Record<string, string>) => string {
  const { lang } = useSiteLang();
  return (key, vars) => st(lang, key, vars);
}

export function useSiteLang(): SiteLangCtx {
  const ctx = useContext(Ctx);
  if (!ctx) {
    // 容错:provider 缺失时返回中性默认,避免页面崩。
    return {
      cfg: null,
      lang: "en",
      defaultLocale: "en",
      locales: ["en"],
      apiLang: undefined,
      setLang: () => {},
      reloadConfig: () => {},
    };
  }
  return ctx;
}
