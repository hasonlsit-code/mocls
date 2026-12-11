import type { CameraPresetId } from '../types';
import { getSeatTransform } from './constants';

export interface CameraPose {
  position: [number, number, number];
  target: [number, number, number];
}

export interface CameraPresetOption {
  id: CameraPresetId;
  label: string;
}

export const CAMERA_PRESET_OPTIONS: CameraPresetOption[] = [
  { id: 'panorama', label: 'Toàn cảnh bình nguyên' },
  { id: 'campfire', label: 'Bên đống lửa' },
  { id: 'my_seat', label: 'Góc nhìn thứ nhất (POV)' },
];

// Balanced default composition showing cabin, campfire, and all 7 permanent seats
export const DEFAULT_CAMERA_POSE: CameraPose = {
  position: [0.4, 4.7, 9.8],
  target: [0, 1.15, -1.35],
};

export const LOGIN_START_CAMERA_POSE: CameraPose = {
  position: [4.2, 6.2, 21.5],
  target: [0, 1.8, -3.5],
};

export const PANORAMA_CAMERA_POSE: CameraPose = {
  position: [-5.8, 10.9, 21.5],
  target: [1.05, 1.8, -1.6],
};

export const CAMPFIRE_CLOSE_POSE: CameraPose = {
  position: [0.2, 3.1, 6.6],
  target: [0, 0.95, -0.4],
};

export function getMySeatCameraPose(seatIndex: number): CameraPose {
  const seat = getSeatTransform(seatIndex);
  const [x, y, z] = seat.position;
  const eyeDepth = 0.225;
  return {
    position: [
      x + Math.sin(seat.rotationY) * eyeDepth,
      y + 1.235,
      z + Math.cos(seat.rotationY) * eyeDepth,
    ],
    target: [0, 0.86, 0],
  };
}

export function getFocusMemberCameraPose(seatIndex: number): CameraPose {
  const seat = getSeatTransform(seatIndex);
  const [sx, , sz] = seat.position;
  // Look toward the selected member from across/beside the campfire glow
  const camX = sx * 1.85 + Math.cos(seat.angle) * 1.1;
  const camZ = sz * 1.85 - Math.sin(seat.angle) * 1.1;
  return {
    position: [camX, 2.35, Math.max(-2.6, camZ)],
    target: [sx * 0.85, 1.08, sz * 0.85],
  };
}
