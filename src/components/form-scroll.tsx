import { createContext, useContext, useEffect, useRef, useState, type RefObject } from 'react';
import {
  ScrollView,
  View,
  type ScrollViewInstance,
  type ScrollViewProps,
  type TextInstance,
  type ViewInstance,
} from 'react-native';

type Anchor = RefObject<ViewInstance | TextInstance | null>;

/** The fields of one form that currently show an error. */
function createAnchors() {
  const anchors = new Set<Anchor>();
  return {
    register(anchor: Anchor) {
      anchors.add(anchor);
      return () => void anchors.delete(anchor);
    },
    /** Calls back with the top of the highest field with an error, relative to `content`. */
    findTopmost(content: ViewInstance, onFound: (y: number) => void) {
      let waiting = anchors.size;
      let top = Infinity;
      const done = () => {
        if (--waiting === 0 && top !== Infinity) onFound(top);
      };
      anchors.forEach((anchor) => {
        if (!anchor.current) return done();
        anchor.current.measureLayout(
          content,
          (_x, y) => {
            top = Math.min(top, y);
            done();
          },
          done,
        );
      });
    },
  };
}

const AnchorContext = createContext<ReturnType<typeof createAnchors> | null>(null);

/** Put the returned ref on a field's view so a failed save can scroll to it. */
export function useErrorAnchor<T extends ViewInstance | TextInstance = ViewInstance>(
  hasError: boolean,
) {
  const anchors = useContext(AnchorContext);
  const ref = useRef<T>(null);
  useEffect(() => (hasError ? anchors?.register(ref) : undefined), [anchors, hasError]);
  return ref;
}

/** Space left above the field, so its section title or tab stays in view. */
const MARGIN = 48;

/**
 * Scroll view for forms: keeps the focused field above the iOS keyboard, and each time `attempt`
 * goes up (see useSubmitAttempt) scrolls to the first field with an error, if there is one.
 */
export function FormScrollView({
  attempt,
  children,
  contentContainerStyle,
  ...props
}: ScrollViewProps & { attempt: number }) {
  const [anchors] = useState(createAnchors);
  const scroll = useRef<ScrollViewInstance>(null);
  const content = useRef<ViewInstance>(null);

  // Fields register in their own effects, which React runs before this one.
  useEffect(() => {
    if (attempt === 0 || !content.current) return;
    anchors.findTopmost(content.current, (y) =>
      scroll.current?.scrollTo({ y: Math.max(0, y - MARGIN), animated: true }),
    );
  }, [anchors, attempt]);

  return (
    <AnchorContext value={anchors}>
      <ScrollView
        ref={scroll}
        contentInsetAdjustmentBehavior="automatic"
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        {...props}>
        {/* Fields are measured against this view, so it carries the content padding. */}
        <View ref={content} collapsable={false} style={contentContainerStyle}>
          {children}
        </View>
      </ScrollView>
    </AnchorContext>
  );
}

/** Wraps a submit handler so `attempt` goes up once it has settled (and errors are known). */
export function useSubmitAttempt() {
  const [attempt, setAttempt] = useState(0);
  const attempted = (submit: () => Promise<unknown>) => async () => {
    await submit();
    setAttempt((n) => n + 1);
  };
  return { attempt, attempted };
}
