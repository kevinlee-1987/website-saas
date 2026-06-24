import { PortalAuthProvider } from "@/components/portal/PortalAuthProvider";
import { PortalChrome } from "@/components/portal/PortalChrome";

// 买家采购门户(第三身份)。嵌在 /site 的 SiteShell 主题下,再叠一层独立买家会话
// 与门户子导航。登录页本身不要 chrome —— PortalChrome 对 /site/portal/login 透传。
export default function PortalLayout({ children }: { children: React.ReactNode }) {
  return (
    <PortalAuthProvider>
      <PortalChrome>{children}</PortalChrome>
    </PortalAuthProvider>
  );
}
