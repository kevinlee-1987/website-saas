// 首屏专用的较快 CSS 入场包装。Reveal 也已是服务端可见的
// CSS 渐进增强；Rise 只保留更短节奏，不承担可见性闸门。
export function Rise({
  children,
  delay = 0,
  className = "",
}: {
  children: React.ReactNode;
  delay?: number;
  className?: string;
}) {
  return (
    <div
      className={`site-rise ${className}`}
      style={delay ? { animationDelay: `${delay}ms` } : undefined}
    >
      {children}
    </div>
  );
}
