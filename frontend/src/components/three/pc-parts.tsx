"use client";
/* eslint-disable react-hooks/immutability -- three.js materials and groups are mutable by design; they change inside the frame loop, never during render. */

import { useFrame, type ThreeElements } from "@react-three/fiber";
import { useMemo, useRef, type ReactNode } from "react";
import * as THREE from "three";
import { clamp01, partTags, powerAt, stage } from "./stage-store";

export const palette = {
  frametime: new THREE.Color("#5ee6d0"),
  counter: new THREE.Color("#6c8cff"),
  white: new THREE.Color("#dfe8ff"),
};

/** Shared physically based materials for the whole build. */
export function useMaterials() {
  return useMemo(() => ({
    shell: new THREE.MeshStandardMaterial({ color: "#161d33", metalness: 0.75, roughness: 0.38 }),
    shellEdge: new THREE.MeshStandardMaterial({ color: "#2a3558", metalness: 0.9, roughness: 0.25 }),
    pcb: new THREE.MeshStandardMaterial({ color: "#0c1630", metalness: 0.35, roughness: 0.55 }),
    heatsink: new THREE.MeshStandardMaterial({ color: "#3a4566", metalness: 0.95, roughness: 0.3 }),
    silver: new THREE.MeshStandardMaterial({ color: "#c3cbe0", metalness: 1, roughness: 0.22 }),
    rubber: new THREE.MeshStandardMaterial({ color: "#0b0f1c", metalness: 0.1, roughness: 0.8, transparent: true }),
    gpu: new THREE.MeshStandardMaterial({ color: "#1b2340", metalness: 0.8, roughness: 0.3 }),
    blade: new THREE.MeshStandardMaterial({ color: "#2b3657", metalness: 0.2, roughness: 0.45, transparent: true, opacity: 0.85 }),
    mesh: new THREE.MeshStandardMaterial({ color: "#0d1328", metalness: 0.6, roughness: 0.6, transparent: true, opacity: 0.55 }),
    glass: new THREE.MeshPhysicalMaterial({
      color: "#a9bcff", metalness: 0, roughness: 0.04, transparent: true, opacity: 0.1,
      clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 1.6, depthWrite: false,
    }),
    // Emissive "RGB" materials. toneMapped=false lets bloom pick them up.
    glowCyan: new THREE.MeshStandardMaterial({ color: "#0a1a22", emissive: palette.frametime, emissiveIntensity: 0, toneMapped: false }),
    glowYellow: new THREE.MeshStandardMaterial({ color: "#0b1230", emissive: palette.counter, emissiveIntensity: 0, toneMapped: false }),
    glowWhite: new THREE.MeshStandardMaterial({ color: "#10141f", emissive: palette.white, emissiveIntensity: 0, toneMapped: false }),
  }), []);
}

export type Materials = ReturnType<typeof useMaterials>;

type BoxProps = Omit<ThreeElements["mesh"], "args"> & { size: [number, number, number] };

/** A box mesh; most of the build is made of these. */
export function Box({ size, ...props }: BoxProps) {
  return (
    <mesh castShadow receiveShadow {...props}>
      <boxGeometry args={size} />
    </mesh>
  );
}

type FanProps = ThreeElements["group"] & {
  radius?: number;
  delay?: number;
  ring: THREE.Material;
  materials: Materials;
};

/** Case or GPU fan: frame, glowing ring and pitched blades that spin up during boot. */
export function Fan({ radius = 0.26, delay = 0, ring, materials, ...props }: FanProps) {
  const rotor = useRef<THREE.Group>(null);
  const blades = useMemo(() => Array.from({ length: 7 }, (_, index) => (index / 7) * Math.PI * 2), []);

  useFrame((_, delta) => {
    if (!rotor.current || stage.reducedMotion) return;
    rotor.current.rotation.z -= delta * 16 * powerAt(delay);
  });

  return (
    <group {...props}>
      <mesh material={materials.shellEdge}>
        <torusGeometry args={[radius * 1.02, radius * 0.07, 10, 48]} />
      </mesh>
      <mesh material={ring} position={[0, 0, 0.012]}>
        <torusGeometry args={[radius * 0.93, radius * 0.035, 8, 64]} />
      </mesh>
      <group ref={rotor}>
        <mesh material={materials.shellEdge} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[radius * 0.28, radius * 0.28, 0.05, 24]} />
        </mesh>
        {blades.map((angle) => (
          <group key={angle} rotation={[0, 0, angle]}>
            <mesh material={materials.blade} position={[radius * 0.58, 0, 0]} rotation={[0.42, 0, 0.18]}>
              <boxGeometry args={[radius * 0.62, radius * 0.3, 0.008]} />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  );
}

type PartProps = {
  /** Where the part travels when the build is fully exploded. */
  offset: [number, number, number];
  label?: string;
  labelPosition?: [number, number, number];
  /** Fade the part out as it explodes (side glass, cooling tubes). */
  fadeMaterial?: THREE.Material;
  fadeFrom?: number;
  children: ReactNode;
};

/** Moves a group of meshes along its explode vector and places its label. */
export function Part({ offset, label, labelPosition = [0, 0, 0], fadeMaterial, fadeFrom = 0.1, children }: PartProps) {
  const group = useRef<THREE.Group>(null);
  const baseOpacity = useRef(fadeMaterial?.opacity ?? 1);
  const anchor = useMemo(() => new THREE.Vector3(), []);

  useFrame(({ camera, size }) => {
    const amount = stage.explode;
    const node = group.current;
    if (!node) return;
    node.position.set(offset[0] * amount, offset[1] * amount, offset[2] * amount);
    if (fadeMaterial) {
      fadeMaterial.opacity = baseOpacity.current * (1 - clamp01((amount - fadeFrom) / 0.35));
      fadeMaterial.visible = fadeMaterial.opacity > 0.01;
    }

    const tag = label ? partTags.get(label) : undefined;
    if (!tag) return;
    const shown = clamp01((amount - 0.6) / 0.3);
    tag.style.opacity = String(shown);
    if (shown === 0) return;
    // Project the anchor to canvas pixels; the camera's view offset is part of the projection.
    node.updateMatrixWorld();
    anchor.set(labelPosition[0], labelPosition[1], labelPosition[2]);
    node.localToWorld(anchor).project(camera);
    const x = (anchor.x * 0.5 + 0.5) * size.width;
    const y = (-anchor.y * 0.5 + 0.5) * size.height + (1 - shown) * 10;
    tag.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%)`;
  });

  return <group ref={group}>{children}</group>;
}
