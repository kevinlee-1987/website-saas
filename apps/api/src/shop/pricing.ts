import { Prisma } from '@prisma/client';

// Incoterms 计价引擎(纯函数,可独立单测,不依赖 NestJS / DB)。
// 复用 OEM Sales Agent 思路:货值为基,逐 Incoterm 叠加运费 / 保险 / 关税税费。
// 所有金额用 Prisma.Decimal 精确运算,绝不经 float。
//
// 简化口径(已与 Commander 文档化):
//  - FOB: 总价 = 货值(buyer 自理海运及之后)。
//  - CIF: 总价 = 货值 + 运费 + 保险。保险按 CIF 价的百分比计,存在循环依赖
//         (保险基数含保险自身)。采用闭式解,见下方 computeCifInsurance。
//  - DDP: 总价 = CIF 总价 + 进口关税 + 进口环节税(关税/税按 CIF 价百分比计)。
//
// 费率默认 0(即未提供费率时退化为纯货值),保证向后兼容与可预测。

const Decimal = Prisma.Decimal;
type Decimal = Prisma.Decimal;

export interface PricingLine {
  qty: number; // 必须 >0 整数
  unitPrice: Prisma.Decimal | string | number; // 单价,必须 >=0
}

export interface IncotermRates {
  // 海运 / 国际运费(绝对金额,>=0)
  freight?: Prisma.Decimal | string | number;
  // 保险费率(占 CIF 价的比例,如 0.011 表示 1.1%),范围 [0,1)
  insuranceRate?: Prisma.Decimal | string | number;
  // 进口关税税率(占 CIF 价的比例),范围 [0,1)
  dutyRate?: Prisma.Decimal | string | number;
  // 进口环节税率(VAT/GST,占 CIF 价的比例),范围 [0,1)
  taxRate?: Prisma.Decimal | string | number;
}

export interface PricingResult {
  goods: Prisma.Decimal; // 货值合计
  freight: Prisma.Decimal; // 运费
  insurance: Prisma.Decimal; // 保险
  duty: Prisma.Decimal; // 关税
  tax: Prisma.Decimal; // 进口税
  total: Prisma.Decimal; // 最终总价
}

const ZERO = new Decimal(0);
const ONE = new Decimal(1);

function toDecimal(v: Prisma.Decimal | string | number | undefined, field: string): Decimal {
  if (v === undefined || v === null) return ZERO;
  let d: Decimal;
  try {
    d = new Decimal(v as any);
  } catch {
    throw new Error(`${field} 不是合法数值`);
  }
  if (!d.isFinite()) throw new Error(`${field} 数值非法`);
  return d;
}

function assertNonNeg(d: Decimal, field: string): Decimal {
  if (d.lt(ZERO)) throw new Error(`${field} 不得为负`);
  return d;
}

function assertRate(d: Decimal, field: string): Decimal {
  if (d.lt(ZERO)) throw new Error(`${field} 不得为负`);
  if (d.gte(ONE)) throw new Error(`${field} 必须 < 1`);
  return d;
}

// 货值合计:Σ(qty * unitPrice)。qty 必须正整数,unitPrice 必须 >=0。
export function computeGoodsValue(lines: PricingLine[]): Decimal {
  if (!Array.isArray(lines) || lines.length === 0) {
    throw new Error('计价行不能为空');
  }
  let goods = ZERO;
  for (const line of lines) {
    if (!Number.isInteger(line.qty) || line.qty <= 0) {
      throw new Error('qty 必须是正整数');
    }
    const unit = assertNonNeg(toDecimal(line.unitPrice, 'unitPrice'), 'unitPrice');
    goods = goods.add(unit.mul(line.qty));
  }
  return goods;
}

// CIF 保险闭式解:保险基数 = CIF 价 = goods + freight + insurance。
// insurance = (goods + freight + insurance) * rate
// => insurance = (goods + freight) * rate / (1 - rate)
export function computeCifInsurance(
  goodsPlusFreight: Decimal,
  insuranceRate: Decimal,
): Decimal {
  if (insuranceRate.isZero()) return ZERO;
  return goodsPlusFreight.mul(insuranceRate).div(ONE.sub(insuranceRate));
}

// 主计价入口:按 incoterm 叠加费用项。返回各分项与 total(均为 Decimal)。
export function priceQuote(
  incotermRaw: string,
  lines: PricingLine[],
  rates: IncotermRates = {},
): PricingResult {
  const incoterm = (incotermRaw ?? '').trim().toUpperCase();

  const goods = computeGoodsValue(lines);
  const freight = assertNonNeg(toDecimal(rates.freight, 'freight'), 'freight');
  const insuranceRate = assertRate(toDecimal(rates.insuranceRate, 'insuranceRate'), 'insuranceRate');
  const dutyRate = assertRate(toDecimal(rates.dutyRate, 'dutyRate'), 'dutyRate');
  const taxRate = assertRate(toDecimal(rates.taxRate, 'taxRate'), 'taxRate');

  let freightOut = ZERO;
  let insurance = ZERO;
  let duty = ZERO;
  let tax = ZERO;

  if (incoterm === 'FOB' || incoterm === 'EXW') {
    // 货值口径:买家自理运费/保险及之后环节
    // freightOut / insurance / duty / tax 均为 0
  } else if (incoterm === 'CIF' || incoterm === 'CFR' || incoterm === 'CNF') {
    freightOut = freight;
    if (incoterm === 'CIF') {
      insurance = computeCifInsurance(goods.add(freight), insuranceRate);
    }
  } else if (incoterm === 'DDP') {
    freightOut = freight;
    insurance = computeCifInsurance(goods.add(freight), insuranceRate);
    const cif = goods.add(freightOut).add(insurance);
    duty = cif.mul(dutyRate);
    tax = cif.mul(taxRate);
  } else {
    throw new Error(`不支持的 Incoterm: ${incotermRaw}`);
  }

  const total = goods.add(freightOut).add(insurance).add(duty).add(tax);

  // 金额统一保留 2 位小数(与 schema Decimal(12,2) 对齐),四舍五入
  const r = (d: Decimal) => d.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);

  return {
    goods: r(goods),
    freight: r(freightOut),
    insurance: r(insurance),
    duty: r(duty),
    tax: r(tax),
    total: r(total),
  };
}
