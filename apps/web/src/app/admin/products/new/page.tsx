"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

// 二级菜单「发布新产品」入口:复用产品列表页的新建弹窗(?new=1),避免重复编辑器。
export default function NewProductPage() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/admin/products?new=1");
  }, [router]);
  return null;
}
