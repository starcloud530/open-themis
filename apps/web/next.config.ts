import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // 局域网用 IP 打开管理台时，允许 dev HMR（/_next/webpack-hmr）
  allowedDevOrigins: ["192.168.44.90"],
};

export default nextConfig;
