/**
 * app/events.tsx — イベント・ライブ当日の「会場のいま」。
 * 本体は components/events/events-screen.tsx。ゲストも閲覧できる（参加はログイン後）。
 */
import { EventsScreen } from "@/components/events/events-screen";

export default function EventsRoute() {
  return <EventsScreen />;
}
