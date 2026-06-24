"use client";

import Link from "next/link";
import { Card } from "@site-builder/ui";
import { usePortalAuth } from "@/components/portal/PortalAuthProvider";

export default function PortalDashboardPage() {
  const { customer } = usePortalAuth();
  if (!customer) return null; // chrome 守卫已处理

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-text">
          欢迎，{customer.name || customer.email}
        </h1>
        <p className="mt-1 text-sm text-text-soft">
          {customer.groupName
            ? `您当前属于「${customer.groupName}」分组，产品价格按该分组的阶梯价目表展示。`
            : "您当前未分组，产品按基础价展示。如需专属价目表请联系供应商。"}
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Link href="/site/portal/products">
          <Card className="h-full p-5 transition-colors hover:border-brand/50">
            <p className="text-sm font-semibold text-text">产品报价</p>
            <p className="mt-1 text-sm text-text-soft">
              浏览产品目录，查看您的分组价与阶梯价，选数量下单。
            </p>
          </Card>
        </Link>
        <Link href="/site/portal/quotes">
          <Card className="h-full p-5 transition-colors hover:border-brand/50">
            <p className="text-sm font-semibold text-text">我的报价 / 订单</p>
            <p className="mt-1 text-sm text-text-soft">
              查看历史报价与订单状态，一键快速复购。
            </p>
          </Card>
        </Link>
      </div>
    </div>
  );
}
