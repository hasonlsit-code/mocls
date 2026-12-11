import { useEffect, useRef } from 'react';
import { OrbitControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import gsap from 'gsap';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import {
  CAMPFIRE_CLOSE_POSE,
  DEFAULT_CAMERA_POSE,
  getFocusMemberCameraPose,
  getMySeatCameraPose,
  LOGIN_START_CAMERA_POSE,
  PANORAMA_CAMERA_POSE,
  type CameraPose,
} from '../../config/cameras';
import { useAuthStore } from '../../stores/useAuthStore';
import { useCampfireStore } from '../../stores/useCampfireStore';
import { useUIStore } from '../../stores/useUIStore';

export function CameraRig() {
  const { camera } = useThree();
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const tweenRef = useRef<gsap.core.Timeline | gsap.core.Tween | null>(null);
  const isTweeningRef = useRef(false);

  const phase = useAuthStore((s) => s.phase);
  const currentMember = useAuthStore((s) => s.currentMember);
  const completeEntrance = useAuthStore((s) => s.completeEntrance);
  const seats = useAuthStore((s) => s.seats);

  const focusedMemberId = useCampfireStore((s) => s.focusedMemberId);

  const cameraPreset = useUIStore((s) => s.cameraPreset);
  const cameraResetNonce = useUIStore((s) => s.cameraResetNonce);
  const reducedMotion = useUIStore((s) => s.reducedMotion);

  const animateCameraTo = (pose: CameraPose, duration = 1.6) => {
    tweenRef.current?.kill();

    if (reducedMotion || duration <= 0.05) {
      camera.position.set(...pose.position);
      if (controlsRef.current) {
        controlsRef.current.target.set(...pose.target);
        controlsRef.current.update();
      } else {
        camera.lookAt(...pose.target);
      }
      isTweeningRef.current = false;
      return;
    }

    isTweeningRef.current = true;
    const targetProxy = controlsRef.current
      ? controlsRef.current.target
      : new THREE.Vector3(...pose.target);

    const tl = gsap.timeline({
      onUpdate: () => {
        if (controlsRef.current) {
          controlsRef.current.update();
        } else {
          camera.lookAt(targetProxy);
        }
      },
      onComplete: () => {
        isTweeningRef.current = false;
      },
    });

    tl.to(
      camera.position,
      {
        x: pose.position[0],
        y: pose.position[1],
        z: pose.position[2],
        duration,
        ease: 'power3.inOut',
      },
      0
    );

    tl.to(
      targetProxy,
      {
        x: pose.target[0],
        y: pose.target[1],
        z: pose.target[2],
        duration,
        ease: 'power3.inOut',
      },
      0
    );

    tweenRef.current = tl;
  };

  // Cleanup any active GSAP timeline on unmount
  useEffect(() => {
    return () => {
      tweenRef.current?.kill();
    };
  }, []);

  // Phase transitions: Pre-login drift -> Cinematic entrance -> Ready
  useEffect(() => {
    if (phase === 'login' || phase === 'checking') {
      tweenRef.current?.kill();
      isTweeningRef.current = false;
      camera.position.set(...LOGIN_START_CAMERA_POSE.position);
      if (controlsRef.current) {
        controlsRef.current.target.set(...LOGIN_START_CAMERA_POSE.target);
        controlsRef.current.update();
      } else {
        camera.lookAt(...LOGIN_START_CAMERA_POSE.target);
      }
      return;
    }

    if (phase === 'entering') {
      tweenRef.current?.kill();
      if (reducedMotion) {
        completeEntrance();
        return;
      }

      isTweeningRef.current = true;
      const targetVec = controlsRef.current
        ? controlsRef.current.target
        : new THREE.Vector3(0, 1.4, -2.5);

      const seatPose = currentMember
        ? getMySeatCameraPose(currentMember.seat_index)
        : DEFAULT_CAMERA_POSE;

      const tl = gsap.timeline({
        onUpdate: () => {
          controlsRef.current?.update();
        },
        onComplete: () => {
          isTweeningRef.current = false;
          completeEntrance();
        },
      });

      // Stage 1: Glide along the winding meadow path toward the cabin & glowing sign
      tl.to(
        camera.position,
        {
          x: 1.6,
          y: 4.1,
          z: 12.2,
          duration: 1.75,
          ease: 'power2.inOut',
        },
        0
      )
        .to(
          targetVec,
          {
            x: 0,
            y: 2.1,
            z: -4.2,
            duration: 1.75,
            ease: 'power2.inOut',
          },
          0
        )
        // Stage 2: Settle smoothly toward the campfire revealing the member's assigned seat
        .to(camera.position, {
          x: (DEFAULT_CAMERA_POSE.position[0] + seatPose.position[0]) * 0.5,
          y: DEFAULT_CAMERA_POSE.position[1] * 0.88,
          z: DEFAULT_CAMERA_POSE.position[2] * 0.92,
          duration: 1.85,
          ease: 'power3.out',
        })
        .to(
          targetVec,
          {
            x: DEFAULT_CAMERA_POSE.target[0],
            y: DEFAULT_CAMERA_POSE.target[1],
            z: DEFAULT_CAMERA_POSE.target[2],
            duration: 1.85,
            ease: 'power3.out',
          },
          '<='
        );

      tweenRef.current = tl;
    }
  }, [phase]);

  // Camera Presets & Reset in 'ready' phase
  useEffect(() => {
    if (phase !== 'ready') return;
    useCampfireStore.getState().setFocusedMember(null);

    let nextPose: CameraPose = DEFAULT_CAMERA_POSE;
    if (cameraPreset === 'panorama') {
      nextPose = PANORAMA_CAMERA_POSE;
    } else if (cameraPreset === 'campfire') {
      nextPose = CAMPFIRE_CLOSE_POSE;
    } else if (cameraPreset === 'my_seat' && currentMember) {
      nextPose = getMySeatCameraPose(currentMember.seat_index);
    }

    animateCameraTo(nextPose, 1.45);
  }, [phase === 'ready', cameraPreset, cameraResetNonce]);

  // Focus on a selected member's character
  useEffect(() => {
    if (phase !== 'ready' || !focusedMemberId) return;
    const member = seats.find((s) => s.id === focusedMemberId);
    if (!member) return;
    animateCameraTo(getFocusMemberCameraPose(member.seat_index), 1.3);
  }, [focusedMemberId, phase]);

  // Pre-login slow cinematic drift toward the cabin + protective ground/cabin bounds
  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();

    if (phase === 'login' || phase === 'checking') {
      if (!reducedMotion) {
        const progress = (Math.sin(t * 0.14 - Math.PI / 2) + 1) * 0.5; // 0..1 gentle forward-back breath
        camera.position.x = 3.8 - progress * 2.2 + Math.sin(t * 0.22) * 0.7;
        camera.position.y = 5.8 - progress * 1.1;
        camera.position.z = 21.5 - progress * 5.2;
      }
      if (controlsRef.current) {
        controlsRef.current.target.set(0, 1.75, -3.6);
        controlsRef.current.update();
      } else {
        camera.lookAt(0, 1.75, -3.6);
      }
      return;
    }

    // Clamp pan bounds & prevent clipping underground or inside wooden cabin
    if (controlsRef.current && !isTweeningRef.current) {
      const target = controlsRef.current.target;
      target.x = THREE.MathUtils.clamp(target.x, -4.5, 4.5);
      target.y = THREE.MathUtils.clamp(target.y, 0.45, 3.2);
      target.z = THREE.MathUtils.clamp(target.z, -3.2, 3.8);

      if (camera.position.y < 0.85) {
        camera.position.y = 0.85;
      }
      // Prevent camera entering cabin interior box (x in [-3.4, 3.4], z in [-9.4, -3.5], y < 4.8)
      if (
        Math.abs(camera.position.x) < 3.5 &&
        camera.position.z < -3.4 &&
        camera.position.z > -9.6 &&
        camera.position.y < 4.9
      ) {
        camera.position.z = -3.4;
      }
    }
  });

  const interactive = phase === 'ready';

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enabled={interactive}
      enableDamping
      dampingFactor={0.065}
      enablePan={interactive}
      panSpeed={0.55}
      rotateSpeed={0.68}
      zoomSpeed={0.8}
      minDistance={3.6}
      maxDistance={24}
      minPolarAngle={0.22}
      maxPolarAngle={Math.PI * 0.475}
      onStart={() => {
        // Allow immediate manual takeover if user drags during a preset transition
        if (interactive && isTweeningRef.current) {
          tweenRef.current?.kill();
          isTweeningRef.current = false;
        }
      }}
    />
  );
}
