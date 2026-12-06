import { PointScreen } from "@/components/PointScreen";
import { SessionGate } from "@/components/SessionProvider";

export default function Page() {
  return (
    <SessionGate>
      <PointScreen />
    </SessionGate>
  );
}
