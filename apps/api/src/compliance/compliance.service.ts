import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { TenantContext } from '../common/contract.types';

// 合规:租户数据导出(GDPR/PIPL 访问权 / 数据可携带)。租户作用域,绝不含口令哈希。
// 汇总本租户持有的个人数据:租户联系人、成员(User 邮箱/名)、买家账号、询价买家信息、
// 表单提交(自由字段可能含 PII)。返回可下载 JSON。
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
}
