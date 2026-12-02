import { Redirect } from 'expo-router';

/**
 * Placeholder route for the center "+" tab. The tab press is intercepted in
 * (tabs)/_layout.tsx and opens the camera, so this screen only renders if
 * someone deep-links to /create: send them to today's quest.
 */
export default function CreateTab() {
  return <Redirect href="/(tabs)" />;
}
