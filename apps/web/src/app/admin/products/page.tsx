"use client";
import { AiContentDraft } from "@/components/admin/AiContentDraft";
import { useUnsavedEditor } from "@/components/admin/useUnsavedEditor";

import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Card, Button, Badge, Modal, Field, Input, Textarea, Select, Tabs } from "@site-builder/ui";
import { api, mediaSrc } from "@/lib/api";
import type {
  ProductDto,
  UpsertProductDto,
  ProductVariantDto,
  ProductType,
  ProductListQuery,
  BrandDto,
  CategoryDto,
  PublishStatus,
  SiteDto,
} from "@/lib/api";
import { RoleGate } from "@/components/admin/RoleGate";
import { Toast } from "@/components/admin/Toast";
import { useToast } from "@/components/admin/useToast";
import { PageHeader, Spinner, EmptyState } from "@/components/admin/PageHeader";
import { SeoPanel } from "@/components/admin/SeoPanel";
import { TranslateControl } from "@/components/admin/TranslateControl";
import { TranslationEditor } from "@/components/admin/TranslationEditor";
import { AiInlineButton } from "@/components/admin/ai/AiInlineButton";
import { aiErrorMessage, notifyAiCreditsChanged } from "@/lib/ai-credits";
import { streamContentInto } from "@/lib/ai-stream-content";
import { isMultiLocale } from "@/lib/site/locales";
import {
  PUBLISH_LABEL,
  PUBLISH_TONE,
  PUBLISH_TRANSITIONS,
} from "@/components/admin/status";
import { ProductImagesInput } from "@/components/admin/products/ProductImagesInput";
import { LocalUploadButton } from "@/components/admin/LocalUploadButton";
import { DocumentUploadInput } from "@/components/admin/DocumentUploadInput";
import { BlockEditor } from "@/components/admin/blocks/BlockEditor";
import { RevisionHistoryPanel } from "@/components/admin/RevisionHistoryPanel";
import { ProductPreview } from "@/components/admin/products/ProductPreview";

// 给草稿行一个稳定 key:删中间行时 React 按行身份(而非数组下标)复用 DOM,
// 避免受控输入串值(删第 2 行后第 3 行的值跑到第 2 行)。
const rid = () => crypto.randomUUID();

// 变体属性在表单内以「键值行」形式编辑;提交时组装成 attrs: Record<string,string>。
type AttrRow = { _key: string; k: string; v: string };
type VariantDraft = Omit<ProductVariantDto, "attrs"> & {
  _key: string;
  attrRows: AttrRow[];
};
type SpecDraft = { _key: string; label: string; value: string };
type Draft = Omit<UpsertProductDto, "variants" | "specs"> & {
  id?: string;
  status?: PublishStatus;
  specs: SpecDraft[];
  variants: VariantDraft[];
};

// 标题 -> 网址后缀:小写、空格转连字符、去非法字符、合并连字符。
function slugify(title: string): string {
  return title
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9一-龥]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-");
}

const attrsToRows = (attrs: Record<string, string>): AttrRow[] =>
  Object.entries(attrs).map(([k, v]) => ({ _key: rid(), k, v }));
const rowsToAttrs = (rows: AttrRow[]): Record<string, string> => {
  const attrs: Record<string, string> = {};
  rows.forEach(({ k, v }) => {
    const key = k.trim();
    if (key) attrs[key] = v.trim();
  });
  return attrs;
};

const emptyVariant = (): VariantDraft => ({
  _key: rid(),
  sku: "",
  attrRows: [],
  basePrice: "",
  image: "",
});
const emptyDraft = (): Draft => ({
  title: "",
  slug: "",
  description: "",
  type: "IN_STOCK",
  categoryId: undefined,
  brandId: undefined,
  moq: undefined,
  leadTime: "",
  images: [],
  blocks: [],
  specs: [],
  documents: [],
  variants: [emptyVariant()],
});

export default function ProductsPage() {
  const { toast, flash } = useToast();
  const searchParams = useSearchParams();
  const [products, setProducts] = useState<ProductDto[]>([]);
  const [categories, setCategories] = useState<CategoryDto[]>([]);
  const [brands, setBrands] = useState<BrandDto[]>([]);
  const [site, setSite] = useState<SiteDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [listLoading, setListLoading] = useState(false);

  // 列表筛选/分页(走 listProducts 分页接口)。
  const PAGE_SIZE = 20;
  const [tab, setTab] = useState<"all" | PublishStatus | "trash">("all");
  const [q, setQ] = useState(""); // 已提交的搜索词
  const [qInput, setQInput] = useState(""); // 输入框
  const [typeF, setTypeF] = useState<"" | ProductType>("");
  const [catF, setCatF] = useState("");
  const [brandF, setBrandF] = useState("");
  const [sortF, setSortF] = useState<"createdAt" | "title">("createdAt");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);

  const [editorOpen, setEditorOpen] = useState(false);
  const [formTab, setFormTab] = useState<"basic" | "variants" | "detail" | "i18n">("basic");
  const [draft, setDraft] = useState<Draft>(emptyDraft());
  const [aiCandidate, setAiCandidate] = useState<string | null>(null);
  const [aiPrevious, setAiPrevious] = useState<string | null>(null);
  const [optimized, setOptimized] = useState<{ title: string; description: string } | null>(null);
  const [beforeOptimize, setBeforeOptimize] = useState<{ title: string; description: string } | null>(null);
  const closeEditor = useUnsavedEditor(editorOpen, { draft, aiCandidate, optimized }, () => setEditorOpen(false), {
    kind: 'product', onRestore: (copy) => { setDraft(copy.draft); setAiCandidate(copy.aiCandidate); setOptimized(copy.optimized); setAiPrevious(null); setBeforeOptimize(null); },
  });
  // 正在编辑的实体(含 translations),供分语言编辑回填与保存后回写。
  const [editing, setEditing] = useState<ProductDto | null>(null);
  const [saving, setSaving] = useState(false);
  const [aiGenBusy, setAiGenBusy] = useState(false);
  const [aiOptBusy, setAiOptBusy] = useState(false);
  const [aiSuggestions, setAiSuggestions] = useState<string[]>([]);
  const aiGenAbort = useRef<AbortController | null>(null);

  const [catOpen, setCatOpen] = useState(false);
  const [seoFor, setSeoFor] = useState<ProductDto | null>(null);
  const [statusFor, setStatusFor] = useState<ProductDto | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);

  // 参照数据(分类/品牌/站点)只取一次。
  useEffect(() => {
    Promise.all([
      api.getCategories(),
      api.getBrands().catch(() => []),
      api.getSite().catch(() => null),
    ])
      .then(([c, b, s]) => {
        setCategories(c);
        setBrands(b);
        setSite(s);
      })
      .catch((e) => flash((e as Error).message, "err"))
      .finally(() => setLoading(false));
  }, [flash]);

  // 根据筛选/分页拉列表(tab/搜索/类型/分类/品牌/排序/页码 变化即刷新)。
  const reload = useRef<(() => void) | null>(null);
  reload.current = () => {
    const query: ProductListQuery = {
      page,
      pageSize: PAGE_SIZE,
      sort: sortF,
      dir: sortF === "title" ? "asc" : "desc",
    };
    if (tab === "trash") query.deleted = true;
    else if (tab !== "all") query.status = tab;
    if (q.trim()) query.q = q.trim();
    if (typeF) query.type = typeF;
    if (catF) query.categoryId = catF;
    if (brandF) query.brandId = brandF;
    setListLoading(true);
    api
      .listProducts(query)
      .then((res) => {
        setProducts(res.items);
        setTotal(res.total);
      })
      .catch((e) => flash((e as Error).message, "err"))
      .finally(() => setListLoading(false));
  };
  useEffect(() => {
    reload.current?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, q, typeF, catF, brandF, sortF, page]);

  // 非页码筛选变化时回到第 1 页。
  useEffect(() => {
    setPage(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, q, typeF, catF, brandF, sortF]);

  // 从二级菜单「发布新产品」进入(?new=1)→ 打开新建。
  useEffect(() => {
    if (searchParams.get("new") === "1") openCreate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  // 卸载时中断在途流式生成。
  useEffect(() => () => aiGenAbort.current?.abort(), []);

  function openCreate() {
    setDraft(emptyDraft());
    setEditing(null);
    setAiSuggestions([]);
    setFormTab("basic");
    setAiCandidate(null);
    setOptimized(null);
    setBeforeOptimize(null);
    setAiPrevious(null);
    setEditorOpen(true);
  }

  function openEdit(p: ProductDto) {
    setAiSuggestions([]);
    setFormTab("basic");
    setEditing(p);
    setDraft({
      id: p.id,
      status: p.status,
      title: p.title,
      slug: p.slug,
      description: p.description ?? "",
      type: p.type,
      categoryId: p.categoryId,
      brandId: p.brandId,
      moq: p.moq,
      leadTime: p.leadTime ?? "",
      images: p.images ?? [],
      blocks: p.blocks ?? [],
      specs: p.specs
        ? p.specs.map((s) => ({ _key: rid(), label: s.label, value: s.value }))
        : [],
      documents: p.documents ? p.documents.map((d) => ({ ...d })) : [],
      variants: p.variants.length
        ? p.variants.map((v) => ({
            _key: rid(),
            id: v.id,
            sku: v.sku,
            basePrice: v.basePrice,
            image: v.image ?? "",
            attrRows: attrsToRows(v.attrs),
          }))
        : [emptyVariant()],
    });
    setAiCandidate(null);
    setOptimized(null);
    setBeforeOptimize(null);
    setAiPrevious(null);
    setEditorOpen(true);
  }

  async function saveDraft() {
    const slug = (draft.slug.trim() || slugify(draft.title)).trim();
    if (!draft.title.trim() || !slug) {
      flash("标题必填（网址后缀留空将按标题自动生成）", "err");
      return;
    }
    if (draft.variants.some((v) => !v.sku.trim() || !v.basePrice.trim())) {
      flash("每个变体需填 SKU 与单价", "err");
      return;
    }
    const dto: UpsertProductDto = {
      title: draft.title.trim(),
      slug,
      description: draft.description?.trim() || undefined,
      type: draft.type ?? "IN_STOCK",
      categoryId: draft.categoryId || undefined,
      brandId: draft.brandId || undefined,
      moq: draft.moq,
      leadTime: draft.leadTime?.trim() || undefined,
      images: draft.images && draft.images.length ? draft.images : undefined,
      blocks: draft.blocks ?? [], // 富详情区块(优先于 description 渲染);空数组=无区块
      // 规格表 / 文档:过滤空行后覆盖提交(传则覆盖)。
      specs: (draft.specs ?? [])
        .map((s) => ({ label: s.label.trim(), value: s.value.trim() }))
        .filter((s) => s.label || s.value),
      documents: (draft.documents ?? [])
        .map((d) => ({ name: d.name.trim(), url: d.url.trim() }))
        .filter((d) => d.url),
      variants: draft.variants.map((v) => ({
        id: v.id,
        sku: v.sku.trim(),
        basePrice: v.basePrice.trim(),
        image: v.image?.trim() || undefined,
        attrs: rowsToAttrs(v.attrRows),
      })),
    };
    setSaving(true);
    try {
      if (draft.id) {
        const u = await api.updateProduct(draft.id, dto);
        setEditing(u); // 保留 translations,供分语言编辑继续用
        flash("产品已更新");
      } else {
        await api.createProduct(dto);
        flash("产品已创建（草稿）");
      }
      closeEditor.clear();
      setEditorOpen(false);
      reload.current?.();
    } catch (e) {
      flash((e as Error).message, "err");
    } finally {
      setSaving(false);
    }
  }

  // AI: generate a product description from title + variant attrs as the brief.
  async function aiGenerateDescription() {
    if (!draft.title.trim()) {
      flash("先填写标题再生成描述", "err");
      return;
    }
    const sellingPoints = draft.variants
      .flatMap((v) => v.attrRows.filter((r) => r.k.trim()).map((r) => `${r.k}:${r.v}`))
      .join("、");
    const brief = [draft.title.trim(), sellingPoints, draft.leadTime?.trim()]
      .filter(Boolean)
      .join(" / ");
    const ac = new AbortController();
    aiGenAbort.current = ac;
    setAiGenBusy(true);
    setAiCandidate(""); // 清空, 逐段流式写入
    try {
      const ok = await streamContentInto(
        { kind: "product_description", brief },
        {
          signal: ac.signal,
          onChunk: setAiCandidate,
          onError: (m) => flash(m, "err"),
        },
      );
      if (ok && !ac.signal.aborted) flash("AI 描述已生成");
    } finally {
      aiGenAbort.current = null;
      setAiGenBusy(false);
    }
  }

  function stopAiGenerate() {
    aiGenAbort.current?.abort();
  }

  // AI: optimize current title/description, apply both + show suggestions.
  async function aiOptimize() {
    if (!draft.title.trim()) {
      flash("先填写标题再优化", "err");
      return;
    }
    setAiOptBusy(true);
    try {
      const res = await api.aiProductOptimize({
        title: draft.title.trim(),
        description: draft.description?.trim() || undefined,
      });
      setOptimized({ title: res.title, description: res.description });
      setAiSuggestions(res.suggestions);
      notifyAiCreditsChanged();
      flash("AI 优化草稿已生成，请检查后采用");
    } catch (e) {
      flash(aiErrorMessage(e), "err");
    } finally {
      setAiOptBusy(false);
    }
  }

  async function applyStatus(p: ProductDto, status: PublishStatus, publishAt?: string) {
    try {
      await api.setProductStatus(p.id, { status, publishAt });
      flash(`状态 → ${PUBLISH_LABEL[status]}`);
      setStatusFor(null);
      reload.current?.();
    } catch (e) {
      flash((e as Error).message, "err");
    }
  }

  // 软删除 / 恢复 / 彻底删除(回收站)。
  async function softDelete(p: ProductDto) {
    if (!confirm(`将「${p.title}」移入回收站？`)) return;
    try {
      await api.deleteProduct(p.id);
      flash("已移入回收站");
      reload.current?.();
    } catch (e) {
      flash((e as Error).message, "err");
    }
  }
  async function restore(p: ProductDto) {
    try {
      await api.restoreProduct(p.id);
      flash("已恢复");
      reload.current?.();
    } catch (e) {
      flash((e as Error).message, "err");
    }
  }
  async function purge(p: ProductDto) {
    if (!confirm(`彻底删除「${p.title}」？此操作不可恢复。`)) return;
    try {
      await api.purgeProduct(p.id);
      flash("已彻底删除");
      reload.current?.();
    } catch (e) {
      flash((e as Error).message, "err");
    }
  }

  function catName(id?: string) {
    return categories.find((c) => c.id === id)?.name ?? "—";
  }
  function brandName(id?: string) {
    return brands.find((b) => b.id === id)?.name;
  }

  return (
    <RoleGate minRoles={["OWNER", "ADMIN", "EDITOR"]}>
      <div className="mx-auto max-w-6xl space-y-6">
        <Toast toast={toast} />
        {!editorOpen && closeEditor.notice}
        <PageHeader
          title="产品发布"
          subtitle="管理全品类商品、变体 SKU 与上下架状态。"
          actions={
            <>
              <Button variant="secondary" onClick={() => setCatOpen(true)}>
                分类管理
              </Button>
              <Button onClick={openCreate}>+ 新建产品</Button>
            </>
          }
        />

        {loading ? (
          <Spinner />
        ) : (
          <>
            {/* 状态 Tab */}
            <Tabs
              value={tab}
              onChange={setTab}
              items={[
                { value: "all", label: "全部" },
                { value: "DRAFT", label: "草稿" },
                { value: "PUBLISHED", label: "已发布" },
                { value: "ARCHIVED", label: "已下架" },
                { value: "trash", label: "回收站" },
              ]}
            />

            {/* 搜索 + 筛选 + 排序 */}
            <div className="flex flex-wrap items-center gap-2">
              <form
                className="flex items-center gap-1.5"
                onSubmit={(e) => {
                  e.preventDefault();
                  setQ(qInput);
                }}
              >
                <Input
                  className="w-48"
                  placeholder="搜索标题 / 网址后缀"
                  value={qInput}
                  onChange={(e) => setQInput(e.target.value)}
                />
                <Button type="submit" variant="secondary" size="sm">
                  搜索
                </Button>
                {q && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setQ("");
                      setQInput("");
                    }}
                  >
                    清除
                  </Button>
                )}
              </form>
              {/* 筛选/排序:Select 组件基础类是 w-full,用定宽容器包裹使其紧凑成行(否则各占整行) */}
              <div className="w-28">
                <Select value={typeF} onChange={(e) => setTypeF(e.target.value as "" | ProductType)}>
                  <option value="">全部类型</option>
                  <option value="IN_STOCK">现货</option>
                  <option value="CUSTOM">定制</option>
                </Select>
              </div>
              <div className="w-36">
                <Select value={catF} onChange={(e) => setCatF(e.target.value)}>
                  <option value="">全部分类</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="w-36">
                <Select value={brandF} onChange={(e) => setBrandF(e.target.value)}>
                  <option value="">全部品牌</option>
                  {brands.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="w-32">
                <Select
                  value={sortF}
                  onChange={(e) => setSortF(e.target.value as "createdAt" | "title")}
                >
                  <option value="createdAt">最新创建</option>
                  <option value="title">标题 A→Z</option>
                </Select>
              </div>
            </div>

            {listLoading ? (
              <Spinner />
            ) : products.length === 0 ? (
              <EmptyState
                title={tab === "trash" ? "回收站为空" : "没有匹配的产品"}
                hint={tab === "trash" ? "被移入回收站的产品会显示在这里。" : "调整筛选条件，或新建一个产品。"}
                action={tab === "trash" ? undefined : <Button onClick={openCreate}>+ 新建产品</Button>}
              />
            ) : (
              <Card className="divide-y divide-border">
                {products.map((p) => {
                  const priceFrom = p.variants
                    .map((v) => Number(v.basePrice))
                    .filter((n) => !Number.isNaN(n))
                    .sort((a, b) => a - b)[0];
                  const bn = brandName(p.brandId);
                  return (
                    <div key={p.id} className="flex flex-wrap items-center gap-4 p-4">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="truncate font-medium text-text">{p.title}</span>
                          <Badge tone={p.type === "CUSTOM" ? "warning" : "info"}>
                            {p.type === "CUSTOM" ? "定制" : "现货"}
                          </Badge>
                          {tab !== "trash" && (
                            <><Badge tone={PUBLISH_TONE[p.status]}>{PUBLISH_LABEL[p.status]}</Badge>
                            {p.status === "PUBLISHED" && p.hasUnpublishedChanges && <Badge tone="warning">有未发布变更</Badge>}</>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs text-text-soft">
                          /{p.slug} · {catName(p.categoryId)}
                          {bn ? ` · ${bn}` : ""} · {p.variants.length} 变体
                          {priceFrom !== undefined && ` · 从 ${priceFrom}`}
                          {p.moq ? ` · MOQ ${p.moq}` : ""}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        {tab === "trash" ? (
                          <>
                            <Button size="sm" variant="secondary" onClick={() => restore(p)}>
                              恢复
                            </Button>
                            <Button size="sm" variant="danger" onClick={() => purge(p)}>
                              彻底删除
                            </Button>
                          </>
                        ) : (
                          <>
                            <Button size="sm" variant="ghost" onClick={() => setSeoFor(p)}>
                              SEO
                            </Button>
                            <Button size="sm" variant="secondary" onClick={() => setStatusFor(p)}>
                              状态
                            </Button>
                            <Button size="sm" variant="secondary" onClick={() => openEdit(p)}>
                              编辑
                            </Button>
                            <Button size="sm" variant="ghost" className="text-red-500 hover:text-red-400" onClick={() => softDelete(p)}>
                              删除
                            </Button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </Card>
            )}

            {/* 分页 */}
            {total > PAGE_SIZE && (
              <div className="flex items-center justify-between text-sm text-text-soft">
                <span>
                  共 {total} 件 · 第 {page}/{Math.ceil(total / PAGE_SIZE)} 页
                </span>
                <span className="flex gap-2">
                  <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage((n) => n - 1)}>
                    上一页
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={page >= Math.ceil(total / PAGE_SIZE)}
                    onClick={() => setPage((n) => n + 1)}
                  >
                    下一页
                  </Button>
                </span>
              </div>
            )}
          </>
        )}
      </div>

      {/* ----- editor ----- */}
      <Modal
        open={editorOpen}
        onClose={() => { if (closeEditor()) aiGenAbort.current?.abort(); }}
        size="full"
        title={draft.id ? "编辑产品" : "新建产品"}
        description="填写产品信息、图片、富详情与规格变体，保存后默认为草稿。"
        footer={
          <>
            <Button variant="ghost" onClick={() => { if (closeEditor()) aiGenAbort.current?.abort(); }}>
              取消
            </Button>
            <Button variant="secondary" onClick={() => setPreviewOpen(true)}>
              预览
            </Button>
            <Button onClick={saveDraft} loading={saving}>
              保存
            </Button>
          </>
        }
      >
        {closeEditor.notice}
        <div className="space-y-4">
          {/* 表单分页 Tab */}
          <div className="flex flex-wrap gap-1.5 border-b border-border pb-2">
            {(
              [
                ["basic", "基本信息"],
                ["variants", "规格 / 变体"],
                ["detail", "详情 / 文档"],
                ["i18n", "多语言"],
              ] as const
            )
              .filter(
                ([v]) =>
                  v !== "i18n" ||
                  !!(editing && site && isMultiLocale(site.locales, site.defaultLocale)),
              )
              .map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setFormTab(val)}
                  className={`rounded-lg px-3 py-1.5 text-sm transition-colors ${
                    formTab === val
                      ? "bg-brand/12 font-medium text-brand"
                      : "text-text-soft hover:bg-surface-2 hover:text-text"
                  }`}
                >
                  {label}
                </button>
              ))}
          </div>

          {formTab === "basic" && (
          <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="标题">
              <Input
                value={draft.title}
                onChange={(e) => {
                  const title = e.target.value;
                  // 网址后缀为空时随标题自动生成;一旦用户手改过就不再覆盖。
                  setDraft((d) => ({
                    ...d,
                    title,
                    slug: !d.slug || d.slug === slugify(d.title) ? slugify(title) : d.slug,
                  }));
                }}
              />
            </Field>
            <Field label="网址后缀" hint="留空将根据标题自动生成">
              <Input
                value={draft.slug}
                placeholder="auto-from-title"
                onChange={(e) => setDraft({ ...draft, slug: e.target.value })}
              />
            </Field>
          </div>

          {/* 产品图片:上移到表单上部(标题/网址之后),呼应前台「图在上、信息在下」层级。 */}
          <Field label="产品图片" hint="可加多张，首张作主图；支持本地上传 / 媒体库 / URL">
            <ProductImagesInput
              value={draft.images ?? []}
              onChange={(images) => setDraft((d) => ({ ...d, images }))}
            />
          </Field>

          <Field label="描述">
            {/* AI 工具组(按创作流程):① 生成描述 → ② 优化 → ③ 翻译。SEO 在列表「SEO」入口。 */}
            <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-border bg-surface-2/50 px-3 py-2">
              <span className="text-xs font-medium text-text-soft">AI</span>
              <AiInlineButton
                label="生成描述"
                feature="content"
                busy={aiGenBusy}
                disabled={aiOptBusy}
                onTrigger={aiGenerateDescription}
                onStop={stopAiGenerate}
              />
              <AiInlineButton
                label="优化"
                feature="product_opt"
                busy={aiOptBusy}
                onTrigger={aiOptimize}
              />
              <TranslateControl
                value={draft.description ?? ""}
                onTranslated={(text) => setDraft((d) => ({ ...d, description: text }))}
                onError={(m) => flash(m, "err")}
              />
            </div>
            <AiContentDraft value={aiCandidate} busy={aiGenBusy} onDiscard={() => setAiCandidate(null)} onAccept={() => { setAiPrevious(draft.description ?? ""); setDraft((d) => ({ ...d, description: aiCandidate ?? "" })); setAiCandidate(null); }} onUndo={aiPrevious === null ? undefined : () => { setDraft((d) => ({ ...d, description: aiPrevious })); setAiPrevious(null); }} />
              <Textarea
              rows={3}
              value={draft.description}
              disabled={aiGenBusy}
              onChange={(e) => setDraft({ ...draft, description: e.target.value })}
            />
            {optimized && <section className="space-y-2 rounded-lg border border-brand/30 p-3" aria-label="AI 优化草稿">
              <p className="font-medium">{optimized.title}</p><p className="whitespace-pre-wrap text-sm">{optimized.description}</p>
              <Button size="sm" onClick={() => { setBeforeOptimize({ title: draft.title, description: draft.description ?? "" }); setDraft((d) => ({ ...d, ...optimized })); setOptimized(null); }}>采用标题与描述</Button>
              <Button size="sm" variant="ghost" onClick={() => setOptimized(null)}>丢弃优化</Button>
            </section>}
            {beforeOptimize && <Button size="sm" variant="ghost" onClick={() => { setDraft((d) => ({ ...d, ...beforeOptimize })); setBeforeOptimize(null); }}>撤销采用 AI 优化</Button>}
            {aiSuggestions.length > 0 && (
              <ul className="mt-2 space-y-1 rounded-xl border border-border bg-surface-2 p-3 text-xs text-text-soft">
                <li className="font-medium text-text">AI 优化建议</li>
                {aiSuggestions.map((s, i) => (
                  <li key={i}>• {s}</li>
                ))}
              </ul>
            )}
          </Field>
          {/* 类型(现货/定制)+ 品牌 */}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="类型" hint="现货=有库存可直接采购；定制=按需 OEM/ODM">
              <div className="inline-flex overflow-hidden rounded-lg border border-border">
                {(["IN_STOCK", "CUSTOM"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setDraft({ ...draft, type: t })}
                    className={`px-5 py-1.5 text-sm transition-colors ${
                      (draft.type ?? "IN_STOCK") === t
                        ? "bg-brand text-brand-fg"
                        : "bg-surface-2 text-text-soft hover:text-text"
                    }`}
                  >
                    {t === "CUSTOM" ? "定制" : "现货"}
                  </button>
                ))}
              </div>
            </Field>
            <Field label="品牌" hint="可选；在「品牌」页维护">
              <Select
                value={draft.brandId ?? ""}
                onChange={(e) => setDraft({ ...draft, brandId: e.target.value || undefined })}
              >
                <option value="">未关联</option>
                {brands.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="分类">
              <Select
                value={draft.categoryId ?? ""}
                onChange={(e) => setDraft({ ...draft, categoryId: e.target.value || undefined })}
              >
                <option value="">未分类</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="最小起订量 (MOQ)">
              <Input
                type="number"
                placeholder="如 100"
                value={draft.moq ?? ""}
                onChange={(e) =>
                  setDraft({ ...draft, moq: e.target.value ? Number(e.target.value) : undefined })
                }
              />
            </Field>
            <Field label="交货周期">
              <Input
                value={draft.leadTime}
                placeholder="25-30 天"
                onChange={(e) => setDraft({ ...draft, leadTime: e.target.value })}
              />
            </Field>
          </div>

          </div>
          )}

          {formTab === "variants" && (
          <div className="space-y-4">
          {/* variants */}
          <div className="space-y-2">
            <p className="text-sm font-medium text-text">规格 / 变体</p>
            {draft.variants.map((v, i) => {
              const patchVariant = (patch: Partial<VariantDraft>) =>
                setDraft((d) => ({
                  ...d,
                  variants: d.variants.map((x, j) => (j === i ? { ...x, ...patch } : x)),
                }));
              return (
                <div key={v._key} className="rounded-xl border border-border bg-surface p-3">
                  {/* 一排:图片(缩略+上传+清除) · SKU · 自定义属性(内联) · 价格 · 删除 */}
                  <div className="flex flex-wrap items-center gap-2">
                    {/* 图片 */}
                    <div className="flex shrink-0 items-center gap-1">
                      {v.image ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={mediaSrc(v.image)}
                          alt=""
                          className="h-12 w-12 rounded-lg border border-border object-cover"
                        />
                      ) : (
                        <div className="flex h-12 w-12 items-center justify-center rounded-lg border border-dashed border-border text-[10px] text-text-soft">
                          无图
                        </div>
                      )}
                      <LocalUploadButton
                        label="上传"
                        onUploaded={(asset) => patchVariant({ image: asset.url })}
                      />
                      {v.image && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => patchVariant({ image: "" })}
                        >
                          清除
                        </Button>
                      )}
                    </div>

                    {/* SKU */}
                    <div className="w-28 shrink-0">
                      <Input
                        placeholder="SKU"
                        value={v.sku}
                        onChange={(e) => patchVariant({ sku: e.target.value })}
                      />
                    </div>

                    {/* 自定义属性(内联,可加多个) */}
                    <div className="flex min-w-[14rem] flex-1 flex-wrap items-center gap-1.5">
                      {v.attrRows.map((row, ri) => (
                        <div key={row._key} className="flex items-center gap-1">
                          <div className="w-20">
                            <Input
                              placeholder="属性名"
                              value={row.k}
                              onChange={(e) =>
                                patchVariant({
                                  attrRows: v.attrRows.map((r, k) =>
                                    k === ri ? { ...r, k: e.target.value } : r,
                                  ),
                                })
                              }
                            />
                          </div>
                          <span className="text-text-soft">=</span>
                          <div className="w-20">
                            <Input
                              placeholder="值"
                              value={row.v}
                              onChange={(e) =>
                                patchVariant({
                                  attrRows: v.attrRows.map((r, k) =>
                                    k === ri ? { ...r, v: e.target.value } : r,
                                  ),
                                })
                              }
                            />
                          </div>
                          <button
                            type="button"
                            className="px-1 text-sm text-text-soft hover:text-red-500"
                            aria-label="删除属性"
                            onClick={() =>
                              patchVariant({ attrRows: v.attrRows.filter((_, k) => k !== ri) })
                            }
                          >
                            ×
                          </button>
                        </div>
                      ))}
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() =>
                          patchVariant({ attrRows: [...v.attrRows, { _key: rid(), k: "", v: "" }] })
                        }
                      >
                        + 属性
                      </Button>
                    </div>

                    {/* 价格 */}
                    <div className="w-28 shrink-0">
                      <Input
                        placeholder="价格"
                        value={v.basePrice}
                        onChange={(e) => patchVariant({ basePrice: e.target.value })}
                      />
                    </div>

                    {/* 删除变体 */}
                    <Button
                      variant="ghost"
                      size="sm"
                      className="shrink-0"
                      disabled={draft.variants.length === 1}
                      onClick={() =>
                        setDraft((d) => ({ ...d, variants: d.variants.filter((_, j) => j !== i) }))
                      }
                    >
                      删除
                    </Button>
                  </div>
                </div>
              );
            })}
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setDraft((d) => ({ ...d, variants: [...d.variants, emptyVariant()] }))}
            >
              + 添加变体
            </Button>
          </div>

          {/* 规格参数表:可增删的 label/value 行(材质/纯棉、克重/380gsm…) */}
          <div className="space-y-2">
            <p className="text-sm font-medium text-text">规格参数</p>
            <p className="text-xs text-text-soft">
              如 材质 / 纯棉、克重 / 380gsm；前台详情以两列参数表呈现，空行不提交。
            </p>
            {(draft.specs ?? []).map((row, si) => (
              <div key={row._key} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
                <Input
                  placeholder="参数名，如 材质"
                  value={row.label}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      specs: (d.specs ?? []).map((r, k) =>
                        k === si ? { ...r, label: e.target.value } : r,
                      ),
                    }))
                  }
                />
                <Input
                  placeholder="参数值，如 纯棉"
                  value={row.value}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      specs: (d.specs ?? []).map((r, k) =>
                        k === si ? { ...r, value: e.target.value } : r,
                      ),
                    }))
                  }
                />
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    setDraft((d) => ({
                      ...d,
                      specs: (d.specs ?? []).filter((_, k) => k !== si),
                    }))
                  }
                >
                  删除
                </Button>
              </div>
            ))}
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() =>
                setDraft((d) => ({
                  ...d,
                  specs: [...(d.specs ?? []), { _key: rid(), label: "", value: "" }],
                }))
              }
            >
              + 添加规格行
            </Button>
          </div>

          </div>
          )}

          {formTab === "detail" && (
          <div className="space-y-4">
          {/* 文档 / 规格书:上传 PDF → documents[],可改名 / 删除 */}
          <div className="space-y-2">
            <p className="text-sm font-medium text-text">文档 / 规格书</p>
            <p className="text-xs text-text-soft">
              上传 PDF（规格书 / 检测报告 / 说明书等）；前台详情以下载列表呈现。
            </p>
            <DocumentUploadInput
              value={draft.documents ?? []}
              onChange={(documents) => setDraft((d) => ({ ...d, documents }))}
            />
          </div>

          {/* 富详情区块:与 标题/图片/变体 并存,优先于 description 渲染 */}
          <div className="space-y-2">
            <p className="text-sm font-medium text-text">详情（富图文区块）</p>
            <p className="text-xs text-text-soft">
              用区块编排产品详情页（图文 / 特性 / 图库 / 视频等）；为空则前台回退「描述」纯文本。
            </p>
            <BlockEditor
              blocks={draft.blocks ?? []}
              onChange={(blocks) => setDraft((d) => ({ ...d, blocks }))}
            />
          </div>

          </div>
          )}

          {formTab === "i18n" && (
          <div className="space-y-4">
          {/* 多语言译文: 仅在编辑既有产品 + 站点启用多语言时显示 */}
          {editing && site && isMultiLocale(site.locales, site.defaultLocale) && (
            <TranslationEditor
              fields={[
                { key: "title", label: "标题" },
                { key: "description", label: "描述", multiline: true, rows: 3 },
              ]}
              baseValues={{
                title: draft.title,
                description: draft.description ?? "",
              }}
              defaultLocale={site.defaultLocale}
              locales={site.locales ?? []}
              existingTranslations={editing.translations}
              onSave={async (dto) => {
                const u = await api.setProductTranslations(editing.id, dto);
                setProducts((ps) => ps.map((p) => (p.id === u.id ? u : p)));
                setEditing(u);
                return u.translations;
              }}
              onSaved={(m) => flash(m)}
              onError={(m) => flash(m, "err")}
            />
          )}
          </div>
          )}
          {editing && <RevisionHistoryPanel type="product" entityId={editing.id} onRestored={() => {
            reload.current?.(); closeEditor.clear(); setEditorOpen(false); flash("已恢复为新的工作副本；重新发布后访客才会看到变更");
          }} />}
        </div>
      </Modal>

      {/* ----- status machine ----- */}
      <StatusModal
        product={statusFor}
        onClose={() => setStatusFor(null)}
        onApply={applyStatus}
      />

      {/* ----- categories ----- */}
      <CategoryModal
        open={catOpen}
        onClose={() => setCatOpen(false)}
        categories={categories}
        onCreated={(c) => setCategories((cs) => [...cs, c])}
        onError={(m) => flash(m, "err")}
      />

      {/* ----- 产品预览 ----- */}
      <Modal
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        size="xl"
        className="max-w-5xl"
        title="产品预览"
        description="按前台产品页大致排布展示（主图 / 图集 / 价格区间 / MOQ / 富详情）。"
      >
        <ProductPreview
          title={draft.title}
          description={draft.description}
          images={draft.images ?? []}
          blocks={draft.blocks ?? []}
          specs={draft.specs ?? []}
          documents={draft.documents ?? []}
          moq={draft.moq}
          leadTime={draft.leadTime}
          variants={draft.variants.map((v) => ({ basePrice: v.basePrice }))}
        />
      </Modal>

      {/* ----- SEO ----- */}
      <Modal
        open={!!seoFor}
        onClose={() => setSeoFor(null)}
        size="lg"
        title="产品 SEO 配置"
        description={seoFor?.title}
      >
        {seoFor && (
          <SeoPanel
            target="product"
            targetId={seoFor.id}
            targetLabel={seoFor.title}
            seoTitle={seoFor.title}
            seoContent={seoFor.description}
            onSaved={() => {
              flash("SEO 已保存");
              setSeoFor(null);
            }}
            onError={(m) => flash(m, "err")}
          />
        )}
      </Modal>
    </RoleGate>
  );
}

function StatusModal({
  product,
  onClose,
  onApply,
}: {
  product: ProductDto | null;
  onClose: () => void;
  onApply: (p: ProductDto, status: PublishStatus, publishAt?: string) => void;
}) {
  const [publishAt, setPublishAt] = useState("");
  useEffect(() => setPublishAt(""), [product]);
  if (!product) return null;
  const targets = PUBLISH_TRANSITIONS[product.status];
  return (
    <Modal open={!!product} onClose={onClose} title="变更发布状态" description={product.title}>
      <div className="space-y-4">
        <p className="text-sm text-text-soft">
          当前：<Badge tone={PUBLISH_TONE[product.status]}>{PUBLISH_LABEL[product.status]}</Badge>
        </p>
        {targets.includes("SCHEDULED") && (
          <Field label="定时发布时间" hint="切到「定时」时必填">
            <Input type="datetime-local" value={publishAt} onChange={(e) => setPublishAt(e.target.value)} />
          </Field>
        )}
        <div className="flex flex-wrap gap-2">
          {targets.map((t) => (
            <Button
              key={t}
              size="sm"
              variant={t === "ARCHIVED" ? "danger" : "primary"}
              disabled={t === "SCHEDULED" && !publishAt}
              onClick={() =>
                onApply(product, t, t === "SCHEDULED" ? new Date(publishAt).toISOString() : undefined)
              }
            >
              {t === "PUBLISHED" && product.status === "PUBLISHED" ? "重新发布" : `→ ${PUBLISH_LABEL[t]}`}
            </Button>
          ))}
          {targets.length === 0 && <p className="text-sm text-text-soft">无可用跃迁。</p>}
        </div>
      </div>
    </Modal>
  );
}

function CategoryModal({
  open,
  onClose,
  categories,
  onCreated,
  onError,
}: {
  open: boolean;
  onClose: () => void;
  categories: CategoryDto[];
  onCreated: (c: CategoryDto) => void;
  onError: (m: string) => void;
}) {
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [busy, setBusy] = useState(false);

  async function create() {
    if (!name.trim() || !slug.trim()) {
      onError("名称与 slug 必填");
      return;
    }
    setBusy(true);
    try {
      const c = await api.createCategory({ name: name.trim(), slug: slug.trim() });
      onCreated(c);
      setName("");
      setSlug("");
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="产品分类" description="管理商品分类树。">
      <div className="space-y-4">
        <div className="space-y-1">
          {categories.map((c) => (
            <div
              key={c.id}
              className="flex items-center justify-between rounded-lg border border-border bg-surface-2 px-3 py-2 text-sm"
            >
              <span className="text-text">{c.name}</span>
              <span className="font-mono text-xs text-text-soft">/{c.slug}</span>
            </div>
          ))}
          {categories.length === 0 && <p className="text-sm text-text-soft">暂无分类。</p>}
        </div>
        <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
          <Input placeholder="名称" value={name} onChange={(e) => setName(e.target.value)} />
          <Input placeholder="slug" value={slug} onChange={(e) => setSlug(e.target.value)} />
          <Button onClick={create} loading={busy}>
            添加
          </Button>
        </div>
      </div>
    </Modal>
  );
}
