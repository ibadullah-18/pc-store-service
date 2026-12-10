"use client";

import { ContactShadows, Environment, Lightformer } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Bloom, EffectComposer, Vignette } from "@react-three/postprocessing";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { PcModel } from "./pc-model";
import { explodeTarget, powerAt, stage } from "./stage-store";

export type SceneQuality = "high" | "low";

type Props = {
  quality: SceneQuality;
  running: boolean;
  compact: boolean;
  onFrameStats: (fps: number, frameMs: number) => void;
};

/** The hero's WebGL scene. Loaded client-side only. */
export default function PcScene({ quality, running, compact, onFrameStats }: Props) {
  return (
    <Canvas
      frameloop={running ? "always" : "never"}
      dpr={quality === "high" ? [1, 1.75] : [1, 1.25]}
      camera={{ position: [-2.3, 0.75, 5.4], fov: 30, near: 0.1, far: 50 }}
      gl={{ antialias: true, powerPreference: "high-performance", toneMapping: THREE.ACESFilmicToneMapping }}
      shadows={quality === "high" ? "percentage" : false}
    >
      <color attach="background" args={["#0a1124"]} />
      <fog attach="fog" args={["#0a1124", 9, 18]} />
      <Backdrop />
      <Rig compact={compact} />
      <PowerLights />
      <PcModel />
      <ContactShadows position={[0, -1.24, 0]} opacity={0.6} scale={9} blur={2.4} far={2.6} resolution={512} color="#000412" />
      <Environment resolution={256} frames={1}>
        <Lightformer form="rect" intensity={2.2} color="#c9d8ff" position={[-4, 3, 3]} scale={[4, 2, 1]} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={1.4} color="#4fe3f0" position={[4, 1, -2]} scale={[3, 3, 1]} target={[0, 0, 0]} />
        <Lightformer form="ring" intensity={1.2} color="#ffd23f" position={[0, 4, 4]} scale={2} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={0.8} color="#ffffff" position={[0, -3, 2]} scale={[6, 1, 1]} target={[0, 0, 0]} />
      </Environment>
      <FrameMeter onFrameStats={onFrameStats} />
      {quality === "high" && (
        <EffectComposer multisampling={0}>
          <Bloom mipmapBlur luminanceThreshold={0.9} luminanceSmoothing={0.2} intensity={1.15} radius={0.72} />
          <Vignette eskil={false} offset={0.2} darkness={0.55} />
        </EffectComposer>
      )}
    </Canvas>
  );
}

/** Camera, parallax, idle sway and the smoothed explode value. */
function Rig({ compact }: { compact: boolean }) {
  const { camera } = useThree();
  const root = useThree((state) => state.scene);
  const look = useMemo(() => new THREE.Vector3(), []);
  const near = useMemo(() => new THREE.Vector3(-2.3, 0.75, 5.4).multiplyScalar(compact ? 1.95 : 1.4), [compact]);
  const far = useMemo(() => new THREE.Vector3(-3.1, 1.15, 7.3).multiplyScalar(compact ? 1.75 : 1.22), [compact]);
  const model = useRef<THREE.Object3D | null>(null);

  useFrame((state, delta) => {
    stage.boot += delta;
    const target = explodeTarget(stage.progress);
    stage.explode = stage.reducedMotion
      ? (target > 0.5 ? 1 : 0)
      : THREE.MathUtils.damp(stage.explode, target, 5, delta);

    camera.position.lerpVectors(near, far, stage.explode);
    look.set(0, -0.05 * stage.explode, 0);
    // Frame the build beside the copy by shifting the projection, not the
    // camera: desktop pushes it right, phones lift it above the copy.
    const { width, height } = state.size;
    const shiftX = compact ? 0 : (0.21 - 0.06 * stage.explode) * width;
    const shiftY = compact ? (0.17 - 0.03 * stage.explode) * height : 0;
    (camera as THREE.PerspectiveCamera).setViewOffset(width, height, -shiftX, shiftY, width, height);
    camera.lookAt(look);

    model.current ??= root.getObjectByName("pc-root") ?? null;
    if (!model.current) return;
    const sway = stage.reducedMotion ? 0 : Math.sin(state.clock.elapsedTime * 0.3) * 0.1;
    const yaw = -0.12 + sway + stage.pointerX * 0.22 - stage.explode * 0.28;
    const pitch = stage.pointerY * 0.05;
    model.current.rotation.y = THREE.MathUtils.damp(model.current.rotation.y, yaw, 3, delta);
    model.current.rotation.x = THREE.MathUtils.damp(model.current.rotation.x, pitch, 3, delta);
    // Rise out of the dark on load.
    model.current.position.y = (1 - powerAt(0)) * -0.35;
  });

  return null;
}

/** Key, rim and interior lights that come on with the boot sequence. */
function PowerLights() {
  const interior = useRef<THREE.PointLight>(null);
  const gpu = useRef<THREE.PointLight>(null);
  const key = useRef<THREE.DirectionalLight>(null);

  useFrame(() => {
    if (key.current) key.current.intensity = 0.4 + 1.6 * powerAt(0);
    if (interior.current) interior.current.intensity = 6 * powerAt(0.3);
    if (gpu.current) gpu.current.intensity = 3 * powerAt(1.2);
  });

  return (
    <>
      <ambientLight intensity={0.18} />
      <directionalLight ref={key} position={[-4, 5, 4]} castShadow shadow-mapSize={[1024, 1024]} />
      <directionalLight position={[5, 2, -3]} intensity={0.9} color="#4fe3f0" />
      <pointLight ref={interior} position={[0, 0.4, 0]} distance={3} decay={2} color="#8ff2ff" />
      <pointLight ref={gpu} position={[0.1, -0.2, 0.7]} distance={2.2} decay={2} color="#ffd23f" />
    </>
  );
}

/** Soft radial glow behind the case so it never floats on flat colour. */
function Backdrop() {
  const texture = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 256;
    const context = canvas.getContext("2d")!;
    const gradient = context.createRadialGradient(128, 128, 0, 128, 128, 128);
    gradient.addColorStop(0, "rgba(60, 96, 200, 0.55)");
    gradient.addColorStop(0.45, "rgba(30, 50, 120, 0.25)");
    gradient.addColorStop(1, "rgba(10, 17, 36, 0)");
    context.fillStyle = gradient;
    context.fillRect(0, 0, 256, 256);
    const result = new THREE.CanvasTexture(canvas);
    result.colorSpace = THREE.SRGBColorSpace;
    return result;
  }, []);

  return (
    <mesh position={[0.4, 0.3, -3.5]} renderOrder={-1}>
      <planeGeometry args={[14, 10]} />
      <meshBasicMaterial map={texture} transparent depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

/** Measures this scene's real frame rate and reports it twice a second. */
function FrameMeter({ onFrameStats }: { onFrameStats: Props["onFrameStats"] }) {
  const frames = useRef(0);
  const elapsed = useRef(0);
  useFrame((_, delta) => {
    frames.current += 1;
    elapsed.current += delta;
    if (elapsed.current >= 0.5) {
      const fps = frames.current / elapsed.current;
      onFrameStats(Math.round(fps), 1000 / fps);
      frames.current = 0;
      elapsed.current = 0;
    }
  });
  return null;
}
