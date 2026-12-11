import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Canvas, useThree } from "@react-three/fiber";
import { ContactShadows, OrbitControls } from "@react-three/drei";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { buildAvatar, framing, outfitReady } from "./avatar";

const FOV = 30;

function Studio() {
  const { gl, scene } = useThree();
  useEffect(() => {
    const pm = new THREE.PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const env = pm.fromScene(room, 0.04).texture;
    scene.environment = env;
    scene.environmentIntensity = 0.6;
    return () => {
      scene.environment = null;
      env.dispose();
      pm.dispose();
      room.traverse((o) => o.geometry?.dispose?.());
    };
  }, [gl, scene]);
  return (
    <>
      <hemisphereLight args={["#ffffff", "#6e655c", 0.45]} />
      <directionalLight position={[2.2, 3.4, 3]} intensity={2.1} />
      <directionalLight position={[-3, 2.2, 1.2]} intensity={0.55} color="#dfe6ff" />
      <directionalLight position={[0.4, 3, -3.6]} intensity={1.5} color="#fff4e6" />
    </>
  );
}

/** A 2 m measuring stick beside the model with a marker at the top of the head. */
function Ruler({ height }) {
  const ticks = useMemo(() => Array.from({ length: 21 }, (_, i) => ({ y: i / 10, big: i % 5 === 0 })), []);
  const x = -0.44;
  return (
    <group>
      <mesh position={[x, 1, 0]}>
        <boxGeometry args={[0.006, 2, 0.006]} />
        <meshBasicMaterial color="#8b90a0" transparent opacity={0.55} />
      </mesh>
      {ticks.map(({ y, big }) => (
        <mesh key={y} position={[x + (big ? 0.022 : 0.012), y, 0]}>
          <boxGeometry args={[big ? 0.044 : 0.024, 0.003, 0.003]} />
          <meshBasicMaterial color="#8b90a0" transparent opacity={0.55} />
        </mesh>
      ))}
      <mesh position={[x + 0.2, height, 0]}>
        <boxGeometry args={[0.4, 0.004, 0.004]} />
        <meshBasicMaterial color="#5ad1ec" transparent opacity={0.9} />
      </mesh>
    </group>
  );
}

function Rig({ model, kind, azimuth = 0.3, autoRotate, onInteract }) {
  const controls = useRef();
  const { camera, size } = useThree();
  const frameKey = [kind, size.width, size.height, model.height?.toFixed(2), model.look?.gender, model.look?.build, model.look?.weightKg, model.lift?.toFixed(3)].join("|");
  // Re-frame only when the body or viewport changes, so restyling hair or clothes keeps the user's angle.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const f = useMemo(() => framing(model, kind, FOV, size.width / Math.max(1, size.height)), [frameKey]);
  useEffect(() => {
    const [x, y, z] = f.target;
    const lift = kind === "full" || kind === "measure" ? 0.06 : 0.01;
    camera.position.set(x + Math.sin(azimuth) * f.distance, y + lift, z + Math.cos(azimuth) * f.distance);
    camera.near = 0.02;
    camera.far = 40;
    camera.updateProjectionMatrix();
    if (controls.current) {
      controls.current.target.set(x, y, z);
      controls.current.update();
    }
  }, [f, camera, azimuth, kind]);
  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enablePan={false}
      enableDamping
      dampingFactor={0.09}
      rotateSpeed={0.8}
      minDistance={f.distance * 0.3}
      maxDistance={f.distance * 1.5}
      minPolarAngle={0.3}
      maxPolarAngle={Math.PI * 0.6}
      autoRotate={autoRotate}
      autoRotateSpeed={1.4}
      onStart={onInteract}
    />
  );
}

/** Builds the model off the critical path so a spinner can paint first. */
export function useAvatarModel(profile, outfit, opts) {
  const [state, setState] = useState({ model: null, error: null });
  const key = JSON.stringify([profile?.gender, profile?.avatar, profile?.grooming?.faceShape, profile?.grooming?.hairType, opts]);
  useEffect(() => {
    let alive = true;
    const id = requestAnimationFrame(() => {
      setTimeout(async () => {
        try {
          await Promise.race([outfitReady(outfit), new Promise((r) => setTimeout(r, 2500))]);
          if (!alive) return;
          const model = buildAvatar(profile, outfit, opts);
          if (alive) setState({ model, error: null });
        } catch (error) {
          console.error(error);
          if (alive) setState({ model: null, error });
        }
      }, 0);
    });
    return () => {
      alive = false;
      cancelAnimationFrame(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, outfit]);
  return state;
}

/**
 * Live, rotatable "My Model". Drag to turn 360°, pinch or scroll to zoom.
 * kind: full | bust | head. Remains static until touched unless autoRotate is on.
 */
export default function Model3D({ profile, outfit, opts, kind = "full", autoRotate = false, azimuth, className, onReady, onError }) {
  const { model, error } = useAvatarModel(profile, outfit, opts);
  const [spin, setSpin] = useState(autoRotate);
  useEffect(() => setSpin(autoRotate), [autoRotate]);
  useEffect(() => {
    if (model) onReady?.(model);
  }, [model, onReady]);
  useEffect(() => {
    if (error) onError?.(error);
  }, [error, onError]);
  return (
    <div className={className} style={{ position: "relative", width: "100%", height: "100%" }}>
      {model && (
        <Canvas
          dpr={[1, 2]}
          gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
          camera={{ fov: FOV, position: [0, 1, 4] }}
          style={{ touchAction: "none" }}
          onCreated={({ gl }) => {
            gl.toneMapping = THREE.ACESFilmicToneMapping;
            gl.toneMappingExposure = 0.88;
          }}
        >
          <Studio />
          <primitive object={model.group} dispose={null} />
          {kind === "measure" && <Ruler height={model.body.H} />}
          <ContactShadows key={model.group.uuid} position={[0, 0.0008, 0]} scale={2.4} blur={2.6} far={1.2} opacity={0.5} resolution={512} frames={1} color="#1a1410" />
          <Rig model={model} kind={kind} azimuth={azimuth ?? (kind === "full" ? 0.32 : 0.2)} autoRotate={spin} onInteract={() => setSpin(false)} />
        </Canvas>
      )}
    </div>
  );
}
