import os from "node:os";
import type { NextConfig } from "next";

function getDevAllowedOrigins(): string[] {
  const origins = new Set<string>([
    "localhost",
    "127.0.0.1",
    "192.168.1.137", // IP เดิมตอนใช้สาย LAN
    "192.168.137.1", // Windows Mobile Hotspot
    "10.125.79.181",
    "10.15.8.206",
    "10.*.*.*",
    "192.168.*.*",
  ]);
  for (const ifaces of Object.values(os.networkInterfaces())) {
    for (const iface of ifaces ?? []) {
      if (iface.family === "IPv4" && !iface.internal) {
        origins.add(iface.address);
      }
    }
  }
  return Array.from(origins);
}

const nextConfig: NextConfig = {
  ...(process.env.NODE_ENV !== "production"
    ? { allowedDevOrigins: getDevAllowedOrigins() }
    : {}),
  experimental: {
    serverActions: {
      bodySizeLimit: "30mb",
    },
  },
};

export default nextConfig;
