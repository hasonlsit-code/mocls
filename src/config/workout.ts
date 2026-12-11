/** Shared workout timing so gym equipment and the avatars using it move together on every screen. */
export const workoutPhase = {
  pedal: (time: number) => time * 5.2,
  press: (time: number) => 0.5 + 0.5 * Math.sin(time * 2.2),
  punch: (time: number) => time * 5.5,
};

export type WorkoutPose = 'press' | 'punch' | 'draw';
