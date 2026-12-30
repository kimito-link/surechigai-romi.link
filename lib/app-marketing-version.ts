/**
 * 画面に出すアプリの版。正本は app.config.json の stores.marketingVersion。
 * Expo が載せた version があればそれを使い、無いときも同じ正本へ落とす。
 */
import Constants from "expo-constants";
import appConfig from "@/app.config.json";

export function appMarketingVersion(): string {
  const fromExpo = Constants.expoConfig?.version?.trim();
  if (fromExpo) return fromExpo;
  return appConfig.stores.marketingVersion;
}
