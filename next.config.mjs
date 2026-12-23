/** @type {import('next').NextConfig} */
const repo = "titration-guard";
const nextConfig = {
  output: "export",
  trailingSlash: true,
  basePath: `/${repo}`,
  assetPrefix: `/${repo}/`,
  images: { unoptimized: true },
  env: { NEXT_PUBLIC_BASE_PATH: `/${repo}` },
  // The engine is plain TypeScript written for Node, so its relative imports carry .js extensions.
  // Webpack needs to be told those resolve to the .ts sources.
  webpack: (config) => {
    config.resolve.extensionAlias = { ...(config.resolve.extensionAlias || {}), ".js": [".ts", ".tsx", ".js"] };
    return config;
  },
};
export default nextConfig;
