import { NewCatScreen } from "@/components/NewCatScreen";
import { SessionGate } from "@/components/SessionProvider";

export default function Page() {
  return (
    <SessionGate>
      <NewCatScreen />
    </SessionGate>
  );
}
