"use client";
/* eslint-disable react-hooks/immutability -- glass panel transform and opacity animate in the frame loop. */

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import type { PcPart } from "@/lib/api/types";
import { Box, CaseFan, drawLabel, useCanvasTexture, type Kit } from "./kit";
import type { Layout } from "./layout";

/** The chassis. Its side glass slides away once the case is placed, opening the build area. */
export function CaseShell({ part, kit, layout, powered, reducedMotion }: {
  part: PcPart; kit: Kit; layout: Layout; powered: boolean; reducedMotion: boolean;
}) {
  const { depth: D, height: H, width: W, trayZ, variant, shroudTop } = layout;
  const glass = useRef<THREE.Group>(null);
  const glassMaterial = useMemo(() => kit.glass.clone(), [kit]);
  const opened = useRef(reducedMotion ? 1 : 0);
  const perforated = useCanvasTexture(256, 256, (ctx) => {
    ctx.fillStyle = "#0b0e16";
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = "#2a3350";
    for (let y = 4; y < 256; y += 10) for (let x = (y / 10) % 2 ? 9 : 4; x < 256; x += 10) {
      ctx.beginPath();
      ctx.arc(x, y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }, []);
  const meshMaterial = useMemo(() => {
    perforated.wrapS = perforated.wrapT = THREE.RepeatWrapping;
    perforated.repeat.set(4, 8);
    return new THREE.MeshStandardMaterial({ map: perforated, metalness: 0.5, roughness: 0.55 });
  }, [perforated]);
  const shroudLabel = useCanvasTexture(512, 128, (ctx) => drawLabel(ctx, {
    background: "#141a2a", color: "#8c9ac2", title: part.name.split(" ").slice(0, 2).join(" ").toUpperCase(), align: "left",
  }), [part.name]);
  const shroudMaterial = useMemo(() => new THREE.MeshStandardMaterial({ map: shroudLabel, metalness: 0.6, roughness: 0.4 }), [shroudLabel]);

  useFrame((_, delta) => {
    opened.current = Math.min(1, opened.current + delta / 0.9);
    const t = 1 - Math.pow(1 - opened.current, 3);
    if (glass.current) glass.current.position.set(0, t * 0.15, W / 2 + t * 2.6);
    glassMaterial.opacity = 0.14 * (1 - t);
    glass.current?.traverse((child) => { child.visible = t < 0.99; });
  });

  const psuWindowFrom = layout.psu[0] - 0.85;
  const frontFans = variant === "compact" ? [0.35] : variant === "mid" ? [0.95, -0.3] : [];

  return (
    <group>
      {/* Outer right panel and the motherboard tray with cable grommets */}
      <Box size={[D, H, 0.04]} position={[0, 0, -W / 2 + 0.02]} material={kit.steel} />
      <Box size={[D - 0.3, H - 0.25, 0.025]} position={[0.05, 0.05, trayZ - 0.03]} material={kit.steelLight} />
      {[0.9, -0.1, -1.0].map((y) => <Box key={y} size={[0.12, 0.6, 0.03]} position={[layout.board.rearX - 2.62, y, trayZ - 0.015]} material={kit.rubber} />)}
      <Box size={[0.9, 0.12, 0.03]} position={[layout.board.rearX - 1.2, layout.board.topY + 0.14, trayZ - 0.015]} material={kit.rubber} />
      {/* Top, bottom, rear */}
      <Box size={[D, 0.05, W]} position={[0, H / 2 - 0.025, 0]} material={kit.steel} />
      <Box size={[D * 0.7, 0.052, W - 0.4]} position={[0.1, H / 2 - 0.024, 0]} material={meshMaterial} />
      <Box size={[D, 0.05, W]} position={[0, -H / 2 + 0.025, 0]} material={kit.steel} />
      <Box size={[0.05, H, W]} position={[D / 2 - 0.025, 0, 0]} material={kit.steel} />
      {Array.from({ length: layout.board.atx ? 7 : 4 }, (_, index) => (
        <Box key={index} size={[0.03, 0.12, 0.5]} position={[D / 2 - 0.06, layout.pcieY - 0.1 - index * 0.203, trayZ + 0.4]} material={kit.steelLight} />
      ))}
      <CaseFan kit={kit} size={1.2} spinning={powered} ring={powered ? kit.rgbCyan : undefined}
        position={[D / 2 - 0.2, layout.board.topY - 0.75, trayZ + 0.75]} rotation={[0, Math.PI / 2, 0]} />
      {/* Front: mesh with intake fans, or pillarless glass on the dual-chamber case */}
      {variant === "dual"
        ? <mesh position={[-D / 2 + 0.02, 0, 0]} rotation={[0, Math.PI / 2, 0]} material={kit.glass}><planeGeometry args={[W, H]} /></mesh>
        : <Box size={[0.06, H, W]} position={[-D / 2 + 0.03, 0, 0]} material={variant === "mid" ? meshMaterial : kit.steel} />}
      {frontFans.map((y) => (
        <CaseFan key={y} kit={kit} size={1.2} spinning={powered} ring={powered ? kit.rgbCyan : undefined}
          position={[-D / 2 + 0.2, y, trayZ + 0.85]} rotation={[0, Math.PI / 2, 0]} />
      ))}
      {variant === "dual" && [-1.3, 0, 1.3].map((x) => (
        <CaseFan key={x} kit={kit} size={1.2} spinning={powered} ring={powered ? kit.rgbCyan : undefined}
          position={[x - 0.3, shroudTop + 0.16, trayZ + 0.85]} rotation={[Math.PI / 2, 0, 0]} />
      ))}
      {/* PSU shroud with a window over the power supply label */}
      <Box size={[D - 0.1, 0.04, W - 0.3]} position={[0, shroudTop, trayZ + (W - 0.3) / 2 - 0.05]} material={kit.steel} />
      <Box size={[psuWindowFrom + D / 2 - 0.05, shroudTop + H / 2, 0.03]} position={[(-D / 2 + psuWindowFrom) / 2, (shroudTop - H / 2) / 2, W / 2 - 0.08]} material={shroudMaterial} />
      <Box size={[D / 2 - psuWindowFrom, 0.06, 0.03]} position={[(psuWindowFrom + D / 2) / 2, shroudTop - 0.03, W / 2 - 0.08]} material={kit.steel} />
      {/* Light strip and the power button with its ring */}
      <Box size={[D - 0.4, 0.02, 0.02]} position={[0, H / 2 - 0.09, W / 2 - 0.12]} material={powered ? kit.rgbCyan : kit.plastic} />
      <mesh position={[-D / 2 + 0.3, H / 2 + 0.005, W / 2 - 0.35]} material={powered ? kit.rgbWhite : kit.aluminium}>
        <cylinderGeometry args={[0.06, 0.06, 0.02, 24]} />
      </mesh>
      {[[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([sx, sz]) => (
        <Box key={`${sx}${sz}`} size={[0.3, 0.08, 0.2]} position={[sx * (D / 2 - 0.3), -H / 2 - 0.04, sz * (W / 2 - 0.2)]} material={kit.rubber} />
      ))}
      <group ref={glass}>
        <mesh material={glassMaterial}><planeGeometry args={[D - 0.06, H - 0.06]} /></mesh>
        <Box size={[D, 0.04, 0.04]} position={[0, H / 2 - 0.02, 0]} material={kit.black} />
        <Box size={[D, 0.04, 0.04]} position={[0, -H / 2 + 0.02, 0]} material={kit.black} />
      </group>
    </group>
  );
}

/** Wire outline shown before a case is chosen. */
export function GhostCase({ layout }: { layout: Layout }) {
  const edges = useMemo(() => new THREE.EdgesGeometry(new THREE.BoxGeometry(layout.depth, layout.height, layout.width)), [layout]);
  const material = useMemo(() => new THREE.LineDashedMaterial({ color: "#4fe3f0", dashSize: 0.18, gapSize: 0.12, transparent: true, opacity: 0.55 }), []);
  useFrame(({ clock }) => { material.opacity = 0.35 + Math.sin(clock.elapsedTime * 2) * 0.15; });
  // Dashes need per-vertex distances, computed once per geometry.
  return <lineSegments ref={(node) => { node?.computeLineDistances(); }} geometry={edges} material={material} />;
}
