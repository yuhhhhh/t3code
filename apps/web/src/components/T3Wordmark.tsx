import type { SVGProps } from "react";

import { APP_MARK_C, APP_MARK_ONE } from "@t3tools/shared/appBrand";

export function T3Wordmark(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...props} viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">
      <path d={APP_MARK_C + APP_MARK_ONE} fill="currentColor" />
    </svg>
  );
}
