import { VisitScreen } from "@/components/VisitScreen";
import { SessionGate } from "@/components/SessionProvider";

export default function Page() {
  return (
    <SessionGate>
      <VisitScreen />
    </SessionGate>
  );
}
