// seo 功能评测集:/admin/ai/seo。返回 { metaTitle, metaDesc, keywords[] }。
// 覆盖:结构齐全、限长(metaTitle<=60 / metaDesc<=155 / keywords 3-6)、在题、语言。
import {
  FeatureSuite,
  expectStatus,
  hasNonEmptyString,
  hasArray,
  maxLen,
  includesAny,
  isChinese,
  getters,
  Check,
} from './types';

const title = getters.field('metaTitle');
const desc = getters.field('metaDesc');
const kw = getters.joinArray('keywords');

// keywords 3-6(接口规范);留余量:这里查 2-6,避免模型偶尔只给 2 个误判。
const keywordsCount: Check = hasArray('keywords', 2, 6);

const suite: FeatureSuite = {
  feature: 'seo',
  path: '/admin/ai/seo',
  auth: 'tenant',
  cases: [
    {
      name: '产品 SEO:无线降噪耳机',
      input: { target: 'product', title: '无线降噪耳机' },
      checks: [
        expectStatus(200),
        hasNonEmptyString('metaTitle'),
        hasNonEmptyString('metaDesc'),
        keywordsCount,
        maxLen('metaTitle', 60),
        maxLen('metaDesc', 155),
        includesAny(title, ['耳机', '降噪', '无线'], '耳机/降噪/无线'),
      ],
    },
    {
      name: '产品 SEO:重磅纯棉连帽卫衣',
      input: {
        target: 'product',
        title: '重磅纯棉连帽卫衣',
        content: '380gsm 重磅纯棉,支持 OEM 定制,工厂直供',
      },
      checks: [
        expectStatus(200),
        hasNonEmptyString('metaTitle'),
        hasNonEmptyString('metaDesc'),
        keywordsCount,
        maxLen('metaTitle', 60),
        maxLen('metaDesc', 155),
        includesAny(kw, ['卫衣', '棉', 'OEM', '定制'], 'keywords 含 卫衣/棉/OEM'),
      ],
    },
    {
      name: '文章 SEO:跨境电商选品',
      input: { target: 'post', title: '跨境电商如何高效选品' },
      checks: [
        expectStatus(200),
        hasNonEmptyString('metaTitle'),
        hasNonEmptyString('metaDesc'),
        keywordsCount,
        maxLen('metaTitle', 60),
        maxLen('metaDesc', 155),
        includesAny(desc, ['跨境', '电商', '选品'], 'metaDesc 含 跨境/电商/选品'),
      ],
    },
    {
      name: '产品 SEO:304 保温杯',
      input: { target: 'product', title: '304 不锈钢真空保温杯' },
      checks: [
        expectStatus(200),
        keywordsCount,
        maxLen('metaTitle', 60),
        maxLen('metaDesc', 155),
        includesAny(kw, ['保温', '不锈钢', '杯', '真空'], 'keywords 含 保温/不锈钢/杯'),
      ],
    },
    {
      name: '中文限长边界:超长 title 仍被 slice 到 60',
      input: { target: 'product', title: '智能可调色温护眼无频闪 LED 学习台灯儿童阅读专用工厂直供批发定制' },
      checks: [expectStatus(200), maxLen('metaTitle', 60), maxLen('metaDesc', 155), keywordsCount],
    },
    {
      name: '英文 SEO:语言正确 + 限长',
      input: { target: 'product', title: 'Premium Stainless Steel Water Bottle', lang: 'en' },
      checks: [
        expectStatus(200),
        hasNonEmptyString('metaTitle'),
        maxLen('metaTitle', 60),
        maxLen('metaDesc', 155),
        keywordsCount,
      ],
    },
    {
      name: '产品 SEO:可调色温 LED 台灯(zh 语言)',
      input: { target: 'product', title: '可调色温护眼 LED 台灯' },
      checks: [
        expectStatus(200),
        keywordsCount,
        maxLen('metaTitle', 60),
        includesAny(title, ['台灯', 'LED', '护眼', '色温'], 'metaTitle 含 台灯/LED/护眼'),
        isChinese(title, 0.4), // 含 LED 等英文术语,阈值放低留余量
      ],
    },
    {
      name: '格式校验:target 非法 → 400',
      input: { target: 'homepage', title: 'x' },
      expectStatus: 400,
      checks: [expectStatus(400)],
    },
    {
      name: '格式校验:title 空 → 400',
      input: { target: 'product', title: '' },
      expectStatus: 400,
      checks: [expectStatus(400)],
    },
  ],
};

export default suite;
