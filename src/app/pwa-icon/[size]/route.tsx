import { ImageResponse } from "next/og";

const SIZES = [180, 192, 512];

export function generateStaticParams() {
  return SIZES.map((size) => ({ size: String(size) }));
}

/**
 * Иконка приложения: белая лапка на фирменном синем.
 * Лапка занимает центр ~60%, поэтому иконка подходит и как maskable (Android обрезает края).
 */
export async function GET(_request: Request, ctx: RouteContext<"/pwa-icon/[size]">) {
  const size = Number((await ctx.params).size);
  if (!SIZES.includes(size)) return new Response("Not found", { status: 404 });

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#2481cc" }}>
        <svg width={size * 0.6} height={size * 0.6} viewBox="0 0 100 100" fill="#ffffff">
          <ellipse cx="50" cy="68" rx="24" ry="20" />
          <ellipse cx="18" cy="42" rx="10" ry="13" transform="rotate(-20 18 42)" />
          <ellipse cx="38" cy="22" rx="10" ry="14" transform="rotate(-8 38 22)" />
          <ellipse cx="62" cy="22" rx="10" ry="14" transform="rotate(8 62 22)" />
          <ellipse cx="82" cy="42" rx="10" ry="13" transform="rotate(20 82 42)" />
        </svg>
      </div>
    ),
    { width: size, height: size },
  );
}
