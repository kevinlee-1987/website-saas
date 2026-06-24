// 各 provider 无 key 时复用的 stub 文本生成。
// service 层把结构化标记塞进 prompt(<<META>>...<<\/META>>),stub 据此回显规整 JSON / 文本,
// 让计量/扣费链路本地可测(无需真 key),且 e2e 不依赖任何外部网络。
//
// 注意:provider 层不感知 AiFeature(那是 service 的概念),这里从 META.feature 推断输出形态。

function parseStubMeta(prompt: string): Record<string, any> {
  const m = prompt.match(/<<META>>([\s\S]*?)<<\/META>>/);
  if (!m) return {};
  try {
    return JSON.parse(m[1]);
  } catch {
    return {};
  }
}

// 返回与各 feature 对应的合理 JSON / 文本样例(沿用原 ClaudeService.stubText 风格)。
export function buildStubText(system: string | undefined, prompt: string): string {
  const meta = parseStubMeta(prompt);
  const feature: string = meta.feature ?? '';

  switch (feature) {
    case 'content': {
      const brief = meta.brief ?? prompt.slice(0, 120);
      return `【${meta.kind ?? '内容'}】围绕"${brief}"为您生成的文案：\n\n${brief}——以${meta.tone ?? '专业'}的语气呈现核心卖点，突出价值与差异化，引导用户行动。`;
    }
    case 'seo': {
      const title = meta.title ?? '示例标题';
      return JSON.stringify({
        metaTitle: `${title} | 精选推荐`.slice(0, 60),
        metaDesc: `${title}：了解核心要点、优势与适用场景，助您快速做出决策。`.slice(0, 155),
        keywords: [title, `${title} 推荐`, `${title} 价格`].slice(0, 6),
      });
    }
    case 'topic': {
      const industry = meta.industry ?? '通用';
      const n = Math.min(Math.max(meta.count ?? 5, 1), 10);
      const topics = Array.from({ length: n }, (_, i) => ({
        title: `${industry}行业洞察 #${i + 1}`,
        angle: i % 2 === 0 ? '趋势解读' : '实操指南',
        score: 90 - i * 3,
      }));
      return JSON.stringify({ topics });
    }
    case 'product_opt': {
      const title = meta.title ?? '产品';
      return JSON.stringify({
        title: `${title}（升级版）`,
        description: `${meta.description ?? title}——重新打磨的描述，强调使用场景、核心收益与信任背书，提升转化。`,
        suggestions: [
          '补充 3 张高清细节图',
          '在标题中加入核心关键词',
          '添加用户评价与使用场景',
        ],
      });
    }
    case 'translate': {
      // stub 不会真翻译:回显原文(去 META),保证非空 + 计量可测。
      const text = meta.text ?? '';
      return `[${meta.targetLang ?? 'xx'}] ${String(text).slice(0, 4000)}`;
    }
    case 'site_gen': {
      // 返回与 service 期望一致的结构化整站 JSON(确定性,供本地/CI 跑通建资源链路)。
      const desc = meta.businessDesc ?? '示例业务';
      const pc = Math.min(Math.max(meta.productCount ?? 3, 1), 8);
      const qc = Math.min(Math.max(meta.postCount ?? 2, 1), 5);
      const products = Array.from({ length: pc }, (_, i) => ({
        title: `示例产品 ${i + 1}`,
        slug: `demo-product-${i + 1}`,
        description: `围绕「${desc}」的示例产品 ${i + 1} 描述。`,
        moq: 10 * (i + 1),
        leadTime: '15-30 天',
        variants: [
          {
            sku: `DEMO-${i + 1}-A`,
            attrs: { color: 'black', size: 'M' },
            basePrice: `${(i + 1) * 10}.00`,
          },
        ],
      }));
      const posts = Array.from({ length: qc }, (_, i) => ({
        title: `示例文章 ${i + 1}`,
        slug: `demo-post-${i + 1}`,
        excerpt: `关于「${desc}」的示例文章 ${i + 1} 摘要。`,
        content: `# 示例文章 ${i + 1}\n\n围绕「${desc}」生成的示例正文内容。`,
      }));
      return JSON.stringify({
        theme: { primary: '#4F46E5', bg: '#0F172A' },
        products,
        posts,
      });
    }
    case 'chat': {
      const msg = meta.message ?? '';
      return `感谢您的咨询。关于「${String(msg).slice(0, 80)}」,我们很乐意为您提供产品与询价支持,稍后客服会跟进。`;
    }
    case 'agent': {
      // Agent 规划:据指令 + 快照产出确定性计划 JSON(供本地/CI 跑通 plan→execute 链路)。
      // 真实模型会自行规划;stub 仅覆盖几类常见意图,保证非空、可校验。
      const msg = String(meta.message ?? '');
      const products: any[] = Array.isArray(meta.products) ? meta.products : [];
      const actions: any[] = [];

      // 折扣意图:「打N折」/「打折」/「discount」→ 把所有产品价格按比例下调。
      const zheMatch = msg.match(/打\s*([0-9]+(?:\.[0-9]+)?)\s*折/);
      const wantsDiscount = /折|discount|降价/i.test(msg);
      if (wantsDiscount) {
        // 「8折」= ×0.8;无明确数字时默认 8 折。
        const ratio = zheMatch ? Math.min(Math.max(Number(zheMatch[1]) / 10, 0), 1) : 0.8;
        for (const p of products) {
          const cur = Number(p?.price) || 0;
          if (cur <= 0) continue;
          actions.push({
            tool: 'set_product_price',
            args: { productId: p.id, price: Math.round(cur * ratio * 100) / 100 },
          });
        }
        return JSON.stringify({
          summary: `将 ${actions.length} 个产品价格按 ${ratio * 10} 折调整。`,
          actions,
        });
      }

      // 下架意图:「下架」/「归档」→ 全部产品置 ARCHIVED。
      if (/下架|归档|archive/i.test(msg)) {
        for (const p of products) {
          actions.push({
            tool: 'set_product_status',
            args: { productId: p.id, status: 'ARCHIVED' },
          });
        }
        return JSON.stringify({
          summary: `将 ${actions.length} 个产品下架(归档)。`,
          actions,
        });
      }

      // 建页意图:「建/新建...页面」→ create_page。
      if (/建.*页|页面|促销页|landing|page/i.test(msg)) {
        const slugMatch = msg.match(/[a-z0-9-]{2,80}/i);
        const slug = (slugMatch ? slugMatch[0] : 'promo')
          .toLowerCase()
          .replace(/[^a-z0-9-]/g, '-')
          .replace(/-+/g, '-')
          .replace(/^-+|-+$/g, '')
          .slice(0, 80) || 'promo';
        return JSON.stringify({
          summary: '新建一个促销页面。',
          actions: [
            {
              tool: 'create_page',
              args: { title: '促销活动', slug },
            },
          ],
        });
      }

      // 未识别意图:返回澄清(actions 空)。
      return JSON.stringify({
        summary: '',
        actions: [],
        clarification: '请更具体地描述要操作的产品或页面,例如「把所有产品打8折」。',
      });
    }
    default:
      // 未知形态:回显裁剪后的输入,保证确定性、非空。
      return `[stub] ${prompt.replace(/<<META>>[\s\S]*?<<\/META>>/, '').trim().slice(0, 200)}`;
  }
}
