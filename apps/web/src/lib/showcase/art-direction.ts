// Content and sequence follow the buyer's task, not a shared hero/features template.
export const ART_DIRECTION: Record<string, { collection: string; capability: string; story: string; process: string; order: string[]; intro: string; navigation: string[] }> = {
  hardware: { collection:'零件与加工选型', capability:'先确认材料与加工要求', story:'把关键尺寸，放在讨论的起点', process:'从图纸评估到样品确认', order:['capability','collection','process','story'], intro:'从紧固件到按图加工，围绕材料、结构与表面处理整理你的采购需求。', navigation:['首页','零件与加工','工艺能力','打样流程','关于我们','发送需求'] },
  beauty: { collection:'一组产品，一种品牌表达', capability:'从配方方向到包装体验', story:'让每一次使用，都有一致的感受', process:'把品牌想法落实为样品', order:['collection','story','capability','process'], intro:'探索瓶型、包装与系列搭配，为你的个护品牌建立清楚的开发方向。', navigation:['首页','产品系列','品牌开发','开发流程','品牌理念','开始合作'] },
  packaging: { collection:'找到适合产品的包装结构', capability:'材料、结构与表面工艺', story:'从一张纸，到完整的开箱体验', process:'先试装，再确认细节', order:['story','collection','process','capability'], intro:'从纸材到盒型，围绕保护、运输与开箱体验，选择适合产品的包装方向。', navigation:['首页','盒型与材料','定制工艺','打样流程','设计理念','沟通需求'] },
  bags: { collection:'为不同出行方式而设计', capability:'材料与制作细节', story:'好用的细节，来自日常', process:'从轮廓到可携带的样品', order:['story','collection','capability','process'], intro:'从皮革触感、收纳结构到携带方式，探索适合品牌的包袋系列。', navigation:['首页','包袋系列','材料与定制','开发流程','品牌故事','联系合作'] },
  machinery: { collection:'按工况选择系统方向', capability:'先定义工况，再讨论设备', story:'让设备适应你的生产过程', process:'项目评估与交付协作', order:['capability','process','collection','story'], intro:'围绕现场条件、工艺流程和维护需求，梳理工业设备的选型方向。', navigation:['首页','设备与系统','工程支持','项目流程','关于我们','咨询项目'] },
  electronics: { collection:'声音与日常体验', capability:'产品定义与品牌协作', story:'从外观到体验，保持一致', process:'一起确认产品方向', order:['collection','capability','story','process'], intro:'从外观、连接方式到包装系统，探索音频产品的品牌开发方向。', navigation:['首页','音频系列','产品定制','合作流程','品牌理念','联系合作'] },
};
