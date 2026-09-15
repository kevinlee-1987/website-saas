// Industry-specific information architecture. All output stays editable through
// the existing block contract; images are licensed local reference photography.
module.exports = function designIndustry({ demo, pages, block, image, url, slug, note }) {
  if (!['hardware', 'beauty', 'packaging', 'bags', 'machinery', 'electronics'].includes(demo.slug)) return pages;
  const text = markdown => block('richText', 'default', { markdown });
  const picture = (heading, body, file, variant = 'image-left') => block('imageText', variant, { heading, body, image: image(file) });
  const features = (heading, items, variant = 'list-rows') => block('features', variant, { heading, items: items.map(([title, desc]) => ({ title, desc })) });
  const action = (heading, body, label, destination = 'contact', variant = 'inline') => block('cta', variant, { heading, body, buttonLabel: label, buttonUrl: url(destination), image: image(demo.detail) });
  const hero = (heading, subheading, variant, file, label) => block('hero', variant, { heading, subheading, bgImage: image(file), ctaLabel: label, ctaUrl: url('products') });
  const links = (heading, items) => text(`## ${heading}\n\n${items.map(p => `- [${p.name}](${url(p.slug)})：${p.summary}`).join('\n')}`);
  const specs = p => text(`## ${demo.slug === 'beauty' ? '开发方向确认' : '选型资料'}\n\n${p.specs.map(([k,v]) => `- **${k}**：${v}`).join('\n')}\n\n[返回${demo.slug === 'beauty' ? '系列目录' : '选型目录'}](${url('products')})`);
  const replace = (name, blocks) => { pages.find(p => p.slug === slug(name)).blocks = blocks; };
  const process = variant => block('steps', variant, { heading: { hardware: '每一步，都留下确认依据', beauty: '从品牌简报到上市准备', packaging: '从尺寸到可试装的样盒', bags: '从材料样卡到确认样包', machinery: '从工况对齐到项目验收', electronics: '从使用体验到样机确认' }[demo.slug], items: demo.steps });
  let brief, next, detail;
  if (demo.slug === 'hardware') {
    brief = text('## 来图询价准备单\n\n- **零件与版本**：零件名称、图号、修订版本；二维图与三维模型是否一致。\n- **材料与处理**：材料牌号、表面处理、使用环境。\n- **关键要求**：配合尺寸、公差、外观面、检验方法。\n- **采购安排**：打样数量、批量数量、期望交期与收货地区。\n\n涉及保密图纸时，请先与供应商确认保密和资料接收方式。本页不提供图纸上传。');
    next = action('把图纸变成可比较的报价', '带上图号、版本与数量，先对齐加工和验收范围。', '准备来图询价', 'contact', 'band');
    const routes = features('标准件采购，还是来图加工？', [['已有规格清单', '先确认螺纹、材料与数量，再核对替代选项。'], ['有图纸或实物样品', '先评估关键配合面、加工基准与验收方法。']]);
    replace('home', [hero('从关键尺寸，开始采购对话。', '紧固件配套与来图加工分开选型，让材料、工艺和验收要求有据可查。', 'split', demo.detail, '进入零件与加工目录'), routes,
      picture('零件之外，更要看加工依据', '材料证明、图纸版本和检验记录应与订单对应。这里展示沟通范围，设备、精度及证书须由实际供应商提供。', demo.hero, 'image-right'),
      links('按采购任务开始', [demo.products[0], demo.products[6]]),
      picture('样品确认，先于批量承诺', '把尺寸、装配和表面要求落实到样品记录，再约定批量验收标准。', 'hardware-parts'), next, note]);
    replace('products', [hero('零件与加工选型', '按采购资料是否齐备选择入口；参考条目不代表现货库存。', 'minimal', demo.detail, '浏览选型'), routes,
      links('标准件与装配配套', demo.products.slice(0,4)), links('来图加工与检验协作', demo.products.slice(4)), next, note]);
    replace('capabilities', [picture('工艺能力，要能对应到你的零件', '先填写企业实际工艺与设备，再提供相关样件和可核验资料。不要用通用精度代替对图纸的评估。', demo.hero, 'image-right'), features('报价时逐项确认', [['材料追溯','牌号、批次与所需证明文件。'],['加工边界','关键尺寸、基准、表面及不可加工部位。'],['检验范围','抽检或全检、测量方法与报告格式。'],['交付保护','防锈、独立包装、标签和批次追溯。']]), next, note]);
    detail = p => [picture(p.name, p.summary, p.image), specs(p), features('报价前核对', [['装配关系','标明配合件、关键面及不可替代的要求。'],['验收依据','图纸版本、测量方法与样品确认记录一致。']]), next, note];
  } else if (demo.slug === 'beauty') {
    brief = text('## 品牌开发简报\n\n- **品牌与人群**：目标市场、使用场景、定位及参考视觉。\n- **系列计划**：核心单品、容量、首批数量和目标价位。\n- **使用体验**：期望肤感、香型、剂型；已有配方还是共同开发。\n- **包装体系**：瓶器、标签、外盒和套装搭配。\n- **上市准备**：目标时间、标签语言与待确认的测试资料。\n\n配方、功效宣称及目标市场要求须由实际供应商和相应专业人员确认。');
    next = action('你的第一组产品，想留下什么印象？', '从人群、使用体验和包装开始整理品牌简报。', '开始品牌简报', 'contact', 'boxed');
    const series = [picture('滴管系列 / 从核心单品开始', '围绕一个明确的日常使用场景，讨论肤感、容量与瓶器表达；图片不代表实际配方。', 'beauty-serum', 'stacked'), links('探索滴管开发方向', demo.products.slice(0,4)), picture('个护系列 / 让日常体验保持一致', '把清洁、身体护理与旅行组合放在同一套品牌语言里，逐项确认包装和开发范围。', 'beauty-collection', 'image-right'), links('探索个护开发方向', demo.products.slice(4))];
    replace('home', [hero('从一件单品，到完整的品牌表达。', '为个护品牌梳理产品系列、使用体验与包装方向。', 'minimal', demo.hero, '探索系列画册'), picture('从日常仪式，定义系列的起点', '先明确为谁开发、在何时使用，再讨论瓶器、肤感与组合。', 'beauty-collection', 'stacked'), links('两种系列开发入口', [demo.products[0],demo.products[4]]), picture('包装，是体验的一部分', '瓶器、标签和外盒需要一起评估。视觉样稿与实物样品共同确认，避免只凭一张效果图决定。', 'beauty-bottle', 'overlap'), next, note]);
    replace('products', [text('# 产品系列画册\n\n先选择使用场景，再进入单品的开发方向。示例照片不对应已验证配方或功效。'), ...series, next, note]);
    replace('capabilities', [picture('品牌开发，从一个清楚的方向开始', '人群、渠道与价格定位，是配方方向和包装选择的共同输入。', 'beauty-bottle', 'stacked'), features('共同完成一份开发简报', [['系列规划','确定核心单品与后续扩展，避免同时开发过多方向。'],['体验与配方','记录剂型、肤感、香型和需要验证的要求。'],['包装协作','瓶器、标签、外盒与使用方式一起打样。'],['上市资料','确认目标市场所需标签、测试和责任分工。']], 'grid-2'), next, note]);
    detail = p => [picture(p.name, p.summary, p.image, 'stacked'), features('把单品放回品牌系列中', [['使用场景','填写目标人群、使用时机与希望保留的体验。'],['视觉与包材','确认容量、瓶型及其与其他单品的搭配。']], 'grid-2'), specs(p), next, note];
  } else if (demo.slug === 'packaging') {
    brief = text('## 包装选型准备单\n\n- **装什么**：产品长 × 宽 × 高、重量、数量和易损位置；请注明单位。\n- **怎么装**：单件或套装、内衬、配件、开箱与重新封装要求。\n- **怎么运**：物流方式、堆叠与仓储条件。\n- **怎么印**：品牌图稿、色彩参考、印刷位置和表面效果。\n- **采购计划**：试样数量、批量数量与期望交付时间。\n\n请区分产品尺寸、包装内尺寸与外尺寸。纸材、承载、环保属性和测试结论均需实际确认。');
    next = action('先给产品一个合适的结构', '带上尺寸、重量与运输方式，再一起讨论纸材和印刷。', '准备包装需求', 'contact', 'inline');
    const selection = features('先选使用场景', [['运输保护','从重量、易损点和物流条件开始，确认外箱与内衬。'],['电商开箱','兼顾装配、保护与开箱体验，确认封口和回装。'],['套装组合','梳理每件产品的位置、配件与分隔方式。'],['图稿与结构','已有盒型先核对尺寸；没有刀模图可先提供产品资料。']], 'grid-2');
    replace('home', [hero('包装选型，从装什么开始。', '产品尺寸、运输条件与开箱体验，决定盒型和材料的讨论顺序。', 'split', 'packaging-box', '按场景找包装'), selection,
      picture('外箱与内衬，要一起考虑', '先检查产品在包装内的位置与空隙，再确认保护方案。材料摄影用于视觉说明，不作为承载依据。', 'packaging-material', 'overlap'),
      links('把场景落实到方案', [demo.products[1], demo.products[6], demo.products[7]]), picture('从图稿到实物，保留一轮试装', '用样盒确认尺寸、开合与装配，再核对印刷位置和图稿版本。', 'packaging-box', 'image-right'), next, note]);
    replace('products', [text('# 按用途选择包装方案\n\n这里是选型入口，不是自动计算器。具体盒型、纸材与性能需要结合产品试装确认。'), selection, links('外箱与寄送', demo.products.slice(0,4)), picture('结构确定之后，再讨论材料与印刷', '将纸材、内衬和图稿放在同一份打样说明中。', 'packaging-material', 'overlap'), links('纸材、内衬与印刷', demo.products.slice(4)), next, note]);
    replace('capabilities', [features('结构、材料、印刷各确认什么', [['结构','内外尺寸、开合、内衬与装配方式。'],['材料','纸材选项、表面要求与实际测试范围。'],['印刷','源文件、色彩参考、印刷区域与图稿版本。'],['试装','实际产品与配件放入后，记录空隙和取放体验。']], 'grid-2'), picture('样盒是结构评估的起点', '视觉稿确认设计方向，实物试装确认尺寸与装配；运输要求另行约定验证方式。', 'packaging-box', 'image-right'), next, note]);
    detail = p => [picture(p.name, p.summary, p.image, 'overlap'), features('用三个问题核对适配', [['装入尺寸','产品尺寸与包装内尺寸分别记录，注明单位。'],['保护方式','说明重量、易损点及是否需要内衬。'],['运输与开箱','说明物流、堆叠、开合和回装要求。']]), specs(p), next, note];
  } else if (demo.slug === 'bags') {
    brief = text('## 包袋开发简报\n\n- **使用场景**：通勤、旅行或礼赠；需要放入的物品与携带方式。\n- **结构与尺寸**：外形尺寸、内袋、开合及肩带需求，注明单位。\n- **材料与触感**：参考样卡、纹理、颜色、内衬与五金；成分以供应商确认资料为准。\n- **品牌细节**：标识位置、工艺、包装与目标价位。\n- **打样计划**：首样数量、修改重点、首批数量与期望交期。\n\n照片只表达视觉方向。实物颜色、触感和耐用性需要通过样卡、样包及约定测试确认。');
    next = action('把喜欢的轮廓，整理成可打样的需求', '带上用途、参考图与需要收纳的物品清单。', '准备包袋开发简报', 'contact', 'boxed');
    replace('home', [hero('为每一种随行，留出合适的位置。', '从材质触感、收纳结构到携带方式，规划属于品牌的包袋系列。', 'fullbleed', 'bags-studio', '浏览包袋与材质'),
      picture('先想装什么，再决定包的轮廓', '通勤、轻便出行和礼赠，对容量与开合有不同要求。先定义日常动作，再讨论外形。', 'bags-leather', 'stacked'), links('按随行方式探索', demo.products.slice(0,4)),
      features('一只包的手感，来自细节的配合', [['材料','用真实样卡确认纹理、厚度与颜色。'],['结构','用样包检查取放、内袋与开合。'],['辅料','五金、拉链、肩带与标识同步确认。']], 'list-rows'),
      picture('让系列拥有一致的细节语言', '同一组材料和标识，可以延展到不同的尺寸与用途。具体开发范围与供应商确认。', 'bags-studio', 'overlap'), next, note]);
    replace('products', [text('# 包袋与材料画册\n\n先从使用方式挑选轮廓，再进入材料、辅料与品牌开发。'), picture('日常系列 / 让收纳更顺手', '以要携带的物品为起点，确定容量、开合和背负方式。', 'bags-studio', 'stacked'), links('日常随行与礼赠', demo.products.slice(0,4)), picture('开发细节 / 从样卡开始', '材料纹理、五金色彩和标识效果，需要在同一只样包上核对。', 'bags-leather', 'image-right'), links('材料与品牌开发', demo.products.slice(4)), next, note]);
    replace('capabilities', [picture('从一张样卡，到整只包的质感', '提供可用材料、内衬和五金选项时，同时注明供应商确认的成分与护理要求。', 'bags-leather', 'overlap'), features('样包评审清单', [['外形与收纳','检查尺寸、内袋与实际物品取放。'],['携带体验','核对肩带调节、提手与重心。'],['制作细节','记录走线、包边、开合及五金反馈。'],['品牌呈现','确认标识位置、尺寸和包装。']], 'grid-2'), next, note]);
    detail = p => [picture(p.name, p.summary, p.image, 'stacked'), specs(p), features('用实际物品核对样包', [['容量与取放','列出随身物品，标出需要独立收纳的区域。'],['手感与携带','以材料样卡及实际样包确认，不仅依赖照片。']], 'grid-2'), next, note];
  } else if (demo.slug === 'machinery') {
    brief = text('## 设备项目工况表\n\n- **生产目标**：现有流程、要解决的问题、目标产能与运行节奏。\n- **工况边界**：介质、温度、压力、环境及需要遵循的项目要求；请注明单位和范围。\n- **现场条件**：平面布置、安装空间、电气/管路接口及上下游设备。\n- **验收要求**：使用什么物料、如何测试、由谁确认、需交付哪些资料。\n- **项目计划**：预算范围、交付地区、现场支持及期望进度。\n\n这里不做自动设备选型或安全评估。性能、适用工况和安装条件必须经实际供应商及项目专业人员核实。');
    next = action('先对齐工况，再讨论设备配置', '准备现场条件与验收要求，让技术沟通有明确边界。', '整理项目工况', 'contact', 'band');
    const scope = features('先确认项目边界', [['新建生产单元','明确工艺输入、输出与现场安装条件。'],['接入现有产线','核对上下游接口、空间和停机安排。'],['验收与维护规划','在采购前明确测试方法、资料与支持范围。']], 'list-rows');
    replace('home', [hero('设备选型，先把现场说清楚。', '从工况、接口与验收目标出发，组织工业设备的技术沟通。', 'split', 'machinery-system', '进入设备与项目目录'), scope, process('vertical'),
      picture('接口对齐，决定项目如何落地', '电气、管路和上下游衔接条件应与配置同时确认。场景图片不代表本企业自有工厂。', 'machinery-factory', 'image-right'), links('按项目任务查看', [demo.products[0],demo.products[5],demo.products[6]]),
      picture('把维护资料放进交付范围', '提前约定操作说明、备件清单、培训和支持边界，不把交付等同于设备到场。', 'machinery-system'), next, note]);
    replace('products', [text('# 设备与项目目录\n\n参考方案用于组织技术沟通，不代表已验证性能或现货设备。'), scope, links('系统与生产单元', demo.products.slice(0,4)), links('接口、验收与维护协作', demo.products.slice(4)), next, note]);
    replace('capabilities', [features('技术对齐的四个交付物', [['工况说明','记录输入范围、现场限制与尚待确认的信息。'],['接口清单','列明接口位置、规格及双方责任。'],['验收方案','约定测试物料、方法与确认记录。'],['维护资料','明确说明书、备件与支持安排。']], 'list-rows'), picture('让配置对应现场约束', '尺寸、安装与操作维护空间应在技术沟通中落实。实际设备参数需由供应商提供。', 'machinery-factory', 'image-right'), next, note]);
    detail = p => [picture(p.name, p.summary, p.image, 'image-right'), features('技术评估输入', [['工况范围','明确介质、运行范围和使用环境，注明单位。'],['现场接口','核对安装空间与上下游衔接条件。'],['验收目标','在报价前约定测试场景及交付资料。']], 'list-rows'), specs(p), next, note];
  } else {
    brief = text('## 音频产品开发简报\n\n- **使用人群**：通勤、桌面聆听或礼赠；优先解决的体验问题。\n- **产品输入**：佩戴形式、连接方式、接口、操作及兼容设备。\n- **品牌外观**：颜色、标识、表面效果、包装及说明书语言。\n- **样机评估**：佩戴、操作、连接与声音体验的确认方法。\n- **目标市场**：销售地区、渠道、首批数量与期望上市时间。\n\n续航、降噪、防护等级及认证均不能由外观图片推断。测试范围、性能与市场要求由实际供应商及相应专业人员确认。');
    next = action('让产品定义，从真实的使用场景开始', '把佩戴、连接、外观与目标市场写进同一份简报。', '准备音频开发需求', 'contact', 'inline');
    replace('home', [hero('从佩戴，到每一次连接。', '围绕日常使用体验，规划音频产品与品牌开发方向。', 'centered', 'electronics-white', '探索音频系列'),
      links('为你的使用场景选方向', demo.products.slice(0,4)), picture('外观可以选择，体验需要确认', '从颜色、标识与包装开始，再通过样机记录佩戴、操作和连接反馈。', 'electronics-black', 'overlap'),
      features('一份清楚的产品定义', [['佩戴与操作','尺寸、触感和控制方式需要实物评估。'],['连接与兼容','记录设备、接口与需要验证的使用场景。'],['品牌与包装','统一机身、包装及说明书的表达。'],['市场与资料','按销售地区核对测试范围和交付文件。']], 'grid-2'),
      picture('用样机把讨论变成记录', '将体验反馈与样机版本对应，区分必须保留的要求和可调整的选项。', 'electronics-white', 'image-right'), next, note]);
    replace('products', [picture('音频系列 / 从场景定义产品', '通勤、桌面与礼赠有不同的佩戴、连接和包装需求。', 'electronics-white', 'image-right'), links('音频使用方向', demo.products.slice(0,4)), features('进入开发前先对齐', [['产品选择','已有产品方向，先核对体验与兼容需求。'],['品牌开发','需要外观和包装协作，先确认样机及图稿范围。']], 'grid-2'), links('品牌与样机协作', demo.products.slice(4)), next, note]);
    replace('capabilities', [picture('把外观、体验与市场放在一起评估', '用参考图和样机明确产品方向，测试与资料需求应在开发前沟通。', 'electronics-black', 'stacked'), features('开发协作范围', [['外观定义','颜色、表面、标识位置与样稿。'],['样机评估','佩戴、操作、连接及使用反馈。'],['包装资料','包装结构、配件及说明书语言。'],['市场适配','销售地区、测试要求与责任分工。']], 'grid-2'), next, note]);
    detail = p => [picture(p.name, p.summary, p.image, 'overlap'), specs(p), features('试样时记录什么', [['佩戴与使用','记录使用时长、场景与操作反馈，不预设性能结论。'],['连接与配套','列出兼容设备、接口、配件和待验证事项。'],['品牌与资料','确认样机版本、标识及目标市场资料。']], 'list-rows'), next, note];
  }
  replace('process', [process(['beauty', 'bags', 'electronics'].includes(demo.slug) ? 'horizontal' : 'vertical'), brief, next, note]);
  replace('contact', [brief, text('## 联系企业\n\n[待填写] 企业名称、联系邮箱与电话。下方入口通往网站联系页；当前准备单不会上传、发送或保存资料。发布前请确认真实联系方式与询盘配置。'), block('cta', 'inline', { heading: '需求准备好了', body: '请在实际联系页提交，并注明关注的方案名称。', buttonLabel: '前往联系页', buttonUrl: '/site/contact', image: image(demo.detail) }), note]);
  for (const p of demo.products) replace(p.slug, detail(p));
  return pages;
};
