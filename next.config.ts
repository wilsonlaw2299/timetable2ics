import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  allowedDevOrigins: [
    "192.168.0.124",
    "192.168.0.124:3000",
  ],
};

export default nextConfig;