import type { Metadata } from "next";
import { canonicalFor } from "@/lib/marketing/site-url";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: "隐私政策",
    description:
      "Site Builder Studio 的隐私政策：收集哪些信息、如何使用、第三方子处理方、你的访问导出删除权与数据留存期限。",
    alternates: { canonical: await canonicalFor("/legal/privacy") },
    // 页顶仍有「模板草稿」横幅,法务定稿前不该被收录 —— 草稿状态 + 实质承诺
    // (30 天退款、12 个月责任上限)并存,法律上比单纯占位更危险。
    robots: { index: false, follow: true },
  };
}

// 平台级隐私政策。⚠️ 模板草稿:不构成最终法律条款,正式版本以公司法务审定为准。
export default function PrivacyPage() {
  return (
    <article className="space-y-6">
      <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-700 dark:text-amber-300">
        ⚠️ 本文为<strong>模板草稿</strong>，仅用于占位与结构参考，<strong>不构成最终法律条款</strong>。
        正式版本须由 <strong>湖北采纳品牌管理有限公司</strong> 法务审定后发布，
        并按实际的数据处理活动、地区适用法(如 GDPR / 中国个人信息保护法)与子处理方清单核对。
      </div>

      <header>
        <h1 className="text-2xl font-extrabold">隐私政策</h1>
        <p className="mt-1 text-sm text-text-soft">最后更新：2026-09-16</p>
      </header>

      <Section n="1" title="我们收集的信息">
        <ul className="list-disc space-y-1 pl-5">
          <li>账户信息：注册与登录所需的邮箱、姓名及加密存储的口令。</li>
          <li>租户内容：您在平台创建的站点、产品、文章、页面、表单等。</li>
          <li>终端客户数据：您经由本服务处理的买家账号、询价联系人(姓名/邮箱)、表单提交内容等——就此部分我们作为<strong>受托处理方</strong>，您为个人信息处理者/控制者。</li>
          <li>使用与日志数据：请求日志、requestId、用量计量记录、必要的安全与审计信息。</li>
        </ul>
      </Section>

      <Section n="2" title="我们如何使用信息">
        用于提供与维护服务、计量与结算 AI 用量、保障安全与防滥用、履行法律义务及在您同意范围内改进服务。
        我们不将您的个人信息用于与上述目的无关的用途。
      </Section>

      <Section n="3" title="第三方与子处理方">
        为提供服务，我们可能使用子处理方，包括但不限于：AI 供应商(如 Anthropic / OpenAI / Google，用于文本与图像生成)、
        邮件送达服务、对象存储与 CDN / 自定义域名服务(如 Cloudflare)、以及云主机。上线前应在此列明真实清单与所在地区。
      </Section>

      <Section n="4" title="您的权利(访问 / 导出 / 删除)">
        在适用法律范围内，您有权访问、更正、导出与删除个人信息：
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li><strong>数据导出</strong>：租户 OWNER 可在后台导出本站持有的个人数据(成员、买家账号、询价、表单提交)为 JSON。</li>
          <li><strong>删除权</strong>：可在后台删除买家账号，系统将删除其账号并抹除其历史询价中的个人数据；注销整个租户将级联删除其全部数据。</li>
          <li>其他请求(更正、限制处理等)可联系 <strong>kevin@kevinlee87.com</strong> 办理，我们将在 15 个工作日内响应。</li>
        </ul>
      </Section>

      {/* 下面这几个期限**必须与代码实际行为一致**,改代码就要回来改这里：
          · 审计日志 —— apps/api/src/audit/audit.service.ts 的 AUDIT_RETENTION_MONTHS
          · 搜索数据 —— apps/api/src/growth/gsc.service.ts 的 RETENTION_MONTHS
          写着一套、做着另一套,比不写更糟:那是可被追责的不实陈述。
          具体月数属于需法务确认的商业决定,确认后同时改代码常量与本页。 */}
      <Section n="5" title="数据留存与安全">
        我们仅在实现目的所必需及法律要求的期限内保留个人信息。具体而言：
        <ul className="mt-3 list-disc space-y-1 pl-5">
          <li>
            <strong>安全审计日志</strong>(登录、权限变更等操作记录，含操作者邮箱与 IP):
            保留 <strong>24 个月</strong>，到期自动清理。
            该类记录用于安全取证与合规追溯，属于我们的合法利益；
            <strong>因此在你行使删除权后仍会保留至上述期限届满</strong>。
          </li>
          <li>
            <strong>搜索表现数据</strong>(关键词、页面、点击量等，不含个人身份信息):
            滚动保留 13 个月，到期自动清理。
          </li>
          <li>
            <strong>其他个人信息</strong>：在账号存续期间保留；账号注销或你行使删除权后，
            按《数据主体权利》一节所述处理。
          </li>
        </ul>
        <p className="mt-3">
          安全措施包括传输加密、口令加盐哈希、多租户数据隔离、访问控制与限流等；
          但没有任何系统能保证绝对安全。
        </p>
      </Section>

      <Section n="6" title="跨境传输 / Cookie / 变更">
        如涉及跨境传输，我们将按适用法采取合规保障措施。本服务使用必要的登录与安全 Cookie。本政策更新后将在本页公布，
        重大变更将以合理方式通知。
      </Section>

      <Section n="7" title="联系我们">
        如对本政策或您的个人信息有任何疑问或请求，请联系 <strong>kevin@kevinlee87.com</strong>(数据保护负责人：Kevin，平台负责人)。
      </Section>
    </article>
  );
}

function Section({ n, title, children }: { n: string; title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="text-lg font-bold">{n}. {title}</h2>
      <div className="text-sm leading-relaxed text-text-soft">{children}</div>
    </section>
  );
}
