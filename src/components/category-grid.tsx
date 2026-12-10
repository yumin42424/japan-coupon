import Image from "next/image";
import Link from "next/link";
import { CATEGORIES, latinLabel } from "@/lib/taxonomy";
import { CATEGORY_IMAGES } from "@/lib/taxonomy-images";
import { getT } from "@/i18n/server";

// 홈과 쿠폰 찾기 화면이 같이 쓰는 카테고리 타일 (사진 3:2 + 선 아래 이름과 라틴 표기).
export async function CategoryGrid() {
  const t = await getT();
  return (
    <ul className="grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-4 lg:gap-x-6 lg:gap-y-9">
      {CATEGORIES.map((c) => {
        const name = t(c.ja);
        const latin = latinLabel(name, c.en);
        return (
          <li key={c.value}>
            <Link href={`/coupons?category=${c.value}`} className="group block">
              <div className="relative aspect-[3/2] w-full overflow-hidden bg-background-alt">
                <Image
                  src={CATEGORY_IMAGES[c.value]}
                  alt=""
                  fill
                  sizes="(min-width: 1024px) 260px, (min-width: 640px) 22vw, 45vw"
                  className="object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03] motion-reduce:group-hover:scale-100"
                />
              </div>
              <div className="mt-2.5 border-t border-foreground pt-2">
                <span className="block text-body font-bold leading-snug underline-offset-4 group-hover:underline">{name}</span>
                {latin && <span className="eyebrow mt-0.5 block text-muted">{latin}</span>}
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
