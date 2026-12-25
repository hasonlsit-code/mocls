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
import { navigatorSmoothCar, raceFeedback, raceStep, raceTouch, resetRaceCar, sendRallyCallout, sendWasherAssist, stepNavigatorFrame, triggerWiper, useRaceStore } from '../../stores/useRaceStore';
import { toggleSharedMic } from '../../stores/useVoiceStore';
import { raceGround, RACE_SPEED } from '../../config/raceTrack';
import { CAR_MODELS, garageDoorway, garageWall, SWING } from '../../config/mapRides';
import { lodgeCameraBlocked, LODGE_ENTRY_OPEN } from '../../config/lodge';
import { villaCameraBlocked, VILLA_DISTRICT } from '../../config/villaDistrict';
import { furnitureKind, getPoseGround, getWalkingHeight, stepVehicle, stepJump, stepWalkFrame, WALK_EYE_HEIGHT, withinBulletinBoard, type WalkPose } from '../../config/world';
import { beginHouseEntry, checkRideExpiry, finishHouseEntryFrame, garagePassable, HORN_VISIBLE_MS, lodgeEntrance, lodgeLiftSway, requestWalkJump, toggleWalkView, touchWalkDirections, updateLodgeEntrance, updateVillaDoors, useWalkStore, villaDoorOpen, walkFrame, walksIntoLodgeLift, walksOutOfLodgeLift, type WalkDirection } from '../../stores/useWalkStore';
import { bindCharacterCamera } from './characterCameraInput';

const WALK_KEYS: Record<string, WalkDirection> = {
  KeyW: 'forward', ArrowUp: 'forward', KeyS: 'back', ArrowDown: 'back',
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
};

function walkInputBlocked() {
  return Boolean(useWalkStore.getState().houseEntry) || useUIStore.getState().isSettingsOpen || Boolean(
    document.activeElement?.closest('input, textarea, select, [contenteditable="true"]') ||
    document.querySelector('dialog[open]')
  );
}

export function CameraRig() {
  const { camera, gl } = useThree();
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const tweenRef = useRef<gsap.core.Timeline | gsap.core.Tween | null>(null);
  const isTweeningRef = useRef(false);
  const seatAngles = useRef({ yaw: 0, pitch: 0 });
  const rideAngles = useRef({ yaw: 0, pitch: -0.06 });
  const seatLookTarget = useRef(new THREE.Vector3());
  const walkPose = useRef<WalkPose | null>(null);
  const lastWalkPublish = useRef(0);
  const walkKeys = useRef(new Set<string>());
  const boostKeys = useRef(new Set<string>());
  const jumpVelocity = useRef(0);
  const swing = useRef({ time: 0, amplitude: 0 });
  const wideDistance = useRef(7.4);
  const widePan = useRef(new THREE.Vector2());

  const phase = useAuthStore((s) => s.phase);
  const currentMember = useAuthStore((s) => s.currentMember);
  const completeEntrance = useAuthStore((s) => s.completeEntrance);
  const seats = useAuthStore((s) => s.seats);

  const focusedMemberId = useCampfireStore((s) => s.focusedMemberId);

  const cameraPreset = useUIStore((s) => s.cameraPreset);
  const cameraResetNonce = useUIStore((s) => s.cameraResetNonce);
  const reducedMotion = useUIStore((s) => s.reducedMotion);
  const seatIndex = currentMember?.seat_index;
  const isWalking = useWalkStore((s) => s.localPose !== null);
  const isCharacterCamera = phase === 'ready' && (cameraPreset === 'my_seat' || isWalking) && seatIndex !== undefined;

  const updateLens = (pose: WalkPose | null, delta: number) => {
    if (!(camera instanceof THREE.PerspectiveCamera)) return;
    const isNav = pose?.race && pose.raceRole === 'navigator';
    const raceSpeed = isNav ? navigatorSmoothCar.speed : pose?.race && pose.ride?.kind === 'car' ? pose.ride.speed : 0;
    const boosting = isNav ? navigatorSmoothCar.boosting : Boolean(raceFeedback()?.boosting);
    const speed = pose?.race && !reducedMotion ? Math.abs(raceSpeed) : 0;
    // Dynamic high-speed rally cockpit FOV: 64° -> 88° at top speed -> 100° on Nitro Boost!
    const fov = pose?.race ? 64 + Math.min(1, speed / RACE_SPEED.forward) * 24 + (!reducedMotion && boosting ? 12 : 0) : 44;
    const near = pose?.race ? 0.06 : 0.15;
    const far = pose?.race ? 520 : 180;
    const next = THREE.MathUtils.damp(camera.fov, fov, 5.4, delta);
    if (Math.abs(camera.fov - next) > 0.015 || camera.near !== near || camera.far !== far) {
      camera.fov = Math.abs(fov - next) < 0.05 ? fov : next;
      camera.near = near;
      camera.far = far;
      camera.updateProjectionMatrix();
    }
  };

  const applySeatLook = (yaw = seatAngles.current.yaw, pitch = seatAngles.current.pitch) => {
    const horizontal = Math.cos(pitch);
    const target = seatLookTarget.current.set(
      camera.position.x + Math.sin(yaw) * horizontal * 5,
      camera.position.y + Math.sin(pitch) * 5,
      camera.position.z + Math.cos(yaw) * horizontal * 5
    );
    camera.lookAt(target);
    controlsRef.current?.target.copy(target);
  };

  const cockpitVec = useRef(new THREE.Vector3());
  const cockpitFwd = useRef(new THREE.Vector3());
  const cockpitUp = useRef(new THREE.Vector3());
  const cockpitEuler = useRef(new THREE.Euler(0, 0, 0, 'YXZ'));
  const headEuler = useRef(new THREE.Euler(0, 0, 0, 'YXZ'));
  const cockpitQuat = useRef(new THREE.Quaternion());
  const headQuat = useRef(new THREE.Quaternion());
  const lastDragAt = useRef(0);

  const applyCockpitLook = (
    carX: number,
    carY: number,
    carZ: number,
    carYaw: number,
    carPitch: number,
    carRoll: number,
    eyeLocal: readonly [number, number, number],
    speed: number,
    inMud: boolean,
    impact: number,
    falling: boolean
  ) => {
    const euler = cockpitEuler.current.set(carPitch, carYaw, carRoll, 'YXZ');
    const localEye = cockpitVec.current.set(eyeLocal[0], eyeLocal[1], eyeLocal[2]).applyEuler(euler);
    const pace = reducedMotion ? 0 : Math.min(1, Math.abs(speed) / RACE_SPEED.boosted);
    const mudShake = !reducedMotion && inMud && Math.abs(speed) > 8 && !falling ? 0.022 : 0;
    const speedShake = !reducedMotion && !falling ? Math.max(0, pace - 0.28) * 0.014 + mudShake : 0;
    const t = impact || speedShake ? performance.now() * 0.095 : 0;
    const shakeX = Math.sin(t * 1.13) * (speedShake + impact * 0.045);
    const shakeY = Math.cos(t * 1.47) * (speedShake * 1.25 + impact * 0.055);
    camera.position.set(carX + localEye.x + shakeX, carY + localEye.y + shakeY, carZ + localEye.z);

    // Apply car slope/drift pitch & damped roll, then player head-glance offset
    const camRoll = falling ? carRoll : carRoll * 0.55;
    cockpitQuat.current.setFromEuler(headEuler.current.set(carPitch, carYaw, camRoll, 'YXZ'));
    headQuat.current.setFromEuler(headEuler.current.set(rideAngles.current.pitch, rideAngles.current.yaw, 0, 'YXZ'));
    cockpitQuat.current.multiply(headQuat.current);
    const fwd = cockpitFwd.current.set(0, 0, 1).applyQuaternion(cockpitQuat.current);
    const up = cockpitUp.current.set(0, 1, 0).applyQuaternion(cockpitQuat.current);
    camera.up.copy(up);
    camera.lookAt(camera.position.x + fwd.x * 10, camera.position.y + fwd.y * 10, camera.position.z + fwd.z * 10);
    camera.up.set(0, 1, 0);
  };

  const applyWalkLook = (pose: WalkPose) => {
    const ground = getPoseGround(pose) + (pose.height ?? 0) + (pose.race ? (raceFeedback()?.fallY ?? 0) : 0);
    const view = useWalkStore.getState().view;
    const ride = pose.ride;
    const yaw = ride ? pose.yaw + rideAngles.current.yaw : seatAngles.current.yaw;
    const pitch = ride ? rideAngles.current.pitch : seatAngles.current.pitch;
    if (view === 'first') {
      if (pose.race && ride?.kind === 'car') {
        const feedback = raceFeedback();
        const carCfg = CAR_MODELS[ride.id];
        const rotY = pose.yaw + (feedback?.drift ?? 0);
        const dx = 1.18 * Math.sin(rotY);
        const dz = 1.18 * Math.cos(rotY);
        const slopePitch = -Math.atan2(raceGround(pose.x + dx, pose.z + dz) - raceGround(pose.x - dx, pose.z - dz), 2.36);
        const rotX = slopePitch + (feedback ? (feedback.falling ? feedback.fallPitch : feedback.gPitch) : 0);
        const rotZ = feedback ? (feedback.falling ? feedback.fallRoll : feedback.gRoll) : 0;
        applyCockpitLook(
          pose.x,
          ground,
          pose.z,
          rotY,
          rotX,
          rotZ,
          carCfg.cockpitEye,
          ride.speed,
          Boolean(feedback?.inMud),
          reducedMotion ? 0 : feedback?.impact ?? 0,
          Boolean(feedback?.falling)
        );
        return;
      }
      if (ride) {
        const sine = Math.sin(pose.yaw);
        const cosine = Math.cos(pose.yaw);
        const car = ride.kind === 'car' ? CAR_MODELS[ride.id] : null;
        const side = car ? car.seat[0] : 0;
        const swingLine = SWING.line - 0.82;
        const forward = ride.kind === 'swing' ? -Math.sin(ride.angle) * swingLine + 0.08 : car ? car.seat[2] + 0.15 : 0.04;
        // A seated avatar's eyes sit about 1.21 m above its seat origin at full scale.
        const eyeY = ride.kind === 'swing' ? SWING.hinge - Math.cos(ride.angle) * swingLine : ride.kind === 'bike' ? 1.5 : car ? Math.max(ride.id === 'lambo' ? 0.74 : 0.8, car.seat[1] + 1.207 * car.scale) : 1.39;
        camera.position.set(pose.x + side * cosine + forward * sine, ground + eyeY, pose.z - side * sine + forward * cosine);
      } else {
        const kind = furnitureKind(pose);
        const eye = kind === 'bed' ? 0.88 : kind === 'press' ? 0.72 : kind === 'cycle' ? 1.38 : kind === 'treadmill' ? WALK_EYE_HEIGHT + 0.17
          : kind === 'chair' ? 1.09 : WALK_EYE_HEIGHT;
        camera.position.set(pose.x, ground + eye + (pose.lift ? lodgeLiftSway(performance.now()) : 0), pose.z);
      }
      const lying = furnitureKind(pose) === 'bed' || furnitureKind(pose) === 'press';
      applySeatLook(yaw, lying ? Math.max(0.14, pitch) : pitch);
      return;
    }

    const wide = view === 'wide';
    const pace = pose.race && ride?.kind === 'car' && !reducedMotion ? Math.abs(ride.speed) / RACE_SPEED.boosted : 0;
    const aimX = pose.x + (wide ? widePan.current.x : 0);
    const aimZ = pose.z + (wide ? widePan.current.y : 0);
    const seatedKind = furnitureKind(pose);
    const feedback = pose.race ? raceFeedback() : null;
    const falling = Boolean(feedback?.falling);
    const aimY = ground + (pose.race ? 1.38 : seatedKind === 'bed' || seatedKind === 'press' ? 0.7 : seatedKind === 'chair' || seatedKind === 'cycle' || ride?.kind === 'car' ? 0.94 : 1.02);
    const rise = THREE.MathUtils.clamp((wide ? 0.50 : pose.race ? (falling ? 0.58 : 0.22) : 0.29) - pitch, -0.06, wide ? 1.32 : 1.04);
    const backX = -Math.sin(yaw) * Math.cos(rise);
    const backZ = -Math.cos(yaw) * Math.cos(rise);
    const up = Math.sin(rise);
    let distance = pose.race ? (wide ? Math.max(10.5, wideDistance.current) : falling ? 11.5 : 5.75 + pace * 1.65) : wide ? wideDistance.current : ride?.kind === 'bike' ? 3.75 : ride?.kind === 'car' ? 5.6 : ride ? 4.45 : 3.4;
    const garageOpen = garagePassable();
    for (let sample = 0.40; !pose.race && sample < distance; sample += 0.25) {
      const x = aimX + backX * sample;
      const z = aimZ + backZ * sample;
      const y = aimY + up * sample;
      const insideCabin = Math.abs(x) < 3.53 && z < -3.36 && z > -9.77 && y < 4.7;
      const garageObstruction = y < 4.16 && pose.floor === undefined && (garageWall(x, z) || (!garageOpen && garageDoorway(x, z)));
      if (insideCabin || garageObstruction || villaCameraBlocked(x, y, z, pose.villa) || lodgeCameraBlocked(x, y, z, pose.floor) || (y < 2.68 && withinBulletinBoard(x, z)) ||
        (pose.floor === undefined && y < getWalkingHeight(x, z) + 0.27)) {
        distance = Math.max(0.25, sample - 0.28);
        break;
      }
    }
    const cameraX = aimX + backX * distance;
    const cameraZ = aimZ + backZ * distance;
    const floor = pose.race ? raceGround(cameraX, cameraZ) : pose.floor !== undefined || pose.villa ? getPoseGround(pose) : getWalkingHeight(cameraX, cameraZ);
    const impact = pose.race && !reducedMotion ? raceFeedback()?.impact ?? 0 : 0;
    const speedShake = pose.race && !reducedMotion && !falling ? Math.max(0, pace - 0.35) * 0.045 : 0;
    const time = impact || speedShake ? performance.now() * 0.085 : 0;
    const bump = Math.sin(time) * (impact * 0.16 + speedShake);
    const lookAhead = pose.race ? 1.4 + pace * 2.2 : 0.22;
    const camY = falling ? aimY + up * distance + 1.8 : Math.max(aimY + up * distance + Math.cos(time * 1.37) * (impact * 0.1 + speedShake), floor + 0.29);
    camera.position.set(cameraX + Math.cos(yaw) * bump, camY, cameraZ - Math.sin(yaw) * bump);
    camera.lookAt(aimX + Math.sin(yaw) * lookAhead, aimY, aimZ + Math.cos(yaw) * lookAhead);
    if (pose.race && !reducedMotion && feedback && !falling) {
      camera.rotation.z += -feedback.gRoll * 0.26;
    }
  };

  const lookFromSeatAt = ([x, y, z]: CameraPose['target']) => {
    const dx = x - camera.position.x;
    const dz = z - camera.position.z;
    if (Math.hypot(dx, dz) < 0.001) return;
    seatAngles.current.yaw = Math.atan2(dx, dz);
    seatAngles.current.pitch = Math.atan2(y - camera.position.y, Math.hypot(dx, dz));
    applySeatLook();
  };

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

    if (isCharacterCamera && seatIndex !== undefined) {
      tweenRef.current?.kill();
      isTweeningRef.current = false;
      if (isWalking) {
        if (walkPose.current) return;
        const pose = useWalkStore.getState().localPose;
        if (pose) {
          walkPose.current = pose;
          jumpVelocity.current = 0;
          wideDistance.current = 7.4;
          widePan.current.set(0, 0);
          seatAngles.current = { yaw: pose.yaw, pitch: -0.07 };
          applyWalkLook(pose);
          return;
        }
      }
      walkPose.current = null;
      const view = getMySeatCameraPose(seatIndex);
      camera.position.set(...view.position);
      lookFromSeatAt(view.target);
      return;
    }

    let nextPose: CameraPose = DEFAULT_CAMERA_POSE;
    if (cameraPreset === 'panorama') {
      nextPose = PANORAMA_CAMERA_POSE;
    } else if (cameraPreset === 'campfire') {
      nextPose = CAMPFIRE_CLOSE_POSE;
    }

    animateCameraTo(nextPose, 1.45);
  }, [phase === 'ready', cameraPreset, cameraResetNonce, seatIndex, isWalking]);

  // Focus on a selected member's character
  useEffect(() => {
    if (phase !== 'ready' || !focusedMemberId) return;
    const member = seats.find((s) => s.id === focusedMemberId);
    if (!member) return;
    const peerPose = useWalkStore.getState().peers[member.id]?.pose;
    const peerEyeY = peerPose ? getPoseGround(peerPose) + WALK_EYE_HEIGHT + (peerPose.height ?? 0) : 0;
    if (isCharacterCamera) {
      if (member.seat_index === seatIndex) return;
      const position: CameraPose['position'] = peerPose
        ? [peerPose.x, peerEyeY, peerPose.z]
        : getMySeatCameraPose(member.seat_index).position;
      lookFromSeatAt(position);
      return;
    }
    if (peerPose) {
      animateCameraTo({
        position: [peerPose.x + 0.9, peerEyeY + 1.45, peerPose.z + 4.1],
        target: [peerPose.x, peerEyeY - 0.32, peerPose.z],
      }, 1.3);
      return;
    }
    animateCameraTo(getFocusMemberCameraPose(member.seat_index), 1.3);
  }, [focusedMemberId, phase, isCharacterCamera]);

  useEffect(() => {
    if (!isCharacterCamera) return;
    return bindCharacterCamera(gl.domElement, {
      wide: () => Boolean(walkPose.current && useWalkStore.getState().view === 'wide'),
      walking: () => Boolean(useWalkStore.getState().localPose && !walkInputBlocked()),
      rotate(dx, dy, touch) {
        const sensitivity = touch ? 0.009 : 0.006;
        const inRace = Boolean(walkFrame.pose?.race);
        const angles = (walkFrame.pose?.ride || inRace) ? rideAngles.current : seatAngles.current;
        if (inRace && useWalkStore.getState().view === 'first') {
          lastDragAt.current = performance.now();
          angles.yaw = THREE.MathUtils.clamp(angles.yaw - dx * sensitivity, -0.85, 0.85);
          angles.pitch = THREE.MathUtils.clamp(angles.pitch - dy * sensitivity, -0.32, 0.42);
        } else {
          angles.yaw = THREE.MathUtils.euclideanModulo(angles.yaw - dx * sensitivity + Math.PI, Math.PI * 2) - Math.PI;
          angles.pitch = THREE.MathUtils.clamp(angles.pitch - dy * sensitivity, -1.2, 1.2);
        }
        if (walkPose.current) applyWalkLook(walkPose.current);
        else applySeatLook();
      },
      pan(dx, dy) {
        const scale = wideDistance.current * 0.0028;
        const offset = widePan.current;
        const pose = walkPose.current;
        if (!pose) return;
        const yaw = pose.ride ? pose.yaw + rideAngles.current.yaw : seatAngles.current.yaw;
        const nextX = offset.x + (dx * Math.cos(yaw) + dy * Math.sin(yaw)) * scale;
        const nextZ = offset.y + (-dx * Math.sin(yaw) + dy * Math.cos(yaw)) * scale;
        const range = Math.max(1, Math.hypot(nextX, nextZ) / 4.2);
        const x = pose.x + nextX / range;
        const z = pose.z + nextZ / range;
        if (!(Math.abs(x) < 3.53 && z < -3.36 && z > -9.77) && !villaCameraBlocked(x, getPoseGround(pose) + 1.02, z, pose.villa) && !lodgeCameraBlocked(x, getPoseGround(pose) + 1.02, z, pose.floor)) {
          offset.set(nextX / range, nextZ / range);
        }
      },
      zoom(factor) {
        wideDistance.current = THREE.MathUtils.clamp(wideDistance.current * factor, 3.3, 12.8);
      },
      jump: requestWalkJump,
      cycle: toggleWalkView,
    });
  }, [camera, gl, isCharacterCamera]);

  useEffect(() => {
    if (phase !== 'ready') return;
    const keys = walkKeys.current;
    const down = (event: KeyboardEvent) => {
      if (!useWalkStore.getState().localPose || event.altKey || event.ctrlKey || event.metaKey || walkInputBlocked()) return;
      if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') {
        boostKeys.current.add(event.code);
        return;
      }
      if (walkFrame.pose?.race) {
        if (event.code === 'KeyM' && !event.repeat) { event.preventDefault(); toggleSharedMic(); return; }
        if (walkFrame.pose.raceRole === 'navigator') {
          if (event.code === 'KeyV' && !event.repeat) { event.preventDefault(); toggleWalkView(); return; }
          if (!event.repeat) {
            if (event.code === 'KeyA' || event.code === 'ArrowLeft') { event.preventDefault(); sendRallyCallout('left'); }
            else if (event.code === 'KeyD' || event.code === 'ArrowRight') { event.preventDefault(); sendRallyCallout('right'); }
            else if (event.code === 'KeyS' || event.code === 'ArrowDown') { event.preventDefault(); sendRallyCallout('brake'); }
            else if (event.code === 'KeyW' || event.code === 'ArrowUp') { event.preventDefault(); sendRallyCallout('gas'); }
            else if (event.code === 'KeyQ') { event.preventDefault(); sendRallyCallout('cliff'); }
            else if (event.code === 'KeyE') { event.preventDefault(); sendWasherAssist(); }
          }
          return;
        }
        // Driver is locked to first-person cockpit view — ignore KeyV!
        if (event.code === 'KeyV') { event.preventDefault(); return; }
        if (event.code === 'KeyR' && !event.repeat) { resetRaceCar(); return; }
        if (event.code === 'KeyF' && !event.repeat) { triggerWiper(); return; }
      }
      if (!WALK_KEYS[event.code] && event.code !== 'Space' && event.code !== 'KeyV') return;
      if (event.code === 'Space' && event.target instanceof HTMLElement && event.target.matches('button:focus-visible, a:focus-visible')) return;
      event.preventDefault();
      if (event.code === 'Space' || event.code === 'KeyV') {
        if (event.code === 'Space' && walkFrame.pose?.race) {
          keys.add('Space'); // Hold Space for rally handbrake drift!
          return;
        }
        if (!event.repeat) {
          if (event.code === 'Space') requestWalkJump();
          else toggleWalkView();
        }
        return;
      }
      keys.add(event.code);
    };
    const up = (event: KeyboardEvent) => { keys.delete(event.code); boostKeys.current.delete(event.code); };
    const clear = () => {
      keys.clear();
      boostKeys.current.clear();
      raceTouch.boost = false;
      touchWalkDirections.clear();
      walkFrame.jumpQueued = false;
      walkFrame.throttle = 0;
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', clear);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', clear);
      clear();
      walkPose.current = null;
    };
  }, [phase]);

  useEffect(() => {
    if (isWalking) return;
    walkKeys.current.clear();
    boostKeys.current.clear();
    touchWalkDirections.clear();
    walkFrame.jumpQueued = false;
    walkFrame.throttle = 0;
  }, [isWalking]);

  // Pre-login slow cinematic drift toward the cabin + protective ground/cabin bounds
  useFrame(({ clock }, delta) => {
    const t = clock.getElapsedTime();
    if (phase === 'ready') {
      const now = performance.now();
      updateVillaDoors(Math.min(delta, 0.05), now);
      if (updateLodgeEntrance(delta, now)) return;
    }
    if (!isWalking) updateLens(null, delta);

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

    if (isWalking && walkPose.current && useWalkStore.getState().localPose) {
      const state = useWalkStore.getState();
      if (state.houseEntry) {
        const arrival = walkFrame.pose;
        if (state.houseEntry.inside && arrival) {
          seatAngles.current.yaw = arrival.yaw;
          widePan.current.set(0, 0);
          jumpVelocity.current = 0;
          walkPose.current = arrival;
          updateLens(arrival, delta);
          applyWalkLook(arrival);
          finishHouseEntryFrame();
        }
        return;
      }
      checkRideExpiry();
      const directions = new Set(touchWalkDirections.values());
      for (const code of walkKeys.current) directions.add(WALK_KEYS[code]);
      const blocked = (directions.size > 0 || walkFrame.jumpQueued) && walkInputBlocked();
      if (blocked) directions.clear();
      const forward = Number(directions.has('forward')) - Number(directions.has('back'));
      const right = Number(directions.has('right')) - Number(directions.has('left'));
      const previous = walkFrame.pose ?? walkPose.current;
      const now = performance.now();
      const timeStep = Math.min(delta, 0.05);
      const activeRide = previous.ride;
      walkFrame.throttle = activeRide?.kind === 'car' && !walkFrame.raceWaiting && (!previous.race || useRaceStore.getState().hud.startsIn <= 0)
        ? Math.abs(forward) : 0;
      // Arriving at another floor keeps the view of a player who stays in the lift.
      if ((previous.race !== walkPose.current.race || activeRide?.kind !== walkPose.current.ride?.kind || previous.floor !== walkPose.current.floor ||
        previous.furniture !== walkPose.current.furniture || previous.lift !== walkPose.current.lift) &&
        !(previous.lift && walkPose.current.lift)) {
        seatAngles.current.yaw = furnitureKind(previous) === 'bed' ? previous.yaw + 1.23 : previous.yaw;
        seatAngles.current.pitch = previous.lift ? -0.15 : -0.07;
        rideAngles.current = { yaw: 0, pitch: -0.06 };
        widePan.current.set(0, 0);
        jumpVelocity.current = 0;
        swing.current = { time: 0, amplitude: 0 };
      }
      let pose: WalkPose;
      if (!blocked && (walksOutOfLodgeLift(previous, seatAngles.current.yaw, forward) ||
        (forward > 0 && walksIntoLodgeLift(previous, seatAngles.current.yaw, forward, right)))) {
        // The store moved the player; the next frame picks up the new pose and resets the view.
        return;
      }
      if (previous.race && previous.raceRole === 'navigator') {
        stepNavigatorFrame(timeStep);
        const navState = useRaceStore.getState();
        const teamCarId = navState.view?.room?.teams.find((t) => t.teamId === navState.teamId)?.carId ?? 'car';
        const carCfg = CAR_MODELS[teamCarId];
        const carX = navigatorSmoothCar.valid ? navigatorSmoothCar.x : previous.x;
        const carZ = navigatorSmoothCar.valid ? navigatorSmoothCar.z : previous.z;
        const carY = navigatorSmoothCar.valid ? navigatorSmoothCar.y : raceGround(previous.x, previous.z);
        const carYaw = navigatorSmoothCar.valid ? navigatorSmoothCar.yaw : previous.yaw;
        const view = useWalkStore.getState().view;
        if (view === 'first') {
          if (Math.abs(navigatorSmoothCar.speed) > 4 && performance.now() - lastDragAt.current > 1400) {
            rideAngles.current.yaw = THREE.MathUtils.damp(rideAngles.current.yaw, 0, 2.2, delta);
            rideAngles.current.pitch = THREE.MathUtils.damp(rideAngles.current.pitch, -0.08, 2.0, delta);
          }
          applyCockpitLook(
            carX,
            carY,
            carZ,
            carYaw + navigatorSmoothCar.drift,
            navigatorSmoothCar.pitch,
            navigatorSmoothCar.roll,
            [-carCfg.cockpitEye[0], carCfg.cockpitEye[1], carCfg.cockpitEye[2]],
            navigatorSmoothCar.speed,
            navigatorSmoothCar.inMud,
            0,
            navigatorSmoothCar.falling
          );
        } else {
          const yaw = carYaw + rideAngles.current.yaw;
          const back = navigatorSmoothCar.falling ? 11.5 : 6.2;
          const h = navigatorSmoothCar.falling ? 4.8 : 2.85;
          camera.position.set(carX - Math.sin(yaw) * back, carY + h, carZ - Math.cos(yaw) * back);
          camera.lookAt(carX + Math.sin(carYaw) * 2.2, carY + 1.2, carZ + Math.cos(carYaw) * 2.2);
        }
        updateLens(previous, delta);
        pose = { ...previous, x: carX, z: carZ, yaw: carYaw, moving: Math.abs(navigatorSmoothCar.speed) > 0.1 };
        walkFrame.pose = pose;
        walkPose.current = pose;
        return;
      }
      if (previous.race && activeRide?.kind === 'car') {
        pose = raceStep({ ...previous, ride: activeRide, race: previous.race }, forward, right, !blocked && walkKeys.current.has('Space'), !blocked && boostKeys.current.size > 0, timeStep);
        // Gently recenter head look down the forest trail when accelerating
        if (pose.ride?.kind === 'car' && Math.abs(pose.ride.speed) > 4 && performance.now() - lastDragAt.current > 1200) {
          rideAngles.current.yaw = THREE.MathUtils.damp(rideAngles.current.yaw, 0, 2.8, delta);
          rideAngles.current.pitch = THREE.MathUtils.damp(rideAngles.current.pitch, -0.08, 2.4, delta);
        }
      } else if (walkFrame.raceWaiting && activeRide?.kind === 'car') {
        pose = { ...previous, moving: false, ride: { ...activeRide, speed: 0, steer: 0 } };
      } else if (previous.furniture || previous.lift) {
        pose = previous;
      } else if (activeRide && activeRide.kind !== 'swing') {
        pose = stepVehicle({ ...previous, ride: activeRide }, forward, right, timeStep, garagePassable());
      } else if (activeRide?.kind === 'swing') {
        const motion = swing.current;
        motion.time += timeStep * 2.38;
        const pumping = !blocked && (useWalkStore.getState().swingPush || forward !== 0);
        motion.amplitude = THREE.MathUtils.damp(motion.amplitude, pumping ? (reducedMotion ? 0.23 : 0.4) : reducedMotion ? 0 : 0.115, 4.8, delta);
        pose = { ...previous, ride: { kind: 'swing', angle: Math.sin(motion.time) * motion.amplitude } };
      } else {
        const sprint = state.sprintEnabled || boostKeys.current.size > 0;
        pose = stepWalkFrame(previous, seatAngles.current.yaw, forward, right, delta, sprint,
          garagePassable(), lodgeEntrance.progress >= LODGE_ENTRY_OPEN, villaDoorOpen);
        if ((!previous.villa && pose.villa) || (previous.floor === undefined && pose.floor === 1)) {
          beginHouseEntry(pose, previous);
          return;
        }
        if (useWalkStore.getState().view === 'wide') {
          pose.yaw = pose.moving ? Math.atan2(pose.x - previous.x, pose.z - previous.z) : previous.yaw;
        }
        const jump = stepJump(previous.height ?? 0, jumpVelocity.current, timeStep, walkFrame.jumpQueued && !blocked);
        jumpVelocity.current = jump.velocity;
        pose.height = jump.height;
        if (forward || right || jump.height > 0) walkFrame.gestureUntil = 0;
        pose.gesture = now < walkFrame.gestureUntil ? walkFrame.pose?.gesture : undefined;
      }
      if (pose.horn && Date.now() - pose.horn > HORN_VISIBLE_MS) pose = { ...pose, horn: undefined };
      walkFrame.jumpQueued = false;
      walkFrame.pose = pose;
      walkPose.current = pose;
      updateLens(pose, delta);
      applyWalkLook(pose);

      const published = useWalkStore.getState().localPose;
      const gestureChanged = pose.gesture?.id !== published?.gesture?.id;
      const hornChanged = pose.horn !== published?.horn;
      const rideChanged = published?.ride?.kind !== pose.ride?.kind ||
        (pose.ride && pose.ride.kind !== 'swing' && published?.ride && published.ride.kind !== 'swing' &&
          (pose.ride.speed !== published.ride.speed || pose.ride.steer !== published.ride.steer)) ||
        (pose.ride?.kind === 'swing' && published?.ride?.kind === 'swing' && Math.abs(pose.ride.angle - published.ride.angle) > 0.012);
      const floorChanged = pose.floor !== published?.floor || pose.villa?.level !== published?.villa?.level || pose.villa?.seat !== published?.villa?.seat;
      if (published && (floorChanged || gestureChanged || hornChanged || now - lastWalkPublish.current >= 130) && (
        pose.x !== published.x || pose.z !== published.z || pose.yaw !== published.yaw || pose.moving !== published.moving || pose.running !== published.running ||
        (pose.height ?? 0) !== (published.height ?? 0) || floorChanged || gestureChanged || hornChanged || rideChanged
      )) {
        lastWalkPublish.current = now;
        useWalkStore.setState({ localPose: pose });
      }
      return;
    }

    // Keep the orbit view inside the explorable map and above the terrain.
    if (!isCharacterCamera && controlsRef.current && !isTweeningRef.current) {
      const target = controlsRef.current.target;
      target.x = THREE.MathUtils.clamp(target.x, VILLA_DISTRICT.minX, 34);
      target.y = THREE.MathUtils.clamp(target.y, 0.45, 3.2);
      target.z = THREE.MathUtils.clamp(target.z, VILLA_DISTRICT.minZ, 24);

      const minimumHeight = Math.max(0, getWalkingHeight(camera.position.x, camera.position.z)) + 0.85;
      camera.position.y = Math.max(camera.position.y, minimumHeight);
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
  }, -1);

  const interactive = phase === 'ready' && !isCharacterCamera;

  if (isCharacterCamera) return null;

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
      maxDistance={29}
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
