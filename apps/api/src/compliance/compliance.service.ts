import { BadRequestException, Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { TenantContext } from '../common/contract.types';

// 被擦除字段的墓碑值。保留行、只抹人 —— 单据/流水本身是商业记录,姓名邮箱才是个人数据。
const ERASED = '[已删除]';

const EMAIL_MAX = 254;

export interface ErasureReport {
  email: string;
  customers: number;
  quotes: number;
  formSubmissions: number;
  leads: number;
  leadActivities: number;
}

function normalizeEmail(raw: string): string {
  const v = (raw ?? '').trim().toLowerCase();
  // 不做 RFC 完备校验,只挡住空值与明显非邮箱 —— 这个入参会驱动删除,宁可拒绝也不要误伤。
  if (!v || v.length > EMAIL_MAX || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) {
    throw new BadRequestException('email 不是合法邮箱');
  }
  return v;
}

// 表单 data 是任意深度的自由 JSON,邮箱可能落在任何键/嵌套层里。
// 递归扫描所有字符串值,不区分大小写地找目标邮箱。
function submissionMentionsEmail(data: Prisma.JsonValue, target: string): boolean {
  const seen = new Set<unknown>();
  const walk = (node: unknown): boolean => {
    if (typeof node === 'string') return node.toLowerCase().includes(target);
    if (!node || typeof node !== 'object') return false;
    if (seen.has(node)) return false; // 防御自引用,避免死循环
    seen.add(node);
    return Object.values(node as Record<string, unknown>).some(walk);
  };
  return walk(data);
}

// 合规:租户数据导出(GDPR/PIPL 访问权 / 数据可携带)+ 按邮箱行使删除权。
// 租户作用域,绝不含口令哈希、绝不跨租户。
@Injectable()
export class ComplianceService {
  constructor(private readonly prisma: PrismaService) {}

  async exportTenantData(ctx: TenantContext): Promise<Record<string, unknown>> {
    const tenantId = ctx.tenantId;
    const [tenant, members, customers, quotes, formSubmissions] =
      await Promise.all([
        this.prisma.tenant.findUnique({
          where: { id: tenantId },
          select: {
            slug: true,
            name: true,
            contactName: true,
            contactPhone: true,
            contactEmail: true,
            createdAt: true,
          },
        }),
        this.prisma.membership.findMany({
          where: { tenantId },
          select: {
            role: true,
            user: { select: { email: true, name: true } },
          },
        }),
        // 买家账号:显式 select,绝不含 password 哈希。
        this.prisma.customer.findMany({
          where: { tenantId },
          select: {
            id: true,
            email: true,
            name: true,
            status: true,
            groupId: true,
            createdAt: true,
          },
        }),
        this.prisma.quote.findMany({
          where: { tenantId },
          select: {
            id: true,
            buyerName: true,
            buyerEmail: true,
            status: true,
            customerId: true,
            createdAt: true,
          },
        }),
        this.prisma.formSubmission.findMany({
          where: { tenantId },
          select: { id: true, formId: true, data: true, createdAt: true },
        }),
      ]);

    return {
      exportedAt: new Date().toISOString(),
      tenant,
      counts: {
        members: members.length,
        customers: customers.length,
        quotes: quotes.length,
        formSubmissions: formSubmissions.length,
      },
      members,
      customers,
      quotes,
      formSubmissions,
    };
  }

  // ============================================================
  // 删除权(GDPR 第 17 条 / PIPL 第 47 条):按邮箱抹除一个自然人在本租户的个人数据
  // ============================================================
  //
  // 为什么按**邮箱**而不是按某条记录:数据主体来信说「删掉我的数据」时,他不知道自己
  // 在系统里有几条记录。同一个人可能同时是:买家账号、匿名公开询价的提交人、
  // 若干次表单询盘的填写人,以及由前两者派生出的 CRM 线索。只删其中一处 = 假删除。
  //
  // 覆盖面(全部限定在当前租户内,绝不跨租户):
  //   1. Customer      —— 整行删除(账号本身就是个人数据)
  //   2. Quote         —— buyerName/buyerEmail 洗成墓碑(单据要留作商业记录,人名不留)
  //   3. FormSubmission—— data 是自由 JSON,整体清空 + 打 erasedAt
  //   4. Lead          —— CRM 里的姓名/邮箱/公司/电话副本(不洗这里就是假删除)
  //   5. LeadActivity  —— 只洗**正文里确实出现该邮箱**的那几条流水
  //
  // 有意**不**动的:
  //   - AuditEvent:安全审计日志,只追加、不可改删(节点 6.2 的设计前提)。
  //     保留它属于「合法利益/法律义务」例外,但必须在隐私政策里写明保留期限。
  //   - 已开出的 Order 与金额:商业与税务记录,不含姓名邮箱,不属于删除范围。
  async previewErasure(
    ctx: TenantContext,
    email: string,
  ): Promise<ErasureReport> {
    const target = normalizeEmail(email);
    const tenantId = ctx.tenantId;

    const [customers, quotes, leads] = await Promise.all([
      this.prisma.customer.count({ where: { tenantId, email: target } }),
      this.prisma.quote.count({
        where: { tenantId, buyerEmail: { equals: target, mode: 'insensitive' } },
      }),
      this.prisma.lead.count({
        where: { tenantId, buyerEmail: { equals: target, mode: 'insensitive' } },
      }),
    ]);

    const submissions = await this.findSubmissionIdsByEmail(tenantId, target);
    const activities = await this.prisma.leadActivity.count({
      where: {
        tenantId,
        body: { contains: target, mode: 'insensitive' },
      },
    });

    return {
      email: target,
      customers,
      quotes,
      formSubmissions: submissions.length,
      leads,
      leadActivities: activities,
    };
  }

  // 真正执行。一个事务内做完,避免"删了一半"留下更难解释的中间态。
  async eraseByEmail(ctx: TenantContext, email: string): Promise<ErasureReport> {
    const target = normalizeEmail(email);
    const tenantId = ctx.tenantId;

    // 表单提交的匹配要读出 data 逐条判断(自由 JSON,没法用 SQL 精确匹配),
    // 因此先在事务外算出 id 列表,再在事务内按 id 更新。
    const submissionIds = await this.findSubmissionIdsByEmail(tenantId, target);

    return this.prisma.$transaction(async (tx) => {
      const quotes = await tx.quote.updateMany({
        where: { tenantId, buyerEmail: { equals: target, mode: 'insensitive' } },
        data: { buyerName: ERASED, buyerEmail: ERASED },
      });

      const leads = await tx.lead.updateMany({
        where: { tenantId, buyerEmail: { equals: target, mode: 'insensitive' } },
        data: {
          buyerName: ERASED,
          buyerEmail: ERASED,
          buyerCompany: null,
          buyerPhone: null,
        },
      });

      // 只洗正文里确实出现该邮箱的流水:跟进记录是商业过程记录,
      // 无差别清空会把「什么时候联系过、谈到哪一步」一并抹掉,属于过度删除。
      const activities = await tx.leadActivity.updateMany({
        where: { tenantId, body: { contains: target, mode: 'insensitive' } },
        data: { body: ERASED },
      });

      let formSubmissions = 0;
      if (submissionIds.length) {
        const res = await tx.formSubmission.updateMany({
          where: { id: { in: submissionIds }, tenantId },
          data: { data: {}, erasedAt: new Date() },
        });
        formSubmissions = res.count;
      }

      // 买家账号整行删除放最后:它被 Quote.customerId 以 SetNull 引用,
      // 先洗完询价再删,避免删除后还要回头找那些行。
      const customers = await tx.customer.deleteMany({
        where: { tenantId, email: target },
      });

      return {
        email: target,
        customers: customers.count,
        quotes: quotes.count,
        formSubmissions,
        leads: leads.count,
        leadActivities: activities.count,
      };
    });
  }

  // 表单提交的 data 是租户自定义字段的自由 JSON,邮箱可能落在任何一个键上
  // (email / contact_email / 邮箱 …),所以只能读出来逐条比对值。
  // 限定本租户 + 未擦除过的行;比对不区分大小写。
  private async findSubmissionIdsByEmail(
    tenantId: string,
    target: string,
  ): Promise<string[]> {
    const rows = await this.prisma.formSubmission.findMany({
      where: { tenantId, erasedAt: null },
      select: { id: true, data: true },
    });
    return rows
      .filter((row) => submissionMentionsEmail(row.data, target))
      .map((row) => row.id);
  }
}
