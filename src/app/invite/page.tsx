import { InviteScreen } from "@/components/InviteScreen";
import { SessionGate } from "@/components/SessionProvider";

export default function Page() {
  return (
    <SessionGate>
      <InviteScreen />
    </SessionGate>
  );
}
