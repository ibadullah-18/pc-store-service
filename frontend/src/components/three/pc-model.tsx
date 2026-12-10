"use client";
/* eslint-disable react-hooks/immutability -- three.js materials and groups are mutable by design; they change inside the frame loop, never during render. */

import { useFrame } from "@react-three/fiber";
import { useMemo } from "react";
import * as THREE from "three";
import { Box, Fan, Part, useMaterials } from "./pc-parts";
import { powerAt, stage } from "./stage-store";

/**
 * A procedural mid-tower gaming PC. Units are roughly metres × 2:
 * the case spans x −1…1 (front → rear), y −1.1…1.1, z −0.5…0.5 (glass side at +z).
 * Each assembly is a <Part> with an explode vector and a label.
 */
export function PcModel() {
  const m = useMaterials();

  const tubes = useMemo(() => {
    const make = (dx: number) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.06 + dx, 0.62, -0.3),
      new THREE.Vector3(0.18 + dx, 0.78, -0.18),
      new THREE.Vector3(0.36 + dx, 0.9, -0.05),
      new THREE.Vector3(0.42 + dx, 0.96, 0.05),
    ]), 32, 0.026, 10, false);
    return [make(0), make(0.09)];
  }, []);

  // Boot sequence: front fans → pump and radiator → RAM → GPU → accent strips.
  useFrame(() => {
    m.glowCyan.emissiveIntensity = 2.6 * powerAt(0.3);
    m.glowWhite.emissiveIntensity = 1.6 * powerAt(0.8);
    m.glowYellow.emissiveIntensity = 2.4 * powerAt(1.3);
    // Keep the glass reflection subtle once parts move out.
    m.glass.envMapIntensity = 1.6 - stage.explode;
  });

  return (
    <group name="pc-root">
    <group position={[0, 0.05, 0]}>
      {/* Case shell: back, top, bottom, rear, feet and the glass frame. */}
      <Part offset={[0, 0, 0]} label="Kasa" labelPosition={[-0.95, 1.22, 0.4]}>
        <Box size={[2, 2.2, 0.03]} position={[0, 0, -0.5]} material={m.shell} />
        <Box size={[2, 0.04, 1]} position={[0, 1.1, 0]} material={m.shell} />
        <Box size={[2, 0.04, 1]} position={[0, -1.1, 0]} material={m.shell} />
        <Box size={[0.03, 2.2, 1]} position={[1, 0, 0]} material={m.shell} />
        <Box size={[2.02, 0.05, 0.04]} position={[0, 1.1, 0.5]} material={m.shellEdge} />
        <Box size={[2.02, 0.05, 0.04]} position={[0, -1.1, 0.5]} material={m.shellEdge} />
        <Box size={[0.05, 2.2, 0.04]} position={[1, 0, 0.5]} material={m.shellEdge} />
        {[[-0.85, -0.35], [-0.85, 0.35], [0.85, -0.35], [0.85, 0.35]].map(([x, z]) => (
          <Box key={`${x}${z}`} size={[0.16, 0.06, 0.12]} position={[x, -1.15, z]} material={m.shellEdge} />
        ))}
        {/* Front: frame and perforated panel; fans glow through it. */}
        <Box size={[0.04, 2.2, 0.06]} position={[-1, 0, 0.47]} material={m.shellEdge} />
        <Box size={[0.04, 2.2, 0.06]} position={[-1, 0, -0.47]} material={m.shellEdge} />
        <Box size={[0.02, 2.1, 0.9]} position={[-1.01, 0, 0]} material={m.mesh} />
        {/* PSU shroud with a counter-yellow accent line. */}
        <Box size={[1.9, 0.5, 0.9]} position={[0.04, -0.84, -0.03]} material={m.shell} />
        <Box size={[1.7, 0.016, 0.016]} position={[0.08, -0.585, 0.425]} material={m.glowYellow} />
      </Part>

      <Part offset={[2.6, 0.1, 0.6]} fadeMaterial={m.glass} fadeFrom={0.05}>
        <Box size={[1.96, 2.16, 0.02]} position={[0, 0, 0.51]} material={m.glass} castShadow={false} />
      </Part>

      <Part offset={[0, 0, -0.12]} label="Ana plata" labelPosition={[-0.45, -0.38, -0.4]}>
        <Box size={[1.45, 1.5, 0.03]} position={[0.12, 0.22, -0.465]} material={m.pcb} />
        <Box size={[0.52, 0.12, 0.08]} position={[-0.04, 0.88, -0.41]} material={m.heatsink} />
        <Box size={[0.12, 0.42, 0.08]} position={[-0.42, 0.6, -0.41]} material={m.heatsink} />
        <Box size={[0.26, 0.26, 0.04]} position={[0.5, -0.32, -0.43]} material={m.heatsink} />
        <Box size={[1.05, 0.035, 0.03]} position={[0.08, -0.08, -0.435]} material={m.shellEdge} />
        <Box size={[1.05, 0.035, 0.03]} position={[0.08, -0.26, -0.435]} material={m.shellEdge} />
        <Box size={[0.03, 0.56, 0.02]} position={[0.3, 0.55, -0.44]} material={m.shellEdge} />
        <Box size={[0.03, 0.56, 0.02]} position={[0.46, 0.55, -0.44]} material={m.shellEdge} />
      </Part>

      <Part offset={[0, 0.12, 0.55]} label="Prosessor" labelPosition={[0, 0.78, -0.42]}>
        <Box size={[0.26, 0.26, 0.03]} position={[0, 0.55, -0.435]} material={m.silver} />
      </Part>

      <Part offset={[0, 0.1, 0.95]} label="Soyuducu" labelPosition={[0.26, 0.42, -0.3]}>
        <mesh material={m.gpu} position={[0, 0.55, -0.36]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.16, 0.17, 0.1, 40]} />
        </mesh>
        <mesh material={m.glowCyan} position={[0, 0.55, -0.305]}>
          <torusGeometry args={[0.125, 0.012, 8, 56]} />
        </mesh>
        <mesh material={m.shellEdge} position={[0, 0.55, -0.31]}>
          <circleGeometry args={[0.1, 40]} />
        </mesh>
      </Part>

      <Part offset={[0, 0, 0]} fadeMaterial={m.rubber} fadeFrom={0.02}>
        {tubes.map((geometry, index) => <mesh key={index} geometry={geometry} material={m.rubber} />)}
      </Part>

      <Part offset={[0, 0.75, 0.25]} labelPosition={[-0.62, 1.08, 0.3]}>
        <Box size={[1.22, 0.07, 0.62]} position={[0.05, 1.01, 0]} material={m.heatsink} />
        <Fan materials={m} ring={m.glowCyan} radius={0.25} delay={0.5} position={[-0.27, 0.95, 0]} rotation={[Math.PI / 2, 0, 0]} />
        <Fan materials={m} ring={m.glowCyan} radius={0.25} delay={0.6} position={[0.37, 0.95, 0]} rotation={[Math.PI / 2, 0, 0]} />
      </Part>

      <Part offset={[0.2, 0.3, 0.6]} label="RAM" labelPosition={[0.66, 0.82, -0.32]}>
        {[0.36, 0.43].map((x) => (
          <group key={x}>
            <Box size={[0.036, 0.52, 0.1]} position={[x, 0.55, -0.39]} material={m.gpu} />
            <Box size={[0.038, 0.5, 0.014]} position={[x, 0.55, -0.335]} material={m.glowYellow} />
          </group>
        ))}
      </Part>

      <Part offset={[-0.35, 0.05, 0.75]} label="SSD" labelPosition={[-0.3, 0.32, -0.4]}>
        <Box size={[0.36, 0.08, 0.02]} position={[-0.28, 0.2, -0.44]} material={m.pcb} />
        <Box size={[0.1, 0.06, 0.012]} position={[-0.36, 0.2, -0.428]} material={m.silver} />
        <Box size={[0.1, 0.06, 0.012]} position={[-0.22, 0.2, -0.428]} material={m.silver} />
      </Part>

      {/* Vertically mounted GPU facing the glass. */}
      <Part offset={[0, -0.05, 1.15]} label="Videokart" labelPosition={[0.12, 0.25, 0.3]}>
        <Box size={[1.38, 0.5, 0.14]} position={[0.12, -0.14, 0.17]} material={m.gpu} />
        <Box size={[1.38, 0.5, 0.02]} position={[0.12, -0.14, 0.09]} material={m.heatsink} />
        <Box size={[1.3, 0.018, 0.02]} position={[0.12, 0.115, 0.245]} material={m.glowYellow} />
        {[-0.33, 0.12, 0.57].map((x, index) => (
          <Fan key={x} materials={m} ring={m.glowWhite} radius={0.2} delay={0.9 + index * 0.12} position={[x, -0.15, 0.25]} />
        ))}
      </Part>

      <Part offset={[0.25, -0.1, 1.3]} label="Qida bloku" labelPosition={[0.4, -0.55, 0.36]}>
        <Box size={[0.85, 0.4, 0.68]} position={[0.42, -0.86, -0.05]} material={m.gpu} />
        <mesh material={m.shellEdge} position={[0.42, -0.86, 0.295]}>
          <circleGeometry args={[0.16, 40]} />
        </mesh>
        <mesh material={m.glowWhite} position={[0.42, -0.86, 0.3]}>
          <torusGeometry args={[0.15, 0.006, 6, 48]} />
        </mesh>
      </Part>

      {/* Front intake and rear exhaust. */}
      <Part offset={[-0.7, 0, 0.1]}>
        <Fan materials={m} ring={m.glowCyan} radius={0.27} delay={0.2} position={[-0.9, 0.55, 0]} rotation={[0, -Math.PI / 2, 0]} />
        <Fan materials={m} ring={m.glowCyan} radius={0.27} delay={0.3} position={[-0.9, -0.05, 0]} rotation={[0, -Math.PI / 2, 0]} />
      </Part>
      <Part offset={[0.6, 0, 0]}>
        <Fan materials={m} ring={m.glowCyan} radius={0.21} delay={0.4} position={[0.94, 0.6, -0.05]} rotation={[0, Math.PI / 2, 0]} />
      </Part>
    </group>
    </group>
  );
}
