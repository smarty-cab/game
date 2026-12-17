import { validateVehicleSpec, type VehicleSpec } from "./content/vehicle-spec";
export type { VehicleSpec } from "./content/vehicle-spec";
import worldSpec from "./specs/world.v1.json";
import quadroSpec from "./specs/vehicle.quadro.m0.json";
import buggySpec from "./specs/vehicle.buggy.m0.json";

export type TrackId = string;

export type TrackPoint = {
  x: number;
  y: number;
  z: number;
  width?: number;
  bankDeg?: number;
};

export type TrackSpec = {
  id: TrackId;
  code: string;
  name: string;
  surface: string;
  surfaceGrip: number;
  color: number;
  shoulderColor: number;
  sampleCount: number;
  defaultWidth: number;
  barrierHeight: number;
  points: TrackPoint[];
  vehicleOnly?: VehicleId;
};

export const WORLD_PHYSICS = worldSpec.physics;
export const WORLD_BOUNDARIES = worldSpec.boundaries;
export const QUADRO_SPEC = validateVehicleSpec(quadroSpec.vehicle);
export const BUGGY_SPEC = validateVehicleSpec(buggySpec.vehicle);
export type VehicleId = string;
export const VEHICLES: Record<VehicleId, VehicleSpec> = {
  quadro: QUADRO_SPEC,
  buggy: BUGGY_SPEC,
};

const roundedYard: TrackPoint[] = [
  { x: -34, y: 0, z: -20, width: 7 },
  { x: 0, y: 0, z: -30, width: 8 },
  { x: 34, y: 0, z: -20, width: 7 },
  { x: 38, y: 0, z: 12, width: 7 },
  { x: 18, y: 0, z: 28, width: 8 },
  { x: -24, y: 0, z: 26, width: 7 },
  { x: -38, y: 0, z: 8, width: 7 },
];

const gravelLoop: TrackPoint[] = [
  { x: -62, y: 0, z: -16, width: 8 },
  { x: -28, y: 0.4, z: -46, width: 8 },
  { x: 18, y: 1.2, z: -50, width: 7 },
  { x: 64, y: 0.2, z: -24, width: 9 },
  { x: 70, y: 0, z: 22, width: 8 },
  { x: 30, y: 0.9, z: 48, width: 7 },
  { x: -22, y: 0.3, z: 44, width: 8 },
  { x: -68, y: 0, z: 18, width: 9 },
];

const arizona: TrackPoint[] = [
  {x:0,y:0,z:0},{x:0,y:0,z:42},{x:0,y:0,z:160},{x:0,y:0,z:410},{x:0,y:0,z:630},{x:0,y:0,z:650},{x:0,y:3,z:690},
  {x:28,y:6,z:800},{x:130,y:9,z:900},{x:240,y:10,z:940},
  {x:390,y:12,z:890},{x:445,y:14,z:780},{x:400,y:17,z:680,width:8},
  {x:292,y:21,z:610,width:7},{x:280,y:22,z:553,width:7},
  {x:405,y:19,z:470,width:7},{x:410,y:17,z:410,width:7},
  {x:275,y:14,z:325,width:7},{x:260,y:11,z:265,width:7},
  {x:372,y:7,z:175,width:8},{x:396,y:4,z:74},{x:305,y:2,z:-83},
  {x:170,y:0,z:-135},{x:49,y:0,z:-100}
];

export const TRACKS: Record<TrackId, TrackSpec> = {
  bonneville: {
    id: "bonneville",
    code: "P03",
    name: "Bonneville Salt Flats",
    surface: "salt",
    surfaceGrip: 0.86,
    color: 0xf2eee2,
    shoulderColor: 0xf2eee2,
    sampleCount: 192,
    defaultWidth: 60,
    barrierHeight: 0,
    vehicleOnly: "buggy",
    points: [
      { x: -600, y: 0, z: -350 },
      { x: -600, y: 0, z: 350 },
      { x: -400, y: 0, z: 700 },
      { x: 400, y: 0, z: 700 },
      { x: 600, y: 0, z: 350 },
      { x: 600, y: 0, z: -350 },
      { x: 400, y: 0, z: -700 },
      { x: -400, y: 0, z: -700 },
    ],
  },
  yard: {
    id: "yard",
    code: "P01",
    name: "Calibration Yard",
    surface: "asphalt",
    surfaceGrip: 1.05,
    color: 0x343b45,
    shoulderColor: 0x9a652d,
    sampleCount: 72,
    defaultWidth: 7,
    barrierHeight: 0.8,
    points: roundedYard,
  },
  gravel: {
    id: "gravel",
    code: "P02",
    name: "Gravel Loop",
    surface: "gravel",
    surfaceGrip: 0.72,
    color: 0x755237,
    shoulderColor: 0x4b5a35,
    sampleCount: 88,
    defaultWidth: 8,
    barrierHeight: 0.7,
    points: gravelLoop,
  },
  arizona: {
    id: "arizona", code: "P04", vehicleOnly: "buggy", name: "Arizona Road Trip",
    surface: "asphalt", surfaceGrip: 1, color: 0x535364, shoulderColor: 0xc28250,
    sampleCount: 576, defaultWidth: 10, barrierHeight: .49, points: arizona,
  },
};

export function vehicleForTrack(
  trackId: TrackId,
  requested: VehicleId,
): VehicleId {
  return TRACKS[trackId].vehicleOnly ?? requested;
}
