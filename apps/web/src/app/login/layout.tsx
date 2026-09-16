import type { Metadata } from "next";
import type { ReactNode } from "react";

// 登录页没有对外内容,收录了只会把一个空表单放进搜索结果。
// page.tsx 是 "use client",导不出 metadata,所以用这个服务端 layout 承载。
// admin / platform / reseller 的 layout 同样是客户端组件,暂靠 robots.txt 的
// Disallow 兜住;要给它们也加 noindex,需要把各自的 layout 拆成
// 「服务端壳 + 客户端 chrome」,那是动后台外壳,单独评估。
export const metadata: Metadata = {
  title: "登录",
  robots: { index: false, follow: false },
};

export default function LoginLayout({ children }: { children: ReactNode }) {
  return children;
}
