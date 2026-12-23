import type { NextConfig } from "next";
import path from "node:path";

const nextConfig: NextConfig = {
  agentRules: false,
  outputFileTracingRoot: path.resolve(process.cwd(), "../.."),
  typescript: {
    tsconfigPath: "tsconfig.build.json",
  },
};

export default nextConfig;
