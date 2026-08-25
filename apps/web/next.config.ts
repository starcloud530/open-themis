import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // 局域网用 IP 打开管理台时，允许 dev HMR（/_next/webpack-hmr）
  allowedDevOrigins: ["192.168.44.90"],
  // Settings 等页面会从 @themis/contracts 拉运行时导出；包内是 TS ESM 的 `.js` 说明符指向 `.ts`。
  // Turbopack（Next 16.2）尚无 resolveExtensionAlias，dev 走 webpack 并做扩展名别名。
  transpilePackages: ["@themis/contracts"],
  webpack: (config) => {
    config.resolve.extensionAlias = {
      ".js": [".ts", ".tsx", ".js", ".jsx"],
      ".mjs": [".mts", ".mjs"],
    };
    return config;
  },
};

export default nextConfig;
