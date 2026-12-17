import type { NextConfig } from "next";
import { securityHeaders } from "./src/lib/security-headers";

const isProduction = process.env.VERCEL_ENV === "production";
const isDevelopment = process.env.NODE_ENV === "development";

const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  productionBrowserSourceMaps: false,
  images: {
    dangerouslyAllowSVG: false,
    remotePatterns: [],
    localPatterns: [{ pathname: "/images/**", search: "" }],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders(isProduction, isDevelopment),
      },
    ];
  },
};

export default nextConfig;
