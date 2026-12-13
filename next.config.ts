import type { NextConfig } from "next";

// The site is a single static page in public/ (index.html + gallery3d.js + assets/).
// "/" is served from it; Next.js only does the hosting.
const nextConfig: NextConfig = {
  async rewrites() {
    return { beforeFiles: [{ source: "/", destination: "/index.html" }], afterFiles: [], fallback: [] };
  },
};

export default nextConfig;
