/**
 * Ad Provider - abstract, network-agnostic
 * Swap this implementation for any ad network (AdMob, Unity Ads, etc.)
 * Policy: rewarded ads only — no interstitials (see docs/PLAYSTORE.md).
 */

export interface AdProvider {
  readonly name: string;
  init(): Promise<void>;
  /** Show a rewarded ad. Returns true if reward should be granted. */
  showRewarded(reason: string): Promise<boolean>;
}

/**
 * Demo provider: simulates an ad with a short delay.
 * Replace with a real network SDK when available.
 */
export class DemoAdProvider implements AdProvider {
  readonly name = 'demo';

  async init(): Promise<void> {
    return;
  }

  async showRewarded(reason: string): Promise<boolean> {
    console.log(`[ads] rewarded requested: ${reason}`);
    await new Promise(resolve => setTimeout(resolve, 1200));
    return true;
  }
}
