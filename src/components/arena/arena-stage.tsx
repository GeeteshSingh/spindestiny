"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { PublicCharacter } from "@/lib/characters/public-view";
import { defaultBattleApi, type BattleApi } from "@/lib/client/battle-api";
import { FighterSelectorSlot } from "./fighter-selector-slot";
import { FighterPickerModal } from "./fighter-picker-modal";
import { VersusStage } from "./versus-stage";
import { BattleLaunchButton } from "./battle-launch-button";

export function ArenaStage({
  api = defaultBattleApi,
  initialHero = null,
  initialVillain = null,
}: {
  api?: BattleApi;
  initialHero?: PublicCharacter | null;
  initialVillain?: PublicCharacter | null;
}) {
  const router = useRouter();
  const [hero, setHero] = useState<PublicCharacter | null>(initialHero);
  const [villain, setVillain] = useState<PublicCharacter | null>(initialVillain);
  const [activePicker, setActivePicker] = useState<"HERO" | "VILLAIN" | null>(null);
  const [isLaunching, setIsLaunching] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLaunch = async () => {
    if (!hero || !villain || isLaunching) return;
    setIsLaunching(true);
    setError(null);

    const idempotencyKey = typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : undefined;
    const res = await api.createBattle(hero.id, villain.id, idempotencyKey);

    if (res.ok) {
      const targetUrl = res.data.shareUrl || `/battles/${res.data.battleId}`;
      router.push(targetUrl);
    } else {
      setIsLaunching(false);
      setError(res.error.message ?? "Failed to simulate duel. Please try again.");
    }
  };

  return (
    <div className="relative w-full max-w-5xl mx-auto py-6">
      {/* 2-column fighter slots */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-start">
        <div>
          <FighterSelectorSlot
            alignment="HERO"
            character={hero}
            onOpenPicker={() => setActivePicker("HERO")}
            onClear={() => setHero(null)}
          />
        </div>
        <div>
          <FighterSelectorSlot
            alignment="VILLAIN"
            character={villain}
            onOpenPicker={() => setActivePicker("VILLAIN")}
            onClear={() => setVillain(null)}
          />
        </div>
      </div>

      {/* Head-to-Head Comparison */}
      <VersusStage hero={hero} villain={villain} />

      {/* Launch Action */}
      <BattleLaunchButton
        hero={hero}
        villain={villain}
        isLaunching={isLaunching}
        error={error}
        onLaunch={handleLaunch}
      />

      {/* Fighter Picker Modal */}
      {activePicker && (
        <FighterPickerModal
          isOpen={Boolean(activePicker)}
          alignment={activePicker}
          selectedId={activePicker === "HERO" ? hero?.id : villain?.id}
          otherFighterId={activePicker === "HERO" ? villain?.id : hero?.id}
          onSelect={(c) => {
            if (activePicker === "HERO") setHero(c);
            else setVillain(c);
            setError(null);
          }}
          onClose={() => setActivePicker(null)}
          api={api}
        />
      )}
    </div>
  );
}
