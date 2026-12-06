import { HomeScreen } from "@/components/HomeScreen";
import { SessionGate } from "@/components/SessionProvider";

export default function Page() {
  return (
    <SessionGate>
      <HomeScreen />
    </SessionGate>
  );
}
