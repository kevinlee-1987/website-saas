import { BadRequestException, ConflictException } from '@nestjs/common';
import type { ManualBillingInput } from '../common/contract.types';
import { isISO8601 } from 'class-validator';

// Stable field order and whitespace normalization keep replay identity independent
// of JSON property ordering. Do not validate time-relative rules before replay.
export function normalizeManualBilling(input: ManualBillingInput): ManualBillingInput {
  return {
    action: input.action,
    ...(input.amountMinor !== undefined && { amountMinor: input.amountMinor }),
    ...(input.currency !== undefined && { currency: input.currency }),
    ...(input.reference !== undefined && { reference: input.reference.trim() }),
    occurredAt: input.occurredAt,
    reason: input.reason.trim(),
    ...(input.receiptId !== undefined && { receiptId: input.receiptId.trim() }),
    ...(input.periodStart !== undefined && { periodStart: input.periodStart }),
    ...(input.periodEnd !== undefined && { periodEnd: input.periodEnd }),
  };
}

function validTimestamp(value: unknown): value is string {
  return typeof value === 'string' && isISO8601(value, { strict: true, strictSeparator: true }) &&
    /T.*(?:Z|[+-]\d{2}:\d{2})$/.test(value) && Number.isFinite(Date.parse(value));
}

export function validateManualBilling(input: ManualBillingInput, now = Date.now()): void {
  if (!['RECEIPT', 'REFUND', 'CANCEL'].includes(input.action)) throw new BadRequestException('账务动作无效');
  if (!input.reason.trim() || !validTimestamp(input.occurredAt) || Date.parse(input.occurredAt) > now + 60_000) {
    throw new BadRequestException('填写已发生的到账/处理时间和原因');
  }
  if (input.action !== 'CANCEL' && (!Number.isSafeInteger(input.amountMinor) || input.amountMinor! <= 0 ||
    !['CNY', 'USD'].includes(input.currency ?? '') || !input.reference?.trim())) {
    throw new BadRequestException('收退款需填写正整数分金额、币种及外部流水号');
  }
  if (input.action === 'RECEIPT') {
    const start = Date.parse(input.periodStart ?? '');
    const end = Date.parse(input.periodEnd ?? '');
    if (!validTimestamp(input.periodStart) || !validTimestamp(input.periodEnd) || end <= start || start > now + 60_000 || end <= now) {
      throw new BadRequestException('收款开通需有效服务期限：开始不晚于当前，结束晚于当前及开始');
    }
  }
  if (input.action !== 'RECEIPT' && (input.periodStart !== undefined || input.periodEnd !== undefined)) {
    throw new BadRequestException('只有收款记录可以设置服务期限');
  }
  if (input.action === 'CANCEL' && (input.amountMinor !== undefined || input.currency !== undefined || input.reference !== undefined || input.receiptId !== undefined)) {
    throw new BadRequestException('取消记录不能包含收退款字段');
  }
  if (input.action === 'RECEIPT' && input.receiptId !== undefined) throw new BadRequestException('收款记录不能关联退款原单');
  if (input.action === 'REFUND' && !input.receiptId) throw new BadRequestException('退款必须关联原收款记录');
}

export function assertRefundLimit(receipt: ManualBillingInput | undefined, refunds: ManualBillingInput[], input: ManualBillingInput): void {
  if (receipt?.action !== 'RECEIPT' || receipt.currency !== input.currency) throw new BadRequestException('原收款不存在或币种不一致');
  if (!Number.isSafeInteger(input.amountMinor) || input.amountMinor! <= 0) throw new BadRequestException('退款金额无效');
  if (Date.parse(input.occurredAt) < Date.parse(receipt.occurredAt)) throw new BadRequestException('退款时间不能早于原收款时间');
  const refunded = refunds.reduce((sum, row) => sum + (row.amountMinor ?? 0), 0);
  if (refunded + input.amountMinor! > receipt.amountMinor!) throw new ConflictException('累计退款不能超过原实收金额');
}
