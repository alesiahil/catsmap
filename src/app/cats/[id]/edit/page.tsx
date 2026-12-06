import { EditCatScreen } from "@/components/NewCatScreen";
import { SessionGate } from "@/components/SessionProvider";

export default function Page() {
  return (
    <SessionGate>
      <EditCatScreen />
    </SessionGate>
  );
}
