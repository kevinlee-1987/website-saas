import assets from './assets.json';

export type ShowcaseStyle = 'signature' | 'editorial' | 'technical';
export const STYLE_NAMES: Record<ShowcaseStyle, string> = { signature: '行业精选', editorial: '留白画册', technical: '工业深色' };
export const PAGE_NAMES = { home: '首页', products: '产品系列', capabilities: '定制能力', process: '合作流程', about: '关于品牌', contact: '联系询价' };
export type ShowcasePage = keyof typeof PAGE_NAMES;
export interface DemoProduct { slug: string; name: string; category: string; image: string; summary: string; specs: [string, string][] }
export interface IndustryDemo {
  slug: string; blueprint: string; label: string; brand: string; tagline: string; description: string;
  accent: string; background: string; hero: string; detail: string; heroVariant: string;
  categories: string[]; products: DemoProduct[]; capabilities: { title: string; desc: string }[];
  steps: { title: string; desc: string }[]; questions: string[]; story: string; inquiryFields: string[];
}
export function assetUrl(file: string) { return `/showcase/${file}.webp`; }
export function assetAlt(file: string) { return assets.find(a => a.file === file)?.alt ?? '行业展示素材'; }
export function resolveStyle(value: unknown): ShowcaseStyle { return value === 'editorial' || value === 'technical' ? value : 'signature'; }
type ProductRow = [string, string, string, string];
function products(prefix: string, rows: ProductRow[], specNames: [string, string], values: string[]): DemoProduct[] {
  return rows.map(([name, category, image, summary], i) => ({ slug: `${prefix}-${i + 1}`, name, category, image, summary,
    specs: [[specNames[0], values[i % values.length]], [specNames[1], `${['小批量试样', '常规批量', '品牌定制', '项目采购'][i % 4]} · 询价确认`], ['产品编号', `${prefix.toUpperCase()}-${String(i + 1).padStart(3, '0')}`], ['交付资料', '规格确认单 / 样品确认记录'], ['参数说明', '演示选型信息，以实际供应商确认为准']] }));
}
export const INDUSTRIES: IndustryDemo[] = [
  { slug: 'hardware', blueprint: 'b2b-hardware', label: '五金 / 精密加工', brand: 'FORM / METAL', tagline: '每一个细节，从图纸开始。', description: '以材料、加工工艺与检测要求为线索，展示采购方真正关心的制造能力。', accent: '#175CD3', background: '#F4F6F8', hero: 'hardware-workshop', detail: 'hardware-detail', heroVariant: 'split', categories: ['紧固件', '加工服务'],
    products: products('fm', [
      ['不锈钢紧固件选型','紧固件','hardware-detail','按应用环境沟通材质与表面处理，先确认螺纹与配合要求。'],
      ['装配螺丝选型','紧固件','hardware-parts','用于装配项目的螺纹件需求示例，支持按采购清单沟通。'],
      ['耐腐蚀紧固件方案','紧固件','hardware-detail','围绕使用环境、接触介质与表面处理建立选型清单。'],
      ['批量紧固件配套','紧固件','hardware-parts','按装配工位整理规格与数量，便于整套报价。'],
      ['车削工艺评估','加工服务','hardware-workshop','从零件图纸讨论加工基准、配合面和检验项目。'],
      ['金属件打样评估','加工服务','hardware-detail','通过样品确认外观和装配适配，再确定批量标准。'],
      ['来图加工项目','加工服务','hardware-workshop','提交二维图、材料牌号和目标数量，形成可比较报价。'],
      ['检验与交付方案','加工服务','hardware-parts','按关键尺寸与表面要求建立检验记录和包装方案。'],
    ], ['材料选项','采购方式'], ['不锈钢 / 按图确认','碳钢 / 表面处理另议','铝合金 / 牌号待确认']),
    capabilities: [{title:'图纸评审',desc:'标记关键尺寸、配合关系与加工难点，报价前确认。'},{title:'材料与表面',desc:'将牌号、外观和使用环境放在同一张规格单里。'},{title:'样品验收',desc:'先确认样品与检验方法，再推进批量交付。'}], steps: [{title:'提交图纸',desc:'准备二维图、数量和目标使用场景。'},{title:'评估与报价',desc:'明确材料、工艺、模具与检测范围。'},{title:'样品确认',desc:'记录尺寸与装配反馈。'},{title:'批量交付',desc:'按确认标准组织检验、包装与发运。'}], questions: ['是否支持按现有图纸评估？','表面处理如何确认？','样品需要准备哪些资料？'], inquiryFields:['材料牌号','关键尺寸 / 公差','图纸说明'], story:'FORM / METAL 是用于展示精密制造网站的虚构品牌。网站围绕采购决策组织内容：先看工艺，再看产品与检验，最后提交清晰的询价需求。' },
  { slug:'beauty', blueprint:'b2b-cosmetics', label:'化妆品 / 个护 OEM', brand:'MORA LAB', tagline:'把品牌想法，变成日常仪式。', description:'从包装、系列规划到打样协作，呈现个护品牌的完整开发路径。', accent:'#795445', background:'#F5F1EC', hero:'beauty-collection', detail:'beauty-serum', heroVariant:'card', categories:['滴管系列','个护系列'],
    products:products('ml',[
      ['日常精华开发方案','滴管系列','beauty-serum','围绕目标肤感、瓶型和品牌定位建立开发需求。'],['植物灵感精华方案','滴管系列','beauty-bottle','以品牌视觉和包装体验为起点，配方和宣称需专业确认。'],['旅行滴管组合','滴管系列','beauty-serum','规划便携容量、外盒与套装结构。'],['礼盒精华组合','滴管系列','beauty-bottle','将瓶器、标签和礼盒纳入统一视觉系统。'],
      ['日常清洁开发方案','个护系列','beauty-collection','按使用场景与目标市场讨论包装和开发计划。'],['身体护理系列','个护系列','beauty-collection','统一系列瓶型、标签和视觉层级。'],['酒店洗护系列','个护系列','beauty-bottle','面向套装展示与规格沟通的演示方案。'],['品牌入门组合','个护系列','beauty-collection','以少量核心单品建立一致的品牌体验。'],
    ],['包装选项','开发方式'],['玻璃滴管瓶 / 容量待确认','泵头瓶 / 包材待确认','旅行装 / 组合待确认']),
    capabilities:[{title:'系列规划',desc:'明确人群、使用场景和核心单品。'},{title:'包装协作',desc:'从瓶型与标签到外盒，保持视觉一致。'},{title:'开发确认',desc:'配方、测试与目标市场要求逐项确认，不预设功效结论。'}], steps:[{title:'品牌简报',desc:'沟通市场、人群、预算与系列数量。'},{title:'方向确认',desc:'确认瓶型、外观和开发范围。'},{title:'样品评估',desc:'记录使用体验和包材反馈。'},{title:'上市准备',desc:'由实际供应商确认标签、测试与合规资料。'}],questions:['可以先从小系列开始吗？','包装设计需要提供什么？','产品功效如何确认？'],inquiryFields:['目标市场','包装 / 容量','配方开发需求'],story:'MORA LAB 是个护 OEM 行业展示品牌。用克制的包装摄影、清晰的系列信息与开发流程，帮助品牌方理解合作方式；页面不代表任何真实配方、认证或功效承诺。' },
  { slug:'bags', blueprint:'b2b-bags', label:'箱包 / 皮具', brand:'FOLD & FIELD', tagline:'从材质触感，到每一次随行。',description:'用产品细节、材质选项与定制流程，呈现包袋系列的品牌质感。',accent:'#87562F',background:'#F3F0E9',hero:'bags-studio',detail:'bags-leather',heroVariant:'fullbleed',categories:['日常系列','品牌开发'],
    products:products('ff',[
      ['日常手袋选型','日常系列','bags-leather','从外形、容量和提携方式讨论日常手袋需求。'],['通勤包袋方案','日常系列','bags-studio','根据收纳与出行场景定义结构和内袋。'],['轻便随行方案','日常系列','bags-leather','关注轻量、开合与日常搭配。'],['礼赠包袋方案','日常系列','bags-leather','围绕礼赠场景统一包装与品牌标识。'],
      ['材质开发方案','品牌开发','bags-leather','比较纹理、厚度、触感与护理要求。'],['五金与辅料方案','品牌开发','bags-studio','按品牌方向确认拉链、扣具和装饰件。'],['品牌 Logo 定制','品牌开发','bags-leather','讨论压印、织标或其他适合材质的标识方式。'],['系列打样协作','品牌开发','bags-studio','通过样板、材料卡和反馈记录推进开发。'],
    ],['材质选项','合作方式'],['皮革 / 成分待确认','织物 / 克重待确认','替代材料 / 样卡确认']),
    capabilities:[{title:'材质库',desc:'用样卡沟通纹理与手感，避免只靠颜色名称。'},{title:'结构开发',desc:'按目标容量与使用场景定义内外结构。'},{title:'细节定制',desc:'五金、缝线、内衬与标识同步确认。'}],steps:[{title:'灵感与用途',desc:'提供参考图、使用场景与目标价位。'},{title:'材料与结构',desc:'确定样卡、尺寸和内部收纳。'},{title:'打样反馈',desc:'记录外观、手感和使用反馈。'},{title:'系列交付',desc:'确认包装、验收标准与订单范围。'}],questions:['能根据参考图沟通开发吗？','如何选择材质？','Logo 可以放在哪里？'],inquiryFields:['材质偏好','尺寸 / 收纳需求','Logo 定制方式'],story:'FOLD & FIELD 是虚构包袋展示品牌。摄影用于演示材质和视觉方向，具体商品外形与材料以真实打样为准，图库照片中的产品不代表平台制造或拥有。' },
  { slug:'packaging',blueprint:'b2b-packaging',label:'包装 / 印刷',brand:'PAPERFORM',tagline:'让包装，成为产品的一部分。',description:'从纸材、盒型到运输场景，给采购方一个清楚的包装选型入口。',accent:'#42634B',background:'#F4F3EC',hero:'packaging-box',detail:'packaging-material',heroVariant:'split',categories:['纸箱方案','结构与印刷'],
    products:products('pf',[
      ['标准运输纸箱','纸箱方案','packaging-box','按产品外形与发运方式讨论箱体尺寸。'],['电商邮寄包装','纸箱方案','packaging-box','关注拆箱体验、空间利用与内衬配合。'],['套装外箱方案','纸箱方案','packaging-box','为多件组合规划分隔和固定方式。'],['样品寄送包装','纸箱方案','packaging-box','按样品脆弱点与物流路线评估保护需求。'],
      ['瓦楞纸材选型','结构与印刷','packaging-material','根据承载与结构沟通纸材和楞型。'],['品牌印刷方案','结构与印刷','packaging-box','确认图稿、色彩、印刷位置和打样标准。'],['内衬开发方案','结构与印刷','packaging-material','围绕产品接触面和固定方式讨论结构。'],['包装结构评估','结构与印刷','packaging-material','从产品尺寸、装箱数量与运输条件开始评估。'],
    ],['材料 / 结构','订购方式'],['瓦楞纸 / 楞型待确认','牛皮纸 / 克重待确认','纸基内衬 / 打样确认']),
    capabilities:[{title:'结构先行',desc:'先确认装什么、怎么运输，再讨论盒型。'},{title:'纸材与印刷',desc:'把色彩、图稿和材料放在一起校样。'},{title:'包装适配',desc:'用装配样品检查空隙、保护与开箱体验。'}],steps:[{title:'产品信息',desc:'提供尺寸、重量与运输方式。'},{title:'结构提案',desc:'讨论盒型、内衬和材料。'},{title:'打样确认',desc:'核对装配、色彩与触感。'},{title:'批量准备',desc:'确认图稿版本、包装数量和交付安排。'}],questions:['没有刀模图可以开始吗？','如何确认印刷颜色？','运输保护如何评估？'],inquiryFields:['内尺寸 / 产品重量','盒型 / 纸材','印刷颜色 / 图稿'],story:'PAPERFORM 展示包装业务如何在线完成初步选型与询价。所有材料参数为待确认选项，不暗示图库照片具有特定环保认证或承载性能。' },
  { slug:'machinery',blueprint:'b2b-machinery',label:'机械 / 工业设备',brand:'AXIS WORKS',tagline:'让设备选型，回到工况本身。',description:'以应用、技术沟通和交付支持为中心，展示工业设备的项目采购流程。',accent:'#B87324',background:'#F1F2F1',hero:'machinery-system',detail:'machinery-factory',heroVariant:'fullbleed',categories:['系统选型','项目服务'],
    products:products('aw',[
      ['工业管路系统评估','系统选型','machinery-system','根据介质、环境和维护空间讨论系统配置。'],['容器单元选型','系统选型','machinery-system','从工况条件开始确认结构与选型资料。'],['生产设备适配','系统选型','machinery-factory','明确现有生产环节与设备接口。'],['车间单元规划','系统选型','machinery-factory','讨论空间、物流和操作维护需求。'],
      ['工艺需求评估','项目服务','machinery-system','将应用要求整理为供应商可评估的技术简报。'],['设备接口沟通','项目服务','machinery-factory','核对电气、管路和上下游衔接条件。'],['验收方案协作','项目服务','machinery-system','在采购前明确测试场景和交付资料。'],['维护资料规划','项目服务','machinery-factory','梳理易损件、操作说明与维护记录需求。'],
    ],['项目输入','交付方式'],['工况 / 介质 / 空间待确认','产线接口 / 安装条件待确认','技术简报 / 实际评估']),
    capabilities:[{title:'应用评估',desc:'从工况和流程出发，避免仅比较设备名称。'},{title:'技术协作',desc:'明确接口、安装环境和验收方法。'},{title:'交付支持',desc:'提前沟通资料、培训和维护安排。'}],steps:[{title:'工况简报',desc:'描述介质、流程与现场条件。'},{title:'技术对齐',desc:'确认接口、配置和项目范围。'},{title:'验收约定',desc:'明确测试方法与交付资料。'},{title:'交付计划',desc:'讨论运输、安装与维护支持。'}],questions:['选型前需要哪些工况信息？','如何与现有产线衔接？','验收标准何时确定？'],inquiryFields:['应用工况','现场接口 / 空间','目标产能 / 验收要求'],story:'AXIS WORKS 是工业设备展示品牌。图片用于表现工业场景，不代表自有工厂或实际供货设备；具体性能、压力等级和资质必须由实际供应商核实。' },
  { slug:'electronics',blueprint:'b2b-electronics',label:'消费电子 / 音频',brand:'WAVEFORM',tagline:'让声音，拥有自己的表达。',description:'用清晰的产品系列和品牌开发路径，展示消费电子的 OEM 合作方式。',accent:'#335B86',background:'#F0F3F6',hero:'electronics-white',detail:'electronics-black',heroVariant:'card',categories:['音频系列','品牌协作'],
    products:products('wv',[
      ['日常头戴音频选型','音频系列','electronics-white','围绕佩戴、收纳与使用场景讨论选型方向。'],['桌面聆听方案','音频系列','electronics-black','展示桌面音频产品的选型信息结构。'],['便携音频方案','音频系列','electronics-white','确认目标尺寸、连接方式与携带需求。'],['礼赠音频方案','音频系列','electronics-white','围绕礼赠定位组织产品和包装组合。'],
      ['外观色彩开发','品牌协作','electronics-white','以色板和样机统一品牌视觉。'],['品牌包装协作','品牌协作','electronics-black','对齐包装结构、说明书和标识。'],['试样评估方案','品牌协作','electronics-white','用明确的体验记录推进样机确认。'],['市场适配方案','品牌协作','electronics-black','根据目标市场核对标签、测试和资料需求。'],
    ],['选型输入','合作方式'],['佩戴 / 连接需求待确认','外观 / 接口待确认','目标市场 / 测试要求待确认']),
    capabilities:[{title:'产品定义',desc:'从用户场景定义连接、佩戴和收纳需求。'},{title:'品牌表达',desc:'色彩、标识、包装与说明保持一致。'},{title:'测试协作',desc:'按目标市场逐项确认测试与标签要求。'}],steps:[{title:'目标与场景',desc:'明确用户、市场和使用场景。'},{title:'方案选择',desc:'确认外观、结构与开发范围。'},{title:'样机评估',desc:'记录体验与测试反馈。'},{title:'交付确认',desc:'对齐包装、标签及资料。'}],questions:['能从已有外观方向开始吗？','包装和说明书是否一起规划？','如何确认目标市场要求？'],inquiryFields:['连接 / 使用场景','外观与包装','目标市场'],story:'WAVEFORM 是音频行业的展示品牌。照片用于呈现产品视觉方向，不代表平台拥有图中产品设计，也不作续航、降噪或认证承诺。' },
];
export function getIndustry(slug: string) { return INDUSTRIES.find(item => item.slug === slug); }
export function demoHref(slug: string, page: string = '', style: ShowcaseStyle = 'signature') { return `/showcase/${slug}${page ? `/${page}` : ''}?style=${style}`; }
export function starterBrief(demo: IndustryDemo, style: ShowcaseStyle) { return `我想建设一个${demo.label}网站，参考行业示范站的${STYLE_NAMES[style]}风格。请包含产品系列、定制能力、合作流程、关于我们、行业询价表单。优先展示：${demo.capabilities.map(c => c.title).join('、')}。公司名称、产品参数、认证和案例请向我确认，不使用演示品牌或编造信息。`; }
