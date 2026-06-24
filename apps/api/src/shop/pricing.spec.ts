// 纯函数单测,不依赖 NestJS / DB / 服务器。
// 运行: npx tsx src/shop/pricing.spec.ts
import { Prisma } from '@prisma/client';
import {
  computeCifInsurance,
  computeGoodsValue,
  priceQuote,
} from './pricing';

let pass = 0;
let fail = 0;

function check(name: string, cond: boolean, extra?: unknown) {
  if (cond) {
    pass++;
    console.log(`  PASS  ${name}`);
  } else {
    fail++;
    console.log(`  FAIL  ${name}`, extra ?? '');
  }
}

function expectThrow(name: string, fn: () => unknown, includes?: string) {
  try {
    fn();
    fail++;
    console.log(`  FAIL  ${name} (未抛错)`);
  } catch (e: any) {
    const msg = e?.message ?? String(e);
    if (includes && !msg.includes(includes)) {
      fail++;
      console.log(`  FAIL  ${name} (错误信息不含 "${includes}"): ${msg}`);
    } else {
      pass++;
      console.log(`  PASS  ${name} -> ${msg}`);
    }
  }
}

console.log('=== 精度 ===');
// 0.1 + 0.2 用 float = 0.30000000000000004;Decimal 必须精确 0.30
{
  const r = computeGoodsValue([
    { qty: 1, unitPrice: '0.10' },
    { qty: 1, unitPrice: '0.20' },
  ]);
  check('0.1 + 0.2 = 0.3 (精确)', r.toString() === '0.3', r.toString());
}
// 0.1 * 3 = 0.3 (float 会得 0.30000000000000004)
{
  const r = computeGoodsValue([{ qty: 3, unitPrice: '0.10' }]);
  check('0.1 * 3 = 0.3 (精确)', r.toString() === '0.3', r.toString());
}
// 大额无溢出
{
  const r = computeGoodsValue([{ qty: 1000, unitPrice: '99999.99' }]);
  check('1000 * 99999.99 = 99999990', r.toString() === '99999990', r.toString());
}

console.log('=== FOB(纯货值) ===');
{
  const r = priceQuote('FOB', [
    { qty: 10, unitPrice: '12.50' },
    { qty: 5, unitPrice: '3.00' },
  ]);
  // 货值 = 125 + 15 = 140;FOB 无运费保险
  check('FOB goods=140', r.goods.toString() === '140', r.goods.toString());
  check('FOB freight=0', r.freight.toString() === '0', r.freight.toString());
  check('FOB insurance=0', r.insurance.toString() === '0', r.insurance.toString());
  check('FOB total=140', r.total.toString() === '140', r.total.toString());
}

console.log('=== CIF(货值 + 运费 + 保险闭式解) ===');
{
  // 货值 1000,运费 100,保险率 0.011
  // 保险 = (1000+100)*0.011/(1-0.011) = 12.1/0.989 = 12.2345...
  // CIF total = 1000 + 100 + 12.23 = 1112.23
  const r = priceQuote('CIF', [{ qty: 1, unitPrice: '1000.00' }], {
    freight: '100',
    insuranceRate: '0.011',
  });
  check('CIF goods=1000', r.goods.toString() === '1000', r.goods.toString());
  check('CIF freight=100', r.freight.toString() === '100', r.freight.toString());
  check('CIF insurance=12.23', r.insurance.toString() === '12.23', r.insurance.toString());
  check('CIF total=1112.23', r.total.toString() === '1112.23', r.total.toString());

  // 验证闭式解自洽:insurance ≈ CIF价 * rate
  const insExact = computeCifInsurance(new Prisma.Decimal(1100), new Prisma.Decimal('0.011'));
  const cifPrice = insExact.add(1100);
  const recomputed = cifPrice.mul('0.011');
  check(
    'CIF 闭式解自洽 (insurance = cifPrice*rate)',
    insExact.toDecimalPlaces(6).equals(recomputed.toDecimalPlaces(6)),
    `${insExact.toString()} vs ${recomputed.toString()}`,
  );
}
{
  // CIF 保险率 0 → 仅货值 + 运费
  const r = priceQuote('CIF', [{ qty: 2, unitPrice: '50' }], { freight: '20' });
  check('CIF 无保险率 total=120', r.total.toString() === '120', r.total.toString());
  check('CIF 无保险率 insurance=0', r.insurance.toString() === '0', r.insurance.toString());
}

console.log('=== DDP(CIF + 关税 + 进口税) ===');
{
  // 货值 1000,运费 0,保险 0;关税 5%,税 10%
  // CIF = 1000;duty = 50;tax = 100;total = 1150
  const r = priceQuote('DDP', [{ qty: 1, unitPrice: '1000' }], {
    dutyRate: '0.05',
    taxRate: '0.1',
  });
  check('DDP goods=1000', r.goods.toString() === '1000', r.goods.toString());
  check('DDP duty=50', r.duty.toString() === '50', r.duty.toString());
  check('DDP tax=100', r.tax.toString() === '100', r.tax.toString());
  check('DDP total=1150', r.total.toString() === '1150', r.total.toString());
}

console.log('=== 负数 / 零 / 非法 防护 ===');
expectThrow('qty=0 被拒', () =>
  priceQuote('FOB', [{ qty: 0, unitPrice: '10' }]), '正整数');
expectThrow('qty 负数被拒', () =>
  priceQuote('FOB', [{ qty: -3, unitPrice: '10' }]), '正整数');
expectThrow('qty 非整数被拒', () =>
  priceQuote('FOB', [{ qty: 1.5, unitPrice: '10' }]), '正整数');
expectThrow('unitPrice 负数被拒', () =>
  priceQuote('FOB', [{ qty: 1, unitPrice: '-10' }]), '不得为负');
expectThrow('freight 负数被拒', () =>
  priceQuote('CIF', [{ qty: 1, unitPrice: '10' }], { freight: '-5' }), '不得为负');
expectThrow('insuranceRate 负数被拒', () =>
  priceQuote('CIF', [{ qty: 1, unitPrice: '10' }], { insuranceRate: '-0.01' }), '不得为负');
expectThrow('insuranceRate >=1 被拒', () =>
  priceQuote('CIF', [{ qty: 1, unitPrice: '10' }], { insuranceRate: '1' }), '< 1');
expectThrow('空行被拒', () => priceQuote('FOB', []), '不能为空');
expectThrow('未知 Incoterm 被拒', () =>
  priceQuote('XYZ', [{ qty: 1, unitPrice: '10' }]), '不支持');
expectThrow('非法 unitPrice 被拒', () =>
  priceQuote('FOB', [{ qty: 1, unitPrice: 'abc' }]), '合法数值');

console.log('\n========================================');
console.log(`结果: ${pass} 通过, ${fail} 失败`);
console.log('========================================');
if (fail > 0) process.exit(1);
