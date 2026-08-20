import { afterEach, describe, expect, it } from 'vitest';
import {
  publicTenantHeaders,
  resolvePublicTenantSlug,
} from './public-tenant';

const originalSlug = process.env.NEXT_PUBLIC_SITE_TENANT_SLUG;

afterEach(() => {
  if (originalSlug === undefined) delete process.env.NEXT_PUBLIC_SITE_TENANT_SLUG;
  else process.env.NEXT_PUBLIC_SITE_TENANT_SLUG = originalSlug;
});

describe('public storefront tenant routing', () => {
  it('preserves a complete custom hostname instead of guessing its first label', () => {
    const key = resolvePublicTenantSlug('shop.acme.example:443');
    expect(key).toBe('shop.acme.example');
    expect(publicTenantHeaders(key)).toEqual({
      'X-Site-Host': 'shop.acme.example',
    });
  });

  it('preserves www custom domains instead of falling back to demo', () => {
    const key = resolvePublicTenantSlug('www.acme.example');
    expect(publicTenantHeaders(key)).toEqual({
      'X-Site-Host': 'www.acme.example',
    });
  });

  it('uses an explicit slug only for local development', () => {
    process.env.NEXT_PUBLIC_SITE_TENANT_SLUG = 'local-preview';
    const key = resolvePublicTenantSlug('localhost:3200');
    expect(key).toBe('local-preview');
    expect(publicTenantHeaders(key)).toEqual({
      'X-Tenant-Slug': 'local-preview',
    });
  });
});
