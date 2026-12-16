"use client";

import dynamic from "next/dynamic";

// The app keeps all of its state in the browser (localStorage / sessionStorage),
// so it is rendered on the client only. This avoids hydration mismatches.
const ChartApp = dynamic(() => import("@/components/ChartApp"), { ssr: false });

export default function Home() {
  return <ChartApp />;
}
