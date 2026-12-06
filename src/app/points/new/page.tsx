import { NewPointScreen } from "@/components/NewPointScreen";
import { SessionGate } from "@/components/SessionProvider";

export default function Page() {
  return (
    <SessionGate>
      <NewPointScreen />
    </SessionGate>
  );
}
