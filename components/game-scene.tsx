import { useEffect, useMemo, useRef } from "react";
import { Animated, StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from "react-native-svg";

import type { EnvironmentId, GameState } from "@/lib/game-state";

type GameSceneProps = {
  environment: EnvironmentId;
  state: GameState;
  isBuilding: boolean;
  isLaunching: boolean;
};

export function GameScene({ environment, state, isBuilding, isLaunching }: GameSceneProps) {
  const hover = useRef(new Animated.Value(0)).current;
  const flame = useRef(new Animated.Value(0.45)).current;
  const launchLift = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const hoverLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(hover, { toValue: -7, duration: 1600, useNativeDriver: true }),
        Animated.timing(hover, { toValue: 0, duration: 1600, useNativeDriver: true }),
      ]),
    );
    const flameLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(flame, { toValue: 1, duration: 360, useNativeDriver: true }),
        Animated.timing(flame, { toValue: 0.45, duration: 360, useNativeDriver: true }),
      ]),
    );
    hoverLoop.start();
    flameLoop.start();
    return () => {
      hoverLoop.stop();
      flameLoop.stop();
    };
  }, [flame, hover]);

  useEffect(() => {
    if (isLaunching) {
      launchLift.setValue(0);
      Animated.timing(launchLift, { toValue: -220, duration: 2850, useNativeDriver: true }).start();
      return;
    }
    launchLift.setValue(0);
  }, [isLaunching, launchLift]);

  const label = useMemo(() => {
    if (environment === "pad") return state.launchComplete ? "PAD CLEAR • ORBITAL MISSION ACTIVE" : "BUILD SITE • SECTOR 07";
    if (environment === "control") return state.launchAuthorized ? "WINDOW OPEN • READY FOR IGNITION" : "MISSION CONTROL • SYSTEMS LINKED";
    return state.stationOnline ? "NOVA STATION • ONLINE" : "LOW ORBIT • DOCKING CHANNEL";
  }, [environment, state.launchAuthorized, state.launchComplete, state.stationOnline]);

  return (
    <View style={styles.scene}>
      <SceneBackdrop environment={environment} />
      {environment === "pad" && (
        <LaunchPadScene motion={Animated.add(hover, launchLift)} flame={flame} built={state.built.hull} isBuilding={isBuilding} isLaunching={isLaunching} />
      )}
      {environment === "control" && <ControlScene authorized={state.launchAuthorized} />}
      {environment === "station" && <StationScene online={state.stationOnline} hover={hover} />}
      <View style={styles.sceneLabel}>
        <View style={styles.sceneDot} />
        <Text style={styles.sceneLabelText}>{label}</Text>
      </View>
    </View>
  );
}

function SceneBackdrop({ environment }: { environment: EnvironmentId }) {
  const isPad = environment === "pad";
  const isControl = environment === "control";
  return (
    <Svg style={StyleSheet.absoluteFill} viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice">
      <Defs>
        <LinearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={isPad ? "#255984" : isControl ? "#101E3A" : "#050916"} />
          <Stop offset="1" stopColor={isPad ? "#091B31" : isControl ? "#071224" : "#162C55"} />
        </LinearGradient>
        <LinearGradient id="ground" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={isPad ? "#21394B" : "#13233E"} />
          <Stop offset="1" stopColor={isPad ? "#0B1524" : "#07101F"} />
        </LinearGradient>
      </Defs>
      <Rect width="400" height="300" fill="url(#sky)" />
      {isPad && (
        <>
          <Circle cx="315" cy="54" r="26" fill="#CAE7FF" opacity="0.75" />
          <Circle cx="315" cy="54" r="21" fill="#EAF6FF" opacity="0.85" />
          <Path d="M0 174 L78 120 L146 171 L214 108 L295 171 L356 125 L400 153 L400 220 L0 220Z" fill="#122B42" opacity="0.95" />
          <Path d="M0 188 L92 160 L150 194 L250 153 L336 191 L400 168 L400 229 L0 229Z" fill="#183B55" />
          <Rect y="210" width="400" height="90" fill="url(#ground)" />
          <Path d="M0 246 C76 225 135 264 216 239 C280 219 332 253 400 230 L400 300 L0 300Z" fill="#091728" />
          <Path d="M0 235 C65 222 141 246 210 233 C295 214 345 238 400 221" stroke="#3B86A1" strokeWidth="3" opacity="0.8" fill="none" />
        </>
      )}
      {isControl && (
        <>
          {[32, 81, 132, 187, 249, 315, 371].map((x) => <Circle key={x} cx={x} cy={45 + (x % 3) * 22} r="1.5" fill="#8AD7FF" opacity="0.7" />)}
          <Path d="M0 189 L400 167 L400 300 L0 300Z" fill="url(#ground)" />
          <Path d="M0 196 L400 176" stroke="#2A6590" strokeWidth="2" opacity="0.65" />
          <Path d="M72 300 L170 187 L240 187 L336 300Z" fill="#0A1427" />
          <Rect x="19" y="68" width="113" height="76" rx="5" fill="#07111F" stroke="#2D7FB3" opacity="0.95" />
          <Rect x="270" y="68" width="112" height="76" rx="5" fill="#07111F" stroke="#2D7FB3" opacity="0.95" />
          <Path d="M31 124 C54 103 77 131 99 101 C111 90 120 106 125 86" stroke="#5BE1B8" strokeWidth="2" fill="none" />
          <Path d="M281 110 L303 96 L319 116 L341 83 L366 102" stroke="#FFBD65" strokeWidth="2" fill="none" />
        </>
      )}
      {!isPad && !isControl && (
        <>
          {[24, 66, 101, 151, 208, 259, 332, 371, 309, 172].map((x, index) => <Circle key={x} cx={x} cy={22 + ((index * 37) % 145)} r={index % 3 === 0 ? "2" : "1"} fill={index % 2 ? "#81D5FF" : "#FFFFFF"} opacity="0.85" />)}
          <Circle cx="82" cy="252" r="115" fill="#153F7A" opacity="0.95" />
          <Circle cx="52" cy="235" r="125" fill="#2164A8" opacity="0.55" />
          <Path d="M0 248 C52 226 80 248 121 230 C162 213 187 240 231 225" stroke="#8FCEFF" strokeWidth="5" opacity="0.55" fill="none" />
        </>
      )}
    </Svg>
  );
}

function LaunchPadScene({ motion, flame, built, isBuilding, isLaunching }: { motion: Animated.AnimatedAddition<number>; flame: Animated.Value; built: boolean; isBuilding: boolean; isLaunching: boolean }) {
  return (
    <>
      <View style={styles.padPlatform}>
        <View style={styles.padHighlight} />
        <View style={styles.padLine} />
      </View>
      <Animated.View style={[styles.rocket, { transform: [{ translateY: motion }] }]}>
        <View style={styles.rocketNose} />
        <View style={styles.rocketBody}>
          <View style={styles.rocketWindow}><View style={styles.windowGlow} /></View>
          <View style={styles.rocketBand} />
        </View>
        <View style={styles.rocketFinsRow}>
          <View style={[styles.fin, styles.leftFin]} />
          <View style={styles.engineBlock} />
          <View style={[styles.fin, styles.rightFin]} />
        </View>
        {(built || isBuilding || isLaunching) && <Animated.View style={[styles.plume, { opacity: flame }]} />}
      </Animated.View>
      {isBuilding && <View style={styles.constructionBeam} />}
      <View style={styles.tower}><View style={styles.towerLight} /></View>
      <Text style={styles.sceneObjectText}>{built ? "NOVA-01" : "ROCKET FRAME"}</Text>
    </>
  );
}

function ControlScene({ authorized }: { authorized: boolean }) {
  return (
    <>
      <View style={styles.commandTable}>
        <View style={styles.commandRing} />
        <View style={styles.commandCore}><Text style={styles.commandCoreText}>{authorized ? "GO" : "SYS"}</Text></View>
      </View>
      <View style={styles.consoleLeft}><Text style={styles.consoleText}>TELEMETRY</Text><Text style={styles.consoleNumber}>92.8</Text></View>
      <View style={styles.consoleRight}><Text style={styles.consoleText}>ORBIT</Text><Text style={styles.consoleNumber}>LOCK</Text></View>
    </>
  );
}

function StationScene({ online, hover }: { online: boolean; hover: Animated.Value }) {
  return (
    <Animated.View style={[styles.station, { transform: [{ translateY: hover }] }]}>
      <View style={styles.solarLeft} />
      <View style={styles.stationHub}><View style={styles.stationPort} /><View style={styles.stationLamp} /></View>
      <View style={styles.stationBody}><View style={styles.stationStripe} /></View>
      <View style={styles.solarRight} />
      <Text style={styles.stationText}>{online ? "NOVA STATION" : "ORBITAL DOCK"}</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  scene: { height: 260, borderRadius: 28, overflow: "hidden", backgroundColor: "#071426", borderWidth: 1, borderColor: "rgba(133, 207, 255, .34)", shadowColor: "#000", shadowOpacity: 0.32, shadowOffset: { width: 0, height: 15 }, shadowRadius: 26, elevation: 7 },
  sceneLabel: { position: "absolute", top: 14, left: 15, flexDirection: "row", alignItems: "center", backgroundColor: "rgba(3, 12, 26, .58)", borderRadius: 12, paddingHorizontal: 9, paddingVertical: 6, gap: 6 },
  sceneDot: { width: 6, height: 6, borderRadius: 6, backgroundColor: "#6DE0B4" },
  sceneLabelText: { color: "#DDF1FF", fontSize: 9, fontWeight: "800", letterSpacing: 1.1 },
  padPlatform: { position: "absolute", width: 150, height: 24, backgroundColor: "#203B4B", borderWidth: 2, borderColor: "#6A9BAD", borderRadius: 7, bottom: 29, alignSelf: "center", justifyContent: "center", overflow: "hidden" },
  padHighlight: { position: "absolute", top: 2, width: "100%", height: 3, backgroundColor: "#9BD8EE", opacity: 0.72 },
  padLine: { alignSelf: "center", width: 48, height: 3, borderRadius: 3, backgroundColor: "#FDBA58" },
  rocket: { position: "absolute", width: 54, height: 154, bottom: 46, alignSelf: "center", alignItems: "center", zIndex: 3 },
  rocketNose: { width: 0, height: 0, borderLeftWidth: 27, borderRightWidth: 27, borderBottomWidth: 36, borderLeftColor: "transparent", borderRightColor: "transparent", borderBottomColor: "#EDF7FF" },
  rocketBody: { width: 47, height: 83, backgroundColor: "#CEDDE7", marginTop: -1, alignItems: "center", borderLeftWidth: 5, borderRightWidth: 5, borderLeftColor: "#8BA5B5", borderRightColor: "#F4FCFF" },
  rocketWindow: { width: 19, height: 19, borderRadius: 10, backgroundColor: "#08243D", marginTop: 17, alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: "#437596" },
  windowGlow: { width: 7, height: 7, borderRadius: 7, backgroundColor: "#5CE2FF" },
  rocketBand: { position: "absolute", bottom: 13, width: "100%", height: 8, backgroundColor: "#F46F46" },
  rocketFinsRow: { height: 24, flexDirection: "row", alignItems: "flex-start" },
  fin: { width: 16, height: 23, backgroundColor: "#E85D42", marginTop: 0 },
  leftFin: { borderBottomLeftRadius: 7, transform: [{ skewY: "-26deg" }] },
  rightFin: { borderBottomRightRadius: 7, transform: [{ skewY: "26deg" }] },
  engineBlock: { width: 25, height: 21, backgroundColor: "#283F4C", borderBottomLeftRadius: 6, borderBottomRightRadius: 6 },
  plume: { width: 22, height: 36, backgroundColor: "#FF9E44", borderBottomLeftRadius: 13, borderBottomRightRadius: 13, marginTop: -1, shadowColor: "#FF7043", shadowOpacity: 1, shadowRadius: 14 },
  tower: { position: "absolute", left: "22%", bottom: 42, width: 17, height: 115, backgroundColor: "#1A2E3C", borderColor: "#5E8797", borderWidth: 1, borderTopLeftRadius: 5, borderTopRightRadius: 5 },
  towerLight: { width: 7, height: 7, borderRadius: 4, backgroundColor: "#FDBA58", alignSelf: "center", marginTop: 10 },
  constructionBeam: { position: "absolute", bottom: 46, alignSelf: "center", width: 122, height: 156, borderWidth: 1, borderColor: "rgba(109, 224, 180, .72)", backgroundColor: "rgba(109, 224, 180, .09)", borderRadius: 60 },
  sceneObjectText: { position: "absolute", alignSelf: "center", bottom: 12, color: "#B5D9E9", fontSize: 9, fontWeight: "800", letterSpacing: 2 },
  commandTable: { position: "absolute", width: 116, height: 116, borderRadius: 60, bottom: 28, alignSelf: "center", borderWidth: 2, borderColor: "#2C8BC1", backgroundColor: "rgba(3, 17, 31, .74)", justifyContent: "center", alignItems: "center" },
  commandRing: { position: "absolute", width: 87, height: 87, borderRadius: 50, borderWidth: 1, borderColor: "#5BE1B8" },
  commandCore: { width: 44, height: 44, borderRadius: 22, backgroundColor: "#16608C", alignItems: "center", justifyContent: "center", shadowColor: "#5BE1B8", shadowOpacity: 0.85, shadowRadius: 15 },
  commandCoreText: { color: "#E8FBFF", fontSize: 13, fontWeight: "900", letterSpacing: 1 },
  consoleLeft: { position: "absolute", left: 27, bottom: 40 },
  consoleRight: { position: "absolute", right: 27, bottom: 40, alignItems: "flex-end" },
  consoleText: { color: "#6CB8DC", fontSize: 8, fontWeight: "800", letterSpacing: 1 },
  consoleNumber: { color: "#E4F8FF", fontSize: 15, fontWeight: "900", marginTop: 3 },
  station: { position: "absolute", top: 102, alignSelf: "center", flexDirection: "row", alignItems: "center" },
  solarLeft: { width: 66, height: 26, backgroundColor: "#3079B6", borderWidth: 2, borderColor: "#87D5FF", marginRight: 5 },
  solarRight: { width: 66, height: 26, backgroundColor: "#3079B6", borderWidth: 2, borderColor: "#87D5FF", marginLeft: 5 },
  stationHub: { width: 43, height: 43, borderRadius: 22, backgroundColor: "#D7E8F2", borderWidth: 4, borderColor: "#7E9CAC", alignItems: "center", justifyContent: "center", zIndex: 2 },
  stationPort: { width: 17, height: 17, borderRadius: 9, backgroundColor: "#122D45" },
  stationLamp: { position: "absolute", width: 5, height: 5, borderRadius: 3, backgroundColor: "#FFB95C", right: 8, top: 8 },
  stationBody: { width: 72, height: 27, backgroundColor: "#B7CBD8", marginLeft: -7, borderBottomRightRadius: 13, borderTopRightRadius: 13, justifyContent: "center" },
  stationStripe: { width: "100%", height: 6, backgroundColor: "#FF7043" },
  stationText: { position: "absolute", top: 55, width: 160, textAlign: "center", alignSelf: "center", color: "#DDF5FF", fontWeight: "900", fontSize: 9, letterSpacing: 1.5 },
});
