/** @type {import('next').NextConfig} */
const nextConfig = {
  // NEXT_DIST_DIR lets a verification build run without overwriting the
  // .next folder a running `npm run dev` is using. Default: .next
  distDir: process.env.NEXT_DIST_DIR || ".next",
};

export default nextConfig;
