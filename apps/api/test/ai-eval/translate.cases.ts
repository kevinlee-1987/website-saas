// translate 功能评测集:/admin/ai/translate。返回 { text }。
// 覆盖:结构(text 非空)、目标语言正确(en→英文 / zh→中文)、在题(译文保留关键含义词)。
import {
  FeatureSuite,
  expectStatus,
  hasNonEmptyString,
  includesAny,
  isChinese,
  isEnglish,
  getters,
} from './types';

const text = getters.field('text');

const suite: FeatureSuite = {
  feature: 'translate',
  path: '/admin/ai/translate',
  auth: 'tenant',
  cases: [
    {
      name: 'zh→en 基本翻译',
      input: { text: '这是一段需要翻译的中文文案。', targetLang: 'en' },
      checks: [expectStatus(200), hasNonEmptyString('text'), isEnglish(text)],
    },
    {
      name: 'zh→en 产品文案(语言正确)',
      input: { text: '重磅纯棉连帽卫衣,支持 OEM 定制,起订量 100 件。', targetLang: 'en' },
      checks: [
        expectStatus(200),
        hasNonEmptyString('text'),
        isEnglish(text),
        includesAny(text, ['hoodie', 'cotton', 'OEM', 'custom', 'sweatshirt', 'order'], '保留卫衣/棉/定制语义'),
      ],
    },
    {
      name: 'en→zh 基本翻译(语言正确)',
      input: { text: 'This is a premium stainless steel water bottle.', targetLang: 'zh' },
      checks: [expectStatus(200), hasNonEmptyString('text'), isChinese(text, 0.4)],
    },
    {
      name: 'en→zh 含术语(保留语义)',
      input: { text: 'Wireless noise-cancelling earbuds with 30-hour battery life.', targetLang: 'zh' },
      checks: [
        expectStatus(200),
        hasNonEmptyString('text'),
        isChinese(text, 0.4),
        includesAny(text, ['耳机', '降噪', '续航', '电池', '无线'], '保留耳机/降噪/续航语义'),
      ],
    },
    {
      name: 'zh→ja(日语,非空即可)',
      input: { text: '欢迎光临本店,我们提供优质的户外露营装备。', targetLang: 'ja' },
      checks: [expectStatus(200), hasNonEmptyString('text')],
    },
    {
      name: 'zh→en 含 sourceLang 显式指定',
      input: { text: '保温杯保温 12 小时。', targetLang: 'en', sourceLang: 'zh' },
      checks: [expectStatus(200), hasNonEmptyString('text'), isEnglish(text)],
    },
    {
      name: 'en→zh 长文案语言正确',
      input: {
        text: 'Our factory specializes in custom apparel manufacturing with low minimum order quantities and fast lead times.',
        targetLang: 'zh',
      },
      checks: [expectStatus(200), hasNonEmptyString('text'), isChinese(text, 0.4)],
    },
    {
      name: '格式校验:text 空 → 400',
      input: { text: '', targetLang: 'en' },
      expectStatus: 400,
      checks: [expectStatus(400)],
    },
    {
      name: '格式校验:缺 targetLang → 400',
      input: { text: '你好' },
      expectStatus: 400,
      checks: [expectStatus(400)],
    },
  ],
};

export default suite;
