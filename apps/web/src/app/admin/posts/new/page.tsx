"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

// 二级菜单「文章发布」入口:复用文章列表页的新建弹窗(?new=1)。
export default function NewPostPage() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/admin/posts?new=1");
  }, [router]);
  return null;
}
