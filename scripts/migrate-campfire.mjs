import { readFile } from 'node:fs/promises';
import postgres from 'postgres';

const migrations = new Map([
  ['environment', '002_environment_preferences.sql'],
  ['shooting', '003_shooting_scores.sql'],
  ['spy', '004_spy_room.sql'],
  ['rides', '005_ride_leases.sql'],
  ['vehicles', '006_vehicle_parking.sql'],
  ['fleet', '007_car_fleet.sql'],
  ['world', '008_shared_world.sql'],
  ['race', '009_race.sql'],
  ['garage', '010_garage.sql'],
  ['login', '011_campfire_session_issuer.sql'],
]);
const migration = migrations.get(process.argv[2]) ?? '001_sessions_archery.sql';
const connection = process.env.POSTGRES_URL ?? process.env.POSTGRES_URL_NON_POOLING;
if (!connection) {
  console.error('The production PostgreSQL connection is unavailable.');
  process.exit(1);
}

const client = postgres(connection, { ssl: 'require', max: 1, connect_timeout: 12, prepare: false });
try {
  const statement = await readFile(new URL(`../server/migrations/${migration}`, import.meta.url), 'utf8');
  await client.unsafe(statement).simple();
  console.log(`Campfire migration ${migration} is ready.`);
} catch (error) {
  console.error('Campfire database migration could not finish.', error?.code ?? error?.name ?? 'unknown');
  process.exitCode = 1;
} finally {
  await client.end({ timeout: 3 });
}
