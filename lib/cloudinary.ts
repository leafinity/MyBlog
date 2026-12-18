// lib/cloudinary.ts

const GALLERY_ROOT_FOLDER = 'gallery';
const MAX_SEARCH_PAGES = 10;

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
): Promise<{ ok: boolean; status: number; resources: CloudinaryResource[] }> {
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
        return { ok: false, status: response.status, resources: [] };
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

  // 相容舊版 Fixed Folder 模式 (folder / public_id)
  if (dynamicResult.status === 400 || (dynamicResult.ok && dynamicResult.resources.length === 0)) {
    const fixedResult = await searchCloudinary(fixedExpression, revalidate, `${tag}-legacy`);
    if (fixedResult.ok) {
      return fixedResult.resources;
    }
    if (fixedResult.status && fixedResult.status !== 400) {
      console.error('Cloudinary API 請求失敗:', fixedResult.status);
    }
  } else if (dynamicResult.status) {
    console.error('Cloudinary API 請求失敗:', dynamicResult.status);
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
  const prefix = `${GALLERY_ROOT_FOLDER}/`;
  if (!rawFolder.startsWith(prefix)) {
    return '';
  }
  const rest = rawFolder.slice(prefix.length);
  return rest.split('/')[0] || '';
}

export function optimizeCloudinaryUrl(url: string, width = 1200): string {
  if (!url || !url.includes('cloudinary.com')) return url;
  return url.replace('/upload/', `/upload/f_auto,q_auto,w_${width}/`);
}

export async function getCloudinaryPhotosByAlbum(tripSlug: string): Promise<GalleryPhoto[]> {
  if (!isSafeSlug(tripSlug)) {
    return [];
  }

  const folderPath = `${GALLERY_ROOT_FOLDER}/${tripSlug}`;
  const resources = await searchWithFolderFallback(
    `resource_type:image AND asset_folder="${folderPath}"`,
    `resource_type:image AND folder="${folderPath}"`,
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

export async function getAllCloudinaryScreensaverPhotos(): Promise<ScreensaverPhoto[]> {
  const resources = await searchWithFolderFallback(
    `resource_type:image AND asset_folder:"${GALLERY_ROOT_FOLDER}/*"`,
    `resource_type:image AND public_id:"${GALLERY_ROOT_FOLDER}/*"`,
    3600,
    'cloudinary-gallery-all'
  );

  return resources.map((resource) => ({
    id: resource.asset_id || resource.public_id,
    url: resource.secure_url,
    cloudinaryUrl: optimizeCloudinaryUrl(resource.secure_url, 2000),
    slug: extractSlugFromFolder(resource),
    alt: getResourceAlt(resource),
  }));
}
