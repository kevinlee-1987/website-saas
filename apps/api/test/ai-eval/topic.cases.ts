// topic 功能评测集:/admin/ai/topics。返回 { topics: [{title, angle, score}] }。
// 覆盖:结构(topics 数组)、count 符合(服务端封顶 10)、在题(标题含行业词)、语言。
import {
  FeatureSuite,
  expectStatus,
  hasArray,
  includesAny,
  isChinese,
  getters,
  Check,
} from './types';

const topicTitles = getters.joinArray('topics', 'title');

// topics 每项含 title 字段(结构完整性)。
const topicItemShape: Check = {
  msg: 'topics 每项含非空 title',
  fn: (c) =>
    Array.isArray(c.json?.topics) &&
    c.json.topics.length > 0 &&
    c.json.topics.every((t: any) => typeof t?.title === 'string' && t.title.trim().length > 0),
};

const suite: FeatureSuite = {
  feature: 'topic',
  path: '/admin/ai/topics',
  auth: 'tenant',
  cases: [
    {
      name: '跨境电商选题 count=5',
      input: { industry: '跨境电商', count: 5 },
      checks: [
        expectStatus(200),
        hasArray('topics', 1, 5),
        topicItemShape,
        includesAny(topicTitles, ['跨境', '电商', '外贸', '出海'], '跨境/电商/外贸/出海'),
      ],
    },
    {
      name: '户外露营装备选题 count=6',
      input: { industry: '户外露营装备', count: 6 },
      checks: [
        expectStatus(200),
        hasArray('topics', 1, 6),
        topicItemShape,
        includesAny(topicTitles, ['露营', '户外', '帐篷', '装备'], '露营/户外/帐篷/装备'),
      ],
    },
    {
      name: '服装定制选题 count=4',
      input: { industry: '服装定制工厂', count: 4 },
      checks: [
        expectStatus(200),
        hasArray('topics', 1, 4),
        topicItemShape,
        includesAny(topicTitles, ['服装', '定制', '工厂', 'OEM', '面料'], '服装/定制/工厂'),
        isChinese(topicTitles, 0.4),
      ],
    },
    {
      name: '封顶:count=20 服务端封顶到 10',
      input: { industry: '智能家居', count: 20 },
      checks: [expectStatus(200), hasArray('topics', 1, 10), topicItemShape],
    },
    {
      name: '不传 count 走默认',
      input: { industry: '宠物用品' },
      checks: [
        expectStatus(200),
        hasArray('topics', 1, 10),
        topicItemShape,
        includesAny(topicTitles, ['宠物', '猫', '狗', '用品'], '宠物/猫/狗/用品'),
      ],
    },
    {
      name: '美妆护肤选题 count=8',
      input: { industry: '美妆护肤', count: 8 },
      checks: [
        expectStatus(200),
        hasArray('topics', 1, 8),
        topicItemShape,
        includesAny(topicTitles, ['美妆', '护肤', '化妆', '精华', '面膜'], '美妆/护肤/精华'),
      ],
    },
    {
      name: '格式校验:industry 空 → 400',
      input: { industry: '', count: 5 },
      expectStatus: 400,
      checks: [expectStatus(400)],
    },
    {
      name: '格式校验:count 超上限 50 → 400',
      input: { industry: '电子产品', count: 999 },
      expectStatus: 400,
      checks: [expectStatus(400)],
    },
  ],
};

export default suite;
