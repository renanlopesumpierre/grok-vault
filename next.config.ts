import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  outputFileTracingIncludes: {
    "/api/sample": ["./sample-vault/**/*.md"],
  },
};

export default nextConfig;
