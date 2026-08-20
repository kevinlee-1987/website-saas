import { describe, expect, it } from 'vitest';
import { mediaSrcSet, mediaSrc, API_BASE } from './config';

// 节点 7.3:srcset 里的地址与 MediaAsset.url 同源(常是 /uploads/… 相对路径)。
// web 与 API 不同源,漏了前缀就会整片破图 —— 这里锁死转换行为。
describe('mediaSrcSet', () => {
  it('给每个相对地址补上 API 源并保留宽度描述符', () => {
    const out = mediaSrcSet('/uploads/t1/a-thumb.webp 320w, /uploads/t1/a-medium.webp 800w');
    expect(out).toBe(
      `${API_BASE}/uploads/t1/a-thumb.webp 320w, ${API_BASE}/uploads/t1/a-medium.webp 800w`,
    );
  });

  it('绝对地址(CDN/对象存储公开域)原样透传', () => {
    const out = mediaSrcSet('https://cdn.example.com/t1/a-thumb.webp 320w');
    expect(out).toBe('https://cdn.example.com/t1/a-thumb.webp 320w');
  });

  it('空值返回 undefined,让 <img> 直接省掉 srcSet 属性回退原图', () => {
    expect(mediaSrcSet(undefined)).toBeUndefined();
    expect(mediaSrcSet(null)).toBeUndefined();
    expect(mediaSrcSet('')).toBeUndefined();
    // 只有分隔符、没有实际地址时同样不产出半成品
    expect(mediaSrcSet(' , , ')).toBeUndefined();
  });

  it('缺宽度描述符的项不会被拼出多余空格', () => {
    expect(mediaSrcSet('/uploads/t1/a.webp')).toBe(mediaSrc('/uploads/t1/a.webp'));
  });
});
