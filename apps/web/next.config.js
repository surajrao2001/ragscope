/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  transpilePackages: ["@ragscope/shared-types"],
  eslint: {
    dirs: ["app", "components", "lib", "tests"],
  },
};

module.exports = nextConfig;
