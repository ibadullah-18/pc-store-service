"use client";
/* eslint-disable react-hooks/immutability -- groups and pulse materials animate in the frame loop. */

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef, useState, type ReactNode } from "react";
import * as THREE from "three";
import type { Vec3 } from "./layout";

/** Mutable values shared with the frame loop, so toggles never re-render the scene graph. */
export const builderStage = { explode: 0, reducedMotion: false };

const ENTER = 0.45;
const LEAVE = 0.3;

type Leaving = { key: string; node: ReactNode };

/**
 * Seats a part. When `itemKey` changes, the old part slides back out the way it
 * came while the new one slides in, so the scene always ends on the latest pick.
 */
export function Mount({ itemKey, position, entry, explode, pulseRadius = 0.5, pulseAt = [0, 0, 0.12], children }: {
  itemKey: string | null; position: Vec3; entry: Vec3; explode: Vec3; pulseRadius?: number; pulseAt?: Vec3; children: ReactNode;
}) {
  const [current, setCurrent] = useState<{ key: string | null; node: ReactNode }>({ key: itemKey, node: children });
  const [leaving, setLeaving] = useState<Leaving[]>([]);
  if (current.key !== itemKey) {
    // Adjusting state during render: React re-renders immediately with the new list.
    if (current.key) setLeaving((list) => [...list.filter((item) => item.key !== current.key), { key: current.key!, node: current.node }]);
    setCurrent({ key: itemKey, node: children });
  }

  return (
    <group position={position}>
      {leaving.map((item) => (
        <Animated key={`out-${item.key}`} mode="leave" entry={entry} explode={explode}
          onDone={() => setLeaving((list) => list.filter((entryItem) => entryItem.key !== item.key))}>
          {item.node}
        </Animated>
      ))}
      {itemKey && (
        <Animated key={itemKey} mode="enter" entry={entry} explode={explode} pulseRadius={pulseRadius} pulseAt={pulseAt}>
          {children}
        </Animated>
      )}
    </group>
  );
}

function Animated({ mode, entry, explode, pulseRadius = 0.5, pulseAt = [0, 0, 0.12], onDone, children }: {
  mode: "enter" | "leave"; entry: Vec3; explode: Vec3; pulseRadius?: number; pulseAt?: Vec3; onDone?: () => void; children: ReactNode;
}) {
  const group = useRef<THREE.Group>(null);
  const pulse = useRef<THREE.Mesh>(null);
  const time = useRef(builderStage.reducedMotion ? 10 : 0);
  const finished = useRef(false);
  const pulseMaterial = useMemo(() => new THREE.MeshBasicMaterial({
    color: "#5ee6d0", transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
  }), []);

  useFrame((_, delta) => {
    time.current += delta;
    const node = group.current;
    if (!node) return;
    const e = builderStage.explode;
    let away: number;
    if (mode === "enter") {
      const t = Math.min(1, time.current / ENTER);
      away = Math.pow(1 - t, 3);
    } else {
      const t = Math.min(1, time.current / LEAVE);
      away = t * t;
      node.scale.setScalar(1 - t * 0.15);
      if (t >= 1 && !finished.current) {
        finished.current = true;
        onDone?.();
      }
    }
    node.position.set(entry[0] * away + explode[0] * e, entry[1] * away + explode[1] * e, entry[2] * away + explode[2] * e);

    // A short light ring where the part seats, right after it lands.
    if (pulse.current) {
      const p = (time.current - ENTER) / 0.7;
      const visible = mode === "enter" && p > 0 && p < 1 && !builderStage.reducedMotion;
      pulse.current.visible = visible;
      if (visible) {
        pulse.current.scale.setScalar(0.6 + p * 1.2);
        pulseMaterial.opacity = (1 - p) * 0.9;
      }
    }
  });

  return (
    <group ref={group}>
      {children}
      {mode === "enter" && (
        <mesh ref={pulse} material={pulseMaterial} visible={false} position={pulseAt}>
          <ringGeometry args={[pulseRadius * 0.92, pulseRadius, 64]} />
        </mesh>
      )}
    </group>
  );
}
