import type { NextConfig } from "next";
const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Bundle Admin's CJS -> ESM dependency chain instead of relying on native
  // require(ESM), which is unavailable in the affected Vercel runtime.
  transpilePackages: ["firebase-admin"],
  // Keep the existing native SDK loading for Firestore/Storage and their assets.
  serverExternalPackages: ["@google-cloud/firestore", "@google-cloud/storage"],
};
export default nextConfig;
