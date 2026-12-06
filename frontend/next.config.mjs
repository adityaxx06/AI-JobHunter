/** @type {import('next').NextConfig} */
const nextConfig = {
  // NEXT_DIST_DIR lets a verification build run without overwriting the
  // .next folder a running `npm run dev` is using. Default: .next
  distDir: process.env.NEXT_DIST_DIR || ".next",
  poweredByHeader: false,
  // Browser-side protections for every page: no framing (so the sign-in page
  // can't be hidden inside another site), no MIME guessing, and only the
  // site's origin in the Referer header when leaving it.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
