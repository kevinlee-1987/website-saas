import { redirect } from "next/navigation";

// Root simply funnels into the tenant admin (which redirects to /login if needed).
export default function Home() {
  redirect("/admin");
}
