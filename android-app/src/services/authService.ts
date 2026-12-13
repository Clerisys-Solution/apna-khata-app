import { BiometricAuth, BiometryType } from '@aparajita/capacitor-biometric-auth';
import { Capacitor } from '@capacitor/core';
import { hashPin, verifyPin, generateRecoveryKey, computeSha256, verifyRecoveryKey } from '../utils/security';

const APP_LOCK_ENABLED_KEY = 'apna_khata_app_lock_enabled';
const PIN_HASH_KEY = 'apna_khata_pin_hash_v1';
const PIN_LOCK_ENABLED_KEY = 'apna_khata_pin_lock_enabled_v1';
const PIN_RECOVERY_KEY_HASH = 'apna_khata_pin_recovery_key_hash_v1';

export class AuthService {
  /**
   * Device biometrics / pattern lock status
   */
  static isDeviceLockEnabled(): boolean {
    try {
      if (typeof localStorage === 'undefined') return false;
      return localStorage.getItem(APP_LOCK_ENABLED_KEY) === 'true';
    } catch {
      return false;
    }
  }

  static setDeviceLockEnabled(enabled: boolean): void {
    try {
      if (typeof localStorage === 'undefined') return;
      localStorage.setItem(APP_LOCK_ENABLED_KEY, enabled ? 'true' : 'false');
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('khata-auth-lock-changed', { detail: { enabled } }));
      }
    } catch (e) {
      console.error('Failed to save lock preference:', e);
    }
  }

  /**
   * 4-Digit Store Owner PIN lock status
   */
  static isPinLockActive(): boolean {
    try {
      if (typeof localStorage === 'undefined') return false;
      const isEnabled = localStorage.getItem(PIN_LOCK_ENABLED_KEY) === 'true';
      const hasHash = Boolean(localStorage.getItem(PIN_HASH_KEY));
      return isEnabled && hasHash;
    } catch {
      return false;
    }
  }

  static getPinHash(): string | null {
    try {
      if (typeof localStorage === 'undefined') return null;
      return localStorage.getItem(PIN_HASH_KEY);
    } catch {
      return null;
    }
  }

  static getRecoveryKeyHash(): string | null {
    try {
      if (typeof localStorage === 'undefined') return null;
      return localStorage.getItem(PIN_RECOVERY_KEY_HASH);
    } catch {
      return null;
    }
  }

  static hasRecoveryKey(): boolean {
    return Boolean(this.getRecoveryKeyHash());
  }

  static async verifyRecoveryKey(enteredKey: string): Promise<boolean> {
    const stored = this.getRecoveryKeyHash();
    if (!stored) return false;
    return verifyRecoveryKey(enteredKey, stored);
  }

  /**
   * Sets or clears the Store Owner PIN.
   * If setting a PIN, generates and hashes a master recovery key unless one is provided.
   * Returns the plain recovery key for the owner to save.
   */
  static async setStorePin(pin: string | null, customRecoveryKey?: string): Promise<string | null> {
    try {
      if (typeof localStorage === 'undefined') return null;
      if (pin && pin.trim().length === 4) {
        const hash = await hashPin(pin);
        const recoveryKey = customRecoveryKey || generateRecoveryKey();
        const recoveryHash = await computeSha256(recoveryKey.trim().toUpperCase());

        localStorage.setItem(PIN_HASH_KEY, hash);
        localStorage.setItem(PIN_LOCK_ENABLED_KEY, 'true');
        localStorage.setItem(PIN_RECOVERY_KEY_HASH, recoveryHash);

        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('khata-auth-lock-changed', { detail: { enabled: true } }));
        }
        return recoveryKey;
      } else {
        localStorage.removeItem(PIN_HASH_KEY);
        localStorage.setItem(PIN_LOCK_ENABLED_KEY, 'false');
        localStorage.removeItem(PIN_RECOVERY_KEY_HASH);

        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('khata-auth-lock-changed', { detail: { enabled: false } }));
        }
        return null;
      }
    } catch (e) {
      console.error('Failed to save PIN:', e);
      return null;
    }
  }

  static async verifyStorePin(pin: string): Promise<boolean> {
    const stored = this.getPinHash();
    if (!stored) return true;
    return verifyPin(pin, stored);
  }

  /**
   * Combined check: is either PIN lock or device biometric lock enabled?
   */
  static isLockEnabled(): boolean {
    return this.isPinLockActive() || this.isDeviceLockEnabled();
  }

  static setLockEnabled(enabled: boolean): void {
    this.setDeviceLockEnabled(enabled);
    if (!enabled) {
      this.setStorePin(null);
    }
  }

  /**
   * Safe check for device hardware lock capabilities
   */
  static async checkDeviceSecurity(): Promise<{ isAvailable: boolean; biometryType: BiometryType }> {
    if (!Capacitor.isNativePlatform()) {
      return { isAvailable: true, biometryType: BiometryType.none };
    }

    try {
      const info = await BiometricAuth.checkBiometry();
      return {
        isAvailable: Boolean(info?.isAvailable || info?.deviceIsSecure),
        biometryType: info?.biometryType ?? BiometryType.none,
      };
    } catch (err) {
      console.warn('checkBiometry check failed:', err);
      return { isAvailable: false, biometryType: BiometryType.none };
    }
  }

  /**
   * Triggers Android system unlock (Fingerprint / PIN / Pattern)
   */
  static async authenticate(reason: string = 'Verify identity to open Apna Khata'): Promise<boolean> {
    if (!this.isDeviceLockEnabled()) return true;
    if (!Capacitor.isNativePlatform()) return true;

    try {
      await BiometricAuth.authenticate({
        reason,
        allowDeviceCredential: true,
        androidTitle: 'Apna Khata Secured',
        androidSubtitle: 'Use Fingerprint, Face, PIN, or Pattern',
      });
      return true;
    } catch (err: any) {
      console.warn('BiometricAuth rejected or dismissed:', err);
      return false;
    }
  }

  static async authenticateUser(reason: string = 'Unlock Apna Khata'): Promise<boolean> {
    return this.authenticate(reason);
  }
}
