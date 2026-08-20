import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { TenantService } from '../tenant/tenant.service';
import type { ResellerContext } from '../common/contract.types';
import type { CreateTenantDto } from '../tenant/dto';
import type { CreateResellerDto } from './dto';

@Injectable()
export class ResellerService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenants: TenantService,
  ) {}

  async create(dto: CreateResellerDto) {
    const duplicate = await this.prisma.reseller.findUnique({
      where: { slug: dto.slug },
      select: { id: true },
    });
    if (duplicate) throw new ConflictException('Reseller slug 已被占用');

    const reseller = await this.prisma.$transaction(async (tx) => {
      let owner = await tx.user.findUnique({ where: { email: dto.ownerEmail } });
      if (!owner) {
        owner = await tx.user.create({
          data: {
            email: dto.ownerEmail,
            password: bcrypt.hashSync(dto.ownerPassword, 10),
          },
        });
      }
      return tx.reseller.create({
        data: {
          slug: dto.slug,
          name: dto.name,
          memberships: { create: { userId: owner.id, role: 'OWNER' } },
        },
        include: {
          _count: { select: { memberships: true, tenants: true } },
        },
      });
    });
    return this.toDto(reseller);
  }

  async list() {
    const rows = await this.prisma.reseller.findMany({
      orderBy: { createdAt: 'desc' },
      include: { _count: { select: { memberships: true, tenants: true } } },
    });
    return rows.map((row) => this.toDto(row));
  }

  async updateStatus(id: string, status: 'ACTIVE' | 'SUSPENDED') {
    const row = await this.prisma.reseller.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!row) throw new NotFoundException('Reseller 不存在');
    const updated = await this.prisma.reseller.update({
      where: { id },
      data: { status },
      include: { _count: { select: { memberships: true, tenants: true } } },
    });
    return this.toDto(updated);
  }

  async remove(id: string) {
    const row = await this.prisma.reseller.findUnique({
      where: { id },
      include: { _count: { select: { tenants: true } } },
    });
    if (!row) throw new NotFoundException('Reseller 不存在');
    if (row._count.tenants > 0) {
      throw new ConflictException('Reseller 仍有 Workspace，不能删除');
    }
    await this.prisma.reseller.delete({ where: { id } });
    return { id, ok: true as const };
  }

  createWorkspace(ctx: ResellerContext, dto: CreateTenantDto) {
    return this.tenants.createTenant(dto, ctx.resellerId);
  }

  listWorkspaces(ctx: ResellerContext) {
    return this.tenants.listTenants(ctx.resellerId);
  }

  getWorkspace(ctx: ResellerContext, id: string) {
    return this.tenants.getTenantDetail(id, ctx.resellerId);
  }

  private toDto(row: {
    id: string;
    slug: string;
    name: string;
    status: string;
    createdAt: Date;
    _count: { memberships: number; tenants: number };
  }) {
    return {
      id: row.id,
      slug: row.slug,
      name: row.name,
      status: row.status,
      createdAt: row.createdAt.toISOString(),
      memberCount: row._count.memberships,
      workspaceCount: row._count.tenants,
    };
  }
}
