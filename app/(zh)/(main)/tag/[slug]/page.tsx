import { getPostsByTag } from '../../../../../lib/notion';
import LoadMoreGrid from '../../../../../components/LoadMoreGrid';
import PageHeader from '../../../../../components/PageHeader';
import { tagMap } from '../../../../../lib/mapping';

export const revalidate = 3600;

export default async function CategoryPage({ params }: { params: Promise<{ slug: string }> }) {
  const resolvedParams = await params;
  const slug = resolvedParams.slug; 
  
  // 核心魔法：去字典查出對應的中文，查不到就退回原字串
  const currentTag = tagMap[slug] || decodeURIComponent(slug);
  
  const filteredPosts = await getPostsByTag(currentTag);

  return (
    <div className="max-w-6xl mx-auto px-6 py-12 md:py-20">
      <PageHeader variant="sub" eyebrow="標籤" title={currentTag} />
      
      {filteredPosts.length > 0 ? (
        <LoadMoreGrid posts={filteredPosts} />
      ) : (
        <div className="text-center py-20 text-gray-500">此標籤尚無文章</div>
      )}
    </div>
  );
}