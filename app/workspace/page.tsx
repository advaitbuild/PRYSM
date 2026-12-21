import dynamic from "next/dynamic";
import { SkeletonView } from "@/components/premium-motion";

const GoogleCommandCentre = dynamic(
  () => import("@/components/google-command-centre"),
  { loading: () => <SkeletonView label="Loading Google workspace" /> },
);

export default function WorkspacePage() {
  return <GoogleCommandCentre />;
}
