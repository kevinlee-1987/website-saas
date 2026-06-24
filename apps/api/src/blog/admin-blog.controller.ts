import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { BlogService } from './blog.service';
import {
  PostListQueryDto,
  SetPostStatusDto,
  SetTranslationsDto,
  UpsertPostCategoryDto,
  UpsertPostDto,
  UpsertTagDto,
} from './dto';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { TenantRoleGuard } from '../common/tenant-role.guard';
import { ModuleGuard } from '../common/module-access.guard';
import { CurrentTenant, RequireModule, TenantRoles } from '../common/decorators';
import type { TenantContext } from '../common/contract.types';

// 文章后台:读 VIEWER+,增改/状态 EDITOR+
// ModuleGuard 在 TenantRoleGuard 之后:站点未启用 blog 模块时后台读写一律 403。
@Controller('admin/posts')
@UseGuards(JwtAuthGuard, TenantRoleGuard, ModuleGuard)
@RequireModule('blog')
export class AdminPostController {
  constructor(private readonly blog: BlogService) {}

  @Get()
  @TenantRoles('VIEWER')
  list(@CurrentTenant() ctx: TenantContext, @Query() q: PostListQueryDto) {
    return this.blog.listPosts(ctx, q);
  }

  @Get(':id')
  @TenantRoles('VIEWER')
  get(@CurrentTenant() ctx: TenantContext, @Param('id') id: string) {
    return this.blog.getPost(ctx, id);
  }

  @Post()
  @TenantRoles('EDITOR')
  create(@CurrentTenant() ctx: TenantContext, @Body() dto: UpsertPostDto) {
    return this.blog.createPost(ctx, dto);
  }

  @Patch(':id')
  @TenantRoles('EDITOR')
  update(
    @CurrentTenant() ctx: TenantContext,
    @Param('id') id: string,
    @Body() dto: UpsertPostDto,
  ) {
    return this.blog.updatePost(ctx, id, dto);
  }

  @Patch(':id/status')
  @TenantRoles('EDITOR')
  setStatus(
    @CurrentTenant() ctx: TenantContext,
    @Param('id') id: string,
    @Body() dto: SetPostStatusDto,
  ) {
    return this.blog.setPostStatus(ctx, id, dto);
  }

  // 多语言:覆盖式保存某语言译文(EDITOR+)
  @Patch(':id/translations')
  @TenantRoles('EDITOR')
  setTranslations(
    @CurrentTenant() ctx: TenantContext,
    @Param('id') id: string,
    @Body() dto: SetTranslationsDto,
  ) {
    return this.blog.setTranslations(ctx, id, dto);
  }

  // 移入回收站(软删除)
  @Delete(':id')
  @TenantRoles('EDITOR')
  softDelete(@CurrentTenant() ctx: TenantContext, @Param('id') id: string) {
    return this.blog.softDeletePost(ctx, id);
  }

  // 从回收站恢复
  @Post(':id/restore')
  @TenantRoles('EDITOR')
  restore(@CurrentTenant() ctx: TenantContext, @Param('id') id: string) {
    return this.blog.restorePost(ctx, id);
  }

  // 彻底删除(仅回收站项)
  @Delete(':id/purge')
  @TenantRoles('EDITOR')
  purge(@CurrentTenant() ctx: TenantContext, @Param('id') id: string) {
    return this.blog.purgePost(ctx, id);
  }
}

// 文章分类
@Controller('admin/post-categories')
@UseGuards(JwtAuthGuard, TenantRoleGuard)
export class AdminPostCategoryController {
  constructor(private readonly blog: BlogService) {}

  @Get()
  @TenantRoles('VIEWER')
  list(@CurrentTenant() ctx: TenantContext) {
    return this.blog.listPostCategories(ctx);
  }

  @Post()
  @TenantRoles('EDITOR')
  create(
    @CurrentTenant() ctx: TenantContext,
    @Body() dto: UpsertPostCategoryDto,
  ) {
    return this.blog.createPostCategory(ctx, dto);
  }

  @Patch(':id')
  @TenantRoles('EDITOR')
  update(
    @CurrentTenant() ctx: TenantContext,
    @Param('id') id: string,
    @Body() dto: UpsertPostCategoryDto,
  ) {
    return this.blog.updatePostCategory(ctx, id, dto);
  }

  @Delete(':id')
  @TenantRoles('EDITOR')
  remove(@CurrentTenant() ctx: TenantContext, @Param('id') id: string) {
    return this.blog.deletePostCategory(ctx, id);
  }
}

// 标签
@Controller('admin/tags')
@UseGuards(JwtAuthGuard, TenantRoleGuard)
export class AdminTagController {
  constructor(private readonly blog: BlogService) {}

  @Get()
  @TenantRoles('VIEWER')
  list(@CurrentTenant() ctx: TenantContext) {
    return this.blog.listTags(ctx);
  }

  @Post()
  @TenantRoles('EDITOR')
  create(@CurrentTenant() ctx: TenantContext, @Body() dto: UpsertTagDto) {
    return this.blog.createTag(ctx, dto);
  }
}
