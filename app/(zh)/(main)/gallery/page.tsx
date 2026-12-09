import { getAlbums } from '../../../../lib/notion';
import LoadMoreAlbums from '../../../..//components/LoadMoreAlbums';
import PageHeader from '../../../../components/PageHeader';

export const revalidate = 3600;

export default async function GalleryIndexPage() {
  const albums = await getAlbums();

  return (
    <div className="max-w-6xl mx-auto px-6 py-12 md:py-20 bg-[#fafafa] min-h-screen">
      <PageHeader
        title="攝影相簿"
        subtitle="透過相機鏡頭，紀錄每一次的北歐與世界足跡。"
        className="mb-0"
      />

      {albums.length === 0 ? (
        <div className="text-center text-gray-500 py-20">目前尚無相簿資料</div>
      ) : (
        <LoadMoreAlbums albums={albums} lang="zh" />
      )}

    </div>
  );
}