// 首屏入场包装。与 Reveal 的区别只有一点,但很关键:
// Reveal 靠 IntersectionObserver,元素初始 opacity:0,必须等 JS 水合完才会亮;
// Rise 是纯 CSS animation,浏览器一解析到就跑,首屏不会空白,JS 挂了内容照样在。
//
// 所以分工是:折叠线以上用 Rise,折叠线以下用 Reveal。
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
