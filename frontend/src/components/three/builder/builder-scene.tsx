"use client";
/* eslint-disable react-hooks/immutability -- camera, controls and emissive materials animate in the frame loop. */

import { ContactShadows, Environment, Lightformer, OrbitControls } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Bloom, EffectComposer, Vignette } from "@react-three/postprocessing";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { PcPartKind } from "@/lib/api/types";
import type { Selection } from "@/lib/pc-builder/steps";
import { Cpu, MemoryKit, Motherboard, Ssd } from "./board-parts";
import { CaseShell, GhostCase } from "./case-shell";
import { useKit, type Kit } from "./kit";
import { computeLayout, entryOffsets, explodeOffsets, focusFor, type Layout, type Vec3 } from "./layout";
import { builderStage, Mount } from "./mount";
import { Cooler, Gpu, Psu } from "./power-parts";

export type BuilderSceneProps = {
  selection: Selection;
  focus: PcPartKind | null;
  exploded: boolean;
  powered: boolean;
  quality: "high" | "low";
  compact: boolean;
  reducedMotion: boolean;
  running: boolean;
};

export default function BuilderScene(props: BuilderSceneProps) {
  const { quality, compact, running } = props;
  return (
    <Canvas
      frameloop={running ? "always" : "never"}
      dpr={quality === "high" ? [1, 1.75] : [1, 1.25]}
      shadows={quality === "high" ? "percentage" : false}
      camera={{ position: [-5.2, 3.4, 9.6], fov: compact ? 38 : 32, near: 0.1, far: 90 }}
      gl={{ antialias: quality === "high", powerPreference: "high-performance" }}
      onCreated={({ gl }) => { gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = 1.05; }}
    >
      <color attach="background" args={["#0a1124"]} />
      <fog attach="fog" args={["#0a1124", 24, 44]} />
      <Build {...props} />
      <ContactShadows position={[0, -2.42, 0]} opacity={0.55} scale={16} blur={2.6} far={3} resolution={512} color="#000412" />
      <Environment resolution={256} frames={1}>
        <Lightformer form="rect" intensity={2.2} position={[-4, 5, 6]} scale={[6, 4, 1]} color="#dfe8ff" />
        <Lightformer form="rect" intensity={1.4} position={[6, 2, -4]} scale={[4, 6, 1]} color="#4fe3f0" />
        <Lightformer form="ring" intensity={1.2} position={[0, 6, 2]} scale={3} color="#ffd23f" />
      </Environment>
      {quality === "high" && (
        <EffectComposer multisampling={0}>
          <Bloom mipmapBlur luminanceThreshold={0.85} intensity={0.9} radius={0.7} />
          <Vignette eskil={false} offset={0.25} darkness={0.55} />
        </EffectComposer>
      )}
    </Canvas>
  );
}

function Build({ selection, focus, exploded, powered, compact, reducedMotion }: BuilderSceneProps) {
  const kit = useKit();
  const layout = useMemo(() => computeLayout(selection), [selection]);
  const { board, gpu } = layout;
  const corner: Vec3 = [board.rearX, board.topY, board.z];
  const radiatorCenter: Vec3 = [-0.15, layout.height / 2 - 0.22, layout.trayZ + 0.85];
  const radiator = {
    offset: [radiatorCenter[0] - layout.socket[0], radiatorCenter[1] - layout.socket[1], radiatorCenter[2] - layout.socket[2]] as Vec3,
    maxLength: layout.depth - 0.7,
  };
  builderStage.reducedMotion = reducedMotion;

  return (
    <>
      <Lights powered={powered} layout={layout} />
      <PowerGlow kit={kit} powered={powered} />
      <ExplodeDriver exploded={exploded} />
      <CameraRig focus={exploded ? null : focus} exploded={exploded} layout={layout} compact={compact} reducedMotion={reducedMotion} />
      <OrbitControls makeDefault enablePan={false} enableZoom={false} enableRotate={!compact}
        minPolarAngle={0.9} maxPolarAngle={1.75} minAzimuthAngle={-1.25} maxAzimuthAngle={0.75} rotateSpeed={0.6} />

      <group position={[0, 0.0, 0]}>
        {!selection.case && <GhostCase layout={layout} />}
        <Mount itemKey={selection.case?.id ?? null} position={[0, 0, 0]} entry={entryOffsets.case} explode={explodeOffsets.case} pulseRadius={0}>
          {selection.case && <CaseShell part={selection.case} kit={kit} layout={layout} powered={powered} reducedMotion={reducedMotion} />}
        </Mount>
        {!selection.motherboard && <GhostBoard layout={layout} />}
        <Mount itemKey={selection.motherboard?.id ?? null} position={corner} entry={entryOffsets.motherboard}
          explode={explodeOffsets.motherboard} pulseRadius={1.5} pulseAt={[-1.22, -board.height / 2, 0.05]}>
          {selection.motherboard && <Motherboard part={selection.motherboard} kit={kit} height={board.height} />}
        </Mount>
        <Mount itemKey={selection.cpu?.id ?? null} position={layout.socket} entry={entryOffsets.cpu} explode={explodeOffsets.cpu} pulseRadius={0.38}>
          {selection.cpu && <Cpu part={selection.cpu} kit={kit} />}
        </Mount>
        <Mount itemKey={selection.cooler?.id ?? null} position={layout.socket} entry={entryOffsets.cooler} explode={explodeOffsets.cooler} pulseRadius={0.5}>
          {selection.cooler && <Cooler part={selection.cooler} kit={kit} powered={powered} radiator={radiator} />}
        </Mount>
        <Mount itemKey={selection.memory?.id ?? null} position={corner} entry={entryOffsets.memory} explode={explodeOffsets.memory}
          pulseRadius={0.7} pulseAt={[-1.72, -0.87, 0.1]}>
          {selection.memory && <MemoryKit part={selection.memory} kit={kit} powered={powered} />}
        </Mount>
        <Mount itemKey={selection.storage?.id ?? null} position={corner} entry={entryOffsets.storage} explode={explodeOffsets.storage}
          pulseRadius={0.45} pulseAt={[-1.0, -1.95, 0.06]}>
          {selection.storage && <Ssd part={selection.storage} kit={kit} />}
        </Mount>
        <Mount itemKey={selection.gpu?.id ?? null} position={[gpu.rearX, layout.pcieY, board.z]} entry={entryOffsets.gpu}
          explode={explodeOffsets.gpu} pulseRadius={0.9} pulseAt={[-gpu.length / 2, -0.3, 1.35]}>
          {selection.gpu && <Gpu part={selection.gpu} kit={kit} length={gpu.length} fans={gpu.fans} powered={powered} tooLong={gpu.tooLong} />}
        </Mount>
        <Mount itemKey={selection.psu?.id ?? null} position={layout.psu} entry={entryOffsets.psu} explode={explodeOffsets.psu}
          pulseRadius={0.7} pulseAt={[0, 0, 0.8]}>
          {selection.psu && <Psu part={selection.psu} kit={kit} powered={powered} />}
        </Mount>
      </group>
    </>
  );
}

/** Dashed outline of the motherboard area until a board is chosen. */
function GhostBoard({ layout }: { layout: Layout }) {
  const { board } = layout;
  const geometry = useMemo(() => new THREE.EdgesGeometry(new THREE.PlaneGeometry(board.width, board.height)), [board.width, board.height]);
  const material = useMemo(() => new THREE.LineDashedMaterial({ color: "#ffd23f", dashSize: 0.12, gapSize: 0.1, transparent: true, opacity: 0.5 }), []);
  return (
    <lineSegments ref={(node) => { node?.computeLineDistances(); }} geometry={geometry} material={material}
      position={[board.rearX - board.width / 2, board.topY - board.height / 2, board.z]} />
  );
}

function Lights({ powered, layout }: { powered: boolean; layout: Layout }) {
  const interior = useRef<THREE.PointLight>(null);
  useFrame((_, delta) => {
    if (interior.current) interior.current.intensity = THREE.MathUtils.damp(interior.current.intensity, powered ? 9 : 1.2, 3, delta);
  });
  return (
    <>
      <ambientLight intensity={0.35} />
      <hemisphereLight args={["#c9d7ff", "#0a1124", 0.5]} />
      <directionalLight position={[-6, 9, 8]} intensity={1.6} castShadow shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-6} shadow-camera-right={6} shadow-camera-top={6} shadow-camera-bottom={-6} />
      <directionalLight position={[7, 3, -6]} intensity={1.1} color="#4fe3f0" />
      <pointLight ref={interior} position={[0, 0.6, layout.trayZ + 1.3]} intensity={1.2} distance={7} color="#7fe9f4" />
    </>
  );
}

/** Fades the RGB and status lights up when the build can power on. */
function PowerGlow({ kit, powered }: { kit: Kit; powered: boolean }) {
  useFrame((_, delta) => {
    const lights: [THREE.MeshStandardMaterial, number][] = [[kit.rgbCyan, 2.4], [kit.rgbYellow, 2.2], [kit.rgbWhite, 1.6], [kit.ledGreen, 2]];
    for (const [material, on] of lights) {
      material.emissiveIntensity = builderStage.reducedMotion ? (powered ? on : 0)
        : THREE.MathUtils.damp(material.emissiveIntensity, powered ? on : 0, 2.5, delta);
    }
  });
  return null;
}

function ExplodeDriver({ exploded }: { exploded: boolean }) {
  useFrame((_, delta) => {
    const target = exploded ? 1 : 0;
    builderStage.explode = builderStage.reducedMotion ? target : THREE.MathUtils.damp(builderStage.explode, target, 4, delta);
  });
  return null;
}

const viewDirection = new THREE.Vector3(-0.5, 0.33, 1).normalize();

type Controls = THREE.EventDispatcher<{ start: object }> & { target: THREE.Vector3; update: () => void };

/** Flies the camera to the seat of the active step; hands control back once the visitor drags. */
function CameraRig({ focus, exploded, layout, compact, reducedMotion }: {
  focus: PcPartKind | null; exploded: boolean; layout: Layout; compact: boolean; reducedMotion: boolean;
}) {
  const controls = useThree((state) => state.controls) as unknown as Controls | null;
  const camera = useThree((state) => state.camera);
  const aspect = useThree((state) => state.size.width / Math.max(1, state.size.height));
  const goal = useRef({ target: new THREE.Vector3(), position: new THREE.Vector3(), active: true });

  useEffect(() => {
    const { target, distance } = focusFor(focus, layout);
    const g = goal.current;
    g.target.set(...target);
    // Distances are tuned for a landscape frame; back off in portrait so the part still fits across.
    const fit = Math.max(1, Math.pow(1.35 / aspect, 0.9));
    g.position.copy(g.target).addScaledVector(viewDirection, distance * fit * (compact ? 1.1 : 1) * (exploded ? 1.45 : 1));
    g.active = true;
  }, [focus, exploded, layout, compact, aspect]);

  useEffect(() => {
    if (!controls) return;
    const stop = () => { goal.current.active = false; };
    controls.addEventListener("start", stop);
    return () => controls.removeEventListener("start", stop);
  }, [controls]);

  useFrame((_, delta) => {
    const g = goal.current;
    if (!g.active || !controls) return;
    const speed = reducedMotion ? 1000 : 3;
    controls.target.x = THREE.MathUtils.damp(controls.target.x, g.target.x, speed, delta);
    controls.target.y = THREE.MathUtils.damp(controls.target.y, g.target.y, speed, delta);
    controls.target.z = THREE.MathUtils.damp(controls.target.z, g.target.z, speed, delta);
    camera.position.x = THREE.MathUtils.damp(camera.position.x, g.position.x, speed, delta);
    camera.position.y = THREE.MathUtils.damp(camera.position.y, g.position.y, speed, delta);
    camera.position.z = THREE.MathUtils.damp(camera.position.z, g.position.z, speed, delta);
    controls.update();
    if (camera.position.distanceTo(g.position) < 0.01 && controls.target.distanceTo(g.target) < 0.01) g.active = false;
  });
  return null;
}
