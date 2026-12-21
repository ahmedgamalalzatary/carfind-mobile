import { useRef, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, View, type HostInstance } from 'react-native';

/**
 * Lifts a page with a bar at its foot above the keyboard. KeyboardAvoidingView only knows its place
 * inside its parent, so a page under a header has to tell it how far down the window it starts.
 */
export function AvoidKeyboard({ children }: { children: ReactNode }) {
  const box = useRef<HostInstance>(null);
  const [top, setTop] = useState(0);
  return (
    <View ref={box} style={{ flex: 1 }} onLayout={() => box.current?.measureInWindow((_x, y) => setTop(y))}>
      <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={top} style={{ flex: 1 }}>
        {children}
      </KeyboardAvoidingView>
    </View>
  );
}
