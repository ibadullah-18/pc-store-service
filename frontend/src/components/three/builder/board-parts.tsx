"use client";

import { useMemo } from "react";
import * as THREE from "three";
import type { PcPart } from "@/lib/api/types";
import { capacityGb } from "@/lib/pc-builder/steps";
import { Box, drawLabel, drawPcb, useCanvasTexture, type Kit } from "./kit";

/*
 * Board-local space: origin at the board's top-rear corner, x = −u (toward the
 * front), y = −v (down), z out of the board toward the side glass.
 */

const series = (name: string) =>
  /tomahawk/i.test(name) ? "TOMAHAWK" : /tuf/i.test(name) ? "TUF GAMING" : /pro\s/i.test(name) ? "PRO" : /ds3h/i.test(name) ? "DS3H" : "GAMING";

export function Motherboard({ part, kit, height }: { part: PcPart; kit: Kit; height: number }) {
  const atx = height > 2.8;
  const name = part.name;
  const pcb = useCanvasTexture(512, atx ? 640 : 512, (ctx) => drawPcb(ctx, name.length * 7919), [name, atx]);
  const shroudLabel = useCanvasTexture(256, 512, (ctx) => {
    ctx.translate(256, 0);
    ctx.rotate(Math.PI / 2);
    drawLabel(ctx, { background: "#1a2030", color: "#dfe6f5", title: series(name), accent: "#4fe3f0" });
  }, [name]);
  const chipLabel = useCanvasTexture(256, 160, (ctx) => drawLabel(ctx, {
    background: "#1d2333", color: "#c7cfdf", title: name.split(" ")[0].toUpperCase(), subtitle: series(name),
  }), [name]);
  const pcbMaterial = useMemo(() => new THREE.MeshStandardMaterial({ map: pcb, metalness: 0.25, roughness: 0.6 }), [pcb]);
  const shroudMaterial = useMemo(() => new THREE.MeshStandardMaterial({ map: shroudLabel, metalness: 0.6, roughness: 0.35 }), [shroudLabel]);
  const chipMaterial = useMemo(() => new THREE.MeshStandardMaterial({ map: chipLabel, metalness: 0.7, roughness: 0.3 }), [chipLabel]);
  const intel = /lga1700|z790|b760|h770/i.test(`${part.specification?.socket} ${name}`);
  const secondSlot = atx ? 2.45 : 2.15;
  const chipsetV = atx ? 2.45 : 1.98;

  return (
    <group>
      <Box size={[2.44, height, 0.016]} position={[-1.22, -height / 2, 0]} material={pcbMaterial} />
      {/* Rear I/O shroud and VRM heatsinks with machined fins */}
      <Box size={[0.4, 1.2, 0.3]} position={[-0.22, -0.66, 0.15]} material={shroudMaterial} />
      <Finned size={[1.05, 0.28, 0.24]} position={[-1.03, -0.22, 0.12]} kit={kit} axis="x" />
      <Finned size={[0.23, 0.93, 0.24]} position={[-0.565, -0.89, 0.12]} kit={kit} axis="y" />
      {/* CPU socket */}
      <group position={[-1.0, -0.95, 0.008]}>
        <Box size={intel ? [0.5, 0.58, 0.03] : [0.56, 0.56, 0.03]} position={[0, 0, 0.015]} material={kit.black} />
        <Box size={intel ? [0.44, 0.52, 0.035] : [0.5, 0.5, 0.035]} position={[0, 0, 0.03]} material={kit.aluminium} />
        <Box size={intel ? [0.38, 0.45, 0.04] : [0.42, 0.42, 0.04]} position={[0, 0, 0.032]} material={kit.slot} />
        <mesh material={kit.aluminium} position={[intel ? 0.3 : 0.33, 0, 0.05]}>
          <cylinderGeometry args={[0.012, 0.012, 0.6, 10]} />
        </mesh>
      </group>
      {/* DIMM slots with latches */}
      {[1.52, 1.62, 1.72, 1.82].map((u, index) => (
        <group key={u} position={[-u, -0.87, 0.04]}>
          <Box size={[0.055, 1.33, 0.075]} material={index % 2 ? kit.slotLight : kit.slot} />
          <Box size={[0.06, 0.05, 0.1]} position={[0, 0.68, 0.01]} material={kit.slotLight} />
          <Box size={[0.06, 0.05, 0.1]} position={[0, -0.68, 0.01]} material={kit.slotLight} />
        </group>
      ))}
      {/* Power connectors */}
      <Box size={[0.09, 0.52, 0.2]} position={[-2.36, -1.0, 0.1]} material={kit.black} />
      <Box size={[0.2, 0.1, 0.15]} position={[-0.42, -0.06, 0.08]} material={kit.black} />
      {/* PCIe slots: the top one steel-reinforced */}
      <Box size={[0.9, 0.075, 0.11]} position={[-0.49, -1.62, 0.055]} material={kit.aluminium} />
      <Box size={[0.9, 0.07, 0.1]} position={[-0.49, -secondSlot, 0.05]} material={kit.slot} />
      {atx && <Box size={[0.25, 0.06, 0.09]} position={[-0.17, -2.05, 0.045]} material={kit.slot} />}
      {/* M.2 connector and chipset heatsink */}
      <Box size={[0.06, 0.24, 0.05]} position={[-1.43, -1.95, 0.025]} material={kit.black} />
      <Box size={[0.5, 0.42, 0.13]} position={[-1.8, -chipsetV, 0.065]} material={chipMaterial} />
      <Box size={[0.5, 0.02, 0.02]} position={[-1.8, -chipsetV - 0.22, 0.12]} material={kit.rgbCyan} />
      {/* Mounting holes */}
      {[[0.12, 0.12], [2.3, 0.12], [0.12, height - 0.12], [2.3, height - 0.12], [1.22, height / 2]].map(([u, v]) => (
        <mesh key={`${u}-${v}`} material={kit.aluminium} position={[-u, -v, 0.01]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.04, 0.04, 0.012, 16]} />
        </mesh>
      ))}
    </group>
  );
}

/** Heatsink block with fins cut along one axis. */
function Finned({ size, position, kit, axis }: { size: [number, number, number]; position: [number, number, number]; kit: Kit; axis: "x" | "y" }) {
  const count = Math.round((axis === "x" ? size[0] : size[1]) / 0.05);
  return (
    <group position={position}>
      <Box size={[size[0], size[1], size[2] * 0.45]} position={[0, 0, -size[2] * 0.27]} material={kit.steelLight} />
      {Array.from({ length: count }, (_, index) => {
        const t = (index + 0.5) / count - 0.5;
        return axis === "x"
          ? <Box key={index} size={[0.025, size[1], size[2]]} position={[t * size[0], 0, 0]} material={kit.steelLight} />
          : <Box key={index} size={[size[0], 0.025, size[2]]} position={[0, t * size[1], 0]} material={kit.steelLight} />;
      })}
    </group>
  );
}

export function Cpu({ part, kit }: { part: PcPart; kit: Kit }) {
  const intel = /intel|core/i.test(part.name);
  const model = /(\d{4,5}[A-Z0-9]*)/i.exec(part.name)?.[1] ?? "";
  const lid = useCanvasTexture(256, 256, (ctx) => {
    ctx.fillStyle = "#b7bcc7";
    ctx.fillRect(0, 0, 256, 256);
    const shine = ctx.createLinearGradient(0, 0, 256, 256);
    shine.addColorStop(0, "rgba(255,255,255,0.35)");
    shine.addColorStop(0.5, "rgba(255,255,255,0)");
    shine.addColorStop(1, "rgba(0,0,0,0.12)");
    ctx.fillStyle = shine;
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = "#4b505c";
    ctx.textAlign = "center";
    ctx.font = "800 34px Arial, sans-serif";
    ctx.fillText(intel ? "intel CORE" : "AMD RYZEN", 128, 96);
    ctx.font = "600 26px Arial, sans-serif";
    ctx.fillText(model.toUpperCase(), 128, 140);
    ctx.font = "500 14px Arial, sans-serif";
    ctx.fillText("DIFFUSED IN TAIWAN · MADE IN CHINA", 128, 190);
  }, [intel, model]);
  const lidMaterial = useMemo(() => new THREE.MeshStandardMaterial({ map: lid, metalness: 0.85, roughness: 0.28 }), [lid]);
  const substrate = useMemo(() => new THREE.MeshStandardMaterial({ color: "#1f4d33", metalness: 0.2, roughness: 0.6 }), []);
  const [w, h] = intel ? [0.375, 0.45] : [0.4, 0.4];

  return (
    <group position={[0, 0, 0.06]}>
      <Box size={[w, h, 0.015]} material={substrate} />
      {intel
        ? <Box size={[0.29, 0.37, 0.04]} position={[0, 0, 0.027]} material={lidMaterial} />
        : (
          <>
            <Box size={[0.34, 0.3, 0.04]} position={[0, 0, 0.027]} material={lidMaterial} />
            <Box size={[0.26, 0.36, 0.04]} position={[0, 0, 0.027]} material={lidMaterial} />
          </>
        )}
      <mesh material={kit.gold} position={[-w / 2 + 0.03, -h / 2 + 0.03, 0.009]}>
        <circleGeometry args={[0.018, 3]} />
      </mesh>
    </group>
  );
}

export function MemoryKit({ part, kit, powered }: { part: PcPart; kit: Kit; powered: boolean }) {
  const rgb = /rgb/i.test(part.name);
  const tall = /trident|vengeance|fury/i.test(part.name);
  const height = tall ? 0.42 : 0.34;
  const brand = part.name.split(" ")[0].replace(".", "").toUpperCase();
  const spreader = useCanvasTexture(512, 160, (ctx) => drawLabel(ctx, {
    background: rgb ? "#1c1f29" : "#121622", color: "#d8deea", title: brand, subtitle: `${capacityGb(part.name) ?? ""} GB ${part.specification?.memoryStandard ?? ""}`,
    accent: rgb ? "#4fe3f0" : "#ffd23f", align: "left",
  }), [brand, rgb]);
  const spreaderMaterial = useMemo(() => new THREE.MeshStandardMaterial({ map: spreader, metalness: 0.7, roughness: 0.32 }), [spreader]);

  return (
    <group>
      {[1.62, 1.82].map((u) => (
        // Rotated so the stick's length runs along the slot (y) and its label faces front and rear.
        <group key={u} position={[-u, -0.87, 0.04]} rotation={[0, 0, Math.PI / 2]}>
          <Box size={[1.32, 0.065, height]} position={[0, 0, height / 2 + 0.04]} material={spreaderMaterial} />
          <Box size={[1.3, 0.07, 0.04]} position={[0, 0, 0.02]} material={kit.gold} />
          {rgb && <Box size={[1.28, 0.06, 0.06]} position={[0, 0, height + 0.07]} material={powered ? kit.rgbWhite : kit.plastic} />}
        </group>
      ))}
    </group>
  );
}

export function Ssd({ part, kit }: { part: PcPart; kit: Kit }) {
  const model = part.name.replace(/^(samsung|wd|kingston|crucial)\s*/i, "").replace(/\s*\d+\s*(TB|GB)$/i, "").toUpperCase();
  const size = /(\d+\s*(TB|GB))/i.exec(part.name)?.[1].toUpperCase() ?? "";
  const label = useCanvasTexture(512, 140, (ctx) => drawLabel(ctx, {
    background: /samsung/i.test(part.name) ? "#16181d" : /wd/i.test(part.name) ? "#1d3d78" : "#20242e",
    color: "#eef2fa", title: model, subtitle: `NVMe M.2 · ${size}`, align: "left",
  }), [model, size]);
  const labelMaterial = useMemo(() => new THREE.MeshStandardMaterial({ map: label, metalness: 0.1, roughness: 0.5 }), [label]);
  const pcb = useMemo(() => new THREE.MeshStandardMaterial({ color: "#123322", metalness: 0.2, roughness: 0.55 }), []);

  return (
    <group position={[-1.0, -1.95, 0.03]}>
      <Box size={[0.8, 0.22, 0.012]} material={pcb} />
      <Box size={[0.7, 0.2, 0.006]} position={[0.02, 0, 0.012]} material={labelMaterial} />
      <Box size={[0.05, 0.2, 0.014]} position={[-0.42, 0, 0]} material={kit.gold} />
      <mesh material={kit.aluminium} position={[0.4, 0, 0.012]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.025, 0.025, 0.02, 12]} />
      </mesh>
    </group>
  );
}
