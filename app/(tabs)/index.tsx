import AsyncStorage from "@react-native-async-storage/async-storage";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useEffect, useMemo, useRef, useState, type ComponentProps } from "react";
import { Animated, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { GameScene } from "@/components/game-scene";
import { useAuth } from "@/hooks/use-auth";
import { useBackgroundMusic } from "@/hooks/use-background-music";
import { haptic } from "@/lib/haptics";
import { trpc } from "@/lib/trpc";
import {
  BUILD_DEFINITIONS,
  CHECKS,
  canBuild,
  canPerformCheck,
  completeBuild,
  controlRoomUnlocked,
  deployStation,
  getBuild,
  initialGameState,
  launchMission,
  lootMaterial,
  materialLabel,
  performSystemCheck,
  stationUnlocked,
  type BuildId,
  type EnvironmentId,
  type GameState,
  type MaterialKey,
} from "@/lib/game-state";

type IconName = ComponentProps<typeof MaterialIcons>["name"];

const RESOURCE_NODES: Array<{ material: MaterialKey; amount: number; icon: IconName; detail: string }> = [
  { material: "water", amount: 3, icon: "water-drop", detail: "Condense mist" },
  { material: "iron", amount: 4, icon: "hexagon", detail: "Mine alloy" },
  { material: "fabric", amount: 3, icon: "layers", detail: "Salvage weave" },
];

const TAB_DATA: Array<{ id: EnvironmentId; title: string; icon: IconName; subtitle: string }> = [
  { id: "pad", title: "Launch Pad", icon: "rocket-launch", subtitle: "Gather & build" },
  { id: "control", title: "Control", icon: "settings-input-antenna", subtitle: "Authorize launch" },
  { id: "station", title: "Station", icon: "satellite-alt", subtitle: "Establish orbit" },
];

// Local device save. Written on every change so progress survives a reload
// even before (or without) a server sync.
const LOCAL_SAVE_KEY = "orbital-forge:game-state";
// How long to wait after the last change before syncing to the server, so we
// don't fire a network request on every single tap.
const SERVER_SAVE_DEBOUNCE_MS = 800;

export default function OrbitalForgeScreen() {
  const insets = useSafeAreaInsets();
  const { isMuted, toggleMute } = useBackgroundMusic();
  const { isAuthenticated } = useAuth();
  const [game, setGame] = useState<GameState>(initialGameState);
  const [activeEnvironment, setActiveEnvironment] = useState<EnvironmentId>("pad");
  const [builderOpen, setBuilderOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [activeBuild, setActiveBuild] = useState<BuildId | null>(null);
  const [isLaunching, setIsLaunching] = useState(false);
  const [missionOverlay, setMissionOverlay] = useState(false);
  const [toast, setToast] = useState("Welcome, Commander. The Nova program is ready.");
  const [hydrated, setHydrated] = useState(false);
  const buildProgress = useRef(new Animated.Value(0)).current;
  const buildTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const launchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const serverSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (buildTimer.current) clearTimeout(buildTimer.current);
      if (launchTimer.current) clearTimeout(launchTimer.current);
      if (serverSaveTimer.current) clearTimeout(serverSaveTimer.current);
    };
  }, []);

  // Progress saved to the account on the backend (only fetched once signed in).
  const gameQuery = trpc.game.get.useQuery(undefined, { enabled: isAuthenticated });
  const saveMutation = trpc.game.save.useMutation();

  // 1. On first mount, load whatever was last saved to this device so
  // progress survives a reload even before the server responds.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const cached = await AsyncStorage.getItem(LOCAL_SAVE_KEY);
        if (cached && !cancelled) {
          setGame({ ...initialGameState, ...(JSON.parse(cached) as GameState) });
        }
      } catch (error) {
        console.warn("[OrbitalForge] Failed to load local save:", error);
      } finally {
        if (!cancelled) setHydrated(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // 2. Once the server responds with this account's save, it's the source of
  // truth (e.g. progress made on another device) and overrides the local copy.
  useEffect(() => {
    if (gameQuery.data) {
      setGame({ ...initialGameState, ...(gameQuery.data as GameState) });
    }
  }, [gameQuery.data]);

  // 3. Persist every change: instantly to the device, and (if signed in) to
  // the server after a short pause so we're not saving on every single tap.
  useEffect(() => {
    if (!hydrated) return;
    AsyncStorage.setItem(LOCAL_SAVE_KEY, JSON.stringify(game)).catch((error) => {
      console.warn("[OrbitalForge] Failed to save locally:", error);
    });

    if (!isAuthenticated) return;
    if (serverSaveTimer.current) clearTimeout(serverSaveTimer.current);
    serverSaveTimer.current = setTimeout(() => {
      saveMutation.mutate(game);
    }, SERVER_SAVE_DEBOUNCE_MS);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game, hydrated, isAuthenticated]);

  const activeBuildDefinition = activeBuild ? getBuild(activeBuild) : null;
  const activeTasks = useMemo(() => getActiveTasks(game, activeEnvironment), [activeEnvironment, game]);
  const completedBuilds = BUILD_DEFINITIONS.filter((build) => game.built[build.id]).length;

  function showToast(message: string) {
    setToast(message);
  }

  function handleLoot(material: MaterialKey, amount: number) {
    haptic.light();
    setGame((current) => lootMaterial(current, material, amount));
    showToast(`+${amount} ${materialLabel[material]} secured in inventory.`);
  }

  function startBuild(id: BuildId) {
    if (activeBuild || !canBuild(game, id)) {
      haptic.warning();
      showToast(getBuildBlockedMessage(game, id));
      return;
    }
    const build = getBuild(id);
    haptic.medium();
    setActiveBuild(id);
    showToast(`${build.title} fabrication started. Hold the site while it completes.`);
    buildProgress.setValue(0);
    Animated.timing(buildProgress, { toValue: 1, duration: build.durationMs, useNativeDriver: false }).start();
    buildTimer.current = setTimeout(() => {
      setGame((current) => completeBuild(current, id));
      setActiveBuild(null);
      haptic.success();
      showToast(`${build.title} complete. +${build.reward} mission credits awarded.`);
    }, build.durationMs);
  }

  function handleTabPress(id: EnvironmentId) {
    const unlocked = id === "pad" || (id === "control" ? controlRoomUnlocked(game) : stationUnlocked(game));
    if (!unlocked) {
      haptic.warning();
      showToast(id === "control" ? "Complete the rocket and suit chain to unlock Mission Control." : "Authorize and complete launch to reach Nova Station.");
      return;
    }
    haptic.light();
    setActiveEnvironment(id);
  }

  function completeCheck(id: (typeof CHECKS)[number]["id"]) {
    if (!canPerformCheck(game) || game.checks[id]) return;
    haptic.medium();
    setGame((current) => performSystemCheck(current, id));
    const willAuthorize = CHECKS.filter((check) => !game.checks[check.id]).length === 1;
    showToast(willAuthorize ? "All green. Launch window is now open." : "System check accepted. Next control task unlocked.");
  }

  function beginLaunch() {
    if (!game.launchAuthorized || isLaunching) return;
    haptic.medium();
    setIsLaunching(true);
    showToast("Ignition sequence active. Keep telemetry in the green.");
    launchTimer.current = setTimeout(() => {
      setGame((current) => launchMission(current));
      setIsLaunching(false);
      setActiveEnvironment("station");
      setMissionOverlay(true);
      haptic.success();
      showToast("Orbit achieved. Nova Station is ready for deployment.");
    }, 3000);
  }

  function activateStation() {
    if (game.stationOnline) return;
    haptic.success();
    setGame((current) => deployStation(current));
    showToast("Nova Station is online. Orbital supply reward added.");
  }

  function resetCampaign() {
    if (activeBuild || isLaunching) return;
    haptic.medium();
    setGame(initialGameState);
    setActiveEnvironment("pad");
    setProfileOpen(false);
    setBuilderOpen(false);
    setMissionOverlay(false);
    showToast("New campaign initialized. Supply reserve restored.");
  }

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={[styles.content, { paddingTop: Math.max(insets.top, 16) + 4, paddingBottom: Math.max(insets.bottom, 14) + 122 }]} showsVerticalScrollIndicator={false}>
        <Header game={game} onProfile={() => { haptic.light(); setProfileOpen(true); }} isMuted={isMuted} onToggleMute={() => { haptic.light(); toggleMute(); }} />        <View style={styles.brandRow}>
          <View>
            <Text style={styles.eyebrow}>NOVA PROGRAM</Text>
            <Text style={styles.title}>Orbital Forge</Text>
          </View>
          <View style={styles.creditChip}>
            <MaterialIcons name="stars" size={16} color="#FDBA58" />
            <Text style={styles.creditText}>{game.credits} CR</Text>
          </View>
        </View>

        <GameScene environment={activeEnvironment} state={game} isBuilding={Boolean(activeBuild)} isLaunching={isLaunching} />

        <View style={styles.toastRow}>
          <MaterialIcons name={isLaunching ? "bolt" : "campaign"} size={16} color="#6DE0B4" />
          <Text style={styles.toastText}>{toast}</Text>
        </View>

        {activeEnvironment === "pad" && <LootPanel onLoot={handleLoot} />}
        {activeEnvironment === "control" && <ControlPanel game={game} onCheck={completeCheck} onLaunch={beginLaunch} isLaunching={isLaunching} />}
        {activeEnvironment === "station" && <StationPanel game={game} onActivate={activateStation} />}

        <MissionPanel tasks={activeTasks} completedBuilds={completedBuilds} />
      </ScrollView>

      {activeBuildDefinition && <BuildProgress definition={activeBuildDefinition} progress={buildProgress} />}

      <View style={[styles.navWrap, { paddingBottom: Math.max(insets.bottom, 10) }]}>
        <View style={styles.tabBar}>
          {TAB_DATA.map((tab) => {
            const active = activeEnvironment === tab.id;
            const locked = tab.id === "control" ? !controlRoomUnlocked(game) : tab.id === "station" ? !stationUnlocked(game) : false;
            return (
              <Pressable key={tab.id} onPress={() => handleTabPress(tab.id)} style={({ pressed }) => [styles.tabButton, active && styles.tabButtonActive, pressed && styles.pressed]}>
                <MaterialIcons name={locked ? "lock" : tab.icon} size={20} color={active ? "#071325" : locked ? "#58728C" : "#A6C6D9"} />
                <Text style={[styles.tabTitle, active && styles.tabTitleActive]}>{tab.title}</Text>
              </Pressable>
            );
          })}
        </View>
        <Pressable onPress={() => { haptic.medium(); setBuilderOpen((open) => !open); }} style={({ pressed }) => [styles.builderButton, builderOpen && styles.builderButtonOpen, pressed && styles.pressed]}>
          <MaterialIcons name={builderOpen ? "close" : "construction"} size={27} color="#071325" />
        </Pressable>
        <View style={styles.builderLabel}><Text style={styles.builderLabelText}>{builderOpen ? "Close" : "Build"}</Text></View>
      </View>

      <BuilderSheet open={builderOpen} onClose={() => setBuilderOpen(false)} game={game} activeBuild={activeBuild} onBuild={startBuild} />
      <ProfileSheet open={profileOpen} onClose={() => setProfileOpen(false)} game={game} onReset={resetCampaign} />
      <MissionOverlay visible={missionOverlay} onContinue={() => setMissionOverlay(false)} />
    </View>
  );
}

function Header({
  game,
  onProfile,
  isMuted,
  onToggleMute,
}: {
  game: GameState;
  onProfile: () => void;
  isMuted: boolean;
  onToggleMute: () => void;
}) {
  return (
    <View style={styles.header}>
      <Pressable accessibilityLabel="Open commander profile" onPress={onProfile} style={({ pressed }) => [styles.profileButton, pressed && styles.pressed]}>
        <View style={styles.profileOrb}><MaterialIcons name="person" size={23} color="#DDF6FF" /></View>
        <View style={styles.profileStatus} />
      </Pressable>
      <View style={styles.inventoryCluster}>
        {(Object.keys(game.inventory) as MaterialKey[]).map((key) => (
          <View style={styles.resourceChip} key={key}>
            <MaterialIcons name={key === "water" ? "water-drop" : key === "iron" ? "hexagon" : "layers"} size={13} color={key === "water" ? "#72D7FF" : key === "iron" ? "#C7D6E1" : "#F3A5DF"} />
            <Text style={styles.resourceAmount}>{game.inventory[key]}</Text>
            <Text style={styles.resourceName}>{key}</Text>
          </View>
        ))}
      </View>
      <Pressable accessibilityLabel={isMuted ? "Unmute music" : "Mute music"} onPress={onToggleMute} style={({ pressed }) => [styles.profileButton, pressed && styles.pressed]}>
        <View style={styles.profileOrb}>
          <MaterialIcons name={isMuted ? "volume-off" : "volume-up"} size={20} color="#DDF6FF" />
        </View>
      </Pressable>
    </View>
  );
}

function LootPanel({ onLoot }: { onLoot: (material: MaterialKey, amount: number) => void }) {
  return (
    <View style={styles.panel}>
      <View style={styles.panelHead}><View><Text style={styles.sectionLabel}>SUPPLY RUN</Text><Text style={styles.sectionTitle}>Loot the outpost</Text></View><Text style={styles.panelMeta}>TAP TO GATHER</Text></View>
      <View style={styles.lootRow}>
        {RESOURCE_NODES.map((node) => (
          <Pressable key={node.material} onPress={() => onLoot(node.material, node.amount)} style={({ pressed }) => [styles.lootCard, pressed && styles.pressed]}>
            <View style={[styles.lootIcon, { backgroundColor: node.material === "water" ? "#173E5C" : node.material === "iron" ? "#2A394A" : "#432B4B" }]}><MaterialIcons name={node.icon} size={22} color={node.material === "water" ? "#72D7FF" : node.material === "iron" ? "#D4E2EC" : "#F2A5DF"} /></View>
            <Text style={styles.lootAmount}>+{node.amount}</Text>
            <Text style={styles.lootText}>{node.detail}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

function ControlPanel({ game, onCheck, onLaunch, isLaunching }: { game: GameState; onCheck: (id: (typeof CHECKS)[number]["id"]) => void; onLaunch: () => void; isLaunching: boolean }) {
  return (
    <View style={styles.panel}>
      <View style={styles.panelHead}><View><Text style={styles.sectionLabel}>FLIGHT READINESS</Text><Text style={styles.sectionTitle}>{game.launchAuthorized ? "Launch window open" : "Run systems checks"}</Text></View><Text style={styles.panelMeta}>{CHECKS.filter((check) => game.checks[check.id]).length}/3 CLEAR</Text></View>
      <View style={styles.checkList}>
        {CHECKS.map((check) => (
          <Pressable key={check.id} disabled={game.checks[check.id] || !canPerformCheck(game)} onPress={() => onCheck(check.id)} style={({ pressed }) => [styles.checkItem, game.checks[check.id] && styles.checkItemDone, pressed && styles.pressed]}>
            <View style={styles.checkIcon}><MaterialIcons name={check.icon as IconName} size={18} color={game.checks[check.id] ? "#6DE0B4" : "#87C9EE"} /></View>
            <View style={styles.checkCopy}><Text style={styles.checkTitle}>{check.title}</Text><Text style={styles.checkDetail}>{game.checks[check.id] ? "Confirmed" : check.detail}</Text></View>
            <MaterialIcons name={game.checks[check.id] ? "check-circle" : "radio-button-unchecked"} size={21} color={game.checks[check.id] ? "#6DE0B4" : "#607E94"} />
          </Pressable>
        ))}
      </View>
      <Pressable disabled={!game.launchAuthorized || isLaunching} onPress={onLaunch} style={({ pressed }) => [styles.launchButton, (!game.launchAuthorized || isLaunching) && styles.disabledAction, pressed && styles.pressed]}>
        <MaterialIcons name={isLaunching ? "bolt" : "rocket-launch"} size={20} color="#071325" />
        <Text style={styles.launchText}>{isLaunching ? "LAUNCHING • 03 SEC" : "BEGIN LAUNCH SEQUENCE"}</Text>
      </Pressable>
    </View>
  );
}

function StationPanel({ game, onActivate }: { game: GameState; onActivate: () => void }) {
  return (
    <View style={styles.panel}>
      <View style={styles.panelHead}><View><Text style={styles.sectionLabel}>ORBITAL OBJECTIVE</Text><Text style={styles.sectionTitle}>{game.stationOnline ? "Station network online" : "Deploy Nova Station"}</Text></View><Text style={styles.panelMeta}>{game.stationOnline ? "COMPLETE" : "FINAL TASK"}</Text></View>
      <View style={styles.stationActionInfo}><View style={styles.stationBadge}><MaterialIcons name="satellite-alt" size={25} color="#72D7FF" /></View><View style={styles.stationActionCopy}><Text style={styles.checkTitle}>{game.stationOnline ? "Solar array stable" : "Establish orbital relay"}</Text><Text style={styles.checkDetail}>{game.stationOnline ? "Supply stream is active. Mission complete." : "Connect the dock to earn the final resource shipment."}</Text></View></View>
      <Pressable disabled={game.stationOnline} onPress={onActivate} style={({ pressed }) => [styles.launchButton, game.stationOnline && styles.completeAction, pressed && styles.pressed]}>
        <MaterialIcons name={game.stationOnline ? "check-circle" : "power-settings-new"} size={20} color="#071325" />
        <Text style={styles.launchText}>{game.stationOnline ? "STATION ONLINE" : "DEPLOY STATION MODULE"}</Text>
      </Pressable>
    </View>
  );
}

function MissionPanel({ tasks, completedBuilds }: { tasks: Array<{ title: string; detail: string; done: boolean }>; completedBuilds: number }) {
  return (
    <View style={[styles.panel, styles.missionPanel]}>
      <View style={styles.panelHead}><View><Text style={styles.sectionLabel}>MISSION CHAIN</Text><Text style={styles.sectionTitle}>Next objectives</Text></View><Text style={styles.panelMeta}>{completedBuilds}/5 BUILT</Text></View>
      {tasks.map((task, index) => (
        <View style={styles.missionTask} key={`${task.title}-${index}`}>
          <View style={[styles.taskMarker, task.done && styles.taskMarkerDone]}><MaterialIcons name={task.done ? "check" : "arrow-forward"} size={13} color={task.done ? "#071325" : "#8FD6F9"} /></View>
          <View style={styles.taskCopy}><Text style={[styles.taskTitle, task.done && styles.taskTitleDone]}>{task.title}</Text><Text style={styles.taskDetail}>{task.detail}</Text></View>
        </View>
      ))}
    </View>
  );
}

function BuildProgress({ definition, progress }: { definition: (typeof BUILD_DEFINITIONS)[number]; progress: Animated.Value }) {
  const animatedWidth = progress.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"] });
  return (
    <View style={styles.progressToast} pointerEvents="none">
      <View style={styles.progressIcon}><MaterialIcons name="construction" size={20} color="#071325" /></View>
      <View style={styles.progressCopy}><View style={styles.progressLabelRow}><Text style={styles.progressTitle}>FABRICATING {definition.title.toUpperCase()}</Text><Text style={styles.progressPercent}>SYNC</Text></View><View style={styles.progressTrack}><Animated.View style={[styles.progressFill, { width: animatedWidth }]} /></View></View>
    </View>
  );
}

function BuilderSheet({ open, onClose, game, activeBuild, onBuild }: { open: boolean; onClose: () => void; game: GameState; activeBuild: BuildId | null; onBuild: (id: BuildId) => void }) {
  return (
    <Modal transparent visible={open} animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.modalBackdrop} onPress={onClose}>
        <Pressable style={styles.builderSheet} onPress={(event) => event.stopPropagation()}>
          <View style={styles.sheetHandle} />
          <View style={styles.sheetHead}><View><Text style={styles.sectionLabel}>FIELD BUILDER</Text><Text style={styles.sheetTitle}>Manufacture systems</Text></View><Pressable onPress={onClose} style={({ pressed }) => [styles.closeButton, pressed && styles.pressed]}><MaterialIcons name="close" size={20} color="#A9C9DB" /></Pressable></View>
          <Text style={styles.sheetIntro}>Build in order. Completion consumes materials and advances the launch chain.</Text>
          <ScrollView style={styles.buildScroll} showsVerticalScrollIndicator={false} contentContainerStyle={styles.buildScrollContent}>
            {BUILD_DEFINITIONS.map((build) => {
              const complete = game.built[build.id];
              const available = canBuild(game, build.id);
              const inProgress = activeBuild === build.id;
              return (
                <View key={build.id} style={[styles.buildCard, complete && styles.buildCardComplete]}>
                  <View style={[styles.buildIcon, complete && styles.buildIconComplete]}><MaterialIcons name={build.icon as IconName} size={23} color={complete ? "#071325" : "#8FD6F9"} /></View>
                  <View style={styles.buildCopy}><View style={styles.buildNameRow}><Text style={styles.buildTitle}>{build.title}</Text>{complete && <View style={styles.donePill}><Text style={styles.donePillText}>BUILT</Text></View>}</View><Text style={styles.buildSubtitle}>{complete ? `Reward collected: ${build.reward} CR` : build.subtitle}</Text><CostRow cost={build.cost} /></View>
                  <Pressable disabled={complete || !available || Boolean(activeBuild)} onPress={() => onBuild(build.id)} style={({ pressed }) => [styles.buildAction, (complete || !available || Boolean(activeBuild)) && styles.buildActionDisabled, pressed && styles.pressed]}>
                    <Text style={styles.buildActionText}>{inProgress ? "..." : complete ? "DONE" : available ? "BUILD" : "LOCK"}</Text>
                  </Pressable>
                </View>
              );
            })}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function CostRow({ cost }: { cost: Record<MaterialKey, number> }) {
  return <View style={styles.costRow}>{(Object.keys(cost) as MaterialKey[]).map((key) => <Text key={key} style={styles.costText}>{key === "water" ? "W" : key === "iron" ? "I" : "F"} {cost[key]}</Text>)}</View>;
}

function ProfileSheet({ open, onClose, game, onReset }: { open: boolean; onClose: () => void; game: GameState; onReset: () => void }) {
  return (
    <Modal transparent visible={open} animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.modalBackdrop} onPress={onClose}>
        <Pressable style={styles.profileSheet} onPress={(event) => event.stopPropagation()}>
          <View style={styles.sheetHandle} />
          <View style={styles.profileCardTop}><View style={styles.profileBig}><MaterialIcons name="person" size={41} color="#DDF6FF" /></View><View style={styles.profileCardCopy}><Text style={styles.sectionLabel}>COMMANDER PROFILE</Text><Text style={styles.profileName}>Alex Nova</Text><Text style={styles.profileRank}>Launch Specialist • Level {1 + Math.floor(game.credits / 60)}</Text></View><Pressable onPress={onClose} style={styles.closeButton}><MaterialIcons name="close" size={20} color="#A9C9DB" /></Pressable></View>
          <View style={styles.profileStats}><Stat label="CREDITS" value={`${game.credits}`} /><Stat label="BUILDS" value={`${BUILD_DEFINITIONS.filter((build) => game.built[build.id]).length}/5`} /><Stat label="STATUS" value={game.stationOnline ? "ORBIT" : "ACTIVE"} /></View>
          <View style={styles.helpCard}><MaterialIcons name="tips-and-updates" size={20} color="#FDBA58" /><View style={styles.helpCopy}><Text style={styles.checkTitle}>Commander briefing</Text><Text style={styles.checkDetail}>Loot materials at the Launch Pad, fabricate systems in the Builder, then complete Mission Control checks to launch.</Text></View></View>
          <Pressable onPress={onReset} style={({ pressed }) => [styles.resetButton, pressed && styles.pressed]}><MaterialIcons name="restart-alt" size={18} color="#FFB3A5" /><Text style={styles.resetText}>RESET LOCAL CAMPAIGN</Text></Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return <View style={styles.stat}><Text style={styles.statValue}>{value}</Text><Text style={styles.statLabel}>{label}</Text></View>;
}

function MissionOverlay({ visible, onContinue }: { visible: boolean; onContinue: () => void }) {
  return (
    <Modal transparent visible={visible} animationType="fade" onRequestClose={onContinue}>
      <View style={styles.celebrationBackdrop}><View style={styles.celebrationCard}><View style={styles.orbitIcon}><MaterialIcons name="rocket-launch" size={38} color="#071325" /></View><Text style={styles.celebrationEyebrow}>ASCENT COMPLETE</Text><Text style={styles.celebrationTitle}>Welcome to orbit.</Text><Text style={styles.celebrationBody}>Nova-01 has docked at the orbital corridor. The Space Station tab is now available for final deployment.</Text><View style={styles.rewardPill}><MaterialIcons name="stars" size={18} color="#FDBA58" /><Text style={styles.rewardText}>+150 MISSION CREDITS</Text></View><Pressable onPress={onContinue} style={({ pressed }) => [styles.launchButton, styles.overlayButton, pressed && styles.pressed]}><Text style={styles.launchText}>CONTINUE MISSION</Text><MaterialIcons name="arrow-forward" size={20} color="#071325" /></Pressable></View></View>
    </Modal>
  );
}

function getBuildBlockedMessage(game: GameState, id: BuildId) {
  const build = getBuild(id);
  const missingPrerequisite = build.prerequisites.find((required) => !game.built[required]);
  if (missingPrerequisite) return `Build ${getBuild(missingPrerequisite).title} first to unlock ${build.title}.`;
  return `Gather more materials before building ${build.title}.`;
}

function getActiveTasks(game: GameState, environment: EnvironmentId) {
  if (environment === "pad") {
    const unfinished = BUILD_DEFINITIONS.filter((build) => !game.built[build.id]).slice(0, 3);
    if (unfinished.length === 0) return [{ title: "Rocket chain complete", detail: "Mission Control is unlocked. Run final flight checks.", done: true }];
    return unfinished.map((build) => ({ title: build.title, detail: build.prerequisites.every((required) => game.built[required]) ? "Open Builder and fabricate this system." : `Requires ${build.prerequisites.map((required) => getBuild(required).title).join(" + ")}.`, done: false }));
  }
  if (environment === "control") {
    return CHECKS.map((check) => ({ title: check.title, detail: game.checks[check.id] ? "System check completed." : check.detail, done: game.checks[check.id] })).concat([{ title: "Launch Nova-01", detail: game.launchAuthorized ? "Ignite engines and enter orbit." : "Complete all three systems checks.", done: game.launchComplete }]);
  }
  return [{ title: "Deploy station module", detail: game.stationOnline ? "Orbital relay is now stable." : "Connect the orbital dock to finalize the mission.", done: game.stationOnline }, { title: "Claim supply stream", detail: game.stationOnline ? "Resource reward received." : "Station deployment unlocks the final reward.", done: game.stationOnline }];
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#071325" },
  content: { paddingHorizontal: 16, gap: 14 },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  profileButton: { width: 47, height: 47, borderRadius: 24, borderWidth: 2, borderColor: "#76CDED", padding: 3, position: "relative", backgroundColor: "#132D47" },
  profileOrb: { flex: 1, borderRadius: 20, backgroundColor: "#235D84", alignItems: "center", justifyContent: "center" },
  profileStatus: { position: "absolute", width: 10, height: 10, right: -1, bottom: 0, borderRadius: 5, backgroundColor: "#6DE0B4", borderWidth: 2, borderColor: "#071325" },
  inventoryCluster: { flexDirection: "row", gap: 6 },
  resourceChip: { flexDirection: "row", alignItems: "center", backgroundColor: "#0D2138", borderWidth: 1, borderColor: "#244A67", borderRadius: 10, paddingHorizontal: 7, paddingVertical: 6, gap: 3 },
  resourceAmount: { color: "#F0FAFF", fontSize: 13, fontWeight: "900" },
  resourceName: { color: "#7FA6BD", fontSize: 8, textTransform: "uppercase", fontWeight: "800" },
  brandRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", marginTop: 1 },
  eyebrow: { color: "#71C8F3", fontSize: 10, fontWeight: "900", letterSpacing: 1.8 },
  title: { color: "#F3FBFF", fontSize: 29, lineHeight: 34, fontWeight: "900", letterSpacing: -0.6 },
  creditChip: { flexDirection: "row", gap: 5, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 12, backgroundColor: "#16293B", borderWidth: 1, borderColor: "#4B6272" },
  creditText: { color: "#FFE2AC", fontSize: 11, fontWeight: "900", letterSpacing: 0.6 },
  toastRow: { flexDirection: "row", alignItems: "flex-start", paddingHorizontal: 12, paddingVertical: 10, gap: 8, backgroundColor: "#0B2035", borderWidth: 1, borderColor: "#1F4966", borderRadius: 14 },
  toastText: { color: "#C2DEEC", fontSize: 12, lineHeight: 17, flex: 1, fontWeight: "600" },
  panel: { backgroundColor: "#0E223A", borderWidth: 1, borderColor: "#234B69", borderRadius: 20, padding: 15, gap: 13 },
  panelHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" },
  sectionLabel: { color: "#69C9F7", fontSize: 9, fontWeight: "900", letterSpacing: 1.3 },
  sectionTitle: { color: "#F0FAFF", fontSize: 18, fontWeight: "800", marginTop: 2 },
  panelMeta: { color: "#A1C4D6", fontSize: 9, fontWeight: "900", letterSpacing: 0.8, marginTop: 3 },
  lootRow: { flexDirection: "row", gap: 9 },
  lootCard: { flex: 1, minHeight: 106, alignItems: "center", justifyContent: "center", backgroundColor: "#102A45", borderRadius: 15, borderWidth: 1, borderColor: "#264E6A", paddingVertical: 10, gap: 3 },
  lootIcon: { width: 37, height: 37, borderRadius: 12, justifyContent: "center", alignItems: "center", marginBottom: 1 },
  lootAmount: { color: "#EDF9FF", fontSize: 14, fontWeight: "900" },
  lootText: { color: "#8DB1C7", fontSize: 10, fontWeight: "700" },
  missionPanel: { marginBottom: 8 },
  missionTask: { flexDirection: "row", gap: 10, alignItems: "center", paddingVertical: 5 },
  taskMarker: { width: 25, height: 25, borderRadius: 13, borderWidth: 1, borderColor: "#356F95", backgroundColor: "#112A44", alignItems: "center", justifyContent: "center" },
  taskMarkerDone: { backgroundColor: "#6DE0B4", borderColor: "#6DE0B4" },
  taskCopy: { flex: 1 },
  taskTitle: { color: "#E7F5FD", fontSize: 13, fontWeight: "800" },
  taskTitleDone: { color: "#9EDBBE" },
  taskDetail: { color: "#91B2C4", fontSize: 11, lineHeight: 15, marginTop: 1 },
  navWrap: { position: "absolute", bottom: 0, left: 0, right: 0, backgroundColor: "rgba(7, 19, 37, .95)", paddingTop: 20, paddingHorizontal: 10, borderTopWidth: 1, borderTopColor: "#1E405B" },
  tabBar: { height: 60, backgroundColor: "#0E233B", borderRadius: 18, borderWidth: 1, borderColor: "#244A67", flexDirection: "row", paddingHorizontal: 4 },
  tabButton: { flex: 1, alignItems: "center", justifyContent: "center", gap: 3, borderRadius: 14 },
  tabButtonActive: { backgroundColor: "#82D4F7" },
  tabTitle: { color: "#AECBDC", fontSize: 10, fontWeight: "800" },
  tabTitleActive: { color: "#071325" },
  builderButton: { position: "absolute", width: 62, height: 62, borderRadius: 31, backgroundColor: "#FDBA58", borderWidth: 4, borderColor: "#071325", alignSelf: "center", top: -17, alignItems: "center", justifyContent: "center", shadowColor: "#000", shadowOpacity: 0.4, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 6 },
  builderButtonOpen: { backgroundColor: "#6DE0B4" },
  builderLabel: { position: "absolute", alignSelf: "center", top: 48, backgroundColor: "#071325", paddingHorizontal: 6, pointerEvents: "none" },
  builderLabelText: { color: "#FFE0A6", fontSize: 8, fontWeight: "900", letterSpacing: 0.4 },
  pressed: { transform: [{ scale: 0.97 }], opacity: 0.82 },
  progressToast: { position: "absolute", left: 18, right: 18, bottom: 95, padding: 11, backgroundColor: "#D9F6FF", borderRadius: 17, flexDirection: "row", gap: 10, alignItems: "center", shadowColor: "#000", shadowOpacity: 0.36, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 8 },
  progressIcon: { width: 34, height: 34, borderRadius: 12, backgroundColor: "#FDBA58", alignItems: "center", justifyContent: "center" },
  progressCopy: { flex: 1, gap: 6 },
  progressLabelRow: { flexDirection: "row", justifyContent: "space-between" },
  progressTitle: { color: "#0C2A42", fontSize: 10, fontWeight: "900", flex: 1 },
  progressPercent: { color: "#1C698D", fontSize: 9, fontWeight: "900" },
  progressTrack: { height: 6, borderRadius: 5, overflow: "hidden", backgroundColor: "#B1D6E6" },
  progressFill: { height: "100%", backgroundColor: "#218DC2", borderRadius: 5 },
  checkList: { gap: 7 },
  checkItem: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 14, padding: 10, backgroundColor: "#102A45", borderWidth: 1, borderColor: "#254E6A" },
  checkItemDone: { borderColor: "#3E8B78", backgroundColor: "#113A3C" },
  checkIcon: { width: 33, height: 33, borderRadius: 10, backgroundColor: "#153B59", alignItems: "center", justifyContent: "center" },
  checkCopy: { flex: 1 },
  checkTitle: { color: "#E8F8FF", fontSize: 13, fontWeight: "800" },
  checkDetail: { color: "#91B6C8", fontSize: 10, lineHeight: 14, marginTop: 1 },
  launchButton: { minHeight: 47, backgroundColor: "#FDBA58", borderRadius: 14, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingHorizontal: 14 },
  disabledAction: { opacity: 0.36 },
  completeAction: { backgroundColor: "#6DE0B4" },
  launchText: { color: "#071325", fontSize: 11, fontWeight: "900", letterSpacing: 0.7 },
  stationActionInfo: { flexDirection: "row", gap: 10, alignItems: "center" },
  stationBadge: { width: 45, height: 45, borderRadius: 15, backgroundColor: "#153A58", justifyContent: "center", alignItems: "center" },
  stationActionCopy: { flex: 1 },
  modalBackdrop: { flex: 1, backgroundColor: "rgba(1, 9, 19, .72)", justifyContent: "flex-end" },
  builderSheet: { backgroundColor: "#0D223A", borderTopLeftRadius: 28, borderTopRightRadius: 28, borderTopWidth: 1, borderColor: "#35627E", paddingHorizontal: 17, paddingBottom: Platform.OS === "ios" ? 32 : 22, maxHeight: "80%" },
  sheetHandle: { width: 38, height: 4, borderRadius: 3, backgroundColor: "#63849B", alignSelf: "center", marginTop: 10, marginBottom: 14 },
  sheetHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" },
  sheetTitle: { color: "#F1FBFF", fontWeight: "900", fontSize: 23, marginTop: 2 },
  closeButton: { width: 34, height: 34, borderRadius: 17, backgroundColor: "#17334E", justifyContent: "center", alignItems: "center" },
  sheetIntro: { color: "#93B6C9", fontSize: 12, lineHeight: 16, marginTop: 9, marginBottom: 10 },
  buildScroll: { marginHorizontal: -2 },
  buildScrollContent: { gap: 9, paddingBottom: 8 },
  buildCard: { flexDirection: "row", alignItems: "center", backgroundColor: "#112B46", borderWidth: 1, borderColor: "#28506C", borderRadius: 16, padding: 10, gap: 9 },
  buildCardComplete: { borderColor: "#3E8874", backgroundColor: "#123C3C" },
  buildIcon: { width: 42, height: 42, borderRadius: 13, backgroundColor: "#193E5D", alignItems: "center", justifyContent: "center" },
  buildIconComplete: { backgroundColor: "#6DE0B4" },
  buildCopy: { flex: 1 },
  buildNameRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  buildTitle: { color: "#EAF8FF", fontSize: 13, fontWeight: "900" },
  buildSubtitle: { color: "#8CB0C3", fontSize: 10, marginTop: 1 },
  donePill: { backgroundColor: "#2A7067", borderRadius: 6, paddingHorizontal: 5, paddingVertical: 2 },
  donePillText: { color: "#B8FADE", fontSize: 7, fontWeight: "900" },
  costRow: { flexDirection: "row", gap: 7, marginTop: 5 },
  costText: { color: "#A9D0E4", fontSize: 9, fontWeight: "800" },
  buildAction: { backgroundColor: "#FDBA58", borderRadius: 9, minWidth: 49, minHeight: 34, justifyContent: "center", alignItems: "center", paddingHorizontal: 8 },
  buildActionDisabled: { backgroundColor: "#29435A" },
  buildActionText: { color: "#091B2C", fontSize: 9, fontWeight: "900" },
  profileSheet: { backgroundColor: "#0D223A", borderTopLeftRadius: 28, borderTopRightRadius: 28, borderTopWidth: 1, borderColor: "#35627E", paddingHorizontal: 17, paddingBottom: Platform.OS === "ios" ? 32 : 22, gap: 15 },
  profileCardTop: { flexDirection: "row", alignItems: "center", gap: 10 },
  profileBig: { width: 68, height: 68, borderRadius: 34, backgroundColor: "#245E85", borderWidth: 2, borderColor: "#83D8FA", justifyContent: "center", alignItems: "center" },
  profileCardCopy: { flex: 1 },
  profileName: { color: "#F1FBFF", fontSize: 22, fontWeight: "900", marginTop: 1 },
  profileRank: { color: "#93BACF", fontSize: 11, marginTop: 2 },
  profileStats: { flexDirection: "row", backgroundColor: "#102A45", borderRadius: 16, borderWidth: 1, borderColor: "#274E69", paddingVertical: 12 },
  stat: { flex: 1, alignItems: "center", borderRightWidth: 1, borderRightColor: "#274E69" },
  statValue: { color: "#EEF9FF", fontSize: 17, fontWeight: "900" },
  statLabel: { color: "#86A9BD", fontSize: 8, fontWeight: "900", letterSpacing: 0.7, marginTop: 2 },
  helpCard: { flexDirection: "row", gap: 10, backgroundColor: "#132D48", borderRadius: 15, padding: 12, alignItems: "flex-start" },
  helpCopy: { flex: 1 },
  resetButton: { minHeight: 44, borderWidth: 1, borderColor: "#744A50", backgroundColor: "#2B2330", borderRadius: 13, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 8 },
  resetText: { color: "#FFB8AB", fontSize: 10, fontWeight: "900", letterSpacing: 0.8 },
  celebrationBackdrop: { flex: 1, backgroundColor: "rgba(1, 8, 18, .82)", alignItems: "center", justifyContent: "center", padding: 24 },
  celebrationCard: { width: "100%", maxWidth: 390, backgroundColor: "#102843", borderRadius: 28, borderWidth: 1, borderColor: "#4D9DC3", padding: 24, alignItems: "center" },
  orbitIcon: { width: 74, height: 74, borderRadius: 37, backgroundColor: "#6DE0B4", justifyContent: "center", alignItems: "center", marginBottom: 18, shadowColor: "#6DE0B4", shadowOpacity: 0.55, shadowRadius: 20 },
  celebrationEyebrow: { color: "#71C8F3", fontSize: 10, fontWeight: "900", letterSpacing: 1.7 },
  celebrationTitle: { color: "#F4FCFF", fontSize: 27, fontWeight: "900", marginTop: 4 },
  celebrationBody: { color: "#A8C6D7", textAlign: "center", fontSize: 13, lineHeight: 19, marginTop: 10 },
  rewardPill: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: "#233A4C", borderWidth: 1, borderColor: "#6E5A3B", borderRadius: 12, paddingVertical: 8, paddingHorizontal: 11, marginTop: 17 },
  rewardText: { color: "#FFE2A8", fontSize: 10, fontWeight: "900", letterSpacing: 0.7 },
  overlayButton: { alignSelf: "stretch", marginTop: 20 },
});
