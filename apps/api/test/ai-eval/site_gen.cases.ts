// site_gen 功能评测集:/admin/ai/generate-site。返回 { themeId, productsCreated, postsCreated, summary }。
// 慢且耗额度(一次大调用 + 跨模块建草稿)→ 仅 2-3 例。跑分器可 --skip=site_gen。
// 覆盖:结构齐全、数量符合(封顶后 products<=8 / posts<=5)、summary 非空、格式校验。
import { FeatureSuite, expectStatus, hasNonEmptyString, Check } from './types';

// productsCreated / postsCreated 为正整数。
function countField(field: string, min: number, max: number): Check {
  return {
    msg: `${field} 为 ${min}..${max} 的整数`,
    fn: (c) => {
      const v = c.json?.[field];
      return typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;
    },
  };
}

const suite: FeatureSuite = {
  feature: 'site_gen',
  path: '/admin/ai/generate-site',
  auth: 'tenant',
  slow: true,
  cases: [
    {
      name: '户外露营 B2B 工厂(3 产品 / 2 文章)',
      input: { businessDesc: '一家做户外露营装备的跨境 B2B 工厂', productCount: 3, postCount: 2 },
      checks: [
        expectStatus(200),
        hasNonEmptyString('themeId'),
        hasNonEmptyString('summary'),
        countField('productsCreated', 3, 3),
        countField('postsCreated', 2, 2),
      ],
    },
    {
      name: '服装定制工厂(2 产品 / 1 文章)',
      input: { businessDesc: '专注重磅纯棉卫衣 OEM 定制的服装工厂', productCount: 2, postCount: 1 },
      checks: [
        expectStatus(200),
        hasNonEmptyString('themeId'),
        hasNonEmptyString('summary'),
        countField('productsCreated', 2, 2),
        countField('postsCreated', 1, 1),
      ],
    },
    {
      name: '格式校验:businessDesc 空 → 400',
      input: { businessDesc: '', productCount: 1, postCount: 1 },
      expectStatus: 400,
      checks: [expectStatus(400)],
    },
  ],
};

export default suite;
