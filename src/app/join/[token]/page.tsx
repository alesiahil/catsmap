import { JoinScreen } from "@/components/JoinScreen";
import { SessionGate } from "@/components/SessionProvider";

export default function Page() {
  return (
    <SessionGate>
      <JoinScreen />
    </SessionGate>
  );
}
