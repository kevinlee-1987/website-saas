import { join } from 'path';

// 本地媒体存储根目录:apps/api/uploads
// (从编译后 dist 或 src 运行都指向工程根的 uploads)
export const UPLOADS_ROOT = join(process.cwd(), 'uploads');
export const UPLOADS_ROUTE = '/uploads';
