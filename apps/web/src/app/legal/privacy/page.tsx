import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "隐私政策 — Site Builder Studio",
  description: "Site Builder Studio 隐私政策(模板草稿)。",
};

// 平台级隐私政策。⚠️ 模板草稿:不构成最终法律条款,正式版本以公司法务审定为准。
export default function PrivacyPage() {
  return (
    <article className="space-y-6">
      <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-700 dark:text-amber-300">
        ⚠️ 本文为<strong>模板草稿</strong>,仅用于占位与结构参考,<strong>不构成最终法律条款</strong>。
        正式版本须由 <strong>[公司主体名称]</strong> 法务审定后发布;文中占位项需替换为真实信息,
        并按实际的数据处理活动、地区适用法(如 GDPR / 中国个人信息保护法)与子处理方清单核对。
      </div>

      <header>
        <h1 className="text-2xl font-extrabold">隐私政策</h1>
        <p className="mt-1 text-sm text-text-soft">最后更新:[待填日期]</p>
      </header>

      <Section n="1" title="我们收集的信息">
        <ul className="list-disc space-y-1 pl-5">
          <li>账户信息:注册与登录所需的邮箱、姓名及加密存储的口令。</li>
          <li>租户内容:您在平台创建的站点、产品、文章、页面、表单等。</li>
          <li>终端客户数据:您经由本服务处理的买家账号、询价联系人(姓名/邮箱)、表单提交内容等——就此部分我们作为<strong>受托处理方</strong>,您为个人信息处理者/控制者。</li>
          <li>使用与日志数据:请求日志、requestId、用量计量记录、必要的安全与审计信息。</li>
        </ul>
      </Section>

      <Section n="2" title="我们如何使用信息">
        用于提供与维护服务、计量与结算 AI 用量、保障安全与防滥用、履行法律义务及在您同意范围内改进服务。
        我们不将您的个人信息用于与上述目的无关的用途。
      </Section>

      <Section n="3" title="第三方与子处理方">
        为提供服务,我们可能使用子处理方,包括但不限于:AI 供应商(如 Anthropic / OpenAI / Google,用于文本与图像生成)、
        邮件送达服务、对象存储与 CDN / 自定义域名服务(如 Cloudflare)、以及云主机。上线前应在此列明真实清单与所在地区。
      </Section>

      <Section n="4" title="您的权利(访问 / 导出 / 删除)">
        在适用法律范围内,您有权访问、更正、导出与删除个人信息:
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li><strong>数据导出</strong>:租户 OWNER 可在后台导出本站持有的个人数据(成员、买家账号、询价、表单提交)为 JSON。</li>
          <li><strong>删除权</strong>:可在后台删除买家账号,系统将删除其账号并抹除其历史询价中的个人数据;注销整个租户将级联删除其全部数据。</li>
          <li>其他请求(更正、限制处理等)可联系 <strong>[联系邮箱]</strong> 办理,我们将在 [N] 日内响应。</li>
        </ul>
      </Section>

      <Section n="5" title="数据留存与安全">
        我们仅在实现目的所必需及法律要求的期限内保留个人信息。安全措施包括传输加密、口令加盐哈希、多租户数据隔离、
        访问控制与限流等;但没有任何系统能保证绝对安全。
      </Section>

      <Section n="6" title="跨境传输 / Cookie / 变更">
        如涉及跨境传输,我们将按适用法采取合规保障措施。本服务使用必要的登录与安全 Cookie。本政策更新后将在本页公布,
        重大变更将以合理方式通知。
      </Section>

      <Section n="7" title="联系我们">
        如对本政策或您的个人信息有任何疑问或请求,请联系 <strong>[联系邮箱]</strong>(数据保护负责人:[姓名/职务])。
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
