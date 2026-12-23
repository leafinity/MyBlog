// lib/cloudinary.ts

const MAX_SEARCH_PAGES = 10;
const SLUG_CHUNK_SIZE = 15;

interface CloudinaryResource {
  asset_id?: string;
  public_id: string;
  secure_url: string;
  asset_folder?: string;
  folder?: string;
  display_name?: string;
  filename?: string;
  context?: {
    alt?: string;
    caption?: string;
    custom?: {
      alt?: string;
      caption?: string;
    };
  };
}

interface CloudinarySearchResponse {
  resources?: CloudinaryResource[];
  next_cursor?: string;
}

export interface GalleryPhoto {
  id: string;
  url: string;
  cloudinaryUrl: string;
  alt: string;
}

export interface ScreensaverPhoto extends GalleryPhoto {
  slug: string;
}

function getCloudinaryConfig() {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
  const apiKey = process.env.CLOUDINARY_API_KEY?.trim();
  const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();

  if (!cloudName || !apiKey || !apiSecret) {
    console.warn('Cloudinary 環境變數未完整設定，改用 Notion fallback');
    return null;
  }

  return { cloudName, apiKey, apiSecret };
}

function isSafeSlug(slug: string): boolean {
  return (
    Boolean(slug) &&
    !slug.includes('..') &&
    !slug.includes('"') &&
    !slug.includes('\\') &&
    !slug.includes('/')
  );
}

async function searchCloudinary(
  expression: string,
  revalidate: number,
  tag: string
): Promise<{
  ok: boolean;
  status: number;
  errorText?: string;
  resources: CloudinaryResource[];
}> {
  const config = getCloudinaryConfig();
  if (!config) {
    return { ok: false, status: 0, resources: [] };
  }

  const authHeader = `Basic ${Buffer.from(`${config.apiKey}:${config.apiSecret}`).toString('base64')}`;
  const endpoint = `https://api.cloudinary.com/v1_1/${config.cloudName}/resources/search`;
  const allResources: CloudinaryResource[] = [];
  let nextCursor: string | undefined;

  try {
    for (let page = 0; page < MAX_SEARCH_PAGES; page++) {
      const body: Record<string, unknown> = {
        expression,
        sort_by: [{ created_at: 'desc' }],
        max_results: 500,
        with_field: ['context'],
      };
      if (nextCursor) {
        body.next_cursor = nextCursor;
      }

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: authHeader,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
        next: {
          revalidate,
          tags: [tag],
        },
      });

      if (!response.ok) {
        const errorText = await response.text().catch(() => '');
        return { ok: false, status: response.status, errorText, resources: [] };
      }

      const data = (await response.json()) as CloudinarySearchResponse;
      if (Array.isArray(data.resources)) {
        allResources.push(...data.resources);
      }

      if (!data.next_cursor) {
        break;
      }
      nextCursor = data.next_cursor;
    }

    return { ok: true, status: 200, resources: allResources };
  } catch (error) {
    console.error('Cloudinary 搜尋失敗:', error);
    return { ok: false, status: 0, resources: [] };
  }
}

async function searchWithFolderFallback(
  dynamicExpression: string,
  fixedExpression: string,
  revalidate: number,
  tag: string
): Promise<CloudinaryResource[]> {
  if (!getCloudinaryConfig()) {
    return [];
  }

  // 優先使用新版 Dynamic Folder 模式 (asset_folder)
  const dynamicResult = await searchCloudinary(dynamicExpression, revalidate, tag);
  if (dynamicResult.ok && dynamicResult.resources.length > 0) {
    return dynamicResult.resources;
  }

  // 相容舊版 Fixed Folder 模式 (folder)
  if (dynamicResult.status === 400 || (dynamicResult.ok && dynamicResult.resources.length === 0)) {
    const fixedResult = await searchCloudinary(fixedExpression, revalidate, `${tag}-legacy`);
    if (fixedResult.ok) {
      return fixedResult.resources;
    }
    if (fixedResult.status && fixedResult.status !== 400) {
      console.error('Cloudinary API 請求失敗:', fixedResult.status, fixedResult.errorText || '');
    }
  } else if (dynamicResult.status) {
    console.error('Cloudinary API 請求失敗:', dynamicResult.status, dynamicResult.errorText || '');
  }

  return [];
}

function getResourceAlt(resource: CloudinaryResource): string {
  return (
    resource.context?.alt ||
    resource.context?.custom?.alt ||
    resource.context?.caption ||
    resource.context?.custom?.caption ||
    resource.display_name ||
    resource.filename ||
    'photo'
  );
}

function extractSlugFromFolder(resource: CloudinaryResource): string {
  const rawFolder = (resource.asset_folder || resource.folder || '').replace(/^\/+|\/+$/g, '');
  if (!rawFolder) {
    return '';
  }
  return rawFolder.split('/')[0] || '';
}

export function optimizeCloudinaryUrl(url: string, width = 1200): string {
  if (!url || !url.includes('cloudinary.com')) return url;
  return url.replace('/upload/', `/upload/f_auto,q_auto,w_${width}/`);
}

export async function getCloudinaryPhotosByAlbum(tripSlug: string): Promise<GalleryPhoto[]> {
  if (!isSafeSlug(tripSlug)) {
    return [];
  }

  const resources = await searchWithFolderFallback(
    `resource_type:image AND asset_folder="${tripSlug}"`,
    `resource_type:image AND folder="${tripSlug}"`,
    3600,
    `cloudinary-album-${tripSlug}`
  );

  return resources.map((resource) => ({
    id: resource.asset_id || resource.public_id,
    url: resource.secure_url,
    cloudinaryUrl: optimizeCloudinaryUrl(resource.secure_url, 800),
    alt: getResourceAlt(resource),
  }));
}

export async function getAllCloudinaryScreensaverPhotos(
  albumSlugs: string[]
): Promise<ScreensaverPhoto[]> {
  const safeSlugs = Array.from(new Set(albumSlugs.filter(isSafeSlug)));
  if (safeSlugs.length === 0) {
    return [];
  }

  const chunks: string[][] = [];
  for (let i = 0; i < safeSlugs.length; i += SLUG_CHUNK_SIZE) {
    chunks.push(safeSlugs.slice(i, i + SLUG_CHUNK_SIZE));
  }

  const resultsByChunk = await Promise.all(
    chunks.map((chunk, idx) => {
      const dynamicFolders = chunk.map((slug) => `asset_folder="${slug}"`).join(' OR ');
      const fixedFolders = chunk.map((slug) => `folder="${slug}"`).join(' OR ');
      return searchWithFolderFallback(
        `resource_type:image AND (${dynamicFolders})`,
        `resource_type:image AND (${fixedFolders})`,
        3600,
        `cloudinary-gallery-all-${idx}`
      );
    })
  );

  return resultsByChunk.flat().map((resource) => ({
    id: resource.asset_id || resource.public_id,
    url: resource.secure_url,
    cloudinaryUrl: optimizeCloudinaryUrl(resource.secure_url, 2000),
    slug: extractSlugFromFolder(resource),
    alt: getResourceAlt(resource),
  }));
}
