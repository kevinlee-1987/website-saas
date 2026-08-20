import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { TenantContext } from '../common/contract.types';
import type { ResolvedTenant } from '../common/request.types';
import {
  FIELD_KEY_RE,
  FORM_FIELD_TYPES,
  FormFieldType,
  SubmitFormDto,
  UpsertFormDto,
} from './dto';
import { EntitlementService } from '../billing/entitlement.service';
import { CrmService } from '../crm/crm.service';

const P2002 = 'P2002';

// fields 上限与各项限长(对齐任务规约)
const MAX_FIELDS = 30;
const MAX_LABEL = 100;
const MAX_OPTIONS = 50;
const MAX_OPTION_LEN = 100;

// 提交值限长(每个字段值)
const MAX_VALUE_LEN = 2000;

// 看提交默认/封顶条数
const DEFAULT_SUBMISSION_LIMIT = 100;
const MAX_SUBMISSION_LIMIT = 500;

// email 字段简单格式校验(提交时用,不追求 RFC 完备,挡住明显非法)
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// 规范化后的字段定义(已校验)
interface NormalizedField {
  key: string;
  label: string;
  type: FormFieldType;
  required: boolean;
  options?: string[];
}

@Injectable()
export class FormService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly entitlements: EntitlementService,
    private readonly crm: CrmService,
  ) {}

  // ---------- 管理:CRUD(tenantId 隔离) ----------
  async listForms(ctx: TenantContext) {
    const forms = await this.prisma.form.findMany({
      where: { tenantId: ctx.tenantId },
      orderBy: { createdAt: 'desc' },
    });
    return forms.map((f) => this.toFormDto(f));
  }

  async getForm(ctx: TenantContext, id: string) {
    const form = await this.prisma.form.findFirst({
      where: { id, tenantId: ctx.tenantId },
    });
    if (!form) throw new NotFoundException('表单不存在');
    return this.toFormDto(form);
  }

  async createForm(ctx: TenantContext, dto: UpsertFormDto) {
    const fields = this.validateFields(dto.fields);
    try {
      const form = await this.entitlements.withCreatePermit(
        ctx.tenantId,
        'forms',
        (tx) => tx.form.create({
          data: {
          tenantId: ctx.tenantId,
          name: dto.name,
          slug: dto.slug,
          fields: fields as unknown as Prisma.InputJsonValue,
          },
        }),
      );
      return this.toFormDto(form);
    } catch (e) {
      this.handleUnique(e, 'slug 已存在(租户内唯一)');
    }
  }

  async updateForm(ctx: TenantContext, id: string, dto: UpsertFormDto) {
    // 越权防护:表单必须属于当前租户
    const existing = await this.prisma.form.findFirst({
      where: { id, tenantId: ctx.tenantId },
      select: { id: true },
    });
    if (!existing) throw new NotFoundException('表单不存在');

    const fields = this.validateFields(dto.fields);
    try {
      const form = await this.prisma.form.update({
        where: { id },
        data: {
          name: dto.name,
          slug: dto.slug,
          fields: fields as unknown as Prisma.InputJsonValue,
        },
      });
      return this.toFormDto(form);
    } catch (e) {
      this.handleUnique(e, 'slug 已存在(租户内唯一)');
    }
  }

  // ---------- 看提交(ADMIN+,本租户,近若干条) ----------
  async listSubmissions(ctx: TenantContext, id: string, take?: number) {
    // 先确认 form 属于本租户(否则跨租户可枚举他人 formId)
    const form = await this.prisma.form.findFirst({
      where: { id, tenantId: ctx.tenantId },
      select: { id: true },
    });
    if (!form) throw new NotFoundException('表单不存在');

    const limit = Math.min(
      MAX_SUBMISSION_LIMIT,
      Math.max(1, Math.floor(take ?? 0) || DEFAULT_SUBMISSION_LIMIT),
    );

    const rows = await this.prisma.formSubmission.findMany({
      // 双重 scope:tenantId + formId,绝不跨租户
      where: { tenantId: ctx.tenantId, formId: id },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
    return rows.map((r) => this.toSubmissionDto(r));
  }

  // ---------- 公开:返字段定义供前端渲染 ----------
  // 多租户隔离铁律:tenantId 一律取 resolved.tenantId,绝不信任 query/param。
  async getPublicFormBySlug(resolved: ResolvedTenant, slug: string) {
    const form = await this.prisma.form.findFirst({
      where: { tenantId: resolved.tenantId, slug },
    });
    if (!form) throw new NotFoundException('表单不存在');
    return this.toFormDto(form);
  }

  // ---------- 公开:提交(按 fields 定义校验 + 清洗) ----------
  async submitForm(resolved: ResolvedTenant, slug: string, dto: SubmitFormDto) {
    const form = await this.prisma.form.findFirst({
      where: { tenantId: resolved.tenantId, slug },
    });
    if (!form) throw new NotFoundException('表单不存在');

    const fields = this.normalizeStoredFields(form.fields);
    const incoming = dto.data ?? {};
    if (typeof incoming !== 'object' || Array.isArray(incoming)) {
      throw new BadRequestException('data 必须是对象');
    }

    // 只接受定义内的 key,丢弃多余;逐字段限长/必填/email 校验。
    const cleaned: Record<string, string> = {};
    for (const field of fields) {
      const raw = (incoming as Record<string, unknown>)[field.key];

      // 缺失或空
      if (raw === undefined || raw === null || raw === '') {
        if (field.required) {
          throw new BadRequestException(`字段 ${field.key} 为必填`);
        }
        continue;
      }

      if (typeof raw !== 'string') {
        throw new BadRequestException(`字段 ${field.key} 的值必须是字符串`);
      }
      if (raw.length > MAX_VALUE_LEN) {
        throw new BadRequestException(`字段 ${field.key} 值超长(<=${MAX_VALUE_LEN})`);
      }
      if (field.type === 'email' && !EMAIL_RE.test(raw)) {
        throw new BadRequestException(`字段 ${field.key} 不是合法邮箱`);
      }
      if (field.type === 'select') {
        const opts = field.options ?? [];
        if (!opts.includes(raw)) {
          throw new BadRequestException(`字段 ${field.key} 的值不在可选项内`);
        }
      }
      cleaned[field.key] = raw;
    }

    const created = await this.prisma.formSubmission.create({
      data: {
        tenantId: resolved.tenantId,
        formId: form.id,
        data: cleaned as unknown as Prisma.InputJsonValue,
      },
    });

    // 节点 7.2:表单询盘 → CRM 线索(派生数据,内部已吞异常,不阻断提交)。
    await this.crm.captureFromFormSubmission(
      resolved.tenantId,
      { id: created.id, data: cleaned },
      form.name,
    );

    return this.toSubmissionDto(created);
  }

  // ---------- 内部:fields 定义校验(写入前) ----------
  private validateFields(raw: unknown): NormalizedField[] {
    if (!Array.isArray(raw)) {
      throw new BadRequestException('fields 必须是数组');
    }
    if (raw.length > MAX_FIELDS) {
      throw new BadRequestException(`字段数量超限(<=${MAX_FIELDS})`);
    }

    const out: NormalizedField[] = [];
    const seenKeys = new Set<string>();

    for (const item of raw) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        throw new BadRequestException('字段定义必须是对象');
      }
      const f = item as Record<string, unknown>;

      const key = f.key;
      if (typeof key !== 'string' || !FIELD_KEY_RE.test(key)) {
        throw new BadRequestException('字段 key 不符合白名单 ^[a-zA-Z0-9_]{1,40}$');
      }
      if (seenKeys.has(key)) {
        throw new BadRequestException(`字段 key 重复: ${key}`);
      }
      seenKeys.add(key);

      const label = f.label;
      if (typeof label !== 'string' || label.length === 0 || label.length > MAX_LABEL) {
        throw new BadRequestException(`字段 ${key} 的 label 非空且 <=${MAX_LABEL}`);
      }

      const type = f.type;
      if (typeof type !== 'string' || !FORM_FIELD_TYPES.includes(type as FormFieldType)) {
        throw new BadRequestException(`字段 ${key} 的 type 非法`);
      }

      const required = f.required === true;

      const field: NormalizedField = {
        key,
        label,
        type: type as FormFieldType,
        required,
      };

      if (type === 'select') {
        const options = f.options;
        if (!Array.isArray(options) || options.length === 0) {
          throw new BadRequestException(`select 字段 ${key} 必须有 options`);
        }
        if (options.length > MAX_OPTIONS) {
          throw new BadRequestException(`字段 ${key} 的 options 超过 ${MAX_OPTIONS} 个`);
        }
        const opts: string[] = [];
        for (const opt of options) {
          if (typeof opt !== 'string' || opt.length === 0 || opt.length > MAX_OPTION_LEN) {
            throw new BadRequestException(`字段 ${key} 的 option 非空且 <=${MAX_OPTION_LEN}`);
          }
          opts.push(opt);
        }
        field.options = opts;
      } else if (f.options !== undefined) {
        // 非 select 不接受 options,丢弃(不报错,容忍前端多传)
      }

      out.push(field);
    }
    return out;
  }

  // ---------- 内部:读出 DB fields Json 时防御性归一化 ----------
  private normalizeStoredFields(raw: unknown): NormalizedField[] {
    if (!Array.isArray(raw)) return [];
    const out: NormalizedField[] = [];
    for (const item of raw) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
      const f = item as Record<string, unknown>;
      if (typeof f.key !== 'string') continue;
      if (typeof f.type !== 'string' || !FORM_FIELD_TYPES.includes(f.type as FormFieldType)) {
        continue;
      }
      const field: NormalizedField = {
        key: f.key,
        label: typeof f.label === 'string' ? f.label : '',
        type: f.type as FormFieldType,
        required: f.required === true,
      };
      if (f.type === 'select' && Array.isArray(f.options)) {
        field.options = f.options.filter((o): o is string => typeof o === 'string');
      }
      out.push(field);
    }
    return out;
  }

  private handleUnique(e: unknown, msg: string): never {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === P2002) {
      throw new ConflictException(msg);
    }
    throw e;
  }

  private toFormDto(f: any) {
    return {
      id: f.id,
      name: f.name,
      slug: f.slug,
      fields: this.normalizeStoredFields(f.fields),
    };
  }

  private toSubmissionDto(s: any) {
    return {
      id: s.id,
      formId: s.formId,
      data: (s.data ?? {}) as Record<string, string>,
      createdAt: s.createdAt.toISOString(),
    };
  }
}
