"use client";
 

import { useFrame, type ThreeElements } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";

/** Shared materials. Emissive ones start dark and light up when the build powers on. */
export function useKit() {
  return useMemo(() => {
    const standard = (color: string, metalness: number, roughness: number) =>
      new THREE.MeshStandardMaterial({ color, metalness, roughness });
    return {
      steel: standard("#1b2236", 0.7, 0.42),
      steelLight: standard("#2b3552", 0.8, 0.3),
      black: standard("#0c0f18", 0.4, 0.6),
      plastic: standard("#151a28", 0.1, 0.55),
      aluminium: standard("#9aa3b8", 0.95, 0.28),
      fin: standard("#b9c0cf", 1, 0.22),
      copper: standard("#c8794a", 1, 0.25),
      gold: standard("#d6a73c", 1, 0.2),
      slot: standard("#1d2131", 0.2, 0.5),
      slotLight: standard("#9aa1b5", 0.3, 0.45),
      rubber: standard("#0a0c12", 0, 0.85),
      chip: standard("#111318", 0.3, 0.5),
      blade: new THREE.MeshStandardMaterial({ color: "#10131c", metalness: 0.2, roughness: 0.45, side: THREE.DoubleSide }),
      glass: new THREE.MeshPhysicalMaterial({
        color: "#c9dcff", metalness: 0, roughness: 0.04, transmission: 0, transparent: true, opacity: 0.14,
        clearcoat: 1, depthWrite: false, side: THREE.DoubleSide,
      }),
      mesh: new THREE.MeshStandardMaterial({ color: "#0d111c", metalness: 0.6, roughness: 0.5, transparent: true, opacity: 0.82 }),
      ghost: new THREE.MeshBasicMaterial({ color: "#5ee6d0", transparent: true, opacity: 0.16, wireframe: true, depthWrite: false }),
      warn: new THREE.MeshStandardMaterial({ color: "#ff5a4e", emissive: "#ff3b30", emissiveIntensity: 0.8, transparent: true, opacity: 0.35, depthWrite: false }),
      rgbCyan: glow("#5ee6d0"),
      rgbYellow: glow("#6c8cff"),
      rgbWhite: glow("#e6edff"),
      ledGreen: glow("#5dff9c"),
    };
  }, []);
}

function glow(color: string) {
  return new THREE.MeshStandardMaterial({
    color: "#11141d", emissive: color, emissiveIntensity: 0, toneMapped: false, metalness: 0.2, roughness: 0.4,
  });
}

export type Kit = ReturnType<typeof useKit>;

/** Draws onto a canvas once and turns it into a texture. */
export function useCanvasTexture(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void, deps: unknown[]) {
  // The caller lists what the drawing depends on; the texture is redrawn only when that changes.
  const key = JSON.stringify(deps);
  return useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (ctx) draw(ctx);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [width, height, key]);
}

/** Printed circuit board: solder mask, copper traces, silkscreen marks. */
export function drawPcb(ctx: CanvasRenderingContext2D, seed: number, mask = "#141a26") {
  const { width, height } = ctx.canvas;
  ctx.fillStyle = mask;
  ctx.fillRect(0, 0, width, height);
  let s = seed;
  const random = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  ctx.lineCap = "round";
  for (let i = 0; i < 260; i++) {
    ctx.strokeStyle = `rgba(120, 150, 190, ${0.05 + random() * 0.08})`;
    ctx.lineWidth = 1 + random() * 2;
    let x = random() * width;
    let y = random() * height;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let k = 0; k < 3; k++) {
      if (random() > 0.5) x += (random() - 0.5) * 220; else y += (random() - 0.5) * 220;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.fillStyle = "rgba(200, 210, 230, 0.2)";
  for (let i = 0; i < 140; i++) ctx.fillRect(random() * width, random() * height, 5 + random() * 8, 3 + random() * 4);
}

/** A printed label: background, main text and an optional second line. */
export function drawLabel(ctx: CanvasRenderingContext2D, options: {
  background: string; color: string; title: string; subtitle?: string; accent?: string; align?: CanvasTextAlign;
}) {
  const { width, height } = ctx.canvas;
  ctx.fillStyle = options.background;
  ctx.fillRect(0, 0, width, height);
  if (options.accent) {
    ctx.fillStyle = options.accent;
    ctx.fillRect(0, height - height * 0.08, width, height * 0.08);
  }
  const x = options.align === "left" ? width * 0.06 : width / 2;
  ctx.textAlign = options.align ?? "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = options.color;
  ctx.font = `800 ${Math.round(height * (options.subtitle ? 0.34 : 0.46))}px "Arial Black", Arial, sans-serif`;
  ctx.fillText(options.title, x, height * (options.subtitle ? 0.4 : 0.5), width * 0.9);
  if (options.subtitle) {
    ctx.globalAlpha = 0.7;
    ctx.font = `600 ${Math.round(height * 0.18)}px Arial, sans-serif`;
    ctx.fillText(options.subtitle, x, height * 0.74, width * 0.9);
    ctx.globalAlpha = 1;
  }
}

export function Box({ size, ...props }: { size: [number, number, number] } & ThreeElements["mesh"]) {
  return (
    <mesh castShadow receiveShadow {...props}>
      <boxGeometry args={size} />
    </mesh>
  );
}

/** Square-framed 120/140 mm case fan; `power` (0–1) drives spin and ring light. */
export function CaseFan({ size = 1.2, kit, ring, spinning, ...props }: {
  size?: number; kit: Kit; ring?: THREE.Material; spinning: boolean;
} & ThreeElements["group"]) {
  const rotor = useRef<THREE.Group>(null);
  const frame = useMemo(() => {
    const half = size / 2;
    const shape = new THREE.Shape();
    shape.moveTo(-half, -half); shape.lineTo(half, -half); shape.lineTo(half, half); shape.lineTo(-half, half);
    const hole = new THREE.Path();
    hole.absarc(0, 0, half * 0.94, 0, Math.PI * 2, true);
    shape.holes.push(hole);
    const geometry = new THREE.ExtrudeGeometry(shape, { depth: 0.25, bevelEnabled: false, curveSegments: 40 });
    geometry.translate(0, 0, -0.125);
    return geometry;
  }, [size]);
  const blade = useMemo(() => bladeGeometry(size * 0.44, 0.17), [size]);

  useFrame((_, delta) => {
    if (rotor.current && spinning) rotor.current.rotation.z += delta * 14;
  });

  return (
    <group {...props}>
      <mesh geometry={frame} material={kit.plastic} castShadow />
      {ring && (
        <mesh material={ring}>
          <torusGeometry args={[size * 0.47, 0.012, 8, 64]} />
        </mesh>
      )}
      <group ref={rotor}>
        <mesh material={kit.plastic} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[size * 0.16, size * 0.16, 0.2, 32]} />
        </mesh>
        {Array.from({ length: 9 }, (_, index) => (
          <mesh key={index} geometry={blade} material={kit.blade} rotation={[0, 0, (index / 9) * Math.PI * 2]} />
        ))}
      </group>
    </group>
  );
}

/** Open, frameless GPU fan. */
export function GpuFan({ radius, kit, spinning, ...props }: { radius: number; kit: Kit; spinning: boolean } & ThreeElements["group"]) {
  const rotor = useRef<THREE.Group>(null);
  const blade = useMemo(() => bladeGeometry(radius * 0.97, 0.06), [radius]);
  useFrame((_, delta) => {
    if (rotor.current && spinning) rotor.current.rotation.z -= delta * 11;
  });
  return (
    <group {...props}>
      <mesh material={kit.black} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[radius * 1.03, radius * 1.03, 0.02, 48, 1, true]} />
      </mesh>
      <group ref={rotor}>
        <mesh material={kit.plastic} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[radius * 0.3, radius * 0.3, 0.05, 32]} />
        </mesh>
        {Array.from({ length: 11 }, (_, index) => (
          <mesh key={index} geometry={blade} material={kit.blade} rotation={[0, 0, (index / 11) * Math.PI * 2]} />
        ))}
      </group>
    </group>
  );
}

/** A swept, pitched blade: wide at the tip, twisted along its length. */
function bladeGeometry(length: number, depth: number) {
  const shape = new THREE.Shape();
  shape.moveTo(0, -0.02);
  shape.quadraticCurveTo(length * 0.55, -length * 0.22, length, -length * 0.08);
  shape.quadraticCurveTo(length * 0.92, length * 0.2, length * 0.62, length * 0.26);
  shape.quadraticCurveTo(length * 0.3, length * 0.18, 0, 0.04);
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: 0.006, bevelEnabled: false, curveSegments: 10 });
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    position.setZ(i, position.getZ(i) + (position.getY(i) * depth * 1.6 * (0.4 + x / length)));
  }
  geometry.computeVertexNormals();
  return geometry;
}
