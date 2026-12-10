"use client";
 

import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { PcPart } from "@/lib/api/types";
import { Box, CaseFan, drawLabel, GpuFan, useCanvasTexture, type Kit } from "./kit";
import type { Vec3 } from "./layout";

/** Graphics card. Local origin: the PCIe bracket end at slot height, on the board surface. */
export function Gpu({ part, kit, length, fans, powered, tooLong }: {
  part: PcPart; kit: Kit; length: number; fans: number; powered: boolean; tooLong: boolean;
}) {
  const amd = /radeon|rx\s*\d/i.test(part.name);
  const thick = length > 3.1 ? 0.68 : length > 2.4 ? 0.56 : 0.44;
  const series = /(rtx|rx)\s*(\d{4})\s*(ti\s*super|super|ti|xtx|xt|gre)?/i.exec(part.name);
  const model = series ? `${series[1].toUpperCase()} ${series[2]}${series[3] ? ` ${series[3].toUpperCase()}` : ""}` : "GPU";
  const edge = useCanvasTexture(1024, 160, (ctx) => drawLabel(ctx, {
    background: "#10131c", color: amd ? "#ff5a4e" : "#7ed957", title: amd ? `RADEON ${model}` : `GEFORCE ${model}`,
    subtitle: part.name.split(" ")[0].toUpperCase(), align: "left",
  }), [part.name]);
  const edgeMaterial = useMemo(() => new THREE.MeshStandardMaterial({ map: edge, metalness: 0.5, roughness: 0.4 }), [edge]);
  const backplate = useMemo(() => new THREE.MeshStandardMaterial({ color: "#1a1f2c", metalness: 0.9, roughness: 0.3 }), []);
  const radius = Math.min(0.46, (length - 0.25) / (fans * 2.08));

  return (
    <group>
      <Box size={[length - 0.08, 0.016, 1.12]} position={[-length / 2, 0, 0.62]} material={kit.chip} />
      <Box size={[length, 0.025, 1.22]} position={[-length / 2, 0.03, 0.66]} material={backplate} />
      <Box size={[length, thick - 0.04, 1.26]} position={[-length / 2, -thick / 2 - 0.01, 0.68]} material={kit.plastic} />
      {/* Fin stack visible through the shroud gap */}
      <Box size={[length - 0.3, thick * 0.5, 1.18]} position={[-length / 2, -thick / 2, 0.66]} material={kit.fin} />
      {/* Edge facing the side glass, with the model name and a light bar */}
      <mesh position={[-length / 2, -thick / 2 - 0.01, 1.312]} material={edgeMaterial}>
        <planeGeometry args={[length - 0.04, thick - 0.06]} />
      </mesh>
      <Box size={[length * 0.42, 0.018, 0.012]} position={[-length * 0.66, -thick + 0.05, 1.315]} material={powered ? kit.rgbYellow : kit.plastic} />
      {Array.from({ length: fans }, (_, index) => (
        <GpuFan key={index} radius={radius} kit={kit} spinning={powered}
          position={[-length / 2 + (index - (fans - 1) / 2) * radius * 2.08, -thick - 0.02, 0.68]} rotation={[Math.PI / 2, 0, 0]} />
      ))}
      {/* PCIe bracket with display outputs, and the power connector on the top edge */}
      <Box size={[0.02, thick + 0.12, 1.22]} position={[0.02, -thick / 2 + 0.03, 0.66]} material={kit.aluminium} />
      {[0.3, 0.55, 0.8].map((z) => <Box key={z} size={[0.03, 0.08, 0.16]} position={[0.03, -0.18, z]} material={kit.black} />)}
      <Box size={[0.22, 0.1, 0.07]} position={[-length * 0.55, -0.1, 1.33]} material={kit.black} />
      {tooLong && <Box size={[length + 0.06, thick + 0.1, 1.34]} position={[-length / 2, -thick / 2, 0.68]} material={kit.warn} />}
    </group>
  );
}

/** Power supply, fan side down, label toward the shroud window. Local origin at its centre. */
export function Psu({ part, kit, powered }: { part: PcPart; kit: Kit; powered: boolean }) {
  const watts = part.specification?.powerWatts ?? 0;
  const brand = part.name.replace(/\s+\d+\s*W$/i, "").split(" ").slice(0, -1).join(" ") || part.name;
  const label = useCanvasTexture(512, 256, (ctx) => {
    drawLabel(ctx, { background: "#11141c", color: "#f1f4fa", title: `${watts}W`, subtitle: brand.toUpperCase(), accent: "#6c8cff" });
    ctx.fillStyle = "#6c8cff";
    ctx.font = "700 22px Arial, sans-serif";
    ctx.textAlign = "right";
    ctx.fillText("80 PLUS GOLD", 490, 36);
  }, [watts, brand]);
  const labelMaterial = useMemo(() => new THREE.MeshStandardMaterial({ map: label, metalness: 0.3, roughness: 0.5 }), [label]);

  return (
    <group>
      <Box size={[1.6, 0.86, 1.5]} material={kit.steel} />
      <mesh position={[0, 0, 0.752]} material={labelMaterial}>
        <planeGeometry args={[1.3, 0.66]} />
      </mesh>
      {/* Modular sockets on the cable side */}
      {[-0.45, -0.15, 0.15, 0.45].map((z) => (
        <Box key={z} size={[0.02, 0.18, 0.2]} position={[-0.81, 0.15, z]} material={kit.black} />
      ))}
      {[-0.3, 0.1, 0.45].map((z) => (
        <Box key={z} size={[0.02, 0.14, 0.24]} position={[-0.81, -0.18, z]} material={kit.black} />
      ))}
      <Box size={[0.012, 0.04, 0.04]} position={[0.806, 0.3, 0.55]} material={powered ? kit.ledGreen : kit.plastic} />
    </group>
  );
}

const liquid = (name: string) => /liquid|freezer|aio|kraken|\b(240|280|360)\b/i.test(name);

/** CPU cooler. Local origin at the socket centre on the board surface. */
export function Cooler({ part, kit, powered, radiator }: { part: PcPart; kit: Kit; powered: boolean; radiator: { offset: Vec3; maxLength: number } }) {
  return liquid(part.name)
    ? <LiquidCooler part={part} kit={kit} powered={powered} radiator={radiator} />
    : <TowerCooler part={part} kit={kit} powered={powered} />;
}

function TowerCooler({ part, kit, powered }: { part: PcPart; kit: Kit; powered: boolean }) {
  const fins = useRef<THREE.InstancedMesh>(null);
  const perStack = 46;
  const towers = useMemo(() => (/620|dual|d15|phantom/i.test(part.name) ? [-0.4, 0.4] : [0]), [part.name]);
  const top = useCanvasTexture(256, 512, (ctx) => drawLabel(ctx, {
    background: "#0f1219", color: "#d9dfeb", title: part.name.split(" ")[0].toUpperCase(), accent: "#5ee6d0",
  }), [part.name]);
  const topMaterial = useMemo(() => new THREE.MeshStandardMaterial({ map: top, metalness: 0.6, roughness: 0.35 }), [top]);

  useLayoutEffect(() => {
    const mesh = fins.current;
    if (!mesh) return;
    const matrix = new THREE.Matrix4();
    let index = 0;
    for (const x of towers) {
      for (let i = 0; i < perStack; i++) mesh.setMatrixAt(index++, matrix.makeTranslation(x, 0, 0.28 + i * 0.027));
    }
    mesh.instanceMatrix.needsUpdate = true;
  }, [towers]);

  return (
    <group>
      <Box size={[0.42, 0.42, 0.08]} position={[0, 0, 0.13]} material={kit.copper} />
      {[-0.15, -0.05, 0.05, 0.15].map((y) => towers.map((x) => (
        <mesh key={`${x}${y}`} material={kit.copper} position={[x + (y > 0 ? 0.08 : -0.08), y, 0.82]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.03, 0.03, 1.4, 12]} />
        </mesh>
      )))}
      <instancedMesh ref={fins} args={[undefined, undefined, perStack * towers.length]} material={kit.fin} castShadow>
        <boxGeometry args={[0.5, 1.25, 0.007]} />
      </instancedMesh>
      {towers.map((x) => <Box key={x} size={[0.52, 1.27, 0.04]} position={[x, 0, 1.54]} material={topMaterial} />)}
      {(towers.length > 1 ? [0, -0.79] : [-0.39]).map((x) => (
        <CaseFan key={x} kit={kit} size={1.2} spinning={powered} position={[x, 0, 0.88]} rotation={[0, Math.PI / 2, 0]} />
      ))}
    </group>
  );
}

function LiquidCooler({ part, kit, powered, radiator }: { part: PcPart; kit: Kit; powered: boolean; radiator: { offset: Vec3; maxLength: number } }) {
  const size = Number(/\b(240|280|360)\b/.exec(part.name)?.[1] ?? 360);
  const fans = size === 240 ? 2 : 3;
  const length = Math.min(fans * 1.2 + 0.35, radiator.maxLength);
  const [rx, ry, rz] = radiator.offset;
  const tubes = useMemo(() => [-0.08, 0.08].map((dy) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.3, dy, 0.32),
    new THREE.Vector3(0.75, dy + 0.4, 0.6),
    new THREE.Vector3(rx - length / 2 + 0.6, ry - 0.9, rz),
    new THREE.Vector3(rx - length / 2 + 0.15, ry - 0.2, rz + dy * 2),
  ]), 48, 0.055, 10, false)), [rx, ry, rz, length]);
  const cap = useCanvasTexture(256, 256, (ctx) => {
    ctx.fillStyle = "#0e1118";
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = "#cfd6e4";
    ctx.textAlign = "center";
    ctx.font = "800 40px Arial, sans-serif";
    ctx.fillText(part.name.split(" ")[0].toUpperCase(), 128, 140);
  }, [part.name]);
  const capMaterial = useMemo(() => new THREE.MeshStandardMaterial({ map: cap, metalness: 0.5, roughness: 0.35 }), [cap]);

  return (
    <group>
      <mesh material={kit.black} position={[0, 0, 0.24]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.34, 0.36, 0.34, 48]} />
      </mesh>
      <mesh material={capMaterial} position={[0, 0, 0.412]}>
        <circleGeometry args={[0.3, 48]} />
      </mesh>
      <mesh material={powered ? kit.rgbCyan : kit.plastic} position={[0, 0, 0.41]}>
        <torusGeometry args={[0.31, 0.018, 8, 64]} />
      </mesh>
      {tubes.map((geometry, index) => <mesh key={index} geometry={geometry} material={kit.rubber} castShadow />)}
      <group position={[rx, ry, rz]}>
        <Box size={[length, 0.27, 1.22]} material={kit.steel} />
        <Box size={[length - 0.3, 0.2, 1.18]} position={[0, -0.01, 0]} material={kit.fin} />
        {Array.from({ length: fans }, (_, index) => (
          <CaseFan key={index} kit={kit} size={1.2} spinning={powered} ring={powered ? kit.rgbCyan : undefined}
            position={[(index - (fans - 1) / 2) * 1.2, -0.27, 0]} rotation={[Math.PI / 2, 0, 0]} />
        ))}
      </group>
    </group>
  );
}
