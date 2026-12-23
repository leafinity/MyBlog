// lib/notion.ts
import {
  getCloudinaryPhotosByAlbum,
  getAllCloudinaryScreensaverPhotos,
  optimizeCloudinaryUrl,
} from './cloudinary';

// 建立 database 對應表
const zhDatabaseID = process.env.NOTION_DATABASE_ID!
const enDatabaseID = process.env.NOTION_DATABASE_EN_ID!
const galleryAlbumsDbID = process.env.NOTION_GALLERY_ALBUMS_DB_ID!;
const galleryPhotosDbID = process.env.NOTION_GALLERY_PHOTOS_DB_ID!;

const dbMap: Record<string, string> = {
  'zh': zhDatabaseID,
  'en': enDatabaseID,
  'gallery-albums': galleryAlbumsDbID,
  'gallery-photos': galleryPhotosDbID,
};

type DatabaseType = 'zh' | 'en' | 'gallery-albums' | 'gallery-photos';

// 獲取首頁的文章列表
export async function getPublishedPosts(lang: 'zh' | 'en' = 'zh') {
  const results = await queryNotionDatabase(
    {
      and: [
        { property: 'status', select: { equals: 'Published' } },
        { property: 'type', select: { equals: 'Post' } }
      ]
    },
    [{ property: 'date', direction: 'descending' }],
    lang
  );

  // 2. 將回傳結果 Mapping 成你要的格式
  return results.map((page: any) => ({
    id: page.id,
    title: page.properties.title?.title[0]?.plain_text || '無標題',
    slug: page.properties.slug?.rich_text[0]?.plain_text || '',
    summary: page.properties.summary?.rich_text[0]?.plain_text || '',
    date: page.properties.date?.date?.start || '',
    coverUrl: getPostCoverUrl(page),
    category: page.properties.category?.select?.name || '',
    tags: page.properties.tags?.multi_select?.map((tag: any) => tag.name) || [],
    location: page.properties.location?.rich_text[0]?.plain_text || '',
  }));
}

export async function getPostsByCategory(category: string) {
  const allPosts = await getPublishedPosts();
  return allPosts.filter((post: any) => post.category === category);
}

export async function getPostsByTag(tag: string) {
  const allPosts = await getPublishedPosts();
  return allPosts.filter((post: any) => post.tags?.includes(tag));
}

export async function getPostBySlug(slug: string, lang: 'zh' | 'en' = 'zh') {
  const results = await queryNotionDatabase(
    {
      and: [
        { property: 'slug', rich_text: { equals: slug } },
        { property: 'status', select: { equals: 'Published' } },
      ]
    },
    undefined,
    lang
  );

  if (results.length === 0) return null;

  const page = results[0];
  return {
    id: page.id,
    title: page.properties.title?.title[0]?.plain_text || '無標題',
    date: page.properties.date?.date?.start || '',
    tags: page.properties.tags?.multi_select?.map((tag: any) => tag.name) || [],
    type: page.properties.type?.select?.name || 'Unknown',
    summary: page.properties.summary?.rich_text[0]?.plain_text || '',
    coverUrl: getPostCoverUrl(page),
  };
}

export async function getAlbums() {
  const results = await queryNotionDatabase(
    { property: 'status', select: { equals: 'Published' } },
    [{ property: 'date', direction: 'descending' }],
    'gallery-albums'
  );
  return results.map((page: any) => ({
    slug: page.properties.slug?.select?.name || '',
    titleZH: page.properties.title_zh?.title[0]?.plain_text || '無標題',
    titleEN: page.properties.title_en?.rich_text[0]?.plain_text || 'Untitled',
    coverUrl: page.properties.cover?.url || '',
    date: page.properties.date?.date?.start,
    location: page.properties.location?.rich_text[0]?.plain_text || '',
  }));
}

export async function getPhotosByAlbum(tripSlug: string) {
  // 優先從 Cloudinary 根目錄 <slug> 資料夾讀取
  const cloudinaryPhotos = await getCloudinaryPhotosByAlbum(tripSlug);
  if (cloudinaryPhotos.length > 0) {
    return cloudinaryPhotos;
  }

  // Fallback: 若該相簿尚未搬到 Cloudinary 資料夾，改讀原本 Notion Gallery Photos
  if (!galleryPhotosDbID) {
    return [];
  }

  const results = await queryNotionDatabase(
    {
      and: [
        { property: 'slug', select: { equals: tripSlug } }
      ]
    },
    undefined,
    'gallery-photos'
  );

  return results.map((page: any) => {
    const url = page.properties.url?.url || '';
    return {
      id: page.id,
      url: url,
      cloudinaryUrl: optimizeCloudinaryUrl(url, 800),
      alt: page.properties.alt?.title?.[0]?.plain_text || 'photo',
    };
  });
}

export async function getAllScreensaverPhotos() {
  const [albums, notionResults] = await Promise.all([
    getAlbums(),
    galleryPhotosDbID
      ? queryNotionDatabase(undefined, undefined, 'gallery-photos')
      : Promise.resolve([]),
  ]);

  const albumSlugs = albums.map((album: { slug: string }) => album.slug).filter(Boolean);
  const cloudinaryPhotos = await getAllCloudinaryScreensaverPhotos(albumSlugs);

  // 已在 Cloudinary 有照片的相簿以 Cloudinary 為準，避免與舊 Notion 資料重複
  const cloudinarySlugs = new Set(
    cloudinaryPhotos.map((photo) => photo.slug).filter(Boolean)
  );
  const cloudinaryUrls = new Set(cloudinaryPhotos.map((photo) => photo.url));

  const notionPhotos = notionResults
    .map((page: any) => {
      const url = page.properties.url?.url || '';
      return {
        id: page.id,
        url: url,
        cloudinaryUrl: optimizeCloudinaryUrl(url, 2000),
        slug: page.properties.slug?.select?.name || '',
        alt: page.properties.alt?.title?.[0]?.plain_text || 'photo',
      };
    })
    .filter(
      (photo: { url: string; slug: string }) =>
        photo.url &&
        !cloudinarySlugs.has(photo.slug) &&
        !cloudinaryUrls.has(photo.url)
    );

  return [...cloudinaryPhotos, ...notionPhotos];
}

async function queryNotionDatabase(filter: any, sorts?: any[], dbType: DatabaseType = 'zh') {

  const targetDbId = dbMap[dbType];
  
  try {
    const body: any = { filter };
    if (sorts) {
      body.sorts = sorts;
    }

    const response = await fetch(
      `https://api.notion.com/v1/databases/${targetDbId}/query`,
      {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${process.env.NOTION_TOKEN}`,
          'Notion-Version': '2022-06-28',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
        next: { 
          revalidate: 3600,
          tags: [`notion-database-${dbType}`],
        }
      }
    );

    if (!response.ok) {
      console.error("Notion API 請求失敗:", response.status, response.statusText);
      return [];
    }

    const data = await response.json();
    return data.results;
  } catch (error) {
    console.error("抓取資料庫失敗:", error);
    return [];
  }
}

function getPostCoverUrl(post: any): string {
  const cloudinaryUrl = post?.properties?.cover_url?.url;
  if (cloudinaryUrl) {
    return cloudinaryUrl;
  }

  // Fallback: 沒填就讀原本的 cover (Files & media 屬性)
  const customCover = post?.properties?.cover?.files?.[0];
  if (customCover) {
    const fallbackUrl = customCover.file?.url || customCover.external?.url;
    if (fallbackUrl) return fallbackUrl;
  }

  return '/default-cover.jpg';
}
