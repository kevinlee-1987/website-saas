import Link from 'next/link';
import { MarketingShell } from '@/components/marketing/MarketingShell';
import type { Metadata } from 'next';
import { canonicalFor } from '@/lib/marketing/site-url';

// 此前这页没有任何 metadata,于是继承了 root layout 的 fallback ——
// title 是「Site Builder Studio」、description 是「多租户建站 SAAS — 租户后台」。
// 它有 420 个中文字的实质内容(开通、退款、AI 异常流程),却在搜索结果里写着「租户后台」。
export async function generateMetadata(): Promise<Metadata> {
  return {
    title: '开通与使用帮助',
    description:
      '怎么申请开通、多久回复、怎么付款与退款、AI 生成失败怎么办。开通由服务人员人工确认，不绑卡，不会自动扣款。',
    alternates: { canonical: await canonicalFor('/help') },
  };
}

export default function HelpPage() {
  const contact = process.env.NEXT_PUBLIC_CONTACT_URL?.trim();
  const validContact = contact && /^(https:\/\/|mailto:|tel:)/i.test(contact) ? contact : null;
  return <MarketingShell><div className="mx-auto max-w-3xl space-y-8 px-6 py-12 text-text">
    <h1 className="text-3xl font-bold">开通与使用帮助</h1>
    <section className="space-y-3"><h2 className="text-xl font-semibold">申请开通 / 升级 / 续费</h2><p>本站采用人工收款。先与服务人员确认套餐、站点数量、AI 额度、金额和服务起止时间，再按确认的方式付款。请勿只凭页面参考价转账。到账核实后由服务人员开通，系统不会自动扣款。</p><p>还没有账号？<Link href="/signup" className="text-brand underline">在线填写开通申请</Link>，服务人员会在 1 个工作日内联系你；套餐与参考价见<Link href="/pricing" className="text-brand underline">定价页</Link>。</p></section>
    <section className="space-y-3"><h2 className="text-xl font-semibold">保存与发布</h2><p>保存内容只更新工作草稿；发布后访客才能看到。已有网站修改后使用“重新发布”。主题、导航等站点设置保存后会立即生效，请先预览。</p></section>
    <section className="space-y-3"><h2 className="text-xl font-semibold">取消 / 退款 / 账号恢复</h2><p>请提供账号邮箱、站点名称、原收款流水号和具体请求。服务人员核实身份及商务约定后办理并登记处理结果。不要发送密码、验证码或完整银行卡信息。退款不会由本页面自动执行。</p></section>
    <section className="space-y-3"><h2 className="text-xl font-semibold">AI 生成异常</h2><p>请保留任务编号、发生时间和错误提示。重试前先查看任务结果，避免重复提交。内容需核对企业事实、联系方式和产品参数后再发布。</p></section>
    {validContact ? <a href={validContact} className="inline-block rounded-lg bg-brand px-6 py-3 font-semibold text-brand-fg">联系服务人员</a> : <p role="status" className="rounded border border-border p-4">当前环境尚未配置对外联系方式，暂不接受新客户付款。已有测试用户请联系提供账号的人员。</p>}
    <p className="text-sm text-text-soft">处理时效与退款条件以开通前确认的商务约定为准。</p>
  </div></MarketingShell>;
}
