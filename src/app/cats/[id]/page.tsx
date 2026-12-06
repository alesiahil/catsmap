import { CatScreen } from "@/components/CatScreen";
import { SessionGate } from "@/components/SessionProvider";

export default function Page() {
  return (
    <SessionGate>
      <CatScreen />
    </SessionGate>
  );
}
