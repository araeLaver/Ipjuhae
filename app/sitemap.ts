import { MetadataRoute } from 'next'
import { query } from '@/lib/db'

const BASE_URL = 'https://www.ipjuhae.com'

/**
 * 첫 화면이 커뮤니티가 되면서 sitemap의 목적이 바뀌었다.
 *
 * 전에는 랜딩 한 장을 알리는 게 전부였지만, 이제는 **글 하나하나가 유입 경로**다.
 * "성남 원룸 보증금 계약 전 확인" 같은 검색으로 들어오게 하려면 글이 색인돼야 한다.
 * 그래서 공개된 글('전체' 판, 삭제되지 않은 것)을 전부 싣는다.
 *
 * 정적 경로에 `lastModified: new Date()`를 쓰지 않는다. 요청마다 "방금 고쳤다"고
 * 말하는 셈이라 크롤러는 lastmod를 신뢰하지 않게 되고, 실제로 바뀐 것과 무관하게
 * 재크롤을 유도한다. 고친 시각을 아는 글에만 lastmod를 붙인다.
 *
 * `/about`은 308로 `/service`에 넘어가고, `/privacy`·`/terms`는 meta robots가
 * noindex다. 색인되지 않는 주소를 sitemap에 두면 Search Console이 "noindex 페이지가
 * sitemap에 포함됨"으로 경고하므로 뺐다.
 */
export const revalidate = 3600

interface PostRow {
  id: string
  updated_at: string | null
  created_at: string
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticRoutes: MetadataRoute.Sitemap = [
    { url: BASE_URL, changeFrequency: 'hourly', priority: 1 },
    { url: `${BASE_URL}/properties`, changeFrequency: 'hourly', priority: 0.9 },
    { url: `${BASE_URL}/service`, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${BASE_URL}/check`, changeFrequency: 'monthly', priority: 0.9 },
    { url: `${BASE_URL}/tools/hug-check`, changeFrequency: 'monthly', priority: 0.9 },
    { url: `${BASE_URL}/tools/special-terms`, changeFrequency: 'monthly', priority: 0.9 },
    { url: `${BASE_URL}/tools/contract-day`, changeFrequency: 'monthly', priority: 0.9 },
    { url: `${BASE_URL}/tools/rent-convert`, changeFrequency: 'monthly', priority: 0.9 },
    { url: `${BASE_URL}/tools/renewal-5pct`, changeFrequency: 'monthly', priority: 0.9 },
    { url: `${BASE_URL}/tools/move-out`, changeFrequency: 'monthly', priority: 0.9 },
    { url: `${BASE_URL}/tools/broker-fee`, changeFrequency: 'monthly', priority: 0.9 },
    { url: `${BASE_URL}/demo/trust-card`, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${BASE_URL}/broker`, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${BASE_URL}/policy/news`, changeFrequency: 'hourly', priority: 0.9 },
    { url: `${BASE_URL}/policy`, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${BASE_URL}/install`, changeFrequency: 'monthly', priority: 0.7 },
    { url: `${BASE_URL}/community`, changeFrequency: 'hourly', priority: 0.8 },
    { url: `${BASE_URL}/trust-center`, changeFrequency: 'monthly', priority: 0.6 },
  ]

  let posts: PostRow[] = []
  try {
    // 로그인 없이 읽히는 글만 싣는다. 역할 판 글은 색인 대상이 아니다.
    posts = await query<PostRow>(
      `SELECT id, updated_at, created_at
         FROM community_posts
        WHERE deleted_at IS NULL AND hidden_at IS NULL AND audience = 'all'
        ORDER BY created_at DESC
        LIMIT 5000`
    )
  } catch {
    // 색인 목록 때문에 sitemap 전체가 죽으면 안 된다. 정적 경로만이라도 내보낸다.
    return staticRoutes
  }

  return [
    ...staticRoutes,
    ...posts.map((p) => ({
      url: `${BASE_URL}/community/${p.id}`,
      lastModified: new Date(p.updated_at ?? p.created_at),
      changeFrequency: 'weekly' as const,
      priority: 0.6,
    })),
  ]
}
