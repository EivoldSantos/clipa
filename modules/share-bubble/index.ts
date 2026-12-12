import { NativeModule, requireOptionalNativeModule } from 'expo';

type Events = {
  onSharedText(event: { text: string }): void;
  onBubbleTap(): void;
};

declare class ShareBubbleNative extends NativeModule<Events> {
  consumeSharedText(): string | null;
  consumeBubbleTap(): boolean;
  canDrawOverlays(): boolean;
  openOverlaySettings(): void;
  isBubbleRunning(): boolean;
  startBubble(): void;
  stopBubble(): void;
}

// null on web, iOS and Expo Go, where this native module isn't in the binary.
export default requireOptionalNativeModule<ShareBubbleNative>('ShareBubble');
