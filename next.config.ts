import type { NextConfig } from "next";
import { buildRevision } from "./lib/build-revision.js";

const revision = buildRevision(__dirname);

const nextConfig: NextConfig = {
  env: {
    VYNCOST_BUILD_TAG: revision.tag,
    VYNCOST_BUILD_COMMIT: revision.commit,
    VYNCOST_BUILD_COMMIT_DATE: revision.date,
    VYNCOST_BUILD_DIRTY: revision.dirty,
    VYNCOST_BUILD_SOURCE: revision.source,
  },
};

export default nextConfig;
