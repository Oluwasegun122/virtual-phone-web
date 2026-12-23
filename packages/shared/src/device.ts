import { z } from "zod";

export const deviceStatuses = [
  "created",
  "provisioning",
  "stopped",
  "starting",
  "running",
  "stopping",
  "error",
] as const;

export type DeviceStatus = (typeof deviceStatuses)[number];

const identifierPattern = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
const systemImagePattern = /^[A-Za-z0-9._;-]+$/;

export const createDeviceSchema = z
  .object({
    name: z.string().trim().min(1).max(64),
    profileId: z.string().regex(identifierPattern).max(64),
    systemImage: z.string().regex(systemImagePattern).max(160),
    ramMb: z.number().int().min(512).max(8192).optional(),
    storageGb: z.number().int().min(2).max(256).optional(),
    notes: z.string().trim().max(500).optional(),
  })
  .strict();

export type CreateDeviceInput = z.infer<typeof createDeviceSchema>;

export const importDeviceSchema = z
  .object({
    avdName: z.string().regex(identifierPattern).max(64),
    name: z.string().trim().min(1).max(64).optional(),
    profileId: z.string().regex(identifierPattern).max(64).optional(),
    systemImage: z.string().regex(systemImagePattern).max(160).optional(),
  })
  .strict();

export type ImportDeviceInput = z.infer<typeof importDeviceSchema>;

const textInputPattern = /^[A-Za-z0-9 .,_@:/?!-]{1,100}$/;

export const deviceInputSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("tap"),
    x: z.number().int().min(0),
    y: z.number().int().min(0),
  }).strict(),
  z.object({
    type: z.literal("swipe"),
    x1: z.number().int().min(0),
    y1: z.number().int().min(0),
    x2: z.number().int().min(0),
    y2: z.number().int().min(0),
    durationMs: z.number().int().min(50).max(2000),
  }).strict(),
  z.object({
    type: z.literal("key"),
    key: z.enum(["HOME", "BACK", "ENTER", "BACKSPACE", "APP_SWITCH", "POWER_NO"]),
  }).strict(),
  z.object({
    type: z.literal("text"),
    value: z.string().min(1).max(100).regex(textInputPattern),
  }).strict(),
]);

export type DeviceInput = z.infer<typeof deviceInputSchema>;
