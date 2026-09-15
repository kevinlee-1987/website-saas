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
      // 向导三步(brief / proposals / apply)各有自己的输出形态,service 侧
      // validateSiteOutput 会按 step 硬校验 —— stub 必须按 META.step 分流,
      // 否则本地/CI 永远走不到"校验通过"这条路,向导整条链路无从验证。
      const desc = meta.businessDesc ?? '示例业务';
      const step: string = meta.step ?? 'generate';
      if (step === 'brief') {
        return JSON.stringify({
          brief: `「${desc}」面向海外 B2B 采购商,主营定制化产品,强调交期与品质稳定。`,
          questions: ['主要目标市场是哪些国家?', '偏好稳重还是现代的视觉风格?', '有无必须展示的资质认证?'],
          suggestedName: '示例品牌',
        });
      }
      if (step === 'proposals') {
        const n = Math.min(Math.max(meta.count ?? 3, 2), 3);
        const styles = [
          { name: '现代极简', style: 'minimal', primary: '#2A4FDD', bg: '#FFFFFF', heroLayout: 'minimal', variantFamily: 'minimal' },
          { name: '工业稳重', style: 'industrial', primary: '#1F2937', bg: '#F3F4F6', heroLayout: 'split', variantFamily: 'classic' },
          { name: '活力鲜明', style: 'bold', primary: '#DC2626', bg: '#0F172A', heroLayout: 'fullbleed', variantFamily: 'bold' },
        ];
        return JSON.stringify({
          proposals: styles.slice(0, n).map((s) => ({
            name: s.name,
            style: s.style,
            description: `以「${s.name}」风格呈现「${desc}」的示例方案。`,
            theme: { primary: s.primary, bg: s.bg, navLayout: 'left', heroLayout: s.heroLayout, cardLayout: 'soft', fontHead: 'inter', fontBody: 'inter', typeScale: 'normal', spacing: 'normal', radius: 8 },
            variantFamily: s.variantFamily,
            sampleHeadline: `${desc} —— 稳定交付的合作伙伴`,
            structure: ['首页', '产品', '关于我们', '联系我们'],
          })),
        });
      }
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
      // apply 步骤还要编排 1 个首页(合法区块类型 + 变体,过 sanitizeBlocks)。
      const pages =
        step === 'apply'
          ? [
              {
                title: 'Home',
                slug: 'home',
                blocks: [
                  { type: 'hero', variant: 'split', props: { heading: `${desc}`, subheading: '稳定交付、可定制、支持小批量试单。', ctaLabel: '立即询价', ctaUrl: '/contact' } },
                  { type: 'features', variant: 'grid-3', props: { heading: '为什么选择我们' } },
                  { type: 'cta', variant: 'band', props: { heading: '获取报价', body: '留下需求,24 小时内回复。', buttonLabel: '联系我们', buttonUrl: '/contact' } },
                ],
              },
            ]
          : undefined;
      return JSON.stringify({
        theme: { primary: '#2A4FDD', bg: '#0F172A' },
        products,
        posts,
        ...(pages ? { pages } : {}),
      });
    }
    case 'chat': {
      const msg = meta.message ?? '';
      return `感谢您的咨询。关于「${String(msg).slice(0, 80)}」,我们很乐意为您提供产品与询价支持,稍后客服会跟进。`;
    }
    case 'article': {
      // 自动化文章(增长第二期)。stub 必须产出**带引用标记**的正文,
      // 否则来源核验永远判 0 分,"达标即自动发布"这条路径在本地就无从验证。
      //
      // 关键:只引用 META.factIds 里真实存在的 id,且句子里的数字直接取自事实原文
      // (meta.factNumbers[id]),这样 stub 产物是"诚实"的——
      // 它模拟的是一个守规矩的模型,而不是顺手把核验绕过去。
      const title = String(meta.title ?? '文章');
      const factIds: string[] = Array.isArray(meta.factIds) ? meta.factIds : [];
      const factNumbers: Record<string, string[]> =
        meta.factNumbers && typeof meta.factNumbers === 'object' ? meta.factNumbers : {};

      // 标题里带 __FABRICATE__ 时,故意造一句**无出处的参数** ——
      // 这是一个刻意留的测试缝:模拟"模型不守规矩"这种外部行为,
      // 好让 e2e 能验证核验闸门真的拦得住、且不会自动发出去。
      // stub 只在未配任何 provider key 时才会被用到,生产路径走不到这里。
      const fabricate = title.includes('__FABRICATE__');

      const paras: string[] = [
        `## ${title}`,
        `采购方在选型时最常问的就是这几个具体问题。下面按我们实际能提供的条件逐条说明。`,
      ];
      for (const id of factIds.slice(0, 6)) {
        const nums = Array.isArray(factNumbers[id]) ? factNumbers[id] : [];
        // 有数字就把数字写进句子(并引用其出处),没数字就只做定性陈述。
        paras.push(
          nums.length
            ? `就这一项而言,我们的对应参数是 ${nums[0]}[[${id}]],可直接用于比价与打样确认。`
            : `这一点我们可以明确承诺[[${id}]],不需要客户再来回确认。`,
        );
      }
      if (fabricate) {
        paras.push('此外,我们的工厂年产能达到 200 万件,交付从未延误。');
      }
      paras.push('如需完整规格书或打样,请通过站内询价表单联系我们。');
      return paras.join('\n\n');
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
