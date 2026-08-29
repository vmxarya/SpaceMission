import AsyncStorage from "@react-native-async-storage/async-storage";
import { useAudioPlayer } from "expo-audio";
import { useEffect, useState } from "react";

const MUTE_STORAGE_KEY = "orbital-forge:music-muted";
// Kept moderate so it sits behind sound effects (once added) rather than
// dominating them.
const PLAYBACK_VOLUME = 0.45;

// Required once, at module scope, so Metro can statically resolve the asset.
const backgroundMusicSource = require("../assets/audio/background-music.mp3");

/**
 * Loads and loops the app's background music, remembering the player's mute
 * preference across sessions. Mount this once in the screen (or root layout)
 * that should own playback — mounting it twice would play the track twice.
 */
export function useBackgroundMusic() {
  const player = useAudioPlayer(backgroundMusicSource);
  const [isMuted, setIsMuted] = useState(false);
  const [isReady, setIsReady] = useState(false);

  // Load the saved mute preference, then start the loop.
  useEffect(() => {
    let cancelled = false;

    (async () => {
      let mutedOnLoad = false;
      try {
        mutedOnLoad = (await AsyncStorage.getItem(MUTE_STORAGE_KEY)) === "true";
      } catch (error) {
        console.warn("[OrbitalForge] Failed to load music preference:", error);
      }

      if (cancelled) return;

      setIsMuted(mutedOnLoad);
      player.loop = true;
      player.volume = mutedOnLoad ? 0 : PLAYBACK_VOLUME;
      player.play();
      setIsReady(true);
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleMute = () => {
    setIsMuted((current) => {
      const next = !current;
      player.volume = next ? 0 : PLAYBACK_VOLUME;
      AsyncStorage.setItem(MUTE_STORAGE_KEY, String(next)).catch((error) => {
        console.warn("[OrbitalForge] Failed to save music preference:", error);
      });
      return next;
    });
  };

  return { isMuted, toggleMute, isReady };
}