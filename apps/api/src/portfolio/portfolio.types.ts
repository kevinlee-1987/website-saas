// 案例契约:复用 `contracts/portfolio.contract.ts`,不再手抄(见 crm.types.ts 的说明)。
export type {
  PortfolioItemDto,
  PublicPortfolioListItem,
  PublicPortfolioDetail,
  PortfolioIndustryStat,
} from '../../../../contracts/dist/portfolio.contract';

// API 内部的分页信封:契约里公开列表用 PublicList<T>,这里保留本地别名,
// 避免各 service 重复写这四个字段。
export interface PortfolioList<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}
