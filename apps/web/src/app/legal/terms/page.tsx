import type { Metadata } from "next";
import { canonicalFor } from "@/lib/marketing/site-url";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: "服务条款",
    description:
      "Site Builder Studio 的服务条款：服务范围、账户责任、费用与计量、退款、知识产权与适用法律。",
    alternates: { canonical: await canonicalFor("/legal/terms") },
    // 页顶仍有「模板草稿」横幅,法务定稿前不该被收录 —— 草稿状态 + 实质承诺
    // (30 天退款、12 个月责任上限)并存,法律上比单纯占位更危险。
    robots: { index: false, follow: true },
  };
}

// 平台级服务条款。⚠️ 模板草稿:不构成最终法律条款,正式版本以公司法务审定为准。
// 主体/联系方式/管辖已填(2026-09-16);责任上限月数为暂定值,以法务审定为准。
export default function TermsPage() {
  return (
    <article className="space-y-6">
      <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-700 dark:text-amber-300">
        ⚠️ 本文为<strong>模板草稿</strong>，仅用于占位与结构参考，<strong>不构成最终法律条款</strong>。
        正式版本须由 <strong>湖北采纳品牌管理有限公司</strong> 法务审定后发布。
      </div>

      <header>
        <h1 className="text-2xl font-extrabold">服务条款</h1>
        <p className="mt-1 text-sm text-text-soft">最后更新：2026-09-16</p>
      </header>

      <Section n="1" title="条款接受">
        您访问或使用 Site Builder Studio(以下称“本服务”，由湖北采纳品牌管理有限公司提供)即表示您已阅读、理解并同意受本条款约束。
        若您代表某组织使用，您声明有权代表该组织接受本条款。
      </Section>

      <Section n="2" title="服务说明">
        本服务是面向 B2B 的多租户建站与白标转售平台，提供模板建站、产品展示、询价报价、多语言 SEO 及 AI 辅助生成等能力。
        我们可能不时新增、变更或下线部分功能；重大变更将通过合理方式通知。
      </Section>

      <Section n="3" title="账户与责任">
        您须对账户凭据保密，并对账户下发生的一切活动负责。您应确保发布的内容、上传的素材与经由本服务处理的终端客户数据
        合法合规，并已取得必要授权。发现未授权使用应立即通知我们。
      </Section>

      <Section n="4" title="可接受使用">
        您不得利用本服务从事违法、侵权、发送垃圾信息、传播恶意代码、规避计量或安全机制、或损害本服务及他人权益的行为。
        我们保留对违规内容或账户采取限制、暂停或终止的权利。
      </Section>

      <Section n="5" title="费用与计量">
        套餐订阅费用与 AI 用量按公示价目(见定价页)计收；AI 功能按 credits 逐次计量，失败或明显错误的结果不计费。
        具体价格、权益与结算方式以正式商务约定为准。<br />
        <strong>退款</strong>：套餐订阅自付款之日起 30 天内可申请退款，退还未使用部分对应的费用；已消耗的 AI credits 及已交付的定制服务不予退还。
      </Section>

      <Section n="6" title="知识产权">
        本服务的软件、界面与品牌归 湖北采纳品牌管理有限公司 及/或其许可方所有。您对自有内容保留权利，并授予我们为提供服务所必需的
        有限许可(如存储、处理、展示您的站点内容)。
      </Section>

      <Section n="7" title="免责与责任限制">
        本服务按“现状”与“现有”提供。在适用法律允许的最大范围内，我们不对适销性、特定用途适用性作默示担保；
        对间接、偶然或后果性损失不承担责任，累计责任以您在事发前 12 个月支付的费用为限。
      </Section>

      <Section n="8" title="终止">
        您可随时停止使用并注销账户。若您严重违反本条款，我们可暂停或终止服务。终止后，数据的导出与删除按隐私政策与
        约定的留存策略处理。
      </Section>

      <Section n="9" title="条款变更与适用法律">
        我们可能更新本条款，更新后继续使用即视为接受。本条款适用中华人民共和国法律，争议由浙江省杭州市有管辖权的人民法院管辖。
      </Section>

      <Section n="10" title="联系我们">
        对本条款有疑问，请联系 <strong>kevin@kevinlee87.com</strong>。
      </Section>
    </article>
  );
}

function Section({ n, title, children }: { n: string; title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="text-lg font-bold">{n}. {title}</h2>
      <p className="text-sm leading-relaxed text-text-soft">{children}</p>
    </section>
  );
}
