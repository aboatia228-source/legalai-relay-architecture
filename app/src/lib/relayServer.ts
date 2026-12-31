/**
 * خادم الريلاي على تليفون المدير العام.
 *
 * القرار في الواجهة: مين يشغّل الخادم. تليفون المدير العام بس، لأنه هو اللي
 * المحامي بيكلّمه. جهاز محامي ما بيفتحش خادم، ولا بيدّي حد يقدر يكلّمه.
 */
import { registerPlugin } from '@capacitor/core';
import { currentAppRole, isNativeShell } from './hubEndpoint';

/** منفذ ثابت: العنوان اللي بيتعرض على الشاشة هو اللي المحامي بيكتبه. */
export const RELAY_DEFAULT_PORT = 8099;

export interface RelayPairedDevice {
  id: string;
  name: string;
  role: string;
  pairedAt: number;
}

export interface RelayUpload {
  id: string;
  fileName: string;
  docType: string;
  bytes: number;
  receivedAt: number;
  deviceName: string;
  state: string;
}

export interface RelayServerState {
  ok: boolean;
  running: boolean;
  port: number;
  error: string;
  address?: string;
  pairingCode?: string;
  /** وقت إصدار الكود (مللي ثانية). منه بيتحسب وقت انتهاء الـQR. */
  codeIssuedAt?: number;
  devices?: RelayPairedDevice[];
  uploads?: RelayUpload[];
}

interface RelayServerPluginApi {
  start(options: { port: number }): Promise<RelayServerState>;
  stop(): Promise<RelayServerState>;
  status(): Promise<RelayServerState>;
  state(): Promise<RelayServerState>;
}

const RelayServerPlugin = registerPlugin<RelayServerPluginApi>('RelayServer');

const EMPTY_STATE: RelayServerState = { ok: false, running: false, port: 0, error: '' };

/** هل الدور ده المفروض يفتح خادم؟ دالة نقية عشان تتختبر من غير جهاز. */
export function shouldRunRelayServer(role: string | null | undefined, nativeShell: boolean): boolean {
  return nativeShell && role === 'office_host';
}

/** تشغيل الخادم لو الجهاز ده تليفون المدير العام. بيرجع null لو مش دوره. */
export async function startRelayServerForGm(): Promise<RelayServerState | null> {
  if (!shouldRunRelayServer(currentAppRole(), isNativeShell())) return null;
  try {
    const state = await RelayServerPlugin.start({ port: RELAY_DEFAULT_PORT });
    return { ...EMPTY_STATE, ...state };
  } catch (error) {
    return { ...EMPTY_STATE, error: String((error as Error)?.message || error) };
  }
}

/** حالة الشاشة: العنوان والكود والأجهزة المربوطة (الكود ما بيتخدمش على الشبكة). */
export async function relayServerState(): Promise<RelayServerState> {
  try {
    const state = await RelayServerPlugin.state();
    return { ...EMPTY_STATE, ...state };
  } catch (error) {
    return { ...EMPTY_STATE, error: String((error as Error)?.message || error) };
  }
}

export async function relayServerStatus(): Promise<RelayServerState> {
  try {
    const state = await RelayServerPlugin.status();
    return { ...EMPTY_STATE, ...state };
  } catch (error) {
    return { ...EMPTY_STATE, error: String((error as Error)?.message || error) };
  }
}

export async function stopRelayServer(): Promise<RelayServerState> {
  try {
    const state = await RelayServerPlugin.stop();
    return { ...EMPTY_STATE, ...state };
  } catch (error) {
    return { ...EMPTY_STATE, error: String((error as Error)?.message || error) };
  }
}
